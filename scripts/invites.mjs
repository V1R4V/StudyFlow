#!/usr/bin/env node
// Invite gate setup and codes, run on your own computer with your own Google
// login (the one that owns the Firebase project). This talks to Firebase as
// you, so it is not limited by the Firestore rules.
//
//   node scripts/invites.mjs setup --project <id> --account <google> --admin-email <email> [--dry-run]
//       Run once BEFORE deploying the new firestore.rules. Every account
//       that exists today becomes a member (so nobody already using
//       StudyFlow is locked out) and the account with --admin-email becomes
//       the admin who can make codes in Settings. Safe to run again.
//
//   node scripts/invites.mjs make --project <id> --account <google> [--label Priya] [--uses 1] [--days 14]
//       Makes one invite code without opening the app. Prints it once.
//
//   node scripts/invites.mjs check --project <id> --account <google>
//       Counts accounts, members and codes, and how many accounts have no access.
import { pathToFileURL } from 'node:url';
import { gcloudToken } from '../worker/gcloud.mjs';
import { generateCode, hashCode, formatCode, MAX_USES } from '../src/invites/code.js';

// Emulator hosts are honoured only for local tests.
export function endpoints(project, env = process.env) {
  const fs = env.FIRESTORE_EMULATOR_HOST;
  const au = env.FIREBASE_AUTH_EMULATOR_HOST;
  return {
    firestore: `${fs ? `http://${fs}` : 'https://firestore.googleapis.com'}/v1/projects/${project}/databases/(default)/documents`,
    auth: `${au ? `http://${au}/identitytoolkit.googleapis.com` : 'https://identitytoolkit.googleapis.com'}/v1/projects/${project}`,
    emulated: !!(fs || au),
  };
}

function headers(token, project) {
  return { Authorization: `Bearer ${token}`, 'x-goog-user-project': project, 'Content-Type': 'application/json' };
}

async function failed(res, what) {
  let detail = '';
  try { detail = (await res.json())?.error?.status ?? ''; } catch { /* no body */ }
  return new Error(`${what} failed: HTTP ${res.status}${detail ? ` ${detail}` : ''}`);
}

// Every account in Firebase Auth: [{ uid, email }].
export async function listAccounts({ project, token, fetchImpl = fetch, env }) {
  const { auth } = endpoints(project, env);
  const out = [];
  let pageToken = '';
  do {
    const url = `${auth}/accounts:batchGet?maxResults=1000${pageToken ? `&nextPageToken=${encodeURIComponent(pageToken)}` : ''}`;
    const res = await fetchImpl(url, { headers: headers(token, project) });
    if (!res.ok) throw await failed(res, 'Listing accounts');
    const body = await res.json();
    for (const u of body.users ?? []) out.push({ uid: u.localId, email: (u.email ?? '').toLowerCase() });
    pageToken = body.nextPageToken ?? '';
  } while (pageToken);
  return out;
}

// Creates a document only if it isn't there. Returns 'created' or 'exists'.
async function createOnce({ project, token, fetchImpl, env }, collection, id, fields) {
  const { firestore } = endpoints(project, env);
  const res = await fetchImpl(`${firestore}/${collection}?documentId=${encodeURIComponent(id)}`, {
    method: 'POST', headers: headers(token, project), body: JSON.stringify({ fields }),
  });
  if (res.status === 409) return 'exists';
  if (!res.ok) throw await failed(res, `Writing ${collection}`);
  return 'created';
}

async function countDocs({ project, token, fetchImpl, env }, collection) {
  const { firestore } = endpoints(project, env);
  let n = 0;
  let pageToken = '';
  do {
    const url = `${firestore}/${collection}?pageSize=300&mask.fieldPaths=__name__${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ''}`;
    const res = await fetchImpl(url, { headers: headers(token, project) });
    if (!res.ok) throw await failed(res, `Reading ${collection}`);
    const body = await res.json();
    n += (body.documents ?? []).length;
    pageToken = body.nextPageToken ?? '';
  } while (pageToken);
  return n;
}

const now = () => ({ timestampValue: new Date().toISOString() });

