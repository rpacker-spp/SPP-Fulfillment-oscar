import { useState, useEffect, FC, ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { CheckCircle, AlertCircle, Info, AlertTriangle, X } from 'lucide-react';

export interface EnhancedToastProps {
  type: 'success' | 'error' | 'warning' | 'info';
  title: string;
  description?: string;
  action?: ReactNode;
  onClose?: () => void;
  showProgress?: boolean;
  duration?: number;
}

export const EnhancedToast: FC<EnhancedToastProps> = ({
  type,
  title,
  description,
  action,
  onClose,
  showProgress = true,
  duration = 4000
}) => {
  const [progress, setProgress] = useState(100);

  useEffect(() => {
    if (!showProgress) return;

    const interval = setInterval(() => {
      setProgress(prev => {
        const newProgress = prev - (100 / (duration / 100));
        if (newProgress <= 0) {
          clearInterval(interval);
          onClose?.();
          return 0;
        }
        return newProgress;
      });
    }, 100);

    return () => clearInterval(interval);
  }, [duration, onClose, showProgress]);

  const getIcon = () => {
    switch (type) {
      case 'success':
        return <CheckCircle className="h-5 w-5 text-green-500" />;
      case 'error':
        return <AlertCircle className="h-5 w-5 text-red-500" />;
      case 'warning':
        return <AlertTriangle className="h-5 w-5 text-yellow-500" />;
      case 'info':
        return <Info className="h-5 w-5 text-blue-500" />;
    }
  };

  const getProgressColor = () => {
    switch (type) {
      case 'success':
        return 'bg-green-500';
      case 'error':
        return 'bg-red-500';
      case 'warning':
        return 'bg-yellow-500';
      case 'info':
        return 'bg-blue-500';
    }
  };

  const getBorderColor = () => {
    switch (type) {
      case 'success':
        return 'border-l-green-500';
      case 'error':
        return 'border-l-red-500';
      case 'warning':
        return 'border-l-yellow-500';
      case 'info':
        return 'border-l-blue-500';
    }
  };

  return (
    <div className={cn(
      'relative bg-white border-l-4 rounded-lg shadow-lg p-4 mb-3 max-w-sm w-full',
      'transform transition-all duration-300 ease-out',
      'hover:shadow-xl hover:scale-105',
      getBorderColor()
    )}>
      {/* Progress bar */}
      {showProgress && (
        <div className="absolute top-0 left-0 h-1 bg-gray-200 w-full rounded-t-lg overflow-hidden">
          <div 
            className={cn('h-full transition-all duration-100 ease-linear', getProgressColor())}
            style={{ width: `${progress}%` }}
          />
        </div>
      )}

      {/* Close button */}
      {onClose && (
        <button
          onClick={onClose}
          className="absolute top-2 right-2 text-gray-400 hover:text-gray-600 transition-colors"
        >
          <X className="h-4 w-4" />
        </button>
      )}

      {/* Content */}
      <div className="flex items-start space-x-3">
        <div className="flex-shrink-0 mt-0.5">
          {getIcon()}
        </div>
        
        <div className="flex-1 min-w-0">
          <h4 className="text-sm font-semibold text-gray-900 mb-1">
            {title}
          </h4>
          
          {description && (
            <p className="text-sm text-gray-600 mb-3">
              {description}
            </p>
          )}
          
          {action && (
            <div className="mt-3">
              {action}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// Toast container component
export const ToastContainer: FC<{
  toasts: Array<EnhancedToastProps & { id: string }>;
  onRemove: (id: string) => void;
  position?: 'top-right' | 'top-left' | 'bottom-right' | 'bottom-left';
}> = ({ toasts, onRemove, position = 'top-right' }) => {
  const getPositionClasses = () => {
    switch (position) {
      case 'top-right':
        return 'top-4 right-4';
      case 'top-left':
        return 'top-4 left-4';
      case 'bottom-right':
        return 'bottom-4 right-4';
      case 'bottom-left':
        return 'bottom-4 left-4';
    }
  };

  return (
    <div className={cn('fixed z-50 pointer-events-none', getPositionClasses())}>
      <div className="space-y-3">
        {toasts.map((toast, index) => (
          <div
            key={toast.id}
            className="pointer-events-auto animate-in slide-in-from-right duration-300"
            style={{ animationDelay: `${index * 100}ms` }}
          >
            <EnhancedToast
              {...toast}
              onClose={() => onRemove(toast.id)}
            />
          </div>
        ))}
      </div>
    </div>
  );
};