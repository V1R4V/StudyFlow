// The slice of the owner's data the Mac worker gives Claude with each
// request, so Claude can answer and plan without any tools. Pure code, shared
// with the worker; inputs are plain objects shaped like the app's own state
// (subjects carry firestoreId, sessions and plan entries as stored).
import { AGENT_LIMITS } from './toolSchemas.js';
import { subjectKey, weekStartStr, plannedHoursFor, loggedHoursFor } from '../utils/plan.js';
import { getSessionMinutes, shiftDateStr } from '../utils/sessions.js';

const round2 = n => Math.round(n * 100) / 100;
const MAX_SUBJECTS = 50;
const MAX_SESSIONS = 80;
const MAX_REMINDERS = 50;
export const SESSION_LOOKBACK_DAYS = 14;

const text = (value, max) => (typeof value === 'string' ? value.slice(0, max) : '');

// Today's date (YYYY-MM-DD) in an IANA time zone. Falls back to UTC for a
// zone this machine doesn't know.
export function todayIn(timeZone, now = new Date()) {
  const format = zone => new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  try { return { today: format(timeZone), timeZone }; } catch { return { today: format('UTC'), timeZone: 'UTC' }; }
}

function weekDays(start) {
  return Array.from({ length: 7 }, (_, i) => shiftDateStr(start, i));
}

// Hours per subject per day, leaving out empty cells to keep the prompt small.
function grid(subjects, days, hoursFor) {
  const out = {};
  for (const date of days) {
    const row = {};
    for (const subject of subjects) {
      const hours = round2(hoursFor(subject, date));
      if (hours > 0) row[subjectKey(subject)] = hours;
    }
    if (Object.keys(row).length) out[date] = row;
  }
  return out;
}

export function buildSnapshot({ subjects = [], sessions = [], planEntries = [], reminders = [], today, timeZone }) {
  const list = subjects.slice(0, MAX_SUBJECTS);
  const weekStart = weekStartStr(today);
  const nextStart = shiftDateStr(weekStart, 7);
  const thisWeek = weekDays(weekStart);
  const nextWeek = weekDays(nextStart);
  const planned = (subject, date) => plannedHoursFor(planEntries, subjectKey(subject), date);
  const logged = (subject, date) => loggedHoursFor(sessions, subject, date);
  const since = shiftDateStr(today, -SESSION_LOOKBACK_DAYS);
  const names = new Map(list.map(s => [subjectKey(s), text(s.name, AGENT_LIMITS.SUBJECT_NAME_MAX)]));

  return {
    today,
    time_zone: timeZone,
    weeks_run: 'Sunday to Saturday',
    this_week: { start: weekStart, end: thisWeek[6] },
    next_week: { start: nextStart, end: nextWeek[6] },
    subjects: list.map(subject => ({
      id: subjectKey(subject),
      name: names.get(subjectKey(subject)),
      weekly_goal_hours: Number(subject.weeklyGoal) || 0,
      daily_goal_hours: Number(subject.dailyGoal) || 0,
      this_week_planned_hours: round2(thisWeek.reduce((sum, d) => sum + planned(subject, d), 0)),
      this_week_logged_hours: round2(thisWeek.reduce((sum, d) => sum + logged(subject, d), 0)),
      next_week_planned_hours: round2(nextWeek.reduce((sum, d) => sum + planned(subject, d), 0)),
    })),
    planned_hours_by_date: grid(list, [...thisWeek, ...nextWeek], planned),
    logged_hours_by_date: grid(list, thisWeek.filter(d => d <= today), logged),
    recent_sessions: sessions
      .filter(s => typeof s.date === 'string' && s.date >= since && s.date <= today)
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
      .slice(0, MAX_SESSIONS)
      .map(s => ({
        date: s.date,
        subject_id: String(s.subjectId),
        subject: names.get(String(s.subjectId)) || text(s.subjectName, AGENT_LIMITS.SUBJECT_NAME_MAX),
        minutes: round2(getSessionMinutes(s)),
      })),
    open_reminders: reminders
      .filter(r => r && !r.done)
      .slice(0, MAX_REMINDERS)
      .map(r => ({
        title: text(r.title, AGENT_LIMITS.REMINDER_TITLE_MAX),
        due_date: r.dueDate || null,
        due_time: r.dueTime || null,
        priority: r.priority || 'none',
        subject_id: r.subjectId || null,
        source: r.source === 'canvas' ? 'canvas' : 'app',
        ...(r.source === 'canvas' && r.sourceId ? { canvas_id: String(r.sourceId) } : {}),
      })),
  };
}
