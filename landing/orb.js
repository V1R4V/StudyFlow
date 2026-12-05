// The Focus Core: StudyFlow's hero object, drawn live with a hand-written
// WebGL ray marcher (no 3D library, so no new packages). A chromatic orange
// core sits inside the dial bezel and a thin orbit ring. Scroll turns the
// rings and pulls the camera in; the pointer tilts the bezel.
//
// Calm by design: it pauses off screen and in background tabs, lowers its own
// resolution on slow machines, and draws a single still frame when the
// visitor asks for reduced motion.
const VERT = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;
const FRAG = `
precision highp float;
uniform vec2 uRes;
uniform float uTime;
uniform float uScroll;
uniform vec2 uPointer;

mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

float sdTorus(vec3 p, vec2 t) {
  vec2 q = vec2(length(p.xz) - t.x, p.y);
  return length(q) - t.y;
}

vec2 map(vec3 p) {
  vec3 q = p;
  q.xz *= rot(uTime * 0.16 + uScroll * 2.2);
  q.xy *= rot(uTime * 0.07);
  float wob = sin(q.x * 2.6 + uTime * 0.9) * sin(q.y * 2.3 - uTime * 0.7) * sin(q.z * 2.9 + uTime * 0.5);
  float core = length(q) - (1.0 + 0.05 * wob);

  vec3 r = p;
  r.yz *= rot(1.18 + uPointer.y * 0.18 - uScroll * 0.7);
  r.xy *= rot(0.38 + uPointer.x * 0.22 + uScroll * 1.3);
  float bezel = sdTorus(r, vec2(1.6, 0.06));

  vec3 r2 = p;
  r2.xz *= rot(-uTime * 0.12);
  r2.yz *= rot(-0.95 + uScroll * 0.9);
  r2.xy *= rot(-0.55);
  float orbit = sdTorus(r2, vec2(2.08, 0.016));

  vec2 res = vec2(core, 0.0);
  if (bezel < res.x) res = vec2(bezel, 1.0);
  if (orbit < res.x) res = vec2(orbit, 2.0);
  return res;
}

vec3 calcNormal(vec3 p) {
  const vec2 k = vec2(1.0, -1.0);
  const float h = 0.0015;
  return normalize(
    k.xyy * map(p + k.xyy * h).x +
    k.yyx * map(p + k.yyx * h).x +
    k.yxy * map(p + k.yxy * h).x +
    k.xxx * map(p + k.xxx * h).x);
}

// A warm studio: a peach softbox overhead, an orange key light, a coral rim
// and a faint floor bounce. Everything reflective picks its colour from here.
vec3 env(vec3 d) {
  vec3 col = vec3(0.025, 0.017, 0.014);
  col += vec3(1.0, 0.86, 0.72) * smoothstep(0.5, 0.96, d.y) * 1.7;
  col += vec3(1.0, 0.42, 0.08) * pow(max(dot(d, normalize(vec3(-0.85, 0.25, 0.55))), 0.0), 5.0) * 2.4;
  col += vec3(1.0, 0.3, 0.32) * pow(max(dot(d, normalize(vec3(0.9, 0.05, -0.45))), 0.0), 7.0) * 1.3;
  col += vec3(0.65, 0.22, 0.05) * smoothstep(0.0, -0.85, d.y) * 0.4;
  col += vec3(1.0, 0.72, 0.42) * exp(-abs(d.y - 0.08) * 16.0) * 0.3;
  return col;
}

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / min(uRes.x, uRes.y);
  vec3 ro = vec3(0.0, 0.0, 5.4 - uScroll * 0.9);
  ro.xz *= rot(uPointer.x * 0.12);
  ro.yz *= rot(-uPointer.y * 0.08);
  vec3 ta = vec3(0.0);
  vec3 ww = normalize(ta - ro);
  vec3 uu = normalize(cross(ww, vec3(0.0, 1.0, 0.0)));
  vec3 vv = cross(uu, ww);
  // A wide enough lens that the orbit ring never touches the canvas edge.
  vec3 rd = normalize(uv.x * uu + uv.y * vv + 1.05 * ww);

  float t = 0.0;
  float glow = 0.0;
  vec2 hit = vec2(-1.0);
  // Skip the march for rays that miss the scene's bounding sphere.
  float b = dot(ro, rd);
  float c = dot(ro, ro) - 2.25 * 2.25;
  float disc = b * b - c;
  if (disc > 0.0) {
    t = max(0.0, -b - sqrt(disc));
    for (int i = 0; i < 80; i++) {
      vec3 p = ro + rd * t;
      vec2 h = map(p);
      glow += exp(-h.x * 7.0) * 0.012;
      if (h.x < 0.0012) { hit = vec2(t, h.y); break; }
      t += h.x * 0.9;
      if (t > 9.0) break;
    }
  }

  vec3 col = vec3(0.0);
  float alpha = 0.0;
  if (hit.x > 0.0) {
    vec3 p = ro + rd * hit.x;
    vec3 n = calcNormal(p);
    vec3 R = reflect(rd, n);
    float fres = pow(1.0 - max(dot(-rd, n), 0.0), 3.0);
    // Chromatic dispersion: each channel reads the studio a little apart.
    vec3 disp = vec3(
      env(normalize(R + vec3(0.07, 0.02, 0.0))).r,
      env(R).g,
      env(normalize(R - vec3(0.07, 0.02, 0.0))).b);
    if (hit.y < 0.5) {
      vec3 base = vec3(0.98, 0.34, 0.045);
      vec3 L = normalize(vec3(-0.55, 0.7, 0.6));
      float diff = max(dot(n, L), 0.0);
      float spec = pow(max(dot(R, L), 0.0), 24.0);
      col = base * (0.1 + 0.6 * diff);
      col += disp * mix(base * 0.8, vec3(1.0, 0.85, 0.72), fres) * 0.6;
      col += vec3(1.0, 0.45, 0.15) * pow(fres, 2.0) * 0.7;
      col += vec3(1.0, 0.9, 0.8) * spec * 1.2;
    } else if (hit.y < 1.5) {
      vec3 gold = vec3(1.0, 0.74, 0.5);
      col = disp * mix(gold, vec3(1.0), fres * 0.6) * 1.1;
    } else {
      col = vec3(1.0, 0.52, 0.16) * 1.6;
    }
    alpha = 1.0;
  }

  vec3 halo = vec3(1.0, 0.45, 0.12) * glow;
  col += halo * (1.0 - alpha);
  alpha = max(alpha, clamp(glow * 0.9, 0.0, 1.0));

  col = 1.0 - exp(-col * 1.25);
  col = pow(col, vec3(0.4545));
  gl_FragColor = vec4(col * alpha, alpha);
}
`;
function compile(gl, type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        const log = gl.getShaderInfoLog(s);
        gl.deleteShader(s);
        throw new Error(log || 'shader compile failed');
    }
    return s;
}
/**
 * Start the orb on a canvas. Returns { destroy } or null when WebGL is
 * unavailable, so the caller can show the CSS fallback instead.
 * @param {HTMLCanvasElement} canvas
 * @param {{ getScroll?: () => number, reduced?: boolean }} opts
 */
