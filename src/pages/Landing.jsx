import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRightIcon, CalendarBlankIcon, ChartLineUpIcon, DownloadSimpleIcon, FlameIcon,
  TargetIcon, TicketIcon, TimerIcon,
} from '@phosphor-icons/react';
import BrandMark from '../components/BrandMark';
import FocusOrb from '../landing/FocusOrb';
import ProductMock from '../landing/ProductMock';
import { useScrollFx } from '../landing/useScrollFx';
import '../styles/landing.css';

// StudyFlow's public front door (Dec 2026 rebuild): a warm graphite stage, one
// chromatic orange accent, a live 3D focus core and scroll-driven reveals.
// Nothing here claims users, schools or reviews we can't show.

const MODES = ['Pomodoro', 'Custom countdown', 'Stopwatch', 'Breaks', 'Weekly goals', 'Week planner', 'Reminders', 'Streaks', 'Heatmap', 'Focus ratings', 'CSV export'];

const SUBJECT_OBJECTS = [
  '/desk/mark-book-dark.webp',
  '/desk/mark-hourglass-dark.webp',
  '/desk/mark-code-keycap-dark.webp',
  '/desk/mark-flask-dark.webp',
  '/desk/mark-headphones-dark.webp',
  '/desk/mark-globe-dark.webp',
];

// A deterministic "study calendar" so the heatmap looks lived-in without data.
const HEAT = Array.from({ length: 7 * 18 }, (_, i) => {
  const v = Math.sin(i * 1.7) * 0.5 + Math.sin(i * 0.31) * 0.35 + 0.45;
  return Math.max(0, Math.min(4, Math.round(v * 4)));
});

const STEPS = [
  {
    k: 'plan',
    title: 'Plan the week you want.',
    body: 'Set an hour goal for every subject, then block time Sunday to Saturday around your classes.',
    read: '6h', sub: 'Algorithms goal',
  },
  {
    k: 'focus',
    title: 'Start in one tap. Stay in it.',
    body: 'Pomodoro, a custom countdown or a stopwatch. Breaks are logged on their own, so focus time stays honest.',
    read: '47:12', sub: 'Pomodoro running',
  },
  {
    k: 'review',
    title: 'See exactly where it went.',
    body: 'Save each session with a focus rating and notes. Goals, streaks, trends and the heatmap update the moment you do.',
    read: '92%', sub: 'Week goal reached',
  },
];

const BellIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M6 9a6 6 0 1 1 12 0c0 4.5 1.6 6.4 2.2 7H3.8C4.4 15.4 6 13.5 6 9Z" />
    <path d="M10 20a2.2 2.2 0 0 0 4 0" />
  </svg>
);

const BookIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5v-15Z" />
    <path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5" />
    <path d="M9 7.5h7" />
  </svg>
);

