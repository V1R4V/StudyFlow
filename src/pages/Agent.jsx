import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Alert, Button, Container, Form, Spinner } from 'react-bootstrap';
import { useAuthContext } from '../context/AuthContext';
import { useStudyData } from '../context/StudyDataContext';
import { useReminders } from '../context/RemindersContext';
import { useTimeZone } from '../hooks/useTimeZone';
import { useAgentStatus } from '../hooks/useAgentStatus';
import { createToolExecutor } from '../agent/executor';
import { AGENT_LIMITS } from '../agent/toolSchemas';
import { describeAction, parseDraft, parseResults } from '../agent/proposal';
import {
  claimActions, deleteAgentChat, queueAgentJob, recordActions, retryAgentJob, watchAgentJobs,
} from '../agent/jobs';
import { chatMatches, groupChats, newChatId, relativeTime } from '../agent/chats';
import { MODEL_CHOICES, WORKER_VERSION, isAnsweredModel, modelLabel, requestedModel } from '../agent/model';
import { calendarContext, createCalendarEvent } from '../agent/calendarConnection';
import { localDateString } from '../utils/sessions';
import { Link } from 'react-router-dom';
import { IconCheck } from '../components/ReminderIcons';
import '../styles/agent.css';

const SUGGESTIONS = [
  { title: 'Plan my day', hint: 'Hours per subject for today', text: 'Plan my day.' },
  { title: 'Plan my week', hint: 'Spread work up to your deadlines', text: 'Plan my week.' },
  { title: 'Add to my to-do list', hint: 'Tasks with due dates', text: 'Add my tasks to my to-do list.' },
  { title: 'Set deadline reminders', hint: 'Exams and assignments', text: 'Set reminders for my deadlines.' },
];

const NO_JOBS = [];
const NO_OFF = new Set();
const MODEL_KEY = 'sf-agent-model';

function readModel() {
  try { return requestedModel(window.localStorage.getItem(MODEL_KEY)); } catch { return ''; }
}
function saveModel(value) {
  try { window.localStorage.setItem(MODEL_KEY, value); } catch { /* private window: the pick lasts this visit */ }
}

// Noon avoids a date slipping a day when the browser's zone differs from the stored one.
const asDate = ymd => new Date(`${ymd}T12:00:00`);
const dayLabel = ymd => asDate(ymd).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
const chipDay = ymd => asDate(ymd).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric' });
const timeLabel = hhmm => {
  const [h, m] = hhmm.split(':').map(Number);
  return new Date(2000, 0, 1, h, m).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
};
const hoursLabel = h => `${Number(h)}h`;

// One non-plan change as a short title and a quieter detail.
function present(action, subjectName) {
  const i = action.input || {};
  const subject = subjectName(i.subject_id);
  switch (action.tool) {
    case 'create_reminder':
      return { title: i.title, detail: [i.due_date && dayLabel(i.due_date), i.due_time && timeLabel(i.due_time)].filter(Boolean).join(' · ') };
    case 'create_calendar_event':
      return { title: i.title, detail: `${dayLabel(i.date)} · ${timeLabel(i.start_time)}–${timeLabel(i.end_time)}` };
    case 'set_subject_goal':
      return { title: `${subject} goal: ${hoursLabel(i.weekly_goal_hours)} a week`, detail: i.daily_goal_hours != null ? `${hoursLabel(i.daily_goal_hours)} a day` : '' };
    case 'create_subject':
      return { title: `New subject: ${i.name}`, detail: i.weekly_goal_hours != null ? `${hoursLabel(i.weekly_goal_hours)} a week` : '' };
    case 'log_study_session':
      return { title: `Log ${i.minutes} min of ${subject}`, detail: dayLabel(i.date) };
    default:
      return { title: describeAction(action, subjectName), detail: '' };
  }
}

const KIND_LABEL = { create_reminder: 'To-do', create_calendar_event: 'Calendar', set_subject_goal: 'Goal', create_subject: 'Subject', log_study_session: 'Log' };
const STATE_LABEL = { done: 'Applied', skipped: 'Skipped', failed: 'Failed', applying: 'Applying' };

// Plan changes become one row per subject with a chip per day, so a week plan
// reads as a small grid instead of a long list.
function planRows(actions, subjectName) {
  const bySubject = new Map();
  for (const action of actions) {
    if (action.tool !== 'set_plan_hours') continue;
    const id = action.input.subject_id;
    if (!bySubject.has(id)) bySubject.set(id, []);
    bySubject.get(id).push(action);
  }
  return [...bySubject].map(([id, list]) => ({
    id,
    name: subjectName(id),
    actions: [...list].sort((a, b) => a.input.date.localeCompare(b.input.date)),
  }));
}

