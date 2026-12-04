import test from 'node:test';
import assert from 'node:assert/strict';
import { subjectMark } from '../src/utils/subjectMark.js';

test('subject names map to desk marks, unknown names keep their letter', () => {
  assert.equal(subjectMark('CS564'), 'database');
  assert.equal(subjectMark('Old: CS400'), 'code-keycap');
  assert.equal(subjectMark('React | OOP | Applied AI'), 'code-keycap');
  assert.equal(subjectMark('STAT340'), 'ruler-chart');
  assert.equal(subjectMark('DSA'), 'code-keycap');
  assert.equal(subjectMark('Job applications'), 'briefcase');
  assert.equal(subjectMark('Old: PHIL101'), 'book');
  assert.equal(subjectMark('MATH340'), 'calculator');
  assert.equal(subjectMark('CS640 Networks'), 'router');
  assert.equal(subjectMark('Machine learning'), 'robot');
  assert.equal(subjectMark('Organic chemistry'), 'molecule');
  assert.equal(subjectMark('History of Rome'), 'column');
  assert.equal(subjectMark('Music theory'), 'headphones');
  assert.equal(subjectMark('PSYCH202'), 'brain');
  assert.equal(subjectMark('Intro to astronomy'), 'telescope');
  assert.equal(subjectMark('Physics 2'), 'magnet');
  assert.equal(subjectMark('Discrete math'), 'abacus');
  assert.equal(subjectMark('Pottery'), null);
  assert.equal(subjectMark(undefined), null);
});
