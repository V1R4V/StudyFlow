import { lazy, Suspense, useEffect, useState } from 'react';
import { Card, Container } from 'react-bootstrap';
import { Select, SegmentedControl } from '@mantine/core';
import { useTimeZone } from '../hooks/useTimeZone';
import { availableTimeZones, deviceTimeZone } from '../utils/timeZone';
import { useTheme } from '../context/ThemeContext';
import Icon from '../components/Icon';
import { useAuthContext } from '../context/AuthContext';
import { calendarAccount, calendarConnected, connectCalendar, disconnectCalendar, prepareCalendar } from '../agent/calendarConnection';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { db } from '../services/firebase';

// Loaded only for admins.
const InviteAdmin = lazy(() => import('../components/InviteAdmin'));

export default function Settings() {
  const { preference, timeZone, setPreference } = useTimeZone();
  const { theme, toggleTheme } = useTheme();
  const { isAdmin, user } = useAuthContext();
  const [calendarOn, setCalendarOn] = useState(() => calendarConnected(user?.uid));
  const [calendarBusy, setCalendarBusy] = useState(false);
  const [calendarError, setCalendarError] = useState('');
  const [calendarEmail, setCalendarEmail] = useState(() => calendarAccount(user?.uid));
  useEffect(() => { prepareCalendar().catch(() => {}); }, []);
  const [canvasOn, setCanvasOn] = useState(false);
  const [canvasError, setCanvasError] = useState('');
  useEffect(() => {
    if (!user?.uid) return undefined;
    return onSnapshot(doc(db, 'studyflow_v1', user.uid), snap => setCanvasOn(snap.data()?.agentCanvasEnabled === true), () => setCanvasError('Could not load Canvas settings.'));
  }, [user?.uid]);
  async function toggleCanvas() {
    try { await setDoc(doc(db, 'studyflow_v1', user.uid), { agentCanvasEnabled: !canvasOn }, { merge: true }); setCanvasError(''); }
    catch { setCanvasError('Could not save the Canvas setting. Try again.'); }
  }
  async function toggleCalendar() {
    if (calendarOn) { disconnectCalendar(); setCalendarOn(false); setCalendarEmail(''); setCalendarError(''); return; }
    setCalendarBusy(true); setCalendarError('');
    try { await connectCalendar(user); setCalendarOn(true); setCalendarEmail(calendarAccount(user?.uid)); }
    catch (error) { setCalendarError(error?.message || 'Could not connect Google Calendar. Try again.'); }
    finally { setCalendarBusy(false); }
  }
  const [saveError, setSaveError] = useState('');
  const zones = availableTimeZones();
  function changeTimeZone(value) {
    if (!value) return;
    try { setPreference(value); setSaveError(''); }
    catch { setSaveError('This browser could not save your preference. Please allow site storage and try again.'); }
  }
  return (
    <Container fluid className="py-4 sf-settings-page">
      <h1 className="mb-1">Settings</h1>
      <p className="text-muted mb-4">Make this workspace feel right for you.</p>
      <Card className="mb-4">
        <Card.Header className="d-flex align-items-center gap-2"><Icon name="globe" /> Session times</Card.Header>
        <Card.Body>
          <Select className="sf-library-field" label="Session time zone"
            description="Search a city or region anywhere in the world."
            searchable allowDeselect={false} value={preference} onChange={changeTimeZone}
            data={[{ value: 'automatic', label: `Use device time zone (${deviceTimeZone()})` }, ...zones.map(zone => ({ value: zone, label: zone.replaceAll('_', ' ') }))]}
            nothingFoundMessage="No matching time zone. Try a nearby major city." maxDropdownHeight={240}
            leftSection={<Icon name="globe" size={18} />} />
          {saveError && <p role="alert" className="text-danger small mt-2">{saveError}</p>}
          <p className="small text-muted mt-3 mb-2" role="status">Session times are shown in <strong>{timeZone.replaceAll('_', ' ')}</strong>.</p>
          <p className="small text-muted mb-0">Applies to session review, history and hourly statistics. Your recorded instants and focused time stay the same. Study dates, plans and reminders follow your device time zone.</p>
        </Card.Body>
      </Card>
      <Card className="mb-4">
        <Card.Header>Canvas LMS · UW–Madison</Card.Header>
        <Card.Body>
          <p>Let the Mac worker read upcoming Canvas assignments and include them in the information sent to your chosen model. The Agent cannot make changes in Canvas.</p>
          <button type="button" className="btn btn-outline-primary" onClick={toggleCanvas} disabled={!user} aria-pressed={canvasOn}>{canvasOn ? 'Turn Canvas off' : 'Turn Canvas on'}</button>
          <p className="small text-muted mt-2 mb-0">{canvasOn ? 'On' : 'Off'} · Requires a Canvas access token saved on your Mac at <code>~/.config/studyflow/canvas-token</code>. Keep this token private; do not paste it into chat.</p>
          <p className="small text-muted mt-2 mb-0">Create a token in Canvas under Account → Settings → Approved Integrations. See the StudyFlow README for the Mac setup command.</p>
          {canvasError && <p role="alert" className="small text-danger mt-2 mb-0">{canvasError}</p>}
        </Card.Body>
      </Card>
      <Card>
        <Card.Header className="d-flex align-items-center gap-2"><Icon name="sun" /> Appearance</Card.Header>
        <Card.Body>
          <p id="appearance-label" className="form-label">Color theme</p>
          <SegmentedControl aria-labelledby="appearance-label" value={theme} onChange={value => { if (value !== theme) toggleTheme(); }}
            data={[{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} />
        </Card.Body>
      </Card>
      <p className="small text-muted mt-3">Preferences are saved automatically in this browser.</p>
      <Card className="mb-4">
        <Card.Header>Google Calendar</Card.Header>
        <Card.Body>
          <p>Choose a Google account for Calendar. It can be different from your StudyFlow sign-in. Events are created only when you apply them.</p>
          <button type="button" className="btn btn-outline-primary" onClick={toggleCalendar} disabled={calendarBusy}>
            {calendarBusy ? 'Connecting…' : calendarOn ? 'Disconnect Google Calendar' : 'Connect Google Calendar'}
          </button>
          <p role="status" className="small text-muted mt-2 mb-0">{calendarOn ? `Connected${calendarEmail ? ` as ${calendarEmail}` : ''} for this browser session.` : 'Not connected. You may need to reconnect after closing or refreshing this page.'}</p>
          {calendarError && <p role="alert" className="small text-danger mt-2 mb-0">{calendarError}</p>}
        </Card.Body>
      </Card>
      {isAdmin && (
        <Suspense fallback={null}>
          <InviteAdmin />
        </Suspense>
      )}
    </Container>
  );
}
