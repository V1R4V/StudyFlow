import { useId } from 'react';

// StudyFlow's mark: an orange keycap with an engraved dial arc and its knob.
export default function BrandMark({ size = 36, className = '' }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg
      className={`sf-brand-mark ${className}`}
      width={size}
      height={size}
      viewBox="0 0 40 40"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`${id}-face`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFB067" />
          <stop offset="0.55" stopColor="#FF8A2B" />
          <stop offset="1" stopColor="#F26A12" />
        </linearGradient>
        <radialGradient id={`${id}-sheen`} cx="0.3" cy="0.15" r="0.7">
          <stop offset="0" stopColor="#FFF3E6" stopOpacity="0.75" />
          <stop offset="1" stopColor="#FFF3E6" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect x="2" y="4" width="36" height="35" rx="10" fill="#C95A0C" />
      <rect x="2" y="1" width="36" height="35" rx="10" fill={`url(#${id}-face)`} />
      <rect x="2" y="1" width="36" height="35" rx="10" fill={`url(#${id}-sheen)`} />
      <rect x="2.5" y="1.5" width="35" height="34" rx="9.5" fill="none" stroke="#FFE2C4" strokeOpacity="0.55" />
      {/* engraved arc: a light lip under a dark cut */}
      <path d="M12.2 26.3 A10 10 0 1 1 27.8 26.3" fill="none" stroke="#FFD3AA" strokeWidth="3.2" strokeLinecap="round" transform="translate(0 0.7)" />
      <path d="M12.2 26.3 A10 10 0 1 1 27.8 26.3" fill="none" stroke="#B84E08" strokeWidth="3.2" strokeLinecap="round" />
      <circle cx="27.8" cy="26.3" r="3.4" fill="#252525" />
      <circle cx="27.2" cy="25.6" r="1.1" fill="#FFFFFF" fillOpacity="0.55" />
    </svg>
  );
}
