// Runs the agent's tool calls in the browser, through the same context
// functions the UI uses. Nothing here takes a user id or a Firestore path from
// the model: writes go through StudyData/Reminders, which use the signed-in
// user's uid, and Firestore rules check every write against that uid.
import { AGENT_LIMITS, validateToolInput, isWriteTool } from './toolSchemas.js';
import { subjectKey, weekStartStr, plannedHoursFor, loggedHoursFor } from '../utils/plan.js';
import { getSessionMinutes, shiftDateStr } from '../utils/sessions.js';
import { isDuplicateReminder } from './sources.js';

const L = AGENT_LIMITS;
const round2 = n => Math.round(n * 100) / 100;

function daysBetween(a, b) {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

function subjectSummary(subject) {
  return {
    id: subjectKey(subject),
    name: subject.name,
    color: subject.color,
    weekly_goal_hours: Number(subject.weeklyGoal) || 0,
    daily_goal_hours: Number(subject.dailyGoal) || 0,
  };
}

function cap(list) {
  return list.length > L.MAX_LIST_ITEMS
    ? { items: list.slice(0, L.MAX_LIST_ITEMS), truncated: true }
    : { items: list, truncated: false };
}

export class ToolError extends Error {}

// getState() must return the latest context values on every call:
// { user, subjects, sessions, planEntries, addSubject, updateSubject,
//   deleteSubject, addSession, deleteSession, upsertPlanEntry, reminders,
//   addReminder, removeReminder, today, timeZone }
export function createToolExecutor(getState, { settle = () => new Promise(r => setTimeout(r, 60)) } = {}) {
  function requireUser() {
    const state = getState();
    if (!state.user?.uid) throw new ToolError('You need to be signed in.');
    return state;
  }

  function findSubject(state, id) {
    const subject = state.subjects.find(s => subjectKey(s) === id);
    if (!subject) throw new ToolError(`No subject with id ${id}. Call list_subjects to get valid ids.`);
    return subject;
  }

  const handlers = {
    get_context() {
      const { today, timeZone } = requireUser();
      const weekStart = weekStartStr(today);
      return { today, time_zone: timeZone, week_start: weekStart, week_end: shiftDateStr(weekStart, 6) };
    },

    list_subjects() {
      const { subjects } = requireUser();
      return cap(subjects.map(subjectSummary));
    },

    get_week_plan({ week_of }) {
      const { subjects, sessions, planEntries } = requireUser();
      const weekStart = weekStartStr(week_of);
      const days = Array.from({ length: 7 }, (_, i) => shiftDateStr(weekStart, i));
      return {
        week_start: weekStart,
        week_end: days[6],
        subjects: subjects.map(subject => ({
          id: subjectKey(subject),
          name: subject.name,
          weekly_goal_hours: Number(subject.weeklyGoal) || 0,
          days: days.map(date => ({
            date,
            planned_hours: round2(plannedHoursFor(planEntries, subjectKey(subject), date)),
            logged_hours: round2(loggedHoursFor(sessions, subject, date)),
          })),
        })),
      };
    },

    list_sessions({ start_date, end_date }) {
      const { sessions, subjects } = requireUser();
      if (end_date < start_date) throw new ToolError('end_date is before start_date.');
      if (daysBetween(start_date, end_date) > L.MAX_RANGE_DAYS) {
        throw new ToolError(`Pick a range of at most ${L.MAX_RANGE_DAYS} days.`);
      }
      const names = new Map(subjects.map(s => [subjectKey(s), s.name]));
      const rows = sessions
        .filter(s => s.date >= start_date && s.date <= end_date)
        .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
        .map(s => ({
          date: s.date,
          subject_id: String(s.subjectId),
          subject: names.get(String(s.subjectId)) || s.subjectName,
          minutes: round2(getSessionMinutes(s)),
          focus_rating: s.focusRating ?? null,
          notes: typeof s.notes === 'string' ? s.notes.slice(0, 200) : '',
        }));
      return cap(rows);
    },

    list_reminders() {
      const { reminders } = requireUser();
      return cap((reminders || []).filter(r => !r.done).map(r => ({
        title: r.title,
        due_date: r.dueDate,
        due_time: r.dueTime,
        priority: r.priority,
        subject_id: r.subjectId,
      })));
    },

    async create_subject({ name, color, weekly_goal_hours }) {
      const state = requireUser();
      const lower = name.toLowerCase();
      const existing = state.subjects.find(s => String(s.name).trim().toLowerCase() === lower);
      if (existing) return { created: false, reason: 'A subject with this name already exists.', subject: subjectSummary(existing) };
      if (state.subjects.length >= 50) throw new ToolError('You already have the maximum of 50 subjects.');
      const saved = await state.addSubject({
        id: Date.now(),
        name,
        color: color || '#2b4bee',
        weeklyGoal: weekly_goal_hours ?? 0,
        dailyGoal: 0,
        totalTimeSpent: 0,
      });
      if (!saved?.firestoreId) throw new ToolError('The subject could not be saved.');
      return { created: true, subject: subjectSummary(saved), undo: { op: 'subject', id: saved.id } };
    },

    async set_subject_goal({ subject_id, weekly_goal_hours, daily_goal_hours }) {
      const state = requireUser();
      const subject = findSubject(state, subject_id);
      const updates = { weeklyGoal: weekly_goal_hours };
      if (daily_goal_hours !== undefined) updates.dailyGoal = daily_goal_hours;
      const undo = { op: 'goal', subject_id, weekly: Number(subject.weeklyGoal) || 0, daily: Number(subject.dailyGoal) || 0 };
      await state.updateSubject(subject.id, updates);
      return { updated: true, subject: subject.name, ...updates, undo };
    },

    async set_plan_hours({ subject_id, date, hours }) {
      const state = requireUser();
      const subject = findSubject(state, subject_id);
      const h = Math.round(hours * 4) / 4; // planner works in quarter hours
      const before = plannedHoursFor(state.planEntries, subjectKey(subject), date);
      // Same call the Command Center makes: per-date entry, explicit 0 kept.
      await state.upsertPlanEntry(subjectKey(subject), { scope: 'once', date, hours: h, keepZero: h <= 0 });
      return { saved: true, subject: subject.name, date, planned_hours_before: round2(before), planned_hours_now: h,
        undo: { op: 'plan', subject_id: subjectKey(subject), date, hours: Math.round(before * 4) / 4 } };
    },

    async log_study_session({ subject_id, date, minutes, focus_rating, notes }) {
      const state = requireUser();
      const subject = findSubject(state, subject_id);
      if (date > state.today) throw new ToolError('Study sessions cannot be logged in the future.');
      const seconds = minutes * 60;
      const id = Date.now();
      await state.addSession(subject.id, {
        id,
        subjectId: subjectKey(subject),
        subjectName: subject.name,
        subjectColor: subject.color,
        duration: minutes,
        durationSeconds: seconds,
        focusRating: focus_rating ?? 4,
        notes: notes ? `${notes} (added by assistant)`.slice(0, L.NOTES_MAX) : 'Added by assistant',
        distractions: 0,
        date,
      });
      return { saved: true, subject: subject.name, date, minutes, undo: { op: 'session', id } };
    },

    async create_reminder({ title, due_date, due_time, priority, subject_id, note, canvas_id }) {
      const state = requireUser();
      if (subject_id) findSubject(state, subject_id);
      if (isDuplicateReminder(state.reminders, { title, due_date, canvas_id })) throw new ToolError('Already on your reminders.');
      const key = await state.addReminder({
        title,
        note: note || '',
        dueDate: due_date || null,
        dueTime: due_time || null,
        priority: priority || 'none',
        subjectId: subject_id || null,
        ...(canvas_id ? { source: 'canvas', sourceId: canvas_id } : {}),
      });
      if (!key) throw new ToolError('The reminder could not be saved.');
      return { saved: true, title, due_date: due_date || null, undo: { op: 'reminder', key } };
    },
  };

  // Returns a Claude tool_result block. Never throws.
  async function run(toolUse) {
    const result = (content, isError = false) => ({
      type: 'tool_result',
      tool_use_id: toolUse.id,
      content: JSON.stringify(content).slice(0, L.MAX_TOOL_RESULT_CHARS),
      ...(isError ? { is_error: true } : {}),
    });

    const checked = validateToolInput(toolUse.name, toolUse.input);
    if (!checked.ok) return result({ error: checked.error }, true);
    try {
      const output = await handlers[toolUse.name](checked.value);
      if (isWriteTool(toolUse.name)) await settle();
      return result(output);
    } catch (err) {
      const message = err instanceof ToolError ? err.message : 'That change could not be saved.';
      return result({ error: message }, true);
    }
  }

  // Reverses one applied change. info comes from readUndo (proposal.js). A
  // change that is already gone counts as undone; one the student has built
  // on since (a subject with logged time) is left alone with a reason.
  async function undo(info) {
    const state = requireUser();
    switch (info?.op) {
      case 'reminder':
        if ((state.reminders || []).some(r => r.key === info.key)) await state.removeReminder(info.key);
        return;
      case 'plan':
        findSubject(state, info.subject_id);
        // keepZero: a 0 that was there before stays an explicit 0 for that day.
        await state.upsertPlanEntry(info.subject_id, { scope: 'once', date: info.date, hours: info.hours, keepZero: true });
        return;
      case 'goal': {
        const subject = findSubject(state, info.subject_id);
        await state.updateSubject(subject.id, { weeklyGoal: info.weekly, dailyGoal: info.daily });
        return;
      }
      case 'session':
        if (state.sessions.some(s => s.id === info.id)) await state.deleteSession(info.id);
        return;
      case 'subject': {
        const subject = state.subjects.find(s => s.id === info.id);
        if (!subject) return;
        if (state.sessions.some(s => String(s.subjectId) === subjectKey(subject))) {
          throw new ToolError('You have logged time on this subject since, so it stays. Delete it from Subjects if you want it gone.');
        }
        await state.deleteSubject(subject.id);
        return;
      }
      default:
        throw new ToolError('This change cannot be undone here.');
    }
  }

  return { run, undo };
}

export function declinedResult(toolUse, reason = 'The user declined this change.') {
  return { type: 'tool_result', tool_use_id: toolUse.id, content: JSON.stringify({ error: reason }), is_error: true };
}
