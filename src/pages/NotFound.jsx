import { Container, Button } from 'react-bootstrap';
import { Link } from 'react-router-dom';
import DeskScene from '../components/DeskScene';

export default function NotFound() {
  return (
    <Container as="main" id="main-content" className="py-5 text-center" tabIndex={-1}>
      <DeskScene name="nothing-here-keycap" />
      <h1 className="display-1">404</h1>
      <p className="text-muted">Page not found.</p>
      <Button as={Link} to="/app" variant="primary">Go Home</Button>
    </Container>
  );
}
