// Seekable motion engine: every frame is a pure function of time.
// window.seek(t) draws that exact moment and resolves once every image on screen is decoded.
export const E = {
  in3: t => t * t * t,
  out3: t => 1 - (1 - t) ** 3,
  out5: t => 1 - (1 - t) ** 5,
  outExpo: t => (t >= 1 ? 1 : 1 - 2 ** (-10 * t)),
  inExpo: t => (t <= 0 ? 0 : 2 ** (10 * t - 10)),
  inOut3: t => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  inOut5: t => (t < 0.5 ? 16 * t ** 5 : 1 - (-2 * t + 2) ** 5 / 2),
  inOutSine: t => -(Math.cos(Math.PI * t) - 1) / 2,
  outBack: t => { const c1 = 1.4, c3 = c1 + 1; return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2; },
  lin: t => t,
};
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const prog = (t, a, d) => clamp((t - a) / d);

// keyframes: [[time, value, ease?], ...] — ease on a key applies to the segment arriving at it.
export function kf(t, keys, ease = E.inOut3) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    if (t <= keys[i][0]) {
      const [t0, v0] = keys[i - 1], [t1, v1, e] = keys[i];
      return v0 + (v1 - v0) * (e || ease)((t - t0) / (t1 - t0));
    }
  }
  return keys[keys.length - 1][1];
}

export function el(tag, cls, parent, html) {
  const n = document.createElement(tag); if (cls) n.className = cls;
  if (html != null) n.innerHTML = html; if (parent) parent.appendChild(n); return n;
}

// transform; elements with class "c" are centred on their (left, top) anchor
export function tr(n, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1, sx = 1, sy = 1, o = 1, blur = 0, bright = 1 } = {}) {
  const c = n.classList.contains('c') ? 'translate(-50%,-50%) ' : '';
  n.style.transform = `${c}translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,${z.toFixed(2)}px) rotateX(${rx.toFixed(3)}deg) rotateY(${ry.toFixed(3)}deg) rotateZ(${rz.toFixed(3)}deg) scale(${(s * sx).toFixed(4)},${(s * sy).toFixed(4)})`;
  n.style.opacity = clamp(o).toFixed(3);
  const f = []; if (blur > 0.08) f.push(`blur(${blur.toFixed(2)}px)`); if (bright !== 1) f.push(`brightness(${bright.toFixed(3)})`);
  n.style.filter = f.length ? f.join(' ') : 'none';
}

// ---------- image loading that the renderer can wait on ----------
const pending = new Set();
export function setSrc(img, src) {
  if (img.dataset.src === src) return;
  img.dataset.src = src; img.src = src;
  const p = img.decode().catch(() => {}); pending.add(p); p.finally(() => pending.delete(p));
}

// footage: a folder of f00001.jpg frames at 30 fps; map: [[sceneT, footageSec], ...] piecewise-linear
export const META = {};
export async function loadMeta(names) {
  await Promise.all(names.map(async n => { META[n] = await (await fetch(`../footage/${n}/meta.json`)).json(); }));
}
export function seq(name, parent, cls = '') {
  const img = el('img', 'seq ' + cls, parent); img.decoding = 'sync';
  return {
    img,
    at(sec) { const m = META[name]; const f = clamp(Math.round(sec * 30) + 1, 1, m.frames); setSrc(img, `../footage/${name}/f${String(f).padStart(5, '0')}.jpg`); },
    map(t, keys) { this.at(kf(t, keys, E.lin)); },
  };
}
export function img(src, parent, cls = '') { const i = el('img', cls, parent); setSrc(i, src); return i; }

// ---------- device frames ----------
export function phone(parent, w = 400) {
  const h = Math.round(w * 844 / 390), b = Math.round(w * 0.035);
  const f = el('div', 'phone c', parent);
  f.style.cssText += `width:${w + 2 * b}px;height:${h + 2 * b}px;padding:${b}px;border-radius:${Math.round(w * 0.16)}px;`;
  const scr = el('div', 'screen', f); scr.style.borderRadius = Math.round(w * 0.135) + 'px';
  const island = el('div', 'island', f); island.style.cssText = `width:${w * 0.3}px;height:${w * 0.085}px;top:${b + w * 0.03}px;`;
  return { frame: f, screen: scr };
}
export function browser(parent, w = 1440, h = 900, title = '') {
  const f = el('div', 'browser c', parent); f.style.width = w + 'px';
  el('div', 'bbar', f, `<i></i><i></i><i></i><span>${title}</span>`);
  const scr = el('div', 'bscreen', f); scr.style.height = h + 'px';
  return { frame: f, screen: scr };
}

