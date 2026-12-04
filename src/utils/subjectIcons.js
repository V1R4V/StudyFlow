import { subjectMark } from './subjectMark.js';

// Icons a subject can wear. 'auto' picks a desk mark from the name; 'mark:*' are the rendered
// porcelain objects in public/desk; 'glyph:*' are Phosphor icons engraved into a porcelain tile.
export const DESK_MARKS = [
  ['ruler-chart', 'Ruler chart'], ['database', 'Database'], ['code-keycap', 'Code keycap'], ['book', 'Book'],
  ['briefcase', 'Briefcase'], ['flask', 'Flask'], ['calendar', 'Calendar'], ['mic', 'Microphone'],
  ['pencil', 'Pencil'], ['globe', 'Globe'], ['compass', 'Compass'], ['bulb', 'Light bulb'],
];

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
