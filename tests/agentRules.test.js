import test from 'node:test';
import assert from 'node:assert/strict';

// Optional integration check against a local emulator, never a live project:
//   firebase emulators:exec --only firestore --project demo-studyflow-agent "npm test"
const host = process.env.FIRESTORE_EMULATOR_HOST;
const project = 'demo-studyflow-agent';
const base = `http://${host}/v1/projects/${project}/databases/(default)/documents`;

function token(uid) {
  const now = Math.floor(Date.now() / 1000);
  const payload = { sub: uid, user_id: uid, aud: project, iss: `https://securetoken.google.com/${project}`, iat: now, exp: now + 3600, firebase: { sign_in_provider: 'custom' } };
  const encode = obj => Buffer.from(JSON.stringify(obj)).toString('base64url');
  return `${encode({ alg: 'none', typ: 'JWT' })}.${encode(payload)}.`;
}

function value(v) {
  if (v === null) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return { doubleValue: v };
  if (typeof v === 'object') return { mapValue: { fields: fields(v) } };
  return { stringValue: v };
}
const fields = obj => Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, value(v)]));

// One write through :commit, so createdAt/updatedAt can be the request time.
async function commit(auth, path, data, { stamps = [], mask, exists } = {}) {
  const name = `projects/${project}/databases/(default)/documents/${path}`;
  const write = {
    update: { name, fields: fields(data) },
    ...(mask ? { updateMask: { fieldPaths: mask } } : {}),
    ...(exists !== undefined ? { currentDocument: { exists } } : {}),
    updateTransforms: stamps.map(fieldPath => ({ fieldPath, setToServerValue: 'REQUEST_TIME' })),
  };
  const res = await fetch(`${base}:commit`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${auth}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ writes: [write] }),
  });
  return { status: res.status, body: await res.text() };
}

const newJob = (extra = {}) => ({
  status: 'queued', message: 'Plan my week', context: { timeZone: 'America/Chicago' },
  draftJson: '', resultsJson: '', error: '', workerId: '', leaseUntil: null, archived: false, ...extra,
});
const stamps = ['createdAt', 'updatedAt'];

