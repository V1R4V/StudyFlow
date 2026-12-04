import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { existsSync } from 'node:fs';
import { claudeArgs, childEnv, runClaude, parseClaudeOutput, explainFailure, modelOf } from '../worker/claude.mjs';
import { codexArgs, codexSchema, parseCodexOutput } from '../worker/codex.mjs';

test('Codex uses a constrained non-interactive session and parses its proposal', () => {
  const args = codexArgs({ model: 'gpt-5.3-codex', schemaPath: '/tmp/schema.json', outputPath: '/tmp/result.json' });
  assert.ok(args.includes('--ignore-user-config'));
  assert.ok(args.includes('shell_tool'));
  assert.ok(args.includes('--output-schema'));
  assert.deepEqual(parseCodexOutput('{"reply":"Hello","actions":[]}'), { reply: 'Hello', actions: [] });
  const input = codexSchema().properties.actions.items.anyOf[0].properties.input;
  assert.deepEqual(input.required.sort(), Object.keys(input.properties).sort());
  assert.deepEqual(parseCodexOutput('{"reply":"OK","actions":[{"tool":"create_subject","input":{"name":"Math","color":null}}]}').actions[0].input, { name: 'Math' });
  assert.throws(() => parseCodexOutput('bad'), /unreadable/);
});
import { checkJob, checkOwnerUid, MAX_JOB_AGE_MS } from '../worker/guard.mjs';
import { buildPrompt, historyFromJobs, MAX_PROMPT_CHARS, promptParts, SYSTEM_PROMPT } from '../worker/prompt.mjs';
import { buildSnapshot, todayIn } from '../src/agent/snapshot.js';

function fakeSpawn({ stdout = '', stderr = '', code = 0, hang = false } = {}) {
  const calls = [];
  const spawn = (bin, args, options) => {
    const child = new EventEmitter();
    child.stdout = new EventEmitter();
    child.stderr = new EventEmitter();
    child.killed = [];
    child.kill = signal => { child.killed.push(signal); if (signal === 'SIGTERM') setImmediate(() => child.emit('close', null)); };
    const call = { bin, args, options, child, stdin: '' };
    calls.push(call);
    child.stdin = { on() {}, end(data) {
      call.stdin = data;
      call.cwdExisted = existsSync(options.cwd);
      if (hang) return;
      setImmediate(() => {
        if (stdout) child.stdout.emit('data', stdout);
        if (stderr) child.stderr.emit('data', stderr);
        child.emit('close', code);
      });
    } };
    return child;
  };
  return { spawn, calls };
}

const ok = obj => JSON.stringify({ type: 'result', subtype: 'success', is_error: false, result: JSON.stringify(obj), structured_output: obj });

test('Claude runs with no tools, no MCP, no settings, plugins or hooks, and no saved session', () => {
  const args = claudeArgs();
  for (const flag of ['--print', '--safe-mode', '--restricted', '--strict-mcp-config', '--disable-slash-commands', '--no-session-persistence']) {
    assert.ok(args.includes(flag), flag);
  }
  assert.equal(args[args.indexOf('--tools') + 1], '');
  assert.equal(args[args.indexOf('--mcp-config') + 1], '{"mcpServers":{}}');
  assert.equal(args[args.indexOf('--permission-prompts') + 1], 'none');
  assert.equal(args[args.indexOf('--system-prompt') + 1], SYSTEM_PROMPT);
  assert.ok(JSON.parse(args[args.indexOf('--json-schema') + 1]).properties.actions);
  assert.ok(!args.some(a => /dangerously|bypassPermissions|--add-dir|--allowedTools/.test(a)));
  assert.deepEqual(claudeArgs({ model: 'sonnet' }).slice(-2), ['--model', 'sonnet']);
  assert.throws(() => claudeArgs({ model: 'x --dangerously-skip-permissions' }));
  assert.deepEqual(claudeArgs({ effort: 'medium' }).slice(-2), ['--effort', 'medium']);
  assert.throws(() => claudeArgs({ effort: 'medium --x' }));
});

test('the child gets no API key, so it signs in with the Claude subscription', () => {
  const env = childEnv({ PATH: '/bin', HOME: '/Users/me', ANTHROPIC_API_KEY: 'sk-ant-x', ANTHROPIC_AUTH_TOKEN: 't', ANTHROPIC_BASE_URL: 'https://evil', GOOGLE_APPLICATION_CREDENTIALS: '/k.json', STUDYFLOW_OWNER_UID: 'u' });
  assert.deepEqual(env, { PATH: '/bin', HOME: '/Users/me' });
});

