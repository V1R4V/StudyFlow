import test from 'node:test';
import assert from 'node:assert/strict';
import { DESK_PALETTE, deskColor, displaySubjects, readChartColors } from '../src/utils/subjectColors.js';

const memory = (initial = {}) => { const values = new Map(Object.entries(initial)); return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) }; };

test('chart colours default to the desk palette', () => {
  assert.equal(readChartColors(memory()), 'desk');
  assert.equal(readChartColors(memory({ 'studyflow-chart-colors': 'subject' })), 'subject');
  assert.equal(readChartColors(memory({ 'studyflow-chart-colors': 'nonsense' })), 'desk');
});

test('desk colours follow subject order and never reuse a hue', () => {
  const subjects = Array.from({ length: 10 }, (_, i) => ({ id: `s${i}`, name: `S${i}`, color: '#000000' }));
  const shown = displaySubjects(subjects, 'desk', 'dark');
  assert.deepEqual(shown.slice(0, 8).map(s => s.color), DESK_PALETTE.dark);
  assert.equal(shown[8].color, shown[9].color);
  assert.ok(!DESK_PALETTE.dark.includes(shown[8].color));
  assert.equal(deskColor(0, 'light'), DESK_PALETTE.light[0]);
});

test('"my colours" keeps subjects untouched and desk mode never mutates them', () => {
  const subjects = [{ id: 'a', color: '#22c55e' }];
  assert.equal(displaySubjects(subjects, 'subject', 'light'), subjects);
  displaySubjects(subjects, 'desk', 'light');
  assert.equal(subjects[0].color, '#22c55e');
});
