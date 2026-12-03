import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import {
  syncUserDataOnLogin,
  clearLocalDataOnLogout,
} from '../services/firebaseService';
import { checkAdmin, watchMembership } from '../invites/membership';
import { canUseCloud, initialMembership, nextMembership, rememberMembership } from '../invites/gate';

const AuthContext = createContext(null);

// StudyFlow is invite-only. `account` is whoever is signed in; `user` is that
// account only once it is a member (or while the gate isn't switched on in the
// database yet). Everything that reads or writes cloud data goes by `user`,
// so a signed-in account without an invite is treated like a guest and is
// sent to /invite. The Firestore rules enforce the same thing on the server.
export function AuthProvider({ children }) {
  const auth = useAuth();
  const account = auth.user;
  const uid = account?.uid || null;
  const [membership, setMembership] = useState(() => initialMembership(uid));
  const [retry, setRetry] = useState(0);
  const [isAdmin, setIsAdmin] = useState(false);
  const prevUidRef = useRef(null);

  // Follow this account's membership live, so a redeemed code lets them in
  // at once and a removed member is let out at once.
  useEffect(() => {
    if (!uid) {
      setMembership('none');
      return undefined;
    }
    setMembership(initialMembership(uid));
    let live = true;
    let unsubscribe = () => {};
    try {
      unsubscribe = watchMembership(uid, status => {
        if (!live) return;
        rememberMembership(uid, status);
        setMembership(prev => nextMembership(prev, status));
      });
    } catch {
      setMembership(prev => nextMembership(prev, 'error'));
    }
    return () => { live = false; unsubscribe(); };
  }, [uid, retry]);

  const user = canUseCloud(uid, membership) ? account : null;

  useEffect(() => {
    let live = true;
    if (user) checkAdmin(user.uid).then(v => { if (live) setIsAdmin(v); });
    else setIsAdmin(false);
    return () => { live = false; };
  }, [user]);

  // Keep localStorage <-> Firestore in sync for members. Runs on initial
  // load, on sign-in, once an invite is redeemed, and on sign-out or removal.
  useEffect(() => {
    if (auth.loading) return;
    if (uid && (membership === 'checking' || membership === 'none')) return;

    const newUid = user?.uid || null;
    const prevUid = prevUidRef.current;

    if (newUid && newUid !== prevUid) {
      // A member signed in (or just joined): pull from Firestore, migrating
      // any guest data on first login.
      syncUserDataOnLogin(newUid, {
        displayName: user.displayName,
        email: user.email,
      });
    } else if (!newUid && prevUid) {
      // Signed out, or removed from StudyFlow: wipe the cached copy so their
      // data stops showing. It stays in Firestore. An account that was never
      // let in had nothing cached, so its guest data is left alone.
      clearLocalDataOnLogout();
    }

    prevUidRef.current = newUid;
  }, [user, uid, membership, auth.loading]);

  const retryMembership = useCallback(() => setRetry(n => n + 1), []);
  // Signed in but not yet answered: wait, so nobody sees a flash of the
  // wrong screen.
  const loading = auth.loading || (!!uid && (membership === 'checking' || membership === 'none'));

  return (
    <AuthContext.Provider value={{ ...auth, loading, user, account, membership, isAdmin, retryMembership }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuthContext() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuthContext must be used inside <AuthProvider>');
  return ctx;
}
