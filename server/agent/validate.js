// Validates what the browser sends. The browser holds the conversation (the
// server is stateless), so everything here is untrusted: we accept only
// plain user text, tool results for our own tools, and assistant turns echoed
// back from Claude, within strict size limits. The server always supplies its
// own system prompt, tools and model; the client can't set any of them.
import { AGENT_LIMITS, TOOL_NAMES, isRealDate } from '../../src/agent/toolSchemas.js';

const L = AGENT_LIMITS;
// Assistant blocks Claude may return and that must be echoed back unchanged
// (thinking blocks carry a signature the API checks).
const ASSISTANT_BLOCK_TYPES = new Set(['text', 'tool_use', 'thinking', 'redacted_thinking', 'fallback']);
const USER_BLOCK_TYPES = new Set(['text', 'tool_result']);
const TOP_LEVEL_KEYS = new Set(['messages', 'context']);

export class ValidationError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.name = 'ValidationError';
    this.status = status;
  }
}

function fail(message, status) {
  throw new ValidationError(message, status);
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isValidTimeZone(value) {
  if (typeof value !== 'string' || value.length === 0 || value.length > 64) return false;
  if (!/^[A-Za-z0-9_+\-/]+$/.test(value)) return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone: value }).format();
    return true;
  } catch {
    return false;
  }
}

function checkToolResultContent(content) {
  if (typeof content === 'string') {
    if (content.length > L.MAX_TOOL_RESULT_CHARS) fail('Tool result is too large', 413);
    return;
  }
  if (!Array.isArray(content) || content.length > 4) fail('Tool result content must be text');
  for (const part of content) {
    if (!isPlainObject(part) || part.type !== 'text' || typeof part.text !== 'string') {
      fail('Tool result content must be text');
    }
    if (part.text.length > L.MAX_TOOL_RESULT_CHARS) fail('Tool result is too large', 413);
  }
}

function checkUserMessage(message, previousToolUseIds) {
  const { content } = message;
  if (typeof content === 'string') {
    if (!content.trim()) fail('Message is empty');
    if (content.length > L.MAX_USER_TEXT_CHARS) fail('Message is too long', 413);
    return;
  }
  if (!Array.isArray(content) || content.length === 0 || content.length > L.MAX_BLOCKS_PER_MESSAGE) {
    fail('Invalid user message');
  }
  for (const block of content) {
    if (!isPlainObject(block) || !USER_BLOCK_TYPES.has(block.type)) fail('Unsupported user content');
    if (block.type === 'text') {
      if (typeof block.text !== 'string' || block.text.length > L.MAX_USER_TEXT_CHARS) fail('Invalid text block');
    } else {
      if (typeof block.tool_use_id !== 'string' || !previousToolUseIds.has(block.tool_use_id)) {
        fail('Tool result does not match a tool call');
      }
      if (block.is_error !== undefined && typeof block.is_error !== 'boolean') fail('Invalid tool result');
      checkToolResultContent(block.content);
      const extra = Object.keys(block).filter(k => !['type', 'tool_use_id', 'content', 'is_error'].includes(k));
      if (extra.length) fail('Invalid tool result');
    }
  }
}

function checkAssistantMessage(message) {
  const { content } = message;
  if (typeof content === 'string') {
    if (content.length > 20_000) fail('Assistant message is too long', 413);
    return new Set();
  }
  if (!Array.isArray(content) || content.length === 0 || content.length > L.MAX_BLOCKS_PER_MESSAGE) {
    fail('Invalid assistant message');
  }
  const toolUseIds = new Set();
  for (const block of content) {
    if (!isPlainObject(block) || !ASSISTANT_BLOCK_TYPES.has(block.type)) fail('Unsupported assistant content');
    if (block.type === 'tool_use') {
      if (!TOOL_NAMES.has(block.name)) fail('Unknown tool in history');
      if (typeof block.id !== 'string' || block.id.length > 128) fail('Invalid tool call');
      toolUseIds.add(block.id);
    }
  }
  return toolUseIds;
}

// Returns { messages, context } or throws ValidationError.
export function validateAgentRequest(body, { rawSize } = {}) {
  if (rawSize != null && rawSize > L.MAX_BODY_BYTES) fail('Request is too large', 413);
  if (!isPlainObject(body)) fail('Body must be a JSON object');
  for (const key of Object.keys(body)) {
    if (!TOP_LEVEL_KEYS.has(key)) fail(`Unexpected field: ${key.slice(0, 32)}`);
  }
  const size = JSON.stringify(body).length;
  if (size > L.MAX_BODY_BYTES) fail('Request is too large', 413);

  const { messages, context } = body;
  if (!Array.isArray(messages) || messages.length === 0) fail('messages must be a non-empty array');
  if (messages.length > L.MAX_MESSAGES) fail('Conversation is too long; start a new chat', 413);

  let previousToolUseIds = new Set();
  messages.forEach((message, index) => {
    if (!isPlainObject(message)) fail('Invalid message');
    const extra = Object.keys(message).filter(k => k !== 'role' && k !== 'content');
    if (extra.length) fail('Invalid message fields');
    const expectedRole = index % 2 === 0 ? 'user' : 'assistant';
    if (message.role !== expectedRole) fail('Messages must alternate user/assistant, starting with user');
    if (message.role === 'user') {
      checkUserMessage(message, previousToolUseIds);
      previousToolUseIds = new Set();
    } else {
      previousToolUseIds = checkAssistantMessage(message);
    }
  });
  if (messages[messages.length - 1].role !== 'user') fail('Last message must be from the user');

  if (!isPlainObject(context)) fail('context is required');
  const ctxExtra = Object.keys(context).filter(k => k !== 'today' && k !== 'timeZone');
  if (ctxExtra.length) fail('Invalid context');
  if (!isRealDate(context.today)) fail('context.today must be YYYY-MM-DD');
  if (!isValidTimeZone(context.timeZone)) fail('context.timeZone is invalid');

  return { messages, context: { today: context.today, timeZone: context.timeZone } };
}

// Summarises tool activity for the audit log without logging any content.
export function summarizeToolActivity(messages) {
  const names = new Map();
  for (const message of messages) {
    if (message.role !== 'assistant' || !Array.isArray(message.content)) continue;
    for (const block of message.content) {
      if (block.type === 'tool_use') names.set(block.id, block.name);
    }
  }
  const last = messages[messages.length - 1];
  if (!Array.isArray(last?.content)) return [];
  return last.content
    .filter(block => block.type === 'tool_result')
    .map(block => ({ tool: names.get(block.tool_use_id) || 'unknown', error: block.is_error === true }));
}
