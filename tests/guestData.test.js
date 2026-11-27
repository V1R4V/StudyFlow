import test from 'node:test';
import assert from 'node:assert/strict';
import { guestRecordsOnly } from '../src/utils/guestData.js';

test('login migration keeps guest records and drops another account\'s cached ones', () => {
  const guestSubject = { id: 1, name: 'Math', color: '#2b4bee' };
  const guestSession = { id: 2, subjectId: 1, subjectName: 'Math', durationSeconds: 60 };
  const cachedSubject = { id: 3, name: 'Theirs', firestoreId: 'abc' };
  const cachedSession = { id: 4, subjectId: 'abc', firestoreId: 'def', userId: 'alice' };
  const tagged = { id: 5, name: 'Tagged', userId: 'alice' };
  assert.deepEqual(
    guestRecordsOnly([guestSubject, cachedSubject, guestSession, cachedSession, tagged, null, 'x']),
    [guestSubject, guestSession]
  );
  assert.deepEqual(guestRecordsOnly({ not: 'an array' }), []);
  assert.deepEqual(guestRecordsOnly(null), []);
});
