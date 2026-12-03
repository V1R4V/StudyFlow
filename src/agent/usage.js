// Token use, cost and time for the Agent page: per reply, per chat and per
// day. The worker stores what the model CLI reported on each job; this reads
// it back. Pure code.

const num = value => (typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 0);

// A job's stored usage, or null when the worker recorded none.
export function readUsage(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const usage = {
    input: num(raw.inputTokens),
    cacheRead: num(raw.cacheReadTokens),
    cacheWrite: num(raw.cacheWriteTokens),
    output: num(raw.outputTokens),
    costUsd: num(raw.costUsd),
    durationMs: num(raw.durationMs),
    contextWindow: num(raw.contextWindow),
  };
  return Object.values(usage).some(Boolean) ? usage : null;
}

// Everything the model read for one request: new text plus cached history.
export const promptTokens = usage => usage.input + usage.cacheRead + usage.cacheWrite;

const trim = text => text.replace(/\.0(?=[kM]$)/, '');
export function formatTokens(n) {
  if (n < 1000) return String(Math.round(n));
  if (n < 1_000_000) return trim(`${(n / 1000).toFixed(n < 10_000 ? 1 : 0)}k`);
  return trim(`${(n / 1_000_000).toFixed(1)}M`);
}

export function formatCost(usd) {
  if (!usd) return '';
  return usd < 0.01 ? '<$0.01' : `$${usd.toFixed(2)}`;
}

export function formatDuration(ms) {
  const s = Math.max(1, Math.round(ms / 1000));
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`;
}

// How full the chat's context is: the latest answered request's prompt and
// answer, which the next request carries forward. jobs: oldest first.
export function chatContext(jobs) {
  for (let i = jobs.length - 1; i >= 0; i -= 1) {
    const usage = readUsage(jobs[i].usage);
    if (usage && promptTokens(usage)) {
      const used = promptTokens(usage) + usage.output;
      return { used, window: usage.contextWindow, share: usage.contextWindow ? Math.min(1, used / usage.contextWindow) : null };
    }
  }
  return null;
}

// Requests sent since startMs among the jobs on the page, with their tokens and cost.
export function dayTotals(jobs, startMs) {
  let requests = 0;
  let tokens = 0;
  let costUsd = 0;
  for (const job of jobs) {
    const created = typeof job.createdAt?.toMillis === 'function' ? job.createdAt.toMillis() : Date.now();
    if (created < startMs) continue;
    requests += 1;
    const usage = readUsage(job.usage);
    if (usage) { tokens += promptTokens(usage) + usage.output; costUsd += usage.costUsd; }
  }
  return { requests, tokens, costUsd };
}
