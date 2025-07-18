import { useQuery } from "@tanstack/react-query";
import { getQueryFn } from "@/lib/queryClient";
import { useEffect } from "react";
import { useLocation } from "wouter";
import type { User } from "@shared/schema";

export function useAuth(redirectOnUnauth = false) {
  const [, setLocation] = useLocation();
  
  const { data: user, isLoading, error } = useQuery<User>({
    queryKey: ["/api/auth/user"],
    queryFn: getQueryFn({ on401: "returnNull" }), // Don't throw on 401, just return null
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
    staleTime: 5 * 60 * 1000, // 5 minutes
  });

  const isAuthenticated = !!user;

  useEffect(() => {
    if (redirectOnUnauth && !isLoading && !isAuthenticated) {
      setLocation("/login-simple");
    }
  }, [redirectOnUnauth, isLoading, isAuthenticated, setLocation]);

  return {
    user,
    isLoading,
    isAuthenticated,
    error,
  };
}