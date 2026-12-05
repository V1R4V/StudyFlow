import { Link } from 'react-router-dom';
import { ArrowLeftIconShim } from './authIcons';
import BrandMark from '../components/BrandMark';
import FocusOrb from './FocusOrb';
import '../styles/landing.css';

// The frame shared by sign-in and the invite screen: the form on the left,
// the focus core and a short promise on the right (hidden on phones).
export default function AuthShell({ children }) {
  return (
    <div className="sfx sfx-auth">
      <main id="main-content" tabIndex={-1} className="sfx-auth-grid">
        <section className="sfx-auth-panel">
          <header className="sfx-auth-top">
            <Link to="/" className="sfx-brand" aria-label="StudyFlow home">
              <BrandMark size={30} tone="dark" />
              <span>StudyFlow</span>
            </Link>
            <Link to="/" className="sfx-link sfx-link-sm">
              <ArrowLeftIconShim /> Home
            </Link>
          </header>
          <div className="sfx-auth-body">{children}</div>
          <footer className="sfx-auth-foot">
            Invite-only while we grow. Your sessions stay in your own account.
          </footer>
        </section>

        <aside className="sfx-auth-art" aria-hidden="true" data-orb-host>
          <div className="sfx-hero-bg">
            <div className="sfx-grid" />
            <div className="sfx-glow sfx-glow-a" />
          </div>
          <FocusOrb className="sfx-auth-orb" mode="through" />
          <div className="sfx-auth-promise">
            <p className="sfx-auth-quote">Make every study hour <em className="sfx-chroma">count.</em></p>
            <ul>
              <li>Focus timer that logs real minutes per subject</li>
              <li>Weekly goals that only move when you study</li>
              <li>Streaks, trends and a study heatmap</li>
            </ul>
          </div>
        </aside>
      </main>
    </div>
  );
}