// ---------- kinetic type ----------
// splits text into word spans (keeps <em> runs as single words)
export function words(parent, html, cls = '') {
  const n = el('div', 'words ' + cls, parent);
  const tmp = document.createElement('div'); tmp.innerHTML = html;
  const out = [];
  const walk = (node, wrap) => {
    for (const ch of [...node.childNodes]) {
      if (ch.nodeType === 3) {
        for (const w of ch.textContent.split(/(\s+)/)) {
          if (!w) continue;
          if (/^\s+$/.test(w)) { n.appendChild(document.createTextNode(' ')); continue; }
          const s = el('span', 'w', null); s.textContent = w;
          if (wrap) { const e = document.createElement(wrap.tagName); e.className = wrap.className; e.appendChild(s); n.appendChild(e); } else n.appendChild(s);
          out.push(s);
        }
      } else if (ch.tagName === 'BR') n.appendChild(document.createElement('br'));
      else walk(ch, ch);
    }
  };
  walk(tmp, null); n._w = out; return n;
}
// reveal words: rise from y with blur, staggered
export function revealWords(n, t, at, { stagger = 0.07, dur = 0.55, y = 40, blur = 10, out = null, outDur = 0.35 } = {}) {
  n._w.forEach((w, i) => {
    const p = E.out5(prog(t, at + i * stagger, dur));
    let o = p, yy = (1 - p) * y, b = (1 - p) * blur;
    if (out != null) { const q = E.in3(prog(t, out + i * 0.03, outDur)); o *= 1 - q; yy -= q * y * 0.6; b += q * blur; }
    w.style.opacity = o.toFixed(3); w.style.transform = `translateY(${yy.toFixed(2)}px)`;
    w.style.filter = b > 0.1 ? `blur(${b.toFixed(2)}px)` : 'none';
  });
}

// ---------- film: scenes + global layers ----------
export function film({ W, H, duration, scenes, bg }) {
  const stage = document.getElementById('stage');
  stage.style.width = W + 'px'; stage.style.height = H + 'px';
  const fit = () => { if (new URLSearchParams(location.search).has('render')) return; const s = Math.min(innerWidth / W, innerHeight / H); stage.style.transform = `scale(${s})`; };
  fit(); addEventListener('resize', fit);
  const back = el('div', 'bg', stage);
  const glowA = el('div', 'glow', back), glowB = el('div', 'glow', back);
  const built = scenes.map(sc => { const root = el('div', 'scene', stage); root.style.display = 'none'; return { sc, root, st: sc.build(root) }; });
  const grain = el('div', 'grain', stage); el('div', 'vignette', stage);
  async function seek(t) {
    for (const b of built) {
      const on = t >= b.sc.start && t < b.sc.end;
      b.root.style.display = on ? 'block' : 'none';
      if (on) b.sc.update(t - b.sc.start, b.st, t);
    }
    bg && bg(t, glowA, glowB);
    grain.style.backgroundPosition = `${(Math.floor(t * 24) * 137) % 256}px ${(Math.floor(t * 24) * 61) % 256}px`;
    await new Promise(r => requestAnimationFrame(() => r()));
    while (pending.size) await Promise.all([...pending]);
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  }
  window.seek = seek; window.DURATION = duration;
  const q = new URLSearchParams(location.search);
  if (!q.has('render')) {
    let t0 = performance.now(), busy = false; const start = parseFloat(q.get('t') || '0');
    if (q.has('still')) { seek(start); return; }
    const loop = async () => { if (!busy) { busy = true; const t = (start + (performance.now() - t0) / 1000) % duration; await seek(t); busy = false; } requestAnimationFrame(loop); };
    loop();
  }
  window.READY = true;
}

// beat punch: decaying scale bump after each hit time
export function punch(t, hits, amt = 0.02, decay = 0.25) {
  let s = 0; for (const h of hits) { if (t >= h && t < h + decay * 3) s += amt * Math.exp(-(t - h) / decay); } return 1 + s;
}