test('runClaude sends the prompt on stdin from an empty temp folder and returns the structured answer', async () => {
  const answer = { reply: 'hi', actions: [] };
  const stdout = JSON.stringify({ ...JSON.parse(ok(answer)), modelUsage: { 'claude-sonnet-5-5': { costUSD: 0 } } });
  const { spawn, calls } = fakeSpawn({ stdout });
  const result = await runClaude('PROMPT', { spawn, env: { PATH: '/bin', HOME: '/h', ANTHROPIC_API_KEY: 'sk' } });
  assert.deepEqual(result, { proposal: answer, model: 'claude-sonnet-5-5', usage: null });
  assert.equal(calls[0].bin, 'claude');
  assert.equal(calls[0].stdin, 'PROMPT');
  assert.ok(calls[0].cwdExisted);
  assert.ok(!existsSync(calls[0].options.cwd), 'temp folder removed');
  assert.ok(!('ANTHROPIC_API_KEY' in calls[0].options.env));
  assert.ok(!calls[0].args.includes('PROMPT'), 'prompt never goes on the command line');
});

test('failures become friendly messages without the CLI\'s own text', async () => {
  const { spawn } = fakeSpawn({ stderr: 'Error: Invalid API key · Please run /login for account me@example.com', code: 1 });
  await assert.rejects(runClaude('p', { spawn, env: {} }), err => /sign-in needs attention/.test(err.message) && !/example\.com/.test(err.message));
  assert.match(explainFailure('Claude AI usage limit reached'), /usage limit/);
  assert.match(explainFailure("error: unknown option '--safe-mode'"), /Update Claude Code/);
  assert.match(explainFailure('something else'), /could not finish/);
  const errorResult = JSON.stringify({ type: 'result', subtype: 'success', is_error: true, result: 'Not logged in' });
  assert.throws(() => parseClaudeOutput(errorResult), /sign-in/);
});

test('the answering model comes from the CLI usage, and anything odd is left out', () => {
  assert.equal(modelOf(JSON.stringify({ modelUsage: { 'claude-opus-5-5': {} } })), 'claude-opus-5-5');
  assert.equal(modelOf(JSON.stringify({ modelUsage: { 'bad id with spaces': {}, 'claude-haiku-5-5': {} } })), 'claude-haiku-5-5');
  assert.equal(modelOf(JSON.stringify({ result: 'no usage here' })), '');
  assert.equal(modelOf('not json'), '');
});

test('a run that hangs is stopped', async () => {
  const { spawn, calls } = fakeSpawn({ hang: true });
  await assert.rejects(runClaude('p', { spawn, env: {}, timeoutMs: 20 }), /too long/);
  assert.deepEqual(calls[0].child.killed[0], 'SIGTERM');
});

test('output without structured_output falls back to JSON in the result text', () => {
  const text = JSON.stringify({ type: 'result', subtype: 'success', is_error: false, result: '```json\n{"reply":"x","actions":[]}\n```' });
  assert.deepEqual(parseClaudeOutput(text), { reply: 'x', actions: [] });
  assert.throws(() => parseClaudeOutput('not json'), /unreadable/);
  assert.throws(() => parseClaudeOutput(JSON.stringify({ subtype: 'success', result: 'plain words' })), /unreadable/);
});

test('jobs are checked before a Claude run', () => {
  const now = Date.parse('2026-12-02T18:00:00Z');
  const at = ms => ({ toMillis: () => ms });
  assert.deepEqual(checkJob({ message: ' plan my week ', context: { timeZone: 'America/Chicago' }, createdAt: at(now - 1000) }, now),
    { message: 'plan my week', timeZone: 'America/Chicago' });
  assert.equal(checkJob({ message: 'x', context: { timeZone: 'Not/AZone' } }, now).timeZone, 'UTC');
  assert.throws(() => checkJob({ message: '  ', context: {} }, now), /empty/);
  assert.throws(() => checkJob({ message: 'x', createdAt: at(now - MAX_JOB_AGE_MS - 1) }, now), /waited too long/);
  assert.throws(() => checkJob(null, now));
});

test('the worker refuses to start without a plausible owner uid', () => {
  assert.throws(() => checkOwnerUid('GMAIL_UID'), /still a placeholder/);
  assert.equal(checkOwnerUid('AbCdEf0123456789xyz'), 'AbCdEf0123456789xyz');
  for (const bad of [undefined, '', 'short', '../other', 'uid/with/slash', 'a'.repeat(200)]) assert.throws(() => checkOwnerUid(bad));
});

