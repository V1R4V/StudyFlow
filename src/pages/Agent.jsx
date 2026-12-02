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
  archiveAgentJobs, claimAction, queueAgentJob, recordAction, retryAgentJob, watchAgentJobs,
} from '../agent/jobs';
import { localDateString } from '../utils/sessions';
import '../styles/agent.css';

const SUGGESTIONS = [
  'Plan my week: spread my weekly goals across the days I have left.',
  'How much did I study this week compared with my plan?',
  'I studied 45 minutes of math today. Log it.',
];

const STATUS_LABEL = { done: 'Done', skipped: 'Skipped', failed: 'Failed', applying: 'Interrupted' };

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
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [working, setWorking] = useState({}); // `${jobId}:${actionId}` -> true while it runs
  const [error, setError] = useState(null);
  const endRef = useRef(null);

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
    return watchAgentJobs(uid, setJobs, () => setError('Could not load your agent chat.'));
  }, [uid, status.enabled]);

  const ordered = useMemo(() => [...jobs].reverse(), [jobs]);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [ordered]);

  const subjectIds = useMemo(() => study.subjects.map(s => String(s.firestoreId ?? s.id)), [study.subjects]);
  const subjectName = useCallback(id => {
    const subject = study.subjects.find(s => String(s.firestoreId ?? s.id) === id);
    return subject ? subject.name : 'a subject';
  }, [study.subjects]);

  const waiting = jobs.some(job => job.status === 'queued' || job.status === 'processing');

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
      await queueAgentJob(uid, { message: trimmed, timeZone });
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

  async function newChat() {
    if (!jobs.length) return;
    try { await archiveAgentJobs(uid, jobs.map(job => job.id)); } catch { setError('Could not start a new chat.'); }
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

  return (
    <Container fluid className="py-4 sf-agent-page">
      <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-3">
        <div>
          <h1 className="h3 mb-1">Agent</h1>
          <p className="text-muted mb-0 small">
            Plans your week, sets goals, logs study time and adds reminders. Nothing changes until you apply it, and it can't delete anything.
          </p>
        </div>
        <div className="d-flex align-items-center gap-3">
          <span className={`sf-agent-worker ${status.online ? 'is-online' : 'is-offline'}`}>
            {status.online ? (status.busy ? 'Mac worker busy' : 'Mac worker online') : 'Mac worker offline'}
          </span>
          <Button variant="outline-secondary" size="sm" onClick={newChat} disabled={!jobs.length || waiting || anyWorking}>New chat</Button>
        </div>
      </div>

      <Card className="sf-agent-chat">
        <Card.Body className="sf-agent-scroll">
          {ordered.length === 0 && (
            <div className="sf-agent-empty">
              <p className="mb-2">Try one of these:</p>
              {SUGGESTIONS.map(s => (
                <button key={s} type="button" className="sf-agent-suggestion" onClick={() => send(s)} disabled={sending || waiting}>{s}</button>
              ))}
            </div>
          )}

          {ordered.map(job => {
            const draft = parseDraft(job.draftJson, { subjectIds, today });
            const results = parseResults(job.resultsJson);
            const actions = draft?.actions ?? [];
            const allIds = actions.map(a => a.id);
            const open = job.status === 'review' ? actions.filter(a => !results[a.id]) : [];
            return (
              <div key={job.id} className="sf-agent-turn">
                <div className="sf-agent-msg sf-agent-user">{job.message}</div>

                {job.status === 'queued' && (
                  <div className="sf-agent-thinking">
                    <Spinner animation="grow" size="sm" /> {status.online ? 'Sent to your Mac…' : 'Waiting for your Mac to come online…'}
                  </div>
                )}
                {job.status === 'processing' && <div className="sf-agent-thinking"><Spinner animation="grow" size="sm" /> Thinking…</div>}
                {job.status === 'error' && (
                  <Alert variant="warning" className="py-2 mb-0 d-flex justify-content-between align-items-center gap-2">
                    <span>{job.error || 'The request failed.'}</span>
                    <Button size="sm" variant="outline-dark" disabled={waiting}
                      onClick={() => retryAgentJob(uid, job.id).catch(() => setError('Could not resend that message.'))}>Try again</Button>
                  </Alert>
                )}

                {(job.status === 'review' || job.status === 'done') && draft && (
                  <>
                    {draft.reply && <div className="sf-agent-msg sf-agent-assistant">{draft.reply}</div>}
                    {actions.map(action => {
                      const outcome = results[action.id];
                      const busy = !!working[`${job.id}:${action.id}`];
                      const state = busy ? 'applying' : outcome?.status || 'pending';
                      return (
                        <div key={action.id} className={`sf-agent-action sf-agent-action-${state}`}>
                          <span>
                            {describeAction(action, subjectName)}
                            {outcome?.error && <span className="d-block small text-muted">{outcome.error}</span>}
                          </span>
                          {busy ? <Spinner animation="border" size="sm" />
                            : outcome ? <span className="sf-agent-action-status">{STATUS_LABEL[outcome.status]}</span>
                              : job.status === 'review' && (
                                <span className="d-flex gap-1">
                                  <Button size="sm" onClick={() => apply(job, action, allIds)} disabled={anyWorking}>Apply</Button>
                                  <Button size="sm" variant="outline-secondary" onClick={() => skip(job, action, allIds)} disabled={anyWorking}>Skip</Button>
                                </span>
                              )}
                        </div>
                      );
                    })}
                    {open.length > 1 && (
                      <div className="d-flex gap-2 mt-1">
                        <Button size="sm" onClick={() => applyAll(job, actions, results)} disabled={anyWorking}>Apply all {open.length}</Button>
                        <Button size="sm" variant="outline-secondary" onClick={() => skipAll(job, actions, results)} disabled={anyWorking}>Skip all</Button>
                      </div>
                    )}
                    {draft.dropped > 0 && (
                      <div className="small text-muted mt-1">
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
          <Form onSubmit={e => { e.preventDefault(); send(input); }} className="d-flex gap-2">
            <Form.Control as="textarea" rows={1} value={input} maxLength={AGENT_LIMITS.MAX_USER_TEXT_CHARS}
              placeholder={waiting ? 'Waiting for the answer…' : 'Ask about your plan, goals or study time'}
              onChange={e => setInput(e.target.value)} disabled={sending || waiting}
              onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(input); } }}
              aria-label="Message the agent" />
            <Button type="submit" disabled={sending || waiting || !input.trim()}>Send</Button>
          </Form>
        </Card.Footer>
      </Card>
    </Container>
  );
}
