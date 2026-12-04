import { useId } from 'react';

// A freestanding desk clock: anodised drum with visible thickness, an engraved
// ruler bezel, a recessed channel the progress runs in, a knob riding the
// channel, and a domed paper face under a lens highlight. Pure SVG, no state.
const C = 200;               // centre of the top face
const R_DRUM = 176;
const R_CHANNEL = 126;
const CIRC = 2 * Math.PI * R_CHANNEL;

const TONES = {
  orange: {
    sideA: 'var(--clock-side-a, #A9795E)', sideB: 'var(--clock-side-b, #D5AD95)',
    faceTop: 'var(--clock-top, #FFF8EF)', faceMid: 'var(--clock-mid, #F3DDCC)', faceBottom: 'var(--clock-bottom, #D7B7A1)',
    rim: 'var(--clock-rim, #FFFCF5)',
    cut: 'var(--clock-cut, rgba(98, 58, 40, 0.52))', lip: 'var(--clock-lip, rgba(255, 250, 242, 0.85))', lit: '#E8540C',
    numeral: 'var(--clock-numeral, rgba(87, 50, 36, 0.7))',
    grooveTop: 'var(--clock-groove-top, #B78B73)', grooveBottom: 'var(--clock-groove-bottom, #FCE8D8)',
    fill: '#FF6A16', step: 'var(--clock-step, #CFA78E)',
  },
  graphite: {
    sideA: '#141312', sideB: '#3A3633',
    faceTop: '#4A4642', faceMid: '#34312E', faceBottom: '#2A2725',
    rim: '#6A645E',
    cut: 'rgba(0, 0, 0, 0.65)', lip: 'rgba(255, 244, 230, 0.18)', lit: '#FFDFC2',
    numeral: 'rgba(255, 244, 230, 0.55)',
    grooveTop: '#141312', grooveBottom: '#3E3A36',
    fill: '#FFDFC2', step: '#1E1C1A',
  },
};

const TICKS = Array.from({ length: 60 }, (_, i) => {
  const a = (i * 6 - 90) * (Math.PI / 180);
  const major = i % 5 === 0;
  const r1 = major ? 152 : 160;
  const r2 = 169;
  return {
    i,
    major,
    x1: C + r1 * Math.cos(a), y1: C + r1 * Math.sin(a),
    x2: C + r2 * Math.cos(a), y2: C + r2 * Math.sin(a),
  };
});

const NUMERALS = Array.from({ length: 12 }, (_, i) => {
  const a = (i * 30 - 90) * (Math.PI / 180);
  return { i, label: String(i * 5).padStart(2, '0'), x: C + 141 * Math.cos(a), y: C + 141 * Math.sin(a) };
});

const PIPS = Array.from({ length: 12 }, (_, i) => {
  const a = (i * 30 - 90) * (Math.PI / 180);
  return { i, x: C + 92 * Math.cos(a), y: C + 92 * Math.sin(a) };
});

