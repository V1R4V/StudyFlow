import test from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryLimiter, createUpstashLimiter } from '../server/agent/rateLimit.js';

test('memory limiter counts per user and per window', async () => {
  let t = 0;
  const limiter = createMemoryLimiter({ limits: [{ name: 'm', windowSeconds: 60, max: 2 }], now: () => t });
  assert.equal((await limiter.hit('a')).allowed, true);
  assert.equal((await limiter.hit('a')).allowed, true);
  assert.equal((await limiter.hit('a')).allowed, false);
  assert.equal((await limiter.hit('b')).allowed, true, 'another user has their own budget');
  t = 61_000;
  assert.equal((await limiter.hit('a')).allowed, true, 'new window');
});

test('Upstash limiter reads counts and throws when the store misbehaves', async () => {
  const sent = [];
  const fetchImpl = async (url, init) => {
    sent.push({ url, init });
    return { ok: true, json: async () => [{ result: 21 }, { result: 1 }, { result: 21 }, { result: 1 }] };
  };
  const limiter = createUpstashLimiter({ url: 'https://redis.example/', token: 't', fetchImpl, now: () => 0 });
  const res = await limiter.hit('uid-me');
  assert.equal(res.allowed, false);
  assert.equal(sent[0].url, 'https://redis.example/pipeline');

  const broken = createUpstashLimiter({ url: 'https://redis.example', token: 't', fetchImpl: async () => ({ ok: false, status: 500 }) });
  await assert.rejects(broken.hit('uid-me'));
  const empty = createUpstashLimiter({ url: 'https://redis.example', token: 't', fetchImpl: async () => ({ ok: true, json: async () => [] }) });
  await assert.rejects(empty.hit('uid-me'));
});
