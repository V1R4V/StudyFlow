import { useMemo, useState } from 'react';
import { Container, Row, Col, Button, Form } from 'react-bootstrap';
import { Link } from 'react-router-dom';
import StreakBanner from '../components/StreakBanner';
import StatsCard from '../components/StatsCard';
import StudyTimer from '../components/StudyTimer';
import WeeklyTrendCard from '../components/WeeklyTrendCard';
import RecentSessionsList from '../components/RecentSessionsList';
import TodayPlanCard from '../components/TodayPlanCard';
import WeeklySubjectsCard from '../components/WeeklySubjectsCard';
import RemindersCard from '../components/RemindersCard';
import KeycapFidget from '../components/KeycapFidget';
import Icon from '../components/Icon';
import WeekStrip from '../components/WeekStrip';
import DialGauge from '../components/DialGauge';
import { useStudyData } from '../context/StudyDataContext';
import { useLocalStorageState } from '../hooks/useLocalStorageState';
import { LitCardContext } from '../hooks/useLitCard';
import { useAuthContext } from '../context/AuthContext';
import { localDateString, shiftDateStr, getSessionMinutes } from '../utils/sessions';
import { planForDate, loggedHoursFor } from '../utils/plan';
import { formatStudyTime, formatWeekRange, progressPercent, weekProgress } from '../utils/progress';

function timeGreeting(name) {
  const hour = new Date().getHours();
  const greeting = hour < 5 ? 'Late night focus' : hour < 12 ? 'Good morning'
    : hour < 17 ? 'Good afternoon' : hour < 21 ? 'Good evening' : 'Night session';
  return name ? `${greeting}, ${name}.` : `${greeting}.`;
}

function streakAsOf(sessions, anchorDate, isToday) {
  const dates = new Set(sessions.filter(session => getSessionMinutes(session) > 0).map(session => session.date));
  let cursor = anchorDate;
  if (!dates.has(cursor) && isToday) cursor = shiftDateStr(cursor, -1);
  let streak = 0;
  while (dates.has(cursor)) {
    streak += 1;
    cursor = shiftDateStr(cursor, -1);
  }
  return streak;
}

