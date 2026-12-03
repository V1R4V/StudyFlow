// `npm run doctor`: checks everything the Agent page needs from this Mac and
// says, in plain lines, why the page shows "Mac offline" and what to run.
// It only reads: it never writes to Firestore or changes any setting.
//
// Run it in worker/ with the same three variables the worker uses (or with the
// launchd plist installed, it reads them from there).
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile } from 'node:fs/promises';
import { homedir, userInfo } from 'node:os';
import { join } from 'node:path';
import { checkOwnerUid } from './guard.mjs';
import { connect, gcloudToken } from './firestore.mjs';
import {
  LABEL, accountAdvice, describeSleep, explainOffline, judgeStatus, logShowsOldWorker, ownerEmail,
  parseLaunchctl, parsePmset, parsePmsetLog,
} from './diagnose.mjs';

const exec = promisify(execFile);
const run = async (cmd, args, timeout = 15_000) => {
  try { return (await exec(cmd, args, { timeout, maxBuffer: 8 * 1024 * 1024 })).stdout; } catch (error) { return error?.stdout || ''; }
};
const line = (ok, text) => console.log(`${ok === null ? '·' : ok ? '✓' : '✗'} ${text}`);
const plistPath = join(homedir(), 'Library', 'LaunchAgents', `${LABEL}.plist`);
const logPath = join(homedir(), 'Library', 'Logs', 'studyflow-agent-worker.log');

// Variables from the shell, else from the installed plist.
async function settings() {
  const env = { ...process.env };
  if (!env.STUDYFLOW_OWNER_UID || !env.STUDYFLOW_GOOGLE_ACCOUNT || !env.STUDYFLOW_PROJECT_ID) {
    const xml = await readFile(plistPath, 'utf8').catch(() => '');
    for (const key of ['STUDYFLOW_OWNER_UID', 'STUDYFLOW_GOOGLE_ACCOUNT', 'STUDYFLOW_PROJECT_ID']) {
      const value = new RegExp(`<key>${key}</key>\\s*<string>([^<]*)</string>`).exec(xml)?.[1];
      if (!env[key] && value && !value.startsWith('REPLACE_')) env[key] = value;
    }
  }
  return env;
}

