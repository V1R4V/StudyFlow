import { useState, useMemo } from 'react';
import { Card } from 'react-bootstrap';
import CardExpand from './CardExpand';
import RangeDial from './RangeDial';
import { useTheme } from '../context/ThemeContext';
import { displaySubjects, useChartColors } from '../utils/subjectColors';
import { sessionMatchesSubject, localDateString, shiftDateStr } from '../utils/sessions';
import { useLitCard } from '../hooks/useLitCard';
import DeskScene from './DeskScene';

function getSessionSeconds(session) {
  if (typeof session.durationSeconds === 'number') return session.durationSeconds;
  if (typeof session.duration === 'number') return session.duration * 60;
  return 0;
}

function formatDuration(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  if (total < 60) return `${total}s`;
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return s > 0 ? `${h}h ${m}m ${s}s` : `${h}h ${m}m`;
  return s > 0 ? `${m}m ${s}s` : `${m}m`;
}

const RANGE_OPTIONS = [
  { value: 'today', label: 'Today', short: 'Day' },
  { value: '7d', label: '7 days', short: '7d' },
  { value: 'all', label: 'All time', short: 'All' },
];

export default function RecentSessionsList(props) {
  const lit = useLitCard('recent');
  const { sessions, selectedDate = localDateString() } = props;
  const { theme } = useTheme();
  const chartColors = useChartColors();
  const subjects = useMemo(() => displaySubjects(props.subjects, chartColors, theme, sessions), [props.subjects, chartColors, theme, sessions]);
  const [range, setRange] = useState('7d');

  // Filter sessions by selected range. `today` matches the local YYYY-MM-DD;
  // `7d` keeps the last 7 days inclusive; `all` returns everything.
  const filtered = useMemo(() => {
    if (range === 'all') return sessions;
    const todayStr = selectedDate;
    if (range === 'today') {
      return sessions.filter(s => s.date === todayStr);
    }
    const cutoff = shiftDateStr(todayStr, -6);
    return sessions.filter(s => s.date >= cutoff && s.date <= todayStr);
  }, [sessions, range, selectedDate]);

  // Cap to 8 items in the list to keep the dashboard tidy.
  const visible = [...filtered].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id).slice(0, 8);

  return (
    <Card className="sf-card-panel" {...lit}>
      <Card.Header className="d-flex justify-content-between align-items-center flex-wrap gap-2">
        <span>Recent sessions</span>
        <div className="d-flex align-items-center gap-2">
          <RangeDial
            compact
            options={RANGE_OPTIONS.map(o => (o.value === 'today' && selectedDate !== localDateString() ? { ...o, label: 'Selected day' } : o))}
            value={range}
            onChange={setRange}
            label="Time range filter"
          />
          <CardExpand to="/app/sessions" label="Open Sessions" />
        </div>
      </Card.Header>
      {visible.length === 0 ? (
        <Card.Body className="text-muted text-center py-4">
          <DeskScene name="no-sessions-timer" />
          <div>
            {sessions.length === 0
              ? 'No sessions yet. Start the timer to log your first one.'
              : 'No sessions in this range.'}
          </div>
        </Card.Body>
      ) : (
        <div className="list-group list-group-flush">
          {visible.map(s => {
            const subject = subjects.find(sub => sessionMatchesSubject(s, sub));
            const color = subject?.color || s.subjectColor || '#6b7280';
            const initial = s.subjectName?.[0]?.toUpperCase() || '?';
            const rating = Number(s.focusRating) || 0;
            return (
              <div
                key={s.id}
                className="list-group-item sf-session-row d-flex justify-content-between align-items-center"
              >
                <div className="d-flex align-items-center gap-3">
                  <div
                    className="sf-subject-icon sf-subject-icon-grad"
                    style={{ '--av': color }}
                  >
                    {initial}
                  </div>
                  <div>
                    <div className="fw-semibold">{s.subjectName}</div>
                    <small className="text-muted">
                      {s.date}
                      {s.notes && ` • ${s.notes.slice(0, 40)}${s.notes.length > 40 ? '…' : ''}`}
                    </small>
                  </div>
                </div>
                <div className="text-end">
                  <div className="sf-session-dur">{formatDuration(getSessionSeconds(s))}</div>
                  <div
                    className="sf-focus-meter"
                    aria-label={`Focus rating ${rating} out of 5`}
                  >
                    {[1, 2, 3, 4, 5].map(n => (
                      <span
                        key={n}
                        className={`sf-focus-dot${n <= rating ? ' on' : ''}`}
                        aria-hidden="true"
                      />
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