export function createOrb(canvas, { getScroll = () => 0, reduced = false } = {}) {
    let gl;
    try {
        gl = canvas.getContext('webgl', {
            alpha: true,
            premultipliedAlpha: true,
            antialias: false,
            depth: false,
            stencil: false,
            powerPreference: 'high-performance',
        });
    }
    catch {
        gl = null;
    }
    if (!gl)
        return null;
    let program;
    try {
        program = gl.createProgram();
        gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERT));
        gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAG));
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS))
            throw new Error('link failed');
    }
    catch {
        return null;
    }
    gl.useProgram(program);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const aPos = gl.getAttribLocation(program, 'aPos');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
    const uRes = gl.getUniformLocation(program, 'uRes');
    const uTime = gl.getUniformLocation(program, 'uTime');
    const uScroll = gl.getUniformLocation(program, 'uScroll');
    const uPointer = gl.getUniformLocation(program, 'uPointer');
    // Render below device resolution and let CSS scale up: the object is soft
    // and glowing, so this is invisible and keeps laptops cool.
    let quality = 0.8;
    let raf = 0;
    let visible = true;
    let pageVisible = !document.hidden;
    let destroyed = false;
    let lost = false;
    const start = performance.now();
    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    let scroll = getScroll();
    const frameTimes = [];
    let last = start;
    function resize() {
        const rect = canvas.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        const w = Math.max(1, Math.round(rect.width * dpr * quality));
        const h = Math.max(1, Math.round(rect.height * dpr * quality));
        if (canvas.width !== w || canvas.height !== h) {
            canvas.width = w;
            canvas.height = h;
            gl.viewport(0, 0, w, h);
        }
    }
    function draw(now) {
        if (lost)
            return;
        resize();
        const time = reduced ? 2.4 : (now - start) / 1000;
        pointer.x += (pointer.tx - pointer.x) * 0.06;
        pointer.y += (pointer.ty - pointer.y) * 0.06;
        const target = getScroll();
        scroll += (target - scroll) * (reduced ? 1 : 0.12);
        gl.uniform2f(uRes, canvas.width, canvas.height);
        gl.uniform1f(uTime, time);
        gl.uniform1f(uScroll, scroll);
        gl.uniform2f(uPointer, pointer.x, pointer.y);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    function adapt(now) {
        const dt = now - last;
        last = now;
        if (dt > 200)
            return; // tab switch or hitch; not a real frame
        frameTimes.push(dt);
        if (frameTimes.length < 40)
            return;
        const avg = frameTimes.reduce((a, b) => a + b, 0) / frameTimes.length;
        frameTimes.length = 0;
        if (avg > 24 && quality > 0.45)
            quality = Math.max(0.45, quality - 0.15);
        else if (avg < 14 && quality < 0.8)
            quality = Math.min(0.8, quality + 0.05);
    }
    function loop(now) {
        raf = 0;
        if (destroyed || !visible || !pageVisible)
            return;
        adapt(now);
        draw(now);
        raf = requestAnimationFrame(loop);
    }
    function kick() {
        if (reduced) {
            draw(performance.now());
            return;
        }
        if (!raf && visible && pageVisible && !destroyed) {
            last = performance.now();
            raf = requestAnimationFrame(loop);
        }
    }
    const io = new IntersectionObserver(entries => {
        visible = entries.some(e => e.isIntersecting);
        kick();
    });
    io.observe(canvas);
    const ro = new ResizeObserver(() => { if (reduced)
        draw(performance.now()); });
    ro.observe(canvas);
    function onVisibility() {
        pageVisible = !document.hidden;
        kick();
    }
    function onPointer(e) {
        pointer.tx = (e.clientX / window.innerWidth) * 2 - 1;
        pointer.ty = (e.clientY / window.innerHeight) * 2 - 1;
    }
    function onLost(e) {
        e.preventDefault();
        lost = true;
        canvas.dispatchEvent(new CustomEvent('orb-lost', { bubbles: true }));
    }
    document.addEventListener('visibilitychange', onVisibility);
    canvas.addEventListener('webglcontextlost', onLost);
    if (!reduced)
        window.addEventListener('pointermove', onPointer, { passive: true });
    kick();
    return {
        destroy() {
            destroyed = true;
            if (raf)
                cancelAnimationFrame(raf);
            io.disconnect();
            ro.disconnect();
            document.removeEventListener('visibilitychange', onVisibility);
            canvas.removeEventListener('webglcontextlost', onLost);
            window.removeEventListener('pointermove', onPointer);
            // No loseContext(): React's dev StrictMode remounts on the same canvas.
        },
    };
}
