import test from 'node:test';
import assert from 'node:assert/strict';
import { belongsTo, pendingWritesFor, queueWrite, removeWrite, mergeAfterFlush, adoptableEntries } from '../src/utils/pendingWrites.js';

const write = (uid, key, createdAt = 1, extra = {}) => ({ op: 'upsert', uid, key, createdAt, entry: { hours: 1 }, ...extra });

test('only the signed-in user\'s writes are selected for flushing', () => {
  const queue = [write('alice', 'weekly:1:2'), write('bob', 'weekly:1:2'), { op: 'upsert', key: 'legacy' }, null];
  assert.deepEqual(pendingWritesFor(queue, 'alice').map(w => w.uid), ['alice']);
  assert.deepEqual(pendingWritesFor(queue, 'bob').map(w => w.uid), ['bob']);
  assert.deepEqual(pendingWritesFor(queue, null), []);
  assert.equal(belongsTo({ key: 'legacy' }, undefined), false);
  assert.deepEqual(pendingWritesFor('not an array', 'alice'), []);
});

test('queueing tags the uid and replaces only the same user\'s write for that key', () => {
  const queue = [write('alice', 'k', 1), write('bob', 'k', 2)];
  const next = queueWrite(queue, { op: 'upsert', key: 'k', entry: { hours: 3 } }, 'alice', 50);
  assert.equal(next.length, 2);
  assert.deepEqual(next.find(w => w.uid === 'bob'), queue[1]);
  const mine = next.find(w => w.uid === 'alice');
  assert.equal(mine.entry.hours, 3);
  assert.equal(mine.createdAt, 50);
});

test('a delete without a server id just drops the user\'s queued write', () => {
  const queue = [write('alice', 'k'), write('bob', 'k')];
  assert.deepEqual(queueWrite(queue, { op: 'delete', key: 'k' }, 'alice'), [queue[1]]);
  assert.equal(queueWrite(queue, { op: 'delete', key: 'k', firestoreId: 'doc' }, 'alice', 9).at(-1).uid, 'alice');
});

test('nothing is queued without a uid', () => {
  assert.deepEqual(queueWrite([], { op: 'upsert', key: 'k' }, null), []);
});

test('removing a write keeps other users\' writes for the same key', () => {
  const queue = [write('alice', 'k'), write('bob', 'k'), write('alice', 'other')];
  assert.deepEqual(removeWrite(queue, 'k', 'alice'), [queue[1], queue[2]]);
});

test('after a flush other users\' and newly queued writes survive, failures retry', () => {
  const a1 = write('alice', 'k1', 1);
  const a2 = write('alice', 'k2', 2);
  const bob = write('bob', 'k1', 3);
  const legacy = { op: 'upsert', key: 'k1', createdAt: 4 };
  const newer = write('alice', 'k2', 10);
  const fresh = write('alice', 'k3', 11);
  // a1 and a2 were flushed; a2 failed, but a newer k2 write was queued meanwhile.
  const current = [a1, a2, bob, legacy, newer, fresh];
  const merged = mergeAfterFlush(current, [a1, a2], [a2]);
  assert.deepEqual(merged, [bob, legacy, newer, fresh]);
  // Without a newer replacement the failed write is retried.
  assert.deepEqual(mergeAfterFlush([a1, a2, bob], [a1, a2], [a2]), [bob, a2]);
});

test('sign-in adopts only guest plan entries, never another account\'s unsynced ones', () => {
  const keyOf = entry => `${entry.scope}:${entry.subjectId}:${entry.day}`;
  const entry = (subjectId, extra = {}) => ({ subjectId, scope: 'weekly', day: 1, hours: 2, ...extra });
  const guest = entry('g');
  const synced = entry('s', { firestoreId: 'fs1' });
  const onServer = entry('srv');
  const bobsUnsynced = entry('b');
  const legacyUnsynced = entry('l');
  const alicesQueued = entry('a');
  const cached = [guest, synced, onServer, bobsUnsynced, legacyUnsynced, alicesQueued, null];
  const writes = [
    write('bob', keyOf(bobsUnsynced), 1, { entry: bobsUnsynced }),
    { op: 'upsert', key: keyOf(legacyUnsynced), createdAt: 2, entry: legacyUnsynced },
    write('alice', keyOf(alicesQueued), 3, { entry: alicesQueued }),
  ];
  assert.deepEqual(adoptableEntries(cached, [onServer], writes, keyOf), [guest]);
  assert.deepEqual(adoptableEntries(cached, [], [], keyOf).length, 5);
  assert.deepEqual(adoptableEntries('broken', null, undefined, keyOf), []);
});
