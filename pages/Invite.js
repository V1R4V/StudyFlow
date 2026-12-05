import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuthContext } from '../context/AuthContext.js';
import { redeemCode } from '../invites/membership.js';
import { canUseCloud, redeemMessage } from '../invites/gate.js';
import { isValidCode, normalizeCode } from '../invites/code.js';
import { pendingInviteCode, setPendingInviteCode } from '../invites/pending.js';
import AuthShell from '../landing/AuthShell.js';
import { CheckDot, GoogleG } from '../landing/authIcons.js';
// Show what someone types in the XXXX-XXXX-… shape as they type or paste.
// The code itself is still checked with normalizeCode/isValidCode.
function formatTyping(value) {
    const clean = normalizeCode(value || '');
    return clean.match(/.{1,4}/g)?.join('-') ?? '';
}
// The way into StudyFlow. A visitor enters their code here first; it is kept
// for this tab and redeemed the moment they sign in (AuthContext). An account
// that signs in without one is signed straight back out and lands here.
// Dec 2026: Google sign-in can start right here, so a new member goes from
// code to app in one screen. The gate itself is unchanged.
export default function Invite() {
    const { account, membership, signOut, retryMembership, notice, clearNotice, signInWithGoogle } = useAuthContext();
    const navigate = useNavigate();
    const [params, setParams] = useSearchParams();
    const [code, setCode] = useState(() => formatTyping(params.get('code') || pendingInviteCode()));
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const [joined, setJoined] = useState(false);
    const canPaste = typeof navigator !== 'undefined' && !!navigator.clipboard?.readText;
    useEffect(() => {
        const prev = document.title;
        document.title = 'Join StudyFlow';
        return () => { document.title = prev; };
    }, []);
    // A code in the link is kept for this tab and taken out of the address bar.
    useEffect(() => {
        const fromLink = params.get('code');
        if (fromLink) {
            setPendingInviteCode(fromLink);
            params.delete('code');
            setParams(params, { replace: true });
        }
    }, [params, setParams]);
    const allowed = !!account && canUseCloud(account.uid, membership);
    useEffect(() => {
        if (allowed)
            setPendingInviteCode('');
    }, [allowed]);
    if (allowed)
        return _jsx(Navigate, { to: "/app", replace: true });
    const looksRight = isValidCode(normalizeCode(code));
    // Check the code's shape and keep it for this tab. Whether it is a real,
    // unused code is only known once they're signed in.
    function keepCode() {
        const clean = normalizeCode(code);
        if (!isValidCode(clean)) {
            setError(redeemMessage('format'));
            return false;
        }
        setError('');
        clearNotice();
        setPendingInviteCode(clean);
        return true;
    }
    // Signed out, email route: keep the code, then the sign-in screen.
    function handleContinue(e) {
        e.preventDefault();
        if (keepCode())
            navigate('/login');
    }
    // Signed out, Google route: keep the code and sign in from here. AuthContext
    // redeems the saved code as soon as the account appears, exactly as when the
    // same button is pressed on the sign-in screen.
    async function handleGoogle() {
        if (busy || !keepCode())
            return;
        setBusy(true);
        try {
            await signInWithGoogle();
            navigate('/app');
        }
        catch (err) {
            setError(err?.code === 'auth/popup-closed-by-user'
                ? 'Sign-in window closed before completing.'
                : err?.message || 'Google sign-in didn’t finish. Try again.');
        }
        finally {
            setBusy(false);
        }
    }
    async function handlePaste() {
        try {
            const text = await navigator.clipboard.readText();
            if (text) {
                setCode(formatTyping(text.trim()));
                setError('');
            }
        }
        catch {
            // Clipboard permission refused; typing still works.
        }
    }
    // Signed in without an invite (only if signing them out failed).
    async function handleRedeem(e) {
        e.preventDefault();
        if (!account || busy)
            return;
        setError('');
        setBusy(true);
        try {
            const result = await redeemCode(account.uid, code);
            if (result.ok) {
                // The live membership check sees the new member and opens the app.
                setJoined(true);
            }
            else {
                setError(redeemMessage(result.reason));
            }
        }
        catch {
            setError(redeemMessage('failed'));
        }
        finally {
            setBusy(false);
        }
    }
    async function handleSignOut() {
        await signOut();
        navigate('/', { replace: true });
    }
    const codeField = (_jsxs("div", { className: "sfx-field", children: [_jsxs("div", { className: "sfx-label-row", children: [_jsx("label", { htmlFor: "invite-code", children: "Invite code" }), looksRight && _jsxs("span", { className: "sfx-ok", children: [_jsx(CheckDot, {}), " Looks right"] })] }), _jsxs("div", { className: "sfx-input-wrap", children: [_jsx("input", { id: "invite-code", className: `sfx-input sfx-input-code${looksRight ? ' is-ok' : ''}`, value: code, onChange: e => setCode(formatTyping(e.target.value)), placeholder: "XXXX-XXXX-XXXX-XXXX-XXXX", autoComplete: "off", autoCapitalize: "characters", spellCheck: false, maxLength: 40, required: true, "aria-describedby": "invite-code-hint" }), canPaste && !code && (_jsx("button", { type: "button", className: "sfx-input-btn sfx-input-btn-text", onClick: handlePaste, children: "Paste" }))] }), _jsx("p", { id: "invite-code-hint", className: "sfx-hint", children: "20 letters and numbers, from the person who invited you." })] }));
    const errorAlert = error && (_jsxs("div", { className: "sfx-alert", role: "alert", children: [_jsx("span", { children: error }), _jsx("button", { type: "button", className: "sfx-alert-x", onClick: () => setError(''), "aria-label": "Dismiss", children: "\u00D7" })] }));
    return (_jsxs(AuthShell, { children: [!account && (_jsxs("ol", { className: "sfx-stepper", "aria-label": "Joining takes two steps", children: [_jsxs("li", { className: "is-on", "aria-current": "step", children: [_jsx("span", { children: "1" }), " Invite code"] }), _jsxs("li", { children: [_jsx("span", { children: "2" }), " Sign in"] })] })), _jsxs("div", { className: "sfx-auth-head", children: [_jsx("h1", { className: "sfx-auth-title", children: account ? 'Almost in' : 'Join StudyFlow' }), _jsx("p", { className: "sfx-auth-sub", children: account
                            ? 'Enter your invite code to finish joining.'
                            : 'StudyFlow is invite-only. Enter the code you were sent, then sign in.' })] }), !account ? (_jsxs("form", { onSubmit: handleContinue, noValidate: true, className: "sfx-form", children: [notice && (_jsxs("div", { className: "sfx-alert sfx-alert-warn", role: "status", children: [_jsx("span", { children: notice }), _jsx("button", { type: "button", className: "sfx-alert-x", onClick: clearNotice, "aria-label": "Dismiss", children: "\u00D7" })] })), errorAlert, codeField, _jsxs("button", { type: "button", className: "sfx-google", onClick: handleGoogle, disabled: busy || !code.trim(), children: [_jsx(GoogleG, {}), busy ? 'Opening Google…' : 'Continue with Google'] }), _jsx("button", { type: "submit", className: "sfx-btn sfx-btn-ghost sfx-btn-block", disabled: busy || !code.trim(), children: "Continue with email" })] })) : membership === 'error' ? (_jsxs("div", { className: "sfx-form", children: [_jsx("div", { className: "sfx-alert sfx-alert-warn", role: "status", children: _jsx("span", { children: "Couldn\u2019t check your access just now. Check your connection and try again." }) }), _jsx("button", { type: "button", className: "sfx-btn sfx-btn-primary sfx-btn-block", onClick: retryMembership, children: "Try again" }), _jsx("button", { type: "button", className: "sfx-btn sfx-btn-ghost sfx-btn-block", onClick: handleSignOut, children: "Sign out" })] })) : (_jsxs("form", { onSubmit: handleRedeem, noValidate: true, className: "sfx-form", children: [errorAlert, codeField, _jsx("button", { type: "submit", className: "sfx-btn sfx-btn-primary sfx-btn-block", disabled: busy || joined || !code.trim(), children: joined ? 'You’re in. Opening StudyFlow…' : busy ? 'Checking…' : 'Join StudyFlow' }), _jsxs("p", { className: "sfx-auth-alt", children: ["Signed in as ", account.email || 'this account', ".", ' ', _jsx("button", { type: "button", className: "sfx-textbtn", onClick: handleSignOut, children: "Sign out" })] })] })), !account && (_jsxs("p", { className: "sfx-auth-alt", children: ["Already a member? ", _jsx(Link, { to: "/login", children: "Sign in" })] }))] }));
}