// The changes Claude proposed for one request. Every change starts selected;
// the student taps what they don't want and applies the rest in one go.
// Unselected changes are skipped. Nothing runs without that press.
const PRIORITY_LABEL = { low: 'Low', medium: 'Medium', high: 'High' };

// A reminder's subject and priority as the same pills the Reminders page uses.
function ReminderPills({ input, subjectOf }) {
  const subject = input.subject_id ? subjectOf(input.subject_id) : null;
  if (!subject && !PRIORITY_LABEL[input.priority]) return null;
  return (
    <span className="sf-rem-meta sf-item-pills">
      {subject && (
        <span className="sf-rem-subject" style={{ '--subject': subject.color || 'var(--primary)' }}>
          <span className="sf-rem-dot" aria-hidden="true" />{subject.name}
        </span>
      )}
      {PRIORITY_LABEL[input.priority] && <span className={`sf-rem-prio-pill is-${input.priority}`}>{PRIORITY_LABEL[input.priority]} priority</span>}
    </span>
  );
}

function Proposal({ job, actions, results, working, anyWorking, subjectName, subjectOf, deselected, onToggle, onApply, onSkipAll }) {
  const [expanded, setExpanded] = useState(false);
  const reviewing = job.status === 'review';
  const open = reviewing ? actions.filter(a => !results[a.id]) : [];
  const picked = open.filter(a => !deselected.has(a.id));
  const plans = planRows(actions, subjectName);
  const others = actions.filter(a => a.tool !== 'set_plan_hours');
  const counts = actions.reduce((acc, a) => {
    const s = results[a.id]?.status;
    if (s) acc[s] = (acc[s] || 0) + 1;
    return acc;
  }, {});

  // The tab's own outcome shows at once; Firestore's catches up a moment later.
  const stateOf = action => {
    const local = working[`${job.id}:${action.id}`];
    const outcome = results[action.id]?.status;
    if (local && (!outcome || outcome === 'applying')) return local;
    if (outcome) return outcome;
    return deselected.has(action.id) ? 'off' : 'on';
  };

  // Once every change is decided, the card folds to one line.
  if (!open.length && !expanded) {
    const summary = [
      counts.done && `${counts.done} applied`,
      counts.skipped && `${counts.skipped} skipped`,
      counts.failed && `${counts.failed} failed`,
    ].filter(Boolean).join(' · ') || 'Reviewed';
    return (
      <button type="button" className="sf-proposal-folded" onClick={() => setExpanded(true)} aria-expanded="false">
        <span className="sf-proposal-folded-count">{actions.length} {actions.length === 1 ? 'change' : 'changes'}</span>
        <span>{summary}</span>
        <span className="sf-proposal-folded-show">Show</span>
      </button>
    );
  }

  const chip = action => {
    const state = stateOf(action);
    const editable = reviewing && (state === 'on' || state === 'off');
    const text = action.input.hours > 0 ? hoursLabel(action.input.hours) : 'clear';
    const error = results[action.id]?.error;
    const spoken = `${subjectName(action.input.subject_id)}, ${dayLabel(action.input.date)}, ${text}`;
    const inner = (
      <>
        <span className="sf-chip-day">{chipDay(action.input.date)}</span>
        <span className="sf-chip-val">{text}</span>
      </>
    );
    return editable ? (
      <button key={action.id} type="button" className={`sf-chip is-${state}`} aria-pressed={state === 'on'}
        disabled={anyWorking} onClick={() => onToggle(action.id)} aria-label={spoken}>{inner}</button>
    ) : (
      <span key={action.id} className={`sf-chip is-${state}`} title={error || STATE_LABEL[state] || undefined}
        aria-label={`${spoken}: ${STATE_LABEL[state] || ''}`}>{inner}</span>
    );
  };

  const applyLabel = picked.length === open.length && open.length > 1 ? `Apply all ${open.length}` : picked.length > 1 ? `Apply ${picked.length}` : 'Apply';

  return (
    <section className="sf-proposal" aria-label="Proposed changes">
      <header className="sf-proposal-head">
        <span className="sf-proposal-title">Proposed changes</span>
        <span className="sf-proposal-meta">
          {open.length ? `${picked.length} of ${open.length} selected` : `${actions.length} reviewed`}
          {!open.length && <button type="button" className="sf-linkbtn" onClick={() => setExpanded(false)}>Hide</button>}
        </span>
      </header>

      {plans.length > 0 && (
        <div className="sf-proposal-block">
          <div className="sf-proposal-label">Study plan</div>
          {plans.map(row => (
            <div key={row.id} className="sf-plan-row">
              <span className="sf-plan-subject" title={row.name}>{row.name}</span>
              <span className="sf-plan-chips">{row.actions.map(chip)}</span>
            </div>
          ))}
        </div>
      )}

      {others.length > 0 && (
        <ul className="sf-proposal-list">
          {others.map(action => {
            const state = stateOf(action);
            const editable = reviewing && (state === 'on' || state === 'off');
            const { title, detail } = present(action, subjectName);
            const error = results[action.id]?.error;
            return (
              <li key={action.id} className={`sf-item is-${state}`}>
                {editable ? (
                  <input type="checkbox" className="form-check-input sf-item-check" checked={state === 'on'} disabled={anyWorking}
                    onChange={() => onToggle(action.id)} aria-label={`Include: ${title}`} />
                ) : (
                  <span className={`sf-item-mark is-${state}`} aria-hidden="true">
                    {state === 'done' && <IconCheck size={11} />}
                  </span>
                )}
                <span className="sf-item-kind">{KIND_LABEL[action.tool] || 'Change'}</span>
                <span className="sf-item-text">
                  <span className="sf-item-title">
                    {title}
                    {action.input.canvas_id && <span className="sf-rem-source" title="From Canvas">Canvas</span>}
                  </span>
                  {(error || detail) && <span className="sf-item-detail">{error || detail}</span>}
                  {action.tool === 'create_reminder' && <ReminderPills input={action.input} subjectOf={subjectOf} />}
                </span>
                {!editable && <span className={`sf-item-state is-${state}`}>{STATE_LABEL[state]}</span>}
              </li>
            );
          })}
        </ul>
      )}

      <ApplyStatus actions={actions} stateOf={stateOf} />

      {open.length > 0 && !actions.some(a => stateOf(a) === 'applying') && (
        <footer className="sf-proposal-foot">
          <span className="sf-proposal-hint">{picked.length < open.length ? 'Unselected changes are skipped.' : 'Tap a change to leave it out.'}</span>
          <span className="sf-proposal-actions">
            <Button size="sm" variant="link" className="sf-linkbtn" disabled={anyWorking} onClick={onSkipAll}>Skip all</Button>
            <Button size="sm" disabled={anyWorking || !picked.length} onClick={onApply}>
              {anyWorking ? <><Spinner animation="border" size="sm" /> Applying…</> : applyLabel}
            </Button>
          </span>
        </footer>
      )}
    </section>
  );
}

