// Tool definitions for the StudyFlow agent, shared by the server (which sends
// them to Claude) and the browser (which validates every call before running
// it). Keep this file dependency-free so both sides can import it.
//
// Security model, in one paragraph: the agent can only do what the signed-in
// user could already do by clicking around the app. Tools run in the browser
// through the same StudyData/Reminders code paths the UI uses, under the
// user's own Firebase session, so Firestore rules still decide every read and
// write. No tool takes a user id, a collection name, a path or a query; the
// executor fills those in from the signed-in session. There are no delete
// tools, and write tools are capped per turn and (by default) need the user
// to approve them on the Agent page.

export const AGENT_LIMITS = Object.freeze({
  // Request shape (server enforced).
  MAX_BODY_BYTES: 200_000,
  MAX_MESSAGES: 80,
  MAX_USER_TEXT_CHARS: 4_000,
  MAX_TOOL_RESULT_CHARS: 24_000,
  MAX_BLOCKS_PER_MESSAGE: 40,
  // Behaviour (browser enforced, server re-checks where it can).
  MAX_WRITES_PER_TURN: 12,
  MAX_STEPS_PER_TURN: 10,
  MAX_LIST_ITEMS: 200,
  // Field limits mirror firestore.rules / firebaseService.js.
  SUBJECT_NAME_MAX: 60,
  NOTES_MAX: 500,
  REMINDER_TITLE_MAX: 200,
  REMINDER_NOTE_MAX: 2_000,
  MAX_PLAN_HOURS: 24,
  MAX_SESSION_MINUTES: 1_440,
  MAX_WEEKLY_GOAL: 168,
  MAX_DAILY_GOAL: 24,
  MAX_RANGE_DAYS: 92,
});

const DATE_PATTERN = '^\\d{4}-\\d{2}-\\d{2}$';
const TIME_PATTERN = '^([01]\\d|2[0-3]):[0-5]\\d$';
const COLOR_PATTERN = '^#[0-9a-fA-F]{6}$';
const ID_PATTERN = '^[A-Za-z0-9_-]{1,128}$';

const L = AGENT_LIMITS;

function objectSchema(properties, required = []) {
  return { type: 'object', properties, required, additionalProperties: false };
}

// `kind` is ours (not sent to Claude): 'read' runs without approval, 'write'
// changes the user's data and goes through the approval + per-turn cap.
export const AGENT_TOOLS = [
  {
    name: 'get_context',
    kind: 'read',
    description: "Get today's date, the user's time zone and the current Sunday-to-Saturday week. Call this first when dates matter.",
    input_schema: objectSchema({}),
  },
  {
    name: 'list_subjects',
    kind: 'read',
    description: "List the user's subjects with their id, name, color and weekly/daily goal in hours.",
    input_schema: objectSchema({}),
  },
  {
    name: 'get_week_plan',
    kind: 'read',
    description: 'Get planned hours and logged study hours per subject for each day of the Sunday-to-Saturday week containing week_of.',
    input_schema: objectSchema({
      week_of: { type: 'string', pattern: DATE_PATTERN, description: 'Any date (YYYY-MM-DD) in the week to read.' },
    }, ['week_of']),
  },
  {
    name: 'list_sessions',
    kind: 'read',
    description: `List logged study sessions between two dates (inclusive, at most ${L.MAX_RANGE_DAYS} days apart), newest first.`,
    input_schema: objectSchema({
      start_date: { type: 'string', pattern: DATE_PATTERN },
      end_date: { type: 'string', pattern: DATE_PATTERN },
    }, ['start_date', 'end_date']),
  },
  {
    name: 'list_reminders',
    kind: 'read',
    description: "List the user's open (not done) reminders.",
    input_schema: objectSchema({}),
  },
  {
    name: 'create_subject',
    kind: 'write',
    description: 'Create a new subject. Check list_subjects first so you do not create a duplicate.',
    input_schema: objectSchema({
      name: { type: 'string', minLength: 1, maxLength: L.SUBJECT_NAME_MAX },
      color: { type: 'string', pattern: COLOR_PATTERN, description: 'Hex color like #2b4bee.' },
      weekly_goal_hours: { type: 'number', minimum: 0, maximum: L.MAX_WEEKLY_GOAL },
    }, ['name']),
  },
  {
    name: 'set_subject_goal',
    kind: 'write',
    description: "Set a subject's weekly goal in hours (and optionally its daily goal).",
    input_schema: objectSchema({
      subject_id: { type: 'string', pattern: ID_PATTERN },
      weekly_goal_hours: { type: 'number', minimum: 0, maximum: L.MAX_WEEKLY_GOAL },
      daily_goal_hours: { type: 'number', minimum: 0, maximum: L.MAX_DAILY_GOAL },
    }, ['subject_id', 'weekly_goal_hours']),
  },
  {
    name: 'set_plan_hours',
    kind: 'write',
    description: 'Set the planned study hours for one subject on one date in the Command Center planner. Hours replace any existing plan for that cell; 0 clears it.',
    input_schema: objectSchema({
      subject_id: { type: 'string', pattern: ID_PATTERN },
      date: { type: 'string', pattern: DATE_PATTERN },
      hours: { type: 'number', minimum: 0, maximum: L.MAX_PLAN_HOURS },
    }, ['subject_id', 'date', 'hours']),
  },
  {
    name: 'log_study_session',
    kind: 'write',
    description: 'Record study time the user already did (not planned time). Only use when the user tells you they studied.',
    input_schema: objectSchema({
      subject_id: { type: 'string', pattern: ID_PATTERN },
      date: { type: 'string', pattern: DATE_PATTERN, description: 'Day the study happened; not in the future.' },
      minutes: { type: 'integer', minimum: 1, maximum: L.MAX_SESSION_MINUTES },
      focus_rating: { type: 'integer', minimum: 1, maximum: 5 },
      notes: { type: 'string', maxLength: L.NOTES_MAX },
    }, ['subject_id', 'date', 'minutes']),
  },
  {
    name: 'create_reminder',
    kind: 'write',
    description: 'Create a reminder, optionally with a due date/time and a linked subject.',
    input_schema: objectSchema({
      title: { type: 'string', minLength: 1, maxLength: L.REMINDER_TITLE_MAX },
      due_date: { type: 'string', pattern: DATE_PATTERN },
      due_time: { type: 'string', pattern: TIME_PATTERN, description: '24-hour HH:MM; needs due_date.' },
      priority: { type: 'string', enum: ['none', 'low', 'medium', 'high'] },
      subject_id: { type: 'string', pattern: ID_PATTERN },
      note: { type: 'string', maxLength: L.REMINDER_NOTE_MAX },
    }, ['title']),
  },
];

