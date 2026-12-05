// Pure decisions for the invite screen, kept apart from React and Firebase
// so they can be tested directly.
import { isValidCode, normalizeCode } from './code.js';
const KEY = 'sf_member_v1';
function storage() {
    try {
        return globalThis.localStorage ?? null;
    }
    catch {
        return null;
    }
}
// What to show before the database has answered. A member seen on this
// device before starts as a member, so the app doesn't flash a gate at them
// (the rules still decide what they can reach). Anyone else waits.
export function initialMembership(uid, store = storage()) {
    if (!uid)
        return 'none';
    try {
        return store?.getItem(`${KEY}:${uid}`) === '1' ? 'member' : 'checking';
    }
    catch {
        return 'checking';
    }
}
export function rememberMembership(uid, status, store = storage()) {
    if (!uid || !store)
        return;
    try {
        if (status === 'member')
            store.setItem(`${KEY}:${uid}`, '1');
        else if (status === 'not-member')
            store.removeItem(`${KEY}:${uid}`);
    }
    catch { /* private mode: nothing to remember */ }
}
// A network error keeps what was last known rather than locking a member
// out; anything definite replaces it.
export function nextMembership(prev, status) {
    // 'checking' is the local cache not knowing yet: keep what we had.
    if (status === 'checking')
        return prev === 'none' ? 'checking' : prev;
    if (status === 'error')
        return prev === 'member' || prev === 'open' ? prev : 'error';
    return status;
}
// Whether this account may use cloud data. 'open' means the database has no
// gate yet (old rules), so locking people out in the app would only break it.
export function canUseCloud(uid, membership) {
    return !!uid && (membership === 'member' || membership === 'open');
}
// Where a signed-in account belongs: the app, or the invite screen.
export function needsInvite(account, membership) {
    return !!account && (membership === 'not-member' || membership === 'error');
}
// Messages for a failed redemption.
export function redeemMessage(reason) {
    switch (reason) {
        case 'format': return 'That code doesn’t look right. It’s 20 letters and numbers, like ABCD-EFGH-2345-JKLM-6789.';
        case 'unknown': return 'That code isn’t valid. Check it with the person who sent it.';
        case 'revoked': return 'That code has been turned off. Ask for a new one.';
        case 'expired': return 'That code has expired. Ask for a new one.';
        case 'used': return 'That code has already been used. Ask for a new one.';
        default: return 'Couldn’t check the code just now. Try again in a moment.';
    }
}
// What to do with an account the database has just said isn't a member.
// Nobody without an invite stays signed in: a code saved before sign-in is
// redeemed, and otherwise the account is signed out again.
export function gateStep(membership, pendingCode) {
    if (membership !== 'not-member')
        return 'none';
    return isValidCode(normalizeCode(pendingCode)) ? 'redeem' : 'sign-out';
}
// Why someone was sent back to the invite screen signed out.
export function gateNotice(reason) {
    if (reason === 'not-invited') {
        return 'That account isn’t on StudyFlow yet. Enter your invite code, then sign in again.';
    }
    return `${redeemMessage(reason)} You’ve been signed out until a code works.`;
}
