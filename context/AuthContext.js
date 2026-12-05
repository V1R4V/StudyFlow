export function useAuthContext() {
    const wait = () => new Promise((r) => setTimeout(r, 400));
    return {
        user: null, account: null, membership: null, notice: '', loading: false,
        clearNotice() { }, signOut: async () => { }, retryMembership() { },
        signInWithGoogle: async () => { await wait(); throw Object.assign(new Error('mock'), { code: 'auth/popup-closed-by-user' }); },
        signInWithEmail: async () => { await wait(); throw Object.assign(new Error('mock'), { code: 'auth/invalid-credential' }); },
        signUpWithEmail: async () => { await wait(); throw Object.assign(new Error('mock'), { code: 'auth/email-already-in-use' }); },
    };
}
