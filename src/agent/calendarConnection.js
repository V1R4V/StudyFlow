import { GoogleAuthProvider, linkWithPopup, reauthenticateWithPopup } from 'firebase/auth';
import { calendarEventFromAction } from './calendar.js';

// OAuth credentials stay in memory and are discarded when access is turned off
// or the page is closed. Never put them in Firestore or an agent prompt.
let connection = null;
export function calendarConnected(uid) { return !!connection && connection.uid === uid && connection.expiresAt > Date.now(); }
export function disconnectCalendar() { connection = null; }

export async function connectCalendar(user) {
  if (!user) throw new Error('Sign in to StudyFlow first.');
  const provider = new GoogleAuthProvider();
  provider.addScope('https://www.googleapis.com/auth/calendar.events');
  const linked = user.providerData.some(item => item.providerId === 'google.com');
  const result = linked ? await reauthenticateWithPopup(user, provider) : await linkWithPopup(user, provider);
  const token = GoogleAuthProvider.credentialFromResult(result)?.accessToken;
  if (!token) throw new Error('Google did not grant Calendar access. Try again and allow Calendar access.');
  connection = { uid: user.uid, token, expiresAt: Date.now() + 50 * 60 * 1000 };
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
  return { saved: true };
}
