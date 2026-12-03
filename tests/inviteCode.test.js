import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  CODE_ALPHABET, CODE_LENGTH, generateCode, normalizeCode, isValidCode, formatCode, hashCode, slotId,
} from '../src/invites/code.js';

test('codes are 20 characters from the 32-letter alphabet with no 0, 1, I or O', () => {
  assert.equal(CODE_ALPHABET.length, 32);
  assert.equal(new Set(CODE_ALPHABET).size, 32);
  for (const c of '01IO') assert.ok(!CODE_ALPHABET.includes(c));
  for (let i = 0; i < 200; i += 1) {
    const code = generateCode();
    assert.equal(code.length, CODE_LENGTH);
    assert.ok(isValidCode(code), code);
  }
});

test('every alphabet letter is reachable and none is favoured', () => {
  const counts = new Map();
  for (let i = 0; i < 2000; i += 1) for (const c of generateCode()) counts.set(c, (counts.get(c) ?? 0) + 1);
  assert.equal(counts.size, 32);
  const expected = (2000 * CODE_LENGTH) / 32;
  for (const n of counts.values()) assert.ok(Math.abs(n - expected) < expected * 0.15, String(n));
});

test('codes do not repeat', () => {
  const seen = new Set();
  for (let i = 0; i < 5000; i += 1) seen.add(generateCode());
  assert.equal(seen.size, 5000);
});

test('typed codes are normalized; malformed ones are rejected', () => {
  const code = 'ABCD2345EFGH6789JKLM';
  assert.equal(normalizeCode(' abcd-2345 efgh-6789-jklm '), code);
  assert.equal(normalizeCode(formatCode(code)), code);
  assert.equal(formatCode(code), 'ABCD-2345-EFGH-6789-JKLM');
  for (const bad of ['', 'ABC', `${code}A`, 'ABCD2345EFGH6789JKL0', 'ABCD2345EFGH6789JKLI', null, 42]) {
    assert.equal(isValidCode(normalizeCode(bad)), false, String(bad));
  }
});

test('the hash matches a plain SHA-256 in lower-case hex, as the rules compute it', async () => {
  const code = generateCode();
  assert.equal(await hashCode(code), createHash('sha256').update(code).digest('hex'));
  assert.match(await hashCode(code), /^[0-9a-f]{64}$/);
  assert.equal(slotId('ab', 3), 'ab-3');
});
