import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useRef, useState } from 'react';
// A drawn (not screenshotted) StudyFlow desk for the landing page. Every
// number is sample data, and the page says so under it.
const WEEK = [
    { d: 'Sun', h: 1.6 }, { d: 'Mon', h: 3.4 }, { d: 'Tue', h: 2.7 }, { d: 'Wed', h: 4.1 },
    { d: 'Thu', h: 3.2 }, { d: 'Fri', h: 1.9 }, { d: 'Sat', h: 2.4 },
];
const SUBJECTS = [
    { name: 'Algorithms', done: 5.5, goal: 6, color: '#F97316' },
    { name: 'Linear algebra', done: 3.2, goal: 5, color: '#FFB46A' },
    { name: 'Economics', done: 2.1, goal: 4, color: '#F2C9A8' },
    { name: 'Systems', done: 4, goal: 4, color: '#E2480B' },
];
const RING = 2 * Math.PI * 52;
function useCountdown(ref, from) {
    const [left, setLeft] = useState(from);
    useEffect(() => {
        const el = ref.current;
        const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        if (!el || reduced || !('IntersectionObserver' in window))
            return undefined;
        let id = 0;
        const io = new IntersectionObserver(([e]) => {
            clearInterval(id);
            if (e.isIntersecting)
                id = setInterval(() => setLeft(s => (s <= 1 ? from : s - 1)), 1000);
        });
        io.observe(el);
        return () => { clearInterval(id); io.disconnect(); };
    }, [ref, from]);
    return left;
}
const mmss = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
export default function ProductMock() {
    const ref = useRef(null);
    const total = 50 * 60;
    const left = useCountdown(ref, 47 * 60 + 12);
    // The ring shows time left, so it drains as the countdown runs.
    const frac = left / total;
    const max = Math.max(...WEEK.map(w => w.h));
    return (_jsxs("div", { className: "sfx-mock", ref: ref, "aria-hidden": "true", children: [_jsxs("div", { className: "sfx-mock-bar", children: [_jsx("span", {}), _jsx("span", {}), _jsx("span", {}), _jsx("div", { className: "sfx-mock-url", children: "studyflow.vibhrav.com/app" })] }), _jsxs("div", { className: "sfx-mock-body", children: [_jsxs("nav", { className: "sfx-mock-side", children: [_jsx("i", { className: "is-on" }), _jsx("i", {}), _jsx("i", {}), _jsx("i", {}), _jsx("i", {}), _jsx("i", {})] }), _jsxs("div", { className: "sfx-mock-main", children: [_jsxs("div", { className: "sfx-mock-head", children: [_jsxs("div", { children: [_jsx("div", { className: "sfx-mock-kicker", children: "Tuesday" }), _jsx("div", { className: "sfx-mock-title", children: "Good evening. Ready to focus?" })] }), _jsx("div", { className: "sfx-mock-chip", children: "12-day streak" })] }), _jsxs("div", { className: "sfx-mock-grid", children: [_jsxs("div", { className: "sfx-mock-card sfx-mock-timer", children: [_jsxs("svg", { viewBox: "0 0 120 120", className: "sfx-mock-ring", children: [_jsx("defs", { children: _jsxs("linearGradient", { id: "sfxRingGrad", x1: "0", y1: "0", x2: "1", y2: "1", children: [_jsx("stop", { offset: "0", stopColor: "#FFDFC2" }), _jsx("stop", { offset: ".45", stopColor: "#FF9C42" }), _jsx("stop", { offset: "1", stopColor: "#F97316" })] }) }), _jsx("circle", { cx: "60", cy: "60", r: "52", className: "sfx-mock-ring-track" }), _jsx("circle", { cx: "60", cy: "60", r: "52", className: "sfx-mock-ring-fill", strokeDasharray: RING, strokeDashoffset: RING * (1 - frac), transform: "rotate(-90 60 60)" })] }), _jsxs("div", { className: "sfx-mock-timer-read", children: [_jsx("span", { className: "sfx-mock-timer-mode", children: "Pomodoro \u00B7 Algorithms" }), _jsx("span", { className: "sfx-mock-timer-time", children: mmss(left) }), _jsx("span", { className: "sfx-mock-timer-cta", children: "Pause" })] })] }), _jsxs("div", { className: "sfx-mock-kpis", children: [_jsxs("div", { className: "sfx-mock-card sfx-mock-kpi", children: [_jsx("span", { children: "Today" }), _jsx("strong", { children: "3h 12m" }), _jsx("em", { children: "+48m vs avg" })] }), _jsxs("div", { className: "sfx-mock-card sfx-mock-kpi", children: [_jsx("span", { children: "This week" }), _jsx("strong", { children: "19h 18m" }), _jsx("em", { children: "68% of goal" })] })] }), _jsxs("div", { className: "sfx-mock-card sfx-mock-week", children: [_jsx("div", { className: "sfx-mock-label", children: "Weekly trend" }), _jsx("div", { className: "sfx-mock-bars", children: WEEK.map((w, i) => (_jsxs("div", { className: `sfx-mock-barcol${i === 3 ? ' is-peak' : ''}`, children: [_jsx("div", { className: "sfx-mock-bar", style: { '--h': `${(w.h / max) * 100}%`, '--i': i } }), _jsx("span", { children: w.d[0] })] }, w.d))) })] }), _jsxs("div", { className: "sfx-mock-card sfx-mock-subjects", children: [_jsx("div", { className: "sfx-mock-label", children: "Goals this week" }), SUBJECTS.map(s => (_jsxs("div", { className: "sfx-mock-subject", children: [_jsx("span", { className: "sfx-mock-dot", style: { background: s.color } }), _jsx("span", { className: "sfx-mock-sname", children: s.name }), _jsx("span", { className: "sfx-mock-track", children: _jsx("span", { style: { width: `${Math.min(100, (s.done / s.goal) * 100)}%`, background: s.color } }) }), _jsxs("span", { className: "sfx-mock-hours", children: [s.done, "/", s.goal, "h"] })] }, s.name)))] })] })] })] })] }));
}
