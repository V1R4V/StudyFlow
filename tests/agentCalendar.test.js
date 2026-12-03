import test from 'node:test';
import assert from 'node:assert/strict';
import { calendarEventFromAction } from '../src/agent/calendar.js';
import { validateToolInput } from '../src/agent/toolSchemas.js';
import { hardenProposal } from '../src/agent/proposal.js';

test('calendar proposal preserves the specified date, time and zone', () => {
  const event = calendarEventFromAction({ title: 'Study', date: '2026-12-05', start_time: '14:00', end_time: '15:00' }, 'America/Chicago');
  assert.equal(event.summary, 'Study');
  assert.deepEqual(event.start, { dateTime: '2026-12-05T14:00:00', timeZone: 'America/Chicago' });
  assert.deepEqual(event.end, { dateTime: '2026-12-05T15:00:00', timeZone: 'America/Chicago' });
});

test('calendar proposals reject invalid or reversed times', () => {
  assert.throws(() => calendarEventFromAction({ title: 'Study', date: '2026-02-30', start_time: '14:00', end_time: '15:00' }, 'UTC'));
  assert.throws(() => calendarEventFromAction({ title: 'Study', date: '2026-12-05', start_time: '15:00', end_time: '14:00' }, 'UTC'));
});

test('calendar events remain reviewable proposals and reject reversed times', () => {
  const input = { title: 'Study', date: '2026-12-05', start_time: '14:00', end_time: '15:00' };
  assert.equal(validateToolInput('create_calendar_event', input).ok, true);
  assert.equal(validateToolInput('create_calendar_event', { ...input, end_time: '13:00' }).ok, false);
  const result = hardenProposal({ reply: 'Please review.', actions: [{ tool: 'create_calendar_event', input }] }, { subjectIds: [], today: '2026-12-03' });
  assert.equal(result.actions[0].tool, 'create_calendar_event');
});
