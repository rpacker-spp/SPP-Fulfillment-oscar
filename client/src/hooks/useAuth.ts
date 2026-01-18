import { useQuery } from "@tanstack/react-query";
import { getQueryFn } from "@/lib/queryClient";
import { useEffect } from "react";
import { useLocation } from "wouter";
import type { User } from "@shared/schema";

interface AuthUser extends User {
  permissions?: string[];
}

export function useAuth(redirectOnUnauth = false) {
  const [, setLocation] = useLocation();
  
  const { data: user, isLoading, error } = useQuery<AuthUser>({
    queryKey: ["/api/auth/user"],
    queryFn: getQueryFn({ on401: "returnNull" }), // Don't throw on 401, just return null
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
    staleTime: 5 * 60 * 1000, // 5 minutes
  });

  const isAuthenticated = !!user;
  const permissions = user?.permissions || [];
  
  // Check if user has ONLY the kiosk permission (restricted to kiosk view)
  const isKioskOnly = permissions.length === 1 && permissions.includes('click_collect.kiosk_only');

  useEffect(() => {
    if (redirectOnUnauth && !isLoading && !isAuthenticated) {
      setLocation("/login-simple");
    }
  }, [redirectOnUnauth, isLoading, isAuthenticated, setLocation]);

  return {
    user,
    isLoading,
    isAuthenticated,
    permissions,
    isKioskOnly,
    hasPermission: (permission: string) => permissions.includes(permission),
    error,
  };
}