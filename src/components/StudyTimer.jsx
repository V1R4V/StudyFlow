import { Card, Button, Form, ToggleButton, ToggleButtonGroup } from 'react-bootstrap';
import Icon from './Icon';
import DeskClock from './DeskClock';
import { useTimer, formatClock } from '../context/TimerContext';
import { useLitCard } from '../hooks/useLitCard';

const MODES = [
  { value: 'pomodoro', label: 'Pomodoro', sub: '25 min countdown' },
  { value: 'custom', label: 'Custom', sub: 'Pick your own H:M:S' },
  { value: 'stopwatch', label: 'Stopwatch', sub: 'Count up freely' },
  { value: 'break', label: 'Break', sub: 'Custom break, tracked separately' },
];

export default function StudyTimer(props) {
  const lit = useLitCard('timer');
  const t = useTimer();
  const isBreak = t.mode === 'break';
  const isCountdown = t.targetSeconds > 0;
  const displaySeconds = isCountdown ? t.targetSeconds - t.secondsElapsed : t.secondsElapsed;
  const isPaused = !t.isRunning && t.secondsElapsed > 0;
  // A countdown shows the time remaining; the stopwatch fills over one hour.
  const progress = isCountdown
    ? Math.max(0, Math.min(1, (t.targetSeconds - t.secondsElapsed) / t.targetSeconds))
    : (t.secondsElapsed % 3600) / 3600;

  let subtitle = 'Ready to dive into deep work?';
  if (isBreak) {
    subtitle = t.isRunning
      ? 'On a break. Recharge.'
      : isPaused
      ? 'Break paused. Resume when ready.'
      : 'Step away and reset.';
  } else if (t.isRunning) subtitle = 'Deep focus in progress…';
  else if (isPaused) subtitle = 'Paused. Press resume to continue';

  const activeMode = MODES.find(m => m.value === t.mode);
  const customDisabled = t.isRunning || t.secondsElapsed > 0;

  // Custom and Break both expose H:M:S inputs, bound to their own state so they
  // don't clobber each other.
  const showDurationInputs = t.mode === 'custom' || isBreak;
  const durH = isBreak ? t.breakH : t.customH;
  const durM = isBreak ? t.breakM : t.customM;
  const durS = isBreak ? t.breakS : t.customS;
  const setDur = isBreak ? t.setBreakTime : t.setCustomTime;

  function clamp(v, max) {
    const n = Math.max(0, Math.min(max, Number(v) || 0));
    return n;
  }

  const subjectName = props.subjects?.find(s => s.id === t.subjectId)?.name;
  const primaryLabel = t.isRunning
    ? 'Pause'
    : isBreak
    ? (isPaused ? 'Resume break' : 'Start break')
    : (isPaused ? 'Resume session' : 'Start session');
  const durationFields = [
    { key: 'h', id: 'timer-dur-h', label: 'Hours', unit: 'hr', max: 23, value: durH, set: v => setDur(clamp(v, 23), durM, durS) },
    { key: 'm', id: 'timer-dur-m', label: 'Minutes', unit: 'min', max: 59, value: durM, set: v => setDur(durH, clamp(v, 59), durS) },
    { key: 's', id: 'timer-dur-s', label: 'Seconds', unit: 'sec', max: 59, value: durS, set: v => setDur(durH, durM, clamp(v, 59)) },
  ];

  return (
    <Card className={`h-100 sf-card-timer desk-timer${isBreak ? ' is-break' : ''}`} {...lit}>
      <Card.Body className="sf-panel-body desk-timer-body">
        <div className="desk-timer-head">
          <div>
            <h2 className="desk-timer-title">Focus clock</h2>
            <p className="desk-label mb-0">{subtitle}</p>
          </div>
          <span className={`desk-led${t.isRunning ? ' is-on' : isPaused ? ' is-paused' : ''}`} aria-hidden="true" />
        </div>

        <div role="group" aria-label="Timer mode" className="desk-timer-modes">
          <ToggleButtonGroup
            type="radio"
            name="timer-mode"
            value={t.mode}
            onChange={t.applyMode}
            className="w-100"
          >
            {MODES.map(m => (
              <ToggleButton
                key={m.value}
                id={`timer-mode-${m.value}`}
                value={m.value}
                variant={t.mode === m.value ? 'primary' : 'outline-primary'}
                disabled={t.isRunning}
              >
                {m.label}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
          <div className="desk-timer-modesub">{activeMode?.sub}</div>
        </div>

        <DeskClock progress={progress} seconds={t.secondsElapsed} tone={isBreak ? 'graphite' : 'orange'} running={t.isRunning}>
          <span className="desk-clock-mode desk-mono">
            {t.mode === 'pomodoro' && 'pomodoro'}
            {t.mode === 'custom' && 'custom'}
            {t.mode === 'stopwatch' && 'stopwatch'}
            {isBreak && 'break'}
          </span>
          <span className="desk-clock-time">
            {formatClock(displaySeconds, { showHours: showDurationInputs })}
          </span>
          <span className="desk-clock-sub">
            {isBreak ? (isCountdown ? 'remaining' : 'on break') : (subjectName || (isCountdown ? 'remaining' : 'elapsed'))}
          </span>
        </DeskClock>

        {showDurationInputs && (
          <fieldset className="desk-dials">
            <legend className="desk-label">{isBreak ? 'Break duration' : 'Custom duration'}</legend>
            <div className="desk-dials-row">
              {durationFields.map(f => (
                <Form.Group key={f.key} controlId={f.id} className="desk-dial-field">
                  <Form.Label className="visually-hidden">{f.label}</Form.Label>
                  <Form.Control
                    type="number"
                    min={0}
                    max={f.max}
                    step={1}
                    value={f.value}
                    onChange={e => f.set(e.target.value)}
                    disabled={customDisabled}
                    aria-label={f.label}
                    className="desk-num"
                  />
                  <span className="desk-dial-unit desk-mono" aria-hidden="true">{f.unit}</span>
                </Form.Group>
              ))}
            </div>
          </fieldset>
        )}

        {isBreak ? (
          <p className="desk-label desk-timer-note">
            Breaks are tracked separately and never count toward your study hours.
          </p>
        ) : (
          <Form.Group controlId="timer-subject" className="desk-timer-subject">
            <Form.Label className="desk-label mb-1">Subject</Form.Label>
            <Form.Select
              value={t.subjectId}
              onChange={e => t.setSubjectId(e.target.value)}
              disabled={t.isRunning}
            >
              {(!props.subjects || props.subjects.length === 0) && (
                <option value="">No subjects yet, add one first</option>
              )}
              {props.subjects && props.subjects.map(s => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </Form.Select>
          </Form.Group>
        )}

        {t.error && (
          <div role="alert" className="small mb-2" style={{ color: 'var(--danger-text)' }}>
            {t.error}
          </div>
        )}

        <div className="desk-transport-row">
          <div className="desk-transport-slot">
            <button type="button" className="desk-transport" onClick={t.reset} aria-label="Reset">
              <Icon name="reset" size={20} weight="bold" />
            </button>
            <span className="desk-transport-cap" aria-hidden="true">Reset</span>
          </div>

          <div className="desk-transport-slot">
            <button
              type="button"
              className={`desk-transport desk-transport--main${t.isRunning ? ' is-down' : ''}`}
              onClick={t.isRunning ? t.pause : t.start}
              aria-label={primaryLabel}
            >
              <Icon name={t.isRunning ? 'pause' : 'play'} size={30} weight="fill" />
            </button>
            <span className="desk-transport-cap desk-transport-cap--main" aria-hidden="true">{primaryLabel}</span>
          </div>

          <div className="desk-transport-slot">
            <button type="button" className="desk-transport" onClick={t.endSession} aria-label={isBreak ? 'End break' : 'End session'}>
              <Icon name="stop" size={20} weight="fill" />
            </button>
            <span className="desk-transport-cap" aria-hidden="true">{isBreak ? 'End break' : 'End'}</span>
          </div>
        </div>

        {!isBreak && (t.isRunning || isPaused) && (
          /* Single-tap distraction logger, increments a counter that's
             saved with the session and shows up in stats. */
          <Button
            variant="outline-warning"
            size="sm"
            className="desk-distraction"
            onClick={t.logDistraction}
            aria-label="Log a distraction"
          >
            Got distracted
            <span className="desk-counter desk-mono" aria-hidden={t.distractions === 0}>{t.distractions}</span>
          </Button>
        )}

        <div className="visually-hidden" role="status" aria-live="polite">
          {t.liveMessage}
        </div>
      </Card.Body>
    </Card>
  );
}
