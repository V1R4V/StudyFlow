import test from 'node:test';
import assert from 'node:assert/strict';
import { canvasForAgent, isDuplicateReminder, localDateTime, readCalendarContext } from '../src/agent/sources.js';
import { createToolExecutor } from '../src/agent/executor.js';

test('Canvas due times read in the student zone, and tracked ones are marked', () => {
  assert.deepEqual(localDateTime('2026-12-11T05:59:59Z', 'America/Chicago'), { date: '2026-12-10', time: '23:59' });
  const reminders = [{ title: 'Project 8 (CS320)', dueDate: '2026-12-10', source: 'canvas', sourceId: '77', done: false }];
  const [tracked, fresh] = canvasForAgent([
    { id: '77', title: 'Project 8', course: 'CS320', due_at: '2026-12-11T05:59:59Z' },
    { id: '78', title: 'Query Operators', course: 'CS564', due_at: '2026-12-14T05:59:59Z' },
  ], reminders, 'America/Chicago');
  assert.equal(tracked.in_reminders, true);
  assert.deepEqual(fresh, { canvas_id: '78', title: 'Query Operators', course: 'CS564', due_date: '2026-12-13', due_time: '23:59', in_reminders: false });
});

test('a reminder already open is a duplicate by Canvas id or by title and day', () => {
  const open = [{ title: 'Lab 13', dueDate: '2026-12-09', done: false }, { title: 'Old', dueDate: null, done: true }];
  assert.equal(isDuplicateReminder(open, { title: '  lab 13 ', due_date: '2026-12-09' }), true);
  assert.equal(isDuplicateReminder(open, { title: 'Lab 13', due_date: '2026-12-10' }), false);
  assert.equal(isDuplicateReminder(open, { title: 'Old', due_date: null }), false);
});

test('the executor refuses a duplicate reminder and stores the Canvas source', async () => {
  const saved = [];
  const state = { user: { uid: 'u' }, subjects: [], reminders: [{ title: 'Lab 13', dueDate: '2026-12-09', done: false }],
    addReminder: async r => { saved.push(r); return 'k'; } };
  const run = createToolExecutor(() => state, { settle: async () => {} }).run;
  const dup = await run({ id: 'a', name: 'create_reminder', input: { title: 'Lab 13', due_date: '2026-12-09' } });
  assert.equal(dup.is_error, true);
  assert.match(dup.content, /Already/);
  const ok = await run({ id: 'b', name: 'create_reminder', input: { title: 'Query Operators', due_date: '2026-12-13', canvas_id: '78' } });
  assert.equal(ok.is_error, undefined);
  assert.equal(saved[0].source, 'canvas');
  assert.equal(saved[0].sourceId, '78');
});

test('calendar context from the page is checked again on the worker', () => {
  const json = JSON.stringify({ from: '2026-12-03', to: '2026-12-17', events: [
    { title: 'Shift', date: '2026-12-04', start_time: '09:00', end_time: '13:00' },
    { title: 'x', date: 'not-a-date' },
    { title: 'Trip', date: '2026-12-06', all_day: true, start_time: '<script>' },
  ] });
  const read = readCalendarContext(json);
  assert.equal(read.events.length, 2);
  assert.equal(read.events[1].start_time, null);
  assert.equal(readCalendarContext('{bad'), null);
  assert.equal(readCalendarContext('x'.repeat(9000)), null);
});