// Live progress while changes land, then where to find them.
function ApplyStatus({ actions, stateOf }) {
  const states = actions.map(stateOf);
  const applying = states.filter(s => s === 'applying').length;
  const done = states.filter(s => s === 'done').length;
  const failed = states.filter(s => s === 'failed').length;
  const reminders = actions.some((a, i) => a.tool === 'create_reminder' && states[i] === 'done');
  if (!applying && !done && !failed) return null;
  return (
    <div className={`sf-apply-status${applying ? ' is-busy' : failed ? ' is-failed' : ' is-done'}`} role="status">
      {applying ? <Spinner animation="border" size="sm" aria-hidden="true" /> : <span className="sf-apply-status-mark" aria-hidden="true">{failed ? '' : <IconCheck size={11} />}</span>}
      <span>
        {applying ? `Applying ${done + failed + 1} of ${done + failed + applying}…`
          : `${done} applied${failed ? `, ${failed} failed` : ''}.`}
      </span>
      {!applying && reminders && <Link className="sf-apply-status-link" to="/app/reminders">Open Reminders</Link>}
    </div>
  );
}

// Decorative, dimensional mark shared by the empty, response and waiting states.
function Orb({ size = 'sm', active = false }) {
  return (
    <span className={`sf-orb sf-orb-${size}${active ? ' is-active' : ''}`} aria-hidden="true">
      <i /><i /><i />
    </span>
  );
}

// "seen 16h ago", "seen yesterday", "seen Dec 2".
function seenLabel(ms, now) {
  if (!ms) return 'never seen';
  const r = relativeTime(ms, now);
  if (r === 'now') return 'seen just now';
  if (/^\d+[mh]$/.test(r)) return `seen ${r} ago`;
  if (r === 'Yesterday') return 'seen yesterday';
  return `seen ${r}`;
}

