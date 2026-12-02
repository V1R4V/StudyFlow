import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPair, exportJWK, createLocalJWKSet, SignJWT } from 'jose';
import { verifyFirebaseIdToken, bearerToken, AuthError } from '../server/agent/auth.js';

const PROJECT = 'studyflow-test';
const NOW = new Date('2026-12-02T18:00:00Z');
const nowSec = Math.floor(NOW.getTime() / 1000);

const { privateKey, publicKey } = await generateKeyPair('RS256');
const jwk = { ...(await exportJWK(publicKey)), kid: 'k1', alg: 'RS256', use: 'sig' };
const keySet = createLocalJWKSet({ keys: [jwk] });
const other = await generateKeyPair('RS256');

async function sign(overrides = {}, { key = privateKey, alg = 'RS256', kid = 'k1' } = {}) {
  const claims = {
    email: 'Student@Example.com', email_verified: true,
    auth_time: nowSec - 60, firebase: { sign_in_provider: 'google.com' },
    ...overrides.claims,
  };
  let jwt = new SignJWT(claims)
    .setProtectedHeader({ alg, kid })
    .setIssuer(overrides.iss ?? `https://securetoken.google.com/${PROJECT}`)
    .setAudience(overrides.aud ?? PROJECT)
    .setIssuedAt(overrides.iat ?? nowSec - 60)
    .setExpirationTime(overrides.exp ?? nowSec + 3000);
  if (overrides.sub !== null) jwt = jwt.setSubject(overrides.sub ?? 'uid-123');
  return jwt.sign(key);
}

const verify = token => verifyFirebaseIdToken(token, { projectId: PROJECT, keySet, now: NOW });

test('a valid Firebase token yields the uid and a lowercased verified email', async () => {
  const identity = await verify(await sign());
  assert.deepEqual(identity, { uid: 'uid-123', email: 'student@example.com', emailVerified: true, signInProvider: 'google.com' });
});

test('expired, wrong-audience, wrong-issuer and missing-subject tokens are rejected', async () => {
  for (const overrides of [
    { exp: nowSec - 10, iat: nowSec - 4000 },
    { aud: 'someone-elses-project' },
    { iss: 'https://securetoken.google.com/someone-elses-project' },
    { sub: null },
    { claims: { auth_time: nowSec + 600 } },
  ]) {
    await assert.rejects(verify(await sign(overrides)), AuthError, JSON.stringify(overrides));
  }
});

test('a token signed by a key Google did not publish is rejected', async () => {
  await assert.rejects(verify(await sign({}, { key: other.privateKey })), AuthError);
});

test('an unsigned or HS256 token is rejected', async () => {
  const [, payload] = (await sign()).split('.');
  const none = `${Buffer.from(JSON.stringify({ alg: 'none', kid: 'k1' })).toString('base64url')}.${payload}.`;
  await assert.rejects(verify(none), AuthError);
  const hs = await new SignJWT({ sub: 'uid-123' }).setProtectedHeader({ alg: 'HS256', kid: 'k1' })
    .setIssuer(`https://securetoken.google.com/${PROJECT}`).setAudience(PROJECT)
    .setIssuedAt(nowSec - 60).setExpirationTime(nowSec + 3000).sign(new TextEncoder().encode('x'.repeat(32)));
  await assert.rejects(verify(hs), AuthError);
});

test('no project id configured means nobody is verified', async () => {
  await assert.rejects(verifyFirebaseIdToken(await sign(), { keySet, now: NOW }), AuthError);
});

test('bearerToken only accepts a well-formed Bearer JWT', () => {
  assert.equal(bearerToken({ authorization: 'Bearer a.b.c' }), 'a.b.c');
  assert.equal(bearerToken({ authorization: 'Basic a.b.c' }), null);
  assert.equal(bearerToken({ authorization: 'Bearer not a jwt' }), null);
  assert.equal(bearerToken({}), null);
  assert.equal(bearerToken({ authorization: `Bearer ${'a'.repeat(5000)}.b.c` }), null);
});
