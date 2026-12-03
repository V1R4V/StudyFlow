import { isRealDate } from './toolSchemas.js';

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

// Never invent a time: the proposal must contain a real date and explicit range.
export function calendarEventFromAction({ title, date, start_time, end_time }, timeZone) {
  if (typeof title !== 'string' || !title.trim() || !isRealDate(date) || !TIME.test(start_time || '') || !TIME.test(end_time || '') || end_time <= start_time) {
    throw new Error('A calendar event needs a valid date and start and end time.');
  }
  try { new Intl.DateTimeFormat('en', { timeZone }).format(); } catch { throw new Error('Choose a valid time zone.'); }
  return {
    summary: title.trim(),
    start: { dateTime: `${date}T${start_time}:00`, timeZone },
    end: { dateTime: `${date}T${end_time}:00`, timeZone },
  };
}
