import test from 'node:test';
import assert from 'node:assert/strict';
import { readCanvasPlanner } from '../worker/canvas.mjs';

test('Canvas planner uses only the configured host and returns bounded assignment data', async () => {
  const calls = [];
  const fetch = async (url, options) => {
    calls.push({ url: String(url), options });
    return { ok: true, headers: new Headers(), json: async () => [{ plannable_type: 'assignment', context_name: 'Math', plannable_id: 4411, plannable_date: '2026-12-05T18:00:00Z', plannable: { title: 'Homework' } }] };
  };
  const result = await readCanvasPlanner({ token: 'test', today: '2026-12-03', fetch });
  assert.equal(calls.length, 1);
  assert.equal(new URL(calls[0].url).host, 'canvas.wisc.edu');
  assert.equal(calls[0].options.method, 'GET');
  assert.deepEqual(result.items[0], { id: '4411', title: 'Homework', course: 'Math', due_at: '2026-12-05T18:00:00Z' });
});

test('Canvas never follows a pagination link to a different host', async () => {
  const fetch = async () => ({ ok: true, headers: new Headers({ link: '<https://other.example/api/v1/planner/items>; rel="next"' }), json: async () => [] });
  await assert.rejects(readCanvasPlanner({ token: 'test', today: '2026-12-03', fetch }), /invalid page link/);
});
