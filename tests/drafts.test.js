import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DRAFT_TTL_MS,
  draftKey,
  isExpired,
  writeDraft,
  readDraft,
  takeDraft,
  removeDraft,
  draftAction,
  clearUserDrafts,
  pruneExpiredDrafts,
  draftField,
  toJSON,
} from '../src/utils/drafts.js';

function memoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    get length() { return map.size; },
    key: i => [...map.keys()][i] ?? null,
    getItem: k => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: k => { map.delete(k); },
    keys: () => [...map.keys()],
  };
}

const brokenStorage = {
  get length() { throw new Error('denied'); },
  key() { throw new Error('denied'); },
  getItem() { throw new Error('denied'); },
  setItem() { throw new Error('quota'); },
  removeItem() { throw new Error('denied'); },
};

const NOW = Date.parse('2026-11-27T12:00:00Z');
const base = toJSON({ name: '' });

test('keys are per user and per form, and nothing is keyed without a uid', () => {
  assert.equal(draftKey('uid1', 'subject-new'), 'studyflow:draft:uid1:subject-new');
  assert.equal(draftKey('uid1', 'subject-edit:42'), 'studyflow:draft:uid1:subject-edit:42');
  assert.equal(draftKey(null, 'subject-new'), null);
  assert.equal(draftKey('', 'subject-new'), null);
  assert.equal(draftKey('uid1', ''), null);
});

test('a written draft reads back until it is seven days old', () => {
  const storage = memoryStorage();
  const key = draftKey('uid1', 'subject-new');
  assert.equal(writeDraft(storage, key, toJSON({ name: 'Chem' }), base, NOW), true);
  assert.deepEqual(takeDraft(storage, key, base, NOW + DRAFT_TTL_MS), { name: 'Chem' });
  assert.equal(takeDraft(storage, key, base, NOW + DRAFT_TTL_MS + 1), null);
  assert.equal(storage.getItem(key), null, 'expired draft is removed');
});

test('expiry rejects missing, non-numeric and far-future timestamps', () => {
  assert.equal(isExpired(NOW, NOW), false);
  assert.equal(isExpired(undefined, NOW), true);
  assert.equal(isExpired('yesterday', NOW), true);
  assert.equal(isExpired(NOW + 2 * DRAFT_TTL_MS, NOW), true);
});

test('a draft taken against an older version of the record is dropped', () => {
  const storage = memoryStorage();
  const key = draftKey('uid1', 'reminder-edit:abc');
  writeDraft(storage, key, toJSON({ title: 'Quiz Friday' }), toJSON({ title: 'Quiz' }), NOW);
  assert.equal(takeDraft(storage, key, toJSON({ title: 'Quiz (moved)' }), NOW), null);
  assert.equal(storage.getItem(key), null);
});

test('corrupt or foreign values are dropped instead of restored', () => {
  const key = draftKey('uid1', 'subject-new');
  for (const raw of ['{not json', '"text"', '{"v":1,"savedAt":1}', `{"v":2,"savedAt":${NOW},"base":null,"data":{}}`]) {
    const storage = memoryStorage({ [key]: raw });
    assert.equal(readDraft(storage, key, NOW), null, raw);
    assert.equal(storage.getItem(key), null, raw);
  }
});

test('storage errors never throw', () => {
  const key = draftKey('uid1', 'subject-new');
  assert.equal(writeDraft(brokenStorage, key, toJSON({ name: 'x' }), base, NOW), false);
  assert.equal(readDraft(brokenStorage, key, NOW), null);
  assert.doesNotThrow(() => removeDraft(brokenStorage, key));
  assert.equal(clearUserDrafts(brokenStorage, 'uid1'), 0);
  assert.equal(pruneExpiredDrafts(brokenStorage, NOW), 0);
  assert.equal(writeDraft(null, key, '{}', base, NOW), false);
  assert.equal(toJSON({ get boom() { throw new Error('x'); } }), null);
});

test('untouched, cleared and changed values map to the right autosave action', () => {
  assert.equal(draftAction({ json: base, base, cleared: null }), 'remove');
  assert.equal(draftAction({ json: '{"name":"a"}', base, cleared: '{"name":"a"}' }), 'skip');
  assert.equal(draftAction({ json: '{"name":"ab"}', base, cleared: '{"name":"a"}' }), 'write');
  assert.equal(draftAction({ json: null, base, cleared: null }), 'skip');
});

test('sign-out clears only that user\'s drafts', () => {
  const storage = memoryStorage({
    'studyflow:draft:uid1:subject-new': '{}',
    'studyflow:draft:uid1:goal-edit:7': '{}',
    'studyflow:draft:uid12:subject-new': '{}',
    'studyflow:draft:uid2:subject-new': '{}',
    'studyflow-theme': 'dark',
  });
  assert.equal(clearUserDrafts(storage, 'uid1'), 2);
  assert.deepEqual(storage.keys(), ['studyflow:draft:uid12:subject-new', 'studyflow:draft:uid2:subject-new', 'studyflow-theme']);
  assert.equal(clearUserDrafts(storage, null), 0);
});

test('pruning removes expired drafts of any user and keeps fresh ones', () => {
  const storage = memoryStorage({ 'studyflow-theme': 'dark' });
  writeDraft(storage, draftKey('uid1', 'old'), '{"a":1}', base, NOW - DRAFT_TTL_MS - 1);
  writeDraft(storage, draftKey('uid2', 'fresh'), '{"a":1}', base, NOW);
  assert.equal(pruneExpiredDrafts(storage, NOW), 1);
  assert.deepEqual(storage.keys(), ['studyflow-theme', 'studyflow:draft:uid2:fresh']);
});

test('restored fields keep their expected type', () => {
  const data = { name: 'Chem', hours: '3', days: 'mon', manual: { subjectId: 's1' }, rating: Number.NaN };
  assert.equal(draftField(data, 'name', ''), 'Chem');
  assert.equal(draftField(data, 'hours', 0), 0);
  assert.deepEqual(draftField(data, 'days', [1]), [1]);
  assert.deepEqual(draftField(data, 'manual', {}), { subjectId: 's1' });
  assert.equal(draftField(data, 'missing', 'x'), 'x');
  assert.equal(draftField(null, 'name', ''), '');
  assert.equal(draftField({ manual: [1] }, 'manual', {}).constructor, Object);
});
