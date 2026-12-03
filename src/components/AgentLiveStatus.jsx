import { useEffect, useState } from 'react';
import { ThinkingOrb } from 'thinking-orbs';
import { STAGES, addStage, stageOf } from '../agent/jobStatus';
import { IconCheck, IconStop } from './ReminderIcons';

// The worker gives up after 3 minutes, so a long wait is worth saying out loud.
const SLOW_AFTER_S = 90;
const clock = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

// What a request is doing while the student waits: the orb's motion matches
// the step (scanning Canvas, wiring up the calendar, solving the plan), and
// each finished step stays listed with what the worker found.
export default function AgentLiveStatus({ job, status, modelName, onStop, onWhy, stopping }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Steps arrive one snapshot at a time; keep the ones already seen.
  const [trail, setTrail] = useState([]);
  const [seen, setSeen] = useState('');
  const signal = `${job.status}|${job.stage || ''}|${job.stageNote || ''}`;
  if (signal !== seen) {
    setSeen(signal);
    if (job.status === 'processing') setTrail(prev => addStage(prev, stageOf(job), job.stageNote || ''));
  }

  // createdAt is null for a moment after sending, until the server stamps it.
  const started = typeof job.createdAt?.toMillis === 'function' ? job.createdAt.toMillis() : now;
  const seconds = Math.max(0, Math.floor((now - started) / 1000));
  const stage = stageOf(job);
  const offline = job.status === 'queued' && !status.online;

  if (offline) {
    return (
      <div className="sf-live is-offline" role="status">
        <ThinkingOrb state="breathing" size={20} paused aria-label="Waiting" />
        <span className="sf-live-copy">
          <strong>Waiting for your Mac</strong>
          <span>It's {status.errored ? 'reporting an error' : 'offline'}, so this runs once it's back.</span>
        </span>
        <span className="sf-live-actions">
          <button type="button" className="sf-ghostbtn" onClick={onWhy}>Why?</button>
          <button type="button" className="sf-ghostbtn" onClick={onStop} disabled={stopping}><IconStop size={14} />Cancel</button>
        </span>
      </div>
    );
  }

  const steps = job.status === 'processing' ? trail : [];
  return (
    <div className="sf-live" role="status" aria-live="polite">
      <span className="sf-live-orb"><ThinkingOrb state={STAGES[stage].orb} size={64} aria-label={STAGES[stage].label} /></span>
      <div className="sf-live-body">
        <div className="sf-live-head">
          <strong className="sf-live-title">
            {stage === 'thinking' && modelName ? `Planning with ${modelName}` : STAGES[stage].label}
          </strong>
          <span className="sf-live-clock" aria-label={`${seconds} seconds`}>{clock(seconds)}</span>
          <button type="button" className="sf-ghostbtn sf-live-stop" onClick={onStop} disabled={stopping}>
            <IconStop size={14} />{stopping ? 'Stopping…' : 'Stop'}
          </button>
        </div>
        {steps.length > 0 && (
          <ol className="sf-live-steps">
            {steps.map(step => {
              const current = step.key === stage;
              return (
                <li key={step.key} className={current ? 'is-current' : 'is-done'}>
                  <span className="sf-live-mark" aria-hidden="true">
                    {current ? <ThinkingOrb state={STAGES[step.key].orb} size={20} /> : <IconCheck size={11} />}
                  </span>
                  <span className="sf-live-step">{STAGES[step.key].label}</span>
                  {step.note && <span className="sf-live-note">{step.note}</span>}
                </li>
              );
            })}
          </ol>
        )}
        {stage === 'queued' && <p className="sf-live-note is-solo">Your Mac picks it up in a moment.</p>}
        {seconds >= SLOW_AFTER_S && (
          <p className="sf-live-note is-solo">Taking longer than usual. It stops on its own after 3 minutes, or stop it now.</p>
        )}
      </div>
    </div>
  );
}
