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
  cancelAgentJob, claimActions, deleteAgentChat, queueAgentJob, recordActions, replaceTurns, retryAgentJob, watchAgentJobs,
} from '../agent/jobs';
import { arrangeChats, chatMatches, groupChats, movePinned, newChatId, relativeTime } from '../agent/chats';
import { saveChatMeta, saveChatOrder, watchChatMeta } from '../agent/chatMeta';
import { MODEL_CHOICES, WORKER_VERSION, isAnsweredModel, modelLabel, requestedModel } from '../agent/model';
import { calendarContext, createCalendarEvent, deleteCalendarEvent } from '../agent/calendarConnection';
import { chatContext, contextParts, dayTotals, formatCost, formatDuration, formatTokens, promptTokens, readUsage } from '../agent/usage';
import { explainJobError } from '../agent/jobStatus';
import { localDateString } from '../utils/sessions';
import { Link } from 'react-router-dom';
import { ThinkingOrb } from 'thinking-orbs';
import CopyButton from '../components/CopyButton';
import { AgentSkeleton } from '../components/Skeleton';
import AgentChatList from '../components/AgentChatList';
import AgentLiveStatus from '../components/AgentLiveStatus';
import {
  IconAlert, IconCheck, IconPencil, IconRegenerate, IconStop, IconTerminal, IconUndo,
} from '../components/ReminderIcons';
import '../styles/agent.css';
import { useSubjectPaint } from '../hooks/useSubjectPaint';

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
const STATE_LABEL = { done: 'Applied', skipped: 'Skipped', failed: 'Failed', applying: 'Applying', undone: 'Undone', undoing: 'Undoing' };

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
  const paint = useSubjectPaint();
  const subject = input.subject_id ? subjectOf(input.subject_id) : null;
  if (!subject && !PRIORITY_LABEL[input.priority]) return null;
  return (
    <span className="sf-rem-meta sf-item-pills">
      {subject && (
        <span className="sf-rem-subject" style={{ '--subject': paint(subject) || 'var(--primary)' }}>
          <span className="sf-rem-dot" aria-hidden="true" />{subject.name}
        </span>
      )}
      {PRIORITY_LABEL[input.priority] && <span className={`sf-rem-prio-pill is-${input.priority}`}>{PRIORITY_LABEL[input.priority]} priority</span>}
    </span>
  );
}

