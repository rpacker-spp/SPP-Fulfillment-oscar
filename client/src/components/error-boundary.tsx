import { Component, ReactNode, ErrorInfo } from "react";
import { AlertTriangle, RefreshCw, Home } from "lucide-react";
import { Button } from "@/components/ui/button";

interface ErrorBoundaryState {
  hasError: boolean;
  error?: Error;
  errorCount: number;
}

interface ErrorBoundaryProps {
  children: ReactNode;
  fallback?: ReactNode;
  resetKeys?: Array<string | number>;
  onReset?: () => void;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorCount: 0 };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error, errorCount: 0 };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Error caught by boundary:', error, errorInfo);
    this.setState(prev => ({ errorCount: prev.errorCount + 1 }));
    
    // Log to external error tracking (placeholder for Sentry)
    if (window.location.hostname !== 'localhost') {
      console.log('Would send to error tracking:', {
        error: error.message,
        stack: error.stack,
        componentStack: errorInfo.componentStack,
        location: window.location.pathname
      });
    }
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps) {
    // Auto-reset error boundary when resetKeys change (e.g., route change)
    if (this.state.hasError && prevProps.resetKeys) {
      const resetKeysChanged = prevProps.resetKeys.some(
        (key, index) => key !== this.props.resetKeys?.[index]
      );
      
      if (resetKeysChanged) {
        this.handleReset();
      }
    }
  }

  handleReset = () => {
    this.setState({ hasError: false, error: undefined });
    this.props.onReset?.();
  };

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      return (
        <div className="flex items-center justify-center min-h-64 p-4">
          <div className="max-w-md w-full bg-white dark:bg-gray-800 rounded-lg shadow-lg p-6 border border-red-200 dark:border-red-800">
            <div className="flex items-start gap-4">
              <div className="flex-shrink-0">
                <AlertTriangle className="h-8 w-8 text-red-500" />
              </div>
              <div className="flex-1">
                <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-2">
                  Something went wrong
                </h3>
                <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
                  {this.state.error?.message || "The application encountered an unexpected error"}
                </p>
                <div className="flex gap-2 flex-wrap">
                  <Button
                    onClick={this.handleReset}
                    variant="default"
                    size="sm"
                    className="gap-2"
                    data-testid="button-error-retry"
                  >
                    <RefreshCw className="h-4 w-4" />
                    Try Again
                  </Button>
                  <Button
                    onClick={() => window.location.href = '/'}
                    variant="outline"
                    size="sm"
                    className="gap-2"
                    data-testid="button-error-home"
                  >
                    <Home className="h-4 w-4" />
                    Go Home
                  </Button>
                </div>
                {this.state.errorCount > 2 && (
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-3">
                    This error keeps happening. Try reloading the entire page or <a href="/" className="underline">go home</a>.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}