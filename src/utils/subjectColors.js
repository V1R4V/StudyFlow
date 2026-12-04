import { useSyncExternalStore } from 'react';
import { getSessionMinutes } from './sessions.js';

// Chart colours for subjects. "desk" swaps each subject's own colour for a
// palette tuned to the orange desk (validated for colour-blind separation in
// both themes); "subject" keeps the colours people picked. Display only: never
// write these back to a subject or session.
const KEY = 'studyflow-chart-colors';
const EVENT = 'studyflow-chart-colors';

export const DESK_PALETTE = {
  light: ['#F26B1D', '#00907F', '#D49A0A', '#C2507E', '#3F6FD1', '#4E8F2A', '#8A55C9', '#B8382A'],
  dark: ['#EE6E22', '#1FAE9A', '#C08A0C', '#DB6A97', '#6E8FE8', '#6BAE44', '#A57BE0', '#E0644F'],
};
// A ninth subject and beyond share one quiet "other" tone rather than reusing a hue.
const OTHER = { light: '#8A8178', dark: '#9E958C' };

export function readChartColors(storage = globalThis.localStorage) {
  try { return storage?.getItem(KEY) === 'subject' ? 'subject' : 'desk'; } catch { return 'desk'; }
}

export function setChartColors(mode, storage = globalThis.localStorage) {
  storage.setItem(KEY, mode === 'subject' ? 'subject' : 'desk');
  globalThis.window?.dispatchEvent(new Event(EVENT));
}

export function deskColor(index, theme = 'light') {
  const palette = DESK_PALETTE[theme === 'dark' ? 'dark' : 'light'];
  return index < palette.length ? palette[index] : OTHER[theme === 'dark' ? 'dark' : 'light'];
}

// Palette slots go to subjects by all-time study time (ties keep creation order), so the subjects
// people actually study get the eight hues, and a range filter never repaints anything.
export function displaySubjects(subjects, mode, theme, sessions = []) {
  if (mode === 'subject') return subjects;
  const minutes = new Map();
  for (const session of sessions) minutes.set(session.subjectId, (minutes.get(session.subjectId) || 0) + getSessionMinutes(session));
  const ranked = subjects.map((subject, index) => ({ id: subject.id, index, minutes: minutes.get(subject.id) || 0 }))
    .sort((a, b) => b.minutes - a.minutes || a.index - b.index);
  const slot = new Map(ranked.map((entry, rank) => [entry.id, rank]));
  return subjects.map(subject => ({ ...subject, color: deskColor(slot.get(subject.id), theme) }));
}

function subscribe(onChange) {
  const onStorage = event => { if (!event.key || event.key === KEY) onChange(); };
  window.addEventListener(EVENT, onChange);
  window.addEventListener('storage', onStorage);
  return () => { window.removeEventListener(EVENT, onChange); window.removeEventListener('storage', onStorage); };
}

export function useChartColors() {
  return useSyncExternalStore(subscribe, () => readChartColors(), () => 'desk');
}
