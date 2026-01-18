import { useAuth } from "@/hooks/useAuth";
import { ReactNode, useEffect } from "react";
import { useLocation } from "wouter";

interface ProtectedRouteProps {
  children: ReactNode;
  allowKioskOnly?: boolean; // If true, kiosk-only users can access this route
}

export function ProtectedRoute({ children, allowKioskOnly = false }: ProtectedRouteProps) {
  const { isLoading, isAuthenticated, isKioskOnly } = useAuth(true); // Enable redirect on unauthenticated
  const [location, setLocation] = useLocation();

  // Redirect kiosk-only users to kiosk view if they try to access other pages
  useEffect(() => {
    if (!isLoading && isAuthenticated && isKioskOnly && !allowKioskOnly) {
      // Kiosk-only users should only see the kiosk view
      if (location !== '/click-collect-kiosk') {
        setLocation('/click-collect-kiosk');
      }
    }
  }, [isLoading, isAuthenticated, isKioskOnly, allowKioskOnly, location, setLocation]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Loading...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    // This will redirect via useAuth hook, but we can show a fallback message
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <p className="text-gray-600">Redirecting to login...</p>
        </div>
      </div>
    );
  }

  // If kiosk-only user tries to access non-kiosk page, show redirect message
  if (isKioskOnly && !allowKioskOnly) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <p className="text-gray-600">Redirecting to kiosk...</p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}