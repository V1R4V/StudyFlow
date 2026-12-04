import { lazy, Suspense, useEffect, useState } from 'react';
import { Container } from 'react-bootstrap';
import { Select, SegmentedControl, Switch } from '@mantine/core';
import { useTimeZone } from '../hooks/useTimeZone';
import { availableTimeZones, deviceTimeZone } from '../utils/timeZone';
import { useTheme } from '../context/ThemeContext';
import { useAuthContext } from '../context/AuthContext';
import { calendarAccount, calendarConnected, connectCalendar, disconnectCalendar, prepareCalendar } from '../agent/calendarConnection';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { db } from '../services/firebase';
import CopyButton from '../components/CopyButton';
import { IconCalendar, IconClock, IconList } from '../components/ReminderIcons';
import '../styles/settings.css';
import { previewSoundProfile, readSoundProfile, readTactileSound, setSoundProfile, setTactileSound } from '../utils/tactileSound';

// Loaded only for admins.
const InviteAdmin = lazy(() => import('../components/InviteAdmin'));

// Saves the Canvas token to a private file on the worker Mac without echoing it.
const CANVAS_TOKEN_COMMAND = `mkdir -p ~/.config/studyflow
umask 077
read -s 'studyflow_canvas_token?Canvas access token: '
printf '%s' "$studyflow_canvas_token" > ~/.config/studyflow/canvas-token
unset studyflow_canvas_token`;

