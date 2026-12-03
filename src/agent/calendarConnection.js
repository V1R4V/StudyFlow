import { calendarEventFromAction } from './calendar.js';
import { CALENDAR_CONTEXT_MAX_CHARS, CALENDAR_MAX_EVENTS, localDateTime } from './sources.js';

// The OAuth client ID is public and identifies this Firebase project's web app.
const CLIENT_ID = import.meta.env?.VITE_GOOGLE_CALENDAR_CLIENT_ID || '1062016676738-b9ctsbguen9r43580t11o3860lppjla9.apps.googleusercontent.com';
const SCOPES = 'openid email https://www.googleapis.com/auth/calendar.events';
// OAuth credentials stay in memory and are discarded when access is turned off
// or the page is closed. Never put them in Firestore or an agent prompt.
let connection = null;
let scriptPromise = null;
export function calendarConnected(uid) { return !!connection && connection.uid === uid && connection.expiresAt > Date.now(); }
export function calendarAccount(uid) { return calendarConnected(uid) ? connection.email : ''; }
export function disconnectCalendar() { connection = null; }

export function calendarErrorMessage(error) {
  const code = error?.type || error?.error || error?.code || '';
  if (code === 'popup_failed_to_open') return 'Google could not open the sign-in popup. Allow popups for StudyFlow and try again.';
  if (code === 'popup_closed') return 'The Google sign-in window was closed. Try connecting again.';
  if (code === 'access_denied') return 'Google Calendar access was denied. Choose an account and allow access to continue.';
  if (code === 'origin_mismatch' || code === 'idpiframe_initialization_failed') return 'Google does not allow this site address for Calendar sign-in. Check the OAuth client’s authorized JavaScript origins.';
  if (code === 'invalid_client') return 'The Google Calendar OAuth client is not configured correctly.';
  return 'Could not connect Google Calendar. Check your connection and try again; if it continues, check Google OAuth configuration.';
}

export function prepareCalendar() {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  if (scriptPromise) return scriptPromise;
  scriptPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => { script.remove(); scriptPromise = null; reject(new Error('Google sign-in could not load. Check your connection or content blocker.')); };
    document.head.appendChild(script);
  });
  return scriptPromise;
}

export async function connectCalendar(user) {
  if (!user) throw new Error('Sign in to StudyFlow first.');
  await prepareCalendar();
  const result = await new Promise((resolve, reject) => {
    const client = window.google.accounts.oauth2.initTokenClient({ client_id: CLIENT_ID, scope: SCOPES,
      callback: response => response.error ? reject(new Error(calendarErrorMessage(response))) : resolve(response),
      error_callback: error => reject(new Error(calendarErrorMessage(error))),
    });
    client.requestAccessToken({ prompt: 'select_account' });
  });
  if (!result.access_token) throw new Error('Google did not grant Calendar access. Try again and allow Calendar access.');
  let email = '';
  try {
    const res = await fetch('https://openidconnect.googleapis.com/v1/userinfo', { headers: { Authorization: `Bearer ${result.access_token}` } });
    if (res.ok) email = (await res.json()).email || '';
  } catch { /* The calendar remains usable even if the account label is unavailable. */ }
  connection = { uid: user.uid, token: result.access_token, email, expiresAt: Date.now() + Math.max(0, (Number(result.expires_in) || 3600) - 60) * 1000 };
}

export async function createCalendarEvent(user, input, timeZone) {
  if (!calendarConnected(user?.uid)) throw new Error('Connect Google Calendar in Settings first.');
  const response = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
    method: 'POST',
    headers: { Authorization: `Bearer ${connection.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(calendarEventFromAction(input, timeZone)),
  });
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) disconnectCalendar();
    throw new Error(response.status === 401 || response.status === 403 ? 'Calendar access expired or was denied. Reconnect it in Settings.' : `Google Calendar could not save the event (HTTP ${response.status}).`);
  }
  const event = await response.json().catch(() => null);
  return { saved: true, eventId: typeof event?.id === 'string' ? event.id : '' };
}

// Undo for an event the agent added. Already deleted (404, 410) counts as done.
export async function deleteCalendarEvent(user, eventId) {
  if (!calendarConnected(user?.uid)) throw new Error('Connect Google Calendar in Settings to undo this event.');
  const response = await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(eventId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${connection.token}` },
  });
  if (response.ok || response.status === 404 || response.status === 410) return;
  if (response.status === 401 || response.status === 403) disconnectCalendar();
  throw new Error(response.status === 401 || response.status === 403 ? 'Calendar access expired. Reconnect it in Settings, then undo again.' : `Google Calendar could not remove the event (HTTP ${response.status}).`);
}

// The next 14 days of the primary calendar as busy time for the agent, as the
// JSON string a request carries. '' when Calendar isn't connected or can't be read.
export async function calendarContext(uid, timeZone, now = new Date()) {
  if (!calendarConnected(uid)) return '';
  const to = new Date(now.getTime() + 14 * 86_400_000);
  const url = new URL('https://www.googleapis.com/calendar/v3/calendars/primary/events');
  url.search = new URLSearchParams({ timeMin: now.toISOString(), timeMax: to.toISOString(), singleEvents: 'true', orderBy: 'startTime', maxResults: String(CALENDAR_MAX_EVENTS + 1) });
  try {
    const res = await fetch(url, { headers: { Authorization: `Bearer ${connection.token}` } });
    if (!res.ok) { if (res.status === 401 || res.status === 403) disconnectCalendar(); return ''; }
    const items = ((await res.json()).items || []).filter(e => e.status !== 'cancelled' && e.transparency !== 'transparent');
    const events = items.slice(0, CALENDAR_MAX_EVENTS).map(e => {
      if (e.start?.date) return { title: String(e.summary || '').slice(0, 120), date: e.start.date, all_day: true };
      const start = localDateTime(e.start?.dateTime, timeZone);
      const end = localDateTime(e.end?.dateTime, timeZone);
      return start && { title: String(e.summary || '').slice(0, 120), date: start.date, start_time: start.time, end_time: end?.date === start.date ? end.time : '23:59' };
    }).filter(Boolean);
    const day = d => localDateTime(d, timeZone).date;
    let json = JSON.stringify({ from: day(now), to: day(to), events, truncated: items.length > CALENDAR_MAX_EVENTS });
    while (json.length > CALENDAR_CONTEXT_MAX_CHARS && events.length) { events.pop(); json = JSON.stringify({ from: day(now), to: day(to), events, truncated: true }); }
    return json;
  } catch { return ''; }
}
