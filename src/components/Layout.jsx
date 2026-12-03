import { Navigate, Outlet } from 'react-router-dom';
import Sidebar from './Sidebar';
import EndSessionModal from './EndSessionModal';
import ReminderAlerts from './ReminderAlerts';
import { useTimer } from '../context/TimerContext';
import { useAuthContext } from '../context/AuthContext';
import { needsInvite } from '../invites/gate';

export default function Layout() {
  const { pendingSession, saveSession, discardSession } = useTimer();
  const { account, membership } = useAuthContext();

  // Signed in without an invite: the app's cloud data is closed to them
  // (the database rules refuse it), so send them to redeem a code.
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
