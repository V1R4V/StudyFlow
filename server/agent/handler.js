// Framework-free request handler for /api/agent, so it can be tested without
// Vercel. Every dependency that touches the network is injected.
//
//   GET  /api/agent  -> { enabled } for the signed-in caller (drives the nav item)
//   POST /api/agent  -> one Claude step: { content, stop_reason }
//
// Order of checks on every request: method, origin, token signature, access
// flag/allowlist, rate limit, body validation. Nothing reaches Claude until
// all of them pass, and the caller's identity only ever comes from the token.
import { AuthError, bearerToken } from './auth.js';
import { isAgentAllowed } from './access.js';
import { ValidationError, validateAgentRequest, summarizeToolActivity } from './validate.js';
import { AGENT_LIMITS, isWriteTool } from '../../src/agent/toolSchemas.js';

function json(status, body, extraHeaders = {}) {
  return {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...extraHeaders },
    body,
  };
}

// Browsers always send Origin on cross-site POSTs; reject any that isn't us.
// (Bearer tokens aren't sent automatically, so this is defence in depth.)
function originAllowed(headers, allowedOrigins) {
  const origin = headers.origin;
  if (!origin) return true;
  let host;
  try { host = new URL(origin).host; } catch { return false; }
  if (host && host === headers.host) return true;
  return allowedOrigins.has(origin);
}

// Steps and writes since the user's last typed message. Recomputed from the
// history the client sends, so a client that skips its own caps still hits
// these: past the limit, Claude is called without tools and has to answer.
function turnUsage(messages) {
  let steps = 0;
  let writes = 0;
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const message = messages[i];
    if (message.role === 'user') {
      const typed = typeof message.content === 'string'
        || message.content.some(block => block.type === 'text');
      if (typed) break;
      continue;
    }
    steps += 1;
    if (Array.isArray(message.content)) {
      writes += message.content.filter(b => b.type === 'tool_use' && isWriteTool(b.name)).length;
    }
  }
  return { steps, writes };
}

const ALLOWED_RESPONSE_BLOCKS = new Set(['text', 'tool_use', 'thinking', 'redacted_thinking', 'fallback']);

export async function handleAgentRequest(req, deps) {
  const { env, verifyToken, limiter, callClaude, accessConfig, log = () => {}, allowedOrigins = new Set() } = deps;
  const headers = Object.fromEntries(
    Object.entries(req.headers || {}).map(([k, v]) => [k.toLowerCase(), Array.isArray(v) ? v[0] : v])
  );

  if (req.method !== 'GET' && req.method !== 'POST') {
    return json(405, { error: 'Method not allowed' }, { Allow: 'GET, POST' });
  }
  if (!originAllowed(headers, allowedOrigins)) return json(403, { error: 'Forbidden' });

  const token = bearerToken(headers);
  if (!token) return json(401, { error: 'Sign in to use the agent' });

  let identity;
  try {
    identity = await verifyToken(token);
  } catch (err) {
    if (err instanceof AuthError) return json(401, { error: 'Sign in to use the agent' });
    log({ evt: 'agent_auth_error', message: String(err?.message || err).slice(0, 200) });
    return json(503, { error: 'Sign-in check is unavailable, try again shortly' });
  }

  const allowed = isAgentAllowed(identity, accessConfig);
  if (req.method === 'GET') return json(200, { enabled: allowed });
  if (!allowed) {
    log({ evt: 'agent_denied', uid: identity.uid });
    return json(403, { error: 'The agent is not enabled for this account' });
  }

  let rate;
  try {
    rate = await limiter.hit(identity.uid);
  } catch (err) {
    // Fail closed: if we can't count, we don't call Claude.
    log({ evt: 'agent_ratelimit_error', uid: identity.uid, message: String(err?.message || err).slice(0, 200) });
    return json(503, { error: 'The agent is busy, try again shortly' });
  }
  if (!rate.allowed) {
    log({ evt: 'agent_rate_limited', uid: identity.uid });
    return json(429, { error: 'Too many requests, slow down a little' }, { 'Retry-After': String(rate.retryAfterSeconds) });
  }

  const contentLength = Number(headers['content-length']);
  if (Number.isFinite(contentLength) && contentLength > AGENT_LIMITS.MAX_BODY_BYTES) {
    return json(413, { error: 'Request is too large' });
  }

  let input;
  try {
    input = validateAgentRequest(req.body, { rawSize: Number.isFinite(contentLength) ? contentLength : undefined });
  } catch (err) {
    if (err instanceof ValidationError) return json(err.status, { error: err.message });
    throw err;
  }

  const usage = turnUsage(input.messages);
  const allowTools = usage.steps < AGENT_LIMITS.MAX_STEPS_PER_TURN && usage.writes < AGENT_LIMITS.MAX_WRITES_PER_TURN;

  let response;
  try {
    response = await callClaude({ messages: input.messages, context: input.context, allowTools, env });
  } catch (err) {
    log({ evt: 'agent_claude_error', uid: identity.uid, status: err?.status ?? null, message: String(err?.message || err).slice(0, 200) });
    return json(502, { error: 'The assistant is unavailable right now, try again shortly' });
  }

  const content = (response.content || []).filter(block => ALLOWED_RESPONSE_BLOCKS.has(block.type));
  const toolCalls = content.filter(b => b.type === 'tool_use').map(b => b.name);

  // Audit log: who, which tools ran and which were requested. No message text,
  // notes or tool inputs, so the log never holds the user's study content.
  log({
    evt: 'agent_step',
    uid: identity.uid,
    toolResults: summarizeToolActivity(input.messages),
    toolCalls,
    allowTools,
    stopReason: response.stop_reason,
    inputTokens: response.usage?.input_tokens ?? null,
    outputTokens: response.usage?.output_tokens ?? null,
  });

  return json(200, { content, stop_reason: response.stop_reason });
}
