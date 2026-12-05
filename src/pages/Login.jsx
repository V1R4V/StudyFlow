import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuthContext } from '../context/AuthContext';
import { pendingInviteCode } from '../invites/pending';
import { validatePassword } from '../utils/validations';
import AuthShell from '../landing/AuthShell';
import { CheckDot, EyeIcon, GoogleG } from '../landing/authIcons';

// Sign in / create account. Same auth calls as before the Dec 2026 rebuild;
// only the presentation changed. Google comes first because it's one tap.
export default function Login() {
  const { signInWithGoogle, signInWithEmail, signUpWithEmail, clearNotice } = useAuthContext();
  // A code saved on the invite screen is redeemed as soon as they sign in.
  const hasCode = !!pendingInviteCode();
  const navigate = useNavigate();

  // Someone arriving with a fresh invite code is most likely new.
  const [tab, setTab] = useState(hasCode ? 'signup' : 'signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const prev = document.title;
    document.title = 'Sign in · StudyFlow';
    return () => { document.title = prev; };
  }, []);

  // Live password strength, only meaningful on the signup tab. The signin tab
  // never gates on strength — that password already exists.
  const pwCheck = validatePassword(password);
  const showPwMeter = tab === 'signup' && password.length > 0;
  const isSignup = tab === 'signup';

  function friendlyError(err) {
    if (err.code === 'auth/configuration-not-found') {
      return 'This sign-in method is not enabled in Firebase Console. Enable it under Authentication → Sign-in method.';
    }
    if (err.code === 'auth/invalid-credential' || err.code === 'auth/wrong-password') {
      return 'Invalid email or password.';
    }
    if (err.code === 'auth/email-already-in-use') {
      return 'An account with this email already exists. Try signing in instead.';
    }
    if (err.code === 'auth/weak-password') {
      return 'Password must be at least 6 characters.';
    }
    if (err.code === 'auth/popup-closed-by-user') {
      return 'Sign-in window closed before completing.';
    }
    return err.message || 'Authentication failed. Please try again.';
  }

  async function handleGoogle() {
    setError('');
    setLoading(true);
    try {
      // The profile is set up once the account is a member (AuthContext);
      // writing it here would be refused for an account without an invite.
      // An account that isn't a member and brought no code is signed out
      // again there and lands on the invite screen.
      clearNotice();
      await signInWithGoogle();
      navigate('/app');
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setLoading(false);
    }
  }

  async function handleEmailSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      clearNotice();
      if (tab === 'signin') {
        await signInWithEmail(email, password);
      } else {
        await signUpWithEmail(email, password);
      }
      navigate('/app');
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setLoading(false);
    }
  }

  function pickTab(next) {
    setTab(next);
    setError('');
  }

  function onTabKey(e) {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const next = tab === 'signin' ? 'signup' : 'signin';
      pickTab(next);
      document.getElementById(`auth-tab-${next}`)?.focus();
    }
  }

  return (
    <AuthShell>
      <div className="sfx-auth-head">
        <h1 className="sfx-auth-title">{isSignup ? 'Create your account' : 'Welcome back'}</h1>
        <p className="sfx-auth-sub">
          {isSignup ? 'One account for your timer, goals and history.' : 'Sign in to pick up where you left off.'}
        </p>
      </div>

      {hasCode ? (
        <div className="sfx-note sfx-note-ok">
          <CheckDot />
          <span>Your invite code is saved. Sign in or create an account to join.</span>
        </div>
      ) : (
        <div className="sfx-note">
          <span>New here? StudyFlow is invite-only. <Link to="/invite">Enter your invite code</Link> first.</span>
        </div>
      )}

      {error && (
        <div className="sfx-alert" role="alert">
          <span>{error}</span>
          <button type="button" className="sfx-alert-x" onClick={() => setError('')} aria-label="Dismiss">×</button>
        </div>
      )}

      <button type="button" className="sfx-google" onClick={handleGoogle} disabled={loading}>
        <GoogleG />
        Continue with Google
      </button>

      <div className="sfx-or"><span>or use email</span></div>

      <div className="sfx-seg" role="tablist" aria-label="Email sign-in" data-pos={tab}>
        <span className="sfx-seg-thumb" aria-hidden="true" />
        <button
          type="button" role="tab" id="auth-tab-signin"
          aria-selected={!isSignup} aria-controls="auth-email-panel" tabIndex={isSignup ? -1 : 0}
          onClick={() => pickTab('signin')} onKeyDown={onTabKey}
        >
          Sign in
        </button>
        <button
          type="button" role="tab" id="auth-tab-signup"
          aria-selected={isSignup} aria-controls="auth-email-panel" tabIndex={isSignup ? 0 : -1}
          onClick={() => pickTab('signup')} onKeyDown={onTabKey}
        >
          Create account
        </button>
      </div>

      <form
        id="auth-email-panel" role="tabpanel" aria-labelledby={`auth-tab-${tab}`}
        onSubmit={handleEmailSubmit} noValidate className="sfx-form"
      >
        <div className="sfx-field">
          <label htmlFor="auth-email">Email</label>
          <input
            id="auth-email" className="sfx-input" type="email" placeholder="you@school.edu"
            value={email} onChange={e => setEmail(e.target.value)}
            required autoComplete="email" inputMode="email"
          />
        </div>
        <div className="sfx-field">
          <label htmlFor="auth-password">Password</label>
          <div className="sfx-input-wrap">
            <input
              id="auth-password" className="sfx-input" type={showPw ? 'text' : 'password'}
              placeholder={isSignup ? 'At least 8 characters' : '••••••••'}
              value={password} onChange={e => setPassword(e.target.value)}
              required autoComplete={isSignup ? 'new-password' : 'current-password'}
              aria-describedby={isSignup ? 'auth-password-hint' : undefined}
            />
            <button
              type="button" className="sfx-input-btn" onClick={() => setShowPw(v => !v)}
              aria-label={showPw ? 'Hide password' : 'Show password'} aria-pressed={showPw}
            >
              <EyeIcon off={showPw} />
            </button>
          </div>
          {isSignup && (
            <>
              {showPwMeter && (
                <div className="sfx-meter" aria-hidden="true">
                  {[0, 1, 2, 3].map(i => (
                    <span key={i} className={i < pwCheck.score ? `is-${pwCheck.label.toLowerCase()}` : ''} />
                  ))}
                </div>
              )}
              <p id="auth-password-hint" className="sfx-hint">
                {pwCheck.isValid
                  ? `Strength: ${pwCheck.label}`
                  : showPwMeter
                    ? pwCheck.message
                    : 'Use at least 8 characters.'}
              </p>
            </>
          )}
        </div>
        <button
          type="submit" className="sfx-btn sfx-btn-primary sfx-btn-block"
          disabled={loading || (isSignup && !pwCheck.isValid)}
        >
          {loading
            ? (isSignup ? 'Creating account…' : 'Signing in…')
            : (isSignup ? 'Create account' : 'Sign in')}
        </button>
      </form>

      {!hasCode && (
        <p className="sfx-auth-alt">
          Got an invite? <Link to="/invite">Join StudyFlow</Link>
        </p>
      )}
    </AuthShell>
  );
}
