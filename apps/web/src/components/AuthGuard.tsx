import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";

// Hides screens from the wrong roles; the server enforces the same rules on every request.
export function AuthGuard({ children, adminOnly = false, orgOnly = false }: { children: ReactNode; adminOnly?: boolean; orgOnly?: boolean }) {
  const auth = useAuth();
  const location = useLocation();
  if (!auth.isAuthenticated) return <Navigate to="/login" state={{ from: location.pathname + location.search }} replace />;
  if ((adminOnly && !auth.isAdmin) || (orgOnly && !auth.isOrgViewer)) return <Navigate to="/search" replace />;
  return <>{children}</>;
}
