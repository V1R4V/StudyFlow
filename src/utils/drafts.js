// On-device form drafts. Pure helpers; the React side lives in
// hooks/useDraft.js. A draft is stored per user and per form as
// { v, savedAt, base, data }, where `base` is the JSON of the form's saved
// state when the draft was taken, so a draft is never restored over a record
// that has changed since.

export const DRAFT_PREFIX = 'studyflow:draft:';
export const DRAFT_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const DRAFT_DEBOUNCE_MS = 400;
const VERSION = 1;

export function getStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

// No uid, no draft: guests and signed-out screens never persist.
export function draftKey(uid, formKey) {
  if (!uid || !formKey) return null;
  return `${DRAFT_PREFIX}${uid}:${formKey}`;
}

export function toJSON(value) {
  try {
    return JSON.stringify(value ?? null);
  } catch {
    return null;
  }
}

export function isExpired(savedAt, now = Date.now()) {
  return !Number.isFinite(savedAt) || now - savedAt > DRAFT_TTL_MS || savedAt > now + DRAFT_TTL_MS;
}

export function removeDraft(storage, key) {
  if (!storage || !key) return;
  try {
    storage.removeItem(key);
  } catch {
    // Storage unavailable; nothing to clean up.
  }
}

export function writeDraft(storage, key, dataJSON, baseJSON, now = Date.now()) {
  if (!storage || !key || dataJSON == null) return false;
  try {
    storage.setItem(key, `{"v":${VERSION},"savedAt":${now},"base":${JSON.stringify(baseJSON)},"data":${dataJSON}}`);
    return true;
  } catch {
    return false;
  }
}

// Returns the stored record, or null (removing it) when it's missing,
// unreadable or expired.
export function readDraft(storage, key, now = Date.now()) {
  if (!storage || !key) return null;
  let parsed;
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    parsed = JSON.parse(raw);
  } catch {
    removeDraft(storage, key);
    return null;
  }
  if (!parsed || parsed.v !== VERSION || !parsed.data || typeof parsed.data !== 'object' || isExpired(parsed.savedAt, now)) {
    removeDraft(storage, key);
    return null;
  }
  return parsed;
}

// The draft's data if it was taken against the same saved state; a draft for
// a record that changed since is dropped.
export function takeDraft(storage, key, baseJSON, now = Date.now()) {
  const record = readDraft(storage, key, now);
  if (!record) return null;
  if (record.base !== baseJSON) {
    removeDraft(storage, key);
    return null;
  }
  return record.data;
}

// What a pending autosave should do with the current form values.
export function draftAction({ json, base, cleared }) {
  if (json == null) return 'skip';
  if (json === base) return 'remove';
  if (cleared != null && json === cleared) return 'skip';
  return 'write';
}

function keysWithPrefix(storage, prefix) {
  const keys = [];
  try {
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (key && key.startsWith(prefix)) keys.push(key);
    }
  } catch {
    // Storage unavailable.
  }
  return keys;
}

// Sign-out: every draft of that user goes.
export function clearUserDrafts(storage, uid) {
  if (!storage || !uid) return 0;
  const keys = keysWithPrefix(storage, `${DRAFT_PREFIX}${uid}:`);
  keys.forEach(key => removeDraft(storage, key));
  return keys.length;
}

// Drops expired or unreadable drafts of any user.
export function pruneExpiredDrafts(storage, now = Date.now()) {
  if (!storage) return 0;
  let removed = 0;
  keysWithPrefix(storage, DRAFT_PREFIX).forEach(key => {
    let exists = false;
    try { exists = storage.getItem(key) != null; } catch { exists = false; }
    if (exists && !readDraft(storage, key, now)) removed++;
  });
  return removed;
}

// Restored value for one field, only if it has the expected type.
export function draftField(data, name, fallback) {
  if (!data || typeof data !== 'object' || !(name in data)) return fallback;
  const value = data[name];
  if (Array.isArray(fallback)) return Array.isArray(value) ? value : fallback;
  if (fallback === null) return value;
  if (typeof value !== typeof fallback) return fallback;
  if (typeof value === 'number' && !Number.isFinite(value)) return fallback;
  if (typeof value === 'object' && (value === null || Array.isArray(value))) return fallback;
  return value;
}
