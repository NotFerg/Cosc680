import { Navigate, Outlet, useLocation } from "react-router";
import { useAuth } from "./AuthProvider.jsx";

export function ProtectedRoute() {
  const { status } = useAuth();
  const location = useLocation();

  if (status === "loading") {
    return <p role='status'>Checking your session…</p>;
  }

  if (status !== "authenticated") {
    return (
      <Navigate to='/login' replace state={{ returnTo: location.pathname }} />
    );
  }

  return <Outlet />;
}
