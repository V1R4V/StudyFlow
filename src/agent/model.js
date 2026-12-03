// "claude-sonnet-5-5" -> "Sonnet 5.5". An id in a shape we don't know is shown as it is.
export function modelLabel(id) {
  const choice = MODEL_CHOICES.find(item => item.id === id && id.startsWith('gpt-'));
  if (choice) return choice.label;
  const match = /^claude-([a-z]+)-(\d+)-(\d+)(?:-\d{8})?$/.exec(id || '');
  return match ? `${match[1][0].toUpperCase()}${match[1].slice(1)} ${match[2]}.${match[3]}` : id || '';
}

// True for a full model id the worker recorded after answering, as opposed to
// the alias the student picked when sending.
export const isAnsweredModel = id => /^claude-[a-z]+-\d+-\d+(?:-\d{8})?$/.test(id || '') || (typeof id === 'string' && id.startsWith('gpt-') && ALIASES.has(id));

// The models the student can pick for a request. The worker turns an alias
// into `claude --model <alias>`, which runs the latest model of that family on
// the student's own Claude plan. '' means the worker's default.
export const MODEL_CHOICES = [
  { id: '', label: 'Default' },
  { id: 'opus', label: 'Opus' },
  { id: 'sonnet', label: 'Sonnet' },
  { id: 'haiku', label: 'Haiku' },
  { id: 'fable', label: 'Fable' },
  { id: 'gpt-6.2-sol', label: 'Codex · GPT-6.2 Sol' },
  { id: 'gpt-6.2-astra', label: 'Codex · GPT-6.2 Astra' },
  { id: 'gpt-6.1-terra', label: 'Codex · GPT-6.1 Terra' },
  { id: 'gpt-6-luna', label: 'Codex · GPT-6 Luna' },
];
const ALIASES = new Set(MODEL_CHOICES.map(choice => choice.id).filter(Boolean));

// A picked model as it may be sent and run: a known alias, or '' for the
// default. Anything else (an old answered id, a tampered value) is ''.
export const requestedModel = value => (typeof value === 'string' && ALIASES.has(value) ? value : '');

// The worker writes this into its status document. The page uses it to tell
// the student when the Mac runs older code than the page expects.
export const WORKER_VERSION = 5;
