// Verifies Firebase Authentication ID tokens without the Admin SDK, so the
// server never needs a service-account key. Firebase ID tokens are RS256 JWTs
// signed by Google's securetoken service; we check the signature against
// Google's published keys, then issuer, audience, expiry and subject.
// Reference: https://firebase.google.com/docs/auth/admin/verify-id-tokens#verify_id_tokens_using_a_third-party_jwt_library
import { createRemoteJWKSet, jwtVerify } from 'jose';

const GOOGLE_JWKS_URL = new URL(
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'
);

let remoteJwks = null;
function defaultKeySet() {
  // jose caches keys and refetches on unknown key ids, with a cooldown.
  if (!remoteJwks) remoteJwks = createRemoteJWKSet(GOOGLE_JWKS_URL, { timeoutDuration: 5000 });
  return remoteJwks;
}

export class AuthError extends Error {
  constructor(message) {
    super(message);
    this.name = 'AuthError';
  }
}

export function bearerToken(headers) {
  const raw = headers?.authorization ?? headers?.Authorization;
  if (typeof raw !== 'string') return null;
  const match = /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/.exec(raw.trim());
  if (!match || match[1].length > 4096) return null;
  return match[1];
}

// Returns { uid, email, emailVerified, signInProvider } or throws AuthError.
export async function verifyFirebaseIdToken(token, { projectId, keySet = defaultKeySet(), now } = {}) {
  if (!projectId) throw new AuthError('Server is missing FIREBASE_PROJECT_ID');
  if (typeof token !== 'string' || !token) throw new AuthError('Missing token');

  let payload;
  try {
    ({ payload } = await jwtVerify(token, keySet, {
      algorithms: ['RS256'],
      issuer: `https://securetoken.google.com/${projectId}`,
      audience: projectId,
      clockTolerance: 5,
      maxTokenAge: '1h',
      requiredClaims: ['sub', 'iat', 'exp', 'auth_time'],
      ...(now ? { currentDate: now } : {}),
    }));
  } catch {
    throw new AuthError('Invalid or expired token');
  }

  const nowSeconds = Math.floor((now ? now.getTime() : Date.now()) / 1000);
  if (typeof payload.sub !== 'string' || payload.sub.length === 0 || payload.sub.length > 128) {
    throw new AuthError('Invalid subject');
  }
  if (typeof payload.auth_time !== 'number' || payload.auth_time > nowSeconds + 5) {
    throw new AuthError('Invalid auth_time');
  }

  return {
    uid: payload.sub,
    email: typeof payload.email === 'string' ? payload.email.toLowerCase() : null,
    emailVerified: payload.email_verified === true,
    signInProvider: payload.firebase?.sign_in_provider ?? null,
  };
}
