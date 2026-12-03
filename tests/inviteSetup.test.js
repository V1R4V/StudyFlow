import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, makeCode, check } from '../scripts/invites.mjs';
import { hashCode } from '../src/invites/code.js';

// The setup script against local Auth and Firestore emulators, never a live project:
//   firebase emulators:exec --only firestore,auth --project demo-studyflow-setup "npm test"
const fsHost = process.env.FIRESTORE_EMULATOR_HOST;
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST;
const project = 'demo-studyflow-setup';

async function signUp(email) {
  const res = await fetch(`http://${authHost}/identitytoolkit.googleapis.com/v1/projects/${project}/accounts`, {
    method: 'POST', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: 'correct-horse-battery' }),
  });
  const body = await res.json();
  assert.equal(res.status, 200, JSON.stringify(body));
  return body.localId;
}

const read = async path => (await fetch(`http://${fsHost}/v1/projects/${project}/databases/(default)/documents/${path}`, { headers: { Authorization: 'Bearer owner' } }));

test('setup makes every existing account a member and the named one an admin', { skip: !fsHost || !authHost }, async () => {
  const base = { project, token: 'owner' };
  const owner = await signUp('owner@example.com');
  const friend = await signUp('friend@example.com');

  await assert.rejects(setup({ ...base, adminEmail: 'nobody@example.com' }), /No account with that admin email/);
  const dry = await setup({ ...base, adminEmail: 'OWNER@example.com', dryRun: true });
  assert.deepEqual({ ...dry }, { accounts: 2, created: 0, existed: 0, admins: 1, dryRun: true });
  assert.equal((await read(`members/${owner}`)).status, 404);

  const first = await setup({ ...base, adminEmail: 'OWNER@example.com' });
  assert.equal(first.created, 2);
  assert.equal((await read(`members/${owner}`)).status, 200);
  assert.equal((await read(`members/${friend}`)).status, 200);
  assert.equal((await read(`admins/${owner}`)).status, 200);
  assert.equal((await read(`admins/${friend}`)).status, 404);

  // Running again changes nothing and loses nothing.
  const again = await setup({ ...base, adminEmail: 'owner@example.com' });
  assert.equal(again.created, 0);
  assert.equal(again.existed, 2);

  // An account made after setup has no access until it redeems a code.
  await signUp('stranger@example.com');
  const counts = await check(base);
  assert.deepEqual(counts, { accounts: 3, withoutAccess: 1, members: 2, admins: 1, codes: 0 });

  const code = await makeCode({ ...base, label: 'Priya', uses: 2, days: 7 });
  const doc = await (await read(`invites/${await hashCode(code)}`)).json();
  assert.equal(doc.fields.maxUses.integerValue, '2');
  assert.equal(doc.fields.revoked.booleanValue, false);
  assert.ok(!JSON.stringify(doc).includes(code), 'the plain code is never stored');
});
