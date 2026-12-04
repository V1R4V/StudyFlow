// A machined detent track: a raised key slides between engraved stops.
// Keyboard: arrow keys move between stops, like a native radio group.
export default function RangeDial({ options, value, onChange, disabled = false, label, compact = false }) {
  const index = Math.max(0, options.findIndex(o => o.value === value));

  const onKeyDown = event => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step || disabled) return;
    event.preventDefault();
    const next = (index + step + options.length) % options.length;
    onChange(options[next].value);
    event.currentTarget.querySelectorAll('[role="radio"]')[next]?.focus();
  };

  return (
    <div
      className={`sf-range-dial${compact ? ' is-compact' : ''}`}
      role="radiogroup"
      aria-label={label}
      aria-disabled={disabled || undefined}
      style={{ '--count': options.length, '--index': index }}
      onKeyDown={onKeyDown}
    >
      <span className="sf-range-dial-thumb" aria-hidden="true" />
      {options.map((o, i) => (
        // key: the option value is stable and unique, so React keeps each stop's DOM node across renders.
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={i === index}
          aria-label={o.label}
          tabIndex={i === index ? 0 : -1}
          disabled={disabled}
          className="sf-range-dial-stop"
          onClick={() => onChange(o.value)}
        >
          <span className="sf-range-dial-long">{o.label}</span>
          <span className="sf-range-dial-short" aria-hidden="true">{o.short}</span>
        </button>
      ))}
    </div>
  );
}
