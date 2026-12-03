// Pure helpers for `npm run doctor`: they read the output of macOS tools and
// the worker's status document and say what is wrong. Kept free of I/O so
// they can be tested off a Mac.
import { WORKER_VERSION } from '../src/agent/model.js';

export const LABEL = 'com.studyflow.agent-worker';
// Same limit the Agent page uses before it shows "Mac offline".
export const OFFLINE_AFTER_MS = 2 * 60 * 1000;

export function ago(ms) {
  if (ms == null || !Number.isFinite(ms)) return 'never';
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 90) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 90) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h}h ago`;
  return `${Math.round(h / 24)} days ago`;
}

// `launchctl print gui/<uid>/<label>`: is the job loaded, running, and how did it last exit?
export function parseLaunchctl(text) {
  if (!text || /could not find service|not found/i.test(text)) return { loaded: false };
  const field = name => new RegExp(`^\\s*${name} = (.+)$`, 'm').exec(text)?.[1]?.trim() ?? null;
  const pid = Number(field('pid'));
  return {
    loaded: true,
    state: field('state'),
    pid: Number.isInteger(pid) && pid > 0 ? pid : null,
    lastExit: field('last exit code'),
    runs: Number(field('runs')) || 0,
    program: field('program'),
  };
}

// `pmset -g log` lines look like
// "2026-12-02 01:50:12 -0600 Sleep  \tEntering Sleep state due to 'Idle Sleep':..."
// Returns the newest Sleep and the newest Wake/DarkWake with their reasons.
export function parsePmsetLog(text) {
  const out = { sleep: null, wake: null };
  for (const line of String(text || '').split('\n')) {
    const match = /^(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2} [+-]\d{4})\s+(Sleep|Wake|DarkWake)\s+(.*)$/.exec(line);
    if (!match) continue;
    const at = Date.parse(match[1].replace(' ', 'T').replace(/ ([+-]\d{2})(\d{2})$/, '$1:$2'));
    const reason = (/due to '?([^':]+)'?/.exec(match[3])?.[1] || match[3]).replace(/\s+/g, ' ').trim().slice(0, 80);
    const entry = { at, reason, kind: match[2] };
    if (match[2] === 'Sleep') out.sleep = entry; else out.wake = entry;
  }
  return out;
}

// `pmset -g`: the idle sleep timer in minutes (0 = never) and whether
// something is holding the Mac awake right now.
export function parsePmset(text) {
  const sleep = /^\s*sleep\s+(\d+)/m.exec(String(text || ''));
  const minutes = sleep ? Number(sleep[1]) : null;
  const heldAwake = /sleep\s+\d+\s*\(sleep prevented by ([^)]+)\)/.exec(String(text || ''))?.[1] ?? null;
  return { sleepMinutes: minutes, heldAwake };
}

// What the status document says about the worker, as one verdict.
export function judgeStatus(status, now = Date.now()) {
  if (!status) return { ok: false, online: false, verdict: 'The worker has never checked in for this account.' };
  const seen = typeof status.updatedAt?.toMillis === 'function' ? status.updatedAt.toMillis() : null;
  const age = seen == null ? null : now - seen;
  const fresh = age != null && age < OFFLINE_AFTER_MS;
  const version = Number(status.version) || 1;
  const notes = [];
  if (version < WORKER_VERSION) notes.push(`It runs worker version ${version}; this code is version ${WORKER_VERSION}. Restart it after git pull.`);
  if (!fresh) return { ok: false, online: false, verdict: `Last check-in ${ago(age)}. The page shows "Mac offline" after 2 minutes without one.`, notes, seen };
  if (status.state === 'error') return { ok: false, online: false, verdict: `Running, but it reports: ${String(status.message || 'an error').slice(0, 200)}`, notes, seen };
  return { ok: notes.length === 0, online: true, verdict: `Checked in ${ago(age)} (${status.state || 'ready'}).`, notes, seen };
}

// The one most likely reason the worker is not checking in, from what doctor
// found while the Mac is awake (doctor itself runs, so sleep is not the cause now).
export function explainOffline({ statusOk, launchd, reportsError = false, signInFailed = false }) {
  if (statusOk) return null;
  if (signInFailed && launchd?.state === 'running') return "The worker runs, but it can't sign in to Google, so its check-ins never reach Firestore. Fix the Google sign-in line above, then restart the worker.";
  if (reportsError) return 'The worker runs and checks in, but it reports the error shown above.';
  if (!launchd?.loaded) return 'The worker is not set up to run in the background (launchd does not know it), so it stops when its terminal closes, the Mac restarts or you log out. Follow README step 5.';
  if (launchd.state !== 'running') return `launchd has the worker but it is not running (state ${launchd.state || 'unknown'}, last exit ${launchd.lastExit || 'unknown'}). The log below says why it stopped.`;
  return 'The worker runs but its check-ins are not reaching Firestore. Look at the Google sign-in and Firestore lines above, and the log below.';
}

// While the Mac sleeps nothing runs, so this is the usual reason the page says
// "Mac offline" when you look from another device.
export function describeSleep(pm, locale) {
  const when = ms => new Date(ms).toLocaleString(locale, { weekday: 'short', hour: 'numeric', minute: '2-digit' });
  if (!pm?.sleep) return null;
  const woke = pm.wake && pm.wake.at > pm.sleep.at ? `, woke ${when(pm.wake.at)}${pm.wake.kind === 'DarkWake' ? ' (dark wake, screen off)' : ''}` : '';
  return `Last sleep ${when(pm.sleep.at)} (${pm.sleep.reason})${woke}.`;
}

// The email of the StudyFlow login the worker serves, from an Identity Toolkit
// accounts:lookup answer, or null.
export function ownerEmail(answer, uid) {
  const user = (answer?.users || []).find(u => u.localId === uid);
  return user?.email || null;
}

// School and work Google accounts often force a fresh password every so often,
// which a background worker can't give.
export const looksLikeSchoolOrWork = email => /@[^@]+\.(edu|ac\.[a-z]{2})$/i.test(String(email || ''));

export function accountAdvice({ account, reauth }) {
  if (!reauth && !looksLikeSchoolOrWork(account)) return null;
  return `${account} ${reauth ? 'needs a fresh sign-in' : 'is a school or work account'}. Such accounts often make Google ask for the password again, and a background worker can't type it, so check-ins stop. Use a personal Google account that can open the Firebase project: run gcloud auth login with it, put it in STUDYFLOW_GOOGLE_ACCOUNT, and restart the worker.`;
}

// The worker before version 2 logged gcloud's raw "Command failed" error. Seeing
// it in the newest log lines means the running worker is older than this code.
export const logShowsOldWorker = text => /Command failed: gcloud auth print-access-token/.test(String(text || '').split('\n').slice(-3).join('\n'));
