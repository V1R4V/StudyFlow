// Vercel serverless function for the StudyFlow agent. All the logic lives in
// server/agent/handler.js; this file only wires real dependencies.
import { handleAgentRequest } from '../server/agent/handler.js';
import { verifyFirebaseIdToken } from '../server/agent/auth.js';
import { readAccessConfig } from '../server/agent/access.js';
import { createLimiterFromEnv } from '../server/agent/rateLimit.js';
import { callClaude } from '../server/agent/claude.js';

export const config = { maxDuration: 60 };

const env = process.env;
const projectId = env.FIREBASE_PROJECT_ID || env.VITE_FIREBASE_PROJECT_ID;
const limiter = createLimiterFromEnv(env);
const allowedOrigins = new Set(
  String(env.AGENT_ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean)
);

function log(entry) {
  console.log(JSON.stringify({ ts: new Date().toISOString(), ...entry }));
}

export default async function handler(req, res) {
  let result;
  try {
    // Vercel parses JSON lazily and throws on a malformed body.
    let body;
    try {
      body = req.method === 'POST' ? req.body : undefined;
    } catch {
      body = null;
    }
    result = await handleAgentRequest(
      { method: req.method, headers: req.headers, body },
      {
        env,
        verifyToken: token => verifyFirebaseIdToken(token, { projectId }),
        accessConfig: readAccessConfig(env),
        limiter,
        callClaude,
        log,
        allowedOrigins,
      }
    );
  } catch (err) {
    log({ evt: 'agent_unhandled', message: String(err?.message || err).slice(0, 200) });
    result = { status: 500, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: { error: 'Something went wrong' } };
  }
  for (const [key, value] of Object.entries(result.headers)) res.setHeader(key, value);
  res.status(result.status).send(JSON.stringify(result.body));
}
