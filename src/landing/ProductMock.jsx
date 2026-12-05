import { useEffect, useRef, useState } from 'react';

// A drawn (not screenshotted) StudyFlow desk for the landing page. Every
// number is sample data, and the page says so under it.
const WEEK = [
  { d: 'Sun', h: 1.6 }, { d: 'Mon', h: 3.4 }, { d: 'Tue', h: 2.7 }, { d: 'Wed', h: 4.1 },
  { d: 'Thu', h: 3.2 }, { d: 'Fri', h: 1.9 }, { d: 'Sat', h: 2.4 },
];
const SUBJECTS = [
  { name: 'Algorithms', done: 5.5, goal: 6, color: '#F97316' },
  { name: 'Linear algebra', done: 3.2, goal: 5, color: '#FFB46A' },
  { name: 'Economics', done: 2.1, goal: 4, color: '#F2C9A8' },
  { name: 'Systems', done: 4, goal: 4, color: '#E2480B' },
];
const RING = 2 * Math.PI * 52;

function useCountdown(ref, from) {
  const [left, setLeft] = useState(from);
  useEffect(() => {
    const el = ref.current;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (!el || reduced || !('IntersectionObserver' in window)) return undefined;
    let id = 0;
    const io = new IntersectionObserver(([e]) => {
      clearInterval(id);
      if (e.isIntersecting) id = setInterval(() => setLeft(s => (s <= 1 ? from : s - 1)), 1000);
    });
    io.observe(el);
    return () => { clearInterval(id); io.disconnect(); };
  }, [ref, from]);
  return left;
}

const mmss = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

export default function ProductMock() {
  const ref = useRef(null);
  const total = 50 * 60;
  const left = useCountdown(ref, 47 * 60 + 12);
  // The ring shows time left, so it drains as the countdown runs.
  const frac = left / total;
  const max = Math.max(...WEEK.map(w => w.h));

  return (
    <div className="sfx-mock" ref={ref} aria-hidden="true">
      <div className="sfx-mock-bar">
        <span /><span /><span />
        <div className="sfx-mock-url">studyflow.vibhrav.com/app</div>
      </div>
      <div className="sfx-mock-body">
        <nav className="sfx-mock-side">
          <i className="is-on" /><i /><i /><i /><i /><i />
        </nav>
        <div className="sfx-mock-main">
          <div className="sfx-mock-head">
            <div>
              <div className="sfx-mock-kicker">Tuesday</div>
              <div className="sfx-mock-title">Good evening. Ready to focus?</div>
            </div>
            <div className="sfx-mock-chip">12-day streak</div>
          </div>

          <div className="sfx-mock-grid">
            <div className="sfx-mock-card sfx-mock-timer">
              <svg viewBox="0 0 120 120" className="sfx-mock-ring">
                <defs>
                  <linearGradient id="sfxRingGrad" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0" stopColor="#FFDFC2" />
                    <stop offset=".45" stopColor="#FF9C42" />
                    <stop offset="1" stopColor="#F97316" />
                  </linearGradient>
                </defs>
                <circle cx="60" cy="60" r="52" className="sfx-mock-ring-track" />
                <circle
                  cx="60" cy="60" r="52"
                  className="sfx-mock-ring-fill"
                  strokeDasharray={RING}
                  strokeDashoffset={RING * (1 - frac)}
                  transform="rotate(-90 60 60)"
                />
              </svg>
              <div className="sfx-mock-timer-read">
                <span className="sfx-mock-timer-mode">Pomodoro · Algorithms</span>
                <span className="sfx-mock-timer-time">{mmss(left)}</span>
                <span className="sfx-mock-timer-cta">Pause</span>
              </div>
            </div>

            <div className="sfx-mock-kpis">
              <div className="sfx-mock-card sfx-mock-kpi">
                <span>Today</span><strong>3h 12m</strong><em>+48m vs avg</em>
              </div>
              <div className="sfx-mock-card sfx-mock-kpi">
                <span>This week</span><strong>19h 18m</strong><em>68% of goal</em>
              </div>
            </div>

            <div className="sfx-mock-card sfx-mock-week">
              <div className="sfx-mock-label">Weekly trend</div>
              <div className="sfx-mock-bars">
                {WEEK.map((w, i) => (
                  <div key={w.d} className={`sfx-mock-barcol${i === 3 ? ' is-peak' : ''}`}>
                    <div className="sfx-mock-bar" style={{ '--h': `${(w.h / max) * 100}%`, '--i': i }} />
                    <span>{w.d[0]}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="sfx-mock-card sfx-mock-subjects">
              <div className="sfx-mock-label">Goals this week</div>
              {SUBJECTS.map(s => (
                <div className="sfx-mock-subject" key={s.name}>
                  <span className="sfx-mock-dot" style={{ background: s.color }} />
                  <span className="sfx-mock-sname">{s.name}</span>
                  <span className="sfx-mock-track">
                    <span style={{ width: `${Math.min(100, (s.done / s.goal) * 100)}%`, background: s.color }} />
                  </span>
                  <span className="sfx-mock-hours">{s.done}/{s.goal}h</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
