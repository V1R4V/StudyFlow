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
