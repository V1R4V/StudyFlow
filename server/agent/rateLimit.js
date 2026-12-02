// Per-user rate limits for agent requests.
//
// With UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN set (Vercel's
// Upstash/KV integration provides these), counts are shared across every
// serverless instance. Without them we fall back to an in-memory window,
// which only limits within one warm instance; fine for one allowlisted user,
// not enough once the feature is open to everyone.

export const DEFAULT_LIMITS = Object.freeze([
  { name: 'minute', windowSeconds: 60, max: 20 },
  { name: 'day', windowSeconds: 86_400, max: 400 },
]);

export function createMemoryLimiter({ limits = DEFAULT_LIMITS, now = () => Date.now() } = {}) {
  const buckets = new Map();
  return {
    kind: 'memory',
    async hit(key) {
      const t = now();
      for (const limit of limits) {
        const windowStart = Math.floor(t / 1000 / limit.windowSeconds);
        const bucketKey = `${limit.name}:${key}:${windowStart}`;
        const count = (buckets.get(bucketKey) || 0) + 1;
        buckets.set(bucketKey, count);
        if (count > limit.max) {
          return { allowed: false, retryAfterSeconds: limit.windowSeconds - Math.floor((t / 1000) % limit.windowSeconds) };
        }
      }
      if (buckets.size > 10_000) buckets.clear();
      return { allowed: true };
    },
  };
}

export function createUpstashLimiter({ url, token, limits = DEFAULT_LIMITS, fetchImpl = fetch, now = () => Date.now() }) {
  const base = url.replace(/\/+$/, '');
  return {
    kind: 'upstash',
    async hit(key) {
      const t = now();
      const commands = [];
      for (const limit of limits) {
        const windowStart = Math.floor(t / 1000 / limit.windowSeconds);
        const redisKey = `sf-agent:${limit.name}:${key}:${windowStart}`;
        commands.push(['INCR', redisKey], ['EXPIRE', redisKey, String(limit.windowSeconds + 5)]);
      }
      const res = await fetchImpl(`${base}/pipeline`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(commands),
      });
      if (!res.ok) throw new Error(`Rate limit store error ${res.status}`);
      const results = await res.json();
      for (let i = 0; i < limits.length; i += 1) {
        const count = Number(results[i * 2]?.result);
        if (!Number.isFinite(count)) throw new Error('Rate limit store returned no count');
        if (count > limits[i].max) {
          return { allowed: false, retryAfterSeconds: limits[i].windowSeconds - Math.floor((t / 1000) % limits[i].windowSeconds) };
        }
      }
      return { allowed: true };
    },
  };
}

export function createLimiterFromEnv(env) {
  if (env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN) {
    return createUpstashLimiter({ url: env.UPSTASH_REDIS_REST_URL, token: env.UPSTASH_REDIS_REST_TOKEN });
  }
  return createMemoryLimiter();
}
