import { shiftDateStr } from '../src/utils/sessions.js';

// Canvas credentials are local to the Mac. This integration only makes GETs
// to the configured institution and sends a short planner summary to the model.
export async function readCanvasPlanner({ token, today, fetch = globalThis.fetch }) {
  if (!token || typeof token !== 'string') throw new Error('Canvas token is missing on the Mac.');
  let url = new URL('https://canvas.wisc.edu/api/v1/planner/items');
  url.searchParams.set('start_date', shiftDateStr(today, -14));
  url.searchParams.set('end_date', shiftDateStr(today, 30));
  url.searchParams.set('filter', 'incomplete_items');
  url.searchParams.set('per_page', '100');
  const items = [];
  let truncated = false;
  for (let page = 0; url && page < 3; page += 1) {
    const response = await fetch(url, { method: 'GET', headers: { Authorization: `Bearer ${token}` }, redirect: 'error', signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw new Error(response.status === 401 || response.status === 403 ? 'Canvas access was denied. Check the token on your Mac.' : `Canvas could not load assignments (HTTP ${response.status}).`);
    const data = await response.json();
    if (!Array.isArray(data)) throw new Error('Canvas returned an unexpected response.');
    for (const item of data) {
      if (item?.plannable_type !== 'assignment' || !item.plannable?.title) continue;
      const id = String(item.plannable_id ?? item.plannable?.id ?? '');
      items.push({ id: /^[A-Za-z0-9_-]{1,128}$/.test(id) ? id : '', title: String(item.plannable.title).slice(0, 200), course: String(item.context_name || '').slice(0, 120), due_at: String(item.plannable_date || '').slice(0, 40) });
    }
    const next = /<([^>]+)>;\s*rel="next"/.exec(response.headers.get('link') || '')?.[1];
    url = next ? new URL(next) : null;
    if (url && (url.protocol !== 'https:' || url.hostname !== 'canvas.wisc.edu' || url.port || url.pathname !== '/api/v1/planner/items')) throw new Error('Canvas returned an invalid page link.');
    if (page === 2 && url) truncated = true;
  }
  return { items: items.slice(0, 100), truncated: truncated || items.length > 100 };
}