export default function Dashboard() {
  const { subjects, sessions, planEntries } = useStudyData();
  const { user } = useAuthContext();
  const today = localDateString();
  const [selectedDate, setSelectedDate] = useState(today);
  // Which Dashboard card wears the desk orange. Display only, kept on this device.
  const [litCard, setLitCard] = useLocalStorageState('studyflow-lit-card', 'focus');
  const lit = useMemo(() => ({ value: litCard, set: setLitCard }), [litCard, setLitCard]);
  const isToday = selectedDate === today;
  const previousDay = shiftDateStr(selectedDate, -1);
  const dayMinutes = sessions.filter(session => session.date === selectedDate)
    .reduce((sum, session) => sum + getSessionMinutes(session), 0);
  const priorMinutes = sessions.filter(session => session.date === previousDay)
    .reduce((sum, session) => sum + getSessionMinutes(session), 0);
  const streak = streakAsOf(sessions, selectedDate, isToday);
  const weekly = useMemo(() => weekProgress({ subjects, sessions, planEntries, anchorDate: selectedDate, today }),
    [subjects, sessions, planEntries, selectedDate, today]);
  const scheduled = planForDate(subjects, planEntries, selectedDate).map(({ subject, plannedHours }) => ({
    plannedMinutes: plannedHours * 60,
    loggedMinutes: loggedHoursFor(sessions, subject, selectedDate) * 60,
  }));
  const plannedMinutes = scheduled.reduce((sum, row) => sum + row.plannedMinutes, 0);
  const scheduleCredit = scheduled.reduce((sum, row) => sum + Math.min(row.loggedMinutes, row.plannedMinutes), 0);
  const schedulePct = progressPercent(scheduleCredit, plannedMinutes);
  const scheduleLeft = Math.max(0, plannedMinutes - scheduleCredit);
  const focusDifference = dayMinutes - priorMinutes;
  const focusSubtitle = priorMinutes > 0
    ? `${focusDifference >= 0 ? '+' : '−'}${formatStudyTime(Math.abs(focusDifference))} vs ${isToday ? 'yesterday' : 'prior day'}`
    : dayMinutes > 0 ? 'Every saved session counts' : isToday ? 'Start a session to get going' : 'No sessions on this day';
  const studiedDates = new Set(sessions.filter(session => getSessionMinutes(session) > 0).map(session => session.date));
  const lastSeven = Array.from({ length: 7 }, (_, index) => shiftDateStr(selectedDate, index - 6));
  const nextWeek = shiftDateStr(selectedDate, 7);
  const prettyDate = new Date(`${selectedDate}T00:00:00`).toLocaleDateString(undefined, {
    weekday: 'long', month: 'long', day: 'numeric', year: 'numeric',
  });

  if (subjects.length === 0) {
    return (
      <Container fluid className="sf-page">
        <div className="sf-empty-hero">
          <h1 className="sf-empty-title">Set up your first subject.</h1>
          <p className="sf-empty-sub">Track real focus time, set goals, build the streak.</p>
          <Button as={Link} to="/app/subjects" variant="primary" size="lg">Create a subject</Button>
        </div>
      </Container>
    );
  }

  return (
    <LitCardContext.Provider value={lit}>
    <Container fluid className="sf-page sf-dashboard-page">
      <div className="sf-page-header desk-dash-head">
        <div className="desk-dash-title">
          <h1>{isToday ? timeGreeting(user?.displayName?.split(' ')[0]) : prettyDate}</h1>
          <div className="desk-dash-meta">
            {isToday && <span className="desk-dash-date">{prettyDate}</span>}
            <StreakBanner streak={streak} />
          </div>
        </div>
        <div className="desk-dash-controls">
          <WeekStrip days={weekly.days} selectedDate={selectedDate} today={today} onSelect={setSelectedDate}
            onPrevWeek={() => setSelectedDate(shiftDateStr(selectedDate, -7))}
            onNextWeek={() => setSelectedDate(nextWeek > today ? today : nextWeek)}
            nextDisabled={weekly.end >= today} />
          <div className="desk-dash-jump">
            <Button variant={isToday ? 'primary' : 'outline-secondary'} size="sm" onClick={() => setSelectedDate(today)} disabled={isToday}>Today</Button>
            <Form.Control type="date" size="sm" value={selectedDate} max={today}
              onChange={event => { if (event.target.value && event.target.value <= today) setSelectedDate(event.target.value); }}
              className="desk-date-input" aria-label="Pick a day" />
          </div>
        </div>
      </div>

      <Row className="g-3 mb-4 desk-instruments">
        <Col md={6} lg={3}>
          <StatsCard selected={litCard === 'focus'} onSelect={() => setLitCard('focus')} title={isToday ? "Today's focus" : 'Daily focus'} value={formatStudyTime(dayMinutes)}
            icon={<Icon name="clock" size={22} />} subtitle={focusSubtitle} />
        </Col>
        <Col md={6} lg={3}>
          <StatsCard selected={litCard === 'streak'} onSelect={() => setLitCard('streak')} title="Daily streak" value={streak} unit={streak === 1 ? 'day' : 'days'}
            icon={<Icon name="flame" size={22} />}
            subtitle={streak > 0 ? 'Active days in a row' : isToday ? 'Study today to start' : 'No streak on this day'}
            footer={(
              <div className="desk-leds" aria-label={`Studied ${lastSeven.filter(date => studiedDates.has(date)).length} of the last 7 days`} role="img">
                {lastSeven.map(date => (
                  <span key={date} className="desk-leds-cell">
                    <span className={`desk-leds-dot${studiedDates.has(date) ? ' is-on' : ''}`} />
                    <span className="desk-leds-day">{new Date(`${date}T00:00:00`).toLocaleDateString(undefined, { weekday: 'narrow' })}</span>
                  </span>
                ))}
              </div>
            )} />
        </Col>
        <Col md={6} lg={3}>
          <StatsCard selected={litCard === 'schedule'} onSelect={() => setLitCard('schedule')} title={isToday ? "Today's schedule" : 'Daily schedule'}
            value={plannedMinutes > 0 ? `${schedulePct}%` : 'Open'}
            icon={<Icon name="calendar" size={22} />}
            progress={plannedMinutes > 0 ? schedulePct : undefined}
            subtitle={plannedMinutes > 0 ? scheduleLeft > 0 ? `${formatStudyTime(scheduleLeft)} left of ${formatStudyTime(plannedMinutes)}` : 'All scheduled subjects complete'
              : dayMinutes > 0 ? 'Your study still counts toward goals' : 'Study anytime or plan your day'} />
        </Col>
        <Col md={6} lg={3}>
          <StatsCard selected={litCard === 'goal'} onSelect={() => setLitCard('goal')} title="Weekly goal" value={weekly.goalMinutes > 0 ? `${weekly.goalPct}%` : formatStudyTime(weekly.totalMinutes)}
            icon={<Icon name="target" size={22} />}
            instrument={weekly.goalMinutes > 0 ? <DialGauge percent={weekly.goalPct} size={76} /> : undefined}
            subtitle={weekly.goalMinutes > 0 ? `${weekly.goalsMet} of ${weekly.goalCount} subject goals reached` : 'Set a weekly goal to track progress'}
            info={`Sunday–Saturday: ${formatWeekRange(weekly.start)}. Saved sessions count automatically, even without a schedule. Each subject contributes up to its own goal; extra time remains in your study total.`}
            infoTitle="How this is counted" />
        </Col>
      </Row>

      <Row className="g-3 mb-4 sf-dash-main">
        <Col xl={3} md={6} className="order-2 order-xl-1 sf-dash-stack">
          <WeeklyTrendCard weekly={weekly} selectedDate={selectedDate} onSelectDate={setSelectedDate} />
          <KeycapFidget />
        </Col>
        <Col xl={6} md={12} className="order-1 order-xl-2"><StudyTimer subjects={subjects} /></Col>
        <Col xl={3} md={6} className="order-3 sf-dash-stack">
          <TodayPlanCard selectedDate={selectedDate} />
          <RemindersCard selectedDate={selectedDate} />
        </Col>
      </Row>
      <Row className="g-3 mb-4">
        <Col xs={12}><WeeklySubjectsCard weekly={weekly} /></Col>
      </Row>
      <RecentSessionsList sessions={sessions} subjects={subjects} selectedDate={selectedDate} />
    </Container>
    </LitCardContext.Provider>
  );
}
