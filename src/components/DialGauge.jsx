import { useId } from 'react';

// A small rotary gauge: a raised paper puck with an engraved scale, an orange
// arc in a recessed channel, and a knob whose pointer marks the value.
const TICKS = Array.from({ length: 25 }, (_, i) => {
  const a = ((-225 + i * 11.25) * Math.PI) / 180;
  const major = i % 6 === 0;
  return { i, major, x1: 50 + (major ? 39 : 41) * Math.cos(a), y1: 50 + (major ? 39 : 41) * Math.sin(a), x2: 50 + 45 * Math.cos(a), y2: 50 + 45 * Math.sin(a) };
});

const R = 32;
const SWEEP = 270;
const ARC_LEN = 2 * Math.PI * R * (SWEEP / 360);

export default function DialGauge({ percent = 0, size = 84 }) {
  const id = useId().replace(/:/g, '');
  const p = Math.max(0, Math.min(100, percent)) / 100;
  const pointerDeg = -135 + p * SWEEP;
  return (
    <svg className="desk-gauge" width={size} height={size} viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id={`${id}-puck`} cx="0.4" cy="0.3" r="0.8">
          <stop offset="0" style={{ stopColor: 'var(--desk-gauge-hi)' }} />
          <stop offset="1" style={{ stopColor: 'var(--desk-gauge-lo)' }} />
        </radialGradient>
        <radialGradient id={`${id}-cap`} cx="0.4" cy="0.3" r="0.8">
          <stop offset="0" stopColor="#FFB067" />
          <stop offset="0.6" stopColor="#F97316" />
          <stop offset="1" stopColor="#D9600C" />
        </radialGradient>
        <filter id={`${id}-sh`} x="-30%" y="-30%" width="160%" height="160%">
          <feDropShadow dx="0" dy="1.6" stdDeviation="1.6" floodColor="#3A1600" floodOpacity="0.4" />
        </filter>
      </defs>
      <circle cx="50" cy="50" r="48" fill={`url(#${id}-puck)`} className="desk-gauge-puck" />
      {TICKS.map(t => (
        <line key={t.i} x1={t.x1} y1={t.y1} x2={t.x2} y2={t.y2} className={`desk-gauge-tick${t.i / 24 <= p && p > 0 ? ' is-lit' : ''}`}
          strokeWidth={t.major ? 1.6 : 0.9} strokeLinecap="round" />
      ))}
      <circle cx="50" cy="50" r={R} fill="none" className="desk-gauge-channel" strokeWidth="7"
        strokeDasharray={`${ARC_LEN} 999`} transform="rotate(135 50 50)" strokeLinecap="round" />
      <circle cx="50" cy="50" r={R} fill="none" stroke="#F97316" strokeWidth="4.5" className="desk-gauge-arc"
        strokeDasharray={`${ARC_LEN * p} 999`} transform="rotate(135 50 50)" strokeLinecap="round" opacity={p > 0 ? 1 : 0} />
      <g filter={`url(#${id}-sh)`}>
        <circle cx="50" cy="50" r="21" fill={`url(#${id}-cap)`} />
      </g>
      <circle cx="50" cy="50" r="20.5" fill="none" stroke="#FFE2C4" strokeOpacity="0.6" strokeWidth="0.8" />
      <g style={{ transform: `rotate(${pointerDeg}deg)`, transformOrigin: '50px 50px' }} className="desk-gauge-pointer">
        <line x1="50" y1="34" x2="50" y2="41" stroke="#252525" strokeWidth="2.6" strokeLinecap="round" />
      </g>
    </svg>
  );
}
