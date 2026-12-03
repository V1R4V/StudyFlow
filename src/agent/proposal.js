// What Claude proposes, narrowed to changes the app can safely make. The Mac
// worker runs hardenProposal on Claude's raw answer before storing it, and
// the browser runs it again on the stored draft before showing it, so a
// change only reaches the Apply button if both sides accept it. Pure code:
// the worker and the browser both import this file.
import { AGENT_LIMITS, isWriteTool, validateToolInput, isRealDate } from './toolSchemas.js';

const L = AGENT_LIMITS;
const ACTION_ID = /^a([1-9]|1[0-2])$/;

// Drops control characters (keeps new lines and tabs) and caps the length.
export function cleanText(value, max) {
  if (typeof value !== 'string') return '';
  // eslint-disable-next-line no-control-regex
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F​-‏‪-‮⁦-⁩]/g, '').trim().slice(0, max);
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

// raw: { reply, actions: [{ tool, input }] } straight from Claude (or a stored
// draft). subjectIds: ids of the owner's subjects. today: YYYY-MM-DD.
// keepIds: true when re-checking a stored draft, so each change keeps the id
// its results are recorded under even if another change is dropped.
// Returns { reply, actions: [{ id, tool, input }], dropped } where dropped
// counts proposed changes that were refused. Never throws on bad input.
export function hardenProposal(raw, { subjectIds, today, keepIds = false }) {
  const known = new Set((subjectIds || []).map(String));
  const source = isPlainObject(raw) ? raw : {};
  const reply = cleanText(source.reply, L.MAX_REPLY_CHARS);
  const list = Array.isArray(source.actions) ? source.actions : [];
  const actions = [];
  const usedIds = new Set();
  let dropped = 0;
  const nextId = item => {
    if (keepIds && typeof item.id === 'string' && ACTION_ID.test(item.id) && !usedIds.has(item.id)) return item.id;
    for (let n = 1; n <= L.MAX_WRITES_PER_TURN; n += 1) if (!usedIds.has(`a${n}`)) return `a${n}`;
    return null;
  };

  for (const item of list) {
    if (actions.length >= L.MAX_WRITES_PER_TURN) { dropped += 1; continue; }
    if (!isPlainObject(item) || typeof item.tool !== 'string' || !isWriteTool(item.tool)) { dropped += 1; continue; }
    const checked = validateToolInput(item.tool, item.input);
    if (!checked.ok) { dropped += 1; continue; }
    const input = checked.value;
    if (input.subject_id !== undefined && !known.has(input.subject_id)) { dropped += 1; continue; }
    if (item.tool === 'log_study_session' && (!isRealDate(today) || input.date > today)) { dropped += 1; continue; }
    if (input.notes !== undefined) input.notes = cleanText(input.notes, L.NOTES_MAX);
    if (input.note !== undefined) input.note = cleanText(input.note, L.REMINDER_NOTE_MAX);
    if (input.title !== undefined) {
      input.title = cleanText(input.title, L.REMINDER_TITLE_MAX);
      if (!input.title) { dropped += 1; continue; }
    }
    if (input.name !== undefined) {
      input.name = cleanText(input.name, L.SUBJECT_NAME_MAX);
      if (!input.name) { dropped += 1; continue; }
    }
    // Ids are ours (a1 to a12), so a stored draft can't smuggle odd keys.
    const id = nextId(item);
    if (!id) { dropped += 1; continue; }
    usedIds.add(id);
    actions.push({ id, tool: item.tool, input });
  }

  const previous = Number.isInteger(source.dropped) && source.dropped > 0 ? Math.min(source.dropped, 1000) : 0;
  return { reply, actions, dropped: dropped + previous };
}

// Outcome of each action, keyed by action id. 'applying' means a tab claimed
// it and hasn't reported back; it is never applied a second time. 'undone'
// means it was applied and then reversed from the Agent page.
export const RESULT_STATES = Object.freeze(['applying', 'done', 'skipped', 'failed', 'undone']);

const KEY = /^[A-Za-z0-9_-]{1,128}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const inRange = (n, max) => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= max;
const localId = id => (typeof id === 'number' && Number.isFinite(id)) || (typeof id === 'string' && KEY.test(id));

// What it takes to reverse an applied change, as the executor recorded it.
// Read back from Firestore, so every field is checked; anything else is null.
export function readUndo(raw) {
  if (!isPlainObject(raw)) return null;
  switch (raw.op) {
    case 'reminder': return KEY.test(raw.key || '') ? { op: 'reminder', key: raw.key } : null;
    case 'plan': return KEY.test(raw.subject_id || '') && DAY.test(raw.date || '') && inRange(raw.hours, 24)
      ? { op: 'plan', subject_id: raw.subject_id, date: raw.date, hours: raw.hours } : null;
    case 'goal': return KEY.test(raw.subject_id || '') && inRange(raw.weekly, 168) && inRange(raw.daily, 24)
      ? { op: 'goal', subject_id: raw.subject_id, weekly: raw.weekly, daily: raw.daily } : null;
    case 'session': return localId(raw.id) ? { op: 'session', id: raw.id } : null;
    case 'subject': return localId(raw.id) ? { op: 'subject', id: raw.id } : null;
    case 'calendar': return typeof raw.eventId === 'string' && /^[A-Za-z0-9_-]{1,256}$/.test(raw.eventId) ? { op: 'calendar', eventId: raw.eventId } : null;
    default: return null;
  }
}

export function parseResults(json) {
  if (typeof json !== 'string' || !json) return {};
  let raw;
  try { raw = JSON.parse(json); } catch { return {}; }
  if (!isPlainObject(raw)) return {};
  const out = {};
  for (const [id, entry] of Object.entries(raw)) {
    if (!ACTION_ID.test(id) || !isPlainObject(entry) || !RESULT_STATES.includes(entry.status)) continue;
    const undo = entry.status === 'done' ? readUndo(entry.undo) : null;
    out[id] = { status: entry.status, ...(entry.error ? { error: cleanText(entry.error, 200) } : {}), ...(undo ? { undo } : {}) };
  }
  return out;
}

export function parseDraft(json, context) {
  if (typeof json !== 'string' || !json) return null;
  try { return hardenProposal(JSON.parse(json), { ...context, keepIds: true }); } catch { return null; }
}

// Plain-words description of a change. Built from the checked input and the
// owner's own subject names, never from text Claude wrote about the change.
export function describeAction(action, subjectName) {
  const i = action.input || {};
  const subject = subjectName(i.subject_id);
  switch (action.tool) {
    case 'create_subject': return `Create subject "${i.name}"${i.weekly_goal_hours != null ? ` with a ${i.weekly_goal_hours}h weekly goal` : ''}`;
    case 'set_subject_goal': return `Set ${subject} weekly goal to ${i.weekly_goal_hours}h${i.daily_goal_hours != null ? ` (daily ${i.daily_goal_hours}h)` : ''}`;
    case 'set_plan_hours': return i.hours > 0 ? `Plan ${i.hours}h of ${subject} on ${i.date}` : `Clear the ${subject} plan on ${i.date}`;
    case 'log_study_session': return `Log ${i.minutes} min of ${subject} on ${i.date}`;
    case 'create_reminder': return `Add reminder "${i.title}"${i.due_date ? ` for ${i.due_date}${i.due_time ? ` ${i.due_time}` : ''}` : ''}`;
    case 'create_calendar_event': return `Add calendar event "${i.title}" on ${i.date}, ${i.start_time}–${i.end_time}`;
    default: return action.tool;
  }
}
