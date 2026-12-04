import { Card, OverlayTrigger, Popover } from 'react-bootstrap';

const IconInfo = () => (
  <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="8" cy="8" r="6.5" />
    <path d="M8 7v4" />
    <circle cx="8" cy="5" r="0.6" fill="currentColor" stroke="none" />
  </svg>
);

export default function StatsCard(props) {
  const titleNode = (
    <span className="text-muted small d-inline-flex align-items-center gap-1" style={{ fontWeight: 600 }}>
      {props.title}
      {props.info && (
        <OverlayTrigger
          trigger={['hover', 'focus']}
          placement="top"
          overlay={
            <Popover className="sf-info-popover">
              {props.infoTitle && <Popover.Header as="h3">{props.infoTitle}</Popover.Header>}
              <Popover.Body>{props.info}</Popover.Body>
            </Popover>
          }
        >
          <button
            type="button"
            className="sf-info-btn"
            aria-label={`About ${props.title}`}
          >
            <IconInfo />
          </button>
        </OverlayTrigger>
      )}
    </span>
  );

  // `tone` opts into the premium gradient icon chip (blue/amber/green/violet/
  // teal/rose, shared with the landing page). Callers that still pass
  // iconBg/iconColor keep the original flat tinted tile.
  const tone = props.tone;
  const iconClass = `sf-stats-icon${tone ? ` sf-fi-${tone}` : ''}`;
  const iconStyle = tone
    ? undefined
    : {
        background: props.iconBg || 'var(--primary-tint)',
        color: props.iconColor || 'var(--primary-dark)',
      };

  // A selectable card wears the orange sheet while it is the one picked.
  const selectable = typeof props.onSelect === 'function';
  const sheet = props.selected ? 'orange' : props.sheet;
  const hasProgress = typeof props.progress === 'number';
  const pct = hasProgress ? Math.min(100, Math.max(0, props.progress)) : 0;

  return (
    <Card
      className={`h-100 sf-card-kpi${sheet ? ` desk-sheet-${sheet}` : ''}${props.instrument ? ' has-instrument' : ''}${selectable ? ' is-selectable' : ''}`}
      {...(selectable && {
        role: 'button',
        tabIndex: 0,
        'aria-pressed': Boolean(props.selected),
        onClick: props.onSelect,
        onKeyDown: event => {
          if (event.target !== event.currentTarget || (event.key !== 'Enter' && event.key !== ' ')) return;
          event.preventDefault();
          props.onSelect();
        },
      })}
    >
      <Card.Body>
        <div className="d-flex justify-content-between align-items-start mb-3">
          {titleNode}
          {props.instrument ? (
            <div className="desk-kpi-instrument" aria-hidden="true">{props.instrument}</div>
          ) : (
            <div className={iconClass} style={iconStyle} aria-hidden="true">
              {props.icon}
            </div>
          )}
        </div>

        <div className="d-flex align-items-baseline gap-2 mb-1">
          <span className="sf-stats-value">{props.value}</span>
          {props.unit && (
            <span style={{ color: 'var(--text-light)', fontSize: '0.875rem', fontWeight: 500 }}>
              {props.unit}
            </span>
          )}
        </div>

        {props.subtitle && (
          <div
            style={{
              fontSize: '0.875rem',
              fontWeight: 500,
              color: props.subtitleColor || 'var(--muted-strong)',
              marginTop: '0.25rem',
            }}
          >
            {props.subtitle}
          </div>
        )}

        {hasProgress && (
          <div
            className="sf-kpi-progress"
            role="progressbar"
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={props.title}
          >
            <span
              className={`sf-kpi-progress-fill${tone ? ` sf-fi-${tone}` : ''}`}
              style={{ width: `${pct}%` }}
            />
          </div>
        )}

        {props.footer}
      </Card.Body>
    </Card>
  );
}