export const TOOL_BY_NAME = new Map(AGENT_TOOLS.map(tool => [tool.name, tool]));
export const TOOL_NAMES = new Set(TOOL_BY_NAME.keys());

export function isWriteTool(name) {
  return TOOL_BY_NAME.get(name)?.kind === 'write';
}

// Strict tool use doesn't accept numeric/length/pattern constraints, so the
// schema Claude sees carries them as words in each field's description (and
// `format: date` for dates). validateToolInput below still enforces the full
// constraints before anything runs.
function claudeField(spec) {
  const { minimum, maximum, minLength, maxLength, pattern, description, ...rest } = spec;
  const notes = [];
  if (description) notes.push(description);
  if (pattern === DATE_PATTERN) rest.format = 'date';
  else if (pattern === TIME_PATTERN) notes.push('Format HH:MM (24-hour).');
  else if (pattern === COLOR_PATTERN) notes.push('Format #RRGGBB.');
  else if (pattern === ID_PATTERN) notes.push('An id returned by list_subjects.');
  if (minimum != null || maximum != null) notes.push(`Between ${minimum ?? '-'} and ${maximum ?? '-'}.`);
  if (maxLength != null) notes.push(`At most ${maxLength} characters.`);
  return notes.length ? { ...rest, description: notes.join(' ') } : rest;
}

// The shape Claude receives: no `kind`, strict schemas.
export function toolsForClaude() {
  return AGENT_TOOLS.map(({ name, description, input_schema }) => ({
    name,
    description,
    strict: true,
    input_schema: {
      ...input_schema,
      properties: Object.fromEntries(
        Object.entries(input_schema.properties).map(([key, spec]) => [key, claudeField(spec)])
      ),
    },
  }));
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    && Object.getPrototypeOf(value) === Object.prototype;
}

export function isRealDate(value) {
  if (typeof value !== 'string' || !new RegExp(DATE_PATTERN).test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

function checkField(key, spec, value) {
  if (spec.type === 'string') {
    if (typeof value !== 'string') return `${key} must be a string`;
    if (spec.minLength != null && value.trim().length < spec.minLength) return `${key} is empty`;
    if (spec.maxLength != null && value.length > spec.maxLength) return `${key} is longer than ${spec.maxLength} characters`;
    if (spec.pattern && !new RegExp(spec.pattern).test(value)) return `${key} has the wrong format`;
    if (spec.pattern === DATE_PATTERN && !isRealDate(value)) return `${key} is not a real date`;
    if (spec.enum && !spec.enum.includes(value)) return `${key} must be one of ${spec.enum.join(', ')}`;
    return null;
  }
  if (spec.type === 'number' || spec.type === 'integer') {
    if (typeof value !== 'number' || !Number.isFinite(value)) return `${key} must be a number`;
    if (spec.type === 'integer' && !Number.isInteger(value)) return `${key} must be a whole number`;
    if (spec.minimum != null && value < spec.minimum) return `${key} must be at least ${spec.minimum}`;
    if (spec.maximum != null && value > spec.maximum) return `${key} must be at most ${spec.maximum}`;
    return null;
  }
  return `${key} has an unsupported type`;
}

// Strict validation: unknown tool, unknown keys, missing keys, wrong types or
// out-of-range values are all rejected. Returns { ok, value } or { ok, error }.
export function validateToolInput(name, input) {
  const tool = TOOL_BY_NAME.get(name);
  if (!tool) return { ok: false, error: `Unknown tool: ${String(name).slice(0, 64)}` };
  if (!isPlainObject(input)) return { ok: false, error: 'Tool input must be an object' };

  const { properties, required } = tool.input_schema;
  for (const key of Object.keys(input)) {
    if (!Object.prototype.hasOwnProperty.call(properties, key)) {
      return { ok: false, error: `Unexpected field: ${key.slice(0, 64)}` };
    }
  }
  for (const key of required) {
    if (!Object.prototype.hasOwnProperty.call(input, key)) return { ok: false, error: `Missing field: ${key}` };
  }
  const value = {};
  for (const [key, spec] of Object.entries(properties)) {
    if (!Object.prototype.hasOwnProperty.call(input, key)) continue;
    const error = checkField(key, spec, input[key]);
    if (error) return { ok: false, error };
    value[key] = typeof input[key] === 'string' ? input[key].trim() : input[key];
  }
  if (name === 'create_reminder' && value.due_time && !value.due_date) {
    return { ok: false, error: 'due_time needs due_date' };
  }
  return { ok: true, value };
}
