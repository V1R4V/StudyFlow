// Runs Claude Code headless on the owner's Mac, signed in with their own
// Claude account (no API key). Claude gets no tools, no MCP servers, no
// plugins, hooks, skills or settings files and an empty working directory, so
// all it can do is read the prompt and answer in the proposal schema.
import { spawn as nodeSpawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { proposalSchema } from '../src/agent/toolSchemas.js';
import { SYSTEM_PROMPT } from './prompt.mjs';

export const TIMEOUT_MS = 180_000;
const MAX_OUTPUT_CHARS = 2_000_000;
const MODEL_PATTERN = /^[A-Za-z0-9._[\]-]{1,64}$/;

// Only what the CLI needs to find its own sign-in. ANTHROPIC_API_KEY and
// friends are left out on purpose, so a key in the shell never takes over
// from the Claude subscription login.
const ENV_ALLOWLIST = ['PATH', 'HOME', 'USER', 'LOGNAME', 'SHELL', 'LANG', 'LC_ALL', 'LC_CTYPE', 'TMPDIR', 'CLAUDE_CONFIG_DIR'];

export function childEnv(env = process.env) {
  const out = {};
  for (const key of ENV_ALLOWLIST) if (typeof env[key] === 'string') out[key] = env[key];
  return out;
}

const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'];

export function claudeArgs({ model, effort } = {}) {
  const args = [
    '--print',
    '--output-format', 'json',
    '--safe-mode', // no CLAUDE.md, skills, plugins, hooks, MCP servers or custom agents
    '--restricted', // ignore user, project and local settings files
    '--tools', '', // no built-in tools at all
    '--strict-mcp-config', '--mcp-config', '{"mcpServers":{}}',
    '--disable-slash-commands',
    '--no-session-persistence',
    '--permission-prompts', 'none',
    '--system-prompt', SYSTEM_PROMPT,
    '--json-schema', JSON.stringify(proposalSchema()),
  ];
  if (model) {
    if (!MODEL_PATTERN.test(model)) throw new Error('STUDYFLOW_CLAUDE_MODEL has an unexpected format.');
    args.push('--model', model);
  }
  if (effort) {
    if (!EFFORTS.includes(effort)) throw new Error('STUDYFLOW_CLAUDE_EFFORT must be low, medium, high, xhigh or max.');
    args.push('--effort', effort);
  }
  return args;
}

// A friendly message for the Agent page. Never includes the CLI's own text,
// which could hold account details.
export function explainFailure(diagnostic) {
  const text = String(diagnostic || '');
  if (/usage limit|rate limit|too many requests|overloaded|usage credits|out of (?:extra )?usage/i.test(text)) return 'Claude usage limit reached for this model. Pick another model or try again later.';
  if (/not logged in|log ?in|sign ?in|unauthori[sz]ed|authenticat|oauth|credential/i.test(text)) return 'Claude sign-in needs attention on your Mac. Run claude there and sign in.';
  if (/unknown option|unexpected argument|error: option/i.test(text)) return 'Update Claude Code on your Mac (claude update), then try again.';
  if (/model/i.test(text) && /not found|not available|invalid|access/i.test(text)) return 'That Claude model is not available to your account.';
  return 'Claude could not finish the request. Try again.';
}

function stripFence(text) {
  const match = /^\s*```(?:json)?\s*([\s\S]*?)\s*```\s*$/.exec(text);
  return match ? match[1] : text;
}

// The CLI prints one JSON result. Returns the raw proposal object (still
// untrusted: the caller hardens it).
export function parseClaudeOutput(stdout) {
  let result;
  try { result = JSON.parse(stdout); } catch { throw new Error('Claude returned an unreadable response. Try again.'); }
  if (!result || typeof result !== 'object') throw new Error('Claude returned an unreadable response. Try again.');
  if (result.is_error || (result.subtype && result.subtype !== 'success')) {
    throw new Error(explainFailure(`${result.result ?? ''} ${result.subtype ?? ''} ${result.api_error_status ?? ''}`));
  }
  if (result.structured_output && typeof result.structured_output === 'object') return result.structured_output;
  if (typeof result.result === 'string') {
    try { return JSON.parse(stripFence(result.result)); } catch { /* fall through */ }
  }
  throw new Error('Claude returned an unreadable response. Try again.');
}

// The model that answered, from the CLI's per-model usage ('' if it isn't there).
export function modelOf(stdout) {
  try {
    return Object.keys(JSON.parse(stdout).modelUsage || {}).find(id => MODEL_PATTERN.test(id)) || '';
  } catch { return ''; }
}

const count = value => (Number.isFinite(Number(value)) && Number(value) > 0 ? Math.round(Number(value)) : 0);

// Tokens, cost and context size the CLI reported, summed over every model it
// used (null if it reported none). Cost is what the same run would cost on the
// API; a Claude plan covers it.
export function usageOf(stdout) {
  let result;
  try { result = JSON.parse(stdout); } catch { return null; }
  const models = Object.values(result?.modelUsage || {}).filter(m => m && typeof m === 'object');
  const raw = result?.usage || {};
  const sum = (key, fallback) => (models.length ? models.reduce((n, m) => n + count(m[key]), 0) : count(raw[fallback]));
  const usage = {
    inputTokens: sum('inputTokens', 'input_tokens'),
    cacheReadTokens: sum('cacheReadInputTokens', 'cache_read_input_tokens'),
    cacheWriteTokens: sum('cacheCreationInputTokens', 'cache_creation_input_tokens'),
    outputTokens: sum('outputTokens', 'output_tokens'),
    costUsd: Math.round((Number(result?.total_cost_usd) || 0) * 1e6) / 1e6,
    contextWindow: Math.max(0, ...models.map(m => count(m.contextWindow))),
  };
  return Object.values(usage).some(Boolean) ? usage : null;
}

// Returns { proposal, model, usage }: the (still untrusted) proposal, the
// model id and what the run used. signal: aborting it stops Claude (Stop on the page).
export async function runClaude(prompt, { spawn = nodeSpawn, env = process.env, model = env.STUDYFLOW_CLAUDE_MODEL, effort = env.STUDYFLOW_CLAUDE_EFFORT, timeoutMs = TIMEOUT_MS, signal } = {}) {
  const args = claudeArgs({ model, effort });
  const dir = await mkdtemp(join(tmpdir(), 'studyflow-agent-'));
  try {
    const stdout = await new Promise((resolve, reject) => {
      const child = spawn(env.STUDYFLOW_CLAUDE_BIN || 'claude', args, { cwd: dir, env: childEnv(env), stdio: ['pipe', 'pipe', 'pipe'] });
      let output = '';
      let diagnostic = '';
      let settled = false;
      const finish = (fn, value) => { if (!settled) { settled = true; clearTimeout(timer); fn(value); } };
      // SIGKILL if Claude ignores SIGTERM, so a stuck run can't hold the worker.
      const stop = reason => {
        child.kill('SIGTERM');
        setTimeout(() => child.kill('SIGKILL'), 10_000).unref?.();
        finish(reject, new Error(reason));
      };
      const timer = setTimeout(() => stop('Claude took too long. Try a smaller request.'), timeoutMs);
      if (signal?.aborted) stop('Stopped.');
      signal?.addEventListener('abort', () => stop('Stopped.'), { once: true });
      child.stdout.on('data', chunk => { output += chunk; if (output.length > MAX_OUTPUT_CHARS) stop('Claude returned too much text. Try again.'); });
      child.stderr.on('data', chunk => { diagnostic = (diagnostic + chunk).slice(-16_000); });
      child.on('error', err => finish(reject, new Error(err?.code === 'ENOENT'
        ? 'Claude Code was not found on your Mac. Install it and check STUDYFLOW_CLAUDE_BIN or PATH.'
        : 'Claude could not be started on your Mac.')));
      child.on('close', code => {
        if (code === 0) finish(resolve, output);
        else {
          // The JSON result explains most failures better than stderr does.
          let detail = diagnostic;
          try { const r = JSON.parse(output); detail = `${r.result ?? ''} ${diagnostic}`; } catch { /* not JSON */ }
          finish(reject, new Error(explainFailure(detail)));
        }
      });
      child.stdin.on('error', () => {});
      child.stdin.end(prompt);
    });
    return { proposal: parseClaudeOutput(stdout), model: modelOf(stdout), usage: usageOf(stdout) };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
