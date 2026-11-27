import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuthContext } from '../context/AuthContext';
import {
  DRAFT_DEBOUNCE_MS,
  draftAction,
  draftKey,
  getStorage,
  removeDraft,
  takeDraft,
  toJSON,
  writeDraft,
} from '../utils/drafts';

// Keeps what someone is typing on this device so a reload, a killed tab or a
// dead phone doesn't lose it. Signed-in users only; nothing leaves the device.
//
//   const restored = useRestoredDraft('subject-new', baseline);
//   const [name, setName] = useState(draftField(restored, 'name', ''));
//   const clearDraft = useDraft('subject-new', { name }, baseline);
//
// `baseline` is the form's saved (or empty) state. Values equal to it are
// never stored, so untouched forms leave nothing behind. Edit forms put the
// record id in the form key. Call clearDraft() after a successful save and on
// a deliberate cancel, close or discard.

function useDraftKey(formKey) {
  const { user } = useAuthContext();
  return draftKey(user?.uid, formKey);
}

// Read once, on mount. Returns the draft's data or null.
export function useRestoredDraft(formKey, baseline) {
  const key = useDraftKey(formKey);
  const [restored] = useState(() => (key ? takeDraft(getStorage(), key, toJSON(baseline)) : null));
  return restored;
}

export function useDraft(formKey, values, baseline) {
  const key = useDraftKey(formKey);
  const json = toJSON(values);
  const base = toJSON(baseline);
  const state = useRef({ key: undefined, json: null, base: null, cleared: null, pending: null, timer: null });

  const flush = useCallback(() => {
    const current = state.current;
    if (current.timer) window.clearTimeout(current.timer);
    current.timer = null;
    const pending = current.pending;
    current.pending = null;
    if (!pending) return;
    const action = draftAction({ json: pending.json, base: pending.base, cleared: current.cleared });
    if (action === 'remove') removeDraft(getStorage(), pending.key);
    else if (action === 'write') writeDraft(getStorage(), pending.key, pending.json, pending.base);
  }, []);

  useEffect(() => {
    const current = state.current;
    if (current.key !== key) {
      // Signed out: drop unsaved work instead of writing it after sign-out
      // cleared this user's drafts. Otherwise save the old key's pending write.
      if (key) flush();
      else {
        if (current.timer) window.clearTimeout(current.timer);
        current.timer = null;
        current.pending = null;
      }
      // First render for this key: the restored (or untouched) values are
      // already what storage holds, so there's nothing to write yet.
      Object.assign(current, { key, json, base, cleared: null });
      return;
    }
    if (!key || (current.json === json && current.base === base)) return;
    current.json = json;
    current.base = base;
    if (current.cleared !== null && json !== current.cleared) current.cleared = null;
    current.pending = { key, json, base };
    if (current.timer) window.clearTimeout(current.timer);
    current.timer = window.setTimeout(flush, DRAFT_DEBOUNCE_MS);
  }, [key, json, base, flush]);

  // pagehide and a hidden tab are the last reliable moments before a mobile
  // browser kills the page, so write synchronously then. Unmount flushes too.
  useEffect(() => {
    function onVisibility() {
      if (document.visibilityState === 'hidden') flush();
    }
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVisibility);
      flush();
    };
  }, [flush]);

  return useCallback(() => {
    const current = state.current;
    if (current.timer) window.clearTimeout(current.timer);
    current.timer = null;
    current.pending = null;
    current.cleared = current.json;
    removeDraft(getStorage(), current.key);
  }, []);
}
