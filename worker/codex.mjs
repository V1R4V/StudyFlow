// Run Codex without user configuration or tools, in an empty temporary directory.
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { proposalSchema } from '../src/agent/toolSchemas.js';
import { SYSTEM_PROMPT } from './prompt.mjs';
import { childEnv, TIMEOUT_MS } from './claude.mjs';

export function codexArgs({ model, schemaPath, outputPath }) {
  if (!/^gpt-[a-z0-9.-]{1,48}$/.test(model)) throw new Error('Invalid Codex model.');
  return ['exec', '--ignore-user-config', '--ephemeral', '--skip-git-repo-check',
    '--sandbox', 'read-only', '--disable', 'shell_tool', '--disable', 'unified_exec',
    '--disable', 'apps', '--disable', 'plugins', '--disable', 'view_image', '--disable', 'browser_use', '--disable', 'computer_use', '-c', 'web_search="disabled"',
    '--model', model, '--output-schema', schemaPath, '--output-last-message', outputPath, '--json', '-'];
}

export function parseCodexOutput(text) {
  try {
    const value = JSON.parse(text);
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      if (Array.isArray(value.actions)) for (const action of value.actions) {
        if (action?.input && typeof action.input === 'object') for (const key of Object.keys(action.input)) if (action.input[key] === null) delete action.input[key];
      }
      return value;
    }
  } catch { /* handled below */ }
  throw new Error('Codex returned an unreadable response. Try again.');
}

// Token counts from Codex's JSON event stream: the last event that carries
// usage (turn.completed). Codex reports no cost; the context size comes from
// its local model list (contextWindow).
export function codexUsage(events, contextWindow = 0) {
  let found = null;
  for (const line of String(events || '').split('\n')) {
    let event;
    try { event = JSON.parse(line); } catch { continue; }
    const u = event?.usage;
    if (u && typeof u === 'object' && Number.isFinite(u.input_tokens)) found = u;
  }
  if (!found) return null;
  const cached = Math.max(0, Math.round(Number(found.cached_input_tokens) || 0));
  return {
    inputTokens: Math.max(0, Math.round(found.input_tokens) - cached),
    cacheReadTokens: cached,
    cacheWriteTokens: 0,
    outputTokens: Math.max(0, Math.round(Number(found.output_tokens) || 0)),
    costUsd: 0,
    contextWindow: Number.isFinite(contextWindow) && contextWindow > 0 ? contextWindow : 0,
  };
}

// The model's context window from Codex's own model cache, or 0 when unknown.
export async function codexContextWindow(model, env = process.env) {
  try {
    const cache = JSON.parse(await readFile(join(env.CODEX_HOME || join(homedir(), '.codex'), 'models_cache.json'), 'utf8'));
    const found = cache?.models?.find(m => m?.slug === model);
    return Number.isFinite(found?.context_window) ? found.context_window : 0;
  } catch { return 0; }
}

export function codexSchema() {
  const schema = proposalSchema();
  for (const variant of schema.properties.actions.items.anyOf) {
    const input = variant.properties.input;
    const required = new Set(input.required);
    for (const [key, field] of Object.entries(input.properties)) {
      if (!required.has(key)) input.properties[key] = { anyOf: [field, { type: 'null' }] };
    }
    input.required = Object.keys(input.properties);
  }
  return schema;
}

export async function runCodex(prompt, { model, env = process.env, timeoutMs = TIMEOUT_MS, signal } = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'studyflow-codex-'));
  const schemaPath = join(dir, 'schema.json');
  const outputPath = join(dir, 'answer.json');
  try {
    await writeFile(schemaPath, JSON.stringify(codexSchema()));
    const args = codexArgs({ model, schemaPath, outputPath });
    let events = '';
    await new Promise((resolve, reject) => {
      const child = spawn(env.STUDYFLOW_CODEX_BIN || 'codex', args, { cwd: dir, env: { ...childEnv(env), ...(env.CODEX_HOME ? { CODEX_HOME: env.CODEX_HOME } : {}) }, stdio: ['pipe', 'pipe', 'pipe'] });
      let diagnostic = '';
      child.stdout.on('data', chunk => { events = (events + chunk).slice(-200_000); });
      let done = false;
      const finish = error => { if (done) return; done = true; clearTimeout(timer); error ? reject(error) : resolve(); };
      const halt = message => { child.kill('SIGTERM'); setTimeout(() => child.kill('SIGKILL'), 10000).unref(); finish(new Error(message)); };
      const timer = setTimeout(() => halt('Codex took too long. Try a smaller request.'), timeoutMs);
      if (signal?.aborted) halt('Stopped.');
      signal?.addEventListener('abort', () => halt('Stopped.'), { once: true });
      child.stderr.on('data', chunk => { diagnostic = (diagnostic + chunk).slice(-16000); });
      child.on('error', error => finish(new Error(error.code === 'ENOENT' ? 'Codex was not found on your Mac. Install Codex or set STUDYFLOW_CODEX_BIN.' : 'Codex could not start on your Mac.')));
      child.on('close', code => {
        if (code === 0) return finish();
        const message = /log.?in|sign.?in|unauthori|authenticat|credentials/i.test(diagnostic) ? 'Codex sign-in needs attention on your Mac. Run codex login.'
          : /usage limit|rate limit|too many requests/i.test(diagnostic) ? 'Codex usage limit reached. Pick another model or try again later.'
          : /model.*(not found|not available|unsupported|access)/i.test(diagnostic) ? 'This Codex model is not available to your account.'
          : 'Codex could not finish. Check that Codex is up to date and signed in on your Mac.';
        finish(new Error(message));
      });
      child.stdin.on('error', () => {});
      child.stdin.end(`${SYSTEM_PROMPT}\n\nStudent data:\n${prompt}`);
    });
    return { proposal: parseCodexOutput(await readFile(outputPath, 'utf8')), model, usage: codexUsage(events, await codexContextWindow(model, env)) };
  } finally { await rm(dir, { recursive: true, force: true }); }
}
