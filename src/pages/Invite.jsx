import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { Alert, Button, Card, Container, Form } from 'react-bootstrap';
import { useAuthContext } from '../context/AuthContext';
import { redeemCode } from '../invites/membership';
import { canUseCloud, redeemMessage } from '../invites/gate';
import { pendingInviteCode, setPendingInviteCode } from '../invites/pending';

const IconBrand = () => (
  <svg width="30" height="30" viewBox="0 0 24 24" fill="white" aria-hidden="true">
    <path d="M12 1.5l2.6 8.4L23 12l-8.4 2.1L12 23l-2.1-8.9L1 12l8.9-2.1L12 1.5z" />
  </svg>
);

// The one screen a signed-in account without an invite can reach.
export default function Invite() {
  const { account, membership, signOut, retryMembership } = useAuthContext();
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

  async function handleSubmit(e) {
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

  return (
    <main id="main-content" className="sf-login-bg" tabIndex={-1}>
      <Container className="d-flex align-items-center justify-content-center" style={{ minHeight: '100vh' }}>
        <div style={{ width: '100%', maxWidth: 420 }}>
          <div className="text-center mb-4">
            <div className="sf-login-brand-icon mx-auto mb-3" aria-hidden="true">
              <IconBrand />
            </div>
            <h1 className="h3 fw-bold mb-1">StudyFlow is invite-only</h1>
            <p className="text-muted mb-0">Enter the code you were sent to start using your account.</p>
          </div>

          <Card className="shadow-sm">
            <Card.Body className="p-4">
              {!account ? (
                <>
                  <p className="mb-3">Sign in or create an account first. Your code will be waiting here.</p>
                  <Button as={Link} to="/login" variant="primary" className="w-100">Sign in</Button>
                </>
              ) : membership === 'error' ? (
                <>
                  <Alert variant="warning" className="mb-3">
                    Couldn’t check your access just now. Check your connection and try again.
                  </Alert>
                  <Button variant="primary" className="w-100" onClick={retryMembership}>Try again</Button>
                </>
              ) : (
                <Form onSubmit={handleSubmit} noValidate>
                  {error && (
                    <Alert variant="danger" onClose={() => setError('')} dismissible>
                      {error}
                    </Alert>
                  )}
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

          <div className="text-center mt-4">
            <p className="small text-muted mb-2">No code? You can still try StudyFlow on this device without an account.</p>
            {account ? (
              <button className="sf-guest-link" onClick={handleSignOut}>Sign out to use it as a guest →</button>
            ) : (
              <button className="sf-guest-link" onClick={() => navigate('/app')}>Continue as guest →</button>
            )}
          </div>
        </div>
      </Container>
    </main>
  );
}
