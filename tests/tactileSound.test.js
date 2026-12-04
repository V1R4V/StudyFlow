import test from 'node:test';
import assert from 'node:assert/strict';
import { readTactileSound, setTactileSound, readSoundProfile, setSoundProfile, soundParameters, pickTake, nextBurst, shouldPlayTactileSound, installTactileSounds } from '../src/utils/tactileSound.js';

const memory = (initial = {}) => { const values = new Map(Object.entries(initial)); return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) }; };

test('sound profile selection is persisted, rejects unknown profiles and migrates the old white style', () => {
  const storage = memory();
  assert.equal(readSoundProfile(storage), 'brown');
  setSoundProfile('red', storage);
  assert.equal(readSoundProfile(storage), 'red');
  assert.throws(() => setSoundProfile('invalid', storage));
  assert.throws(() => setSoundProfile('white', storage));
  assert.equal(readSoundProfile(memory({ 'studyflow-tactile-profile': 'white' })), 'clicky');
  assert.equal(readSoundProfile(memory({ 'studyflow-tactile-profile': 'nonsense' })), 'brown');
});

test('per-hit variation stays within about 3% rate and 1.5 dB gain, and control kinds differ', () => {
  const at = value => () => value;
  const low = soundParameters('brown', 'button', at(0));
  const high = soundParameters('brown', 'button', at(1));
  assert.ok(Math.abs(low.rate - .97) < 1e-9 && Math.abs(high.rate - 1.03) < 1e-9);
  assert.ok(Math.abs(20 * Math.log10(high.gain / low.gain) - 3) < 1e-9);
  assert.ok(soundParameters('brown', 'switch', at(.5)).rate < soundParameters('brown', 'button', at(.5)).rate);
  assert.ok(soundParameters('brown', 'tab', at(.5)).rate > soundParameters('brown', 'button', at(.5)).rate);
  assert.ok(soundParameters('soft', 'button', at(.5)).gain < soundParameters('brown', 'button', at(.5)).gain);
});

test('take picker never repeats either of the last two takes', () => {
  assert.equal(pickTake(1, [0]), 0);
  const recent = [];
  for (let i = 0; i < 500; i += 1) {
    const take = pickTake(6, recent, Math.random());
    assert.ok(take >= 0 && take < 6);
    assert.ok(!recent.slice(-2).includes(take));
    recent.push(take);
  }
  assert.equal(new Set(recent).size, 6);
  assert.equal(pickTake(3, [0, 1], 0.999), 2);
  assert.notEqual(pickTake(2, [0, 1], 0.5), 1);
});

test('burst guard skips hits under 70 ms, ducks inside a burst and recovers after 300 ms of quiet', () => {
  let state = { last: -Infinity, level: 0 };
  let hit = nextBurst(state, 1000);
  assert.deepEqual([hit.play, hit.gain], [true, 1]);
  state = hit.state;
  assert.equal(nextBurst(state, 1050).play, false);
  assert.equal(nextBurst(state, 1050).state, state);
  const gains = [];
  for (let now = 1100; now <= 1100 + 8 * 100; now += 100) { hit = nextBurst(state, now); assert.equal(hit.play, true); gains.push(hit.gain); state = hit.state; }
  assert.ok(gains.every((gain, i) => i === 0 || gain <= gains[i - 1]));
  assert.ok(gains[0] < 1 && Math.min(...gains) >= .35);
  hit = nextBurst(state, state.last + 300);
  assert.equal(hit.gain, 1);
});

test('tactile sounds are off by default and survive preference changes', () => {
  const storage = memory();
  assert.equal(readTactileSound(storage), false);
  setTactileSound(true, storage);
  assert.equal(readTactileSound(storage), true);
  setTactileSound(false, storage);
  assert.equal(readTactileSound(storage), false);
});

test('sound is limited to trusted, enabled, non-reduced-motion control activations', () => {
  const event = { isTrusted: true, target: { closest: () => ({}) } };
  assert.equal(shouldPlayTactileSound(event, true, false), true);
  assert.equal(shouldPlayTactileSound({ ...event, isTrusted: false }, true, false), false);
  assert.equal(shouldPlayTactileSound(event, false, false), false);
  assert.equal(shouldPlayTactileSound(event, true, true), false);
  assert.equal(shouldPlayTactileSound({ ...event, target: { closest: () => null } }, true, false), false);
  assert.equal(shouldPlayTactileSound({ ...event, target: { closest: () => ({ disabled: true }) } }, true, false), false);
  assert.equal(shouldPlayTactileSound({ ...event, target: { closest: () => ({ closest: () => ({}) }) } }, true, false), false);
});

test('listeners are removed on cleanup', () => {
  const handlers = new Map();
  const doc = { addEventListener: (name, fn) => handlers.set(name, fn), removeEventListener: (name, fn) => { if (handlers.get(name) === fn) handlers.delete(name); } };
  const cleanup = installTactileSounds({ document: doc, window: { matchMedia: () => ({ matches: false }) }, storage: { getItem: () => 'off' } });
  assert.deepEqual([...handlers.keys()].sort(), ['click', 'pointerdown', 'pointerup']);
  cleanup();
  assert.equal(handlers.size, 0);
});

test('pointer presses load samples lazily and play press then release; keyboard clicks play one press', async () => {
  const handlers = {};
  const fetched = [];
  let contexts = 0; let closed = 0; const starts = [];
  class AudioContext {
    constructor() { contexts += 1; this.destination = {}; this.state = 'running'; }
    createGain() { return { gain: { value: 1 }, connect() {}, disconnect() {} }; }
    createBufferSource() { const source = { playbackRate: { value: 1 }, connect() {}, disconnect() {}, start: () => starts.push(source) }; return source; }
    decodeAudioData(data) { return Promise.resolve({ id: data }); }
    close() { closed += 1; return Promise.resolve(); }
  }
  const window = { AudioContext, matchMedia: () => ({ matches: false }), fetch: url => { fetched.push(url); return Promise.resolve({ arrayBuffer: () => Promise.resolve(url) }); } };
  const doc = { addEventListener: (name, fn) => { handlers[name] = fn; }, removeEventListener() {} };
  const cleanup = installTactileSounds({ document: doc, window, storage: { getItem: key => (key.endsWith('sound') ? 'on' : 'brown') } });
  const target = { closest: () => ({}) };
  assert.equal(contexts, 0);
  assert.equal(fetched.length, 0);
  handlers.pointerdown({ isTrusted: false, target });
  assert.equal(contexts, 0);
  handlers.pointerdown({ isTrusted: true, button: 0, detail: 1, target });
  await new Promise(resolve => setTimeout(resolve, 10));
  assert.equal(contexts, 1);
  assert.equal(fetched.length, 9);
  assert.equal(starts.length, 1);
  handlers.pointerup({});
  await new Promise(resolve => setTimeout(resolve, 10));
  assert.equal(starts.length, 2);
  handlers.click({ isTrusted: true, detail: 1, target });
  await new Promise(resolve => setTimeout(resolve, 10));
  assert.equal(starts.length, 2);
  await new Promise(resolve => setTimeout(resolve, 80));
  handlers.click({ isTrusted: true, detail: 0, target });
  await new Promise(resolve => setTimeout(resolve, 10));
  assert.equal(starts.length, 3);
  cleanup();
  assert.equal(closed, 1);
});
