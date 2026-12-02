// Talks to /api/agent with the signed-in user's Firebase ID token. The server
// works out who the caller is from that token alone.
export class AgentRequestError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'AgentRequestError';
    this.status = status;
  }
}

async function call(user, method, body) {
  if (!user) throw new AgentRequestError('Sign in to use the agent', 401);
  const token = await user.getIdToken();
  let res;
  try {
    res = await fetch('/api/agent', {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new AgentRequestError('Could not reach the assistant. Check your connection.', 0);
  }
  let data = null;
  try { data = await res.json(); } catch { /* non-JSON error page */ }
  if (!res.ok) {
    throw new AgentRequestError(data?.error || 'The assistant is unavailable right now.', res.status);
  }
  return data;
}

export async function getAgentStatus(user) {
  const data = await call(user, 'GET');
  return { enabled: data?.enabled === true };
}

export async function agentStep(user, { messages, context }) {
  const data = await call(user, 'POST', { messages, context });
  if (!Array.isArray(data?.content)) throw new AgentRequestError('Unexpected reply from the assistant.', 502);
  return data;
}