// Which StudyFlow login the owner uid belongs to, so a uid copied from the
// wrong account shows up here. Needs the Google account to manage the
// project's sign-ins; if it can't, the line says so and nothing else depends on it.
async function showOwner({ token, uid, projectId, account }) {
  try {
    const res = await fetch(`https://identitytoolkit.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/accounts:lookup`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', 'x-goog-user-project': projectId },
      body: JSON.stringify({ localId: [uid] }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) { line(null, `Couldn't look up which StudyFlow login the owner uid is (HTTP ${res.status}). Check it in Firebase console > Authentication > Users.`); return; }
    const email = ownerEmail(await res.json(), uid);
    if (!email) { line(false, 'No StudyFlow login has this owner uid in this Firebase project. Copy the uid again from Firebase console > Authentication > Users.'); return; }
    line(true, `The worker serves the StudyFlow login ${email}. The Agent page shows only when you sign in to StudyFlow with it.`);
    if (email.toLowerCase() !== String(account).toLowerCase()) line(null, `Google sign-in uses ${account} and the StudyFlow login is ${email}. That's fine if ${account} can open the Firebase project.`);
  } catch {
    line(null, "Couldn't look up which StudyFlow login the owner uid is. Check it in Firebase console > Authentication > Users.");
  }
}

console.log('StudyFlow agent doctor\n');
const env = await settings();
let uid = null;
try { uid = checkOwnerUid(env.STUDYFLOW_OWNER_UID); line(true, 'Owner uid is set.'); } catch (error) { line(false, error.message); }
const account = env.STUDYFLOW_GOOGLE_ACCOUNT;
const projectId = env.STUDYFLOW_PROJECT_ID;
line(!!account && !!projectId, account && projectId ? 'Google account and Firebase project are set.' : 'Set STUDYFLOW_GOOGLE_ACCOUNT and STUDYFLOW_PROJECT_ID (or install the plist).');

const nodeMajor = Number(process.versions.node.split('.')[0]);
line(nodeMajor >= 22, `Node ${process.versions.node}${nodeMajor >= 22 ? '' : ' (needs 22 or newer)'}.`);
const claudeVersion = (await run('claude', ['--version'])).trim();
line(!!claudeVersion, claudeVersion ? `Claude Code ${claudeVersion}.` : 'claude is not on PATH. Install Claude Code and sign in.');

// launchd keeps the worker running in the background and restarts it.
const launchd = parseLaunchctl(await run('launchctl', ['print', `gui/${userInfo().uid}/${LABEL}`]));
if (!launchd.loaded) line(false, 'launchd: the worker is not loaded, so nothing runs it in the background.');
else line(launchd.state === 'running', `launchd: ${launchd.state}${launchd.pid ? `, pid ${launchd.pid}` : ''}, started ${launchd.runs} time(s), last exit ${launchd.lastExit ?? 'none'}.`);

// Sleep: a sleeping Mac runs nothing, which is the usual reason for "Mac offline".
const pm = parsePmset(await run('pmset', ['-g']));
const pmLog = parsePmsetLog(await run('/bin/sh', ['-c', "pmset -g log | grep -E '^[0-9-]+ [0-9:]+ [+-][0-9]+ (Sleep|Wake|DarkWake) ' | tail -n 40"], 30_000));
if (pm.sleepMinutes !== null) {
  line(null, pm.sleepMinutes === 0 ? 'The Mac never idle-sleeps.'
    : `The Mac sleeps after ${pm.sleepMinutes} min idle${pm.heldAwake ? `, held awake now by ${pm.heldAwake}` : ''}. Closing the lid on battery always sleeps it.`);
}
const sleepText = describeSleep(pmLog);
if (sleepText) line(null, sleepText);

let statusOk = false;
let reportsError = false;
let token = null;
let signInFailed = false;
if (uid && account && projectId) {
  let reauth = false;
  try {
    token = await gcloudToken(account);
    line(true, `Google sign-in (gcloud) as ${account} gives a token.`);
  } catch (error) {
    signInFailed = true;
    reauth = !!error.reauth;
    line(false, error.message);
  }
  const advice = accountAdvice({ account, reauth });
  if (advice) line(null, advice);
}
if (token) {
  await showOwner({ token, uid, projectId, account });
  try {
    const db = connect({ account, projectId });
    const root = db.collection('studyflow_v1').doc(uid);
    const snap = await root.collection('agentStatus').doc('mac').get();
    const judged = judgeStatus(snap.exists ? snap.data() : null);
    statusOk = judged.online;
    reportsError = judged.verdict.startsWith('Running, but');
    line(statusOk, `Worker check-in: ${judged.verdict}`);
    for (const note of judged.notes || []) line(false, note);
    const waiting = await root.collection('agentJobs').where('status', 'in', ['queued', 'processing']).get();
    line(null, `${waiting.size} message(s) waiting for the worker.`);
    await db.terminate();
  } catch (error) {
    line(false, String(error?.message || error).replace(/\s+/g, ' ').slice(0, 300));
  }
}

const verdict = explainOffline({ statusOk, launchd, reportsError, signInFailed });
console.log(`\n${verdict ? `Why it's offline: ${verdict}` : 'The worker is online.'}`);

const log = await readFile(logPath, 'utf8').catch(() => null);
if (log === null) console.log(`\nNo log at ${logPath} yet.`);
else {
  const last = log.trim().split('\n').slice(-12).join('\n');
  console.log(`\nLast lines of ${logPath}:\n${last || '(empty)'}`);
  if (logShowsOldWorker(log)) console.log('\nThose lines come from the old worker code. After git pull, restart it (command below) so it runs this version.');
}

console.log(`
Restart the worker:  launchctl kickstart -k gui/$(id -u)/${LABEL}
 Keep the Mac awake:  configure the LaunchAgent to run under caffeinate to prevent idle sleep while it runs.
                     Closing the lid still sleeps a MacBook unless it is plugged in to power and a display.`);
