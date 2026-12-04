import test from 'node:test';
import assert from 'node:assert/strict';
import { DESK_PALETTE, deskColor, displaySubjects, readChartColors } from '../src/utils/subjectColors.js';

const memory = (initial = {}) => { const values = new Map(Object.entries(initial)); return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) }; };

test('chart colours default to the desk palette', () => {
  assert.equal(readChartColors(memory()), 'desk');
  assert.equal(readChartColors(memory({ 'studyflow-chart-colors': 'subject' })), 'subject');
  assert.equal(readChartColors(memory({ 'studyflow-chart-colors': 'nonsense' })), 'desk');
});

test('every subject gets its own colour, never grey, and the palette is used in order', () => {
  const subjects = Array.from({ length: 16 }, (_, i) => ({ id: `s${i}`, name: `S${i}`, color: '#000000' }));
  const shown = displaySubjects(subjects, 'desk', 'dark');
  assert.deepEqual(shown.slice(0, 12).map(s => s.color), DESK_PALETTE.dark);
  assert.equal(new Set(shown.map(s => s.color)).size, 16);
  assert.equal(deskColor(0, 'light'), DESK_PALETTE.light[0]);
});

test('"my colours" keeps subjects untouched and desk mode never mutates them', () => {
  const subjects = [{ id: 'a', color: '#22c55e' }];
  assert.equal(displaySubjects(subjects, 'subject', 'light'), subjects);
  displaySubjects(subjects, 'desk', 'light');
  assert.equal(subjects[0].color, '#22c55e');
});

test('subjects with the most study time get the palette first, whatever order they were made in', () => {
  const subjects = Array.from({ length: 10 }, (_, i) => ({ id: `s${i}`, color: '#000000' }));
  subjects[8].firestoreId = 'fs8';
  const sessions = [{ subjectId: 's9', durationSeconds: 7200, duration: 120 }, { subjectId: 'fs8', durationSeconds: 3600, duration: 60 }];
  const shown = displaySubjects(subjects, 'desk', 'light', sessions);
  assert.equal(shown[9].color, DESK_PALETTE.light[0]);
  assert.equal(shown[8].color, DESK_PALETTE.light[1]);
  assert.equal(shown[0].color, DESK_PALETTE.light[2]);
});
