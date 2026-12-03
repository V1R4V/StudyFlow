import test from 'node:test';
import assert from 'node:assert/strict';
import { generateCode, hashCode } from '../src/invites/code.js';

// Tries to get past the invite gate against a local emulator, never a live project:
//   firebase emulators:exec --only firestore --project demo-studyflow-invites "npm test"
const host = process.env.FIRESTORE_EMULATOR_HOST;
const project = 'demo-studyflow-invites';
const root = `projects/${project}/databases/(default)/documents`;
const base = `http://${host}/v1/${root}`;
const ADMIN = 'owner'; // the emulator's stand-in for admin (setup script) access

function token(uid) {
  const now = Math.floor(Date.now() / 1000);
  const payload = { sub: uid, user_id: uid, aud: project, iss: `https://securetoken.google.com/${project}`, iat: now, exp: now + 3600, firebase: { sign_in_provider: 'google.com' } };
  const encode = obj => Buffer.from(JSON.stringify(obj)).toString('base64url');
  return `${encode({ alg: 'none', typ: 'JWT' })}.${encode(payload)}.`;
}

function value(v) {
  if (v === null) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (Number.isInteger(v)) return { integerValue: String(v) };
  if (typeof v === 'number') return { doubleValue: v };
  if (v instanceof Date) return { timestampValue: v.toISOString() };
  if (typeof v === 'object') return { mapValue: { fields: fields(v) } };
  return { stringValue: v };
}
const fields = obj => Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, value(v)]));

// One atomic commit of several writes: [{ path, data, stamps, mask, exists }].
async function commit(auth, writes) {
  const body = {
    writes: writes.map(({ path, data, stamps = [], mask, exists }) => ({
      update: { name: `${root}/${path}`, fields: fields(data) },
      ...(mask ? { updateMask: { fieldPaths: mask } } : {}),
      ...(exists !== undefined ? { currentDocument: { exists } } : {}),
      updateTransforms: stamps.map(fieldPath => ({ fieldPath, setToServerValue: 'REQUEST_TIME' })),
    })),
  };
  const res = await fetch(`${base}:commit`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${auth}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.text() };
}
const write = (auth, path, data, opts = {}) => commit(auth, [{ path, data, ...opts }]);

async function get(auth, path) {
  const res = await fetch(`${base}/${path}`, { headers: { Authorization: `Bearer ${auth}` } });
  return res.status;
}
async function list(auth, collection) {
  const res = await fetch(`${base}/${collection}`, { headers: { Authorization: `Bearer ${auth}` } });
  return res.status;
}
async function del(auth, path) {
  const res = await fetch(`${base}/${path}`, { method: 'DELETE', headers: { Authorization: `Bearer ${auth}` } });
  return res.status;
}

const subject = { id: 's1', name: 'Math' };

// The two writes the app sends to redeem a code, in one commit.
async function redeem(uid, code, slot, { hash, member = true, slotDoc = true, extra = {} } = {}) {
  const codeHash = hash ?? await hashCode(code);
  const writes = [];
  if (slotDoc) writes.push({ path: `inviteSlots/${codeHash}-${slot}`, data: { codeHash, slot, uid }, stamps: ['createdAt'] });
  if (member) writes.push({ path: `members/${uid}`, data: { codeHash, slot, code, via: 'invite', ...extra }, stamps: ['joinedAt'] });
  return commit(token(uid), writes);
}

async function makeInvite(auth, code, { maxUses = 1, label = 'test', expiresAt = null, uid = 'admin1' } = {}) {
  const codeHash = await hashCode(code);
  return write(auth, `invites/${codeHash}`, { label, maxUses, revoked: false, expiresAt, createdBy: uid }, { stamps: ['createdAt'] });
}

