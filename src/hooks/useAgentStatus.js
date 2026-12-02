import { useEffect, useState } from 'react';
import { useAuthContext } from '../context/AuthContext';
import { watchAgentStatus, OFFLINE_AFTER_MS } from '../agent/jobs';

// Whether this account has a Mac worker, and whether it checked in recently.
// Only the worker writes the status document (clients can't, per
// firestore.rules), so it exists only for the account the worker serves.
//
// The worker writes the document every 30 seconds while it runs. "Offline"
// means the last write is older than OFFLINE_AFTER_MS: the worker process is
// not running, or the Mac is asleep, or its writes can't reach Firestore.
export function useAgentStatus() {
  const { user, loading } = useAuthContext();
  const uid = user?.uid ?? null;
  const [state, setState] = useState({ uid: null, status: null });
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!uid) return undefined;
    return watchAgentStatus(uid, status => setState({ uid, status }));
  }, [uid]);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(timer);
  }, []);

  const none = { checked: false, enabled: false, online: false, fresh: false, errored: false, busy: false };
  if (loading) return none;
  if (!uid) return { ...none, checked: true };
  if (state.uid !== uid) return none;
  const status = state.status;
  if (!status) return { ...none, checked: true };
  const seen = typeof status.updatedAt?.toMillis === 'function' ? status.updatedAt.toMillis() : 0;
  // A clock a little ahead of the server's must not read as "seen in the future".
  const age = seen ? Math.max(0, now - seen) : null;
  const fresh = age !== null && age < OFFLINE_AFTER_MS;
  const errored = fresh && status.state === 'error';
  return {
    checked: true,
    enabled: true,
    fresh,
    online: fresh && !errored,
    errored,
    busy: fresh && status.state === 'busy',
    message: typeof status.message === 'string' ? status.message.slice(0, 300) : '',
    version: Number(status.version) || 1,
    seenAt: seen || null,
    now,
  };
}
