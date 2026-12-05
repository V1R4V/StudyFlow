// A code that arrived in an invite link (/invite?code=...) before the person
// signed in. Kept for this browser tab only, and cleared once used.
const KEY = 'sf_pending_invite';
export function pendingInviteCode() {
    try {
        return sessionStorage.getItem(KEY) || '';
    }
    catch {
        return '';
    }
}
export function setPendingInviteCode(code) {
    try {
        if (code)
            sessionStorage.setItem(KEY, code);
        else
            sessionStorage.removeItem(KEY);
    }
    catch { /* storage blocked: they can paste the code instead */ }
}
