import { Navigate } from 'react-router-dom';
import { useAuth } from './AuthContext';

interface ProtectedRouteProps {
  children: React.ReactNode;
  permission?: string;
  requireAdmin?: boolean;
}

export default function ProtectedRoute({ children, permission, requireAdmin }: ProtectedRouteProps) {
  const { user, loading, hasPermission, isAdmin } = useAuth();

  if (loading) {
    // P213: same start screen as index.html (#eb-boot styles live there), so the name stays until login has loaded
    return (
      <div id="eb-boot">
        <img src="/icon.png" alt="" width={252} height={252} decoding="async" />
        <span>EstBirds</span>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (requireAdmin && !isAdmin) {
    return <Navigate to="/" replace />;
  }

  if (permission && !hasPermission(permission) && !isAdmin) {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
}
