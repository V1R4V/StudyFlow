const STORAGE_KEY = 'studyflow-tactile-sound';
const CONTROL = 'button, a[href], input[type="checkbox"], input[type="radio"], [role="button"], [role="switch"], [role="radio"], [role="tab"]';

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
      oscillator.frequency.setValueAtTime(520, start);
      oscillator.frequency.exponentialRampToValueAtTime(260, start + 0.035);
      gain.gain.setValueAtTime(0.022, start);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.045);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(start);
      oscillator.stop(start + 0.05);
      oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
    } catch { /* Sound is optional and must never block the control. */ }
  };
  document.addEventListener('click', onClick);
  return () => { document.removeEventListener('click', onClick); if (context) void context.close().catch(() => {}); };
}
