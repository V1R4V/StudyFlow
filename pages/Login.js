import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuthContext } from '../context/AuthContext.js';
import { pendingInviteCode } from '../invites/pending.js';
import { validatePassword } from '../utils/validations.js';
import AuthShell from '../landing/AuthShell.js';
import { CheckDot, EyeIcon, GoogleG } from '../landing/authIcons.js';
// Sign in / create account. Same auth calls as before the Dec 2026 rebuild;
// only the presentation changed. Google comes first because it's one tap.
export default function Login() {
    const { signInWithGoogle, signInWithEmail, signUpWithEmail, clearNotice } = useAuthContext();
    // A code saved on the invite screen is redeemed as soon as they sign in.
    const hasCode = !!pendingInviteCode();
    const navigate = useNavigate();
    // Someone arriving with a fresh invite code is most likely new.
    const [tab, setTab] = useState(hasCode ? 'signup' : 'signin');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPw, setShowPw] = useState(false);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    useEffect(() => {
        const prev = document.title;
        document.title = 'Sign in · StudyFlow';
        return () => { document.title = prev; };
    }, []);
    // Live password strength, only meaningful on the signup tab. The signin tab
    // never gates on strength — that password already exists.
    const pwCheck = validatePassword(password);
    const showPwMeter = tab === 'signup' && password.length > 0;
    const isSignup = tab === 'signup';
    function friendlyError(err) {
        if (err.code === 'auth/configuration-not-found') {
            return 'This sign-in method is not enabled in Firebase Console. Enable it under Authentication → Sign-in method.';
        }
        if (err.code === 'auth/invalid-credential' || err.code === 'auth/wrong-password') {
            return 'Invalid email or password.';
        }
        if (err.code === 'auth/email-already-in-use') {
            return 'An account with this email already exists. Try signing in instead.';
        }
        if (err.code === 'auth/weak-password') {
            return 'Password must be at least 6 characters.';
        }
        if (err.code === 'auth/popup-closed-by-user') {
            return 'Sign-in window closed before completing.';
        }
        return err.message || 'Authentication failed. Please try again.';
    }
    async function handleGoogle() {
        setError('');
        setLoading(true);
        try {
            // The profile is set up once the account is a member (AuthContext);
            // writing it here would be refused for an account without an invite.
            // An account that isn't a member and brought no code is signed out
            // again there and lands on the invite screen.
            clearNotice();
            await signInWithGoogle();
            navigate('/app');
        }
        catch (err) {
            setError(friendlyError(err));
        }
        finally {
            setLoading(false);
        }
    }
    async function handleEmailSubmit(e) {
        e.preventDefault();
        setError('');
        setLoading(true);
        try {
            clearNotice();
            if (tab === 'signin') {
                await signInWithEmail(email, password);
            }
            else {
                await signUpWithEmail(email, password);
            }
            navigate('/app');
        }
        catch (err) {
            setError(friendlyError(err));
        }
        finally {
            setLoading(false);
        }
    }
    function pickTab(next) {
        setTab(next);
        setError('');
    }
    function onTabKey(e) {
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
            e.preventDefault();
            const next = tab === 'signin' ? 'signup' : 'signin';
            pickTab(next);
            document.getElementById(`auth-tab-${next}`)?.focus();
        }
    }
    return (_jsxs(AuthShell, { children: [_jsxs("div", { className: "sfx-auth-head", children: [_jsx("h1", { className: "sfx-auth-title", children: isSignup ? 'Create your account' : 'Welcome back' }), _jsx("p", { className: "sfx-auth-sub", children: isSignup ? 'One account for your timer, goals and history.' : 'Sign in to pick up where you left off.' })] }), hasCode ? (_jsxs("div", { className: "sfx-note sfx-note-ok", children: [_jsx(CheckDot, {}), _jsx("span", { children: "Your invite code is saved. Sign in or create an account to join." })] })) : (_jsx("div", { className: "sfx-note", children: _jsxs("span", { children: ["New here? StudyFlow is invite-only. ", _jsx(Link, { to: "/invite", children: "Enter your invite code" }), " first."] }) })), error && (_jsxs("div", { className: "sfx-alert", role: "alert", children: [_jsx("span", { children: error }), _jsx("button", { type: "button", className: "sfx-alert-x", onClick: () => setError(''), "aria-label": "Dismiss", children: "\u00D7" })] })), _jsxs("button", { type: "button", className: "sfx-google", onClick: handleGoogle, disabled: loading, children: [_jsx(GoogleG, {}), "Continue with Google"] }), _jsx("div", { className: "sfx-or", children: _jsx("span", { children: "or use email" }) }), _jsxs("div", { className: "sfx-seg", role: "tablist", "aria-label": "Email sign-in", "data-pos": tab, children: [_jsx("span", { className: "sfx-seg-thumb", "aria-hidden": "true" }), _jsx("button", { type: "button", role: "tab", id: "auth-tab-signin", "aria-selected": !isSignup, "aria-controls": "auth-email-panel", tabIndex: isSignup ? -1 : 0, onClick: () => pickTab('signin'), onKeyDown: onTabKey, children: "Sign in" }), _jsx("button", { type: "button", role: "tab", id: "auth-tab-signup", "aria-selected": isSignup, "aria-controls": "auth-email-panel", tabIndex: isSignup ? 0 : -1, onClick: () => pickTab('signup'), onKeyDown: onTabKey, children: "Create account" })] }), _jsxs("form", { id: "auth-email-panel", role: "tabpanel", "aria-labelledby": `auth-tab-${tab}`, onSubmit: handleEmailSubmit, noValidate: true, className: "sfx-form", children: [_jsxs("div", { className: "sfx-field", children: [_jsx("label", { htmlFor: "auth-email", children: "Email" }), _jsx("input", { id: "auth-email", className: "sfx-input", type: "email", placeholder: "you@school.edu", value: email, onChange: e => setEmail(e.target.value), required: true, autoComplete: "email", inputMode: "email" })] }), _jsxs("div", { className: "sfx-field", children: [_jsx("label", { htmlFor: "auth-password", children: "Password" }), _jsxs("div", { className: "sfx-input-wrap", children: [_jsx("input", { id: "auth-password", className: "sfx-input", type: showPw ? 'text' : 'password', placeholder: isSignup ? 'At least 8 characters' : '••••••••', value: password, onChange: e => setPassword(e.target.value), required: true, autoComplete: isSignup ? 'new-password' : 'current-password', "aria-describedby": isSignup ? 'auth-password-hint' : undefined }), _jsx("button", { type: "button", className: "sfx-input-btn", onClick: () => setShowPw(v => !v), "aria-label": showPw ? 'Hide password' : 'Show password', "aria-pressed": showPw, children: _jsx(EyeIcon, { off: showPw }) })] }), isSignup && (_jsxs(_Fragment, { children: [showPwMeter && (_jsx("div", { className: "sfx-meter", "aria-hidden": "true", children: [0, 1, 2, 3].map(i => (_jsx("span", { className: i < pwCheck.score ? `is-${pwCheck.label.toLowerCase()}` : '' }, i))) })), _jsx("p", { id: "auth-password-hint", className: "sfx-hint", children: pwCheck.isValid
                                            ? `Strength: ${pwCheck.label}`
                                            : showPwMeter
                                                ? pwCheck.message
                                                : 'Use at least 8 characters.' })] }))] }), _jsx("button", { type: "submit", className: "sfx-btn sfx-btn-primary sfx-btn-block", disabled: loading || (isSignup && !pwCheck.isValid), children: loading
                            ? (isSignup ? 'Creating account…' : 'Signing in…')
                            : (isSignup ? 'Create account' : 'Sign in') })] }), !hasCode && (_jsxs("p", { className: "sfx-auth-alt", children: ["Got an invite? ", _jsx(Link, { to: "/invite", children: "Join StudyFlow" })] }))] }));
}