export default function Landing() {
  const rootRef = useRef(null);
  const [scrolled, setScrolled] = useState(false);
  useScrollFx(rootRef);

  useEffect(() => {
    const prev = document.title;
    document.title = 'StudyFlow: make every study hour count';
    return () => { document.title = prev; };
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 16);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const year = new Date().getFullYear();

  return (
    <div className="sfx" ref={rootRef}>
      <header className={`sfx-nav${scrolled ? ' is-scrolled' : ''}`}>
        <div className="sfx-nav-inner">
          <Link to="/" className="sfx-brand" aria-label="StudyFlow home">
            <BrandMark size={34} tone="dark" />
            <span>StudyFlow</span>
          </Link>
          <nav className="sfx-nav-links" aria-label="Primary">
            <a href="#product">Product</a>
            <a href="#features">Features</a>
            <a href="#how">How it works</a>
          </nav>
          <div className="sfx-nav-actions">
            <Link to="/login" className="sfx-link">Sign in</Link>
            <Link to="/invite" className="sfx-btn sfx-btn-primary sfx-btn-sm">Join StudyFlow</Link>
          </div>
        </div>
      </header>

      <main id="main-content" tabIndex={-1}>
        {/* Hero */}
        <section className="sfx-hero" data-progress="exit" data-orb-host>
          <div className="sfx-hero-bg" aria-hidden="true">
            <div className="sfx-grid" />
            <div className="sfx-glow sfx-glow-a" />
            <div className="sfx-glow sfx-glow-b" />
          </div>

          <div className="sfx-hero-inner">
            <div className="sfx-hero-copy">
              <Link to="/invite" className="sfx-pill sfx-rise" style={{ '--d': '0ms' }}>
                <span className="sfx-pill-dot" />
                Invite-only. Freshly rebuilt.
                <ArrowRightIcon size={14} weight="bold" />
              </Link>
              <h1 className="sfx-h1 sfx-rise" style={{ '--d': '90ms' }}>
                Make every study hour <em className="sfx-chroma">count.</em>
              </h1>
              <p className="sfx-lede sfx-rise" style={{ '--d': '180ms' }}>
                StudyFlow is screen time for studying. Track real focus per subject, hit weekly
                goals, and plan your week around classes, all on one calm desk.
              </p>
              <div className="sfx-cta-row sfx-rise" style={{ '--d': '270ms' }}>
                <Link to="/invite" className="sfx-btn sfx-btn-primary sfx-btn-lg">
                  Join with your invite
                  <ArrowRightIcon size={18} weight="bold" />
                </Link>
                <Link to="/login" className="sfx-btn sfx-btn-ghost sfx-btn-lg">Sign in</Link>
              </div>
              <p className="sfx-fine sfx-rise" style={{ '--d': '360ms' }}>
                Got a code? Enter it, continue with Google, and you’re in.
              </p>
            </div>

            <div className="sfx-hero-stage">
              <FocusOrb className="sfx-hero-orb" />
              <div className="sfx-float sfx-float-a" aria-hidden="true">
                <span className="sfx-float-icon"><TimerIcon size={16} weight="fill" /></span>
                <span><b>47:12</b> Pomodoro</span>
              </div>
              <div className="sfx-float sfx-float-b" aria-hidden="true">
                <span className="sfx-float-icon"><FlameIcon size={16} weight="fill" /></span>
                <span><b>12-day</b> streak</span>
              </div>
              <div className="sfx-float sfx-float-c" aria-hidden="true">
                <span className="sfx-float-icon"><TargetIcon size={16} weight="fill" /></span>
                <span>Algorithms <b>5.5 / 6h</b></span>
              </div>
            </div>
          </div>

          <a href="#product" className="sfx-scrollcue" aria-label="Scroll to the product">
            <span />
          </a>
        </section>

        {/* Mode ticker */}
        <div className="sfx-ticker" aria-hidden="true">
          <div className="sfx-ticker-track">
            {[...MODES, ...MODES].map((m, i) => (
              <span key={i}>{m}<i /></span>
            ))}
          </div>
        </div>

        {/* Product reveal */}
        <section className="sfx-section sfx-product" id="product" data-progress="enter">
          <div className="sfx-head" data-reveal>
            <span className="sfx-eyebrow">The desk</span>
            <h2 className="sfx-h2">Your whole week on <em className="sfx-chroma">one screen.</em></h2>
            <p className="sfx-sub">
              Timer, goals, plan and progress live side by side. Start a session and watch the week
              fill in as you work.
            </p>
          </div>
          <div className="sfx-mock-stage">
            <div className="sfx-mock-glow" aria-hidden="true" />
            <ProductMock />
          </div>
          <p className="sfx-caption">Sample data shown. Yours fills in as you study.</p>
        </section>

        {/* Bento features */}
        <section className="sfx-section" id="features">
          <div className="sfx-head" data-reveal>
            <span className="sfx-eyebrow">Features</span>
            <h2 className="sfx-h2">Everything a focused week <em className="sfx-chroma">needs.</em></h2>
            <p className="sfx-sub">Nothing to manage. Every saved minute feeds the rest.</p>
          </div>

          <div className="sfx-bento">
            <article className="sfx-card sfx-card-timer" data-tilt data-reveal>
              <div className="sfx-card-spot" aria-hidden="true" />
              <div className="sfx-card-icon"><TimerIcon size={22} /></div>
              <h3>Four timers, one honest number</h3>
              <p>Pomodoro, custom countdown, stopwatch and breaks. Break time never pads your focus total.</p>
              <div className="sfx-modes" aria-hidden="true">
                <span className="is-on">Pomodoro</span><span>Custom</span><span>Stopwatch</span><span>Break</span>
              </div>
              <div className="sfx-dial" aria-hidden="true">
                <svg viewBox="0 0 200 200">
                  <circle cx="100" cy="100" r="84" className="sfx-dial-track" />
                  <circle cx="100" cy="100" r="84" className="sfx-dial-fill" transform="rotate(-90 100 100)" />
                  {Array.from({ length: 60 }, (_, i) => (
                    <line
                      key={i} x1="100" y1="6" x2="100" y2={i % 5 === 0 ? 15 : 10}
                      transform={`rotate(${i * 6} 100 100)`} className="sfx-dial-tick"
                    />
                  ))}
                </svg>
                <span>25:00</span>
              </div>
            </article>

            <article className="sfx-card sfx-card-subjects" data-tilt data-reveal style={{ '--d': '80ms' }}>
              <div className="sfx-card-spot" aria-hidden="true" />
              <div className="sfx-card-icon"><BookIcon /></div>
              <h3>A desk object for every subject</h3>
              <p>Pick a color and one of 48 rendered objects. Your subject carries them through every chart.</p>
              <div className="sfx-objects">
                {SUBJECT_OBJECTS.map((src, i) => (
                  <img key={src} src={src} alt="" loading="lazy" width="96" height="96" style={{ '--i': i }} />
                ))}
              </div>
            </article>

            <article className="sfx-card sfx-card-goals" data-tilt data-reveal style={{ '--d': '120ms' }}>
              <div className="sfx-card-spot" aria-hidden="true" />
              <div className="sfx-card-icon"><TargetIcon size={22} /></div>
              <h3>Goals you earn</h3>
              <p>Planning sets the intention. Only saved study moves the bar.</p>
              <div className="sfx-goalbars" aria-hidden="true">
                {[92, 64, 48, 100].map((w, i) => (
                  <span key={i} style={{ '--w': `${w}%`, '--i': i }} />
                ))}
              </div>
            </article>

            <article className="sfx-card sfx-card-plan" data-tilt data-reveal style={{ '--d': '60ms' }}>
              <div className="sfx-card-spot" aria-hidden="true" />
              <div className="sfx-card-icon"><CalendarBlankIcon size={22} /></div>
              <h3>A week planner that bends</h3>
              <p>Sunday to Saturday, with what you logged under each day and progress beside each subject.</p>
              <div className="sfx-week" aria-hidden="true">
                {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
                  <div key={i} className="sfx-week-col" style={{ '--i': i }}>
                    <i style={{ '--h': `${[30, 70, 55, 85, 60, 40, 45][i]}%` }} />
                    <i className="is-alt" style={{ '--h': `${[20, 35, 45, 25, 50, 15, 30][i]}%` }} />
                    <span>{d}</span>
                  </div>
                ))}
              </div>
            </article>

            <article className="sfx-card sfx-card-stats" data-tilt data-reveal style={{ '--d': '100ms' }}>
              <div className="sfx-card-spot" aria-hidden="true" />
              <div className="sfx-card-icon"><ChartLineUpIcon size={22} /></div>
              <h3>Statistics that answer questions</h3>
              <p>When you focus best, which subject is slipping, and how consistent you really are.</p>
              <div className="sfx-heat" aria-hidden="true">
                {HEAT.map((v, i) => <i key={i} className={`l${v}`} />)}
              </div>
            </article>

            <article className="sfx-card sfx-card-remind" data-tilt data-reveal style={{ '--d': '140ms' }}>
              <div className="sfx-card-spot" aria-hidden="true" />
              <div className="sfx-card-icon"><BellIcon /></div>
              <h3>Reminders in plain words</h3>
              <p>Type it the way you’d say it, and StudyFlow nudges you on time.</p>
              <div className="sfx-toasts" aria-hidden="true">
                <span><b>8:00 PM</b> Review lecture 14</span>
                <span><b>Fri</b> Problem set 6 due</span>
              </div>
            </article>

            <article className="sfx-card sfx-card-data" data-tilt data-reveal style={{ '--d': '180ms' }}>
              <div className="sfx-card-spot" aria-hidden="true" />
              <div className="sfx-card-icon"><DownloadSimpleIcon size={22} /></div>
              <h3>Your data stays yours</h3>
              <p>Import and export every session as CSV, any time.</p>
              <div className="sfx-csv" aria-hidden="true">
                <div className="sfx-csv-name">sessions.csv</div>
                <code><b>date,subject,minutes,focus</b><br />2026-12-01,Algorithms,50,5<br />2026-12-01,Economics,25,4<br />2026-12-02,Systems,45,5</code>
              </div>
            </article>
          </div>
        </section>

        {/* Sticky session story */}
        <section className="sfx-story" id="how" data-progress="sticky" data-steps="3" data-step="0">
          <div className="sfx-story-sticky">
            <div className="sfx-story-inner">
              <div className="sfx-story-visual" aria-hidden="true">
                <div className="sfx-story-ring">
                  <svg viewBox="0 0 240 240">
                    <defs>
                      <linearGradient id="sfxStoryGrad" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0" stopColor="#FFDFC2" />
                        <stop offset=".5" stopColor="#FF9C42" />
                        <stop offset="1" stopColor="#F97316" />
                      </linearGradient>
                    </defs>
                    <circle cx="120" cy="120" r="100" className="sfx-story-track" />
                    <circle cx="120" cy="120" r="100" className="sfx-story-fill" transform="rotate(-90 120 120)" />
                  </svg>
                  {STEPS.map((s, i) => (
                    <div key={s.k} className="sfx-story-read" data-for={i}>
                      <strong>{s.read}</strong>
                      <span>{s.sub}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="sfx-story-copy">
                <span className="sfx-eyebrow">How it works</span>
                <h2 className="sfx-h2 sfx-text-left">Plan. Focus. <em className="sfx-chroma">Review.</em></h2>
                <ol className="sfx-steps">
                  {STEPS.map((s, i) => (
                    <li key={s.k} data-for={i}>
                      <span className="sfx-step-num">0{i + 1}</span>
                      <div>
                        <h3>{s.title}</h3>
                        <p>{s.body}</p>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </div>
        </section>

        {/* Facts */}
        <section className="sfx-section sfx-facts">
          <div className="sfx-facts-grid">
            <div data-reveal><strong>1 tap</strong><span>to start a session from your dashboard</span></div>
            <div data-reveal style={{ '--d': '80ms' }}><strong>4</strong><span>timer modes, with breaks kept apart</span></div>
            <div data-reveal style={{ '--d': '160ms' }}><strong>0</strong><span>ads, feeds or noise while you work</span></div>
            <div data-reveal style={{ '--d': '240ms' }}><strong>CSV</strong><span>import and export of your whole history</span></div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="sfx-final">
          <div className="sfx-final-orb" aria-hidden="true" />
          <div className="sfx-final-inner" data-reveal>
            <span className="sfx-eyebrow"><TicketIcon size={14} weight="bold" /> Invite-only</span>
            <h2 className="sfx-h2">Your desk is <em className="sfx-chroma">ready.</em></h2>
            <p className="sfx-sub">
              Enter your code, sign in with Google or email, and your first session is one tap away.
            </p>
            <div className="sfx-cta-row sfx-cta-center">
              <Link to="/invite" className="sfx-btn sfx-btn-primary sfx-btn-lg">
                Join with your invite
                <ArrowRightIcon size={18} weight="bold" />
              </Link>
              <Link to="/login" className="sfx-btn sfx-btn-ghost sfx-btn-lg">I have an account</Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="sfx-footer">
        <div className="sfx-footer-inner">
          <Link to="/" className="sfx-brand" aria-label="StudyFlow home">
            <BrandMark size={28} tone="dark" />
            <span>StudyFlow</span>
          </Link>
          <nav aria-label="Footer">
            <a href="#features">Features</a>
            <a href="#how">How it works</a>
            <Link to="/invite">Join with an invite</Link>
            <Link to="/login">Sign in</Link>
          </nav>
          <span className="sfx-footer-copy">© {year} StudyFlow</span>
        </div>
      </footer>
    </div>
  );
}
