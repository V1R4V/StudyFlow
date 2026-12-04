const STORAGE_KEY = 'studyflow-tactile-sound';
const PROFILE_KEY = 'studyflow-tactile-profile';
const CONTROL = 'button, a[href], input[type="checkbox"], input[type="radio"], [role="button"], [role="switch"], [role="radio"], [role="tab"]';
const PROFILES = { brown: { frequency: 430, duration: .045, volume: .018 }, white: { frequency: 760, duration: .032, volume: .014 }, soft: { frequency: 290, duration: .05, volume: .011 } };

export function readSoundProfile(storage = globalThis.localStorage) {
  try { const value = storage?.getItem(PROFILE_KEY); return Object.hasOwn(PROFILES, value) ? value : 'brown'; } catch { return 'brown'; }
}

export function setSoundProfile(profile, storage = globalThis.localStorage) {
  if (!Object.hasOwn(PROFILES, profile)) throw new Error('Unknown sound style.');
  storage.setItem(PROFILE_KEY, profile);
}

export function soundParameters(profile, kind = 'button', random = Math.random()) {
  const base = PROFILES[profile] || PROFILES.brown;
  const variation = .94 + Math.max(0, Math.min(1, random)) * .12;
  const weight = kind === 'switch' ? .84 : kind === 'tab' ? 1.12 : 1;
  return { frequency: base.frequency * variation * weight, duration: base.duration, volume: base.volume };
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
  return !!control && !control.disabled && control.getAttribute?.('aria-disabled') !== 'true';
}

// One quiet, short mechanical tap per physical control activation. The audio
// context is created lazily inside the click gesture, never on page load.
export function installTactileSounds({ document = globalThis.document, window = globalThis.window, storage = globalThis.localStorage } = {}) {
  let context;
  let lastPlayed = 0;
  const onClick = event => {
    if (!shouldPlayTactileSound(event, readTactileSound(storage), window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)) return;
    const now = Date.now();
    if (now - lastPlayed < 80) return;
    lastPlayed = now;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      context ||= new AudioContext();
      if (context.state === 'suspended') void context.resume().catch(() => {});
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const start = context.currentTime;
      oscillator.type = 'triangle';
      const control = event.target.closest(CONTROL);
      const kind = control.matches?.('input[type="checkbox"], [role="switch"]') ? 'switch' : control.matches?.('[role="tab"], input[type="radio"], [role="radio"]') ? 'tab' : 'button';
      const sound = soundParameters(readSoundProfile(storage), kind);
      oscillator.frequency.setValueAtTime(sound.frequency, start);
      oscillator.frequency.exponentialRampToValueAtTime(sound.frequency * .55, start + sound.duration * .8);
      gain.gain.setValueAtTime(sound.volume, start);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + sound.duration);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(start);
      oscillator.stop(start + sound.duration + .005);
      oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
    } catch { /* Sound is optional and must never block the control. */ }
  };
  document.addEventListener('click', onClick);
  return () => { document.removeEventListener('click', onClick); if (context) void context.close().catch(() => {}); };
}
