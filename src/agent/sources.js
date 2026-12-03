// The three places a student's tasks come from, kept apart for the agent:
//   canvas   - assignments read from Canvas on the Mac (read-only, never edited)
//   app      - StudyFlow reminders (the to-do list); a reminder made from a
//              Canvas assignment carries source 'canvas' and that assignment's id
//   calendar - Google Calendar events, fixed commitments (busy time)
// Pure code, shared by the page and the Mac worker.

export const CALENDAR_MAX_EVENTS = 40;
export const CALENDAR_CONTEXT_MAX_CHARS = 8000;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const clip = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) : '');

// An instant (ISO string or Date) as a local date and 24-hour time in timeZone.
export function localDateTime(instant, timeZone) {
  const date = new Date(instant);
  if (Number.isNaN(date.getTime())) return null;
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(date).map(p => [p.type, p.value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}

const norm = text => String(text || '').trim().toLowerCase().replace(/\s+/g, ' ');

// True if an open reminder already covers this task: the same Canvas
// assignment, or the same title due the same day.
export function isDuplicateReminder(reminders, { title, due_date, canvas_id }) {
  return (reminders || []).some(r => r && !r.done && (
    (canvas_id && r.source === 'canvas' && String(r.sourceId) === String(canvas_id))
    || (norm(r.title) === norm(title) && (r.dueDate || null) === (due_date || null))
  ));
}

// Canvas assignments with local due dates, each marked when a reminder already tracks it.
export function canvasForAgent(items, reminders, timeZone) {
  return items.map(item => {
    const due = item.due_at ? localDateTime(item.due_at, timeZone) : null;
    return {
      canvas_id: item.id,
      title: item.title,
      course: item.course,
      due_date: due?.date || null,
      due_time: due?.time || null,
      in_reminders: isDuplicateReminder(reminders, { title: item.title, due_date: due?.date || null, canvas_id: item.id }),
    };
  });
}

// The calendar events the page attached to a request, checked again on the
// worker: they come from the browser, so nothing in them is trusted.
export function readCalendarContext(json) {
  if (typeof json !== 'string' || !json || json.length > CALENDAR_CONTEXT_MAX_CHARS) return null;
  let raw;
  try { raw = JSON.parse(json); } catch { return null; }
  if (!raw || !Array.isArray(raw.events) || !DATE.test(raw.from || '') || !DATE.test(raw.to || '')) return null;
  const events = raw.events.slice(0, CALENDAR_MAX_EVENTS).map(e => ({
    title: clip(e?.title, 120) || '(busy)',
    date: DATE.test(e?.date || '') ? e.date : null,
    start_time: TIME.test(e?.start_time || '') ? e.start_time : null,
    end_time: TIME.test(e?.end_time || '') ? e.end_time : null,
    all_day: e?.all_day === true,
  })).filter(e => e.date);
  return { from: raw.from, to: raw.to, events, truncated: raw.truncated === true || raw.events.length > CALENDAR_MAX_EVENTS };
}
