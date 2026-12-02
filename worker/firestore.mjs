// Firestore for the worker and the doctor, signed in with the owner's gcloud
// login, so no service account key sits on disk. The token is fetched fresh
// from gcloud and never logged.
import { Firestore } from '@google-cloud/firestore';
import { OAuth2Client } from 'google-auth-library';
import { gcloudToken } from './gcloud.mjs';

export { gcloudToken };

export function connect({ account, projectId }) {
  const authClient = new OAuth2Client();
  authClient.refreshHandler = async () => ({
    access_token: await gcloudToken(account),
    expiry_date: Date.now() + 50 * 60 * 1000,
  });
  return new Firestore({ projectId, authClient });
}
