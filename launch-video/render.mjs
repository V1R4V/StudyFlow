// Frame-by-frame renderer. Usage:
//   node render.mjs vyaya h --at 1.2,5,9.5          -> stills to out/check/
//   node render.mjs vyaya h --from 0 --to 60 --workers 3 -> out/frames/<p>-<ar>/ then MP4
import { chromium } from 'playwright';
import { mkdirSync, rmSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const [p, ar, ...rest] = process.argv.slice(2);
const opt = {}; for (let i = 0; i < rest.length; i += 2) opt[rest[i].replace(/^--/, '')] = rest[i + 1];
const W = ar === 'v' ? 1080 : 1920, H = ar === 'v' ? 1920 : 1080, FPS = 30;
const url = `http://127.0.0.1:8777/comp/index.html?p=${p}&ar=${ar}&render`;

async function open(b) {
  const page = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('pageerror', e => console.log('pageerror', e.message));
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.READY === true, null, { timeout: 60000 });
  return page;
}
const b = await chromium.launch({ args: ['--disable-gpu-vsync', '--disable-frame-rate-limit'] });
if (opt.at) {
  const CK = 'out/check-' + (opt.tag || 'a'); mkdirSync(CK, { recursive: true });
  const page = await open(b);
  for (const t of opt.at.split(',').map(Number)) {
    await page.evaluate(t => window.seek(t), t);
    const f = `${CK}/${p}-${ar}-${t.toFixed(2)}.jpg`; await page.screenshot({ path: f, type: 'jpeg', quality: 88 }); console.log(f);
  }
} else {
  const from = +(opt.from ?? 0), to = +(opt.to ?? 60), workers = +(opt.workers ?? 3);
  const dir = `out/frames/${p}-${ar}`; if (!opt.keep) rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
  const N0 = Math.round(from * FPS), N1 = Math.round(to * FPS);
  const t0 = Date.now(); let done = 0;
  await Promise.all([...Array(workers)].map(async (_, w) => {
    const page = await open(b);
    for (let n = N0 + w; n < N1; n += workers) {
      const f = `${dir}/f${String(n).padStart(5, '0')}.jpg`;
      if (opt.keep && existsSync(f)) { done++; continue; }
      await page.evaluate(t => window.seek(t), n / FPS);
      await page.screenshot({ path: f, type: 'jpeg', quality: 93 });
      if (++done % 150 === 0) console.log(`${p}-${ar} ${done}/${N1 - N0} frames, ${((Date.now() - t0) / done).toFixed(0)} ms/frame`);
    }
  }));
  console.log('frames done', ((Date.now() - t0) / 1000).toFixed(0), 's');
  if (from === 0 && to >= 59.9) {
    const outMp4 = `out/${p === 'vyaya' ? 'Vyaya' : 'StudyFlow'}-launch-${ar === 'v' ? '9x16' : '16x9'}.mp4`;
    execFileSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-framerate', String(FPS), '-start_number', String(N0), '-i', `${dir}/f%05d.jpg`, '-i', `out/${p}-mix.wav`,
      '-filter_complex', '[1:a]loudnorm=I=-14:TP=-1.0:LRA=9[a]', '-map', '0:v', '-map', '[a]',
      '-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-movflags', '+faststart',
      '-c:a', 'aac', '-b:a', '256k', '-ar', '48000', '-shortest', outMp4], { stdio: 'inherit' });
    console.log('wrote', outMp4);
  }
}
await b.close();
