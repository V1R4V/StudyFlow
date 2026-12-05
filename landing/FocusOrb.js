import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useRef } from 'react';
import { createOrb } from './orb.js';
const clamp = v => Math.min(1, Math.max(0, v));
// mode "exit": 0 while the host sits at the top of the page, 1 once it has
// scrolled fully out (the hero). mode "through": 0 entering, 1 leaving.
function progressOf(el, mode) {
    const r = el.getBoundingClientRect();
    const vh = window.innerHeight || 1;
    if (mode === 'through')
        return clamp((vh - r.top) / (vh + r.height));
    return clamp(-r.top / Math.max(1, r.height));
}
export default function FocusOrb({ className = '', mode = 'exit' }) {
    const canvasRef = useRef(null);
    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas)
            return undefined;
        const host = canvas.closest('[data-orb-host]') || canvas.parentElement;
        const shell = canvas.parentElement;
        const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
        let orb = null;
        try {
            orb = createOrb(canvas, { getScroll: () => progressOf(host, mode), reduced });
        }
        catch {
            orb = null;
        }
        // No WebGL (old device, blocked GPU): the CSS orb underneath shows instead.
        const fallback = () => shell.classList.add('is-fallback');
        if (!orb)
            fallback();
        else
            shell.classList.add('is-live');
        canvas.addEventListener('orb-lost', fallback);
        return () => {
            canvas.removeEventListener('orb-lost', fallback);
            orb?.destroy();
        };
    }, [mode]);
    return (_jsxs("div", { className: `sfx-orb ${className}`, "aria-hidden": "true", children: [_jsx("div", { className: "sfx-orb-fallback" }), _jsx("canvas", { ref: canvasRef, className: "sfx-orb-canvas" })] }));
}
