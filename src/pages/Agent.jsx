import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Alert, Button, Card, Container, Form, Spinner } from 'react-bootstrap';
import { useAuthContext } from '../context/AuthContext';
import { useStudyData } from '../context/StudyDataContext';
import { useReminders } from '../context/RemindersContext';
import { useTimeZone } from '../hooks/useTimeZone';
import { useAgentAccess } from '../hooks/useAgentAccess';
import { agentStep } from '../agent/agentClient';
import { createToolExecutor, declinedResult } from '../agent/executor';
import { AGENT_LIMITS, isWriteTool } from '../agent/toolSchemas';
import { localDateString } from '../utils/sessions';
import '../styles/agent.css';

const AUTO_APPLY_KEY = 'sf-agent-auto-apply';
const SUGGESTIONS = [
  'Plan my week: spread my weekly goals across the days I have left.',
  'How much did I study this week compared with my plan?',
  'I studied 45 minutes of math today. Log it.',
];

function readAutoApply() {
  try { return localStorage.getItem(AUTO_APPLY_KEY) === 'true'; } catch { return false; }
}

const isTypedUserMessage = m => m.role === 'user'
  && (typeof m.content === 'string' || m.content.some(b => b.type === 'text'));

function toolUsesOf(message) {
  return Array.isArray(message?.content) ? message.content.filter(b => b.type === 'tool_use') : [];
}

// Plain-words description of a write, for the approval card and the log.
function describeCall(call, subjectName) {
  const i = call.input || {};
  const subject = subjectName(i.subject_id);
  switch (call.name) {
    case 'create_subject': return `Create subject "${i.name}"${i.weekly_goal_hours != null ? ` with a ${i.weekly_goal_hours}h weekly goal` : ''}`;
    case 'set_subject_goal': return `Set ${subject} weekly goal to ${i.weekly_goal_hours}h${i.daily_goal_hours != null ? ` (daily ${i.daily_goal_hours}h)` : ''}`;
    case 'set_plan_hours': return `Plan ${i.hours}h of ${subject} on ${i.date}`;
    case 'log_study_session': return `Log ${i.minutes} min of ${subject} on ${i.date}`;
    case 'create_reminder': return `Add reminder "${i.title}"${i.due_date ? ` for ${i.due_date}${i.due_time ? ` ${i.due_time}` : ''}` : ''}`;
    default: return call.name;
  }
}

// Keyed by uid so a different account never sees the previous account's chat.
export default function Agent() {
  const { user } = useAuthContext();
  return <AgentChat key={user?.uid ?? 'signed-out'} user={user} />;
}

