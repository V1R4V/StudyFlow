import { Card, Col, Container, Row } from 'react-bootstrap';
import { useStudyData } from '../context/StudyDataContext';
import '../styles/skeleton.css';

// Grey blocks in the shape of each page while its data loads, so the page
// doesn't flash an empty state and then jump. Static titles stay real text;
// only what depends on data is a block.

export function Bone({ w = '100%', h = '0.875rem', r, className = '' }) {
  return <span className={`sf-bone ${className}`} style={{ width: w, height: h, borderRadius: r }} />;
}

// Wraps a skeleton for screen readers: one "Loading" message, blocks hidden.
function Loading({ label, className = 'sf-page', children }) {
  return (
    <Container fluid className={`${className} sf-skel-page`} role="status" aria-live="polite">
      <span className="visually-hidden">{label}</span>
      <div aria-hidden="true">{children}</div>
    </Container>
  );
}

function Title({ text, sub = true }) {
  return (
    <div className="mb-4">
      {text ? <h1 className="mb-1">{text}</h1> : <Bone w="14rem" h="2rem" className="mb-2" />}
      {sub && <Bone w="min(26rem, 80%)" />}
    </div>
  );
}

function StatCards({ count = 4 }) {
  return (
    <Row className="g-3 mb-4">
      {Array.from({ length: count }, (_, i) => (
        // Placeholder slots never reorder, so their position is a stable key.
        <Col key={i} md={6} lg={3}>
          <Card className="h-100"><Card.Body className="sf-skel-stack">
            <Bone w="45%" h="0.75rem" />
            <Bone w="40%" h="1.75rem" />
            <Bone w="70%" h="0.75rem" />
          </Card.Body></Card>
        </Col>
      ))}
    </Row>
  );
}

function BlockCard({ h = '12rem' }) {
  return (
    <Card className="h-100"><Card.Body className="sf-skel-stack">
      <Bone w="35%" h="0.875rem" />
      <Bone h={h} r="0.625rem" />
    </Card.Body></Card>
  );
}

function ListCard({ rows = 5 }) {
  return (
    <Card className="h-100"><Card.Body className="sf-skel-stack">
      <Bone w="30%" h="0.875rem" />
      {Array.from({ length: rows }, (_, i) => <Bone key={i} h="2.5rem" r="0.5rem" />)}
    </Card.Body></Card>
  );
}

export function DashboardSkeleton() {
  return (
    <Loading label="Loading your dashboard" className="sf-page sf-dashboard-page">
      <div className="mb-4 sf-skel-stack">
        <Bone w="12rem" h="0.75rem" />
        <Bone w="18rem" h="2rem" />
      </div>
      <StatCards />
      <Row className="g-3 mb-4">
        <Col xl={3} md={6}><BlockCard /></Col>
        <Col xl={6} md={12}><BlockCard /></Col>
        <Col xl={3} md={6}><ListCard rows={3} /></Col>
      </Row>
      <Row className="g-3 mb-4">
        <Col xl={8}><BlockCard h="10rem" /></Col>
        <Col xl={4}><ListCard rows={3} /></Col>
      </Row>
    </Loading>
  );
}

export function SubjectsSkeleton() {
  return (
    <Loading label="Loading your subjects">
      <Title text="Subjects" />
      <Row className="g-3">
        {Array.from({ length: 3 }, (_, i) => (
          <Col key={i} md={6} lg={4}>
            <Card><Card.Body className="sf-skel-stack">
              <div className="d-flex align-items-center gap-2"><Bone w="0.75rem" h="0.75rem" r="50%" /><Bone w="50%" h="1rem" /></div>
              <Bone w="70%" h="0.75rem" />
            </Card.Body></Card>
          </Col>
        ))}
      </Row>
    </Loading>
  );
}

export function SessionsSkeleton() {
  return (
    <Loading label="Loading your sessions" className="sf-page sf-sessions-page">
      <Title text="Sessions" />
      <Card className="mb-3"><Card.Body><Bone h="2.5rem" r="0.5rem" /></Card.Body></Card>
      <StatCards />
      <ListCard rows={6} />
    </Loading>
  );
}

export function StatisticsSkeleton() {
  return (
    <Loading label="Loading your statistics">
      <Title text="Statistics" />
      <StatCards />
      <Row className="g-3 mb-4">
        <Col lg={5}><BlockCard h="15rem" /></Col>
        <Col lg={7}><BlockCard h="15rem" /></Col>
      </Row>
      <BlockCard h="10rem" />
    </Loading>
  );
}

export function CommandCenterSkeleton() {
  return (
    <Loading label="Loading your plan" className="sf-page sf-command-page">
      <Title text="Goals and planning" />
      <Bone h="3rem" r="0.75rem" className="mb-4" />
      <BlockCard h="18rem" />
    </Loading>
  );
}

export function RemindersSkeleton() {
  return (
    <Loading label="Loading your reminders">
      <Title text="Reminders" sub={false} />
      <ReminderRows />
    </Loading>
  );
}

// Rows in the shape of reminders, for inside the Reminders page.
export function ReminderRows({ rows = 5 }) {
  return (
    <div className="sf-skel-stack" aria-hidden="true">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="sf-skel-row">
          <Bone w="1.125rem" h="1.125rem" r="50%" />
          <div className="sf-skel-stack is-tight">
            <Bone w={`${70 - i * 8}%`} h="0.875rem" />
            <Bone w="30%" h="0.625rem" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function AgentSkeleton() {
  return (
    <Loading label="Loading the Agent" className="py-4 sf-agent-page">
      <Title text="Agent" />
      <div className="sf-skel-agent">
        <ListCard rows={4} />
        <Card className="h-100"><Card.Body className="sf-skel-stack">
          <Bone w="40%" h="1rem" />
          <Bone w="55%" h="2.75rem" r="1rem" className="ms-auto" />
          <Bone w="90%" /><Bone w="78%" /><Bone w="52%" />
        </Card.Body></Card>
      </div>
    </Loading>
  );
}

// A page with only a title and a few cards, for routes still downloading.
export function PageSkeleton() {
  return (
    <Loading label="Loading">
      <Title />
      <Row className="g-3"><Col lg={8}><BlockCard /></Col><Col lg={4}><ListCard rows={3} /></Col></Row>
    </Loading>
  );
}

// Shows the page's skeleton until study data has loaded.
export function WhenLoaded({ skeleton, children }) {
  const { loading } = useStudyData();
  return loading ? skeleton : children;
}
