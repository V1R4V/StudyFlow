import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Alert, Button, Card, Container, Form, Spinner } from 'react-bootstrap';
import { useAuthContext } from '../context/AuthContext';
import { useStudyData } from '../context/StudyDataContext';
import { useReminders } from '../context/RemindersContext';
import { useTimeZone } from '../hooks/useTimeZone';
import { useAgentStatus } from '../hooks/useAgentStatus';
import { createToolExecutor } from '../agent/executor';
import { AGENT_LIMITS } from '../agent/toolSchemas';
import { describeAction, parseDraft, parseResults } from '../agent/proposal';
import {
  claimAction, deleteAgentChat, queueAgentJob, recordAction, retryAgentJob, watchAgentJobs,
} from '../agent/jobs';
import { chatMatches, groupChats, newChatId, relativeTime } from '../agent/chats';
import { modelLabel } from '../agent/model';
import { localDateString } from '../utils/sessions';
import '../styles/agent.css';

const SUGGESTIONS = [
  { title: 'Plan my day', hint: 'Hours per subject for today', text: 'Plan my day.' },
  { title: 'Plan my week', hint: 'Spread work up to your deadlines', text: 'Plan my week.' },
  { title: 'Add to my to-do list', hint: 'Tasks with due dates', text: 'Add my tasks to my to-do list.' },
  { title: 'Set deadline reminders', hint: 'Exams and assignments', text: 'Set reminders for my deadlines.' },
];

const NO_JOBS = [];

const STATUS_LABEL = { done: 'Done', skipped: 'Skipped', failed: 'Failed', applying: 'Interrupted' };

// Proposed changes are shown in these groups, in this order.
const GROUPS = [
  ['plan', 'Study plan'],
  ['reminder', 'Reminders'],
  ['goal', 'Subjects and goals'],
  ['log', 'Logged study'],
];
const GROUP_OF = {
  set_plan_hours: 'plan',
  create_reminder: 'reminder',
  set_subject_goal: 'goal',
  create_subject: 'goal',
  log_study_session: 'log',
};

