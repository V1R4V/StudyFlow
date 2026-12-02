import { useEffect, useState } from 'react';
import { useAuthContext } from '../context/AuthContext';
import { watchAgentStatus, OFFLINE_AFTER_MS } from '../agent/jobs';

// Whether this account has a Mac worker, and whether it checked in recently.
// Only the worker writes the status document (clients can't, per
// firestore.rules), so it exists only for the account the worker serves.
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
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  if (loading) return { checked: false, enabled: false, online: false };
  if (!uid) return { checked: true, enabled: false, online: false };
  if (state.uid !== uid) return { checked: false, enabled: false, online: false };
  const status = state.status;
  if (!status) return { checked: true, enabled: false, online: false };
  const seen = typeof status.updatedAt?.toMillis === 'function' ? status.updatedAt.toMillis() : 0;
  const online = now - seen < OFFLINE_AFTER_MS && status.state !== 'error';
  return { checked: true, enabled: true, online, busy: online && status.state === 'busy', seenAt: seen || null };
}
