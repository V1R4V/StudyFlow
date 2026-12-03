import { Navigate, Outlet } from 'react-router-dom';
import Sidebar from './Sidebar';
import EndSessionModal from './EndSessionModal';
import ReminderAlerts from './ReminderAlerts';
import { useTimer } from '../context/TimerContext';
import { useAuthContext } from '../context/AuthContext';
import { needsInvite } from '../invites/gate';

export default function Layout() {
  const { pendingSession, saveSession, discardSession } = useTimer();
  const { account, membership, notice } = useAuthContext();

  // StudyFlow is invite-only: the app is for signed-in members. Anyone
  // signed out goes to sign in (or, just turned away, to the invite screen),
  // and an account without an invite goes to redeem a code.
  if (!account) return <Navigate to={notice ? '/invite' : '/login'} replace />;
  if (needsInvite(account, membership)) return <Navigate to="/invite" replace />;

  return (
    <div className="sf-app">
      <Sidebar />
      <main id="main-content" className="sf-main" tabIndex={-1}>
        <Outlet />
      </main>
      <ReminderAlerts />
      {pendingSession && (
        <EndSessionModal
          show={true}
          minutes={pendingSession.minutes}
          seconds={pendingSession.seconds}
          initialStartedAt={pendingSession.startedAt}
          initialEndedAt={pendingSession.endedAt}
          requireTiming={true}
          initialDistractions={pendingSession.distractions}
          onSave={saveSession}
          onDiscard={discardSession}
        />
      )}
    </div>
  );
}
