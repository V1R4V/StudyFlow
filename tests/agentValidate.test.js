import test from 'node:test';
import assert from 'node:assert/strict';
import { validateAgentRequest, ValidationError, summarizeToolActivity } from '../server/agent/validate.js';

const context = { today: '2026-12-02', timeZone: 'America/Chicago' };
const bad = (body, status = 400) => assert.throws(() => validateAgentRequest(body), e => e instanceof ValidationError && e.status === status);

test('accepts a normal tool round trip', () => {
  const body = {
    messages: [
      { role: 'user', content: 'Plan' },
      { role: 'assistant', content: [{ type: 'thinking', thinking: '', signature: 'sig' }, { type: 'tool_use', id: 't1', name: 'list_subjects', input: {} }] },
      { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't1', content: '{"items":[]}' }] },
    ],
    context,
  };
  assert.deepEqual(validateAgentRequest(body).context, context);
  assert.deepEqual(summarizeToolActivity(body.messages), [{ tool: 'list_subjects', error: false }]);
});

test('rejects malformed conversations', () => {
  bad(null);
  bad({ messages: [], context });
  bad({ messages: [{ role: 'assistant', content: 'hi' }], context });
  bad({ messages: [{ role: 'user', content: 'a' }, { role: 'user', content: 'b' }], context });
  bad({ messages: [{ role: 'user', content: 'a' }, { role: 'assistant', content: 'b' }], context });
  bad({ messages: [{ role: 'user', content: '   ' }], context });
  bad({ messages: [{ role: 'user', content: 'a', name: 'x' }], context });
  bad({ messages: [{ role: 'user', content: [{ type: 'image', source: {} }] }], context });
  bad({ messages: [{ role: 'user', content: [{ type: 'document', source: {} }] }], context });
});

test('tool results must answer a tool call from the previous turn and be plain text', () => {
  const call = { role: 'assistant', content: [{ type: 'tool_use', id: 't1', name: 'list_subjects', input: {} }] };
  bad({ messages: [{ role: 'user', content: 'a' }, call, { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'other', content: 'x' }] }], context });
  bad({ messages: [{ role: 'user', content: 'a' }, call, { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't1', content: [{ type: 'image', source: {} }] }] }], context });
  bad({ messages: [{ role: 'user', content: 'a' }, call, { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't1', content: 'x', cache_control: {} }] }], context });
  bad({ messages: [{ role: 'user', content: 'a' }, call, { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't1', content: 'x'.repeat(30000) }] }], context }, 413);
});

test('assistant history only carries known block types and our own tools', () => {
  bad({ messages: [{ role: 'user', content: 'a' }, { role: 'assistant', content: [{ type: 'server_tool_use', id: 's', name: 'web_search', input: {} }] }, { role: 'user', content: 'b' }], context });
  bad({ messages: [{ role: 'user', content: 'a' }, { role: 'assistant', content: [{ type: 'tool_use', id: 's', name: 'run_sql', input: {} }] }, { role: 'user', content: 'b' }], context });
});

test('context must be a real date and a real time zone, and nothing else', () => {
  const msgs = [{ role: 'user', content: 'a' }];
  bad({ messages: msgs, context: { today: '2026-02-30', timeZone: 'UTC' } });
  bad({ messages: msgs, context: { today: '2026-12-02', timeZone: 'Mars/Base' } });
  bad({ messages: msgs, context: { today: '2026-12-02', timeZone: 'UTC', uid: 'x' } });
  bad({ messages: msgs });
});

test('too many messages is a 413', () => {
  const messages = [];
  for (let i = 0; i < 81; i += 1) messages.push({ role: i % 2 ? 'assistant' : 'user', content: 'x' });
  bad({ messages, context }, 413);
});
