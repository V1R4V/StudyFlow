// Records real app interactions as high-quality frame sequences via CDP screencast,
// then resamples to a fixed 30fps sequence of JPEGs: out/<name>/f00001.jpg ...
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync, rmSync, copyFileSync } from 'node:fs';
import { buildSeed } from './sf-seed.mjs';

export async function record({ app, name, width, height, dsf = 2, route, scenario, scheme = 'dark', settle = 1500, fps = 30 }) {
  const dir = new URL(`../footage/${name}`, import.meta.url).pathname; const raw = dir + '/raw';
  rmSync(dir, { recursive: true, force: true }); mkdirSync(raw, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width, height }, colorScheme: scheme, deviceScaleFactor: dsf, reducedMotion: 'no-preference' });
  if (app === 'vy') await ctx.addInitScript(() => sessionStorage.setItem('vyaya.lock.unlocked', '1'));
  if (app === 'sf') {
    const s = buildSeed('2026-11-27');
    await ctx.addInitScript(s => { if (!localStorage.getItem('seeded')) { localStorage.setItem('studyflow-subjects', JSON.stringify(s.subjects)); localStorage.setItem('studyflow-sessions', JSON.stringify(s.sessions)); localStorage.setItem('studyflow-plan-entries', JSON.stringify(s.plan)); localStorage.setItem('seeded', '1'); localStorage.setItem('studyflow-theme','dark'); } }, s);
  }
  const p = await ctx.newPage(); p.setDefaultTimeout(12000);
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  const t0 = app === 'vy' ? '2026-10-02T15:30:00' : '2026-11-27T15:10:00';
  await p.clock.install({ time: new Date(t0) }); await p.clock.resume();
  const base = app === 'vy' ? 'http://localhost:4499' : 'http://localhost:5180';
  const url = route.startsWith('http') ? route : base + route;
  // warm load so fonts/chunks are cached, then the recorded load
  await p.goto(url, { waitUntil: 'networkidle' }); await p.waitForTimeout(settle);
  const cdp = await ctx.newCDPSession(p);
  const frames = [];
  let recording = false;
  cdp.on('Page.screencastFrame', async ({ data, metadata, sessionId }) => {
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
    if (!recording) return;
    const f = `${raw}/${String(frames.length).padStart(5, '0')}.jpg`;
    writeFileSync(f, Buffer.from(data, 'base64')); frames.push({ f, t: metadata.timestamp });
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: width * dsf, maxHeight: height * dsf, everyNthFrame: 1 });
  const ctl = { page: p, base, start: async (reload = true) => { recording = true; if (reload) await p.goto(url, { waitUntil: 'commit' }); } };
  await scenario(ctl);
  recording = false;
  await cdp.send('Page.stopScreencast');
  await b.close();
  // resample to fixed fps: hold last frame at each tick
  if (!frames.length) throw new Error('no frames ' + name);
  const T0 = frames[0].t, T1 = frames[frames.length - 1].t;
  const n = Math.max(1, Math.round((T1 - T0) * fps));
  let j = 0;
  for (let i = 0; i < n; i++) {
    const t = T0 + i / fps;
    while (j + 1 < frames.length && frames[j + 1].t <= t) j++;
    copyFileSync(frames[j].f, `${dir}/f${String(i + 1).padStart(5, '0')}.jpg`);
  }
  rmSync(raw, { recursive: true, force: true });
  const meta = { name, width: width * dsf, height: height * dsf, fps, frames: n, captured: frames.length, seconds: n / fps, errors: errs };
  writeFileSync(dir + '/meta.json', JSON.stringify(meta));
  console.log(name, `${n} frames from ${frames.length} captured (${(frames.length / (T1 - T0)).toFixed(1)} fps real)`, errs.slice(0, 2));
  return meta;
}
export const wait = (p, ms) => p.waitForTimeout(ms);