export async function setup({ project, token, adminEmail, dryRun = false, fetchImpl = fetch, env }) {
  const ctx = { project, token, fetchImpl, env };
  const accounts = await listAccounts(ctx);
  const want = String(adminEmail ?? '').trim().toLowerCase();
  const admins = want ? accounts.filter(a => a.email === want) : [];
  if (want && admins.length === 0) {
    throw new Error('No account with that admin email. Sign in to StudyFlow with it once, then run setup again.');
  }
  const result = { accounts: accounts.length, created: 0, existed: 0, admins: admins.length, dryRun };
  if (dryRun) return result;
  for (const { uid } of accounts) {
    const r = await createOnce(ctx, 'members', uid, { via: { stringValue: 'grandfathered' }, joinedAt: now() });
    if (r === 'created') result.created += 1; else result.existed += 1;
  }
  for (const { uid } of admins) {
    await createOnce(ctx, 'admins', uid, { createdAt: now() });
  }
  return result;
}

export async function makeCode({ project, token, label = '', uses = 1, days = 14, fetchImpl = fetch, env }) {
  const code = generateCode();
  const maxUses = Math.max(1, Math.min(MAX_USES, Math.floor(Number(uses) || 1)));
  const d = Math.max(0, Math.floor(Number(days) || 0));
  const fields = {
    label: { stringValue: String(label).trim().slice(0, 60) },
    maxUses: { integerValue: String(maxUses) },
    revoked: { booleanValue: false },
    expiresAt: d ? { timestampValue: new Date(Date.now() + d * 86_400_000).toISOString() } : { nullValue: null },
    createdAt: now(),
    createdBy: { stringValue: 'setup-script' },
  };
  await createOnce({ project, token, fetchImpl, env }, 'invites', await hashCode(code), fields);
  return code;
}

export async function check({ project, token, fetchImpl = fetch, env }) {
  const ctx = { project, token, fetchImpl, env };
  const accounts = await listAccounts(ctx);
  const { firestore } = endpoints(project, env);
  let withoutAccess = 0;
  for (const { uid } of accounts) {
    const res = await fetchImpl(`${firestore}/members/${encodeURIComponent(uid)}?mask.fieldPaths=via`, { headers: headers(token, project) });
    if (res.status === 404) withoutAccess += 1;
    else if (!res.ok) throw await failed(res, 'Reading members');
  }
  return {
    accounts: accounts.length,
    withoutAccess,
    members: await countDocs(ctx, 'members'),
    admins: await countDocs(ctx, 'admins'),
    codes: await countDocs(ctx, 'invites'),
  };
}

function args(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--dry-run') out.dryRun = true;
    else if (a.startsWith('--')) { out[a.slice(2)] = argv[i + 1]; i += 1; }
    else out._.push(a);
  }
  return out;
}

async function main() {
  const a = args(process.argv.slice(2));
  const command = a._[0];
  if (!['setup', 'make', 'check'].includes(command) || !a.project || (!a.account && !endpoints(a.project).emulated)) {
    console.log('Usage: node scripts/invites.mjs <setup|make|check> --project <firebase project id> --account <your google account> [options]');
    console.log('See the top of this file for the options.');
    process.exit(1);
  }
  const { emulated } = endpoints(a.project);
  const token = emulated ? 'owner' : await gcloudToken(a.account);
  const base = { project: a.project, token };
  if (command === 'setup') {
    if (!a['admin-email']) throw new Error('setup needs --admin-email (the account that will make codes).');
    const r = await setup({ ...base, adminEmail: a['admin-email'], dryRun: !!a.dryRun });
    console.log(`${r.accounts} accounts found.`);
    if (r.dryRun) console.log('Dry run: nothing written.');
    else console.log(`${r.created} made members now, ${r.existed} already were. Admin set: ${r.admins ? 'yes' : 'no'}.`);
    console.log('Next: firebase deploy --only firestore:rules');
  } else if (command === 'make') {
    const code = await makeCode({ ...base, label: a.label, uses: a.uses, days: a.days ?? 14 });
    console.log(`Invite code (shown once, not stored): ${formatCode(code)}`);
  } else {
    const r = await check(base);
    console.log(`${r.accounts} accounts, ${r.members} members, ${r.admins} admins, ${r.codes} codes. Accounts with no access: ${r.withoutAccess}.`);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch(err => {
    console.error(err.message);
    process.exit(1);
  });
}
