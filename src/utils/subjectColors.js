import { useSyncExternalStore } from 'react';
import { getSessionMinutes, sessionMatchesSubject } from './sessions.js';

// Chart colours for subjects. "desk" swaps each subject's own colour for a
// palette tuned to the orange desk (validated for colour-blind separation in
// both themes); "subject" keeps the colours people picked. Display only: never
// write these back to a subject or session.
const KEY = 'studyflow-chart-colors';
const EVENT = 'studyflow-chart-colors';

export const DESK_PALETTE = {
  light: ['#F26B1D', '#00907F', '#D49A0A', '#C2507E', '#3F6FD1', '#4E8F2A', '#8A55C9', '#B8382A', '#1C8DB0', '#8F8A14', '#A63E98', '#C77A45'],
  dark: ['#EE6E22', '#1FAE9A', '#C08A0C', '#DB6A97', '#6E8FE8', '#6BAE44', '#A57BE0', '#E0644F', '#3BA9CF', '#9E9828', '#C460B6', '#CB8350'],
};

export function readChartColors(storage = globalThis.localStorage) {
  try { return storage?.getItem(KEY) === 'subject' ? 'subject' : 'desk'; } catch { return 'desk'; }
}

export function setChartColors(mode, storage = globalThis.localStorage) {
  storage.setItem(KEY, mode === 'subject' ? 'subject' : 'desk');
  globalThis.window?.dispatchEvent(new Event(EVENT));
}

// Every subject gets its own colour: the 12 validated hues first, then golden-angle hues (never grey).
export function deskColor(index, theme = 'light') {
  const palette = DESK_PALETTE[theme === 'dark' ? 'dark' : 'light'];
  if (index < palette.length) return palette[index];
  const hue = Math.round((index * 137.508) % 360);
  return theme === 'dark' ? `hsl(${hue} 55% 62%)` : `hsl(${hue} 60% 42%)`;
}

// Palette slots go to subjects by all-time study time (ties keep creation order), so the subjects
// people actually study get the strongest hues, and a range filter never repaints anything.
export function displaySubjects(subjects, mode, theme, sessions = []) {
  if (mode === 'subject') return subjects;
  const ranked = subjects.map((subject, index) => ({
    id: subject.id, index,
    minutes: sessions.reduce((sum, session) => sum + (sessionMatchesSubject(session, subject) ? getSessionMinutes(session) : 0), 0),
  }))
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
