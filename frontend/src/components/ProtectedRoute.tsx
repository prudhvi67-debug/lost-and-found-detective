import { ShieldAlert } from "lucide-react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/useAuth";

interface ProtectedRouteProps {
  children: React.ReactNode;
  requireAdmin?: boolean;
}

export function ProtectedRoute({ children, requireAdmin = false }: ProtectedRouteProps) {
  const { user, isAdmin, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex min-h-[40vh] items-center justify-center text-sm text-slate-300"
      >
        Verifying session credentials...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/auth" state={{ from: location.pathname }} replace />;
  }

  if (requireAdmin && !isAdmin) {
    return (
      <section
        role="alert"
        className="detective-card mx-auto max-w-lg p-8 text-center"
        aria-labelledby="forbidden-heading"
      >
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-300">
          <ShieldAlert className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 id="forbidden-heading" className="font-display text-xl font-bold text-white">
          Administrator Access Required
        </h1>
        <p className="mt-2 text-sm text-slate-300">
          This area is restricted to authorized campus lost-and-found administrators. Your current
          account role is <strong>{user.role}</strong>.
        </p>
        <Link to="/dashboard" className="btn-primary mt-6">
          Return to Dashboard
        </Link>
      </section>
    );
  }

  return <>{children}</>;
}