function AgentChat({ user }) {
  const access = useAgentAccess();
  const study = useStudyData();
  const remindersCtx = useReminders();
  const { timeZone } = useTimeZone();

  const [history, setHistory] = useState([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [pending, setPending] = useState(null); // { history, toolUses, writes }
  const [autoApply, setAutoApply] = useState(readAutoApply);
  const [toolLog, setToolLog] = useState({}); // tool_use_id -> 'done' | 'declined' | 'failed'
  const endRef = useRef(null);

  // The executor reads the latest context on every call, so a plan built in
  // one turn sees the subject it created a moment earlier.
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

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [history, pending, busy]);

  const subjectName = useCallback(id => {
    const subject = study.subjects.find(s => String(s.firestoreId ?? s.id) === id);
    return subject ? subject.name : 'a subject';
  }, [study.subjects]);

  const setAuto = value => {
    setAutoApply(value);
    try { localStorage.setItem(AUTO_APPLY_KEY, String(value)); } catch { /* private mode */ }
  };

  // Runs tool calls in order. Writes past the per-turn cap are refused.
  async function runTools(toolUses, { approved, writesSoFar }) {
    let writes = writesSoFar;
    const results = [];
    const log = {};
    for (const call of toolUses) {
      if (isWriteTool(call.name)) {
        if (!approved) {
          results.push(declinedResult(call));
          log[call.id] = 'declined';
          continue;
        }
        if (writes >= AGENT_LIMITS.MAX_WRITES_PER_TURN) {
          results.push(declinedResult(call, 'Change limit for this message reached. Ask the user to send another message to continue.'));
          log[call.id] = 'declined';
          continue;
        }
        writes += 1;
      }
      const result = await executor.run(call);
      results.push(result);
      log[call.id] = result.is_error ? 'failed' : 'done';
    }
    setToolLog(prev => ({ ...prev, ...log }));
    return { results, writes };
  }

  // Drives the conversation until Claude answers in words, needs approval,
  // or hits the step cap. `writes` counts changes made since the typed message.
  async function drive(startHistory, writesSoFar = 0) {
    let current = startHistory;
    let writes = writesSoFar;
    setBusy(true);
    setError(null);
    try {
      for (let step = 0; step < AGENT_LIMITS.MAX_STEPS_PER_TURN + 1; step += 1) {
        const response = await agentStep(user, {
          messages: current,
          context: { today: localDateString(), timeZone },
        });
        const assistant = { role: 'assistant', content: response.content.length ? response.content : [{ type: 'text', text: '…' }] };
        current = [...current, assistant];
        setHistory(current);

        const toolUses = toolUsesOf(assistant);
        if (response.stop_reason !== 'tool_use' || toolUses.length === 0) {
          if (response.stop_reason === 'max_tokens') setError('The reply was cut off. Ask it to continue.');
          return;
        }
        const needsApproval = !autoApply && toolUses.some(c => isWriteTool(c.name));
        if (needsApproval) {
          setPending({ history: current, toolUses, writes });
          return;
        }
        const ran = await runTools(toolUses, { approved: true, writesSoFar: writes });
        writes = ran.writes;
        current = [...current, { role: 'user', content: ran.results }];
        setHistory(current);
      }
    } catch (err) {
      setError(err?.message || 'Something went wrong.');
      // A typed message that never got an answer goes back in the box.
      const last = current[current.length - 1];
      if (last && isTypedUserMessage(last) && typeof last.content === 'string') {
        setInput(last.content);
        current = current.slice(0, -1);
        setHistory(current);
      }
    } finally {
      setBusy(false);
    }
  }

  async function resolvePending(approved) {
    if (!pending) return;
    const { history: base, toolUses, writes } = pending;
    setPending(null);
    setBusy(true);
    const ran = await runTools(toolUses, { approved, writesSoFar: writes });
    const next = [...base, { role: 'user', content: ran.results }];
    setHistory(next);
    await drive(next, ran.writes);
  }

  function send(text) {
    const trimmed = text.trim();
    if (!trimmed || busy || pending) return;
    if (trimmed.length > AGENT_LIMITS.MAX_USER_TEXT_CHARS) {
      setError(`Keep messages under ${AGENT_LIMITS.MAX_USER_TEXT_CHARS} characters.`);
      return;
    }
    const last = history[history.length - 1];
    let next;
    if (last?.role === 'user') {
      // Tool results whose answer failed to arrive: add the new text to them.
      next = [...history.slice(0, -1), { role: 'user', content: [...last.content, { type: 'text', text: trimmed }] }];
    } else {
      next = [...history, { role: 'user', content: trimmed }];
    }
    if (next.length > AGENT_LIMITS.MAX_MESSAGES - 4) {
      setError('This chat is getting long. Start a new chat to keep going.');
      return;
    }
    setInput('');
    setHistory(next);
    drive(next);
  }

  function newChat() {
    setHistory([]); setPending(null); setError(null); setToolLog({}); setInput('');
  }

  const canRetry = !busy && !pending && history.length > 0 && history[history.length - 1].role === 'user';

  if (!access.checked) {
    return <Container fluid className="py-4 sf-agent-page"><Spinner animation="border" size="sm" /> Loading…</Container>;
  }
  if (!access.enabled) {
    return (
      <Container fluid className="py-4 sf-agent-page">
        <h1 className="h3 mb-3">Agent</h1>
        <p className="text-muted mb-0">The agent isn't turned on for this account yet.</p>
      </Container>
    );
  }

  return (
    <Container fluid className="py-4 sf-agent-page">
      <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-3">
        <div>
          <h1 className="h3 mb-1">Agent</h1>
          <p className="text-muted mb-0 small">Plans your week, sets goals, logs study time and adds reminders. It can't delete anything.</p>
        </div>
        <div className="d-flex align-items-center gap-3">
          <Form.Check type="switch" id="sf-agent-auto" label="Apply changes without asking"
            checked={autoApply} onChange={e => setAuto(e.target.checked)} disabled={busy} />
          <Button variant="outline-secondary" size="sm" onClick={newChat} disabled={busy}>New chat</Button>
        </div>
      </div>

      <Card className="sf-agent-chat">
        <Card.Body className="sf-agent-scroll">
          {history.length === 0 && (
            <div className="sf-agent-empty">
              <p className="mb-2">Try one of these:</p>
              {SUGGESTIONS.map(s => (
                <button key={s} type="button" className="sf-agent-suggestion" onClick={() => send(s)}>{s}</button>
              ))}
            </div>
          )}

          {history.map((message, index) => {
            if (message.role === 'user') {
              const text = typeof message.content === 'string'
                ? message.content
                : message.content.filter(b => b.type === 'text').map(b => b.text).join('\n');
              return text ? <div key={index} className="sf-agent-msg sf-agent-user">{text}</div> : null;
            }
            const blocks = Array.isArray(message.content) ? message.content : [{ type: 'text', text: message.content }];
            return (
              <div key={index} className="sf-agent-turn">
                {blocks.map((block, i) => {
                  if (block.type === 'text' && block.text.trim()) {
                    return <div key={i} className="sf-agent-msg sf-agent-assistant">{block.text}</div>;
                  }
                  if (block.type === 'tool_use' && isWriteTool(block.name)) {
                    const status = toolLog[block.id];
                    return (
                      <div key={i} className={`sf-agent-action sf-agent-action-${status || 'pending'}`}>
                        {describeCall(block, subjectName)}
                        <span className="sf-agent-action-status">{status === 'done' ? 'Done' : status === 'declined' ? 'Skipped' : status === 'failed' ? 'Failed' : 'Waiting'}</span>
                      </div>
                    );
                  }
                  return null;
                })}
              </div>
            );
          })}

          {pending && (
            <div className="sf-agent-approval">
              <div className="fw-semibold mb-2">Make these changes?</div>
              <ul className="mb-3">
                {pending.toolUses.filter(c => isWriteTool(c.name)).map(c => <li key={c.id}>{describeCall(c, subjectName)}</li>)}
              </ul>
              <div className="d-flex gap-2">
                <Button size="sm" onClick={() => resolvePending(true)}>Apply</Button>
                <Button size="sm" variant="outline-secondary" onClick={() => resolvePending(false)}>Don't apply</Button>
              </div>
            </div>
          )}

          {busy && <div className="sf-agent-thinking"><Spinner animation="grow" size="sm" /> Working…</div>}
          <div ref={endRef} />
        </Card.Body>

        <Card.Footer>
          {error && (
            <Alert variant="warning" className="py-2 mb-2 d-flex justify-content-between align-items-center gap-2">
              <span>{error}</span>
              {canRetry && <Button size="sm" variant="outline-dark" onClick={() => drive(history)}>Try again</Button>}
            </Alert>
          )}
          <Form onSubmit={e => { e.preventDefault(); send(input); }} className="d-flex gap-2">
            <Form.Control as="textarea" rows={1} value={input} maxLength={AGENT_LIMITS.MAX_USER_TEXT_CHARS}
              placeholder={pending ? 'Apply or skip the changes above first' : 'Ask about your plan, goals or study time'}
              onChange={e => setInput(e.target.value)} disabled={busy || !!pending}
              onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(input); } }}
              aria-label="Message the agent" />
            <Button type="submit" disabled={busy || !!pending || !input.trim()}>Send</Button>
          </Form>
        </Card.Footer>
      </Card>
    </Container>
  );
}
