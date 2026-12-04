import { useState, useRef } from 'react';
import { Card, Form, Button, Alert } from 'react-bootstrap';
import { Link } from 'react-router-dom';
import SubjectIconTile from './SubjectIconTile';
import { GLYPH_GROUPS, MARK_GROUPS, isSubjectIcon, resolveSubjectIcon } from '../utils/subjectIcons';

// Picker layout: rendered desk objects first (Auto leads), then the engraved glyphs, each grouped by field.
const ICON_SECTIONS = [
  ['Desk objects', MARK_GROUPS.map(([group, marks], i) => [group, [...(i === 0 ? [['auto', 'Auto']] : []), ...marks.map(([key, label]) => [`mark:${key}`, label])]])],
  ['Engraved icons', GLYPH_GROUPS.map(([group, glyphs]) => [group, glyphs.map(([key, label]) => [`glyph:${key}`, label])])],
];

const RAINBOW_GRADIENT =
  'conic-gradient(from 0deg, #ef4444, #f59e0b, #eab308, #84cc16, #10b981, #06b6d4, #3b82f6, #8b5cf6, #d946ef, #ec4899, #ef4444)';

const COLOR_OPTIONS = [
  { value: '#dc2626', name: 'red' },
  { value: '#ea580c', name: 'orange' },
  { value: '#d97706', name: 'amber' },
  { value: '#047857', name: 'green' },
  { value: '#0e7490', name: 'teal' },
  { value: '#0284c7', name: 'sky' },
  { value: '#2b4bee', name: 'blue' },
  { value: '#4f46e5', name: 'indigo' },
  { value: '#7c3aed', name: 'violet' },
  { value: '#7e22ce', name: 'purple' },
  { value: '#db2777', name: 'pink' },
  { value: '#e11d48', name: 'rose' },
  { value: '#475569', name: 'slate' },
  { value: '#71717a', name: 'zinc' },
];

const MAX_NAME = 60;

