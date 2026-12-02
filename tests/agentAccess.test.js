import test from 'node:test';
import assert from 'node:assert/strict';
import { readAccessConfig, isAgentAllowed } from '../server/agent/access.js';

const me = { uid: 'uid-me', email: 'me@example.com', emailVerified: true, signInProvider: 'google.com' };

test('defaults to an allowlist that admits nobody', () => {
  const config = readAccessConfig({});
  assert.equal(config.mode, 'allowlist');
  assert.equal(isAgentAllowed(me, config), false);
});

test('allowlist admits listed uids and verified listed emails only', () => {
  const config = readAccessConfig({ AGENT_ALLOWED_UIDS: 'uid-a, uid-me', AGENT_ALLOWED_EMAILS: 'ME@example.com' });
  assert.equal(isAgentAllowed(me, config), true);
  assert.equal(isAgentAllowed({ ...me, uid: 'uid-other' }, config), true, 'verified email still matches');
  assert.equal(isAgentAllowed({ ...me, uid: 'uid-other', emailVerified: false }, config), false, 'unverified email never matches');
  assert.equal(isAgentAllowed({ ...me, uid: 'uid-other', email: 'you@example.com' }, config), false);
});

test('anonymous users never get access, even when open to all', () => {
  const all = readAccessConfig({ AGENT_ACCESS: 'all' });
  assert.equal(isAgentAllowed(me, all), true);
  assert.equal(isAgentAllowed({ ...me, signInProvider: 'anonymous' }, all), false);
  assert.equal(isAgentAllowed({ ...me, uid: '' }, all), false);
});

test('off, or an unknown mode, turns the agent off for everyone', () => {
  assert.equal(isAgentAllowed(me, readAccessConfig({ AGENT_ACCESS: 'off', AGENT_ALLOWED_UIDS: 'uid-me' })), false);
  assert.equal(isAgentAllowed(me, readAccessConfig({ AGENT_ACCESS: 'everyone', AGENT_ALLOWED_UIDS: 'uid-me' })), false);
});
