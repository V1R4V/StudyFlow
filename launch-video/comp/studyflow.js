// STUDYFLOW — launch film. Deep-navy keynote, periwinkle accent, one warm amber for "time".
// Times locked to audio/score.py (120 BPM) and the narration onsets.
import { E, clamp, prog, kf, el, tr, seq, img, phone, browser, words, revealWords, film, loadMeta, punch } from './engine.js';

const ST = '../stills/', CARD = '../stills/cards/';
const VO = { hook: 0.3, hook2: 2.2, prob: [4.3, 5.62, 6.69], meet: 9.3, plan: [11.8, 12.91, 14.28], focus: [17.3, 18.54, 20.15], save: [24.3, 26.68], stats1: 30.3, stats2: [32.3, 33.32, 34.26], proof: [47.4, 48.08, 48.77, 49.35], cta: [53.8, 54.87] };
const BEAT = 0.5;
let LID = 0; const LOGO = () => { const id = 'sfg' + (++LID); return `<svg viewBox="0 0 24 24" width="100%" height="100%"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#B9C6FF"/><stop offset="1" stop-color="#6B7CF6"/></linearGradient></defs><rect width="24" height="24" rx="6" fill="url(#${id})"/><path fill="#fff" d="M12 4.2l1.85 5.95L19.8 12l-5.95 1.85L12 19.8l-1.85-5.95L4.2 12l5.95-1.85z"/></svg>`; };

function card(parent, src, w) { const c = el('div', 'card c', parent); c.style.width = w + 'px'; const i = img(src, c); return { c, i }; }
function wipe(node, t, a, d, dir = 'r', ease = E.outExpo) { const q = (100 - ease(prog(t, a, d)) * 100).toFixed(2); node.style.clipPath = dir === 'r' ? `inset(0 ${q}% 0 0)` : `inset(${q}% 0 0 0)`; }
function text(parent, html, cls, style = '') { const n = words(parent, html, cls); n.classList.add('c'); n.style.cssText += style; return n; }
function win(parent, title, w, h, body) {
  const n = el('div', 'c', parent, `<div class="bbar" style="height:40px"><i></i><i></i><i></i><span>${title}</span></div><div style="height:${h - 40}px;display:grid;place-items:center">${body}</div>`);
  n.style.cssText += `width:${w}px;height:${h}px;border-radius:22px;overflow:hidden;background:#10141f;box-shadow:0 0 0 1px rgba(255,255,255,.1),0 60px 120px -30px rgba(0,0,0,.9);`;
  return n;
}