export default function SubjectForm(props) {
  const { initial, onAdd, onSave, onCancel } = props;
  const isEdit = Boolean(initial);

  const [name, setName] = useState(initial?.name ?? '');
  const [color, setColor] = useState(initial?.color ?? COLOR_OPTIONS[0].value);
  const [icon, setIcon] = useState(isSubjectIcon(initial?.icon) ? initial.icon : 'auto');
  const [iconTint, setIconTint] = useState(initial?.iconTint !== false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const colorInputRef = useRef(null);

  const isCustomColor = !COLOR_OPTIONS.some(c => c.value.toLowerCase() === color.toLowerCase());

  async function handleSubmit(e) {
    e.preventDefault();
    const trimmedName = name.trim();
    if (trimmedName.length === 0) {
      setError('Please enter a subject name.');
      return;
    }
    if (trimmedName.length > MAX_NAME) {
      setError(`Subject name must be ${MAX_NAME} characters or less.`);
      return;
    }
    setError('');
    setSaving(true);
    try {
      if (isEdit) {
        await onSave({ name: trimmedName, color, icon, iconTint });
      } else {
        await onAdd({ id: Date.now(), name: trimmedName, color, icon, iconTint, dailyGoal: 0, weeklyGoal: 0, totalTimeSpent: 0 });
        setName('');
        setColor(COLOR_OPTIONS[0].value);
        setIcon('auto');
        setIconTint(true);
      }
    } catch {
      setError('Your subject could not be saved. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <Card.Body>
        <div className="d-flex justify-content-between align-items-center mb-4">
          <h2 className="h5 mb-0">{isEdit ? 'Edit subject' : 'New subject'}</h2>
          {onCancel && (
            <Button
              variant="link"
              className="p-0 text-muted"
              onClick={onCancel}
              style={{ textDecoration: 'none', fontSize: '0.85rem' }}
            >
              Cancel
            </Button>
          )}
        </div>

        <Form onSubmit={handleSubmit} noValidate>
          {error && (
            <Alert variant="danger" role="alert" className="py-2">
              {error}
            </Alert>
          )}

          <div className="sf-subject-form-grid">
            <div className="sf-subject-form-main">
              <Form.Group controlId="subject-name" className="mb-3">
                <Form.Label>Name</Form.Label>
                <Form.Control
                  type="text"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  placeholder="e.g. Organic Chemistry"
                  maxLength={MAX_NAME}
                  required
                  aria-required="true"
                />
              </Form.Group>

              <fieldset className="mb-3">
                <Form.Label as="legend" className="form-label">Color</Form.Label>
                <div
                  role="radiogroup"
                  aria-label="Subject color"
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(5, 1fr)',
                    gap: '0.5rem',
                    maxWidth: 220,
                  }}
                >
                  {COLOR_OPTIONS.map(c => (
                    <button
                      key={c.value}
                      type="button"
                      role="radio"
                      aria-checked={color === c.value}
                      aria-label={c.name}
                      title={c.name}
                      onClick={() => setColor(c.value)}
                      className="sf-color-dot"
                      style={{
                        background: c.value,
                        boxShadow:
                          color === c.value ? `0 0 0 3px white, 0 0 0 5px ${c.value}` : 'none',
                      }}
                    />
                  ))}
                  <button
                    type="button"
                    role="radio"
                    aria-checked={isCustomColor}
                    aria-label="Custom color"
                    title="Custom color"
                    onClick={() => colorInputRef.current?.click()}
                    className="sf-color-dot"
                    style={{
                      background: isCustomColor ? color : RAINBOW_GRADIENT,
                      boxShadow: isCustomColor
                        ? `0 0 0 3px white, 0 0 0 5px ${color}`
                        : 'none',
                      cursor: 'pointer',
                    }}
                  />
                  <input
                    ref={colorInputRef}
                    type="color"
                    value={color}
                    onChange={e => setColor(e.target.value)}
                    aria-hidden="true"
                    tabIndex={-1}
                    style={{
                      position: 'absolute',
                      width: 0,
                      height: 0,
                      opacity: 0,
                      pointerEvents: 'none',
                    }}
                  />
                </div>
              </fieldset>
              <div className="sf-subject-preview mb-3" aria-live="polite">
                <SubjectIconTile icon={resolveSubjectIcon({ name, icon })} color={color} plain={!iconTint} />
                <div className="min-w-0">
                  <div className="sf-subject-preview-name">{name.trim() || 'New subject'}</div>
                  <div className="small text-muted">{icon === 'auto' ? 'Icon picked from the name' : 'Your pick'}</div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={iconTint}
                  className="sf-material-switch ms-auto"
                  onClick={() => setIconTint(!iconTint)}
                >
                  <span className="sf-material-switch-track" aria-hidden="true"><span className="sf-material-switch-knob" /></span>
                  <span>Hue</span>
                </button>
              </div>
              <p className="small text-muted mb-4">Weekly goals and schedules live in <Link to="/app/command">Command Center</Link>.</p>

              <Button type="submit" variant="primary" className="w-100" disabled={saving}>
                {saving ? 'Saving…' : isEdit ? 'Save changes' : 'Save subject'}
              </Button>
            </div>
            <fieldset className="sf-subject-form-icons">
              <Form.Label as="legend" className="form-label">Icon</Form.Label>
              <div className="sf-icon-picker" role="radiogroup" aria-label="Subject icon">
                {ICON_SECTIONS.map(([section, groups]) => (
                  // key: the two section titles are fixed and unique.
                  <div key={section} className="sf-icon-picker-section">
                    <span className="sf-icon-picker-title">{section}</span>
                    {groups.map(([group, options]) => (
                      // key: group names are unique within a section (both sections have a Computing group, so the key lives here, not across sections).
                      <div key={group} className="sf-icon-picker-group">
                        <span className="sf-icon-picker-label">{group}</span>
                        <div className="sf-icon-picker-grid">
                          {options.map(([value, label]) => (
                            // key: the icon value ('mark:flask', 'glyph:dna') is unique and never changes.
                            <button
                              key={value}
                              type="button"
                              role="radio"
                              aria-checked={icon === value}
                              aria-label={value === 'auto' ? 'Auto: pick from the name' : label}
                              title={value === 'auto' ? 'Picked from the subject name' : label}
                              className="sf-icon-option"
                              onClick={() => setIcon(value)}
                            >
                              <SubjectIconTile icon={resolveSubjectIcon({ name, icon: value })} color={color} plain={!iconTint} size={44} />
                              <span>{label}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </fieldset>
          </div>
        </Form>
      </Card.Body>
    </Card>
  );
}
