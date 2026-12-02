import test from 'node:test';
import assert from 'node:assert/strict';
import { LEGACY_CHAT, chatIdOf, chatMatches, groupChats, relativeTime } from '../src/agent/chats.js';
import { modelLabel } from '../src/agent/model.js';

const at = ms => ({ toMillis: () => ms });
const NOW = Date.UTC(2026, 11, 2, 12, 0, 0);
// Newest first, the way the page reads them.
const jobs = [
  { id: 'j5', chatId: 'b', message: 'Plan my week.', updatedAt: at(NOW - 60_000) },
  { id: 'j4', chatId: 'a', message: 'Math 340 due Friday', updatedAt: at(NOW - 3 * 3_600_000) },
  { id: 'j3', chatId: 'a', message: 'Plan my day.', updatedAt: at(NOW - 4 * 3_600_000) },
  { id: 'j2', message: 'old request', updatedAt: at(NOW - 5 * 86_400_000) },
];

test('requests group into chats, newest chat first, each chat oldest request first', () => {
  const chats = groupChats(jobs, NOW);
  assert.deepEqual(chats.map(c => c.id), ['b', 'a', LEGACY_CHAT]);
  assert.deepEqual(chats[1].jobs.map(j => j.id), ['j3', 'j4']);
  assert.equal(chats[1].title, 'Plan my day.');
  assert.equal(chats[1].updatedAt, NOW - 3 * 3_600_000);
});

test('a request with no id belongs to the legacy chat, and one just sent counts as now', () => {
  assert.equal(chatIdOf({}), LEGACY_CHAT);
  assert.equal(chatIdOf({ chatId: '' }), LEGACY_CHAT);
  const [chat] = groupChats([{ id: 'x', chatId: 'new', message: 'hi', updatedAt: null }], NOW);
  assert.equal(chat.updatedAt, NOW);
});

test('titles are the first message, shortened on one line', () => {
  const [chat] = groupChats([{ id: 'x', chatId: 'a', message: `  ${'word '.repeat(30)}` }], NOW);
  assert.ok(chat.title.length <= 48);
  assert.ok(chat.title.endsWith('…'));
  assert.equal(groupChats([{ id: 'y', chatId: 'z', message: '' }], NOW)[0].title, 'New chat');
});

test('relative time reads like a chat app', () => {
  assert.equal(relativeTime(NOW - 20_000, NOW), 'now');
  assert.equal(relativeTime(NOW - 5 * 60_000, NOW), '5m');
  assert.equal(relativeTime(NOW - 3 * 3_600_000, NOW), '3h');
  assert.equal(relativeTime(NOW - 30 * 3_600_000, NOW), 'Yesterday');
  assert.match(relativeTime(NOW - 20 * 86_400_000, NOW, 'en-US'), /^Nov \d+$/);
});

test('model ids read as names', () => {
  assert.equal(modelLabel('claude-sonnet-5-5'), 'Sonnet 5.5');
  assert.equal(modelLabel('claude-opus-5-5'), 'Opus 5.5');
  assert.equal(modelLabel('claude-haiku-5-5-20260101'), 'Haiku 5.5');
  assert.equal(modelLabel('some-other-model'), 'some-other-model');
  assert.equal(modelLabel(undefined), '');
});

test('search matches the title or any message in the chat', () => {
  const [chatB, chatA] = groupChats(jobs, NOW);
  assert.equal(chatMatches(chatA, 'math'), true);
  assert.equal(chatMatches(chatB, 'math'), false);
  assert.equal(chatMatches(chatB, '   '), true);
});