export default function Settings() {
  const { preference, timeZone, setPreference } = useTimeZone();
  const { theme, toggleTheme } = useTheme();
  const { isAdmin, user } = useAuthContext();
  const [soundOn, setSoundOn] = useState(readTactileSound);
  const [soundProfile, setSoundStyle] = useState(readSoundProfile);
  const [soundError, setSoundError] = useState('');
  const [calendarOn, setCalendarOn] = useState(() => calendarConnected(user?.uid));
  const [calendarBusy, setCalendarBusy] = useState(false);
  const [calendarError, setCalendarError] = useState('');
  const [calendarEmail, setCalendarEmail] = useState(() => calendarAccount(user?.uid));
  useEffect(() => { prepareCalendar().catch(() => {}); }, []);
  const [canvasOn, setCanvasOn] = useState(false);
  const [canvasError, setCanvasError] = useState('');
  useEffect(() => {
    if (!user?.uid) return undefined;
    return onSnapshot(doc(db, 'studyflow_v1', user.uid), snap => setCanvasOn(snap.data()?.agentCanvasEnabled === true), () => setCanvasError('Could not load the Canvas setting.'));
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
    catch { setSaveError('This browser could not save your time zone. Allow site storage and try again.'); }
  }
  function changeSound(event) {
    const enabled = event.currentTarget.checked;
    try { setTactileSound(enabled); setSoundOn(enabled); setSoundError(''); }
    catch { setSoundError('Could not save this preference. Allow site storage and try again.'); }
  }
  function changeSoundProfile(value) {
    if (!value) return;
    try { setSoundProfile(value); setSoundStyle(value); setSoundError(''); }
    catch { setSoundError('Could not save this preference. Allow site storage and try again.'); }
  }
  return (
    <Container fluid className="py-4 sf-settings">
      <header className="sf-set-head">
        <h1 className="sf-set-title">Settings</h1>
        <p className="sf-set-sub">What the Agent can read, which time zone sessions use, and how StudyFlow looks.</p>
      </header>

      <section className="sf-set-group" aria-labelledby="set-connections">
        <h2 id="set-connections" className="sf-set-label">Connections</h2>
        <div className="sf-set-card">
          <div className="sf-set-row">
            <span className="sf-set-icon" aria-hidden="true"><IconList size={18} /></span>
            <div className="sf-set-text">
              <span id="set-canvas" className="sf-set-name">Canvas assignments</span>
              <span className="sf-set-desc">The Agent reads upcoming UW–Madison assignments through your Mac. It can't change anything in Canvas.</span>
            </div>
            <Switch className="sf-set-switch" checked={canvasOn} onChange={toggleCanvas} disabled={!user} aria-labelledby="set-canvas"
              label={canvasOn ? 'On' : 'Off'} labelPosition="left" />
          </div>
          {canvasError && <p role="alert" className="sf-set-error">{canvasError}</p>}
          <details className="sf-set-guide">
            <summary>Set up Canvas on your Mac</summary>
            <ol className="sf-set-steps">
              <li>In Canvas, open <b>Account → Settings → Approved Integrations</b> and create a new access token.</li>
              <li>
                On the Mac that runs the worker, paste this into Terminal, then paste the token when asked. It stays hidden while you paste.
                <div className="sf-set-code">
                  <pre><code>{CANVAS_TOKEN_COMMAND}</code></pre>
                  <CopyButton text={CANVAS_TOKEN_COMMAND} label="Copy command" />
                </div>
              </li>
              <li>Turn Canvas on above. While it's on, course names, assignment titles and due dates go to the model you pick.</li>
            </ol>
            <p className="sf-set-note">The token stays in a private file on your Mac, never in StudyFlow. Don't paste it into a chat.</p>
          </details>

          <div className="sf-set-row">
            <span className="sf-set-icon" aria-hidden="true"><IconCalendar size={18} /></span>
            <div className="sf-set-text">
              <span className="sf-set-name">
                Google Calendar
                {calendarOn && <span className="sf-set-state"><span className="sf-set-dot" aria-hidden="true" />Connected</span>}
              </span>
              <span className="sf-set-desc" role="status">
                {calendarOn
                  ? `${calendarEmail || 'Connected'} · until you close or refresh this tab`
                  : 'Any Google account works. The Agent reads your events and adds new ones only when you apply them.'}
              </span>
            </div>
            <button type="button" className={`btn btn-sm ${calendarOn ? 'btn-outline-secondary' : 'btn-primary'} sf-set-action`} onClick={toggleCalendar} disabled={calendarBusy}>
              {calendarBusy ? 'Connecting…' : calendarOn ? 'Disconnect' : 'Connect'}
            </button>
          </div>
          {calendarError && <p role="alert" className="sf-set-error">{calendarError}</p>}
        </div>
      </section>

      <section className="sf-set-group" aria-labelledby="set-time">
        <h2 id="set-time" className="sf-set-label">Session times</h2>
        <div className="sf-set-card">
          <div className="sf-set-row is-stacked">
            <Select className="sf-set-select" label="Time zone" description="Search a city or region"
              searchable allowDeselect={false} value={preference} onChange={changeTimeZone}
              data={[{ value: 'automatic', label: `Use device time zone (${deviceTimeZone()})` }, ...zones.map(zone => ({ value: zone, label: zone.replaceAll('_', ' ') }))]}
              nothingFoundMessage="No match. Try a nearby major city." maxDropdownHeight={240}
              leftSection={<IconClock size={16} />} />
            {saveError && <p role="alert" className="sf-set-error is-inline">{saveError}</p>}
            <p className="sf-set-desc" role="status">
              Session review, history and hourly statistics show times in <b>{timeZone.replaceAll('_', ' ')}</b>. Study dates, plans and reminders follow your device.
            </p>
          </div>
        </div>
      </section>

      <section className="sf-set-group" aria-labelledby="set-look">
        <h2 id="set-look" className="sf-set-label">Appearance</h2>
        <div className="sf-set-card">
          <div className="sf-set-row">
            <div className="sf-set-text">
              <span id="set-theme" className="sf-set-name">Theme</span>
            </div>
            <SegmentedControl size="sm" aria-labelledby="set-theme" value={theme} onChange={value => { if (value !== theme) toggleTheme(); }}
              data={[{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} />
          </div>
          <div className="sf-set-row">
            <div className="sf-set-text">
              <span id="set-sound" className="sf-set-name">Tactile sounds</span>
              <span className="sf-set-desc">Quiet recorded keyboard-switch sounds with subtle variation for buttons and switches. Muted when your device requests reduced motion.</span>
            </div>
            <Switch className="sf-set-switch" checked={soundOn} onChange={changeSound} aria-labelledby="set-sound"
              label={soundOn ? 'On' : 'Off'} labelPosition="left" />
          </div>
          <div className="sf-set-row">
            <div className="sf-set-text"><span id="set-sound-style" className="sf-set-name">Switch sound</span><span className="sf-set-desc">Choose a softer or crisper feel.</span></div>
            <div className="sf-sound-controls">
              <Select aria-labelledby="set-sound-style" value={soundProfile} onChange={changeSoundProfile} allowDeselect={false} disabled={!soundOn}
                data={[{ value: 'brown', label: 'Brown · tactile, thocky' }, { value: 'red', label: 'Red · smooth, linear' }, { value: 'clicky', label: 'Clicky · crisp click' }, { value: 'soft', label: 'Soft · dampened, muted' }]} />
              <button type="button" data-no-tactile-sound className="btn btn-outline-secondary btn-sm" disabled={!soundOn} aria-label={`Play ${soundProfile} sound`} onClick={() => previewSoundProfile(soundProfile)}>Play sample</button>
            </div>
          </div>
          {soundError && <p role="alert" className="sf-set-error">{soundError}</p>}
        </div>
        <p className="sf-set-foot">Time zone, theme and sound preferences are saved in this browser.</p>
      </section>

      {isAdmin && (
        <Suspense fallback={null}>
          <InviteAdmin />
        </Suspense>
      )}
    </Container>
  );
}
