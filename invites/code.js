// Invite codes: made in the browser, shown to the admin once, and stored
// only as their SHA-256. Pure, so the browser and the tests share it.
// 32 letters and digits with no 0, 1, I or O, so a code read aloud or typed
// from a phone can't be mistaken. 20 characters = 100 random bits.
export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 20;
export const MAX_USES = 25;
const CODE_PATTERN = /^[A-HJ-NP-Z2-9]{20}$/;
function randomBytes(n) {
    const bytes = new Uint8Array(n);
    globalThis.crypto.getRandomValues(bytes);
    return bytes;
}
// 256 is a multiple of 32, so taking the low 5 bits of each byte is uniform.
export function generateCode(random = randomBytes) {
    const bytes = random(CODE_LENGTH);
    let code = '';
    for (let i = 0; i < CODE_LENGTH; i += 1)
        code += CODE_ALPHABET[bytes[i] & 31];
    return code;
}
// What a person types or pastes: any case, with spaces or dashes.
export function normalizeCode(input) {
    if (typeof input !== 'string')
        return '';
    return input.toUpperCase().replace(/[\s-]/g, '');
}
export function isValidCode(code) {
    return typeof code === 'string' && CODE_PATTERN.test(code);
}
// XXXX-XXXX-XXXX-XXXX-XXXX, for showing and sharing.
export function formatCode(code) {
    return code.match(/.{1,4}/g)?.join('-') ?? code;
}
// Lower-case hex SHA-256 of the normalized code, the same value the
// Firestore rules compute with hashing.sha256(code).toHexString().lower().
export async function hashCode(code) {
    const data = new TextEncoder().encode(code);
    const digest = await globalThis.crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
}
export function slotId(codeHash, slot) {
    return `${codeHash}-${slot}`;
}
