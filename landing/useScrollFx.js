import { useEffect } from 'react';
const clamp = v => Math.min(1, Math.max(0, v));
// Scroll and pointer effects for the public pages, in one place:
//  [data-reveal]          fades and lifts in once, when it enters the view
//  [data-progress=enter]  --p runs 0 to 1 as it rises into the upper screen
//  [data-progress=exit]   --p runs 0 to 1 as it scrolls off the top
//  [data-progress=sticky] --p runs 0 to 1 across a tall sticky section; with
//                         data-steps="n" it also sets data-step 0..n-1
//  [data-tilt]            leans toward the pointer and tracks a spotlight
// With reduced motion everything is shown at its resting state.
export function useScrollFx(rootRef) {
    useEffect(() => {
        const root = rootRef.current;
        if (!root)
            return undefined;
        const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
        const cleanups = [];
        const reveals = [...root.querySelectorAll('[data-reveal]')];
        if (reduced || !('IntersectionObserver' in window)) {
            reveals.forEach(el => el.classList.add('is-in'));
        }
        else {
            root.classList.add('fx-ready');
            const io = new IntersectionObserver(entries => {
                for (const e of entries) {
                    if (e.isIntersecting) {
                        e.target.classList.add('is-in');
                        io.unobserve(e.target);
                    }
                }
            }, { rootMargin: '0px 0px -6% 0px', threshold: 0.12 });
            reveals.forEach(el => io.observe(el));
            cleanups.push(() => io.disconnect());
        }
        const tracked = [...root.querySelectorAll('[data-progress]')];
        function update() {
            raf = 0;
            const vh = window.innerHeight || 1;
            for (const el of tracked) {
                const r = el.getBoundingClientRect();
                if (r.bottom < -vh || r.top > vh * 2)
                    continue;
                const mode = el.dataset.progress;
                let p;
                if (mode === 'sticky')
                    p = clamp(-r.top / Math.max(1, r.height - vh));
                else if (mode === 'exit')
                    p = clamp(-r.top / Math.max(1, r.height));
                else
                    p = clamp((vh - r.top) / (vh * 0.75));
                el.style.setProperty('--p', p.toFixed(4));
                const steps = Number(el.dataset.steps);
                if (steps > 0) {
                    const step = String(Math.min(steps - 1, Math.floor(p * steps * 0.999)));
                    if (el.dataset.step !== step)
                        el.dataset.step = step;
                }
            }
        }
        let raf = 0;
        if (reduced) {
            tracked.forEach(el => {
                el.style.setProperty('--p', el.dataset.progress === 'exit' ? '0' : '1');
            });
        }
        else {
            const onScroll = () => { if (!raf)
                raf = requestAnimationFrame(update); };
            update();
            window.addEventListener('scroll', onScroll, { passive: true });
            window.addEventListener('resize', onScroll);
            cleanups.push(() => {
                window.removeEventListener('scroll', onScroll);
                window.removeEventListener('resize', onScroll);
                if (raf)
                    cancelAnimationFrame(raf);
            });
        }
        const finePointer = window.matchMedia?.('(hover: hover) and (pointer: fine)').matches ?? false;
        if (finePointer && !reduced) {
            for (const el of root.querySelectorAll('[data-tilt]')) {
                const move = e => {
                    const r = el.getBoundingClientRect();
                    const x = (e.clientX - r.left) / r.width;
                    const y = (e.clientY - r.top) / r.height;
                    el.style.setProperty('--mx', `${(x * 100).toFixed(1)}%`);
                    el.style.setProperty('--my', `${(y * 100).toFixed(1)}%`);
                    el.style.setProperty('--ry', `${((x - 0.5) * 7).toFixed(2)}deg`);
                    el.style.setProperty('--rx', `${((0.5 - y) * 7).toFixed(2)}deg`);
                };
                const leave = () => {
                    el.style.setProperty('--ry', '0deg');
                    el.style.setProperty('--rx', '0deg');
                };
                el.addEventListener('pointermove', move);
                el.addEventListener('pointerleave', leave);
                cleanups.push(() => {
                    el.removeEventListener('pointermove', move);
                    el.removeEventListener('pointerleave', leave);
                });
            }
        }
        return () => cleanups.forEach(fn => fn());
    }, [rootRef]);
}
