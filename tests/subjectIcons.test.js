import test from 'node:test';
import assert from 'node:assert/strict';
import { isSubjectIcon, resolveSubjectIcon } from '../src/utils/subjectIcons.js';

test('only known icon keys are accepted', () => {
  assert.ok(isSubjectIcon('auto'));
  assert.ok(isSubjectIcon('mark:flask'));
  assert.ok(isSubjectIcon('glyph:dna'));
  assert.ok(!isSubjectIcon('glyph:nope'));
  assert.ok(!isSubjectIcon('mark:'));
  assert.ok(!isSubjectIcon('<svg>'));
  assert.ok(!isSubjectIcon(undefined));
});

test('a chosen icon wins, otherwise the name picks a mark, otherwise the letter', () => {
  assert.deepEqual(resolveSubjectIcon({ name: 'CS564', icon: 'glyph:dna' }), { kind: 'glyph', key: 'dna' });
  assert.deepEqual(resolveSubjectIcon({ name: 'CS564', icon: 'auto' }), { kind: 'mark', key: 'database' });
  assert.deepEqual(resolveSubjectIcon({ name: 'Pottery' }), { kind: 'letter', key: 'P' });
  assert.deepEqual(resolveSubjectIcon({ name: 'Pottery', icon: 'glyph:fake' }), { kind: 'letter', key: 'P' });
});
