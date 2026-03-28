import { Navigate, Outlet } from 'react-router-dom';

function isAuthenticated(): boolean {
  return !!localStorage.getItem('rain_city_token');
}

export default function ProtectedRoute() {
  if (!isAuthenticated()) {
    return <Navigate to="/login" replace />;
  }
  return <Outlet />;
}
