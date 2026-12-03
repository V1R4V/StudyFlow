import test from 'node:test';
import assert from 'node:assert/strict';
import {
  OFFLINE_AFTER_MS, accountAdvice, ago, describeSleep, explainOffline, judgeStatus, logShowsOldWorker, looksLikeSchoolOrWork,
  ownerEmail, parseLaunchctl, parsePmset, parsePmsetLog,
} from '../worker/diagnose.mjs';
import { GCLOUD_TIMEOUT_MS, gcloudToken } from '../worker/gcloud.mjs';
import { workerProblem } from '../worker/guard.mjs';
import { MODEL_CHOICES, WORKER_VERSION, isAnsweredModel, modelLabel, requestedModel } from '../src/agent/model.js';

const stamp = ms => ({ toMillis: () => ms });
const NOW = Date.parse('2026-12-02T18:00:00Z');

test('ago reads short and long gaps', () => {
  assert.equal(ago(null), 'never');
  assert.equal(ago(30_000), '30s ago');
  assert.equal(ago(16 * 3600_000), '16h ago');
  assert.equal(ago(3 * 86400_000), '3 days ago');
});

test('parseLaunchctl: running, stopped and unknown jobs', () => {
  const running = 'gui/501/com.studyflow.agent-worker = {\n\tstate = running\n\tprogram = /usr/bin/caffeinate\n\truns = 3\n\tpid = 4242\n\tlast exit code = 0\n}';
  assert.deepEqual(parseLaunchctl(running), { loaded: true, state: 'running', pid: 4242, lastExit: '0', runs: 3, program: '/usr/bin/caffeinate' });
  const stopped = parseLaunchctl('\tstate = not running\n\truns = 7\n\tlast exit code = 1\n');
  assert.equal(stopped.state, 'not running');
  assert.equal(stopped.pid, null);
  assert.equal(stopped.lastExit, '1');
  assert.deepEqual(parseLaunchctl('Could not find service "com.studyflow.agent-worker" in domain for user gui: 501'), { loaded: false });
  assert.deepEqual(parseLaunchctl(''), { loaded: false });
});

test('parsePmsetLog keeps the newest sleep and wake with reasons', () => {
  const log = [
    "2026-12-01 23:10:00 -0600 Sleep               \tEntering Sleep state due to 'Clamshell Sleep':TCPKeepAlive=active",
    '2026-12-02 07:00:00 -0600 Wake                \tWake from Normal Sleep [CDNVA] : due to UserActivity Assertion',
    "2026-12-02 01:50:12 -0600 Sleep               \tEntering Sleep state due to 'Idle Sleep':TCPKeepAlive=active",
    '2026-12-02 03:00:00 -0600 DarkWake            \tDarkWake from Deep Idle [CDN] : due to RTC/Maintenance',
    'garbage line',
  ].join('\n');
  const pm = parsePmsetLog(log);
  assert.equal(pm.sleep.reason, 'Idle Sleep');
  assert.equal(pm.sleep.at, Date.parse('2026-12-02T01:50:12-06:00'));
  assert.equal(pm.wake.kind, 'DarkWake');
  assert.equal(pm.wake.reason, 'RTC/Maintenance');
  assert.deepEqual(parsePmsetLog(''), { sleep: null, wake: null });
  assert.match(describeSleep(pm, 'en-US'), /Idle Sleep.*dark wake/);
  assert.equal(describeSleep({ sleep: null }), null);
});

test('parsePmset reads the idle timer and what holds the Mac awake', () => {
  assert.deepEqual(parsePmset(' sleep                10 (sleep prevented by caffeinate, powerd)\n'), { sleepMinutes: 10, heldAwake: 'caffeinate, powerd' });
  assert.deepEqual(parsePmset(' sleep                1\n'), { sleepMinutes: 1, heldAwake: null });
});

test('judgeStatus: fresh, stale, erroring, old and missing workers', () => {
  const fresh = judgeStatus({ state: 'ready', version: WORKER_VERSION, updatedAt: stamp(NOW - 20_000) }, NOW);
  assert.equal(fresh.online, true);
  assert.equal(fresh.ok, true);

  const stale = judgeStatus({ state: 'ready', version: WORKER_VERSION, updatedAt: stamp(NOW - 16 * 3600_000) }, NOW);
  assert.equal(stale.online, false);
  assert.match(stale.verdict, /16h ago/);

  const edge = judgeStatus({ state: 'ready', version: WORKER_VERSION, updatedAt: stamp(NOW - OFFLINE_AFTER_MS) }, NOW);
  assert.equal(edge.online, false, 'exactly two minutes counts as offline, like the page');

  const err = judgeStatus({ state: 'error', message: 'Google sign-in on the Mac needs attention.', version: WORKER_VERSION, updatedAt: stamp(NOW - 5_000) }, NOW);
  assert.equal(err.online, false);
  assert.match(err.verdict, /Google sign-in/);

  const old = judgeStatus({ state: 'ready', updatedAt: stamp(NOW - 5_000) }, NOW);
  assert.equal(old.online, true);
  assert.equal(old.ok, false);
  assert.match(old.notes[0], /version 1/);

  assert.equal(judgeStatus(null, NOW).online, false);
});

