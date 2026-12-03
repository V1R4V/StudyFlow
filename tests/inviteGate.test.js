import test from 'node:test';
import assert from 'node:assert/strict';
import { canUseCloud, gateNotice, gateStep, initialMembership, needsInvite, nextMembership, redeemMessage, rememberMembership } from '../src/invites/gate.js';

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

test('an account the server says is not a member never stays signed in', () => {
  // No code saved before sign-in (or a malformed one): sign straight out.
  assert.equal(gateStep('not-member', ''), 'sign-out');
  assert.equal(gateStep('not-member', null), 'sign-out');
  assert.equal(gateStep('not-member', 'not-a-code'), 'sign-out');
  // A well-formed code saved before sign-in is redeemed first.
  assert.equal(gateStep('not-member', 'ABCD-EFGH-JKLM-NPQR-STUV'), 'redeem');
  // Members, a database without the gate, and anything not yet known are left alone.
  for (const s of ['member', 'open', 'checking', 'none', 'error']) {
    assert.equal(gateStep(s, ''), 'none', s);
    assert.equal(gateStep(s, 'ABCD-EFGH-JKLM-NPQR-STUV'), 'none', s);
  }
});

test('a stale local cache never turns a member away', () => {
  assert.equal(nextMembership('member', 'checking'), 'member');
  assert.equal(nextMembership('open', 'checking'), 'open');
  assert.equal(nextMembership('checking', 'checking'), 'checking');
  assert.equal(nextMembership('none', 'checking'), 'checking');
  const store = memStore();
  rememberMembership('u', 'member', store);
  rememberMembership('u', 'checking', store);
  assert.equal(initialMembership('u', store), 'member');
});

test('the turned-away notice says what to do next', () => {
  assert.match(gateNotice('not-invited'), /invite code/);
  assert.match(gateNotice('used'), /already been used/);
  assert.match(gateNotice('used'), /signed out/);
});
