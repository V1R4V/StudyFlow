import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { Alert, Button, Card, Container, Form } from 'react-bootstrap';
import { useAuthContext } from '../context/AuthContext';
import { redeemCode } from '../invites/membership';
import { canUseCloud, redeemMessage } from '../invites/gate';
import { isValidCode, normalizeCode } from '../invites/code';
import { pendingInviteCode, setPendingInviteCode } from '../invites/pending';

const IconBrand = () => (
  <svg width="30" height="30" viewBox="0 0 24 24" fill="white" aria-hidden="true">
    <path d="M12 1.5l2.6 8.4L23 12l-8.4 2.1L12 23l-2.1-8.9L1 12l8.9-2.1L12 1.5z" />
  </svg>
);

// The way into StudyFlow. A visitor enters their code here first; it is kept
// for this tab and redeemed the moment they sign in (AuthContext). An account
// that signs in without one is signed straight back out and lands here.
export default function Invite() {
  const { account, membership, signOut, retryMembership, notice, clearNotice } = useAuthContext();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [code, setCode] = useState(() => params.get('code') || pendingInviteCode());
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [joined, setJoined] = useState(false);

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

  // Signed out: check the code's shape, keep it, then sign in. Whether it is
  // a real, unused code is only known once they're signed in.
  function handleContinue(e) {
    e.preventDefault();
    const clean = normalizeCode(code);
    if (!isValidCode(clean)) {
      setError(redeemMessage('format'));
      return;
    }
    setError('');
    clearNotice();
    setPendingInviteCode(clean);
    navigate('/login');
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
    <Form.Group className="mb-3" controlId="invite-code">
      <Form.Label>Invite code</Form.Label>
      <Form.Control
        value={code}
        onChange={e => setCode(e.target.value)}
        placeholder="XXXX-XXXX-XXXX-XXXX-XXXX"
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        maxLength={40}
        required
      />
    </Form.Group>
  );

  const errorAlert = error && (
    <Alert variant="danger" onClose={() => setError('')} dismissible>
      {error}
    </Alert>
  );

  return (
    <main id="main-content" className="sf-login-bg" tabIndex={-1}>
      <Container className="d-flex align-items-center justify-content-center" style={{ minHeight: '100vh' }}>
        <div style={{ width: '100%', maxWidth: 420 }}>
          <div className="text-center mb-4">
            <div className="sf-login-brand-icon mx-auto mb-3" aria-hidden="true">
              <IconBrand />
            </div>
            <h1 className="h3 fw-bold mb-1">StudyFlow is invite-only</h1>
            <p className="text-muted mb-0">Enter the code you were sent, then sign in to join.</p>
          </div>

          <Card className="shadow-sm">
            <Card.Body className="p-4">
              {!account ? (
                <Form onSubmit={handleContinue} noValidate>
                  {notice && (
                    <Alert variant="warning" onClose={clearNotice} dismissible>
                      {notice}
                    </Alert>
                  )}
                  {errorAlert}
                  {codeField}
                  <Button type="submit" variant="primary" className="w-100" disabled={!code.trim()}>
                    Continue to sign in
                  </Button>
                </Form>
              ) : membership === 'error' ? (
                <>
                  <Alert variant="warning" className="mb-3">
                    Couldn’t check your access just now. Check your connection and try again.
                  </Alert>
                  <Button variant="primary" className="w-100 mb-2" onClick={retryMembership}>Try again</Button>
                  <Button variant="link" className="w-100" onClick={handleSignOut}>Sign out</Button>
                </>
              ) : (
                <Form onSubmit={handleRedeem} noValidate>
                  {errorAlert}
                  {codeField}
                  <Button type="submit" variant="primary" className="w-100" disabled={busy || joined || !code.trim()}>
                    {joined ? 'You’re in. Opening StudyFlow…' : busy ? 'Checking…' : 'Join StudyFlow'}
                  </Button>
                  <p className="small text-muted mt-3 mb-0">
                    Signed in as {account.email || 'this account'}.{' '}
                    <button type="button" className="btn btn-link btn-sm p-0 align-baseline" onClick={handleSignOut}>
                      Sign out
                    </button>
                  </p>
                </Form>
              )}
            </Card.Body>
          </Card>

          {!account && (
            <div className="text-center mt-4">
              <p className="small text-muted mb-2">Already a member?</p>
              <Link to="/login" className="sf-guest-link">Sign in →</Link>
            </div>
          )}
        </div>
      </Container>
    </main>
  );
}
