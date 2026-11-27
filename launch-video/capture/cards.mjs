// Element-level 2x captures of chart cards + their boxes (for cropping footage).
import { chromium } from 'playwright';
import { writeFileSync, mkdirSync } from 'node:fs';
import { buildSeed } from './sf-seed.mjs';
const OUT = new URL('../stills/cards', import.meta.url).pathname; mkdirSync(OUT, { recursive: true });
const app = process.argv[2];
const JOBS = app === 'vy' ? [
  ['/chart/flow', 'Where the money goes', 'sankey'], ['/chart/categories', 'Category mix', 'catmix'], ['/chart/categories', 'Category mix', 'catmix3d', true],
  ['/chart/monthly', 'Monthly breakdown', 'monthly'], ['/chart/heatmap', 'Month × category', 'heatmap'], ['/chart/trend', 'Spent vs earned', 'trend'],
  ['/chart/dow', 'When you spend', 'dow'], ['/chart/merchants', 'Top merchants', 'merchants'], ['/dashboard', 'Everyday net', 'net'], ['/income', 'Kind of income', 'income'],
] : [
  ['/app', 'Smart Timer', 'timer'], ['/app', 'Weekly Trend', 'trend'], ['/app', 'Weekly Subjects', 'subjects'], ['/app/command', 'Weekly Planner', 'planner'],
  ['/app/statistics', 'Time Distribution', 'distribution'], ['/app/statistics', 'Subject Breakdown', 'breakdown'], ['/app/statistics', 'Activity', 'activity'],
  ['/app/statistics', 'When & what you study', 'when'], ['/app/statistics', 'Focus Quality', 'focusq'],
];
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark', deviceScaleFactor: 2 });
await ctx.addInitScript(() => sessionStorage.setItem('vyaya.lock.unlocked', '1'));
if (app === 'sf') { const s = buildSeed('2026-11-27'); await ctx.addInitScript(s => { if (!localStorage.getItem('seeded')) { localStorage.setItem('studyflow-subjects', JSON.stringify(s.subjects)); localStorage.setItem('studyflow-sessions', JSON.stringify(s.sessions)); localStorage.setItem('studyflow-plan-entries', JSON.stringify(s.plan)); localStorage.setItem('seeded', '1'); } }, s); }
const p = await ctx.newPage(); p.setDefaultTimeout(8000);
await p.clock.install({ time: new Date(app === 'vy' ? '2026-10-02T15:30:00' : '2026-11-27T15:10:00') }); await p.clock.resume();
const base = app === 'vy' ? 'http://localhost:4499' : 'http://localhost:5180';
const boxes = {};
for (const [route, heading, name, three] of JOBS) {
  await p.goto(base + route, { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
  if (three) { await p.getByRole('button', { name: /Explore in 3D/ }).click(); await p.waitForTimeout(3000); }
  await p.addStyleTag({ content: 'a[href^="#"]:not([class*=nav]){display:none!important}' }); await p.evaluate(() => document.activeElement?.blur());
  const handle = await p.evaluateHandle((heading) => {
    const own = e => [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim();
    const els = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6,p,span,div,strong,legend,label')].filter(e => (own(e) === heading || (e.childElementCount === 0 && e.textContent.trim() === heading)) && e.getClientRects().length);
    let el = els[els.length - 1]; if (!el) return null;
    while (el && el.parentElement) { const cs = getComputedStyle(el); if (parseFloat(cs.borderTopLeftRadius) >= 6 && el.getBoundingClientRect().width > 250 && el.getBoundingClientRect().height > 150) return el; el = el.parentElement; }
    return null;
  }, heading);
  const el = handle.asElement(); if (!el) { console.log('MISS', name); continue; }
  await el.scrollIntoViewIfNeeded(); await p.waitForTimeout(400);
  await el.screenshot({ path: `${OUT}/${app}-${name}.png` });
  const bb = await el.evaluate(e => { const r = e.getBoundingClientRect(); return { x: r.x + scrollX, y: r.y + scrollY, w: r.width, h: r.height }; });
  boxes[name] = bb; console.log(name, JSON.stringify(bb));
}
writeFileSync(`${OUT}/${app}-boxes.json`, JSON.stringify(boxes, null, 1));
await b.close();
