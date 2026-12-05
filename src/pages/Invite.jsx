import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuthContext } from '../context/AuthContext';
import { redeemCode } from '../invites/membership';
import { canUseCloud, redeemMessage } from '../invites/gate';
import { isValidCode, normalizeCode } from '../invites/code';
import { pendingInviteCode, setPendingInviteCode } from '../invites/pending';
import AuthShell from '../landing/AuthShell';
import { CheckDot, GoogleG } from '../landing/authIcons';

// Show what someone types in the XXXX-XXXX-… shape as they type or paste.
// The code itself is still checked with normalizeCode/isValidCode.
function formatTyping(value) {
  const clean = normalizeCode(value || '');
  return clean.match(/.{1,4}/g)?.join('-') ?? '';
}

// The way into StudyFlow. A visitor enters their code here first; it is kept
// for this tab and redeemed the moment they sign in (AuthContext). An account
// that signs in without one is signed straight back out and lands here.
// Dec 2026: Google sign-in can start right here, so a new member goes from
// code to app in one screen. The gate itself is unchanged.
export default function Invite() {
  const { account, membership, signOut, retryMembership, notice, clearNotice, signInWithGoogle } = useAuthContext();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [code, setCode] = useState(() => formatTyping(params.get('code') || pendingInviteCode()));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [joined, setJoined] = useState(false);
  const canPaste = typeof navigator !== 'undefined' && !!navigator.clipboard?.readText;

  useEffect(() => {
    const prev = document.title;
    document.title = 'Join StudyFlow';
    return () => { document.title = prev; };
  }, []);

  // A code in the link is kept for this tab and taken out of the address bar.
  useEffect(() => {
    const fromLink = params.get('code');
    if (fromLink) {
      setPendingInviteCode(fromLink);
      params.delete('code');
      setParams(params, { replace: true });
    }
  }, [params, setParams]);

  const allowed = !!account && canUseCloud(account.uid, membership);
  useEffect(() => {
    if (allowed) setPendingInviteCode('');
  }, [allowed]);

  if (allowed) return <Navigate to="/app" replace />;

  const looksRight = isValidCode(normalizeCode(code));

  // Check the code's shape and keep it for this tab. Whether it is a real,
  // unused code is only known once they're signed in.
  function keepCode() {
    const clean = normalizeCode(code);
    if (!isValidCode(clean)) {
      setError(redeemMessage('format'));
      return false;
    }
    setError('');
    clearNotice();
    setPendingInviteCode(clean);
    return true;
  }

  // Signed out, email route: keep the code, then the sign-in screen.
  function handleContinue(e) {
    e.preventDefault();
    if (keepCode()) navigate('/login');
  }

  // Signed out, Google route: keep the code and sign in from here. AuthContext
  // redeems the saved code as soon as the account appears, exactly as when the
  // same button is pressed on the sign-in screen.
  async function handleGoogle() {
    if (busy || !keepCode()) return;
    setBusy(true);
    try {
      await signInWithGoogle();
      navigate('/app');
    } catch (err) {
      setError(err?.code === 'auth/popup-closed-by-user'
        ? 'Sign-in window closed before completing.'
        : err?.message || 'Google sign-in didn’t finish. Try again.');
    } finally {
      setBusy(false);
    }
  }

  async function handlePaste() {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setCode(formatTyping(text.trim()));
        setError('');
      }
    } catch {
      // Clipboard permission refused; typing still works.
    }
  }

  // Signed in without an invite (only if signing them out failed).
  async function handleRedeem(e) {
    e.preventDefault();
    if (!account || busy) return;
    setError('');
    setBusy(true);
    try {
      const result = await redeemCode(account.uid, code);
      if (result.ok) {
        // The live membership check sees the new member and opens the app.
        setJoined(true);
      } else {
        setError(redeemMessage(result.reason));
      }
    } catch {
      setError(redeemMessage('failed'));
    } finally {
      setBusy(false);
    }
  }

  async function handleSignOut() {
    await signOut();
    navigate('/', { replace: true });
  }

  const codeField = (
    <div className="sfx-field">
      <div className="sfx-label-row">
        <label htmlFor="invite-code">Invite code</label>
        {looksRight && <span className="sfx-ok"><CheckDot /> Looks right</span>}
      </div>
      <div className="sfx-input-wrap">
        <input
          id="invite-code"
          className={`sfx-input sfx-input-code${looksRight ? ' is-ok' : ''}`}
          value={code}
          onChange={e => setCode(formatTyping(e.target.value))}
          placeholder="XXXX-XXXX-XXXX-XXXX-XXXX"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={40}
          required
          aria-describedby="invite-code-hint"
        />
        {canPaste && !code && (
          <button type="button" className="sfx-input-btn sfx-input-btn-text" onClick={handlePaste}>
            Paste
          </button>
        )}
      </div>
      <p id="invite-code-hint" className="sfx-hint">20 letters and numbers, from the person who invited you.</p>
    </div>
  );

  const errorAlert = error && (
    <div className="sfx-alert" role="alert">
      <span>{error}</span>
      <button type="button" className="sfx-alert-x" onClick={() => setError('')} aria-label="Dismiss">×</button>
    </div>
  );

  return (
    <AuthShell>
      {!account && (
        <ol className="sfx-stepper" aria-label="Joining takes two steps">
          <li className="is-on" aria-current="step"><span>1</span> Invite code</li>
          <li><span>2</span> Sign in</li>
        </ol>
      )}

      <div className="sfx-auth-head">
        <h1 className="sfx-auth-title">{account ? 'Almost in' : 'Join StudyFlow'}</h1>
        <p className="sfx-auth-sub">
          {account
            ? 'Enter your invite code to finish joining.'
            : 'StudyFlow is invite-only. Enter the code you were sent, then sign in.'}
        </p>
      </div>

      {!account ? (
        <form onSubmit={handleContinue} noValidate className="sfx-form">
          {notice && (
            <div className="sfx-alert sfx-alert-warn" role="status">
              <span>{notice}</span>
              <button type="button" className="sfx-alert-x" onClick={clearNotice} aria-label="Dismiss">×</button>
            </div>
          )}
          {errorAlert}
          {codeField}
          <button
            type="button" className="sfx-google" onClick={handleGoogle}
            disabled={busy || !code.trim()}
          >
            <GoogleG />
            {busy ? 'Opening Google…' : 'Continue with Google'}
          </button>
          <button type="submit" className="sfx-btn sfx-btn-ghost sfx-btn-block" disabled={busy || !code.trim()}>
            Continue with email
          </button>
        </form>
      ) : membership === 'error' ? (
        <div className="sfx-form">
          <div className="sfx-alert sfx-alert-warn" role="status">
            <span>Couldn’t check your access just now. Check your connection and try again.</span>
          </div>
          <button type="button" className="sfx-btn sfx-btn-primary sfx-btn-block" onClick={retryMembership}>Try again</button>
          <button type="button" className="sfx-btn sfx-btn-ghost sfx-btn-block" onClick={handleSignOut}>Sign out</button>
        </div>
      ) : (
        <form onSubmit={handleRedeem} noValidate className="sfx-form">
          {errorAlert}
          {codeField}
          <button type="submit" className="sfx-btn sfx-btn-primary sfx-btn-block" disabled={busy || joined || !code.trim()}>
            {joined ? 'You’re in. Opening StudyFlow…' : busy ? 'Checking…' : 'Join StudyFlow'}
          </button>
          <p className="sfx-auth-alt">
            Signed in as {account.email || 'this account'}.{' '}
            <button type="button" className="sfx-textbtn" onClick={handleSignOut}>Sign out</button>
          </p>
        </form>
      )}

      {!account && (
        <p className="sfx-auth-alt">
          Already a member? <Link to="/login">Sign in</Link>
        </p>
      )}
    </AuthShell>
  );
}
