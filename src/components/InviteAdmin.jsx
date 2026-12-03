import { useCallback, useEffect, useState } from 'react';
import { Alert, Button, Card, Form, InputGroup, Table } from 'react-bootstrap';
import Icon from './Icon';
import { useAuthContext } from '../context/AuthContext';
import { createInvite, listInvites, removeMember, revokeInvite } from '../invites/membership';
import { formatCode, MAX_USES } from '../invites/code';

function day(ts) {
  const ms = ts?.toMillis?.();
  return ms ? new Date(ms).toLocaleDateString() : '';
}

function inviteState(inv) {
  if (inv.revoked) return 'Turned off';
  if (inv.expiresAt && inv.expiresAt.toMillis() <= Date.now()) return 'Expired';
  if (inv.used >= inv.maxUses) return 'Used up';
  return 'Open';
}

// Admins only (the rules refuse everyone else, whatever this shows).
export default function InviteAdmin() {
  const { user } = useAuthContext();
  const [data, setData] = useState({ invites: [], members: [] });
  const [label, setLabel] = useState('');
  const [uses, setUses] = useState(1);
  const [days, setDays] = useState(14);
  const [fresh, setFresh] = useState('');
  const [copied, setCopied] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await listInvites());
    } catch {
      setError('Couldn’t load invites.');
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function handleCreate(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      setFresh(await createInvite(user.uid, { label, maxUses: uses, expiresInDays: days }));
      setCopied('');
      setLabel('');
      await load();
    } catch {
      setError('Couldn’t make the code. Check that this account is an admin.');
    } finally {
      setBusy(false);
    }
  }

  async function copy(text, what) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
    } catch {
      setCopied('');
    }
  }

  async function handleRevoke(id) {
    if (!window.confirm('Turn this code off? Nobody new can join with it. People who already joined keep access.')) return;
    try { await revokeInvite(id); await load(); } catch { setError('Couldn’t turn the code off.'); }
  }

  async function handleRemove(uid) {
    if (!window.confirm('Remove this person? They lose access to their StudyFlow data at once. Their data is kept.')) return;
    try { await removeMember(uid); await load(); } catch { setError('Couldn’t remove them.'); }
  }

  const link = fresh ? `${window.location.origin}/invite?code=${fresh}` : '';

  return (
    <Card className="mt-4">
      <Card.Header className="d-flex align-items-center gap-2"><Icon name="ticket" /> Invites</Card.Header>
      <Card.Body>
        {error && <Alert variant="danger" onClose={() => setError('')} dismissible>{error}</Alert>}

        <Form onSubmit={handleCreate} className="mb-3">
          <div className="d-flex flex-wrap gap-2 align-items-end">
            <Form.Group controlId="invite-label" style={{ flex: '2 1 180px' }}>
              <Form.Label className="small">Who it’s for</Form.Label>
              <Form.Control value={label} maxLength={60} placeholder="e.g. Priya" onChange={e => setLabel(e.target.value)} />
            </Form.Group>
            <Form.Group controlId="invite-uses" style={{ flex: '1 1 80px' }}>
              <Form.Label className="small">Uses</Form.Label>
              <Form.Control type="number" min={1} max={MAX_USES} value={uses} onChange={e => setUses(e.target.value)} />
            </Form.Group>
            <Form.Group controlId="invite-days" style={{ flex: '1 1 110px' }}>
              <Form.Label className="small">Expires in days</Form.Label>
              <Form.Control type="number" min={0} max={365} value={days} onChange={e => setDays(e.target.value)} />
            </Form.Group>
            <Button type="submit" variant="primary" disabled={busy}>{busy ? 'Making…' : 'Make code'}</Button>
          </div>
          <Form.Text>0 days means it never expires. Each use lets one account in.</Form.Text>
        </Form>

        {fresh && (
          <Alert variant="success">
            <div className="fw-semibold mb-2">New code. Copy it now: it isn’t stored and can’t be shown again.</div>
            <InputGroup className="mb-2">
              <Form.Control readOnly value={formatCode(fresh)} aria-label="New invite code" />
              <Button variant="outline-secondary" onClick={() => copy(formatCode(fresh), 'code')}>
                {copied === 'code' ? 'Copied' : 'Copy code'}
              </Button>
              <Button variant="outline-secondary" onClick={() => copy(link, 'link')}>
                {copied === 'link' ? 'Copied' : 'Copy link'}
              </Button>
            </InputGroup>
            <Button size="sm" variant="link" className="p-0" onClick={() => setFresh('')}>Done</Button>
          </Alert>
        )}

        <h2 className="h6 mt-3">Codes</h2>
        {data.invites.length === 0 ? <p className="text-muted small">No codes yet.</p> : (
          <Table size="sm" responsive className="align-middle">
            <thead><tr><th>For</th><th>Used</th><th>Expires</th><th>State</th><th /></tr></thead>
            <tbody>
              {data.invites.map(inv => (
                <tr key={inv.id}>
                  <td>{inv.label || <span className="text-muted">No label</span>}</td>
                  <td>{inv.used} of {inv.maxUses}</td>
                  <td>{inv.expiresAt ? day(inv.expiresAt) : 'Never'}</td>
                  <td>{inviteState(inv)}</td>
                  <td className="text-end">
                    {!inv.revoked && <Button size="sm" variant="outline-danger" onClick={() => handleRevoke(inv.id)}>Turn off</Button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}

        <h2 className="h6 mt-3">People with access</h2>
        <Table size="sm" responsive className="align-middle">
          <thead><tr><th>Account</th><th>Joined with</th><th>Since</th><th /></tr></thead>
          <tbody>
            {data.members.map(m => (
              <tr key={m.uid}>
                <td><code className="small">{m.uid === user.uid ? 'You' : `${m.uid.slice(0, 8)}…`}</code></td>
                <td>{m.via === 'invite' ? (m.label || 'A code') : 'Had an account before invites'}</td>
                <td>{day(m.joinedAt)}</td>
                <td className="text-end">
                  {m.uid !== user.uid && <Button size="sm" variant="outline-danger" onClick={() => handleRemove(m.uid)}>Remove</Button>}
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card.Body>
    </Card>
  );
}
