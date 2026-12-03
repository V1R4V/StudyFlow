// Chats are not stored as their own documents: every request carries the id of
// the chat it belongs to, and the page groups the newest requests by that id.
// Pure code, shared with the worker, so a chat is the same thing on both sides.

// Requests from before chats existed have no id; they form one chat together.
export const LEGACY_CHAT = 'legacy';
const TITLE_MAX = 48;

export const chatIdOf = job => (typeof job?.chatId === 'string' && job.chatId ? job.chatId : LEGACY_CHAT);

export function newChatId() {
  return globalThis.crypto.randomUUID();
}

const millis = (stamp, fallback) => (typeof stamp?.toMillis === 'function' ? stamp.toMillis() : fallback);

// jobs: newest first, as the page reads them. Returns the chats newest first,
// each with its requests oldest first, a short title (the first message) and
// the time of its latest activity.
export function groupChats(jobs, now = Date.now()) {
  const byId = new Map();
  for (const job of jobs) {
    const id = chatIdOf(job);
    if (!byId.has(id)) byId.set(id, []);
    byId.get(id).push(job);
  }
  return [...byId].map(([id, list]) => {
    const ordered = [...list].reverse();
    const first = String(ordered[0].message || '').replace(/\s+/g, ' ').trim();
    const title = first.length > TITLE_MAX ? `${first.slice(0, TITLE_MAX - 1).trimEnd()}…` : first || 'New chat';
    // A request just sent has no server time yet; count it as now.
    const updatedAt = Math.max(...list.map(job => millis(job.updatedAt, now)));
    return { id, jobs: ordered, title, updatedAt };
  }).sort((a, b) => b.updatedAt - a.updatedAt);
}

// "now", "5m", "3h", "Yesterday", "Mon", "Dec 2" for the history list.
export function relativeTime(ms, now = Date.now(), locale) {
  const diff = Math.max(0, now - ms);
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return 'now';
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'Yesterday';
  const date = new Date(ms);
  if (days < 7) return date.toLocaleDateString(locale, { weekday: 'short' });
  return date.toLocaleDateString(locale, { month: 'short', day: 'numeric' });
}

// Case-insensitive match on the title or any message in the chat.
export function chatMatches(chat, query) {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return chat.title.toLowerCase().includes(needle)
    || chat.jobs.some(job => String(job.message || '').toLowerCase().includes(needle));
}

// What the student sets on a chat (name, pin, place, archived), stored in
// agentChats/{chatId} by chatMeta.js.
export const CHAT_TITLE_MAX = 80;

// A whole document, so the rules can check every field on every write.
export function metaDoc(current = {}, patch = {}) {
  const next = { ...current, ...patch };
  return {
    title: String(next.title ?? '').replace(/\s+/g, ' ').trim().slice(0, CHAT_TITLE_MAX),
    pinned: next.pinned === true,
    order: Number.isFinite(next.order) ? next.order : 0,
    archived: next.archived === true,
  };
}

// chats: from groupChats (newest first). Pinned chats keep the student's
// order; recent ones stay newest first; archived ones are set aside.
export function arrangeChats(chats, meta = {}) {
  const all = chats.map(chat => {
    const m = meta[chat.id] || {};
    return {
      ...chat,
      autoTitle: chat.title,
      title: typeof m.title === 'string' && m.title.trim() ? m.title.trim() : chat.title,
      pinned: m.pinned === true,
      archived: m.archived === true,
      order: Number.isFinite(m.order) ? m.order : 0,
    };
  });
  const shown = all.filter(chat => !chat.archived);
  return {
    pinned: shown.filter(chat => chat.pinned).sort((a, b) => a.order - b.order || b.updatedAt - a.updatedAt),
    recent: shown.filter(chat => !chat.pinned),
    archived: all.filter(chat => chat.archived),
  };
}

// Moves chatId to index `to` in the pinned list (adding it if it wasn't
// pinned) and returns the new [chatId, order] pairs that differ from before.
export function movePinned(pinned, chatId, to) {
  const ids = pinned.map(chat => chat.id).filter(id => id !== chatId);
  ids.splice(Math.max(0, Math.min(ids.length, to)), 0, chatId);
  const before = new Map(pinned.map(chat => [chat.id, chat.order]));
  return ids.map((id, order) => [id, order]).filter(([id, order]) => before.get(id) !== order);
}
