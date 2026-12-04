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
  assert.equal(subjectMark('Pottery'), null);
  assert.equal(subjectMark(undefined), null);
});
