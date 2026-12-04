import { lazy, Suspense, useEffect } from 'react';
import {
  AgentSkeleton, CommandCenterSkeleton, DashboardSkeleton, PageSkeleton, RemindersSkeleton,
  SessionsSkeleton, StatisticsSkeleton, SubjectsSkeleton, WhenLoaded,
} from './components/Skeleton';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { Spinner } from 'react-bootstrap';
import { trackPageView } from './services/firebase';
import { TimerProvider } from './context/TimerContext';
import { AuthProvider, useAuthContext } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { StudyDataProvider } from './context/StudyDataContext';
import { RemindersProvider } from './context/RemindersContext';
import Layout from './components/Layout';
import { needsInvite } from './invites/gate';
import { installTactileSounds } from './utils/tactileSound';

const Settings = lazy(() => import('./pages/Settings'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const CommandCenter = lazy(() => import('./pages/CommandCenter'));
const Sessions = lazy(() => import('./pages/Sessions'));
const SubjectManager = lazy(() => import('./pages/SubjectManager'));
const Statistics = lazy(() => import('./pages/Statistics'));
const Reminders = lazy(() => import('./pages/Reminders'));
const Agent = lazy(() => import('./pages/Agent'));
const NotFound = lazy(() => import('./pages/NotFound'));
const Login = lazy(() => import('./pages/Login'));
const Landing = lazy(() => import('./pages/Landing'));
const Invite = lazy(() => import('./pages/Invite'));

// Logs a GA4 page_view on every client-side route change. GA4 only auto-logs
// the initial load, so SPA navigations would otherwise be invisible. Must live
// inside <BrowserRouter> to read the location.
function RouteAnalytics() {
  const location = useLocation();
  useEffect(() => {
    trackPageView(location.pathname + location.search);
  }, [location.pathname, location.search]);
  return null;
}

function SkipLinkHandler() {
  useEffect(() => {
    function onClick(event) {
      const link = event.target.closest?.('a.skip-link');
      if (!link || link.getAttribute('href') !== '#main-content') return;

      const target = document.getElementById('main-content');
      if (!target) return;

      event.preventDefault();
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: 'start' });
    }

    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, []);

  return null;
}

function AuthGate({ children }) {
  const { loading } = useAuthContext();
  if (loading) {
    return (
      <main
        id="main-content"
        tabIndex={-1}
        className="d-flex align-items-center justify-content-center"
        style={{ height: '100vh' }}
      >
        <Spinner animation="border" role="status" style={{ color: 'var(--primary)' }}>
          <span className="visually-hidden">Loading…</span>
        </Spinner>
      </main>
    );
  }
  return children;
}

// While a page's code downloads or its study data loads, show that page's
// skeleton inside the app layout, so the sidebar stays put.
function Page({ skeleton, children }) {
  return (
    <Suspense fallback={skeleton}>
      <WhenLoaded skeleton={skeleton}>{children}</WhenLoaded>
    </Suspense>
  );
}

function RouteFallback() {
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="d-flex align-items-center justify-content-center"
      style={{ minHeight: '60vh' }}
    >
      <Spinner animation="border" role="status" style={{ color: 'var(--primary)' }}>
        <span className="visually-hidden">Loading…</span>
      </Spinner>
    </main>
  );
}

// Routing. The marketing landing page lives at "/" for logged-out visitors.
// The app itself lives under "/app/*" so guests (unauthenticated users) and
// signed-in users share one consistent base path. Authenticated users hitting
// "/" are sent straight to their dashboard.
function AppRoutes() {
  const { user, account, membership } = useAuthContext();
  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/invite" element={<Invite />} />
        <Route
          path="/"
          element={user ? <Navigate to="/app" replace />
            : needsInvite(account, membership) ? <Navigate to="/invite" replace />
              : <Landing />}
        />
        <Route path="/app" element={<Layout />}>
          <Route index element={<Page skeleton={<DashboardSkeleton />}><Dashboard /></Page>} />
          <Route path="command" element={<Page skeleton={<CommandCenterSkeleton />}><CommandCenter /></Page>} />
          <Route path="subjects" element={<Page skeleton={<SubjectsSkeleton />}><SubjectManager /></Page>} />
          <Route path="sessions" element={<Page skeleton={<SessionsSkeleton />}><Sessions /></Page>} />
          <Route path="statistics" element={<Page skeleton={<StatisticsSkeleton />}><Statistics /></Page>} />
          <Route path="reminders" element={<Page skeleton={<RemindersSkeleton />}><Reminders /></Page>} />
          <Route path="agent" element={<Suspense fallback={<AgentSkeleton />}><Agent /></Suspense>} />
          <Route path="settings" element={<Suspense fallback={<PageSkeleton />}><Settings /></Suspense>} />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
}

export default function App() {
  useEffect(() => installTactileSounds(), []);
  return (
    <ThemeProvider>
      <AuthProvider>
        <StudyDataProvider>
          <RemindersProvider>
            <TimerProvider>
              <BrowserRouter>
                <SkipLinkHandler />
                <RouteAnalytics />
                <AuthGate>
                  <AppRoutes />
                </AuthGate>
              </BrowserRouter>
            </TimerProvider>
          </RemindersProvider>
        </StudyDataProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
