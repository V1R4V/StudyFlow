import { Card, Button } from 'react-bootstrap';
import { Link } from 'react-router-dom';
import { subjectKey } from '../utils/plan';
import Icon from './Icon';
import { useSubjectPaint } from '../hooks/useSubjectPaint';
import { useTheme } from '../context/ThemeContext';
import { subjectMark } from '../utils/subjectMark';

export default function SubjectCard({ subject, onEdit, onDelete }) {
  const paint = useSubjectPaint();
  const { theme } = useTheme();
  const mark = subjectMark(subject.name);
  function handleDelete() {
    if (window.confirm(`Delete "${subject.name}"?`)) onDelete(subject.id);
  }
  return (
    <Card className="h-100 sf-card-panel">
      <Card.Body>
        <div className="d-flex align-items-center justify-content-between gap-3 mb-4">
          <div className="d-flex align-items-center gap-3 min-w-0 flex-grow-1">
            {mark ? (
              <span className="sf-subject-mark" style={{ '--mark-color': paint(subject) }}>
                <img src={`/desk/mark-${mark}-${theme === 'dark' ? 'dark' : 'light'}.webp`} alt="" width="56" height="56" />
              </span>
            ) : (
              <div className="sf-subject-icon sf-subject-icon-lg" style={{ background: paint(subject) }}>{subject.name?.[0]?.toUpperCase() || '?'}</div>
            )}
            <h2 className="h5 mb-0 sf-subject-name">{subject.name}</h2>
          </div>
          <div className="d-flex gap-2 flex-shrink-0">
            <Button size="sm" variant="outline-secondary" className="sf-action-button" aria-label={`Edit ${subject.name}`} title="Edit subject" onClick={() => onEdit(subject)}><Icon name="edit" size={16} /></Button>
            <Button size="sm" variant="outline-danger" className="sf-action-button" aria-label={`Delete ${subject.name}`} title="Delete subject" onClick={handleDelete}><Icon name="trash" size={16} /></Button>
          </div>
        </div>
        <div className="d-flex justify-content-between flex-wrap gap-2 small">
          <Link to={`/app/sessions?${new URLSearchParams({ subject: subjectKey(subject) })}`}>View sessions</Link>
          <Link to="/app/command#weekly-planner">Goals & schedule →</Link>
        </div>
      </Card.Body>
    </Card>
  );
}
