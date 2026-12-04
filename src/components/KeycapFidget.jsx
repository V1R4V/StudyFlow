import { Card } from 'react-bootstrap';
import { Link } from 'react-router-dom';
import { useLocalStorageState } from '../hooks/useLocalStorageState';
import { readTactileSound } from '../utils/tactileSound';
import { useLitCard } from '../hooks/useLitCard';

const SETS = [
  { id: 'desk', label: 'Desk' },
  { id: 'night', label: 'Night' },
  { id: 'jade', label: 'Jade' },
];
const KEYS = ['deep', 'work', 'rest', ':)'];

// Presses are pure CSS (:active), and sound comes from the app-wide tactile engine, whose burst guard
// thins out fast repeats. Nothing here counts, stores or schedules anything per press.
export default function KeycapFidget() {
  const lit = useLitCard('fidget');
  const [stored, setSet] = useLocalStorageState('studyflow-keycap-set', 'desk');
  const set = SETS.some(s => s.id === stored) ? stored : 'desk';

  return (
    <Card className="sf-fidget" {...lit}>
      <Card.Header>
        <span>Fidget keys</span>
        <div className="sf-fidget-sets" role="radiogroup" aria-label="Keycap set">
          {SETS.map(s => (
            // key: the set id is unique and never changes, so it identifies each swatch between renders.
            <button
              key={s.id}
              type="button"
              role="radio"
              aria-checked={set === s.id}
              aria-label={`${s.label} keycaps`}
              title={s.label}
              className={`sf-fidget-swatch is-${s.id}`}
              onClick={() => setSet(s.id)}
            />
          ))}
        </div>
      </Card.Header>
      <Card.Body>
        <div className={`sf-fidget-plate is-${set}`}>
          {KEYS.map((legend, i) => (
            // key: each legend appears once, so it is a stable, unique id for its keycap.
            <button key={legend} type="button" className={`sf-keycap${i === KEYS.length - 1 ? ' is-accent' : ''}`} aria-label={`Fidget key ${legend}`}>
              <span className="sf-keycap-top" aria-hidden="true">{legend}</span>
            </button>
          ))}
        </div>
        {!readTactileSound() && (
          <p className="sf-fidget-note">Key sounds are off. Turn them on in <Link to="/app/settings">Settings</Link>.</p>
        )}
      </Card.Body>
    </Card>
  );
}
