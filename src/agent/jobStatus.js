// What a request is doing right now and, when it failed, what broke and how
// to fix it. Shared by the page and the worker (which writes the stage keys).

// The steps the worker reports while it answers, in order. orb: the
// thinking-orbs state shown for that step.
export const STAGES = {
  queued: { label: 'Sent to your Mac', orb: 'breathing' },
  reading: { label: 'Reading your study data', orb: 'working' },
  canvas: { label: 'Checking Canvas', orb: 'searching' },
  calendar: { label: 'Reading your calendar', orb: 'connecting' },
  thinking: { label: 'Planning', orb: 'solving' },
  checking: { label: 'Checking the answer', orb: 'shaping' },
};
export const STAGE_KEYS = Object.keys(STAGES).filter(key => key !== 'queued');

// The steps this page has seen a request go through, in pipeline order, each
// with the worker's latest note. The page only sees steps while it is open,
// so the first step is filled in when a later one arrives.
export function addStage(trail, stage, note = '') {
  if (!STAGE_KEYS.includes(stage)) return trail;
  const known = trail.find(step => step.key === stage);
  const next = known
    ? trail.map(step => (step.key === stage ? { key: stage, note: note || step.note } : step))
    : [...trail, { key: stage, note }];
  if (!next.some(step => step.key === 'reading')) next.push({ key: 'reading', note: '' });
  return next.sort((a, b) => STAGE_KEYS.indexOf(a.key) - STAGE_KEYS.indexOf(b.key));
}

export function stageOf(job) {
  if (job?.status === 'queued') return 'queued';
  return STAGES[job?.stage] && job.stage !== 'queued' ? job.stage : 'reading';
}

// fix: what the error card offers.
//   retry        send the same request again
//   other-model  pick another model and send again
//   settings     open Settings (Canvas, Calendar)
//   mac          a command to run on the Mac (command)
const RULES = [
  [/usage limit/i, { title: 'Usage limit reached', fix: 'other-model' }],
  [/not available to your account/i, { title: 'Model not on your plan', fix: 'other-model' }],
  [/codex sign-in|codex login/i, { title: 'Codex needs you to sign in on your Mac', fix: 'mac', command: 'codex login' }],
  [/sign-in needs attention/i, { title: 'Claude needs you to sign in on your Mac', fix: 'mac', command: 'claude' }],
  [/update claude code/i, { title: 'Claude Code is out of date on your Mac', fix: 'mac', command: 'claude update' }],
  [/not found on your Mac|could not be started|could not start/i, { title: 'The model app is missing on your Mac', fix: 'mac', command: 'cd worker && npm run doctor' }],
  [/waited too long/i, { title: 'Your Mac was away too long', fix: 'retry' }],
  [/took too long|too long\. Ask for less|too much text/i, { title: 'Too much to answer at once', fix: 'retry', hint: 'Try asking for one day or one subject at a time.' }],
  [/canvas/i, { title: 'Canvas could not be read', fix: 'settings' }],
  [/calendar/i, { title: 'Calendar could not be read', fix: 'settings' }],
  [/unreadable|empty answer/i, { title: 'The answer came back garbled', fix: 'retry' }],
];

export function explainJobError(message) {
  const text = String(message || '').trim() || 'The request failed. Please try again.';
  const match = RULES.find(([pattern]) => pattern.test(text));
  return { title: "Couldn't complete that request", fix: 'retry', ...(match ? match[1] : {}), detail: text };
}
