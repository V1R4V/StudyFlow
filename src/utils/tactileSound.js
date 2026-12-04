const STORAGE_KEY = 'studyflow-tactile-sound';
const PROFILE_KEY = 'studyflow-tactile-profile';
const CONTROL = 'button, a[href], input[type="checkbox"], input[type="radio"], [role="button"], [role="switch"], [role="radio"], [role="tab"]';
// Recorded switch samples in public/sounds (see the README there). `gain` keeps the profiles at similar loudness.
const PROFILES = { brown: { press: 6, release: 3, gain: 1 }, red: { press: 6, release: 3, gain: 1 }, clicky: { press: 6, release: 0, gain: .85 }, soft: { press: 6, release: 0, gain: .6 } };
const LEGACY_PROFILES = { white: 'clicky' };
const KINDS = { button: { rate: 1, gain: 1 }, switch: { rate: .94, gain: .8 }, tab: { rate: 1.03, gain: .9 } };
const MASTER_GAIN = .45;
const RELEASE_GAIN = .5; // -6 dB against the press
const MIN_GAP = 70; // ms; faster hits are skipped
const QUIET_GAP = 300; // ms of quiet that ends a burst
const DUCK = .85; // each hit inside a burst is this much quieter than the last
const DUCK_FLOOR = .35;
const MAX_VOICES = 3;
const PENDING_MS = 400; // a press whose samples were still loading plays if they arrive this fast
const RETRY_MS = 30000;

export function readSoundProfile(storage = globalThis.localStorage) {
  try {
    const value = storage?.getItem(PROFILE_KEY);
    const profile = LEGACY_PROFILES[value] ?? value;
    return Object.hasOwn(PROFILES, profile) ? profile : 'brown';
  } catch { return 'brown'; }
}

export function setSoundProfile(profile, storage = globalThis.localStorage) {
  if (!Object.hasOwn(PROFILES, profile)) throw new Error('Unknown sound style.');
  storage.setItem(PROFILE_KEY, profile);
}

// Per-hit playback rate (about +/-3%) and gain (+/-1.5 dB) around the profile and control-kind character.
export function soundParameters(profile, kind = 'button', random = Math.random) {
  const base = PROFILES[profile] || PROFILES.brown;
  const character = KINDS[kind] || KINDS.button;
  return { rate: character.rate * (.97 + random() * .06), gain: base.gain * character.gain * 10 ** ((random() * 3 - 1.5) / 20) };
}

// Random take that avoids the last two played, so repeated clicks never repeat one sample back to back.
export function pickTake(count, recent = [], random = Math.random()) {
  if (count <= 1) return 0;
  const blocked = recent.slice(-Math.min(2, count - 1));
  const choices = Array.from({ length: count }, (_, index) => index).filter(index => !blocked.includes(index));
  return choices[Math.min(choices.length - 1, Math.floor(random * choices.length))];
}

// Burst guard: hits under MIN_GAP are skipped; each hit inside a burst is quieter; QUIET_GAP of silence resets it.
export function nextBurst(state, now) {
  const gap = now - state.last;
  if (gap < MIN_GAP) return { play: false, gain: 0, state };
  const level = gap >= QUIET_GAP ? 0 : state.level + 1;
  return { play: true, gain: Math.max(DUCK_FLOOR, DUCK ** level), state: { last: now, level } };
}

export function readTactileSound(storage = globalThis.localStorage) {
  try { return storage?.getItem(STORAGE_KEY) === 'on'; } catch { return false; }
}

export function setTactileSound(enabled, storage = globalThis.localStorage) {
  storage.setItem(STORAGE_KEY, enabled ? 'on' : 'off');
}

export function shouldPlayTactileSound(event, enabled, reducedMotion) {
  if (!enabled || reducedMotion || !event.isTrusted) return false;
  const control = event.target?.closest?.(CONTROL);
  return !!control && !control.disabled && control.getAttribute?.('aria-disabled') !== 'true' && !control.closest?.('[data-no-tactile-sound]');
}

function controlKind(control) {
  return control.matches?.('input[type="checkbox"], [role="switch"]') ? 'switch' : control.matches?.('[role="tab"], input[type="radio"], [role="radio"]') ? 'tab' : 'button';
}

