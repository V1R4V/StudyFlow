import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import {
  syncUserDataOnLogin,
  clearLocalDataOnLogout,
} from '../services/firebaseService';
import { checkAdmin, redeemCode, watchMembership } from '../invites/membership';
import { canUseCloud, gateNotice, gateStep, initialMembership, nextMembership, rememberMembership } from '../invites/gate';
import { pendingInviteCode, setPendingInviteCode } from '../invites/pending';

const AuthContext = createContext(null);

// StudyFlow is invite-only. `account` is whoever is signed in; `user` is that
// account only once it is a member (or while the gate isn't switched on in the
// database yet). Everything that reads or writes cloud data goes by `user`,
// so a signed-in account without an invite never sees any of it. Such an
// account is let in only if it brought a code (saved on /invite before
// signing in); otherwise it is signed straight out again and sent back to
// /invite. The Firestore rules enforce the same thing on the server.
export function AuthProvider({ children }) {
  const auth = useAuth();
  const account = auth.user;
  const uid = account?.uid || null;
  const [membership, setMembership] = useState(() => initialMembership(uid));
  const [retry, setRetry] = useState(0);
  const [isAdmin, setIsAdmin] = useState(false);
  const prevUidRef = useRef(null);
  const [notice, setNotice] = useState('');
  // The account whose turn-away has finished without signing it out (only
  // if sign-out itself failed), so the invite screen can show instead.
  const [gatedUid, setGatedUid] = useState(null);
  const gatingRef = useRef(null);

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

  // Nobody without an invite stays signed in. Runs once per account, as
  // soon as the server says it isn't a member.
  useEffect(() => {
    if (!uid) { gatingRef.current = null; return; }
    const step = gateStep(membership, pendingInviteCode());
    if (step === 'none' || gatingRef.current === uid) return;
    gatingRef.current = uid;
    (async () => {
      if (step === 'redeem') {
        let reason = 'failed';
        try {
          const result = await redeemCode(uid, pendingInviteCode());
          if (result.ok) {
            // The membership listener sees the new member and opens the app.
            setPendingInviteCode('');
            setNotice('');
            return;
          }
          reason = result.reason;
        } catch { /* reason stays 'failed' */ }
        if (reason !== 'failed') setPendingInviteCode('');
        setNotice(gateNotice(reason));
      } else {
        setNotice(gateNotice('not-invited'));
      }
      try {
        await auth.signOut();
      } catch {
        setGatedUid(uid);
      }
    })();
  }, [uid, membership]); // eslint-disable-line react-hooks/exhaustive-deps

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
  // An account being let in or turned away waits too.
  const loading = auth.loading
    || (!!uid && (membership === 'checking' || membership === 'none'))
    || (!!uid && membership === 'not-member' && gatedUid !== uid);
  const clearNotice = useCallback(() => setNotice(''), []);

  return (
    <AuthContext.Provider value={{ ...auth, loading, user, account, membership, isAdmin, retryMembership, notice, clearNotice }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuthContext() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuthContext must be used inside <AuthProvider>');
  return ctx;
}
