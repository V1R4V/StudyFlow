// Monoline icons for the reminders UI, drawn to match the sidebar set.
function Svg({ size = 16, strokeWidth = 1.8, children }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor"
      strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

export const IconCheck = props => <Svg strokeWidth={2.4} {...props}><path d="M5 10.5l3.2 3L15 6.5" /></Svg>;
export const IconPlus = props => <Svg {...props}><path d="M10 4.5v11M4.5 10h11" /></Svg>;
export const IconClose = props => <Svg {...props}><path d="M5.5 5.5l9 9M14.5 5.5l-9 9" /></Svg>;
export const IconNote = props => <Svg {...props}><path d="M5 3.5h7l3 3v10H5z" /><path d="M8 10h4M8 13h4" /></Svg>;
export const IconList = props => <Svg {...props}><path d="M8.5 6h7M8.5 10h7M8.5 14h7" /><path d="M4.5 6h.01M4.5 10h.01M4.5 14h.01" strokeWidth={2.6} /></Svg>;
export const IconRepeat = props => <Svg {...props}><path d="M4 9V8a3 3 0 0 1 3-3h8l-2.5-2.5M16 11v1a3 3 0 0 1-3 3H5l2.5 2.5" /></Svg>;
export const IconPencil = props => <Svg {...props}><path d="M12.5 4.5l3 3L7 16H4v-3z" /><path d="M10.5 6.5l3 3" /></Svg>;
export const IconTrash = props => <Svg {...props}><path d="M4 6h12M8 6V4h4v2M6 6l.7 10h6.6L14 6" /></Svg>;
export const IconSearch = props => <Svg {...props}><circle cx="9" cy="9" r="5" /><path d="M13 13l3.5 3.5" /></Svg>;
export const IconBell = props => (
  <Svg {...props}>
    <path d="M5 8a5 5 0 0 1 10 0c0 4.5 2 6 2 6H3s2-1.5 2-6" />
    <path d="M8.5 17a1.75 1.75 0 0 0 3 0" />
  </Svg>
);
export const IconCalendar = props => (
  <Svg {...props}><rect x="3.5" y="4.5" width="13" height="12" rx="2" /><path d="M3.5 8.5h13M7 3v3M13 3v3" /></Svg>
);
export const IconClock = props => <Svg {...props}><circle cx="10" cy="10" r="6.5" /><path d="M10 6.5V10l2.2 2.2" /></Svg>;
export const IconFilter = props => <Svg {...props}><path d="M3.5 5h13M6 10h8M8.5 15h3" /></Svg>;
export const IconArrowRight = props => <Svg {...props}><path d="M4.5 10h11M11 5.5l4.5 4.5-4.5 4.5" /></Svg>;

// Agent page: chat and message controls, same monoline set.
export const IconPin = props => <Svg {...props}><path d="M7.5 3.5h5M8.5 3.5v4.2L6 10.5v1.5h8v-1.5l-2.5-2.8V3.5M10 12v4.5" /></Svg>;
export const IconMore = props => <Svg strokeWidth={2.6} {...props}><path d="M5 10h.01M10 10h.01M15 10h.01" /></Svg>;
export const IconCopy = props => <Svg {...props}><rect x="7" y="7" width="9" height="9" rx="2" /><path d="M13 7V5.5A1.5 1.5 0 0 0 11.5 4h-6A1.5 1.5 0 0 0 4 5.5v6A1.5 1.5 0 0 0 5.5 13H7" /></Svg>;
export const IconRegenerate = props => <Svg {...props}><path d="M15.5 8.5A6 6 0 0 0 4.7 7M4.5 11.5A6 6 0 0 0 15.3 13" /><path d="M4.5 3.5V7h3.5M15.5 16.5V13H12" /></Svg>;
export const IconUndo = props => <Svg {...props}><path d="M7.5 5L4 8.5 7.5 12" /><path d="M4 8.5h7.5a4.5 4.5 0 0 1 0 9H9" /></Svg>;
export const IconStop = props => <Svg {...props}><rect x="5.5" y="5.5" width="9" height="9" rx="1.5" fill="currentColor" stroke="none" /></Svg>;
export const IconArchive = props => <Svg {...props}><rect x="3.5" y="4" width="13" height="3.5" rx="1" /><path d="M5 7.5V15a1.5 1.5 0 0 0 1.5 1.5h7A1.5 1.5 0 0 0 15 15V7.5M8.5 10.5h3" /></Svg>;
export const IconGrip = props => <Svg strokeWidth={2.4} {...props}><path d="M7.5 5h.01M12.5 5h.01M7.5 10h.01M12.5 10h.01M7.5 15h.01M12.5 15h.01" /></Svg>;
export const IconArrowUp = props => <Svg {...props}><path d="M10 15.5v-11M5.5 9L10 4.5 14.5 9" /></Svg>;
export const IconArrowDown = props => <Svg {...props}><path d="M10 4.5v11M5.5 11l4.5 4.5 4.5-4.5" /></Svg>;
export const IconAlert = props => <Svg {...props}><circle cx="10" cy="10" r="7" /><path d="M10 6.5v4M10 13.5h.01" /></Svg>;
export const IconTerminal = props => <Svg {...props}><rect x="3" y="4" width="14" height="12" rx="2" /><path d="M6.5 8.5L9 10.5l-2.5 2M11 13h3" /></Svg>;
