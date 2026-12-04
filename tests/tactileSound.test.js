import test from 'node:test';
import assert from 'node:assert/strict';
import { readTactileSound, setTactileSound, readSoundProfile, setSoundProfile, soundParameters, shouldPlayTactileSound, installTactileSounds } from '../src/utils/tactileSound.js';

test('sound profile selection is persisted and rejects unknown profiles', () => {
  const values = new Map();
  const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  assert.equal(readSoundProfile(storage), 'brown');
  setSoundProfile('white', storage);
  assert.equal(readSoundProfile(storage), 'white');
  assert.throws(() => setSoundProfile('invalid', storage));
});

test('switch styles and control types produce different bounded sounds', () => {
  const brown = soundParameters('brown', 'button', 0.5);
  const white = soundParameters('white', 'button', 0.5);
  const toggle = soundParameters('brown', 'switch', 0.5);
  assert.notEqual(brown.frequency, white.frequency);
  assert.notEqual(brown.frequency, toggle.frequency);
  assert.ok(soundParameters('brown', 'button', 0).frequency < soundParameters('brown', 'button', 1).frequency);
  assert.ok(white.volume <= 0.025);
});

test('tactile sounds are off by default and survive preference changes', () => {
  const values = new Map();
  const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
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
});

test('listener is removed on cleanup', () => {
  const handlers = new Map();
  const doc = { addEventListener: (name, fn) => handlers.set(name, fn), removeEventListener: (name, fn) => { if (handlers.get(name) === fn) handlers.delete(name); } };
  const cleanup = installTactileSounds({ document: doc, window: { matchMedia: () => ({ matches: false }) }, storage: { getItem: () => 'off' } });
  assert.equal(handlers.has('click'), true);
  cleanup();
  assert.equal(handlers.has('click'), false);
});

test('a real control activation creates a short sound only when enabled', () => {
  let handler;
  let contexts = 0;
  let starts = 0;
  const param = { setValueAtTime() {}, exponentialRampToValueAtTime() {} };
  class AudioContext {
    constructor() { contexts += 1; this.currentTime = 1; this.destination = {}; }
    createOscillator() { return { frequency: param, connect() {}, start() { starts += 1; }, stop() {}, disconnect() {} }; }
    createGain() { return { gain: param, connect() {}, disconnect() {} }; }
    close() { return Promise.resolve(); }
  }
  const doc = { addEventListener: (_, fn) => { handler = fn; }, removeEventListener() {} };
  const cleanup = installTactileSounds({ document: doc, window: { AudioContext, matchMedia: () => ({ matches: false }) }, storage: { getItem: () => 'on' } });
  handler({ isTrusted: false, target: { closest: () => ({}) } });
  assert.equal(contexts, 0);
  handler({ isTrusted: true, target: { closest: () => ({}) } });
  assert.equal(contexts, 1);
  assert.equal(starts, 1);
  cleanup();
});
