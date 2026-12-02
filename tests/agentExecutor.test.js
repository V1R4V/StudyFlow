import test from 'node:test';
import assert from 'node:assert/strict';
import { createToolExecutor } from '../src/agent/executor.js';
import { AGENT_TOOLS, toolsForClaude, validateToolInput } from '../src/agent/toolSchemas.js';

function fakeState() {
  const calls = [];
  const state = {
    user: { uid: 'uid-me' },
    today: '2026-12-02',
    timeZone: 'America/Chicago',
    subjects: [{ id: 1, firestoreId: 'math-doc', name: 'Math', color: '#111111', weeklyGoal: 5 }],
    sessions: [{ subjectId: 'math-doc', subjectName: 'Math', date: '2026-12-01', durationSeconds: 3600, notes: 'chapter 3' }],
    planEntries: [],
    reminders: [],
    addSubject: async s => { calls.push(['addSubject', s]); const saved = { ...s, firestoreId: 'new-doc' }; state.subjects = [...state.subjects, saved]; return saved; },
    updateSubject: async (id, u) => { calls.push(['updateSubject', id, u]); },
    addSession: async (id, s) => { calls.push(['addSession', id, s]); },
    upsertPlanEntry: async (key, e) => { calls.push(['upsertPlanEntry', key, e]); },
    addReminder: async f => { calls.push(['addReminder', f]); return 'rem-key'; },
  };
  const executor = createToolExecutor(() => state, { settle: async () => {} });
  const run = (name, input) => executor.run({ type: 'tool_use', id: 'tu1', name, input }).then(r => ({ ...r, data: JSON.parse(r.content) }));
  return { state, calls, run };
}

test('there are no delete tools, and every write tool is marked as a write', () => {
  const names = AGENT_TOOLS.map(t => t.name);
  assert.ok(names.every(n => !/delete|remove|clear|drop|reset/i.test(n)), names.join(','));
  for (const tool of AGENT_TOOLS) {
    assert.ok(['read', 'write'].includes(tool.kind));
    assert.equal(tool.input_schema.additionalProperties, false);
    assert.ok(!('user_id' in tool.input_schema.properties) && !('uid' in tool.input_schema.properties));
  }
  for (const tool of toolsForClaude()) {
    assert.equal(tool.strict, true);
    assert.ok(!('kind' in tool));
    assert.ok(!JSON.stringify(tool.input_schema).match(/"(minimum|maximum|minLength|maxLength|pattern)"/));
  }
});

test('tools cannot touch a subject that is not in the signed-in user\'s list', async () => {
  const { run, calls } = fakeState();
  for (const [name, input] of [
    ['set_plan_hours', { subject_id: 'someone-elses-doc', date: '2026-12-03', hours: 2 }],
    ['log_study_session', { subject_id: 'someone-elses-doc', date: '2026-12-01', minutes: 30 }],
    ['set_subject_goal', { subject_id: 'someone-elses-doc', weekly_goal_hours: 3 }],
    ['create_reminder', { title: 'x', subject_id: 'someone-elses-doc' }],
  ]) {
    const res = await run(name, input);
    assert.equal(res.is_error, true, name);
  }
  assert.equal(calls.length, 0);
});

test('unknown fields like a user id or a path are rejected before anything runs', async () => {
  const { run, calls } = fakeState();
  for (const input of [
    { subject_id: 'math-doc', date: '2026-12-03', hours: 2, userId: 'uid-other' },
    { subject_id: 'math-doc', date: '2026-12-03', hours: 2, path: 'studyflow_v1/uid-other' },
  ]) {
    const res = await run('set_plan_hours', input);
    assert.equal(res.is_error, true);
    assert.match(res.data.error, /Unexpected field/);
  }
  assert.equal((await run('delete_subject', { subject_id: 'math-doc' })).is_error, true);
  assert.equal(calls.length, 0);
});

