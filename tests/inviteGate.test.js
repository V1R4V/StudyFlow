import test from 'node:test';
import assert from 'node:assert/strict';
import { canUseCloud, initialMembership, needsInvite, nextMembership, redeemMessage, rememberMembership } from '../src/invites/gate.js';

function memStore() {
  const m = new Map();
  return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) };
}

test('only members (or a database without the gate yet) reach cloud data', () => {
  assert.equal(canUseCloud('u', 'member'), true);
  assert.equal(canUseCloud('u', 'open'), true);
  for (const s of ['not-member', 'checking', 'error', 'none']) assert.equal(canUseCloud('u', s), false, s);
  assert.equal(canUseCloud(null, 'member'), false);
});

test('a signed-in account without an invite is sent to the invite screen; guests are not', () => {
  assert.equal(needsInvite({ uid: 'u' }, 'not-member'), true);
  assert.equal(needsInvite({ uid: 'u' }, 'error'), true);
  assert.equal(needsInvite({ uid: 'u' }, 'member'), false);
  assert.equal(needsInvite({ uid: 'u' }, 'open'), false);
  assert.equal(needsInvite({ uid: 'u' }, 'checking'), false);
  assert.equal(needsInvite(null, 'not-member'), false);
});

test('a known member starts in without a flash of the gate; anyone else waits', () => {
  const store = memStore();
  assert.equal(initialMembership(null, store), 'none');
  assert.equal(initialMembership('u', store), 'checking');
  rememberMembership('u', 'member', store);
  assert.equal(initialMembership('u', store), 'member');
  assert.equal(initialMembership('v', store), 'checking');
  rememberMembership('u', 'not-member', store);
  assert.equal(initialMembership('u', store), 'checking');
  // A broken store never throws.
  const broken = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); }, removeItem() { throw new Error('x'); } };
  assert.equal(initialMembership('u', broken), 'checking');
  rememberMembership('u', 'member', broken);
});

test('a network error never locks out a member, and never lets in a non-member', () => {
  assert.equal(nextMembership('member', 'error'), 'member');
  assert.equal(nextMembership('open', 'error'), 'open');
  assert.equal(nextMembership('checking', 'error'), 'error');
  assert.equal(nextMembership('not-member', 'error'), 'error');
  assert.equal(nextMembership('member', 'not-member'), 'not-member');
  assert.equal(nextMembership('checking', 'member'), 'member');
});

test('every failure has a plain message', () => {
  for (const r of ['format', 'unknown', 'revoked', 'expired', 'used', 'failed', undefined]) {
    assert.ok(redeemMessage(r).length > 10, String(r));
  }
});