// Noon avoids a date slipping a day when the browser's zone differs from the stored one.
const dayLabel = ymd => new Date(`${ymd}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
const timeLabel = hhmm => {
  const [h, m] = hhmm.split(':').map(Number);
  return new Date(2000, 0, 1, h, m).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
};

// One change as a short title and a quieter detail line.
function present(action, subjectName) {
  const i = action.input || {};
  const subject = subjectName(i.subject_id);
  switch (action.tool) {
    case 'set_plan_hours':
      return { title: i.hours > 0 ? `${subject}: ${i.hours}h` : `Clear ${subject} plan`, detail: dayLabel(i.date) };
    case 'create_reminder':
      return {
        title: i.title,
        detail: [i.due_date && dayLabel(i.due_date), i.due_time && timeLabel(i.due_time),
          i.priority && i.priority !== 'none' && `${i.priority} priority`, i.subject_id && subject].filter(Boolean).join(' · '),
      };
    case 'set_subject_goal':
      return { title: `${subject}: ${i.weekly_goal_hours}h a week`, detail: i.daily_goal_hours != null ? `${i.daily_goal_hours}h a day` : '' };
    case 'create_subject':
      return { title: `New subject: ${i.name}`, detail: i.weekly_goal_hours != null ? `${i.weekly_goal_hours}h a week` : '' };
    case 'log_study_session':
      return { title: `${subject}: ${i.minutes} min`, detail: dayLabel(i.date) };
    default:
      return { title: describeAction(action, subjectName), detail: '' };
  }
}

// The changes Claude proposed for one request, grouped by kind. Each row can be
// applied or skipped on its own; with several open, "Apply all" does the rest.
function Changes({ job, actions, results, working, anyWorking, subjectName, onApply, onSkip, onApplyAll, onSkipAll }) {
  const reviewing = job.status === 'review';
  const open = reviewing ? actions.filter(a => !results[a.id]) : [];
  return (
    <section className="sf-agent-changes" aria-label="Proposed changes">
      <header className="sf-agent-changes-head">
        <span>Proposed changes</span>
        <span className="sf-agent-count">{open.length ? `${open.length} of ${actions.length} waiting` : `${actions.length} reviewed`}</span>
      </header>
      {GROUPS.map(([group, label]) => {
        const rows = actions.filter(a => GROUP_OF[a.tool] === group);
        if (!rows.length) return null;
        return (
          <div key={group} className="sf-agent-group">
            <h3 className="sf-agent-group-title">{label}</h3>
            <ul className="sf-agent-rows">
              {rows.map(action => {
                const outcome = results[action.id];
                const busy = !!working[`${job.id}:${action.id}`];
                const state = busy ? 'applying' : outcome?.status || 'pending';
                const { title, detail } = present(action, subjectName);
                return (
                  <li key={action.id} className={`sf-agent-row is-${state}`}>
                    <div className="sf-agent-row-text">
                      <span className="sf-agent-row-title">{title}</span>
                      {detail && <span className="sf-agent-row-detail">{detail}</span>}
                      {outcome?.error && <span className="sf-agent-row-detail">{outcome.error}</span>}
                    </div>
                    {busy ? <Spinner animation="border" size="sm" />
                      : outcome ? <span className="sf-agent-row-status">{STATUS_LABEL[outcome.status]}</span>
                        : reviewing && (
                          <span className="sf-agent-row-actions">
                            <Button size="sm" variant="link" className="sf-agent-skip" disabled={anyWorking} onClick={() => onSkip(action)}>Skip</Button>
                            <Button size="sm" disabled={anyWorking} onClick={() => onApply(action)}>Apply</Button>
                          </span>
                        )}
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
      {open.length > 1 && (
        <footer className="sf-agent-changes-foot">
          <Button size="sm" variant="link" className="sf-agent-skip" disabled={anyWorking} onClick={onSkipAll}>Skip all</Button>
          <Button size="sm" disabled={anyWorking} onClick={onApplyAll}>Apply all {open.length}</Button>
        </footer>
      )}
    </section>
  );
}

// The agent's mark: a soft orb of three drifting colour blobs. Decorative only.
// active adds an outward pulse while Claude is working.
function Orb({ size = 'sm', active = false }) {
  return (
    <span className={`sf-orb sf-orb-${size}${active ? ' is-active' : ''}`} aria-hidden="true">
      <i /><i /><i />
    </span>
  );
}

// The worker gives up on Claude after 3 minutes, so a long wait is worth saying out loud.
const SLOW_AFTER_S = 90;
const clock = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

// What the student sees while a request is queued or being worked on: which
// stage it is in, how long it has been, and a plain note when the Mac is off.
function WaitNotice({ job, online }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  // createdAt is null for a moment after sending, until the server stamps it.
  const started = typeof job.createdAt?.toMillis === 'function' ? job.createdAt.toMillis() : now;
  const seconds = Math.max(0, Math.floor((now - started) / 1000));

  if (job.status === 'queued' && !online) {
    return (
      <div className="sf-agent-thinking is-offline" role="status">
        Your Mac worker is offline, so nothing will happen yet. Start it and this request runs by itself.
        <span className="sf-agent-elapsed">{clock(seconds)}</span>
      </div>
    );
  }
  const working = job.status === 'processing';
  return (
    <div className="sf-agent-thinking" role="status" aria-live="polite">
      <Orb active />
      <span>
        {working ? 'Claude is working on it…' : 'Sent to your Mac…'}
        {working && seconds >= SLOW_AFTER_S && ' This is taking longer than usual. It stops by itself after 3 minutes and you can try again.'}
        {working && seconds < SLOW_AFTER_S && ' Usually under a minute.'}
      </span>
      <span className="sf-agent-elapsed">{clock(seconds)}</span>
    </div>
  );
}

function errorOf(result) {
  try { return JSON.parse(result.content)?.error || 'That change could not be saved.'; } catch { return 'That change could not be saved.'; }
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
  const [working, setWorking] = useState({}); // `${jobId}:${actionId}` -> true while it runs
  const [error, setError] = useState(null);
  const [picked, setPicked] = useState(null); // the chat the student opened; null = the latest
  const [draftId] = useState(newChatId); // the id of the first chat, before any exists
  const [query, setQuery] = useState('');
  const [confirmId, setConfirmId] = useState(null); // the chat waiting for "Delete?" to be confirmed
  const [historyOpen, setHistoryOpen] = useState(false); // the chat list on a phone
  const [now, setNow] = useState(() => Date.now());
  const endRef = useRef(null);
  const openedRef = useRef(null);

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

  // Chats are grouped from the requests already loaded, so opening one is instant.
  const chats = useMemo(() => groupChats(jobs), [jobs]);
  const activeId = picked ?? chats[0]?.id ?? draftId;
  const ordered = chats.find(chat => chat.id === activeId)?.jobs ?? NO_JOBS;

  // Opening another chat jumps to its end; a new reply glides there.
  useEffect(() => {
    const switched = openedRef.current !== activeId;
    openedRef.current = activeId;
    const calm = switched || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    endRef.current?.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'end' });
  }, [ordered, activeId]);

  const subjectIds = useMemo(() => study.subjects.map(s => String(s.firestoreId ?? s.id)), [study.subjects]);
  const subjectName = useCallback(id => {
    const subject = study.subjects.find(s => String(s.firestoreId ?? s.id) === id);
    return subject ? subject.name : 'a subject';
  }, [study.subjects]);

  // The composer waits only for the chat on screen; another chat can already be answering.
  const waiting = ordered.some(job => job.status === 'queued' || job.status === 'processing');

  async function send(text) {
    const trimmed = text.trim();
    if (!trimmed || sending || waiting || !uid) return;
    if (trimmed.length > AGENT_LIMITS.MAX_USER_TEXT_CHARS) {
      setError(`Keep messages under ${AGENT_LIMITS.MAX_USER_TEXT_CHARS} characters.`);
      return;
    }
    setSending(true);
    setError(null);
    try {
      await queueAgentJob(uid, { message: trimmed, timeZone, chatId: activeId });
      setInput('');
    } catch {
      setError('Your message could not be sent. Try again.');
    } finally {
      setSending(false);
    }
  }

  async function apply(job, action, allIds) {
    const key = `${job.id}:${action.id}`;
    setWorking(prev => ({ ...prev, [key]: true }));
    try {
      if (!(await claimAction(uid, job.id, action.id))) return;
      const result = await executor.run({ id: action.id, name: action.tool, input: action.input });
      await recordAction(uid, job.id, action.id,
        result.is_error ? { status: 'failed', error: errorOf(result) } : { status: 'done' }, allIds);
    } catch {
      setError('That change could not be recorded. Check the app before trying again.');
    } finally {
      setWorking(prev => { const next = { ...prev }; delete next[key]; return next; });
    }
  }

  async function skip(job, action, allIds) {
    try { await recordAction(uid, job.id, action.id, { status: 'skipped' }, allIds); } catch { setError('Could not skip that change.'); }
  }

  async function applyAll(job, actions, results) {
    const allIds = actions.map(a => a.id);
    for (const action of actions) {
      if (!results[action.id]) await apply(job, action, allIds);
    }
  }

  async function skipAll(job, actions, results) {
    const allIds = actions.map(a => a.id);
    for (const action of actions) {
      if (!results[action.id]) await skip(job, action, allIds);
    }
  }

  // A new chat is a new id: the agent only remembers the chat it is answering in.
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
        <h1 className="h3 mb-3">Agent</h1>
        <p className="text-muted mb-0">The agent runs on a worker on your own computer, and it isn't set up for this account.</p>
      </Container>
    );
  }

  const today = localDateString();
  const anyWorking = Object.keys(working).length > 0;
  const shownChats = chats.filter(chat => chatMatches(chat, query));
  const modelName = modelLabel(jobs.find(job => job.model)?.model);

  return (
    <Container fluid className="py-4 sf-agent-page">
      <header className="sf-agent-header">
        <div>
          <h1 className="sf-agent-title">Agent</h1>
          <p className="sf-agent-sub">Plans your day and week, adds to-dos and reminders. Nothing changes until you apply it.</p>
        </div>
        <span className={`sf-agent-worker ${status.online ? 'is-online' : 'is-offline'}`}>
          {status.online ? (status.busy ? 'Mac busy' : 'Mac online') : 'Mac offline'}
          {modelName && <span className="sf-agent-model"> · {modelName}</span>}
        </span>
      </header>

      <Button variant="outline-secondary" size="sm" className="sf-agent-history-toggle" aria-expanded={historyOpen}
        onClick={() => setHistoryOpen(open => !open)}>
        Chats{chats.length ? ` · ${chats.length}` : ''}
      </Button>

      <div className="sf-agent-layout">
        <aside className={`sf-agent-history${historyOpen ? ' is-open' : ''}`} aria-label="Chats">
          <Button className="sf-agent-new" onClick={newChat}>
            <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M10 4v12M4 10h12" />
            </svg>
            New chat
          </Button>
          {chats.length > 3 && (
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
                      <Button size="sm" variant="link" className="sf-agent-skip" onClick={() => setConfirmId(null)}>Cancel</Button>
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
                      <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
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

        <Card className="sf-agent-chat">
          <Card.Body className="sf-agent-scroll" role="log" aria-label="Conversation with the agent">
            {!loaded && <div className="sf-agent-thinking"><Spinner animation="border" size="sm" /> Loading your chats…</div>}
            {loaded && ordered.length === 0 && (
              <div className="sf-agent-empty">
                <Orb size="lg" />
                <h2 className="sf-agent-empty-title">What should we get done?</h2>
                <p className="sf-agent-empty-sub">I'll ask what's due first, then plan around it. This chat starts fresh: I only remember what we say in it.</p>
                <div className="sf-agent-suggestions">
                  {SUGGESTIONS.map(s => (
                    <button key={s.title} type="button" className="sf-agent-suggestion" onClick={() => send(s.text)} disabled={sending || waiting}>
                      <span className="sf-agent-suggestion-title">{s.title}</span>
                      <span className="sf-agent-suggestion-hint">{s.hint}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {ordered.map(job => {
              const draft = parseDraft(job.draftJson, { subjectIds, today });
              const results = parseResults(job.resultsJson);
              const actions = draft?.actions ?? [];
              const allIds = actions.map(a => a.id);
              return (
                <div key={job.id} className="sf-agent-turn">
                  <div className="sf-agent-msg sf-agent-user">{job.message}</div>

                  {(job.status === 'queued' || job.status === 'processing') && <WaitNotice job={job} online={status.online} />}
                  {job.status === 'error' && (
                    <Alert variant="warning" className="py-2 mb-0 d-flex justify-content-between align-items-center gap-2">
                      <span>{job.error || 'The request failed.'}</span>
                      <Button size="sm" variant="outline-dark" disabled={waiting}
                        onClick={() => retryAgentJob(uid, job.id).catch(() => setError('Could not resend that message.'))}>Try again</Button>
                    </Alert>
                  )}

                  {(job.status === 'review' || job.status === 'done') && draft && (
                    <>
                      {draft.reply && (
                        <div className="sf-agent-reply">
                          <Orb />
                          <div className="sf-agent-replybody">
                            <div className="sf-agent-msg sf-agent-assistant">{draft.reply}</div>
                            {job.model && <span className="sf-agent-modeltag">{modelLabel(job.model)}</span>}
                          </div>
                        </div>
                      )}
                      {actions.length > 0 && (
                        <Changes job={job} actions={actions} results={results} working={working} anyWorking={anyWorking} subjectName={subjectName}
                          onApply={action => apply(job, action, allIds)} onSkip={action => skip(job, action, allIds)}
                          onApplyAll={() => applyAll(job, actions, results)} onSkipAll={() => skipAll(job, actions, results)} />
                      )}
                      {draft.dropped > 0 && (
                        <div className="sf-agent-note">
                          {draft.dropped === 1 ? '1 suggested change was left out because the app couldn\'t accept it.' : `${draft.dropped} suggested changes were left out because the app couldn't accept them.`}
                        </div>
                      )}
                    </>
                  )}
                </div>
              );
            })}
            <div ref={endRef} />
          </Card.Body>

          <Card.Footer>
            {error && <Alert variant="warning" className="py-2 mb-2" dismissible onClose={() => setError(null)}>{error}</Alert>}
            <Form onSubmit={e => { e.preventDefault(); send(input); }} className="sf-agent-composer">
              <Form.Control as="textarea" rows={Math.min(5, input.split('\n').length)} value={input} maxLength={AGENT_LIMITS.MAX_USER_TEXT_CHARS}
                placeholder={waiting ? 'Waiting for the answer…' : 'Plan my day, add a task, set a reminder…'}
                onChange={e => setInput(e.target.value)} disabled={sending || waiting}
                onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(input); } }}
                aria-label="Message the agent" />
              <button type="submit" className="sf-agent-send" aria-label="Send message" disabled={sending || waiting || !input.trim()}>
                <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M10 16V4M5 9l5-5 5 5" />
                </svg>
              </button>
            </Form>
            <p className="sf-agent-hint">Enter to send. Shift+Enter for a new line.</p>
          </Card.Footer>
        </Card>
      </div>
    </Container>
  );
}
