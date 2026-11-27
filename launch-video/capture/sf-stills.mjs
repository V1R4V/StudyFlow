import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { buildSeed } from './sf-seed.mjs';
const OUT = new URL('../stills', import.meta.url).pathname; mkdirSync(OUT, { recursive: true });
const [W, H, dsf, tag] = [+process.argv[2], +process.argv[3], +process.argv[4], process.argv[5]];
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: W, height: H }, colorScheme: 'dark', deviceScaleFactor: dsf });
const s = buildSeed('2026-11-27');
await ctx.addInitScript(s => { if (!localStorage.getItem('seeded')) { localStorage.setItem('studyflow-subjects', JSON.stringify(s.subjects)); localStorage.setItem('studyflow-sessions', JSON.stringify(s.sessions)); localStorage.setItem('studyflow-plan-entries', JSON.stringify(s.plan)); localStorage.setItem('seeded', '1'); } }, s);
const p = await ctx.newPage(); p.setDefaultTimeout(10000); const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.clock.install({ time: new Date('2026-11-27T15:10:00') }); await p.clock.resume();
for (const r of ['/', '/app', '/app/command', '/app/subjects', '/app/sessions', '/app/statistics']) {
  await p.goto('http://localhost:5180' + r, { waitUntil: 'networkidle' }); await p.waitForTimeout(2000);
  const name = r === '/' ? 'landing' : r.split('/').pop();
  await p.screenshot({ path: `${OUT}/sf-${name}-${tag}.png`, fullPage: true }); console.log(name, errs.splice(0));
}
console.log(await p.evaluate(() => document.documentElement.getAttribute('data-bs-theme') || document.body.className));
await b.close();