function StatusPill({ status, onClick, open }) {
  const tone = status.online ? (status.busy ? 'busy' : 'online') : status.errored ? 'error' : 'offline';
  const text = status.online ? (status.busy ? 'Mac working' : 'Mac online')
    : status.errored ? 'Mac worker error' : `Mac offline · ${seenLabel(status.seenAt, status.now)}`;
  return (
    <button type="button" className={`sf-status is-${tone}`} onClick={onClick} aria-expanded={open} aria-controls="sf-agent-diagnose">
      <span className="sf-status-dot" aria-hidden="true" />
      {text}
      <svg width="12" height="12" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="sf-status-caret">
        <path d="M5 8l5 5 5-5" />
      </svg>
    </button>
  );
}

// Why the Mac reads offline, from the worker's own check-ins, and the exact
// commands to run on the Mac.
function Diagnose({ status, onClose }) {
  const when = status.seenAt ? new Date(status.seenAt).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : null;
  const old = status.version < WORKER_VERSION;
  let title;
  let body;
  if (status.errored) {
    title = 'Your Mac worker is running but stuck';
    body = <>It reports: <q>{status.message || 'an error'}</q></>;
  } else if (!status.fresh) {
    title = 'Your Mac worker has stopped checking in';
    body = when
      ? <>Its last check-in was <strong>{when}</strong>. It checks in every 30 seconds while it runs, so since then the Mac has been asleep, the worker hasn't been running, or its Google sign-in lapsed. Messages you send wait until it's back.</>
      : <>It has never checked in.</>;
  } else {
    title = status.busy ? 'Your Mac is answering a request' : 'Your Mac worker is online';
    body = <>Last check-in {seenLabel(status.seenAt, status.now).replace('seen ', '')}.</>;
  }
  return (
    <section id="sf-agent-diagnose" className="sf-diagnose" aria-label="Mac worker status">
      <div className="sf-diagnose-head">
        <strong>{title}</strong>
        <button type="button" className="sf-linkbtn" onClick={onClose}>Close</button>
      </div>
      <p className="sf-diagnose-body">{body}</p>
      {old && (
        <p className="sf-diagnose-body">The Mac runs worker version {status.version}. Update and restart it to use the latest models.</p>
      )}
      {(!status.online || old) && (
        <ol className="sf-diagnose-steps">
          <li>On your Mac, in the StudyFlow folder, update and check:
            <pre><code>cd worker && npm run doctor</code></pre>
            It says whether the worker is running, when the Mac last slept and why, whether the Google sign-in works, and which StudyFlow login the worker serves.
          </li>
          <li>If the owner UID is missing or a placeholder, copy it from Firebase Console → Authentication → Users into the worker's LaunchAgent configuration.</li>
          <li>Restart the worker:
            <pre><code>launchctl kickstart -k gui/$(id -u)/com.studyflow.agent-worker</code></pre>
          </li>
        </ol>
      )}
    </section>
  );
}

// The worker gives up on Claude after 3 minutes, so a long wait is worth saying out loud.
const SLOW_AFTER_S = 90;
const clock = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

function WaitNotice({ job, status, onWhy }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  // createdAt is null for a moment after sending, until the server stamps it.
  const started = typeof job.createdAt?.toMillis === 'function' ? job.createdAt.toMillis() : now;
  const seconds = Math.max(0, Math.floor((now - started) / 1000));

  if (job.status === 'queued' && !status.online) {
    return (
      <div className="sf-wait is-offline" role="status">
        <span>Waiting for your Mac. It's {status.errored ? 'reporting an error' : 'offline'}, so this runs once it's back.</span>
        <button type="button" className="sf-linkbtn" onClick={onWhy}>Why?</button>
      </div>
    );
  }
  const working = job.status === 'processing';
  const picked = MODEL_CHOICES.find(choice => choice.id && choice.id === requestedModel(job.model));
  return (
    <div className="sf-wait" role="status" aria-live="polite">
      <Orb active />
      <span>
        {working ? `Thinking${picked ? ` with ${picked.label}` : ''}…` : 'Sent to your Mac…'}
        {working && seconds >= SLOW_AFTER_S && ' Taking longer than usual; it stops by itself after 3 minutes.'}
      </span>
      <span className="sf-wait-clock">{clock(seconds)}</span>
    </div>
  );
}

function errorOf(result) {
  try { return JSON.parse(result.content)?.error || 'That change could not be saved.'; } catch { return 'That change could not be saved.'; }
}

