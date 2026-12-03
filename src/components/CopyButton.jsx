import { useEffect, useState } from 'react';
import { IconCheck, IconCopy } from './ReminderIcons';

// Copies text and shows a tick for a moment, so the press is acknowledged.
export default function CopyButton({ text, label = 'Copy' }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return undefined;
    const timer = setTimeout(() => setCopied(false), 1600);
    return () => clearTimeout(timer);
  }, [copied]);
  return (
    <button type="button" className={`sf-toolbtn${copied ? ' is-done' : ''}`} aria-label={copied ? 'Copied' : label} title={copied ? 'Copied' : label}
      onClick={() => navigator.clipboard?.writeText(text).then(() => setCopied(true), () => {})}>
      {copied ? <IconCheck size={14} /> : <IconCopy size={15} />}
    </button>
  );
}
