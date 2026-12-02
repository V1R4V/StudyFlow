import { useEffect, useState } from 'react';
import { useAuthContext } from '../context/AuthContext';
import { getAgentStatus } from '../agent/agentClient';

// Asks the server whether the agent is on for the signed-in account. This only
// decides whether to show the page; the server checks again on every request.
export function useAgentAccess() {
  const { user, loading } = useAuthContext();
  const [state, setState] = useState({ uid: null, enabled: false, checked: false });

  useEffect(() => {
    if (loading || !user) return undefined;
    let cancelled = false;
    getAgentStatus(user)
      .then(({ enabled }) => { if (!cancelled) setState({ uid: user.uid, enabled, checked: true }); })
      .catch(() => { if (!cancelled) setState({ uid: user.uid, enabled: false, checked: true }); });
    return () => { cancelled = true; };
  }, [user, loading]);

  if (loading) return { enabled: false, checked: false };
  if (!user) return { enabled: false, checked: true };
  if (state.uid !== user.uid) return { enabled: false, checked: false };
  return { enabled: state.enabled, checked: state.checked };
}
