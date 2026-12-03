// The owner's Google access token from their gcloud login. Kept apart from
// the Firestore client so it can be tested without the Google libraries.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const exec = promisify(execFile);
// gcloud can stop and wait for a password when its sign-in has lapsed. With no
// one to type it, the worker would hang on that forever and stop checking in,
// so a token request that takes this long counts as failed.
export const GCLOUD_TIMEOUT_MS = 20_000;

// School and work accounts often have a policy that makes Google ask for the
// password again every so often. gcloud then refuses to give a token without a person.
const REAUTH = /reauthenticat|cannot prompt|invalid_grant|invalid_rapt|rapt_required/i;

export async function gcloudToken(account, { run = exec } = {}) {
  try {
    const { stdout } = await run('gcloud', ['auth', 'print-access-token', `--account=${account}`], { timeout: GCLOUD_TIMEOUT_MS });
    const token = String(stdout).trim();
    if (!token) throw new Error('empty token');
    return token;
  } catch (error) {
    // Only a fixed message: gcloud's own output could hold account details.
    const said = `${error?.stderr || ''} ${error?.message || ''}`;
    const cause = error?.code === 'ENOENT' ? 'gcloud is not on PATH'
      : error?.killed || error?.signal ? 'gcloud did not answer (its sign-in may need you)'
        : REAUTH.test(said) ? 'Google wants this account to sign in again, which a background worker cannot do'
          : 'gcloud could not give a token';
    const failure = new Error(`Google sign-in failed: ${cause}. Run: gcloud auth login ${account}`);
    failure.reauth = REAUTH.test(said);
    throw failure;
  }
}