test('explainOffline names the most likely cause', () => {
  assert.equal(explainOffline({ statusOk: true }), null);
  assert.match(explainOffline({ statusOk: false, launchd: { loaded: false } }), /not set up to run in the background/);
  assert.match(explainOffline({ statusOk: false, launchd: { loaded: true, state: 'not running', lastExit: '1' } }), /last exit 1/);
  assert.match(explainOffline({ statusOk: false, launchd: { loaded: true, state: 'running' } }), /not reaching Firestore/);
  assert.match(explainOffline({ statusOk: false, reportsError: true, launchd: { loaded: true, state: 'running' } }), /reports the error/);
});

test('gcloudToken passes a timeout and turns a hang into a fixed message', async () => {
  let seen;
  const token = await gcloudToken('owner', { run: async (bin, args, options) => { seen = { bin, args, options }; return { stdout: 'tok\n' }; } });
  assert.equal(token, 'tok');
  assert.equal(seen.bin, 'gcloud');
  assert.equal(seen.options.timeout, GCLOUD_TIMEOUT_MS);

  const hang = Object.assign(new Error('Command failed'), { killed: true, signal: 'SIGTERM', stderr: 'secret details' });
  await assert.rejects(gcloudToken('owner', { run: async () => { throw hang; } }), error => {
    assert.match(error.message, /did not answer/);
    assert.doesNotMatch(error.message, /secret details/);
    return true;
  });
  const missing = Object.assign(new Error('spawn gcloud ENOENT'), { code: 'ENOENT' });
  await assert.rejects(gcloudToken('owner', { run: async () => { throw missing; } }), /not on PATH/);
  await assert.rejects(gcloudToken('owner', { run: async () => ({ stdout: '  ' }) }), /could not give a token/);
});

test('workerProblem gives a fixed message for each kind of failure', () => {
  assert.match(workerProblem(new Error('Google sign-in failed: gcloud did not answer')), /gcloud auth login/);
  assert.match(workerProblem(new Error('7 PERMISSION_DENIED: Missing or insufficient permissions.')), /cannot open this Firebase project/);
  assert.match(workerProblem(new Error('getaddrinfo ENOTFOUND firestore.googleapis.com')), /cannot reach Firestore/);
  const other = workerProblem(new Error('boom with private text'));
  assert.match(other, /npm run doctor/);
  assert.doesNotMatch(other, /private/);
});

test('model picker: only known aliases go to the worker', () => {
  assert.equal(MODEL_CHOICES[0].id, '');
  for (const choice of MODEL_CHOICES) assert.equal(requestedModel(choice.id), choice.id);
  assert.equal(requestedModel('claude-opus-5-5'), '');
  assert.equal(requestedModel('opus --dangerously'), '');
  assert.equal(requestedModel(undefined), '');
  assert.equal(requestedModel({}), '');
  assert.equal(isAnsweredModel('claude-haiku-5-5'), true);
  assert.equal(isAnsweredModel('haiku'), false);
  assert.equal(modelLabel('claude-sonnet-5-5'), 'Sonnet 5.5');
  assert.equal(modelLabel('claude-opus-4-8-20260101'), 'Opus 4.8');
});

test('a lapsed school sign-in is named as the cause, without gcloud output', async () => {
  const lapsed = Object.assign(new Error('Command failed: gcloud auth print-access-token'), {
    stderr: 'ERROR: (gcloud.auth.print-access-token) There was a problem refreshing your current auth tokens: Reauthentication failed. cannot prompt during non-interactive execution.',
  });
  await assert.rejects(gcloudToken('student@school.edu', { run: async () => { throw lapsed; } }), error => {
    assert.equal(error.reauth, true);
    assert.match(error.message, /sign in again/);
    assert.doesNotMatch(error.message, /refreshing your current/);
    return true;
  });
  assert.match(workerProblem(new Error('Google sign-in failed: Google wants this account to sign in again')), /gcloud auth login/);
  assert.match(explainOffline({ statusOk: false, signInFailed: true, launchd: { loaded: true, state: 'running' } }), /can't sign in to Google/);
});

test('doctor advice: school accounts and a fresh sign-in', () => {
  assert.equal(looksLikeSchoolOrWork('student@school.edu'), true);
  assert.equal(looksLikeSchoolOrWork('someone@uni.ac.uk'), true);
  assert.equal(looksLikeSchoolOrWork('someone@gmail.com'), false);
  assert.equal(accountAdvice({ account: 'someone@gmail.com', reauth: false }), null);
  assert.match(accountAdvice({ account: 'someone@gmail.com', reauth: true }), /needs a fresh sign-in/);
  assert.match(accountAdvice({ account: 'student@school.edu', reauth: false }), /personal Google account/);
});

test('doctor reads the served login and spots the old worker in the log', () => {
  assert.equal(ownerEmail({ users: [{ localId: 'abc', email: 'a@example.com' }] }, 'abc'), 'a@example.com');
  assert.equal(ownerEmail({ users: [{ localId: 'other', email: 'b@example.com' }] }, 'abc'), null);
  assert.equal(ownerEmail({}, 'abc'), null);
  const oldLine = 'Worker cannot reach Firestore: 1 CANCELLED: Getting metadata from plugin failed with error: Command failed: gcloud auth print-access-token --account=x';
  assert.equal(logShowsOldWorker(`a\nb\n${oldLine}`), true);
  assert.equal(logShowsOldWorker(`${oldLine}\nStudyFlow agent worker 2 started.\nok\nok`), false);
});
