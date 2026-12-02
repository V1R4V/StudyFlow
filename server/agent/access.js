// Who may use the agent. This is the feature flag: today it's an allowlist;
// opening it to every signed-in user later is AGENT_ACCESS=all, not a rewrite,
// because every tool is already scoped to the caller's own data.
//
//   AGENT_ACCESS          "allowlist" (default) | "all" | "off"
//   AGENT_ALLOWED_UIDS    comma-separated Firebase uids (preferred)
//   AGENT_ALLOWED_EMAILS  comma-separated emails; only matches a verified email
//
// The allowlist lives in env vars, not code, because the repo is public.

function parseList(value) {
  return String(value || '')
    .split(',')
    .map(item => item.trim())
    .filter(Boolean);
}

export function readAccessConfig(env) {
  const mode = String(env.AGENT_ACCESS || 'allowlist').trim().toLowerCase();
  return {
    mode: ['allowlist', 'all', 'off'].includes(mode) ? mode : 'off',
    uids: new Set(parseList(env.AGENT_ALLOWED_UIDS)),
    emails: new Set(parseList(env.AGENT_ALLOWED_EMAILS).map(email => email.toLowerCase())),
  };
}

// identity comes only from a verified ID token, never from the request body.
export function isAgentAllowed(identity, config) {
  if (!identity?.uid) return false;
  if (config.mode === 'off') return false;
  // Anonymous Firebase users never get the agent, even when it's open to all.
  if (identity.signInProvider === 'anonymous') return false;
  if (config.mode === 'all') return true;
  if (config.uids.has(identity.uid)) return true;
  // An unverified email proves nothing: anyone can type any address into an
  // email/password sign-up.
  return Boolean(identity.email && identity.emailVerified && config.emails.has(identity.email));
}
