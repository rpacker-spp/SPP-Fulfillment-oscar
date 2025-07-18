import { useState, useCallback } from "react";

export interface ErrorState {
  error: Error | string | null;
  errorType?: 'network' | 'auth' | 'api' | 'generic' | 'timeout';
  timestamp?: number;
}

export function useErrorMascot() {
  const [errorState, setErrorState] = useState<ErrorState>({ error: null });

  const showError = useCallback((
    error: Error | string, 
    errorType: ErrorState['errorType'] = 'generic'
  ) => {
    setErrorState({
      error,
      errorType,
      timestamp: Date.now()
    });
  }, []);

  const clearError = useCallback(() => {
    setErrorState({ error: null });
  }, []);

  const handleNetworkError = useCallback((error: Error | string) => {
    showError(error, 'network');
  }, [showError]);

  const handleAuthError = useCallback((error: Error | string) => {
    showError(error, 'auth');
  }, [showError]);

  const handleApiError = useCallback((error: Error | string) => {
    showError(error, 'api');
  }, [showError]);

  const handleTimeoutError = useCallback((error: Error | string) => {
    showError(error, 'timeout');
  }, [showError]);

  return {
    errorState,
    showError,
    clearError,
    handleNetworkError,
    handleAuthError,
    handleApiError,
    handleTimeoutError,
    hasError: !!errorState.error
  };
}