test('out-of-range values, fake dates and future sessions are rejected', async () => {
  const { run, calls } = fakeState();
  const rejected = [
    ['set_plan_hours', { subject_id: 'math-doc', date: '2026-02-30', hours: 2 }],
    ['set_plan_hours', { subject_id: 'math-doc', date: '2026-12-03', hours: 25 }],
    ['set_plan_hours', { subject_id: 'math-doc', date: '2026-12-03', hours: -1 }],
    ['log_study_session', { subject_id: 'math-doc', date: '2026-12-01', minutes: 1.5 }],
    ['log_study_session', { subject_id: 'math-doc', date: '2026-12-01', minutes: 5000 }],
    ['log_study_session', { subject_id: 'math-doc', date: '2026-12-09', minutes: 30 }],
    ['create_subject', { name: 'x'.repeat(61) }],
    ['create_subject', { name: '   ' }],
    ['create_reminder', { title: 'x', due_time: '09:00' }],
    ['list_sessions', { start_date: '2026-01-01', end_date: '2026-12-31' }],
  ];
  for (const [name, input] of rejected) {
    assert.equal((await run(name, input)).is_error, true, `${name} ${JSON.stringify(input)}`);
  }
  assert.equal(calls.length, 0);
});

test('valid writes go through the app\'s own data functions', async () => {
  const { run, calls } = fakeState();
  assert.equal((await run('set_plan_hours', { subject_id: 'math-doc', date: '2026-12-03', hours: 2.1 })).is_error, undefined);
  assert.deepEqual(calls.at(-1), ['upsertPlanEntry', 'math-doc', { scope: 'once', date: '2026-12-03', hours: 2, keepZero: false }]);

  await run('log_study_session', { subject_id: 'math-doc', date: '2026-12-02', minutes: 45 });
  const [, localId, session] = calls.at(-1);
  assert.equal(localId, 1);
  assert.equal(session.subjectId, 'math-doc');
  assert.equal(session.durationSeconds, 2700);

  const created = await run('create_subject', { name: 'Physics', weekly_goal_hours: 4 });
  assert.equal(created.data.subject.id, 'new-doc');
  // The just-created subject is usable in the same turn.
  assert.equal((await run('set_plan_hours', { subject_id: 'new-doc', date: '2026-12-04', hours: 1 })).is_error, undefined);

  const dup = await run('create_subject', { name: 'math' });
  assert.equal(dup.data.created, false);
});

test('reads return only the signed-in user\'s data from state', async () => {
  const { run } = fakeState();
  const week = await run('get_week_plan', { week_of: '2026-12-02' });
  assert.equal(week.data.week_start, '2026-11-29');
  assert.equal(week.data.subjects[0].days.find(d => d.date === '2026-12-01').logged_hours, 1);
  const sessions = await run('list_sessions', { start_date: '2026-11-25', end_date: '2026-12-02' });
  assert.equal(sessions.data.items.length, 1);
});

test('nothing runs when nobody is signed in', async () => {
  const { state, run, calls } = fakeState();
  state.user = null;
  assert.equal((await run('list_subjects', {})).is_error, true);
  assert.equal((await run('set_plan_hours', { subject_id: 'math-doc', date: '2026-12-03', hours: 1 })).is_error, true);
  assert.equal(calls.length, 0);
});

test('a failing save is reported as an error without internal details', async () => {
  const { state, run } = fakeState();
  state.upsertPlanEntry = async () => { throw new Error('FirebaseError: PERMISSION_DENIED internal'); };
  const res = await run('set_plan_hours', { subject_id: 'math-doc', date: '2026-12-03', hours: 1 });
  assert.equal(res.is_error, true);
  assert.ok(!res.content.includes('PERMISSION_DENIED'));
});

test('validateToolInput rejects non-plain objects', () => {
  assert.equal(validateToolInput('list_subjects', null).ok, false);
  assert.equal(validateToolInput('list_subjects', []).ok, false);
  assert.equal(validateToolInput('list_subjects', JSON.parse('{"__proto__":{"x":1}}')).ok, false);
});