export default async function ({ W, H, V }) {
  document.documentElement.style.setProperty('--bg', '#060814');
  document.documentElement.style.setProperty('--accent', '#9DB0FF');
  document.documentElement.style.setProperty('--font', 'Jakarta, Inter, system-ui, sans-serif');
  await loadMeta(['sf-timer-m', 'sf-stats', 'sf-dash']);
  const scenes = []; const S = (start, end, build, update) => scenes.push({ start, end, build, update });
  const AMBER = '#F5B544';

  // 1 — HOOK: planned vs. actually studied
  S(0, 4.0, root => {
    const a = el('div', 'c', root, `<div class="mono" style="font-size:${V ? 30 : 28}px;color:var(--ink2);text-align:center;margin-bottom:12px">PLANNED TODAY</div><div class="t-hero" style="font-size:${V ? 210 : 220}px">6h 00m</div>`);
    const b = el('div', 'c', root, `<div class="mono" style="font-size:${V ? 30 : 28}px;color:var(--ink2);text-align:center;margin-bottom:12px">ACTUALLY STUDIED</div><div class="t-hero roll" style="font-size:${V ? 210 : 220}px;color:${AMBER}">?h ??m</div>`);
    return { a, b, roll: b.querySelector('.roll') };
  }, (t, s, T) => {
    const p = E.outExpo(prog(T, VO.hook - 0.05, 0.6)), q = E.outExpo(prog(T, VO.hook2 - 0.1, 0.6)), out = E.in3(prog(T, 3.6, 0.4));
    tr(s.a, { y: (V ? -40 : 0) - q * (V ? 260 : 200), s: (1.3 - 0.3 * p) * (1 - q * 0.35), o: p * (1 - q * 0.55) * (1 - out), blur: (1 - p) * 16 + q * 2 + out * 10 });
    tr(s.b, { y: (V ? 220 : 150) + (1 - q) * 80, s: (1.25 - 0.25 * q) * punch(T, [VO.hook2], 0.03), o: q * (1 - out), blur: (1 - q) * 16 + out * 10 });
    // slot-machine digits that never settle on a real number
    const k = Math.floor(T * 18); const r = (n, m = 10) => (k * 7919 + n * 104729) % m;
    s.roll.textContent = T < VO.hook2 + 1.0 ? `${r(1, 7)}h ${r(2, 6)}${r(3)}m` : '?h ??m';
  });

  // 2 — PROBLEM: three apps that never talk to each other
  S(4.0, 8.5, root => {
    const ws = [
      win(root, 'Timer', 460, 330, `<div class="t-hero" style="font-size:96px;color:#fff">25:00</div>`),
      win(root, 'Plans', 460, 330, `<div style="width:340px">${['Read DDIA ch. 5', 'Graphs problem set', 'Mock interview'].map(x => `<div style="display:flex;gap:14px;align-items:center;margin:14px 0;font-size:24px;color:#cfd6ff"><span style="width:20px;height:20px;border-radius:6px;box-shadow:0 0 0 2px #56608a inset"></span>${x}</div>`).join('')}</div>`),
      win(root, 'Progress', 460, 330, `<div style="width:340px;height:180px;border-left:2px solid #333b55;border-bottom:2px solid #333b55;position:relative"><div class="nada" style="position:absolute;inset:0;display:grid;place-items:center;font-size:26px;color:#6c7598">No data yet</div></div>`),
    ];
    const cap = ['Timers in one app.', 'Plans in another.', 'Progress… <em class="serif accent">nowhere.</em>'].map(h => text(root, h, 't-head', `font-size:${V ? 84 : 80}px;white-space:nowrap`));
    return { ws, cap };
  }, (t, s, T) => {
    const pos = V ? [[-170, -330], [170, 60], [-120, 450]] : [[-560, -60], [0, 70], [560, -40]];
    s.ws.forEach((w, i) => {
      const a = VO.prob[i] - 0.1; const p = E.outExpo(prog(T, a, 0.7));
      const drift = Math.max(0, T - a);
      const fall = i === 2 ? E.in3(prog(T, 7.4, 0.7)) : E.in3(prog(T, 8.0, 0.5));
      tr(w, { x: pos[i][0] + drift * (i - 1) * 40 * (V ? 0.4 : 1), y: pos[i][1] + (V ? 120 : 140) + (1 - p) * 120 + fall * 600, z: -200 - drift * 60, rx: 14, ry: (i - 1) * -14, rz: (i - 1) * 3 + fall * 15, s: V ? 1.4 : 1.1, o: p * (1 - fall), blur: (1 - p) * 10 + fall * 8, bright: i === 2 && T > VO.prob[2] ? 0.55 + 0.45 * Math.abs(Math.sin(T * 30)) * (T < 7.2 ? 1 : 0) : 1 });
    });
    s.cap.forEach((c, i) => { const nx = i < 2 ? VO.prob[i + 1] - 0.1 : 8.1; revealWords(c, T, VO.prob[i], { out: nx }); tr(c, { y: V ? -720 : -380 }); });
  });

  // 3 — REVEAL
  S(8.5, 11.5, root => {
    const halo = el('div', 'c', root); halo.style.cssText += 'width:900px;height:900px;border-radius:50%;background:radial-gradient(circle, rgba(124,140,255,.45), rgba(124,140,255,0) 65%);';
    const logo = el('div', 'c', root, LOGO()); logo.style.cssText += `width:${V ? 240 : 210}px;height:${V ? 240 : 210}px;filter:drop-shadow(0 30px 60px rgba(107,124,246,.5));overflow:hidden;border-radius:25%;`;
    const sh = el('div', 'sheen', logo);
    const name = el('div', 'c', root, 'StudyFlow'); name.style.cssText += `font-size:${V ? 170 : 180}px;font-weight:800;letter-spacing:-0.05em;white-space:nowrap;`;
    const say = el('div', 'c mono', root, 'PLAN &nbsp;·&nbsp; FOCUS &nbsp;·&nbsp; REVIEW'); say.style.cssText += `font-size:${V ? 30 : 26}px;color:var(--ink2);white-space:nowrap;`;
    return { halo, logo, sh, name, say };
  }, (t, s, T) => {
    const hit = 9.0, p = E.outExpo(prog(T, hit, 0.9)), out = E.in3(prog(T, 11.05, 0.45)), lift = E.inOut5(prog(T, VO.meet - 0.1, 0.7));
    tr(s.halo, { y: -lift * 120, s: 0.4 + p * 0.8 + out, o: p * 0.9 * (1 - out) });
    tr(s.logo, { y: -lift * (V ? 160 : 130), s: (0.55 + 0.45 * p) * (1 + out * 1.4) * punch(T, [hit], 0.04), rz: (1 - p) * -25, o: p * (1 - out), blur: (1 - p) * 24 + out * 10, bright: 1 + (1 - E.out3(prog(T, hit, 0.5))) * 2 });
    s.sh.style.transform = `translateX(${kf(T, [[hit + 0.1, -120], [hit + 0.9, 120]])}%)`;
    const n = E.out5(prog(T, VO.meet + 0.15, 0.8));
    tr(s.name, { y: (V ? 120 : 110) + (1 - n) * 60, o: n * (1 - out), blur: (1 - n) * 12 + out * 10, s: 1 + out * 0.5 });
    const k = E.out5(prog(T, 10.1, 0.7)); tr(s.say, { y: (V ? 250 : 230) + (1 - k) * 20, o: k * 0.9 * (1 - out) });
  });

  // 4 — PLAN: the weekly planner in 3D, goals lit row by row
  S(11.5, 17.0, root => {
    const C = card(root, CARD + 'sf-planner.png', V ? 1500 : 1240);
    const ring = el('div', 'c', root); ring.style.cssText += `border-radius:16px;box-shadow:0 0 0 3px #9DB0FF,0 0 40px 6px rgba(157,176,255,.55);`;
    const lines = ['Plan your week,', 'subject by subject,', 'with a <em class="serif accent">goal</em> for each one.'].map(h => text(root, h, 't-head', `font-size:${V ? 84 : 84}px;white-space:nowrap`));
    return { C, ring, lines };
  }, (t, s, T) => {
    const w = V ? 1500 : 1240; const inn = E.outExpo(prog(t, 0, 1.0)), out = E.inExpo(prog(t, 5.15, 0.35));
    wipe(s.C.c, t, 0.05, 1.1, 'r');
    const pan = E.inOutSine(prog(t, 0.3, 5));
    const base = { x: (V ? kf(pan, [[0, 260], [1, -260]], E.lin) : 0), y: (V ? 140 : 110), z: -120 * (1 - inn) + pan * 80 + out * 900, rx: 16 - pan * 6, ry: kf(pan, [[0, -10], [1, 10]], E.lin), s: 1, o: inn, blur: out * 16 };
    tr(s.C.c, base);
    // highlight: sweeps the day columns, then lands on the weekly-progress column
    const ph = kf(T, [[12.9, 0], [14.1, 1, E.inOut3]]), goal = E.inOut5(prog(T, VO.plan[2], 0.5));
    const k = w / 2265;
    const cx = kf(ph, [[0, 300], [1, 1300]], E.lin) * (1 - goal) + 1930 * goal, cy = 330 + (1 - goal) * 0 + goal * 760, rw = 140 * (1 - goal) + 600 * goal, rh = 1090 * (1 - goal) + 1290 * goal;
    s.ring.style.width = rw * k + 'px'; s.ring.style.height = rh * k + 'px';
    tr(s.ring, { ...base, x: base.x + (cx - 2265 / 2) * k, y: base.y + (cy + (1 - goal) * 545 - 1590 / 2 - (goal) * 0) * k, o: clamp((T - 12.9) * 3) * (1 - out) * inn, blur: 0 });
    s.lines.forEach((n, i) => { revealWords(n, T, VO.plan[i], { out: i < 2 ? VO.plan[i + 1] - 0.15 : 16.6 }); tr(n, { y: V ? -680 : -455 }); });
  });

  // 5 — FOCUS: the real smart timer, then 52 minutes of deep work in three seconds
  S(17.0, 24.0, root => {
    const P = phone(root, V ? 560 : 440); const sq = seq('sf-timer-m', P.screen);
    const a = text(root, 'When it’s time<br>to <em class="serif accent">focus,</em>', 't-head', `font-size:${V ? 92 : 100}px;white-space:nowrap`);
    const b = text(root, 'start the<br><em class="serif accent">smart timer.</em>', 't-head', `font-size:${V ? 92 : 100}px;white-space:nowrap`);
    const modes = ['Pomodoro', 'Countdown', 'Stopwatch'].map(m => { const n = el('div', 'c pill', root, m); n.style.cssText += `font-size:${V ? 40 : 38}px;font-weight:700;white-space:nowrap;`; return n; });
    const lapse = el('div', 'c mono', root, '52 MIN &nbsp;→&nbsp; 3 SEC'); lapse.style.cssText += `font-size:${V ? 30 : 28}px;color:${AMBER};white-space:nowrap;font-weight:700;`;
    return { P, sq, a, b, modes, lapse };
  }, (t, s, T) => {
    s.sq.map(t, [[0, 2.2], [3.15, 2.5], [4.2, 2.62], [4.35, 3.75], [4.5, 4.1], [6.6, 47.4], [7.0, 47.6]]);
    const inn = E.outExpo(prog(t, 0, 0.9)), lapse = prog(T, 21.5, 2.1);
    const zoom = E.inOut5(prog(T, 21.2, 0.5)) * (1 - E.inOut5(prog(T, 23.55, 0.4)));
    const bx = V ? 0 : -380, by = V ? 270 : 0;
    tr(s.P.frame, { x: bx + (1 - inn) * (V ? 0 : -500) + zoom * (V ? 0 : 140), y: by + (V ? (1 - inn) * 800 : 0) + zoom * (V ? 260 : 150), z: -200 * (1 - inn), ry: (V ? -4 : 16) + (1 - inn) * 25 - zoom * (V ? 0 : 10), rx: 4, s: (1 + zoom * (V ? 0.35 : 0.55)) * (1 + Math.sin(lapse * Math.PI) * 0.015), o: inn });
    const tx = V ? 0 : 420, ty = V ? -720 : -60;
    revealWords(s.a, T, VO.focus[0], { out: VO.focus[1] - 0.15 }); tr(s.a, { x: tx, y: ty });
    revealWords(s.b, T, VO.focus[1], { out: VO.focus[2] - 0.1 }); tr(s.b, { x: tx, y: ty });
    s.a.style.textAlign = s.b.style.textAlign = V ? 'center' : 'left';
    const on = [VO.focus[2], VO.focus[2] + 0.58, VO.focus[2] + 1.08];
    s.modes.forEach((m, i) => { const p = E.outBack(prog(T, on[i], 0.5)), q = E.in3(prog(T, 22.9, 0.4)); tr(m, { x: V ? (i - 1) * 330 : tx, y: V ? -720 : -150 + i * 120, s: 0.8 + 0.2 * clamp(p), o: clamp(p) * (1 - q) * (i === 2 || T < 22.0 ? 1 : 0.4), blur: q * 8 }); m.style.boxShadow = i === 2 && T > 21.6 ? `0 0 0 2px ${AMBER} inset, 0 0 40px rgba(245,181,68,.35)` : ''; });
    const lp = E.outExpo(prog(T, 21.55, 0.5)) * (1 - E.in3(prog(T, 23.5, 0.3)));
    tr(s.lapse, { x: V ? 0 : tx, y: V ? -560 : 240, o: lp });
  });

  // 6 — SAVE: focus rating, then the weekly goal moves 59% → 62%
  S(24.0, 30.0, root => {
    const P = phone(root, V ? 560 : 440); const sq = seq('sf-timer-m', P.screen);
    const a = text(root, 'Save it with a<br><em class="serif accent">focus rating.</em>', 't-head', `font-size:${V ? 92 : 100}px;white-space:nowrap`);
    const big = el('div', 'c', root, `<div class="mono" style="font-size:28px;color:var(--ink2);margin-bottom:8px">WEEKLY GOAL PROGRESS</div><div class="t-hero num" style="font-size:${V ? 200 : 210}px;text-align:left">59%</div><div class="t-sub" style="font-size:36px">every minute counts toward it</div>`);
    return { P, sq, a, big, num: big.querySelector('.num') };
  }, (t, s, T) => {
    s.sq.map(t, [[0, 47.6], [0.4, 49.6], [2.6, 52.6], [3.3, 53.4], [4.0, 54.3], [6, 54.7]]);
    const out = E.inExpo(prog(t, 5.6, 0.4)), zoom = E.inOut5(prog(T, 26.5, 0.7));
    const bx = V ? 0 : -380, by = V ? 270 : 0;
    tr(s.P.frame, { x: bx, y: by + zoom * (V ? 420 : 330), z: out * 800, ry: V ? -4 : 16 - zoom * 8, rx: 4, s: 1 + zoom * (V ? 0.4 : 0.6), o: 1 - out, blur: out * 16 });
    const tx = V ? 0 : 420, ty = V ? -720 : -60;
    revealWords(s.a, T, VO.save[0], { out: VO.save[1] - 0.2 }); tr(s.a, { x: tx, y: ty }); s.a.style.textAlign = V ? 'center' : 'left';
    const p = E.outExpo(prog(T, VO.save[1], 0.6)), c = E.inOut3(prog(T, 27.6, 1.0));
    s.num.textContent = Math.round(59 + 3 * c) + '%'; s.num.style.color = c > 0.99 ? '#9DB0FF' : '#fff';
    tr(s.big, { x: tx + (V ? 0 : 80), y: (V ? -700 : -20) + (1 - p) * 40, o: p * (1 - out), blur: (1 - p) * 10 + out * 10, s: punch(T, [28.6], 0.04) });
  });

  // 7 — STATS: the whole picture, then trends / streaks / when
  S(30.0, 36.5, root => {
    const B = browser(root, 1440, 900, 'studyflow-v1r4v.vercel.app'); const sq = seq('sf-stats', B.screen);
    const a = text(root, 'Then see <em class="serif accent">the whole picture.</em>', 't-head', `font-size:${V ? 80 : 92}px;white-space:nowrap`);
    const trend = card(root, CARD + 'sf-trend.png', V ? 520 : 370);
    const streak = el('div', 'c', root, `<div style="font-size:${V ? 150 : 150}px;line-height:1">🔥</div><div class="t-hero" style="font-size:${V ? 190 : 190}px;line-height:1.1">26 days</div><div class="mono" style="font-size:28px;color:var(--ink2);text-align:center;margin-top:18px">STUDY STREAK</div>`);
    streak.style.textAlign = 'center';
    const when = card(root, CARD + 'sf-activity.png', V ? 1300 : 1500);
    const labels = ['Weekly trends.', 'Streaks.', 'When you focus best.'].map(h => text(root, h, 't-head', `font-size:${V ? 92 : 92}px;white-space:nowrap`));
    return { B, sq, a, trend, streak, when, labels };
  }, (t, s, T) => {
    s.sq.map(t, [[0, 2.0], [2.3, 4.4]]);
    const inn = E.outExpo(prog(t, 0, 1.2)), bout = E.inExpo(prog(T, 32.05, 0.3));
    tr(s.B.frame, { y: (V ? 220 : 150) + (1 - inn) * 300, z: -1500 * (1 - inn) + bout * 1200, rx: 40 * (1 - inn) + 10, s: V ? 0.68 : 0.7, o: inn * (1 - bout), blur: bout * 20 });
    revealWords(s.a, T, VO.stats1, { out: 32.0 }); tr(s.a, { y: V ? -600 : -420 });
    const seg = (a, b) => ({ p: E.outExpo(prog(T, a - 0.05, 0.5)), q: E.in3(prog(T, b - 0.2, 0.25)) });
    const A = seg(VO.stats2[0], VO.stats2[1]), Bq = seg(VO.stats2[1], VO.stats2[2]), C = seg(VO.stats2[2], 36.6);
    tr(s.trend.c, { y: V ? 160 : 110, ry: -20 + A.p * 20, z: -300 * (1 - A.p) + A.q * 600, s: 1, o: A.p * (1 - A.q), blur: A.q * 14 });
    tr(s.streak, { y: V ? 140 : 90, s: (0.6 + 0.4 * Bq.p) * punch(T, [VO.stats2[1]], 0.05), o: Bq.p * (1 - Bq.q), blur: (1 - Bq.p) * 14 + Bq.q * 14 });
    wipe(s.when.c, T, VO.stats2[2], 1.0, 'r');
    tr(s.when.c, { y: V ? 140 : 100, rx: 12, ry: -8 + (T - 34.3) * 4, s: 1, o: C.p, blur: E.inExpo(prog(T, 36.2, 0.3)) * 14 });
    s.labels.forEach((n, i) => { const a = VO.stats2[i]; revealWords(n, T, a, { out: i < 2 ? VO.stats2[i + 1] - 0.15 : 36.2 }); tr(n, { y: V ? -640 : -455 }); });
  });

  // 8 — WHERE THE HOURS GO: distribution + breakdown, side by side in depth
  S(36.5, 41.5, root => {
    const A = card(root, CARD + 'sf-distribution.png', V ? 700 : 640), B = card(root, CARD + 'sf-breakdown.png', V ? 900 : 900);
    const a = text(root, 'Where your hours <em class="serif accent">really go.</em>', 't-head', `font-size:${V ? 80 : 88}px;white-space:nowrap`);
    return { A, B, a };
  }, (t, s, T) => {
    const pa = E.outExpo(prog(t, 0, 0.9)), pb = E.outExpo(prog(t, 0.35, 0.9)), out = E.inExpo(prog(t, 4.6, 0.4));
    const sway = E.inOutSine(prog(t, 0, 5));
    tr(s.A.c, { x: V ? 0 : -470, y: V ? -160 : 70, z: -400 * (1 - pa) + out * 900, ry: V ? -6 + sway * 8 : 18 - sway * 8, rx: 6, o: pa, blur: out * 14 });
    tr(s.B.c, { x: V ? 0 : 330, y: V ? 560 : 70, z: -400 * (1 - pb) + out * 900, ry: V ? 6 - sway * 8 : -14 + sway * 8, rx: 6, o: pb, blur: out * 14 });
    revealWords(s.a, T, 36.75, { out: 41.0 }); tr(s.a, { y: V ? -720 : -430 });
  });

  // 9 — THE WALL: every view of the work, lit on the beat
  S(41.5, 47.0, root => {
    const wall = el('div', 'c', root); wall.style.transformStyle = 'preserve-3d';
    const list = [['timer', 560], ['subjects', 760], ['distribution', 520], ['trend', 300], ['planner', 900], ['breakdown', 700], ['focusq', 900], ['activity', 900], ['timer', 0]];
    const items = list.slice(0, 8).map(([n, w], i) => { const c = el('div', 'card c', wall); c.style.width = w + 'px'; img(CARD + 'sf-' + n + '.png', c); const col = i % 4, row = Math.floor(i / 4); return { c, x: (col - 1.5) * 820 + (row ? 200 : -100), y: (row - 0.5) * 640 }; });
    return { wall, items };
  }, (t, s, T) => {
    const inn = E.outExpo(prog(t, 0, 1.0)), dive = E.inExpo(prog(t, 5.0, 0.5)), pan = E.inOutSine(prog(t, 0, 5.5));
    tr(s.wall, { x: kf(pan, [[0, 600], [1, -600]], E.lin) * (V ? 0.8 : 1), y: V ? kf(pan, [[0, 200], [1, -200]], E.lin) : 0, z: -1100 + inn * 400 + dive * 1800, rx: 12 - pan * 5, ry: kf(pan, [[0, -24], [1, 18]], E.lin), s: V ? 0.95 : 1, o: clamp(t * 4), blur: dive * 12 });
    s.items.forEach((it, i) => { const beat = 41.5 + ((i * 3) % 8) * BEAT + 0.5; const lit = T >= beat ? Math.exp(-(T - beat) / 0.35) : 0; const p = E.outBack(prog(t, i * 0.06, 0.7)); tr(it.c, { x: it.x, y: it.y + (1 - p) * 200, z: lit * 120 + (1 - p) * -600, bright: 0.72 + lit * 0.5, o: clamp(p * 1.5) }); });
  });

  // 10 — PROOF: the loop
  S(47.0, 53.0, root => {
    const ring = el('div', 'c', root); const R = V ? 330 : 300;
    ring.style.cssText += `width:${2 * R}px;height:${2 * R}px;border-radius:50%;box-shadow:0 0 0 2px rgba(157,176,255,.22) inset;`;
    const dot = el('div', 'c', root); dot.style.cssText += `width:28px;height:28px;border-radius:50%;background:#fff;box-shadow:0 0 30px 8px rgba(157,176,255,.8);`;
    const ws = ['Plan.', 'Focus.', 'Review.', 'Repeat.'].map((w, i) => { const n = el('div', 'c t-head', root, w); n.style.cssText += `font-size:${V ? 88 : 78}px;white-space:nowrap;`; if (i === 3) n.classList.add('serif'); return n; });
    const bg = card(root, CARD + 'sf-activity.png', 2400);
    return { ring, dot, ws, R, bg };
  }, (t, s, T) => {
    const R = s.R; const ang = i => -Math.PI / 2 + i * Math.PI / 2;
    const pr = E.outExpo(prog(t, 0, 0.8)), out = E.in3(prog(t, 5.6, 0.4));
    tr(s.bg.c, { y: 100, z: -1200, rx: 60, s: 1.5, o: 0.12 * pr * (1 - out), blur: 6 });
    tr(s.ring, { s: 0.7 + 0.3 * pr, o: pr * (1 - out) });
    // dot travels the loop: waypoint per spoken word, then keeps cycling
    const o = VO.proof; const pos = kf(T, [[o[0], 0], [o[1], 1], [o[2], 2], [o[3], 3], [o[3] + 0.8, 4], [53, 4 + 3.2, E.lin]]);
    const a = -Math.PI / 2 + pos * Math.PI / 2;
    tr(s.dot, { x: Math.cos(a) * R, y: Math.sin(a) * R, o: clamp((T - o[0] + 0.2) * 4) * (1 - out) });
    s.ws.forEach((n, i) => {
      const p = E.outBack(prog(T, o[i] - 0.05, 0.5)); const x = Math.cos(ang(i)) * (R + (V ? 0 : 230) * Math.abs(Math.cos(ang(i)))), y = Math.sin(ang(i)) * (R + 70);
      const lit = Math.abs(((pos % 4) + 4) % 4 - i) < 0.5 || (i === 0 && pos % 4 > 3.5);
      n.style.color = i === 3 ? '#9DB0FF' : (lit ? '#fff' : 'rgba(236,234,248,.55)');
      tr(n, { x: V ? x * 0.55 : x, y: V ? y * 1.1 : y, s: 0.85 + 0.15 * clamp(p), o: clamp(p) * (1 - out), blur: (1 - clamp(p)) * 8 });
    });
  });

  // 11 — CTA
  S(53.0, 60.01, root => {
    const amb = card(root, CARD + 'sf-activity.png', 2400);
    const halo = el('div', 'c', root); halo.style.cssText += 'width:1000px;height:1000px;border-radius:50%;background:radial-gradient(circle, rgba(124,140,255,.35), rgba(124,140,255,0) 62%);';
    const logo = el('div', 'c', root, LOGO()); logo.style.cssText += `width:${V ? 190 : 160}px;height:${V ? 190 : 160}px;filter:drop-shadow(0 30px 60px rgba(107,124,246,.5));`;
    const name = el('div', 'c', root, 'StudyFlow'); name.style.cssText += `font-size:${V ? 160 : 160}px;font-weight:800;letter-spacing:-0.05em;white-space:nowrap;`;
    const tag = text(root, 'Deep work, <em class="serif accent">measured.</em>', 't-head', `font-size:${V ? 72 : 66}px;white-space:nowrap`);
    const url = el('div', 'c pill', root, `<span style="width:12px;height:12px;border-radius:50%;background:#9DB0FF;box-shadow:0 0 16px #9DB0FF"></span>studyflow-v1r4v.vercel.app`);
    url.style.cssText += `font-size:${V ? 38 : 34}px;font-weight:600;white-space:nowrap;`;
    return { amb, halo, logo, name, tag, url };
  }, (t, s, T) => {
    const p = E.outExpo(prog(t, 0, 1.1));
    tr(s.amb.c, { y: V ? 0 : 60, z: -900, rx: 55, s: 1.4 + t * 0.03, o: 0.14 * p, blur: 6 });
    tr(s.halo, { y: V ? -280 : -200, s: 0.6 + p * 0.5, o: p * 0.8 });
    tr(s.logo, { y: V ? -300 : -230, s: (0.7 + 0.3 * p) * punch(T, [53.0], 0.03), rz: (1 - p) * -20, o: p, blur: (1 - p) * 16 });
    const n = E.out5(prog(T, VO.cta[0] - 0.05, 0.8)); tr(s.name, { y: (V ? -50 : -30) + (1 - n) * 50, o: n, blur: (1 - n) * 12 });
    revealWords(s.tag, T, VO.cta[1], { stagger: 0.1 }); tr(s.tag, { y: V ? 110 : 115 });
    const u = E.outBack(prog(T, 56.2, 0.7)); tr(s.url, { y: (V ? 270 : 250) + (1 - clamp(u)) * 30, s: 0.9 + 0.1 * u, o: clamp(u) });
  });

  film({
    W, H, duration: 60, scenes,
    bg: (t, a, b) => {
      const k = t < 8.5 ? 0.3 : t > 53 ? 0.9 : 0.6;
      a.style.background = 'radial-gradient(circle, rgba(107,124,246,.32), transparent 60%)';
      b.style.background = 'radial-gradient(circle, rgba(245,181,68,.10), transparent 60%)';
      tr(a, { x: Math.sin(t * 0.2) * 500 - 280, y: Math.cos(t * 0.15) * 260 - 240, o: k });
      tr(b, { x: Math.cos(t * 0.12) * 500 + 420, y: Math.sin(t * 0.18) * 260 + 300, o: k * 0.8 });
    },
  });
}
