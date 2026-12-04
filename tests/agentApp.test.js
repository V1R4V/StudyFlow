import test from 'node:test';
import assert from 'node:assert/strict';
import { chatContext, contextParts, dayTotals, formatCost, formatDuration, formatTokens, readUsage } from '../src/agent/usage.js';
import { explainJobError, stageOf } from '../src/agent/jobStatus.js';
import { arrangeChats, metaDoc, movePinned } from '../src/agent/chats.js';
import { parseResults, readUndo } from '../src/agent/proposal.js';
import { createToolExecutor } from '../src/agent/executor.js';
import { usageOf } from '../worker/claude.mjs';
import { codexArgs, codexUsage } from '../worker/codex.mjs';

const at = ms => ({ toMillis: () => ms });

test('usage reads what the worker stored and formats it for one line', () => {
  assert.equal(readUsage(null), null);
  assert.equal(readUsage({}), null);
  const u = readUsage({ inputTokens: 12, cacheReadTokens: 9000, cacheWriteTokens: 3000, outputTokens: 640, costUsd: 0.0412, durationMs: 18_400, contextWindow: 1_000_000, junk: 'x' });
  assert.deepEqual(u, { input: 12, cacheRead: 9000, cacheWrite: 3000, output: 640, costUsd: 0.0412, durationMs: 18_400, contextWindow: 1_000_000 });
  assert.equal(readUsage({ inputTokens: -5, outputTokens: 'lots' }), null);
  assert.equal(formatTokens(640), '640');
  assert.equal(formatTokens(12_012), '12k');
  assert.equal(formatTokens(1500), '1.5k');
  assert.equal(formatTokens(2000), '2k');
  assert.equal(formatTokens(1_000_000), '1M');
  assert.equal(formatCost(0), '');
  assert.equal(formatCost(0.004), '<$0.01');
  assert.equal(formatCost(0.0412), '$0.04');
  assert.equal(formatDuration(18_400), '18s');
  assert.equal(formatDuration(95_000), '1m 35s');
});

test('chat context is the latest answered request, against its window', () => {
  const jobs = [
    { usage: { inputTokens: 10, cacheReadTokens: 1000, outputTokens: 100, contextWindow: 1_000_000 } },
    { usage: { inputTokens: 20, cacheReadTokens: 4000, cacheWriteTokens: 980, outputTokens: 500, contextWindow: 1_000_000 } },
    { status: 'processing' },
  ];
  assert.deepEqual(chatContext(jobs), { used: 5500, window: 1_000_000, share: 0.0055 });
  assert.deepEqual(chatContext([{ usage: { inputTokens: 900, outputTokens: 100 } }]), { used: 1000, window: 0, share: null });
  assert.equal(chatContext([{ status: 'queued' }]), null);
});

test('day totals count only requests since the start of the day', () => {
  const start = 1_000_000;
  const totals = dayTotals([
    { createdAt: at(start + 5), usage: { inputTokens: 100, outputTokens: 50, costUsd: 0.02 } },
    { createdAt: at(start + 9), usage: { inputTokens: 300, outputTokens: 10, costUsd: 0.01 } },
    { createdAt: at(start - 1), usage: { inputTokens: 999, outputTokens: 999, costUsd: 9 } },
    { createdAt: null },
  ], start);
  assert.equal(totals.requests, 3);
  assert.equal(totals.tokens, 460);
  assert.ok(Math.abs(totals.costUsd - 0.03) < 1e-9);
});

test('errors name what broke and the fix the card offers', () => {
  assert.equal(explainJobError('Claude usage limit reached for this model. Pick another model or try again later.').fix, 'other-model');
  const signIn = explainJobError('Claude sign-in needs attention on your Mac. Run claude there and sign in.');
  assert.equal(signIn.fix, 'mac');
  assert.equal(signIn.command, 'claude');
  assert.equal(explainJobError('Codex sign-in needs attention on your Mac. Run codex login.').command, 'codex login');
  assert.equal(explainJobError('Update Claude Code on your Mac (claude update), then try again.').command, 'claude update');
  assert.equal(explainJobError('Canvas is enabled, but its access token is missing on your Mac. Open Settings for setup.').fix, 'settings');
  assert.match(explainJobError('Claude took too long. Try a smaller request.').hint, /one day/);
  const plain = explainJobError('');
  assert.equal(plain.fix, 'retry');
  assert.ok(plain.detail);
});

test('the live step falls back to reading until the worker reports one', () => {
  assert.equal(stageOf({ status: 'queued', stage: 'thinking' }), 'queued');
  assert.equal(stageOf({ status: 'processing' }), 'reading');
  assert.equal(stageOf({ status: 'processing', stage: 'canvas' }), 'canvas');
  assert.equal(stageOf({ status: 'processing', stage: '<script>' }), 'reading');
});