test('invite gate: no data without membership, and no way to fake membership', { skip: !host }, async () => {
  assert.match(host, /^(127\.0\.0\.1|localhost):\d+$/);
  const admin = 'admin1';
  const old = 'existingUser1';
  const A = token(admin);

  // The setup script: every existing account becomes a member; the owner is an admin.
  for (const uid of [admin, old]) assert.equal((await write(ADMIN, `members/${uid}`, { via: 'grandfathered' })).status, 200);
  assert.equal((await write(ADMIN, `admins/${admin}`, { role: 'admin' })).status, 200);

  // Existing accounts keep working.
  assert.equal((await write(token(old), `studyflow_v1/${old}/subjects/s1`, subject)).status, 200);
  assert.equal(await get(token(old), `studyflow_v1/${old}/subjects/s1`), 200);
  assert.equal((await write(A, `studyflow_v1/${admin}/subjects/s1`, subject)).status, 200);

  // A signed-in stranger reaches nothing: not their own folder, not anyone's.
  const s = 'stranger1';
  const S = token(s);
  assert.equal((await write(S, `studyflow_v1/${s}`, { displayName: 'x' })).status, 403);
  assert.equal((await write(S, `studyflow_v1/${s}/subjects/s1`, subject)).status, 403);
  assert.equal(await get(S, `studyflow_v1/${s}/subjects/s1`), 403);
  assert.equal(await get(S, `studyflow_v1/${old}/subjects/s1`), 403);
  assert.equal(await list(S, `studyflow_v1/${old}/subjects`), 403);
  // Signed out reaches nothing either.
  assert.equal((await fetch(`${base}/studyflow_v1/${old}/subjects/s1`)).status, 403);

  // They can't make themselves a member, an admin, or an invite.
  assert.equal((await write(S, `members/${s}`, { via: 'grandfathered' })).status, 403);
  assert.equal((await write(S, `members/${s}`, { via: 'invite' }, { stamps: ['joinedAt'] })).status, 403);
  assert.equal((await write(S, `admins/${s}`, { role: 'admin' })).status, 403);
  assert.equal((await makeInvite(S, generateCode(), { uid: s })).status, 403);
  // A member who isn't an admin can't make invites either.
  assert.equal((await makeInvite(token(old), generateCode(), { uid: old })).status, 403);
  // Nobody but an admin can list invites, slots or members.
  for (const c of ['invites', 'inviteSlots', 'members', 'admins']) {
    assert.equal(await list(S, c), 403, c);
    assert.equal(await list(token(old), c), 403, c);
  }
  assert.equal(await list(A, 'invites'), 200);
  assert.equal(await list(A, 'members'), 200);
  assert.equal(await list(A, 'admins'), 403);

  // Admin makes a single-use code. Bad shapes are refused.
  const code = generateCode();
  const codeHash = await hashCode(code);
  for (const opts of [{ maxUses: 0 }, { maxUses: 26 }, { maxUses: 1.5 }, { label: 'x'.repeat(61) },
    { expiresAt: new Date(Date.now() - 1000) }, { uid: 'someoneElse' }]) {
    assert.equal((await makeInvite(A, code, { ...opts, uid: opts.uid ?? admin })).status, 403, JSON.stringify(opts));
  }
  assert.equal((await write(A, `invites/NOTAHASH`, { label: '', maxUses: 1, revoked: false, expiresAt: null, createdBy: admin }, { stamps: ['createdAt'] })).status, 403);
  assert.equal((await makeInvite(A, code, { uid: admin })).status, 200);
  // A created invite can't be overwritten with more uses.
  assert.equal((await makeInvite(A, code, { maxUses: 25, uid: admin })).status, 403);

  // Guessing: random codes, the right hash with the wrong code, or half a redemption.
  for (let i = 0; i < 5; i += 1) assert.equal((await redeem(s, generateCode(), 1)).status, 403);
  assert.equal((await redeem(s, generateCode(), 1, { hash: codeHash })).status, 403);
  assert.equal((await redeem(s, code.toLowerCase(), 1)).status, 403);
  assert.equal((await redeem(s, code, 1, { slotDoc: false })).status, 403);
  assert.equal((await redeem(s, code, 1, { member: false })).status, 403);
  assert.equal((await redeem(s, code, 2)).status, 403); // past maxUses
  assert.equal((await redeem(s, code, 0)).status, 403);
  assert.equal((await redeem(s, code, 1, { extra: { via: 'grandfathered' } })).status, 403);
  assert.equal((await redeem(s, code, 1, { extra: { admin: true } })).status, 403);
  // Someone else's slot or someone else's membership.
  assert.equal((await commit(S, [
    { path: `inviteSlots/${codeHash}-1`, data: { codeHash, slot: 1, uid: 'victim' }, stamps: ['createdAt'] },
    { path: `members/${s}`, data: { codeHash, slot: 1, code, via: 'invite' }, stamps: ['joinedAt'] },
  ])).status, 403);
  assert.equal((await commit(S, [
    { path: `inviteSlots/${codeHash}-1`, data: { codeHash, slot: 1, uid: 'victim' }, stamps: ['createdAt'] },
    { path: `members/victim`, data: { codeHash, slot: 1, code, via: 'invite' }, stamps: ['joinedAt'] },
  ])).status, 403);
  // Still a stranger after all that.
  assert.equal((await write(S, `studyflow_v1/${s}/subjects/s1`, subject)).status, 403);

  // The real redemption works, once.
  assert.equal(await get(S, `invites/${codeHash}`), 200);
  assert.equal((await redeem(s, code, 1)).status, 200);
  assert.equal((await write(S, `studyflow_v1/${s}/subjects/s1`, subject)).status, 200);
  assert.equal(await get(S, `studyflow_v1/${old}/subjects/s1`), 403); // still only their own data
  // A used code lets nobody else in.
  const t = 'stranger2';
  assert.equal((await redeem(t, code, 1)).status, 403);
  assert.equal((await redeem(t, code, 2)).status, 403);
  // A member can't redeem again, or touch their slot or membership beyond blanking the code.
  assert.equal((await redeem(s, code, 1)).status, 403);
  assert.equal((await write(S, `inviteSlots/${codeHash}-1`, { codeHash, slot: 1, uid: 'x' }, { stamps: ['createdAt'] })).status, 403);
  assert.equal(await del(S, `inviteSlots/${codeHash}-1`), 403);
  assert.equal((await write(S, `members/${s}`, { via: 'grandfathered' }, { mask: ['via'] })).status, 403);
  assert.equal((await write(S, `members/${s}`, { code: 'ABCD' }, { mask: ['code'] })).status, 403);
  assert.equal((await write(S, `members/${s}`, { code: '' }, { mask: ['code'] })).status, 200);
  assert.equal(await del(S, `members/${s}`), 403);
  assert.equal(await get(S, `members/${s}`), 200);
  assert.equal(await get(S, `members/${old}`), 403);
  assert.equal(await get(S, `admins/${s}`), 404); // may check their own admin flag; it doesn't exist

  // Revoking: only admins, only one way, and it closes the code.
  const multi = generateCode();
  const multiHash = await hashCode(multi);
  assert.equal((await makeInvite(A, multi, { maxUses: 3, uid: admin })).status, 200);
  assert.equal((await write(S, `invites/${multiHash}`, { revoked: true }, { mask: ['revoked'] })).status, 403);
  assert.equal((await write(A, `invites/${multiHash}`, { maxUses: 25 }, { mask: ['maxUses'] })).status, 403);
  assert.equal((await redeem(t, multi, 1)).status, 200);
  assert.equal((await write(A, `invites/${multiHash}`, { revoked: true }, { mask: ['revoked'] })).status, 200);
  assert.equal((await write(A, `invites/${multiHash}`, { revoked: false }, { mask: ['revoked'] })).status, 403);
  assert.equal((await redeem('stranger3', multi, 2)).status, 403);
  assert.equal(await del(A, `invites/${multiHash}`), 403);

  // Expiry.
  const soon = generateCode();
  assert.equal((await makeInvite(A, soon, { expiresAt: new Date(Date.now() + 1500), uid: admin })).status, 200);
  await new Promise(r => setTimeout(r, 2500));
  assert.equal((await redeem('stranger4', soon, 1)).status, 403);

  // Two people racing for the last use: exactly one gets in.
  const last = generateCode();
  assert.equal((await makeInvite(A, last, { maxUses: 1, uid: admin })).status, 200);
  const racers = Array.from({ length: 6 }, (_, i) => `racer${i}`);
  const results = await Promise.all(racers.map(uid => redeem(uid, last, 1)));
  assert.equal(results.filter(r => r.status === 200).length, 1, results.map(r => r.status).join(','));

  // Removing a member cuts them off at once; admins can't remove themselves.
  assert.equal(await del(token(old), `members/${s}`), 403);
  assert.equal(await del(A, `members/${admin}`), 403);
  assert.equal(await del(A, `members/${s}`), 200);
  assert.equal((await write(S, `studyflow_v1/${s}/subjects/s2`, subject)).status, 403);
  assert.equal(await get(S, `studyflow_v1/${s}/subjects/s1`), 403);
  // ...and can't come back on the used code.
  assert.equal((await redeem(s, code, 1)).status, 403);
  assert.equal((await redeem(s, code, 2)).status, 403);

  // An admin removed from the admins list (by the script) loses admin powers.
  assert.equal(await del(ADMIN, `admins/${admin}`), 200);
  assert.equal((await makeInvite(A, generateCode(), { uid: admin })).status, 403);
  assert.equal(await list(A, 'members'), 403);
});