function Proposal({ job, actions, results, working, anyWorking, subjectName, subjectOf, deselected, onToggle, onApply, onSkipAll, onUndo }) {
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
    if (local === 'undoing' || (local === 'undone' && outcome === 'done')) return local;
    if (local && (!outcome || outcome === 'applying')) return local;
    if (outcome) return outcome;
    return deselected.has(action.id) ? 'off' : 'on';
  };
  const busyHere = actions.some(a => ['applying', 'undoing'].includes(stateOf(a)));
  const undoable = actions.filter(a => stateOf(a) === 'done' && results[a.id]?.undo).length;
  const remindersLanded = actions.some(a => a.tool === 'create_reminder' && stateOf(a) === 'done');
  const undoButton = undoable > 0 && !busyHere && (
    <button type="button" className="sf-ghostbtn" disabled={anyWorking} onClick={onUndo}>
      <IconUndo size={14} />{undoable > 1 ? `Undo ${undoable}` : 'Undo'}
    </button>
  );

  // Once every change is decided, the card folds to one line.
  if (!open.length && !expanded && !busyHere) {
    const summary = [
      counts.done && `${counts.done} applied`,
      counts.undone && `${counts.undone} undone`,
      counts.skipped && `${counts.skipped} skipped`,
      counts.failed && `${counts.failed} failed`,
    ].filter(Boolean).join(' · ') || 'Reviewed';
    return (
      <div className="sf-proposal-folded">
        <span className="sf-proposal-folded-count">{actions.length} {actions.length === 1 ? 'change' : 'changes'}</span>
        <span className="sf-proposal-folded-summary">{summary}</span>
        <span className="sf-proposal-folded-actions">
          {remindersLanded && <Link className="sf-ghostbtn" to="/app/reminders">Open Reminders</Link>}
          {undoButton}
          <button type="button" className="sf-ghostbtn" onClick={() => setExpanded(true)} aria-expanded="false">Show</button>
        </span>
      </div>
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

      <ApplyStatus actions={actions} stateOf={stateOf} undoButton={undoButton} />

      {open.length > 0 && !busyHere && (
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

// Live progress while changes land or come back out, then where to find them.
function ApplyStatus({ actions, stateOf, undoButton }) {
  const states = actions.map(stateOf);
  const count = state => states.filter(s => s === state).length;
  const [applying, done, failed, undone, undoing] = ['applying', 'done', 'failed', 'undone', 'undoing'].map(count);
  const reminders = actions.some((a, i) => a.tool === 'create_reminder' && states[i] === 'done');
  if (!applying && !done && !failed && !undone && !undoing) return null;
  const busy = applying || undoing;
  return (
    <div className={`sf-apply-status${busy ? ' is-busy' : failed ? ' is-failed' : ' is-done'}`} role="status">
      {busy ? <Spinner animation="border" size="sm" aria-hidden="true" /> : <span className="sf-apply-status-mark" aria-hidden="true">{failed ? '' : <IconCheck size={11} />}</span>}
      <span>
        {applying ? `Applying ${done + failed + 1} of ${done + failed + applying}…`
          : undoing ? `Undoing ${undoing === 1 ? '1 change' : `${undoing} changes`}…`
            : `${[done && `${done} applied`, undone && `${undone} undone`, failed && `${failed} failed`].filter(Boolean).join(', ')}.`}
      </span>
      {!busy && reminders && <Link className="sf-apply-status-link" to="/app/reminders">Open Reminders</Link>}
      {undoButton}
    </div>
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

// Model, tokens, cost and time for one reply. Cost is what the run would cost
// on the API; the Claude plan on the Mac covers it.
function UsageLine({ job }) {
  const usage = readUsage(job.usage);
  const model = isAnsweredModel(job.model) ? modelLabel(job.model) : '';
  if (!usage && !model) return null;
  const prompt = usage ? promptTokens(usage) : 0;
  return (
    <span className="sf-usage-line">
      {model && <span className="sf-usage-model">{model}</span>}
      {prompt > 0 && (
        <span title={`${usage.input.toLocaleString()} new, ${usage.cacheRead.toLocaleString()} read from cache, ${usage.cacheWrite.toLocaleString()} written to cache`}>
          {formatTokens(prompt)} in
        </span>
      )}
      {usage?.output > 0 && <span>{formatTokens(usage.output)} out</span>}
      {usage?.costUsd > 0 && <span title="What this reply would cost on the Claude API. Your Claude plan covers it.">{formatCost(usage.costUsd)}</span>}
      {usage?.durationMs > 0 && <span>{formatDuration(usage.durationMs)}</span>}
    </span>
  );
}

// How much of the model's context window this chat fills, and what fills it.
// The button stays small in the chat bar; the panel holds the detail.
function ContextMeter({ jobs }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = e => { if (e.type === 'keydown' ? e.key === 'Escape' : !ref.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', close); };
  }, [open]);
  if (!jobs.length) return null;
  const ctx = chatContext(jobs);
  const split = contextParts(jobs);
  const high = ctx?.share != null && ctx.share >= 0.75;
  const pct = share => `${(share * 100).toFixed(share < 0.1 ? 1 : 0)}%`;
  const base = ctx ? (ctx.window || ctx.used) : 0;
  return (
    <div className={`sf-context${high ? ' is-high' : ''}`} ref={ref}>
      <button type="button" className="sf-context-btn" aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen(v => !v)}>
        <span className="sf-context-label">Context</span>
        {ctx?.share != null && (
          <span className="sf-context-bar" aria-hidden="true"><span style={{ transform: `scaleX(${Math.max(0.03, ctx.share)})` }} /></span>
        )}
        <span className="sf-context-num">{ctx ? (ctx.share != null ? pct(ctx.share) : formatTokens(ctx.used)) : '–'}</span>
      </button>
      {open && (
        <div className="sf-context-panel" role="dialog" aria-label="Context used by this chat">
          <p className="sf-context-panel-title">Context</p>
          {!ctx ? (
            <p className="sf-context-panel-note">Measured after the next reply. Replies from before today's update didn't record it.</p>
          ) : (
            <>
              <div className="sf-context-total">
                <span>{ctx.share != null ? `${pct(ctx.share)} used` : `${formatTokens(ctx.used)} tokens`}</span>
                <span>{formatTokens(ctx.used)}{ctx.window ? ` / ${formatTokens(ctx.window)}` : ''}</span>
              </div>
              <div className="sf-context-stack" role="img" aria-label={`${formatTokens(ctx.used)} of ${ctx.window ? formatTokens(ctx.window) : 'an unknown number of'} tokens used`}>
                {split?.rows.map(row => <span key={row.key} className={`is-${row.key}`} style={{ flexGrow: row.tokens / base }} />)}
                {ctx.window > 0 && <span className="is-free" style={{ flexGrow: Math.max(0, ctx.window - ctx.used) / base }} />}
              </div>
              <ul className="sf-context-rows">
                {split?.rows.map(row => (
                  <li key={row.key}>
                    <span className={`sf-context-swatch is-${row.key}`} aria-hidden="true" />
                    <span className="sf-context-row-label">{row.label}</span>
                    <span className="sf-context-row-num">{formatTokens(row.tokens)}</span>
                    <span className="sf-context-row-pct">{pct(row.tokens / base)}</span>
                  </li>
                ))}
                {ctx.window > 0 && (
                  <li className="is-free-row">
                    <span className="sf-context-swatch is-free" aria-hidden="true" />
                    <span className="sf-context-row-label">Free</span>
                    <span className="sf-context-row-num">{formatTokens(Math.max(0, ctx.window - ctx.used))}</span>
                    <span className="sf-context-row-pct">{pct(Math.max(0, ctx.window - ctx.used) / base)}</span>
                  </li>
                )}
              </ul>
              <p className="sf-context-panel-note">
                Every message sends all of this again.{high ? ' Start a new chat to keep replies fast.' : ''}
                {split?.estimated ? ' The total is what the model reported; the split is estimated from each part\'s length.' : ''}
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
}

// Lines in the shape of a reply while it's on its way.
function ReplySkeleton() {
  return (
    <div className="sf-skeleton" aria-hidden="true">
      <span className="sf-skeleton-line is-w1" />
      <span className="sf-skeleton-line is-w2" />
      <span className="sf-skeleton-line is-w3" />
    </div>
  );
}

// Another model to offer when this one hit its limit or isn't on the plan.
function otherModel(picked) {
  const id = requestedModel(picked);
  const next = id.startsWith('gpt-') || id === '' ? (id === '' ? 'haiku' : 'sonnet') : ['sonnet', 'haiku', 'opus'].find(alias => alias !== id);
  return MODEL_CHOICES.find(choice => choice.id === next);
}

// What broke, in words, and the button that fixes it.
function JobError({ job, disabled, onRetry, onRetryWith, onMacStatus }) {
  const why = explainJobError(job.error);
  const alt = why.fix === 'other-model' ? otherModel(job.model) : null;
  return (
    <div className="sf-msg-error" role="alert">
      <span className="sf-msg-error-icon" aria-hidden="true"><IconAlert size={18} /></span>
      <div className="sf-msg-error-copy">
        <strong>{why.title}</strong>
        <span>{why.detail}</span>
        {why.hint && <span>{why.hint}</span>}
        {why.command && (
          <span className="sf-msg-error-cmd">
            <IconTerminal size={15} />
            <code>{why.command}</code>
            <CopyButton text={why.command} label="Copy command" />
          </span>
        )}
      </div>
      <div className="sf-msg-error-actions">
        {alt && <Button size="sm" disabled={disabled} onClick={() => onRetryWith(alt.id)}>Try with {alt.label}</Button>}
        {why.fix === 'settings' && <Link className="btn btn-sm btn-outline-secondary" to="/app/settings">Open Settings</Link>}
        {why.fix === 'mac' && <Button size="sm" variant="outline-secondary" onClick={onMacStatus}>Mac status</Button>}
        <Button size="sm" variant={why.fix === 'retry' ? 'primary' : 'outline-secondary'} disabled={disabled} onClick={onRetry}>
          <IconRegenerate size={14} />Try again
        </Button>
      </div>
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
  const [meta, setMeta] = useState({}); // chatId -> name, pin, order, archived
  const [loaded, setLoaded] = useState(false);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [stopping, setStopping] = useState(null); // job id being stopped
  const [working, setWorking] = useState({}); // `${jobId}:${actionId}` -> 'applying' | 'done' | 'failed' | 'undoing' | 'undone' in this tab
  const applyingRef = useRef(false); // blocks a second click before React re-renders
  const [off, setOff] = useState({}); // jobId -> Set of action ids the student left out
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null); // { id, text, undo? } shown for a few seconds
  const [picked, setPicked] = useState(null); // the chat the student opened; null = the latest
  const [draftId] = useState(newChatId); // the id of the first chat, before any exists
  const [query, setQuery] = useState('');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [diagnoseOpen, setDiagnoseOpen] = useState(false);
  const [model, setModel] = useState(readModel);
  const [editing, setEditing] = useState(null); // { jobId, text }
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
    deleteSubject: study.deleteSubject,
    addSession: study.addSession,
    deleteSession: study.deleteSession,
    upsertPlanEntry: study.upsertPlanEntry,
    reminders: remindersCtx.reminders,
    addReminder: remindersCtx.addReminder,
    removeReminder: remindersCtx.removeReminder,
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
    if (!uid || !status.enabled) return undefined;
    return watchChatMeta(uid, setMeta);
  }, [uid, status.enabled]);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!notice) return undefined;
    const timer = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(timer);
  }, [notice]);
  const notify = (text, undo) => setNotice(prev => ({ id: (prev?.id ?? 0) + 1, text, undo }));

  const chats = useMemo(() => groupChats(jobs), [jobs]);
  const arranged = useMemo(() => arrangeChats(chats, meta), [chats, meta]);
  const shown = useMemo(() => {
    const match = list => list.filter(chat => chatMatches(chat, query));
    return { pinned: match(arranged.pinned), recent: match(arranged.recent), archived: match(arranged.archived) };
  }, [arranged, query]);
  const latestChat = [...arranged.pinned, ...arranged.recent].sort((a, b) => b.updatedAt - a.updatedAt)[0];
  const activeId = picked ?? latestChat?.id ?? draftId;
  const activeChat = [...arranged.pinned, ...arranged.recent, ...arranged.archived].find(chat => chat.id === activeId);
  const ordered = activeChat?.jobs ?? NO_JOBS;
  const scroll = useStickToBottom(ordered);
  const { pin } = scroll;
  // Opening another chat starts at its end.
  useLayoutEffect(() => { pin(); }, [activeId, pin]);

  const subjectIds = useMemo(() => study.subjects.map(s => String(s.firestoreId ?? s.id)), [study.subjects]);
  const subjectOf = useCallback(id => study.subjects.find(s => String(s.firestoreId ?? s.id) === id) || null, [study.subjects]);
  const subjectName = useCallback(id => subjectOf(id)?.name || 'a subject', [subjectOf]);

  // The composer waits only for the chat on screen; another chat can already be answering.
  const running = ordered.find(job => job.status === 'queued' || job.status === 'processing');
  const waiting = Boolean(running);

  function pickModel(value) {
    const next = requestedModel(value);
    setModel(next);
    saveModel(next);
  }

  function sendProblem(err) {
    return err?.code === 'permission-denied'
      ? 'Your account cannot queue a request. Check that you are signed into the StudyFlow account served by your Mac worker.'
      : err?.code === 'unavailable' ? 'StudyFlow cannot reach Firebase. Check your internet connection and try again.'
        : 'Your message could not be sent. Check your connection and try again.';
  }

  function checkMessage(text, pick) {
    if (oldWorker && pick.startsWith('gpt-')) return 'Update and restart the Mac worker before using Codex models.';
    if (text.length > AGENT_LIMITS.MAX_USER_TEXT_CHARS) return `Keep messages under ${AGENT_LIMITS.MAX_USER_TEXT_CHARS} characters.`;
    return null;
  }

  async function send(text) {
    const trimmed = text.trim();
    if (!trimmed || sending || waiting || !uid) return;
    const problem = checkMessage(trimmed, model);
    if (problem) { setError(problem); return; }
    setSending(true);
    setError(null);
    pin();
    try {
      const calendar = await calendarContext(uid, timeZone);
      await queueAgentJob(uid, { message: trimmed, timeZone, chatId: activeId, model, calendar });
      setInput('');
    } catch (err) {
      setError(sendError(err));
    } finally {
      setSending(false);
    }
  }
  const sendError = sendProblem;

  // Edit, regenerate and resend: this turn and every later one in the chat
  // are replaced by the new message. Changes already applied stay applied.
  async function replaceFrom(job, text, pick = model) {
    const trimmed = text.trim();
    if (!trimmed || sending || !uid) return false;
    const problem = checkMessage(trimmed, pick);
    if (problem) { setError(problem); return false; }
    const from = ordered.findIndex(item => item.id === job.id);
    const removeIds = ordered.slice(Math.max(0, from)).map(item => item.id);
    setSending(true);
    setError(null);
    pin();
    try {
      const calendar = await calendarContext(uid, timeZone);
      await replaceTurns(uid, removeIds, { message: trimmed, timeZone, chatId: activeId, model: pick, calendar });
      return true;
    } catch (err) {
      setError(sendProblem(err));
      return false;
    } finally {
      setSending(false);
    }
  }

  async function stop(job) {
    setStopping(job.id);
    try {
      await cancelAgentJob(uid, job.id);
      notify('Stopped. Edit the message or send it again.');
    } catch {
      setError('Could not stop that request. It may have just finished.');
    } finally {
      setStopping(null);
    }
  }

  async function retry(job) {
    if (job.status === 'cancelled' || job.error?.includes('waited too long')) { await replaceFrom(job, job.message, requestedModel(job.model)); return; }
    retryAgentJob(uid, job.id).catch(() => setError('Could not resend that message. Check your connection and try again.'));
  }

  async function runAction(action) {
    if (action.tool !== 'create_calendar_event') return executor.run({ id: action.id, name: action.tool, input: action.input });
    try {
      const { eventId } = await createCalendarEvent(user, action.input, timeZone);
      return { is_error: false, content: JSON.stringify(eventId ? { undo: { op: 'calendar', eventId } } : {}) };
    } catch (err) { return { is_error: true, content: JSON.stringify({ error: err.message || 'The calendar event could not be saved.' }) }; }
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
  // Each applied change keeps what it takes to undo it.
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
        outcomes[action.id] = result.is_error ? { status: 'failed', error: errorOf(result) } : { status: 'done', undo: undoOf(result) };
        mark(job.id, [action.id], outcomes[action.id].status);
      }
      if (Object.keys(outcomes).length) await recordActions(uid, job.id, outcomes, allIds);
      const landed = Object.values(outcomes).filter(o => o.status === 'done').length;
      if (landed) notify(`${landed === 1 ? '1 change' : `${landed} changes`} applied.`);
    } catch {
      setError('Those changes could not be recorded. Check the app before trying again.');
      setWorking(prev => Object.fromEntries(Object.entries(prev).filter(([, v]) => v !== 'applying')));
    } finally {
      applyingRef.current = false;
    }
  }

  // Reverses the applied changes of one reply, newest first (so plan hours
  // for a subject made in the same reply go before the subject).
  async function undoApplied(job, actions, results) {
    if (applyingRef.current) return;
    applyingRef.current = true;
    const targets = actions.filter(a => results[a.id]?.status === 'done' && results[a.id].undo).reverse();
    mark(job.id, targets.map(a => a.id), 'undoing');
    const outcomes = {};
    try {
      for (const action of targets) {
        const info = results[action.id].undo;
        try {
          if (info.op === 'calendar') await deleteCalendarEvent(user, info.eventId);
          else await executor.undo(info);
          outcomes[action.id] = { status: 'undone' };
          mark(job.id, [action.id], 'undone');
        } catch (err) {
          const reason = err?.message && err.message.length < 160 ? err.message : 'It could not be saved.';
          outcomes[action.id] = { status: 'done', undo: info, error: `Not undone: ${reason}` };
          mark(job.id, [action.id], null);
        }
      }
      await recordActions(uid, job.id, outcomes, actions.map(a => a.id));
      const undone = Object.values(outcomes).filter(o => o.status === 'undone').length;
      const kept = targets.length - undone;
      notify(kept ? `${undone} undone, ${kept} could not be. See the card for why.` : `${undone === 1 ? '1 change' : `${undone} changes`} undone.`);
    } catch {
      setError('The undo could not be recorded. Check the app before trying again.');
      setWorking(prev => Object.fromEntries(Object.entries(prev).filter(([, v]) => v !== 'undoing')));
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
    setEditing(null);
    if (ordered.length) setPicked(newChatId());
  }

  function openChat(id) {
    setPicked(id);
    setEditing(null);
    setHistoryOpen(false);
  }

  const saveMeta = (chat, patch) => saveChatMeta(uid, chat.id, meta[chat.id], patch)
    .catch(() => setError('Could not save that change to the chat. Check your connection.'));

  function renameChat(chat, title) {
    saveMeta(chat, { title: title.trim() === chat.autoTitle ? '' : title });
  }

  function pinChat(chat, on) {
    saveMeta(chat, { pinned: on, order: on ? arranged.pinned.length : 0 });
  }

  function moveChat(chatId, to) {
    saveChatOrder(uid, movePinned(arranged.pinned, chatId, to), meta)
      .catch(() => setError('Could not save the new order. Check your connection.'));
  }

  function archiveChat(chat, on) {
    saveMeta(chat, { archived: on, pinned: on ? false : chat.pinned });
    if (on && chat.id === activeId) setPicked(newChatId());
    if (on) notify('Chat archived.', () => saveMeta(chat, { archived: false }));
  }

  async function removeChat(chat) {
    try {
      await deleteAgentChat(uid, chat.jobs.map(job => job.id), chat.id);
      if (chat.id === activeId) setPicked(newChatId());
      notify('Chat deleted.');
    } catch { setError('Could not delete that chat.'); }
  }

  if (!status.checked) {
    return <AgentSkeleton />;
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
  const anyWorking = Object.values(working).some(v => v === 'applying' || v === 'undoing');
  const oldWorker = status.version < WORKER_VERSION;
  const dayStart = new Date(now);
  dayStart.setHours(0, 0, 0, 0);
  const day = dayTotals(jobs, dayStart.getTime());
  const lastId = ordered.at(-1)?.id;
  const pickedLabel = MODEL_CHOICES.find(choice => choice.id && choice.id === model)?.label.replace('Codex · ', '');

  return (
    <Container fluid className="py-4 sf-agent-page">
      <header className="sf-agent-header">
        <div className="sf-agent-heading">
          <h1 className="sf-agent-title">Agent</h1>
          <p className="sf-agent-sub">Plans your day and week, adds to-dos and reminders. Nothing changes until you apply it.</p>
        </div>
        <div className="sf-agent-header-side">
          {day.requests > 0 && (
            <span className="sf-usage-chip" title="Requests sent today, the tokens they used, and what they would cost on the Claude API. Your Claude plan covers them.">
              <span className="sf-usage-chip-label">Today</span>
              <span><b>{day.requests}</b> {day.requests === 1 ? 'request' : 'requests'}</span>
              {day.tokens > 0 && <span><b>{formatTokens(day.tokens)}</b> tokens</span>}
              {day.costUsd > 0 && <span><b>{formatCost(day.costUsd)}</b> API value</span>}
            </span>
          )}
          <StatusPill status={status} open={diagnoseOpen} onClick={() => setDiagnoseOpen(v => !v)} />
        </div>
      </header>

      {diagnoseOpen && <Diagnose status={status} onClose={() => setDiagnoseOpen(false)} />}

      <div className="sf-agent-layout">
        <aside className={`sf-agent-history${historyOpen ? ' is-open' : ''}`} aria-label="Chats">
          <AgentChatList pinned={shown.pinned} recent={shown.recent} archived={shown.archived} activeId={activeId} now={now}
            loaded={loaded} busy={anyWorking} query={query} onQuery={setQuery} onOpen={openChat} onNew={newChat}
            onRename={renameChat} onPin={pinChat} onMove={moveChat} onArchive={archiveChat} onDelete={removeChat} />
        </aside>

        <section className="sf-agent-chat" aria-label="Conversation">
          <div className="sf-agent-chatbar">
            <button type="button" className="sf-agent-history-toggle" aria-expanded={historyOpen} onClick={() => setHistoryOpen(v => !v)}>
              <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M3 5h14M3 10h14M3 15h14" /></svg>
              <span className="visually-hidden">Chats</span>
            </button>
            <span className="sf-agent-chatname">{activeChat?.title || 'New chat'}</span>
            {activeChat?.archived && <span className="sf-agent-chattag">Archived</span>}
            <ContextMeter jobs={ordered} />
          </div>

          <div className="sf-agent-scroll" ref={scroll.boxRef} onScroll={scroll.onScroll} role="log" aria-label="Conversation with the agent">
            <div className="sf-agent-thread" ref={scroll.innerRef}>
              {!loaded && <div role="status"><span className="visually-hidden">Loading your chats</span><ReplySkeleton /></div>}
              {loaded && ordered.length === 0 && (
                <div className="sf-agent-empty">
                  <ThinkingOrb state="breathing" size={64} aria-label="Agent ready" />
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

              {ordered.map((job, index) => {
                const draft = parseDraft(job.draftJson, { subjectIds, today });
                const results = parseResults(job.resultsJson);
                const actions = draft?.actions ?? [];
                const later = ordered.length - index - 1;
                const isEditing = editing?.jobId === job.id;
                const canChange = !waiting && !sending && !anyWorking;
                return (
                  <div key={job.id} className="sf-turn">
                    {isEditing ? (
                      <form className="sf-msg-edit" onSubmit={async e => {
                        e.preventDefault();
                        if (await replaceFrom(job, editing.text)) setEditing(null);
                      }}>
                        <Form.Control as="textarea" autoFocus rows={Math.min(8, Math.max(2, editing.text.split('\n').length))} value={editing.text}
                          maxLength={AGENT_LIMITS.MAX_USER_TEXT_CHARS} aria-label="Edit your message"
                          onChange={e => setEditing({ jobId: job.id, text: e.target.value })}
                          onKeyDown={e => { if (e.key === 'Escape') setEditing(null); }} />
                        <div className="sf-msg-edit-bar">
                          <span className="sf-msg-edit-note">
                            {later > 0 ? `Replaces this reply and the ${later === 1 ? 'turn' : `${later} turns`} after it.` : 'Replaces this reply.'} Changes you applied stay.
                          </span>
                          <Button size="sm" variant="link" className="sf-linkbtn" onClick={() => setEditing(null)}>Cancel</Button>
                          <Button size="sm" type="submit" disabled={sending || !editing.text.trim()}>Send</Button>
                        </div>
                      </form>
                    ) : (
                      <div className="sf-msg-user-wrap">
                        <div className="sf-msg-user">{job.message}</div>
                        <div className="sf-msg-tools is-user">
                          <CopyButton text={job.message} label="Copy message" />
                          <button type="button" className="sf-toolbtn" aria-label="Edit message" title={canChange ? 'Edit message' : 'Wait for the current reply first'}
                            disabled={!canChange} onClick={() => setEditing({ jobId: job.id, text: job.message })}>
                            <IconPencil size={15} />
                          </button>
                        </div>
                      </div>
                    )}

                    {!isEditing && (job.status === 'queued' || job.status === 'processing') && (
                      <AgentLiveStatus job={job} status={status} stopping={stopping === job.id}
                        modelName={pickedLabelFor(job.model) || (job.model ? '' : pickedLabel)}
                        onStop={() => stop(job)} onWhy={() => setDiagnoseOpen(true)} />
                    )}
                    {!isEditing && (job.status === 'processing' || (job.status === 'queued' && status.online)) && <ReplySkeleton />}
                    {!isEditing && job.status === 'cancelled' && (
                      <div className="sf-msg-stopped">
                        <span>You stopped this request.</span>
                        <button type="button" className="sf-ghostbtn" disabled={!canChange} onClick={() => retry(job)}>
                          <IconRegenerate size={14} />Send again
                        </button>
                      </div>
                    )}
                    {!isEditing && job.status === 'error' && (
                      <JobError job={job} disabled={waiting || sending}
                        onRetry={() => retry(job)}
                        onRetryWith={alias => replaceFrom(job, job.message, alias)}
                        onMacStatus={() => setDiagnoseOpen(true)} />
                    )}

                    {!isEditing && (job.status === 'review' || job.status === 'done') && draft && (
                      <div className="sf-msg-agent">
                        <div className="sf-msg-agent-body">
                          {draft.reply && <div className="sf-msg-agent-text">{draft.reply}</div>}
                          {actions.length > 0 && (
                            <Proposal job={job} actions={actions} results={results} working={working} anyWorking={anyWorking}
                              subjectName={subjectName} subjectOf={subjectOf} deselected={off[job.id] ?? NO_OFF}
                              onToggle={actionId => toggle(job.id, actionId)}
                              onApply={() => applySelected(job, actions, results)}
                              onSkipAll={() => skipAll(job, actions, results)}
                              onUndo={() => undoApplied(job, actions, results)} />
                          )}
                          <div className="sf-msg-tools">
                            <UsageLine job={job} />
                            {draft.dropped > 0 && <span className="sf-msg-dropped">{draft.dropped === 1 ? '1 change left out: the app couldn\'t accept it' : `${draft.dropped} changes left out: the app couldn't accept them`}</span>}
                            <span className="sf-msg-tools-actions">
                              {draft.reply && <CopyButton text={draft.reply} label="Copy reply" />}
                              {job.id === lastId && (
                                <button type="button" className="sf-toolbtn" aria-label="Regenerate reply" title={canChange ? 'Ask again for a new reply' : 'Wait for the current reply first'}
                                  disabled={!canChange} onClick={() => replaceFrom(job, job.message)}>
                                  <IconRegenerate size={15} />
                                </button>
                              )}
                            </span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="sf-agent-composer-wrap">
            {notice && (
              <div key={notice.id} className="sf-agent-toast" role="status">
                <IconCheck size={13} />
                <span>{notice.text}</span>
                {notice.undo && <button type="button" className="sf-linkbtn" onClick={() => { notice.undo(); setNotice(null); }}>Undo</button>}
              </div>
            )}
            {error && <Alert variant="warning" className="py-2 mb-2" dismissible onClose={() => setError(null)}>{error}</Alert>}
            <Form onSubmit={e => { e.preventDefault(); send(input); }} className="sf-composer">
              <Form.Control as="textarea" rows={Math.min(6, Math.max(1, input.split('\n').length))} value={input} maxLength={AGENT_LIMITS.MAX_USER_TEXT_CHARS}
                placeholder={waiting ? 'Working on your last message…' : 'Plan my day, add a task, set a reminder…'}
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
                {oldWorker && <span className="sf-composer-note">Restart the Mac worker for usage and Stop</span>}
                <span className="sf-composer-hint">Enter to send · Shift+Enter for a new line</span>
                {waiting ? (
                  <button type="button" className="sf-send is-stop" aria-label="Stop the reply" disabled={stopping === running.id} onClick={() => stop(running)}>
                    <IconStop size={16} />
                  </button>
                ) : (
                  <button type="submit" className="sf-send" aria-label="Send message" disabled={sending || !input.trim()}>
                    {sending ? <Spinner animation="border" size="sm" /> : (
                      <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M10 16V4M5 9l5-5 5 5" />
                      </svg>
                    )}
                  </button>
                )}
              </div>
            </Form>
          </div>
        </section>
      </div>
    </Container>
  );
}

// The picked model's short name for a request still waiting ('' for the default).
function pickedLabelFor(id) {
  const choice = MODEL_CHOICES.find(item => item.id && item.id === requestedModel(id));
  return choice ? choice.label.replace('Codex · ', '') : '';
}

// The undo data a successful change returned, if any.
function undoOf(result) {
  try { return JSON.parse(result.content)?.undo || undefined; } catch { return undefined; }
}