test('chats split into pinned (student order), recent (newest first) and archived', () => {
  const chats = [
    { id: 'a', title: 'Plan my day.', updatedAt: 30 },
    { id: 'b', title: 'Plan my week.', updatedAt: 20 },
    { id: 'c', title: 'Reminders', updatedAt: 10 },
    { id: 'd', title: 'Old', updatedAt: 5 },
  ];
  const meta = { c: { pinned: true, order: 0 }, b: { pinned: true, order: 1, title: '  Finals week  ' }, d: { archived: true } };
  const { pinned, recent, archived } = arrangeChats(chats, meta);
  assert.deepEqual(pinned.map(c => c.id), ['c', 'b']);
  assert.equal(pinned[1].title, 'Finals week');
  assert.equal(pinned[1].autoTitle, 'Plan my week.');
  assert.deepEqual(recent.map(c => c.id), ['a']);
  assert.deepEqual(archived.map(c => c.id), ['d']);
});

test('moving a pinned chat returns only the orders that changed', () => {
  const pinned = [{ id: 'x', order: 0 }, { id: 'y', order: 1 }, { id: 'z', order: 2 }];
  assert.deepEqual(movePinned(pinned, 'z', 0), [['z', 0], ['x', 1], ['y', 2]]);
  assert.deepEqual(movePinned(pinned, 'x', 1), [['y', 0], ['x', 1]]);
  assert.deepEqual(movePinned(pinned, 'new', 99), [['new', 3]]);
  assert.deepEqual(metaDoc({ pinned: true, order: 2, title: 'a' }, { title: ` ${'b'.repeat(100)} ` }), { title: 'b'.repeat(80), pinned: true, order: 2, archived: false });
});

test('stored undo data is checked field by field before it is used', () => {
  assert.deepEqual(readUndo({ op: 'reminder', key: 'rem_1' }), { op: 'reminder', key: 'rem_1' });
  assert.equal(readUndo({ op: 'reminder', key: '../users/x' }), null);
  assert.deepEqual(readUndo({ op: 'plan', subject_id: 'math-doc', date: '2026-12-03', hours: 1.5, extra: 1 }), { op: 'plan', subject_id: 'math-doc', date: '2026-12-03', hours: 1.5 });
  assert.equal(readUndo({ op: 'plan', subject_id: 'math-doc', date: '2026-12-03', hours: 99 }), null);
  assert.equal(readUndo({ op: 'drop_database' }), null);
  const results = parseResults(JSON.stringify({
    a1: { status: 'done', undo: { op: 'session', id: 1765000000000 } },
    a2: { status: 'undone' },
    a3: { status: 'skipped', undo: { op: 'session', id: 1 } },
  }));
  assert.deepEqual(results, { a1: { status: 'done', undo: { op: 'session', id: 1765000000000 } }, a2: { status: 'undone' }, a3: { status: 'skipped' } });
});

function fakeState() {
  const calls = [];
  const state = {
    user: { uid: 'uid-me' },
    today: '2026-12-02',
    timeZone: 'America/Chicago',
    subjects: [{ id: 1, firestoreId: 'math-doc', name: 'Math', color: '#111111', weeklyGoal: 5, dailyGoal: 1 }],
    sessions: [],
    planEntries: [{ subjectId: 'math-doc', scope: 'once', date: '2026-12-03', hours: 1 }],
    reminders: [],
    addSubject: async s => { const saved = { ...s, firestoreId: 'new-doc' }; state.subjects = [...state.subjects, saved]; return saved; },
    updateSubject: async (id, u) => { calls.push(['updateSubject', id, u]); },
    deleteSubject: async id => { calls.push(['deleteSubject', id]); },
    addSession: async (id, s) => { state.sessions = [...state.sessions, s]; },
    deleteSession: async id => { calls.push(['deleteSession', id]); },
    upsertPlanEntry: async (key, e) => { calls.push(['upsertPlanEntry', key, e]); },
    addReminder: async () => { state.reminders = [{ key: 'rem-key' }]; return 'rem-key'; },
    removeReminder: async key => { calls.push(['removeReminder', key]); },
  };
  const executor = createToolExecutor(() => state, { settle: async () => {} });
  const apply = async (name, input) => JSON.parse((await executor.run({ id: 't', name, input })).content).undo;
  return { state, calls, apply, undo: executor.undo };
}

