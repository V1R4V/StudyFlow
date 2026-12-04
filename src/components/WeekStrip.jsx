import Icon from './Icon';
import { formatStudyTime } from '../utils/progress';

const LETTERS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// A row of date keys for one Sunday–Saturday week. The picked day is the
// orange key; a lit dot means you studied that day.
export default function WeekStrip({ days, selectedDate, today, onSelect, onPrevWeek, onNextWeek, nextDisabled }) {
  const labelFor = date => new Date(`${date}T00:00:00`).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
  return (
    <div className="desk-weekstrip" role="group" aria-label="Pick a day">
      <button type="button" className="desk-key desk-key--icon" onClick={onPrevWeek} aria-label="Previous week">
        <Icon name="caretLeft" size={16} weight="bold" />
      </button>
      <div className="desk-weekstrip-keys">
        {days.map((day, index) => {
          const selected = day.date === selectedDate;
          return (
            <button
              key={day.date}
              type="button"
              className={`desk-key desk-datekey${selected ? ' is-selected' : ''}${day.date === today ? ' is-today' : ''}`}
              disabled={day.isFuture}
              aria-pressed={selected}
              aria-label={`${labelFor(day.date)}${day.isFuture ? ', upcoming' : `, ${formatStudyTime(day.minutes, 'minutes')} studied`}`}
              onClick={() => onSelect(day.date)}
            >
              <span className="desk-datekey-day">{LETTERS[index]}</span>
              <span className="desk-datekey-num desk-num">{new Date(`${day.date}T00:00:00`).getDate()}</span>
              <span className={`desk-datekey-led${day.minutes > 0 ? ' is-on' : ''}`} aria-hidden="true" />
            </button>
          );
        })}
      </div>
      <button type="button" className="desk-key desk-key--icon" onClick={onNextWeek} disabled={nextDisabled} aria-label="Next week">
        <Icon name="caretRight" size={16} weight="bold" />
      </button>
    </div>
  );
}
