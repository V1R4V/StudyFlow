// The owner's Google access token from their gcloud login. Kept apart from
// the Firestore client so it can be tested without the Google libraries.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const exec = promisify(execFile);
// gcloud can stop and wait for a password when its sign-in has lapsed. With no
// one to type it, the worker would hang on that forever and stop checking in,
// so a token request that takes this long counts as failed.
export const GCLOUD_TIMEOUT_MS = 20_000;

export async function gcloudToken(account, { run = exec } = {}) {
  try {
    const { stdout } = await run('gcloud', ['auth', 'print-access-token', `--account=${account}`], { timeout: GCLOUD_TIMEOUT_MS });
    const token = String(stdout).trim();
    if (!token) throw new Error('empty token');
    return token;
  } catch (error) {
    // Only a fixed message: gcloud's own output could hold account details.
    const cause = error?.code === 'ENOENT' ? 'gcloud is not on PATH'
      : error?.killed || error?.signal ? 'gcloud did not answer (its sign-in may need you)'
        : 'gcloud could not give a token';
    throw new Error(`Google sign-in failed: ${cause}. Run: gcloud auth login ${account}`);
  }
}
