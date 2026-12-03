// The app's side of the invite gate. The Firestore rules are what actually
// keep people out; this only shows the right screen and makes the writes
// the rules expect.
import {
  collection, deleteDoc, doc, getDoc, getDocs, onSnapshot, runTransaction,
  serverTimestamp, setDoc, Timestamp, updateDoc,
} from 'firebase/firestore';
import { db } from '../services/firebase';
import { generateCode, hashCode, isValidCode, MAX_USES, normalizeCode, slotId } from './code';

const TAKEN = 'slot-taken';

// Calls back with 'member', 'not-member', 'checking', 'open' or 'error'.
// 'open' means the database refused to say: the gate's rules aren't deployed
// yet, so the old rules (no gate) still apply and the app shouldn't lock
// anyone out of a database that would let them in.
export function watchMembership(uid, callback) {
  return onSnapshot(
    doc(db, 'members', uid),
    { includeMetadataChanges: true },
    // Only the server can say someone isn't a member: a missing doc in the
    // local cache just means "not known yet", so a member is never turned
    // away (or signed out) on a stale cache.
    snap => callback(snap.exists() ? 'member' : snap.metadata.fromCache ? 'checking' : 'not-member'),
    err => callback(err?.code === 'permission-denied' ? 'open' : 'error'),
  );
}

export async function checkAdmin(uid) {
  try {
    return (await getDoc(doc(db, 'admins', uid))).exists();
  } catch {
    return false;
  }
}

// Returns { ok: true } or { ok: false, reason } with reason one of
// 'format', 'unknown', 'revoked', 'expired', 'used', 'failed'.
export async function redeemCode(uid, input) {
  const code = normalizeCode(input);
  if (!isValidCode(code)) return { ok: false, reason: 'format' };
  const codeHash = await hashCode(code);

  let invite;
  try {
    invite = await getDoc(doc(db, 'invites', codeHash));
  } catch {
    return { ok: false, reason: 'failed' };
  }
  if (!invite.exists()) return { ok: false, reason: 'unknown' };
  const { revoked, maxUses, expiresAt } = invite.data();
  if (revoked) return { ok: false, reason: 'revoked' };
  if (expiresAt && expiresAt.toMillis() <= Date.now()) return { ok: false, reason: 'expired' };

  const memberRef = doc(db, 'members', uid);
  const limit = Math.min(Number(maxUses) || 0, MAX_USES);
  for (let slot = 1; slot <= limit; slot += 1) {
    const slotRef = doc(db, 'inviteSlots', slotId(codeHash, slot));
    try {
      // The slot is read inside the transaction, so the commit only goes
      // through if it is still free; the rules refuse a taken slot anyway.
      await runTransaction(db, async tx => {
        if ((await tx.get(slotRef)).exists()) throw new Error(TAKEN);
        tx.set(slotRef, { codeHash, slot, uid, createdAt: serverTimestamp() });
        tx.set(memberRef, { codeHash, slot, code, via: 'invite', joinedAt: serverTimestamp() });
      });
    } catch (err) {
      if (err?.message === TAKEN || err?.code === 'permission-denied' || err?.code === 'failed-precondition' || err?.code === 'aborted') continue;
      return { ok: false, reason: 'failed' };
    }
    // Keep only the hash: blank the plain code the rules needed to see.
    try { await updateDoc(memberRef, { code: '' }); } catch { /* harmless if it stays */ }
    return { ok: true };
  }
  return { ok: false, reason: 'used' };
}

// ── Admin ──────────────────────────────────────────────────────────────────

// Makes a code and returns it. Only its hash is saved, so this is the one
// time the code can be seen.
export async function createInvite(uid, { label = '', maxUses = 1, expiresInDays = 0 } = {}) {
  const code = generateCode();
  const codeHash = await hashCode(code);
  const uses = Math.max(1, Math.min(MAX_USES, Math.floor(Number(maxUses) || 1)));
  const days = Math.max(0, Math.floor(Number(expiresInDays) || 0));
  await setDoc(doc(db, 'invites', codeHash), {
    label: String(label).trim().slice(0, 60),
    maxUses: uses,
    revoked: false,
    expiresAt: days ? Timestamp.fromMillis(Date.now() + days * 86_400_000) : null,
    createdAt: serverTimestamp(),
    createdBy: uid,
  });
  return code;
}

export async function listInvites() {
  const [invites, slots, members] = await Promise.all([
    getDocs(collection(db, 'invites')),
    getDocs(collection(db, 'inviteSlots')),
    getDocs(collection(db, 'members')),
  ]);
  const used = new Map();
  for (const s of slots.docs) {
    const { codeHash } = s.data();
    used.set(codeHash, (used.get(codeHash) ?? 0) + 1);
  }
  const labels = new Map(invites.docs.map(d => [d.id, d.data().label]));
  return {
    invites: invites.docs
      .map(d => ({ id: d.id, ...d.data(), used: used.get(d.id) ?? 0 }))
      .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)),
    members: members.docs
      .map(d => {
        const data = d.data();
        return { uid: d.id, via: data.via, joinedAt: data.joinedAt ?? null, label: labels.get(data.codeHash) ?? '' };
      })
      .sort((a, b) => (b.joinedAt?.toMillis?.() ?? 0) - (a.joinedAt?.toMillis?.() ?? 0)),
  };
}

export function revokeInvite(codeHash) {
  return updateDoc(doc(db, 'invites', codeHash), { revoked: true });
}

export function removeMember(uid) {
  return deleteDoc(doc(db, 'members', uid));
}
