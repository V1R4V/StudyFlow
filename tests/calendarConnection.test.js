import test from 'node:test';
import assert from 'node:assert/strict';
import { connectCalendar, disconnectCalendar, calendarConnected, calendarAccount, calendarErrorMessage } from '../src/agent/calendarConnection.js';

test('Calendar uses a separate Google account while keeping the StudyFlow user', async () => {
  let request;
  globalThis.window = { google: { accounts: { oauth2: { initTokenClient: config => ({ requestAccessToken: args => { request = { config, args }; config.callback({ access_token: 'test-token', expires_in: 3600 }); } }) } } } };
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ email: 'vjha3@wisc.edu' }) });
  try {
    await connectCalendar({ uid: 'studyflow-user' });
    assert.equal(request.args.prompt, 'select_account');
    assert.equal(calendarConnected('studyflow-user'), true);
    assert.equal(calendarConnected('another-user'), false);
    assert.equal(calendarAccount('studyflow-user'), 'vjha3@wisc.edu');
  } finally { disconnectCalendar(); globalThis.fetch = originalFetch; delete globalThis.window; }
});

test('authorization errors give clear recovery guidance', () => {
  assert.match(calendarErrorMessage({ type: 'popup_failed_to_open' }), /popup/i);
  assert.match(calendarErrorMessage({ error: 'access_denied' }), /denied/i);
});