test('every applied change can be undone through the app\'s own functions', async () => {
  const { calls, apply, undo, state } = fakeState();
  await undo(await apply('set_plan_hours', { subject_id: 'math-doc', date: '2026-12-03', hours: 3 }));
  assert.deepEqual(calls.at(-1), ['upsertPlanEntry', 'math-doc', { scope: 'once', date: '2026-12-03', hours: 1, keepZero: true }]);
  await undo(await apply('set_subject_goal', { subject_id: 'math-doc', weekly_goal_hours: 9 }));
  assert.deepEqual(calls.at(-1), ['updateSubject', 1, { weeklyGoal: 5, dailyGoal: 1 }]);
  await undo(await apply('create_reminder', { title: 'Essay' }));
  assert.deepEqual(calls.at(-1), ['removeReminder', 'rem-key']);
  const session = await apply('log_study_session', { subject_id: 'math-doc', date: '2026-12-02', minutes: 30 });
  await undo(session);
  assert.deepEqual(calls.at(-1), ['deleteSession', session.id]);
  const subject = await apply('create_subject', { name: 'Physics' });
  state.sessions = [...state.sessions, { subjectId: 'new-doc' }];
  await assert.rejects(undo(subject), /logged time/);
  state.sessions = [];
  await undo(subject);
  assert.deepEqual(calls.at(-1), ['deleteSubject', subject.id]);
  await assert.rejects(undo({ op: 'nope' }), /cannot be undone/);
});

test('an undo of something already gone succeeds without touching anything', async () => {
  const { calls, undo } = fakeState();
  await undo({ op: 'reminder', key: 'gone' });
  await undo({ op: 'session', id: 42 });
  await undo({ op: 'subject', id: 42 });
  assert.equal(calls.length, 0);
});

test('Claude usage is summed over models; Codex usage comes from its event stream', () => {
  const stdout = JSON.stringify({
    total_cost_usd: 0.0412345678,
    usage: { input_tokens: 1 },
    modelUsage: {
      'claude-sonnet-5-5': { inputTokens: 12, outputTokens: 600, cacheReadInputTokens: 9000, cacheCreationInputTokens: 3000, contextWindow: 1_000_000 },
      'claude-haiku-5-5': { inputTokens: 100, outputTokens: 40, contextWindow: 200_000 },
    },
  });
  assert.deepEqual(usageOf(stdout), { inputTokens: 112, cacheReadTokens: 9000, cacheWriteTokens: 3000, outputTokens: 640, costUsd: 0.041235, contextWindow: 1_000_000 });
  assert.equal(usageOf('{"result":"x"}'), null);
  assert.equal(usageOf('nope'), null);
  const events = ['{"type":"thread.started"}', 'garbage', '{"type":"turn.completed","usage":{"input_tokens":5000,"cached_input_tokens":4000,"output_tokens":300}}'].join('\n');
  assert.deepEqual(codexUsage(events), { inputTokens: 1000, cacheReadTokens: 4000, cacheWriteTokens: 0, outputTokens: 300, costUsd: 0, contextWindow: 0 });
  assert.equal(codexUsage(events, 272000).contextWindow, 272000);
  assert.equal(codexUsage(''), null);
  assert.ok(codexArgs({ model: 'gpt-6-luna', schemaPath: '/s', outputPath: '/o' }).includes('--json'));
});

test('the step trail keeps pipeline order, latest notes, and fills in the first step', async () => {
  const { addStage } = await import('../src/agent/jobStatus.js');
  let trail = addStage([], 'thinking', 'With Sonnet');
  assert.deepEqual(trail.map(s => s.key), ['reading', 'thinking']);
  trail = addStage(trail, 'canvas', '6 assignments due');
  trail = addStage(trail, 'canvas', '');
  assert.deepEqual(trail, [{ key: 'reading', note: '' }, { key: 'canvas', note: '6 assignments due' }, { key: 'thinking', note: 'With Sonnet' }]);
  assert.equal(addStage(trail, 'queued'), trail);
});

test('contextParts splits the reported prompt by part and keeps totals exact', () => {
  const usage = { inputTokens: 1000, cacheReadTokens: 9000, outputTokens: 500, contextWindow: 272000,
    parts: { instructions: 7000, data: 14000, canvas: 3500, calendar: 0, history: 7000, message: 350 } };
  const { rows, estimated } = contextParts([{ usage }]);
  const by = Object.fromEntries(rows.map(r => [r.key, r.tokens]));
  assert.equal(estimated, true);
  assert.equal(by.instructions, 2000);
  assert.equal(by.calendar, undefined); // empty parts are left out
  assert.equal(by.reply, 500);
  const sent = rows.filter(r => r.key !== 'reply').reduce((sum, r) => sum + r.tokens, 0);
  assert.equal(sent, 10000); // parts plus the model's own setup add up to the reported prompt
  const old = contextParts([{ usage: { inputTokens: 800, outputTokens: 50 } }]);
  assert.deepEqual(old.rows.map(r => r.key), ['request', 'reply']);
  assert.equal(old.estimated, false);
  assert.equal(contextParts([{ status: 'queued' }]), null);
});

test('contextParts never shows more sent tokens than the model reported', () => {
  const { rows } = contextParts([{ usage: { inputTokens: 100, outputTokens: 0, parts: { data: 35000 } } }]);
  assert.deepEqual(rows, [{ key: 'data', label: 'Your study data', tokens: 100 }]);
});
