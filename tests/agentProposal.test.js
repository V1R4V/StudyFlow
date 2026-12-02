import test from 'node:test';
import assert from 'node:assert/strict';
import { hardenProposal, parseDraft, parseResults, describeAction, cleanText } from '../src/agent/proposal.js';
import { proposalSchema, AGENT_TOOLS, AGENT_LIMITS } from '../src/agent/toolSchemas.js';

const ctx = { subjectIds: ['math-doc', 'bio-doc'], today: '2026-12-02' };
const plan = (hours = 2, subject_id = 'math-doc', date = '2026-12-03') => ({ tool: 'set_plan_hours', input: { subject_id, date, hours } });

test('the proposal schema offers write tools only, each with a closed input', () => {
  const schema = proposalSchema();
  const variants = schema.properties.actions.items.anyOf;
  const writes = AGENT_TOOLS.filter(t => t.kind === 'write').map(t => t.name);
  assert.deepEqual(variants.map(v => v.properties.tool.enum[0]).sort(), [...writes].sort());
  for (const v of variants) {
    assert.equal(v.additionalProperties, false);
    assert.equal(v.properties.input.additionalProperties, false);
  }
  assert.equal(schema.additionalProperties, false);
  assert.ok(!JSON.stringify(schema).match(/delete|remove|user_?id|"uid"|path/i));
});

test('valid changes pass, keep their checked input and get our own ids', () => {
  const out = hardenProposal({ reply: 'Here is a plan.', actions: [plan(2), plan(1.5, 'bio-doc')] }, ctx);
  assert.equal(out.reply, 'Here is a plan.');
  assert.deepEqual(out.actions.map(a => a.id), ['a1', 'a2']);
  assert.deepEqual(out.actions[1].input, { subject_id: 'bio-doc', date: '2026-12-03', hours: 1.5 });
  assert.equal(out.dropped, 0);
});

test('read tools, unknown tools, extra fields and bad values are dropped', () => {
  const out = hardenProposal({
    reply: 'x',
    actions: [
      { tool: 'list_subjects', input: {} },
      { tool: 'delete_subject', input: { subject_id: 'math-doc' } },
      { tool: 'set_plan_hours', input: { subject_id: 'math-doc', date: '2026-12-03', hours: 2, userId: 'someone' } },
      { tool: 'set_plan_hours', input: { subject_id: 'math-doc', date: '2026-02-30', hours: 2 } },
      { tool: 'set_plan_hours', input: { subject_id: 'math-doc', date: '2026-12-03', hours: 99 } },
      { tool: 'set_plan_hours', input: 'not an object' },
      'not an action',
      null,
      plan(1),
    ],
  }, ctx);
  assert.equal(out.actions.length, 1);
  assert.equal(out.dropped, 8);
});

test('changes for a subject the owner does not have are dropped', () => {
  const out = hardenProposal({ reply: '', actions: [plan(2, 'someone-elses-doc'), { tool: 'create_reminder', input: { title: 'x', subject_id: 'nope' } }] }, ctx);
  assert.equal(out.actions.length, 0);
  assert.equal(out.dropped, 2);
});

test('study can only be logged for today or earlier', () => {
  const log = date => ({ tool: 'log_study_session', input: { subject_id: 'math-doc', date, minutes: 30 } });
  const out = hardenProposal({ reply: '', actions: [log('2026-12-02'), log('2026-12-03')] }, ctx);
  assert.deepEqual(out.actions.map(a => a.input.date), ['2026-12-02']);
  assert.equal(hardenProposal({ actions: [log('2026-12-01')] }, { ...ctx, today: 'garbage' }).actions.length, 0);
});

test('at most 12 changes are kept', () => {
  const actions = Array.from({ length: 20 }, () => plan(1));
  const out = hardenProposal({ reply: '', actions }, ctx);
  assert.equal(out.actions.length, AGENT_LIMITS.MAX_WRITES_PER_TURN);
  assert.equal(out.dropped, 8);
});

test('text is stripped of control and direction characters and capped', () => {
  assert.equal(cleanText('a\u0000b‮c\nd', 100), 'abc\nd');
  assert.equal(cleanText('x'.repeat(50), 10).length, 10);
  assert.equal(cleanText(42, 10), '');
  const out = hardenProposal({ reply: 'y'.repeat(10_000), actions: [{ tool: 'create_reminder', input: { title: '\u0007 ' } }] }, ctx);
  assert.equal(out.reply.length, AGENT_LIMITS.MAX_REPLY_CHARS);
  assert.equal(out.actions.length, 0);
});

test('garbage never throws', () => {
  for (const raw of [null, undefined, 'text', 3, [], { actions: 'x' }, { reply: {}, actions: [{}] }]) {
    const out = hardenProposal(raw, ctx);
    assert.ok(Array.isArray(out.actions));
  }
  assert.equal(parseDraft('{not json', ctx), null);
  assert.equal(parseDraft('', ctx), null);
});

test('a stored draft keeps its ids when re-checked, even if one change is now refused', () => {
  const stored = JSON.stringify(hardenProposal({ reply: 'r', actions: [plan(1), plan(2, 'bio-doc'), plan(3)] }, ctx));
  const later = parseDraft(stored, { subjectIds: ['math-doc'], today: '2026-12-02' });
  assert.deepEqual(later.actions.map(a => a.id), ['a1', 'a3']);
  assert.equal(later.dropped, 1);
  // A tampered draft can't bring in odd ids or duplicates.
  const tampered = parseDraft(JSON.stringify({ reply: '', actions: [{ ...plan(1), id: 'a1' }, { ...plan(1), id: 'a1' }, { ...plan(1), id: '__proto__' }] }), ctx);
  assert.deepEqual(tampered.actions.map(a => a.id), ['a1', 'a2', 'a3']);
});

test('results only keep known ids and states', () => {
  const parsed = parseResults(JSON.stringify({
    a1: { status: 'done' }, a2: { status: 'failed', error: 'nope' }, a13: { status: 'done' },
    a3: { status: 'hacked' }, __proto__: { status: 'done' }, a4: 'done',
  }));
  assert.deepEqual(parsed, { a1: { status: 'done' }, a2: { status: 'failed', error: 'nope' } });
  assert.deepEqual(parseResults('nope'), {});
});

test('changes are described from their checked input and the owner\'s subject names', () => {
  const name = id => (id === 'math-doc' ? 'Math' : 'a subject');
  assert.equal(describeAction(plan(2), name), 'Plan 2h of Math on 2026-12-03');
  assert.equal(describeAction(plan(0), name), 'Clear the Math plan on 2026-12-03');
  assert.equal(describeAction({ tool: 'log_study_session', input: { subject_id: 'math-doc', date: '2026-12-01', minutes: 45 } }, name), 'Log 45 min of Math on 2026-12-01');
});