test('history comes from this chat\'s answered jobs, oldest first, and skips the current and archived ones', () => {
  const draft = JSON.stringify({ reply: 'Planned.', actions: [{ id: 'a1', tool: 'set_plan_hours', input: { subject_id: 'm', date: '2026-12-03', hours: 2 } }] });
  const jobs = [
    { id: 'now', data: { status: 'processing', message: 'current' } },
    { id: 'j3', data: { status: 'done', message: 'second', draftJson: draft, resultsJson: '{"a1":{"status":"done"}}' } },
    { id: 'j2', data: { status: 'review', archived: true, message: 'old chat', draftJson: draft } },
    { id: 'j1', data: { status: 'review', message: 'first', draftJson: draft } },
    { id: 'j0', data: { status: 'error', message: 'failed', error: 'x' } },
  ];
  const history = historyFromJobs(jobs, 'now', { subjectIds: ['m'], subjectName: () => 'Math', today: '2026-12-02' });
  assert.deepEqual(history.map(t => t.student), ['first', 'second']);
  assert.deepEqual(history[1].proposed_changes, [{ change: 'Plan 2h of Math on 2026-12-03', outcome: 'done' }]);
  assert.equal(history[0].proposed_changes[0].outcome, 'not decided');
});

test('history stays inside the chat being answered', () => {
  const draft = JSON.stringify({ reply: 'ok', actions: [] });
  const jobs = [
    { id: 'now', data: { chatId: 'a', status: 'processing', message: 'current' } },
    { id: 'j3', data: { chatId: 'b', status: 'review', message: 'other chat', draftJson: draft } },
    { id: 'j2', data: { chatId: 'a', status: 'review', message: 'same chat', draftJson: draft } },
    { id: 'j1', data: { status: 'review', message: 'before chats', draftJson: draft } },
  ];
  const opts = { subjectIds: [], subjectName: () => 'x', today: '2026-12-02' };
  assert.deepEqual(historyFromJobs(jobs, 'now', { ...opts, chatId: 'a' }).map(t => t.student), ['same chat']);
  assert.deepEqual(historyFromJobs(jobs, 'now', opts).map(t => t.student), ['before chats']);
});

test('the snapshot holds only the owner\'s planning data, and the prompt stays within its size cap', () => {
  const snapshot = buildSnapshot({
    subjects: [{ id: 1, firestoreId: 'm', name: 'Math', weeklyGoal: 5, dailyGoal: 1 }],
    sessions: [
      { subjectId: 'm', subjectName: 'Math', date: '2026-12-01', durationSeconds: 3600, notes: 'private note' },
      { subjectId: 'm', subjectName: 'Math', date: '2026-10-01', durationSeconds: 3600 },
    ],
    planEntries: [{ subjectId: 'm', scope: 'once', date: '2026-12-03', hours: 2 }],
    reminders: [{ title: 'Quiz', dueDate: '2026-12-04', done: false }, { title: 'Old', done: true }],
    today: '2026-12-02',
    timeZone: 'America/Chicago',
  });
  assert.equal(snapshot.this_week.start, '2026-11-29');
  assert.equal(snapshot.next_week.start, '2026-12-06');
  assert.deepEqual(snapshot.planned_hours_by_date, { '2026-12-03': { m: 2 } });
  assert.deepEqual(snapshot.logged_hours_by_date, { '2026-12-01': { m: 1 } });
  assert.equal(snapshot.subjects[0].this_week_planned_hours, 2);
  assert.equal(snapshot.recent_sessions.length, 1);
  assert.deepEqual(snapshot.open_reminders.map(r => r.title), ['Quiz']);
  assert.ok(!JSON.stringify(snapshot).includes('private note'));

  const big = { ...snapshot, recent_sessions: Array.from({ length: 5000 }, () => ({ date: '2026-12-01', subject_id: 'm', subject: 'Math', minutes: 60 })) };
  const history = Array.from({ length: 8 }, () => ({ student: 'x'.repeat(4000), assistant: 'y'.repeat(4000), proposed_changes: [] }));
  const prompt = buildPrompt({ message: 'plan', history, snapshot: big });
  assert.ok(prompt.length <= MAX_PROMPT_CHARS);
  assert.equal(JSON.parse(prompt).latest_message, 'plan');
});

test('today comes from the owner\'s time zone, with UTC for an unknown zone', () => {
  const now = new Date('2026-12-03T03:00:00Z');
  assert.deepEqual(todayIn('America/Chicago', now), { today: '2026-12-02', timeZone: 'America/Chicago' });
  assert.deepEqual(todayIn('Mars/Base', now), { today: '2026-12-03', timeZone: 'UTC' });
});

test('promptParts measures each part of the built prompt', () => {
  const snapshot = { today: '2026-12-03', subjects: [{ id: 's1', name: 'CS 571' }], canvas: { items: [{ title: 'HW 9' }] } };
  const prompt = buildPrompt({ message: 'plan my week', history: [], snapshot });
  const parts = promptParts(prompt);
  assert.equal(parts.instructions, SYSTEM_PROMPT.length);
  assert.equal(parts.message, 'plan my week'.length);
  assert.equal(parts.canvas, JSON.stringify(snapshot.canvas).length);
  assert.equal(parts.calendar, 0);
  assert.equal(parts.history, 0);
  assert.ok(parts.data > 0);
});
