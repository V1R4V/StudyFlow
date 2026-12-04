import { useId } from 'react';
import { useTheme } from '../context/ThemeContext';

// Porcelain by day; by night a graphite tile with an ivory dial, like the night desk clock. The orange bezel never changes.
const TONES = {
  light: { skirt: '#CFC7BD', tile: ['#FFFFFF', '#ECE8E3'], rim: ['#FFFFFF', 0.9], face: ['#FFFFFF', '#F4F2EF', '#E4E0DA'] },
  dark: { skirt: '#0C0B0A', tile: ['#403B37', '#2B2825'], rim: ['#FFF4E6', 0.12], face: ['#FBF6EF', '#EFE5D8', '#D3C4B2'] },
};

// StudyFlow's mark: a desk timer dial set in a raised porcelain tile. Anodised orange bezel, porcelain face with engraved ticks,
// a 270° orange arc of focus and a graphite pip where it stopped. Redrawn from the 2026-12-04 Gemini icon.
export default function BrandMark({ size = 36, className = '', tone }) {
  const id = useId().replace(/:/g, '');
  const { theme } = useTheme();
  const t = TONES[tone || theme] || TONES.light;
  return (
    <svg
      className={`sf-brand-mark ${className}`}
      width={size}
      height={size}
      viewBox="0 0 40 40"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`${id}-tile`} x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0" stopColor={t.tile[0]} />
          <stop offset="1" stopColor={t.tile[1]} />
        </linearGradient>
        <linearGradient id={`${id}-bezel`} x1="0.15" y1="0" x2="0.85" y2="1">
          <stop offset="0" stopColor="#FFB46A" />
          <stop offset="0.45" stopColor="#F47216" />
          <stop offset="1" stopColor="#B84E08" />
        </linearGradient>
        <radialGradient id={`${id}-face`} cx="0.38" cy="0.3" r="0.8">
          <stop offset="0" stopColor={t.face[0]} />
          <stop offset="0.7" stopColor={t.face[1]} />
          <stop offset="1" stopColor={t.face[2]} />
        </radialGradient>
      </defs>
      <rect x="0.5" y="1.6" width="39" height="38.2" rx="11" fill={t.skirt} />
      <rect x="0.5" y="0.2" width="39" height="38.2" rx="11" fill={`url(#${id}-tile)`} />
      <rect x="1" y="0.7" width="38" height="37.2" rx="10.5" fill="none" stroke={t.rim[0]} strokeOpacity={t.rim[1]} strokeWidth="0.8" />
      <g transform="translate(20 19.3) scale(0.74) translate(-20 -20)">
      <circle cx="20" cy="21.6" r="18.6" fill="#8F3A05" fillOpacity="0.3" />
      <circle cx="20" cy="20" r="18.6" fill={`url(#${id}-bezel)`} />
      <circle cx="20" cy="20" r="18.1" fill="none" stroke="#FFE2C4" strokeOpacity="0.6" strokeWidth="0.8" />
      <circle cx="20" cy="20" r="15.4" fill="#7A3104" fillOpacity="0.55" />
      <circle cx="20" cy="20.5" r="14.6" fill={`url(#${id}-face)`} />
      <path d="M20.00 8.70L20.00 6.80M23.13 8.31L23.42 7.25M26.05 9.52L26.60 8.57M28.56 11.44L29.33 10.67M30.48 13.95L31.43 13.40M31.69 16.87L32.75 16.58M31.30 20.00L33.20 20.00M31.69 23.13L32.75 23.42M30.48 26.05L31.43 26.60M28.56 28.56L29.33 29.33M26.05 30.48L26.60 31.43M23.13 31.69L23.42 32.75M20.00 31.30L20.00 33.20M16.87 31.69L16.58 32.75M13.95 30.48L13.40 31.43M11.44 28.56L10.67 29.33M9.52 26.05L8.57 26.60M8.31 23.13L7.25 23.42M8.70 20.00L6.80 20.00M8.31 16.87L7.25 16.58M9.52 13.95L8.57 13.40M11.44 11.44L10.67 10.67M13.95 9.52L13.40 8.57M16.87 8.31L16.58 7.25" stroke="#252525" strokeOpacity="0.22" strokeWidth="0.55" strokeLinecap="round" />
      <path d="M20 10.6 A9.4 9.4 0 1 1 10.6 20" fill="none" stroke="#F47216" strokeWidth="3" strokeLinecap="round" />
      <circle cx="10.6" cy="20" r="2.3" fill="#2B2B2B" />
      <circle cx="10.1" cy="19.4" r="0.7" fill="#FFFFFF" fillOpacity="0.5" />
      </g>
    </svg>
  );
}
