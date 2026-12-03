// Checks on a queued job before the worker spends a Claude run on it. The
// job comes from the browser; Firestore rules already limit its shape, and
// this repeats the checks that matter here.
import { AGENT_LIMITS } from '../src/agent/toolSchemas.js';
import { cleanText } from '../src/agent/proposal.js';

// A request left waiting longer than this (say, the Mac was asleep for a
// day) is turned down instead of answered against a stale "today".
export const MAX_JOB_AGE_MS = 6 * 60 * 60 * 1000;

export function isValidTimeZone(zone) {
  if (typeof zone !== 'string' || zone.length > 64) return false;
  try { new Intl.DateTimeFormat('en-US', { timeZone: zone }); return true; } catch { return false; }
}

const millis = value => (value && typeof value.toMillis === 'function' ? value.toMillis() : null);

export function checkJob(job, now = Date.now()) {
  if (!job || typeof job !== 'object') throw new Error('This request could not be read.');
  const created = millis(job.createdAt);
  if (created !== null && now - created > MAX_JOB_AGE_MS) throw new Error('This request waited too long for your Mac. Send it again.');
  const message = cleanText(job.message, AGENT_LIMITS.MAX_USER_TEXT_CHARS);
  if (!message) throw new Error('This request was empty.');
  const timeZone = isValidTimeZone(job.context?.timeZone) ? job.context.timeZone : 'UTC';
  return { message, timeZone };
}

// Owner uid from the environment: Firebase uids are short and alphanumeric.
export function checkOwnerUid(uid) {
  if (typeof uid === 'string' && /^(?:GMAIL_UID|REPLACE_.*|your-firebase-uid)$/i.test(uid)) {
    throw new Error('STUDYFLOW_OWNER_UID is still a placeholder. Copy your UID from Firebase Console → Authentication → Users into the worker LaunchAgent, then restart it.');
  }
  if (typeof uid !== 'string' || !/^[A-Za-z0-9]{10,128}$/.test(uid)) {
    throw new Error('Set STUDYFLOW_OWNER_UID to your Firebase uid.');
  }
  return uid;
}

// A short, fixed description of why the worker can't do its job, for the
// status the Agent page shows. Never the raw error, which could hold details.
export function workerProblem(error) {
  const text = String(error?.message || error || '');
  if (/Google sign-in failed|gcloud|invalid_grant|reauth|UNAUTHENTICATED|401/i.test(text)) return 'Google sign-in on the Mac needs attention. Run gcloud auth login there.';
  if (/PERMISSION_DENIED|403/i.test(text)) return 'The Google account on the Mac cannot open this Firebase project.';
  if (/ENOTFOUND|ECONNRESET|ETIMEDOUT|UNAVAILABLE|DEADLINE_EXCEEDED|network/i.test(text)) return 'The Mac cannot reach Firestore. Check its internet connection.';
  return 'The worker hit an error. Run npm run doctor in worker/ on the Mac.';
}
