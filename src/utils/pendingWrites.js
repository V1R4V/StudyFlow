// Pure helpers for the offline plan-write queue. Every queued write carries
// the uid it was made by, so a shared browser never pushes one account's
// writes into another account. Writes that belong to someone else (or that
// predate the uid tag) are kept untouched, never flushed and never deleted.

const list = writes => (Array.isArray(writes) ? writes.filter(w => w && typeof w === 'object') : []);

export function belongsTo(write, uid) {
  return Boolean(uid) && Boolean(write) && write.uid === uid;
}

export function pendingWritesFor(writes, uid) {
  return list(writes).filter(write => belongsTo(write, uid));
}

// Replaces any queued write for the same key by the same user.
export function queueWrite(writes, write, uid, now = Date.now()) {
  const rest = list(writes).filter(item => !(item.key === write.key && belongsTo(item, uid)));
  if (!uid) return rest;
  if (write.op === 'delete' && !write.firestoreId) return rest;
  return [...rest, { ...write, uid, createdAt: write.createdAt || now }];
}

export function removeWrite(writes, key, uid) {
  return list(writes).filter(item => !(item.key === key && belongsTo(item, uid)));
}

// After a flush: drop the writes that were processed, keep anything queued
// meanwhile (any user), and re-add the processed ones that failed unless a
// newer write for the same key and user has replaced them.
export function mergeAfterFlush(current, processed, failed) {
  const sig = write => `${write.uid}|${write.key}|${write.createdAt}`;
  const done = new Set(list(processed).map(sig));
  const untouched = list(current).filter(write => !done.has(sig(write)));
  const retry = list(failed).filter(write =>
    !untouched.some(other => other.key === write.key && other.uid === write.uid)
  );
  return [...untouched, ...retry];
}

// Cached plan entries a sign-in may adopt as the signed-in user's own writes:
// never synced, not on the server and not queued by anyone. A key that another
// account (or a write from before the uid tag) has queued is that account's
// unsynced entry, not guest data, so it is left alone.
export function adoptableEntries(cached, serverEntries, writes, keyOf) {
  const onServer = new Set(list(serverEntries).map(keyOf));
  const queued = new Set(list(writes).map(write => write.key));
  return list(cached).filter(entry => {
    const key = keyOf(entry);
    return !entry.firestoreId && !onServer.has(key) && !queued.has(key);
  });
}
