import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import LoginPage from './pages/LoginPage';
import ReportWritePage from './pages/ReportWritePage';
import ReportHistoryPage from './pages/ReportHistoryPage';
import DashboardPage from './pages/DashboardPage';

function PrivateRoute({ children, role }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (role && user.role !== role) return <Navigate to="/login" replace />;
  return children;
}

function RootRedirect() {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  return user.role === 'manager'
    ? <Navigate to="/dashboard" replace />
    : <Navigate to="/report/write" replace />;
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />

      <Route path="/report/write" element={
        <PrivateRoute role="member"><ReportWritePage /></PrivateRoute>
      } />
      <Route path="/report/history" element={
        <PrivateRoute role="member"><ReportHistoryPage /></PrivateRoute>
      } />
      <Route path="/dashboard" element={
        <PrivateRoute role="manager"><DashboardPage /></PrivateRoute>
      } />

      <Route path="*" element={<RootRedirect />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}
