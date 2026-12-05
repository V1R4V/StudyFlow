import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Link } from 'react-router-dom';
import { ArrowLeftIconShim } from './authIcons.js';
import BrandMark from '../components/BrandMark.js';
import FocusOrb from './FocusOrb.js';
// The frame shared by sign-in and the invite screen: the form on the left,
// the focus core and a short promise on the right (hidden on phones).
export default function AuthShell({ children }) {
    return (_jsx("div", { className: "sfx sfx-auth", children: _jsxs("main", { id: "main-content", tabIndex: -1, className: "sfx-auth-grid", children: [_jsxs("section", { className: "sfx-auth-panel", children: [_jsxs("header", { className: "sfx-auth-top", children: [_jsxs(Link, { to: "/", className: "sfx-brand", "aria-label": "StudyFlow home", children: [_jsx(BrandMark, { size: 30, tone: "dark" }), _jsx("span", { children: "StudyFlow" })] }), _jsxs(Link, { to: "/", className: "sfx-link sfx-link-sm", children: [_jsx(ArrowLeftIconShim, {}), " Home"] })] }), _jsx("div", { className: "sfx-auth-body", children: children }), _jsx("footer", { className: "sfx-auth-foot", children: "Invite-only while we grow. Your sessions stay in your own account." })] }), _jsxs("aside", { className: "sfx-auth-art", "aria-hidden": "true", "data-orb-host": true, children: [_jsxs("div", { className: "sfx-hero-bg", children: [_jsx("div", { className: "sfx-grid" }), _jsx("div", { className: "sfx-glow sfx-glow-a" })] }), _jsx(FocusOrb, { className: "sfx-auth-orb", mode: "through" }), _jsxs("div", { className: "sfx-auth-promise", children: [_jsxs("p", { className: "sfx-auth-quote", children: ["Make every study hour ", _jsx("em", { className: "sfx-chroma", children: "count." })] }), _jsxs("ul", { children: [_jsx("li", { children: "Focus timer that logs real minutes per subject" }), _jsx("li", { children: "Weekly goals that only move when you study" }), _jsx("li", { children: "Streaks, trends and a study heatmap" })] })] })] })] }) }));
}
