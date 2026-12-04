import { subjectMark } from './subjectMark.js';

// Icons a subject can wear. 'auto' picks a desk mark from the name; 'mark:*' are the rendered
// porcelain objects in public/desk; 'glyph:*' are Phosphor icons engraved into a porcelain tile.
export const MARK_GROUPS = [
  ['Study and work', [['flashcards', 'Flash cards'], ['clipboard', 'Clipboard'], ['calendar', 'Calendar'], ['hourglass', 'Hourglass'],
    ['stopwatch', 'Stopwatch'], ['magnifier', 'Magnifier'], ['bulb', 'Light bulb'], ['headphones', 'Headphones'],
    ['mic', 'Microphone'], ['briefcase', 'Briefcase'], ['diploma', 'Diploma'], ['chess', 'Chess knight']]],
  ['Computing', [['code-keycap', 'Code keycap'], ['terminal', 'Terminal'], ['database', 'Database'], ['server', 'Server'],
    ['chip', 'Chip'], ['robot', 'Robot'], ['bug', 'Bug'], ['duck', 'Rubber duck'], ['lock', 'Lock'], ['router', 'Router'],
    ['usb', 'USB stick'], ['floppy', 'Floppy disk'], ['mouse', 'Mouse'], ['gears', 'Gears']]],
  ['Maths and science', [['ruler-chart', 'Ruler chart'], ['calculator', 'Calculator'], ['compass', 'Compass'],
    ['abacus', 'Abacus'], ['flask', 'Flask'], ['microscope', 'Microscope'], ['molecule', 'Molecule'], ['dna', 'DNA'],
    ['magnet', 'Magnet'], ['telescope', 'Telescope'], ['brain', 'Brain'], ['stethoscope', 'Stethoscope'], ['plant', 'Plant']]],
  ['Humanities and arts', [['book', 'Book'], ['pencil', 'Pencil'], ['globe', 'Globe'], ['scales', 'Scales'],
    ['column', 'Column'], ['palette', 'Palette'], ['metronome', 'Metronome'], ['camera', 'Camera'], ['clapperboard', 'Clapperboard']]],
];

export const DESK_MARKS = MARK_GROUPS.flatMap(([, marks]) => marks);

// Grouped by field of study so the picker reads like a course catalogue.
export const GLYPH_GROUPS = [
  ['Computing', [['code', 'Programming'], ['terminal', 'Systems'], ['database', 'Databases'], ['cpu', 'Hardware'], ['robot', 'AI and ML']]],
  ['Maths and data', [['function', 'Calculus'], ['math', 'Algebra'], ['calculator', 'Statistics'], ['chart', 'Data analysis']]],
  ['Sciences', [['atom', 'Physics'], ['flask', 'Chemistry'], ['dna', 'Biology'], ['brain', 'Psychology'], ['heartbeat', 'Medicine'], ['planet', 'Astronomy'], ['leaf', 'Environment']]],
  ['Humanities and languages', [['book', 'Literature'], ['pen', 'Writing'], ['translate', 'Languages'], ['globe', 'Geography'], ['scales', 'Law'], ['cap', 'Education']]],
  ['Arts and media', [['palette', 'Art'], ['music', 'Music'], ['camera', 'Photography'], ['film', 'Film']]],
  ['Career and life', [['briefcase', 'Career'], ['bank', 'Finance'], ['notebook', 'Planning'], ['mic', 'Presenting'], ['barbell', 'Fitness'], ['bulb', 'Research']]],
];

export const ENGRAVED_GLYPHS = GLYPH_GROUPS.flatMap(([, glyphs]) => glyphs);

const MARK_KEYS = new Set(DESK_MARKS.map(([key]) => key));
const GLYPH_KEYS = new Set(ENGRAVED_GLYPHS.map(([key]) => key));

export function isSubjectIcon(value) {
  if (value === 'auto') return true;
  if (typeof value !== 'string') return false;
  const [kind, key] = value.split(':');
  return (kind === 'mark' && MARK_KEYS.has(key)) || (kind === 'glyph' && GLYPH_KEYS.has(key));
}

// What to draw for a subject: { kind: 'mark' | 'glyph' | 'letter', key }.
export function resolveSubjectIcon(subject) {
  const icon = subject?.icon;
  if (isSubjectIcon(icon) && icon !== 'auto') {
    const [kind, key] = icon.split(':');
    return { kind, key };
  }
  const mark = subjectMark(subject?.name);
  return mark ? { kind: 'mark', key: mark } : { kind: 'letter', key: subject?.name?.[0]?.toUpperCase() || '?' };
}
