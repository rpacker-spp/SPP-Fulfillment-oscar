import { useEffect } from "react";
import { useToast } from "@/hooks/use-toast";

export function GlobalErrorHandler() {
  const { toast } = useToast();

  useEffect(() => {
    // Listen for global errors
    const handleUnhandledError = (event: ErrorEvent) => {
      console.error('Unhandled error:', event.error);
      
      // Determine error type based on error message
      const message = event.error?.message || event.message || 'An unexpected error occurred';
      
      // Show toast notification for errors
      toast({
        title: "Something went wrong",
        description: message,
        variant: "destructive",
      });
    };

    const handleUnhandledRejection = (event: PromiseRejectionEvent) => {
      console.error('Unhandled promise rejection:', event.reason);
      
      const message = event.reason?.message || 'A promise was rejected';
      
      // Show toast notification for promise rejections
      toast({
        title: "Request failed",
        description: message,
        variant: "destructive",
      });
    };

    // Add global error listeners
    window.addEventListener('error', handleUnhandledError);
    window.addEventListener('unhandledrejection', handleUnhandledRejection);

    return () => {
      window.removeEventListener('error', handleUnhandledError);
      window.removeEventListener('unhandledrejection', handleUnhandledRejection);
    };
  }, [toast]);

  return null;
}