// Keeps a scroll box pinned to its end while the reader is at the end, also
// when content grows after render (a reply arriving, a card unfolding).
function useStickToBottom(trigger) {
  const boxRef = useRef(null);
  const innerRef = useRef(null);
  const pinned = useRef(true);
  const toEnd = useCallback(() => {
    const box = boxRef.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, []);
  const onScroll = useCallback(() => {
    const box = boxRef.current;
    if (box) pinned.current = box.scrollHeight - box.scrollTop - box.clientHeight < 96;
  }, []);
  useLayoutEffect(() => { if (pinned.current) toEnd(); }, [trigger, toEnd]);
  useEffect(() => {
    const inner = innerRef.current;
    if (!inner || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(() => { if (pinned.current) toEnd(); });
    observer.observe(inner);
    return () => observer.disconnect();
  }, [toEnd]);
  const pin = useCallback(() => { pinned.current = true; toEnd(); }, [toEnd]);
  return { boxRef, innerRef, onScroll, pin };
}

// Keyed by uid so a different account never sees the previous account's chat.
export default function Agent() {
  const { user } = useAuthContext();
  return <AgentChat key={user?.uid ?? 'signed-out'} user={user} />;
}

function AgentChat({ user }) {
  const status = useAgentStatus();
  const study = useStudyData();
  const remindersCtx = useReminders();
  const { timeZone } = useTimeZone();
  const uid = user?.uid ?? null;

  const [jobs, setJobs] = useState([]); // newest first, from Firestore
  const [loaded, setLoaded] = useState(false);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [working, setWorking] = useState({}); // `${jobId}:${actionId}` -> 'applying' | 'done' | 'failed' in this tab
  const applyingRef = useRef(false); // blocks a second click before React re-renders
  const [off, setOff] = useState({}); // jobId -> Set of action ids the student left out
  const [error, setError] = useState(null);
  const [picked, setPicked] = useState(null); // the chat the student opened; null = the latest
  const [draftId] = useState(newChatId); // the id of the first chat, before any exists
  const [query, setQuery] = useState('');
  const [confirmId, setConfirmId] = useState(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [diagnoseOpen, setDiagnoseOpen] = useState(false);
  const [model, setModel] = useState(readModel);
  const [now, setNow] = useState(() => Date.now());

  // Changes run through the same context functions the app's pages use, under
  // this user's Firebase session. The executor reads the latest state on every
  // call, so a change sees the subject created a moment earlier.
  const stateRef = useRef(null);
  const latest = {
    user,
    subjects: study.subjects,
    sessions: study.sessions,
    planEntries: study.planEntries,
    addSubject: study.addSubject,
    updateSubject: study.updateSubject,
    addSession: study.addSession,
    upsertPlanEntry: study.upsertPlanEntry,
    reminders: remindersCtx.reminders,
    addReminder: remindersCtx.addReminder,
    today: localDateString(),
    timeZone,
  };
  useLayoutEffect(() => { stateRef.current = latest; });
  const executor = useMemo(() => createToolExecutor(() => stateRef.current), []);

  useEffect(() => {
    if (!uid || !status.enabled) return undefined;
    return watchAgentJobs(uid, next => { setJobs(next); setLoaded(true); }, () => setError('Could not load your chats.'));
  }, [uid, status.enabled]);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const chats = useMemo(() => groupChats(jobs), [jobs]);
  const activeId = picked ?? chats[0]?.id ?? draftId;
  const ordered = chats.find(chat => chat.id === activeId)?.jobs ?? NO_JOBS;
  const scroll = useStickToBottom(ordered);
  const { pin } = scroll;
  // Opening another chat starts at its end.
  useLayoutEffect(() => { pin(); }, [activeId, pin]);

  const subjectIds = useMemo(() => study.subjects.map(s => String(s.firestoreId ?? s.id)), [study.subjects]);
  const subjectOf = useCallback(id => study.subjects.find(s => String(s.firestoreId ?? s.id) === id) || null, [study.subjects]);
  const subjectName = useCallback(id => subjectOf(id)?.name || 'a subject', [subjectOf]);

  // The composer waits only for the chat on screen; another chat can already be answering.
  const waiting = ordered.some(job => job.status === 'queued' || job.status === 'processing');

  function pickModel(value) {
    const next = requestedModel(value);
    setModel(next);
    saveModel(next);
  }

  async function send(text) {
    const trimmed = text.trim();
    if (!trimmed || sending || waiting || !uid) return;
    if (oldWorker && model.startsWith('gpt-')) {
      setError('Update and restart the Mac worker before using Codex models.');
      return;
    }
    if (trimmed.length > AGENT_LIMITS.MAX_USER_TEXT_CHARS) {
      setError(`Keep messages under ${AGENT_LIMITS.MAX_USER_TEXT_CHARS} characters.`);
      return;
    }
    setSending(true);
    setError(null);
    pin();
    try {
      const calendar = await calendarContext(uid, timeZone);
      await queueAgentJob(uid, { message: trimmed, timeZone, chatId: activeId, model, calendar });
      setInput('');
    } catch (err) {
      setError(err?.code === 'permission-denied'
        ? 'Your account cannot queue a request. Check that you are signed into the StudyFlow account served by your Mac worker.'
        : err?.code === 'unavailable' ? 'StudyFlow cannot reach Firebase. Check your internet connection and try again.'
          : 'Your message could not be sent. Check your connection and try again.');
    } finally {
      setSending(false);
    }
  }

  async function runAction(action) {
    if (action.tool !== 'create_calendar_event') return executor.run({ id: action.id, name: action.tool, input: action.input });
    try { await createCalendarEvent(user, action.input, timeZone); return { is_error: false }; }
    catch (err) { return { is_error: true, content: JSON.stringify({ error: err.message || 'The calendar event could not be saved.' }) }; }
  }

  function mark(jobId, ids, state) {
    setWorking(prev => {
      const next = { ...prev };
      for (const id of ids) { if (state) next[`${jobId}:${id}`] = state; else delete next[`${jobId}:${id}`]; }
      return next;
    });
  }

  // Applies the selected changes in order and skips the ones left out. Every
  // selected row shows "Applying" on the click itself, then flips as it lands;
  // Firestore is written twice in all (claim, then record), not per change.
  async function applySelected(job, actions, results) {
    if (applyingRef.current) return;
    applyingRef.current = true;
    const allIds = actions.map(a => a.id);
    const leftOut = off[job.id] ?? NO_OFF;
    const open = actions.filter(a => !results[a.id]);
    const run = open.filter(a => !leftOut.has(a.id));
    const runIds = run.map(a => a.id);
    mark(job.id, runIds, 'applying');
    try {
      const claimed = new Set(await claimActions(uid, job.id, runIds, open.filter(a => leftOut.has(a.id)).map(a => a.id), allIds));
      mark(job.id, runIds.filter(id => !claimed.has(id)), null);
      const outcomes = {};
      for (const action of run) {
        if (!claimed.has(action.id)) continue;
        const result = await runAction(action);
        outcomes[action.id] = result.is_error ? { status: 'failed', error: errorOf(result) } : { status: 'done' };
        mark(job.id, [action.id], outcomes[action.id].status);
      }
      if (Object.keys(outcomes).length) await recordActions(uid, job.id, outcomes, allIds);
    } catch {
      setError('Those changes could not be recorded. Check the app before trying again.');
      setWorking(prev => Object.fromEntries(Object.entries(prev).filter(([, v]) => v !== 'applying')));
    } finally {
      applyingRef.current = false;
    }
  }

  async function skipAll(job, actions, results) {
    if (applyingRef.current) return;
    applyingRef.current = true;
    try { await claimActions(uid, job.id, [], actions.filter(a => !results[a.id]).map(a => a.id), actions.map(a => a.id)); }
    catch { setError('Could not skip those changes.'); }
    finally { applyingRef.current = false; }
  }

  function toggle(jobId, actionId) {
    setOff(prev => {
      const next = new Set(prev[jobId] ?? NO_OFF);
      if (next.has(actionId)) next.delete(actionId); else next.add(actionId);
      return { ...prev, [jobId]: next };
    });
  }

  function newChat() {
    setHistoryOpen(false);
    setConfirmId(null);
    if (ordered.length) setPicked(newChatId());
  }

  function openChat(id) {
    setPicked(id);
    setConfirmId(null);
    setHistoryOpen(false);
  }

  async function removeChat(chat) {
    setConfirmId(null);
    try {
      await deleteAgentChat(uid, chat.jobs.map(job => job.id));
      if (chat.id === activeId) setPicked(newChatId());
    } catch { setError('Could not delete that chat.'); }
  }

  if (!status.checked) {
    return <Container fluid className="py-4 sf-agent-page"><Spinner animation="border" size="sm" /> Loading…</Container>;
  }
  if (!status.enabled) {
    return (
      <Container fluid className="py-4 sf-agent-page">
        <h1 className="sf-agent-title">Agent</h1>
        <p className="sf-agent-sub">The agent runs on a worker on your own computer, and it isn't set up for this account.</p>
      </Container>
    );
  }

  const today = localDateString();
  const anyWorking = Object.values(working).includes('applying');
  const shownChats = chats.filter(chat => chatMatches(chat, query));
  const activeChat = chats.find(chat => chat.id === activeId);
  const oldWorker = status.version < WORKER_VERSION;

  return (
    <Container fluid className="py-4 sf-agent-page">
      <header className="sf-agent-header">
        <div className="sf-agent-heading">
          <h1 className="sf-agent-title">Agent</h1>
          <p className="sf-agent-sub">Plans your day and week, adds to-dos and reminders. Nothing changes until you apply it.</p>
        </div>
        <StatusPill status={status} open={diagnoseOpen} onClick={() => setDiagnoseOpen(v => !v)} />
      </header>

      {diagnoseOpen && <Diagnose status={status} onClose={() => setDiagnoseOpen(false)} />}

      <div className="sf-agent-layout">
        <aside className={`sf-agent-history${historyOpen ? ' is-open' : ''}`} aria-label="Chats">
          <div className="sf-history-heading"><span>Conversations</span><span>{chats.length}</span></div>
          <Button variant="outline-secondary" size="sm" className="sf-agent-new" onClick={newChat}>
            <svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M10 4v12M4 10h12" />
            </svg>
            New chat
          </Button>
          {chats.length > 5 && (
            <Form.Control type="search" size="sm" className="sf-agent-search" placeholder="Search chats" value={query}
              onChange={e => setQuery(e.target.value)} aria-label="Search chats" />
          )}
          <ul className="sf-agent-chatlist">
            {shownChats.map(chat => (
              <li key={chat.id} className={`sf-agent-chatitem${chat.id === activeId ? ' is-active' : ''}`}>
                {confirmId === chat.id ? (
                  <div className="sf-agent-confirm" role="alert">
                    <span>Delete this chat?</span>
                    <span className="sf-agent-confirm-actions">
                      <Button size="sm" variant="link" className="sf-linkbtn" onClick={() => setConfirmId(null)}>Cancel</Button>
                      <Button size="sm" variant="danger" disabled={anyWorking} onClick={() => removeChat(chat)}>Delete</Button>
                    </span>
                  </div>
                ) : (
                  <>
                    <button type="button" className="sf-agent-chatbtn" onClick={() => openChat(chat.id)} aria-current={chat.id === activeId ? 'true' : undefined}>
                      <span className="sf-agent-chattitle">{chat.title}</span>
                      <span className="sf-agent-chatmeta">{relativeTime(chat.updatedAt, now)}</span>
                    </button>
                    <button type="button" className="sf-agent-chatdel" aria-label={`Delete chat: ${chat.title}`} onClick={() => setConfirmId(chat.id)}>
                      <svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M4 6h12M8 6V4h4v2M6 6l.7 10h6.6L14 6M8.5 9v4M11.5 9v4" />
                      </svg>
                    </button>
                  </>
                )}
              </li>
            ))}
            {loaded && !shownChats.length && <li className="sf-agent-chatempty">{query ? 'No chats match.' : 'No chats yet.'}</li>}
          </ul>
        </aside>

        <section className="sf-agent-chat" aria-label="Conversation">
          <div className="sf-agent-chatbar">
            <button type="button" className="sf-agent-history-toggle" aria-expanded={historyOpen} onClick={() => setHistoryOpen(v => !v)}>
              <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M3 5h14M3 10h14M3 15h14" /></svg>
              <span className="visually-hidden">Chats</span>
            </button>
            <span className="sf-agent-chatname">{activeChat?.title || 'New chat'}</span>
          </div>

          <div className="sf-agent-scroll" ref={scroll.boxRef} onScroll={scroll.onScroll} role="log" aria-label="Conversation with the agent">
            <div className="sf-agent-thread" ref={scroll.innerRef}>
              {!loaded && <div className="sf-wait" role="status"><Orb active /> Loading your chats…</div>}
              {loaded && ordered.length === 0 && (
                <div className="sf-agent-empty">
                  <Orb size="lg" />
                  <h2 className="sf-agent-empty-title">What should we get done?</h2>
                  <p className="sf-agent-empty-sub">I'll ask what's due first, then plan around it. Each chat starts fresh.</p>
                  <div className="sf-agent-suggestions">
                    {SUGGESTIONS.map(s => (
                      <button key={s.title} type="button" className="sf-agent-suggestion" onClick={() => send(s.text)} disabled={sending || waiting}>
                        <span className="sf-agent-suggestion-title">{s.title}</span>
                        <span className="sf-agent-suggestion-hint">{s.hint}</span>
                        <svg className="sf-agent-suggestion-arrow" width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 15 15 5M6 5h9v9" /></svg>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {ordered.map(job => {
                const draft = parseDraft(job.draftJson, { subjectIds, today });
                const results = parseResults(job.resultsJson);
                const actions = draft?.actions ?? [];
                return (
                  <div key={job.id} className="sf-turn">
                    <div className="sf-msg-user">{job.message}</div>

                    {(job.status === 'queued' || job.status === 'processing') && (
                      <WaitNotice job={job} status={status} onWhy={() => setDiagnoseOpen(true)} />
                    )}
                    {job.status === 'error' && (
                      <div className="sf-msg-error" role="alert">
                        <Orb />
                        <div className="sf-msg-error-copy"><strong>Couldn't complete that request</strong><span>{job.error || 'The request failed. Please try again.'}</span></div>
                        <Button size="sm" variant="outline-secondary" disabled={waiting || sending}
                          onClick={() => job.error?.includes('waited too long')
                            ? send(job.message)
                            : retryAgentJob(uid, job.id).catch(() => setError('Could not resend that message. Check your connection and try again.'))}>Try again</Button>
                      </div>
                    )}

                    {(job.status === 'review' || job.status === 'done') && draft && (
                      <div className="sf-msg-agent">
                        <Orb />
                        <div className="sf-msg-agent-body">
                          {draft.reply && <div className="sf-msg-agent-text">{draft.reply}</div>}
                          {actions.length > 0 && (
                            <Proposal job={job} actions={actions} results={results} working={working} anyWorking={anyWorking}
                              subjectName={subjectName} subjectOf={subjectOf} deselected={off[job.id] ?? NO_OFF}
                              onToggle={actionId => toggle(job.id, actionId)}
                              onApply={() => applySelected(job, actions, results)}
                              onSkipAll={() => skipAll(job, actions, results)} />
                          )}
                          {(isAnsweredModel(job.model) || draft.dropped > 0) && (
                            <div className="sf-msg-agent-meta">
                              {isAnsweredModel(job.model) && <span>{modelLabel(job.model)}</span>}
                              {draft.dropped > 0 && <span>{draft.dropped === 1 ? '1 change left out: the app couldn\'t accept it' : `${draft.dropped} changes left out: the app couldn't accept them`}</span>}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="sf-agent-composer-wrap">
            {error && <Alert variant="warning" className="py-2 mb-2" dismissible onClose={() => setError(null)}>{error}</Alert>}
            <Form onSubmit={e => { e.preventDefault(); send(input); }} className="sf-composer">
              <Form.Control as="textarea" rows={Math.min(6, Math.max(1, input.split('\n').length))} value={input} maxLength={AGENT_LIMITS.MAX_USER_TEXT_CHARS}
                placeholder={waiting ? 'Waiting for the answer…' : 'Plan my day, add a task, set a reminder…'}
                onChange={e => setInput(e.target.value)} disabled={sending || waiting}
                onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(input); } }}
                aria-label="Message the agent" className="sf-composer-input" />
              <div className="sf-composer-bar">
                <label className="sf-model" title={oldWorker ? 'Update the worker on your Mac to use this' : 'Choose the model that answers'}>
                  <svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M10 2.5l1.9 4.6 4.6 1.9-4.6 1.9L10 15.5l-1.9-4.6L3.5 9l4.6-1.9z" />
                  </svg>
                  <select value={model} onChange={e => pickModel(e.target.value)} aria-label="Model">
                    <option value="">Default</option>
                    <optgroup label="Claude">{MODEL_CHOICES.filter(choice => choice.id && !choice.id.startsWith('gpt-')).map(choice => <option key={choice.id} value={choice.id}>{choice.label}</option>)}</optgroup>
                    <optgroup label="Codex">{MODEL_CHOICES.filter(choice => choice.id.startsWith('gpt-')).map(choice => <option key={choice.id} value={choice.id}>{choice.label.replace('Codex · ', '')}</option>)}</optgroup>
                  </select>
                </label>
                {oldWorker && model && <span className="sf-composer-note">Needs the updated Mac worker</span>}
                <span className="sf-composer-hint">Enter to send · Shift+Enter for a new line</span>
                <button type="submit" className="sf-send" aria-label="Send message" disabled={sending || waiting || !input.trim()}>
                  <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M10 16V4M5 9l5-5 5 5" />
                  </svg>
                </button>
              </div>
            </Form>
          </div>
        </section>
      </div>
    </Container>
  );
}
