import { useEffect } from "react";
import { useErrorMascot } from "@/hooks/useErrorMascot";
import { ErrorMascot } from "@/components/error-mascot";
import { useToast } from "@/hooks/use-toast";

export function GlobalErrorHandler() {
  const { errorState, clearError, handleNetworkError, handleAuthError, handleApiError, handleTimeoutError } = useErrorMascot();
  const { toast } = useToast();

  useEffect(() => {
    // Listen for global errors
    const handleUnhandledError = (event: ErrorEvent) => {
      console.error('Unhandled error:', event.error);
      
      // Determine error type based on error message
      const message = event.error?.message || event.message || 'An unexpected error occurred';
      
      if (message.includes('fetch') || message.includes('network') || message.includes('NetworkError')) {
        handleNetworkError(message);
      } else if (message.includes('401') || message.includes('unauthorized') || message.includes('auth')) {
        handleAuthError(message);
      } else if (message.includes('timeout') || message.includes('AbortError')) {
        handleTimeoutError(message);
      } else if (message.includes('API') || message.includes('server') || message.includes('500')) {
        handleApiError(message);
      } else {
        // For other errors, just show a toast instead of the full mascot
        toast({
          title: "Something went wrong",
          description: message,
          variant: "destructive",
        });
      }
    };

    const handleUnhandledRejection = (event: PromiseRejectionEvent) => {
      console.error('Unhandled promise rejection:', event.reason);
      
      const message = event.reason?.message || 'A promise was rejected';
      
      if (message.includes('fetch') || message.includes('Failed to fetch')) {
        handleNetworkError('Network connection failed. Please check your internet connection.');
      } else if (message.includes('401')) {
        handleAuthError('Authentication failed. Please log in again.');
      } else if (message.includes('timeout')) {
        handleTimeoutError('Request timed out. Please try again.');
      } else {
        // For other promise rejections, show a toast
        toast({
          title: "Request failed",
          description: message,
          variant: "destructive",
        });
      }
    };

    // Add global error listeners
    window.addEventListener('error', handleUnhandledError);
    window.addEventListener('unhandledrejection', handleUnhandledRejection);

    return () => {
      window.removeEventListener('error', handleUnhandledError);
      window.removeEventListener('unhandledrejection', handleUnhandledRejection);
    };
  }, [handleNetworkError, handleAuthError, handleApiError, handleTimeoutError, toast]);

  // Show mascot overlay when there's an error
  if (errorState.error) {
    return (
      <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
        <ErrorMascot
          error={errorState.error}
          errorType={errorState.errorType}
          onRetry={() => {
            clearError();
            window.location.reload();
          }}
          onDismiss={clearError}
        />
      </div>
    );
  }

  return null;
}