export default function DeskClock({ progress = 0, seconds = 0, tone = 'orange', running = false, children }) {
  const id = useId().replace(/:/g, '');
  const t = TONES[tone] || TONES.orange;
  const p = Math.max(0, Math.min(1, progress));
  const lit = Math.floor(p * 60);
  const knobDeg = p * 360;
  const secondDeg = (seconds % 60) * 6;

  return (
    <div className={`desk-clock desk-clock--${tone}${running ? ' is-running' : ''}`}>
      <svg viewBox="0 0 400 424" className="desk-clock-svg" aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id={`${id}-side`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor={t.sideA} />
            <stop offset="0.45" stopColor={t.sideB} />
            <stop offset="0.6" stopColor={t.sideB} />
            <stop offset="1" stopColor={t.sideA} />
          </linearGradient>
          <linearGradient id={`${id}-top`} x1="0.3" y1="0" x2="0.7" y2="1">
            <stop offset="0" stopColor={t.faceTop} />
            <stop offset="0.5" stopColor={t.faceMid} />
            <stop offset="1" stopColor={t.faceBottom} />
          </linearGradient>
          <radialGradient id={`${id}-sheen`} cx="0.32" cy="0.18" r="0.62">
            <stop offset="0" stopColor="#FFFFFF" stopOpacity="0.38" />
            <stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`${id}-rim`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={t.rim} stopOpacity="0.95" />
            <stop offset="0.5" stopColor={t.rim} stopOpacity="0.15" />
            <stop offset="1" stopColor="#000000" stopOpacity="0.2" />
          </linearGradient>
          <linearGradient id={`${id}-groove`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={t.grooveTop} />
            <stop offset="1" stopColor={t.grooveBottom} />
          </linearGradient>
          <linearGradient id={`${id}-step`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={t.step} />
            <stop offset="1" stopColor={t.rim} />
          </linearGradient>
          <radialGradient id={`${id}-paper`} cx="0.42" cy="0.34" r="0.75">
            <stop offset="0" stopColor="var(--clock-paper-top, #FFFFFF)" />
            <stop offset="0.7" stopColor="var(--clock-paper-mid, #FFF5E9)" />
            <stop offset="1" stopColor="var(--clock-paper-bottom, #EBD8C8)" />
          </radialGradient>
          <radialGradient id={`${id}-knob`} cx="0.38" cy="0.3" r="0.8">
            <stop offset="0" stopColor="#FFFFFF" />
            <stop offset="0.65" stopColor="#F3EEE8" />
            <stop offset="1" stopColor="#D9D1C8" />
          </radialGradient>
          <radialGradient id={`${id}-dimple`} cx="0.5" cy="0.65" r="0.6">
            <stop offset="0" stopColor="#FF9C42" />
            <stop offset="1" stopColor="#D9600C" />
          </radialGradient>
          <linearGradient id={`${id}-lens`} x1="0" y1="0" x2="0.6" y2="1">
            <stop offset="0" stopColor="#FFFFFF" stopOpacity="0.9" />
            <stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
          <clipPath id={`${id}-faceclip`}>
            <circle cx={C} cy={C} r="103" />
          </clipPath>
          <filter id={`${id}-blur-lg`} x="-30%" y="-80%" width="160%" height="260%">
            <feGaussianBlur stdDeviation="14" />
          </filter>
          <filter id={`${id}-blur-sm`} x="-20%" y="-80%" width="140%" height="260%">
            <feGaussianBlur stdDeviation="5" />
          </filter>
          <filter id={`${id}-lift`} x="-40%" y="-40%" width="180%" height="180%">
            <feDropShadow dx="0" dy="2.5" stdDeviation="2.2" floodColor="#3A1600" floodOpacity="0.45" />
          </filter>
          <filter id={`${id}-fillshadow`} x="-10%" y="-10%" width="120%" height="120%">
            <feDropShadow dx="0" dy="1" stdDeviation="1" floodColor="#5A2200" floodOpacity="0.45" />
          </filter>
        </defs>

        {/* contact shadow on the desk */}
        <ellipse cx={C} cy="398" rx="168" ry="18" className="desk-clock-shadow-far" filter={`url(#${id}-blur-lg)`} />
        <ellipse cx={C} cy="392" rx="140" ry="8" className="desk-clock-shadow-near" filter={`url(#${id}-blur-sm)`} />

        {/* drum wall: the thickness you see below the top face */}
        <circle cx={C} cy={C + 18} r={R_DRUM} fill={`url(#${id}-side)`} />
        <circle cx={C} cy={C + 18} r={R_DRUM} fill="none" stroke="#000" strokeOpacity="0.12" />

        {/* top face (bezel) */}
        <circle cx={C} cy={C} r={R_DRUM} fill={`url(#${id}-top)`} />
        <circle cx={C} cy={C} r={R_DRUM} fill={`url(#${id}-sheen)`} />
        <circle cx={C} cy={C} r={R_DRUM - 1} fill="none" stroke={`url(#${id}-rim)`} strokeWidth="2" />

        {/* engraved ruler: a light lip under a dark cut; passed minutes inked */}
        <g strokeLinecap="round">
          {TICKS.map(tick => (
            <line key={`lip-${tick.i}`} x1={tick.x1} y1={tick.y1 + 0.9} x2={tick.x2} y2={tick.y2 + 0.9}
              stroke={t.lip} strokeWidth={tick.major ? 2.2 : 1.3} />
          ))}
          {TICKS.map(tick => (
            <line key={`cut-${tick.i}`} x1={tick.x1} y1={tick.y1} x2={tick.x2} y2={tick.y2}
              stroke={tick.i < lit ? t.lit : t.cut} strokeWidth={tick.major ? 2.2 : 1.3}
              className="desk-clock-tick" />
          ))}
        </g>
        <g className="desk-clock-numerals" fill={t.numeral} textAnchor="middle" dominantBaseline="central">
          {NUMERALS.map(n => (
            <text key={n.i} x={n.x} y={n.y}>{n.label}</text>
          ))}
        </g>

        {/* recessed channel */}
        <circle cx={C} cy={C} r={R_CHANNEL} fill="none" stroke={`url(#${id}-groove)`} strokeWidth="20" />
        <circle cx={C} cy={C} r={R_CHANNEL + 10} fill="none" stroke="#000" strokeOpacity="0.16" strokeWidth="1" />
        <circle cx={C} cy={C} r={R_CHANNEL - 10.5} fill="none" stroke={t.lip} strokeWidth="1" />

        {/* progress, running inside the channel */}
        <circle
          className="desk-clock-fill"
          cx={C} cy={C} r={R_CHANNEL}
          fill="none" stroke={t.fill} strokeWidth="10" strokeLinecap="round"
          strokeDasharray={`${p * CIRC} ${CIRC}`}
          transform={`rotate(-90 ${C} ${C})`}
          filter={`url(#${id}-fillshadow)`}
          opacity={p > 0 ? 1 : 0}
        />

        {/* stepped bezel down to the face */}
        <circle cx={C} cy={C} r="110" fill={`url(#${id}-step)`} />
        <circle cx={C} cy={C} r="104" fill={`url(#${id}-paper)`} />
          <circle cx={C} cy={C} r="104" fill="none" stroke="#7C4D32" strokeOpacity="0.2" strokeWidth="1.5" />

        <g clipPath={`url(#${id}-faceclip)`}>
          <circle cx={C} cy={C - 6} r="108" fill="none" stroke="#4A3420" strokeOpacity="0.07" strokeWidth="10" />
          {PIPS.map(pip => (
            <circle key={pip.i} cx={pip.x} cy={pip.y} r={pip.i % 3 === 0 ? 1.9 : 1.2} fill="var(--clock-pip, #252525)" fillOpacity={pip.i % 3 === 0 ? 0.42 : 0.24} />
          ))}
          <g className="desk-clock-second" style={{ transform: `rotate(${secondDeg}deg)` }}>
            <circle cx={C} cy={C - 92} r="3.2" fill="#F97316" />
          </g>
          <ellipse cx="160" cy="138" rx="74" ry="34" transform="rotate(-28 160 138)" fill={`url(#${id}-lens)`} opacity="0.55" />
        </g>

        {/* knob riding the channel */}
        <g className="desk-clock-knob" style={{ transform: `rotate(${knobDeg}deg)` }}>
          <g filter={`url(#${id}-lift)`}>
            <circle cx={C} cy={C - R_CHANNEL} r="15" fill={`url(#${id}-knob)`} />
          </g>
          <circle cx={C} cy={C - R_CHANNEL} r="14.5" fill="none" stroke="#000" strokeOpacity="0.08" />
          <circle cx={C} cy={C - R_CHANNEL + 0.6} r="5" fill={`url(#${id}-dimple)`} />
          <circle cx={C} cy={C - R_CHANNEL} r="5" fill="none" stroke="#7A2E00" strokeOpacity="0.35" strokeWidth="0.8" />
        </g>
      </svg>

      <div className="desk-clock-face">{children}</div>
    </div>
  );
}