// Samples are fetched and decoded on the first enabled hit, never on page load. Everything is best-effort.
function createEngine(window) {
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  const base = import.meta.env?.BASE_URL ?? '/';
  const loads = new Map();
  const recent = new Map();
  let context; let master; let active = 0; let burst = { last: -Infinity, level: 0 }; let lastGain = 0; let lastKind = 'button';

  function ensureContext() {
    if (!AudioContext) return null;
    if (!context) { context = new AudioContext(); master = context.createGain(); master.gain.value = MASTER_GAIN; master.connect(context.destination); }
    if (context.state === 'suspended') void context.resume().catch(() => {});
    return context;
  }
  function load(profile) {
    const cached = loads.get(profile);
    if (cached && !(cached.failedAt && Date.now() - cached.failedAt > RETRY_MS)) return cached.promise;
    const decode = async path => context.decodeAudioData(await (await window.fetch(`${base}sounds/${path}.wav`)).arrayBuffer());
    const { press, release } = PROFILES[profile];
    const entry = { promise: Promise.all([
      Promise.all(Array.from({ length: press }, (_, i) => decode(`${profile}-${i + 1}`))),
      Promise.all(Array.from({ length: release }, (_, i) => decode(`${profile}-up-${i + 1}`))),
    ]).then(([presses, releases]) => ({ presses, releases }), () => { entry.failedAt = Date.now(); return null; }) };
    loads.set(profile, entry);
    return entry.promise;
  }
  function voice(buffer, rate, gain) {
    if (active >= MAX_VOICES) return;
    const source = context.createBufferSource();
    const node = context.createGain();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    node.gain.value = gain;
    source.connect(node);
    node.connect(master);
    active += 1;
    source.onended = () => { active -= 1; source.disconnect(); node.disconnect(); };
    source.start();
  }
  function play(profile, kind, pick, gainScale) {
    if (!ensureContext()) return;
    const requested = Date.now();
    load(profile).then(samples => {
      if (!samples || Date.now() - requested > PENDING_MS) return;
      const list = pick === 'release' ? samples.releases : samples.presses;
      if (!list.length) return;
      const history = recent.get(pick + profile) || [];
      const take = pickTake(list.length, history);
      recent.set(pick + profile, [...history, take].slice(-2));
      const sound = soundParameters(profile, kind);
      voice(list[take], sound.rate, sound.gain * gainScale);
    }).catch(() => {});
  }

  return {
    press(profile, kind = 'button', force = false) {
      try {
        let gain = 1;
        if (!force) {
          const next = nextBurst(burst, Date.now());
          if (!next.play) { lastGain = 0; return; }
          burst = next.state; gain = next.gain;
        }
        lastGain = gain; lastKind = kind;
        play(profile, kind, 'press', gain);
      } catch { /* Sound is optional and must never block the control. */ }
    },
    release(profile) {
      try { if (lastGain && PROFILES[profile].release) play(profile, lastKind, 'release', lastGain * RELEASE_GAIN); lastGain = 0; } catch { /* optional */ }
    },
    close() { if (context) void context.close().catch(() => {}); context = null; },
  };
}

let shared = null;
const reduced = window => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// Plays three presses of a profile, 140 ms apart, for the Settings "Play sample" button.
export function previewSoundProfile(profile, { window = globalThis.window } = {}) {
  try {
    if (!Object.hasOwn(PROFILES, profile) || reduced(window)) return;
    shared ||= createEngine(window);
    const engine = shared;
    [0, 140, 280].forEach(delay => setTimeout(() => engine.press(profile, 'button', true), delay));
  } catch { /* Sound is optional. */ }
}

// Press sample on pointerdown (instant feedback), a quieter release on pointerup when the profile has one,
// and a single press for keyboard activation (a click with no pointer, detail 0).
export function installTactileSounds({ document = globalThis.document, window = globalThis.window, storage = globalThis.localStorage } = {}) {
  shared ||= createEngine(window);
  const engine = shared;
  const eligible = event => shouldPlayTactileSound(event, readTactileSound(storage), reduced(window));
  const onPointerDown = event => {
    if (event.button > 0 || !eligible(event)) return;
    engine.press(readSoundProfile(storage), controlKind(event.target.closest(CONTROL)));
  };
  const onPointerUp = () => engine.release(readSoundProfile(storage));
  const onClick = event => {
    if (event.detail || !eligible(event)) return;
    engine.press(readSoundProfile(storage), controlKind(event.target.closest(CONTROL)));
  };
  document.addEventListener('pointerdown', onPointerDown);
  document.addEventListener('pointerup', onPointerUp);
  document.addEventListener('click', onClick);
  return () => {
    document.removeEventListener('pointerdown', onPointerDown);
    document.removeEventListener('pointerup', onPointerUp);
    document.removeEventListener('click', onClick);
    engine.close();
    if (shared === engine) shared = null;
  };
}
