import { Outlet } from 'react-router-dom';
import RainEffect from '../components/RainEffect';

export default function MainLayout() {
  return (
    <div style={{
      position: 'relative',
      width: '100vw',
      height: '100vh',
      overflow: 'hidden',
      background: 'linear-gradient(180deg, #05050d 0%, #0c0c1a 40%, #111128 100%)',
    }}>
      <RainEffect count={60} />
      <div style={{ position: 'relative', zIndex: 10, width: '100%', height: '100%' }}>
        <Outlet />
      </div>
    </div>
  );
}
