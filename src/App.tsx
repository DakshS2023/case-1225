import { lazy, Suspense, type ReactNode } from 'react';
import { Navigate, Route, Routes, useParams } from 'react-router-dom';
import { Spinner } from './components/ui';
import LoginPage from './pages/Login';
import { useSession } from './state/session';

const PlayerApp = lazy(() => import('./pages/player/PlayerApp'));
const AdminApp = lazy(() => import('./pages/admin/AdminApp'));
const Display = lazy(() => import('./pages/display/Display'));
const PrintMarkers = lazy(() => import('./pages/admin/PrintMarkers'));
const PrintPins = lazy(() => import('./pages/admin/PrintPins'));

function Guard({ role, children }: { role: 'admin' | 'player'; children: ReactNode }) {
  const { session, ready } = useSession();
  if (!ready) return <Spinner />;
  if (!session) return <Navigate to="/login" replace />;
  // UI routing only — the server independently enforces every permission.
  if (session.role !== role) return <Navigate to={session.role === 'admin' ? '/admin' : '/app'} replace />;
  return <>{children}</>;
}

function Home() {
  const { session, ready } = useSession();
  if (!ready) return <Spinner />;
  if (!session) return <Navigate to="/login" replace />;
  return <Navigate to={session.role === 'admin' ? '/admin' : '/app'} replace />;
}

/** A printed marker scanned with the phone's normal camera app lands here. */
function ArLink() {
  const { code = '' } = useParams();
  const { session, ready } = useSession();
  if (!ready) return <Spinner />;
  if (session?.role === 'player') return <Navigate to={`/app/discover/scan?code=${encodeURIComponent(code)}`} replace />;
  try {
    sessionStorage.setItem('case1225.pendingAr', code);
  } catch {
    /* ignore */
  }
  return <Navigate to={session ? '/admin' : '/login'} replace />;
}

export default function App() {
  const { ready } = useSession();
  return (
    <Suspense fallback={<Spinner />}>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={ready ? <LoginPage /> : <Spinner />} />
        <Route path="/display" element={<Display />} />
        <Route path="/ar/:code" element={<ArLink />} />
        <Route path="/app/*" element={<Guard role="player"><PlayerApp /></Guard>} />
        <Route path="/admin/*" element={<Guard role="admin"><AdminApp /></Guard>} />
        <Route path="/print/markers" element={<Guard role="admin"><PrintMarkers /></Guard>} />
        <Route path="/print/pins" element={<Guard role="admin"><PrintPins /></Guard>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