test('agent rules: only the owner, only once their worker exists, only allowed moves', { skip: !host }, async () => {
  assert.match(host, /^(127\.0\.0\.1|localhost):\d+$/);
  const owner = 'agentOwnerUid0001';
  const other = 'agentOtherUid0002';
  const me = token(owner);

  // StudyFlow is invite-only: the owner is a member (as the setup script
  // makes every existing account).
  let m = await commit('owner', `members/${owner}`, { via: 'grandfathered' });
  assert.equal(m.status, 200, m.body);

  // No worker yet: the owner can't queue anything.
  let r = await commit(me, `studyflow_v1/${owner}/agentJobs/j0`, newJob(), { stamps });
  assert.equal(r.status, 403, r.body);

  // Clients can never write the worker status, for themselves or anyone.
  r = await commit(me, `studyflow_v1/${owner}/agentStatus/mac`, { state: 'ready' });
  assert.equal(r.status, 403, r.body);

  // The worker (admin access, like the Mac worker) checks in.
  r = await commit('owner', `studyflow_v1/${owner}/agentStatus/mac`, { state: 'ready' });
  assert.equal(r.status, 200, r.body);

  // Now the owner can queue a clean job...
  r = await commit(me, `studyflow_v1/${owner}/agentJobs/j1`, newJob(), { stamps });
  assert.equal(r.status, 200, r.body);

  // ...but not one that arrives pre-answered, oversized or with odd fields.
  for (const bad of [
    newJob({ draftJson: '{"reply":"x","actions":[]}' }),
    newJob({ status: 'review' }),
    newJob({ workerId: 'me' }),
    newJob({ message: 'x'.repeat(4001) }),
    newJob({ message: '' }),
    newJob({ context: { timeZone: 'UTC', uid: other } }),
    newJob({ path: 'studyflow_v1/other' }),
  ]) {
    r = await commit(me, `studyflow_v1/${owner}/agentJobs/bad`, bad, { stamps });
    assert.equal(r.status, 403, `${JSON.stringify(bad)} -> ${r.body}`);
  }

  // Another signed-in user can't read, queue or touch the owner's jobs.
  r = await fetch(`${base}/studyflow_v1/${owner}/agentJobs/j1`, { headers: { Authorization: `Bearer ${token(other)}` } });
  assert.equal(r.status, 403);
  r = await commit(token(other), `studyflow_v1/${owner}/agentJobs/j9`, newJob(), { stamps });
  assert.equal(r.status, 403, r.body);
  // And without their own worker, they can't queue in their own folder either.
  r = await commit(token(other), `studyflow_v1/${other}/agentJobs/j9`, newJob(), { stamps });
  assert.equal(r.status, 403, r.body);

  // The owner can't write the proposal or the lease themselves.
  r = await commit(me, `studyflow_v1/${owner}/agentJobs/j1`, { draftJson: '{"reply":"hi"}' }, { mask: ['draftJson', 'updatedAt'], stamps: ['updatedAt'] });
  assert.equal(r.status, 403, r.body);
  r = await commit(me, `studyflow_v1/${owner}/agentJobs/j1`, { status: 'review' }, { mask: ['status', 'updatedAt'], stamps: ['updatedAt'] });
  assert.equal(r.status, 403, r.body);

  // The worker moves it to review; then the owner can record results.
  r = await commit('owner', `studyflow_v1/${owner}/agentJobs/j1`, { status: 'review', draftJson: '{"reply":"ok","actions":[]}' }, { mask: ['status', 'draftJson'] });
  assert.equal(r.status, 200, r.body);
  r = await commit(me, `studyflow_v1/${owner}/agentJobs/j1`, { status: 'done', resultsJson: '{"a1":{"status":"done"}}' }, { mask: ['status', 'resultsJson', 'updatedAt'], stamps: ['updatedAt'] });
  assert.equal(r.status, 200, r.body);
  // A finished job can't be re-opened or re-queued by the client.
  r = await commit(me, `studyflow_v1/${owner}/agentJobs/j1`, { status: 'queued' }, { mask: ['status', 'updatedAt'], stamps: ['updatedAt'] });
  assert.equal(r.status, 403, r.body);

  // Archiving touches nothing else, and archived jobs stay archived.
  r = await commit(me, `studyflow_v1/${owner}/agentJobs/j1`, { archived: true, message: 'rewritten' }, { mask: ['archived', 'message', 'updatedAt'], stamps: ['updatedAt'] });
  assert.equal(r.status, 403, r.body);
  r = await commit(me, `studyflow_v1/${owner}/agentJobs/j1`, { archived: true }, { mask: ['archived', 'updatedAt'], stamps: ['updatedAt'] });
  assert.equal(r.status, 200, r.body);
  r = await commit(me, `studyflow_v1/${owner}/agentJobs/j1`, { archived: false }, { mask: ['archived', 'updatedAt'], stamps: ['updatedAt'] });
  assert.equal(r.status, 403, r.body);

  // A job can say which chat it belongs to, within limits.
  r = await commit(me, `studyflow_v1/${owner}/agentJobs/c1`, newJob({ chatId: 'chat-abc' }), { stamps });
  assert.equal(r.status, 200, r.body);
  for (const chatId of ['', 'x'.repeat(65)]) {
    r = await commit(me, `studyflow_v1/${owner}/agentJobs/cbad`, newJob({ chatId }), { stamps });
    assert.equal(r.status, 403, `${chatId.length} -> ${r.body}`);
  }

  // The owner can delete their own chat history; nobody else can.
  r = await fetch(`${base}/studyflow_v1/${owner}/agentJobs/j1`, { method: 'DELETE', headers: { Authorization: `Bearer ${token(other)}` } });
  assert.equal(r.status, 403);
  r = await fetch(`${base}/studyflow_v1/${owner}/agentJobs/j1`, { method: 'DELETE', headers: { Authorization: `Bearer ${me}` } });
  assert.equal(r.status, 200);
});
