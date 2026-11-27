import { record, wait } from './rec.mjs';
const only = process.argv.slice(2);
const D = { width: 1440, height: 900, dsf: 2 }, M = { width: 390, height: 844, dsf: 3 };
const typeSlow = async (p, text, d = 60) => { for (const ch of text) { await p.keyboard.type(ch); await wait(p, d); } };
const smoothScroll = async (p, dy, ms) => { const steps = Math.round(ms / 16); for (let i = 0; i < steps; i++) { const e = 0.5 - 0.5 * Math.cos(Math.PI * (i + 1) / steps), e0 = 0.5 - 0.5 * Math.cos(Math.PI * i / steps); await p.mouse.wheel(0, dy * (e - e0)); await wait(p, 16); } };
async function timer(c, mobile) {
  const p = c.page; await c.start(); await wait(p, 1500);
  if (mobile) { await p.getByText('Smart Timer').scrollIntoViewIfNeeded(); await smoothScroll(p, 120, 400); }
  await p.getByRole('group', { name: 'Timer mode' }).getByText('Stopwatch').click(); await wait(p, 900);
  await p.getByRole('button', { name: /Start Session/ }).click(); await wait(p, 1200);
  // time-lapse: 52 minutes of focus in ~3 seconds
  for (let i = 0; i < 100; i++) { await p.clock.runFor(31200); await wait(p, 30); }
  await wait(p, 800);
  await p.getByRole('button', { name: /End Session/ }).click(); await wait(p, 1200);
  await p.getByRole('radio', { name: '5 of 5' }).click().catch(() => p.getByLabel('5 of 5').click()); await wait(p, 500);
  const notes = p.locator('.modal textarea').first(); if (await notes.count()) { await notes.click(); await typeSlow(p, 'Graphs — BFS/DFS drills', 45); }
  await wait(p, 500);
  await p.getByRole('button', { name: /Save Session/ }).click(); await wait(p, 2500);
  if (!mobile) { await p.mouse.move(900, 500); await smoothScroll(p, 520, 1800); await wait(p, 1500); }
}
const S = {
  'sf-timer': { ...D, app: 'sf', route: '/app', scenario: c => timer(c, false) },
  'sf-timer-m': { ...M, app: 'sf', route: '/app', scenario: c => timer(c, true) },
  'sf-plan': { ...D, app: 'sf', route: '/app/command', scenario: async c => { const p = c.page; await c.start(); await wait(p, 1500);
    const cells = p.locator('table input'); const n = await cells.count(); console.log('cells', n);
    for (const idx of [6, 13, 20]) { if (idx >= n) continue; await cells.nth(idx).click(); await p.keyboard.press('Control+A'); await typeSlow(p, '2', 120); await p.keyboard.press('Tab'); await wait(p, 700); }
    await wait(p, 1500); } },
  'sf-stats': { ...D, app: 'sf', route: '/app/statistics', scenario: async c => { const p = c.page; await c.start(); await wait(p, 2200); await p.mouse.move(900, 500); await smoothScroll(p, 2100, 6000); await wait(p, 1000); } },
  'sf-stats-m': { ...M, app: 'sf', route: '/app/statistics', scenario: async c => { const p = c.page; await c.start(); await wait(p, 2000); await p.mouse.move(200, 400); await smoothScroll(p, 3200, 6000); await wait(p, 800); } },
  'sf-dash': { ...D, app: 'sf', route: '/app', scenario: async c => { const p = c.page; await c.start(); await wait(p, 2500); await p.mouse.move(900, 500); await smoothScroll(p, 900, 3500); await wait(p, 1000); } },
  'sf-dash-m': { ...M, app: 'sf', route: '/app', scenario: async c => { const p = c.page; await c.start(); await wait(p, 2000); await p.mouse.move(200, 400); await smoothScroll(p, 2600, 5000); await wait(p, 800); } },
  'sf-landing': { ...D, app: 'sf', route: '/', scenario: async c => { await c.start(); await wait(c.page, 5000); } },
};
for (const [name, cfg] of Object.entries(S)) { if (only.length && !only.includes(name)) continue; try { await record({ name, ...cfg }); } catch (e) { console.log('FAIL', name, e.message.split('\n')[0]); } }
