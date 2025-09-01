import { useState, forwardRef, FC, InputHTMLAttributes, ReactNode, FocusEvent, ChangeEvent } from 'react';
import { cn } from '@/lib/utils';
import { Input } from '@/components/ui/input';
import { Search, Scan } from 'lucide-react';

interface AnimatedInputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  icon?: ReactNode;
  showSuccessAnimation?: boolean;
  isScanning?: boolean;
}

export const AnimatedInput = forwardRef<HTMLInputElement, AnimatedInputProps>(
  ({ className, label, icon, showSuccessAnimation, isScanning, ...props }, ref) => {
    const [isFocused, setIsFocused] = useState(false);
    const [hasValue, setHasValue] = useState(false);

    const handleFocus = () => setIsFocused(true);
    const handleBlur = (e: FocusEvent<HTMLInputElement>) => {
      setIsFocused(false);
      setHasValue(!!e.target.value);
      props.onBlur?.(e);
    };

    const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
      setHasValue(!!e.target.value);
      props.onChange?.(e);
    };

    return (
      <div className="relative">
        {/* Animated background ring */}
        <div className={cn(
          'absolute inset-0 rounded-md transition-all duration-300',
          isFocused ? 'ring-2 ring-blue-500/50 ring-offset-2' : '',
          showSuccessAnimation ? 'ring-2 ring-green-500/50 ring-offset-2 animate-pulse' : '',
          isScanning ? 'ring-2 ring-yellow-500/50 ring-offset-2 animate-pulse' : ''
        )} />
        
        {/* Input container */}
        <div className="relative">
          {icon && (
            <div className={cn(
              'absolute left-3 top-1/2 transform -translate-y-1/2 transition-all duration-200',
              isFocused || hasValue ? 'text-blue-500' : 'text-gray-400',
              isScanning ? 'animate-bounce text-yellow-500' : ''
            )}>
              {icon}
            </div>
          )}
          
          <Input
            ref={ref}
            className={cn(
              'transition-all duration-200',
              icon ? 'pl-10' : '',
              isFocused ? 'border-blue-500 shadow-md' : '',
              showSuccessAnimation ? 'border-green-500 bg-green-50' : '',
              isScanning ? 'border-yellow-500 bg-yellow-50' : '',
              className
            )}
            onFocus={handleFocus}
            onBlur={handleBlur}
            onChange={handleChange}
            {...props}
          />
          
          {/* Floating label */}
          {label && (
            <label className={cn(
              'absolute left-3 transition-all duration-200 pointer-events-none',
              icon ? 'left-10' : '',
              isFocused || hasValue
                ? 'text-xs top-1 text-blue-500'
                : 'text-sm top-1/2 transform -translate-y-1/2 text-gray-500'
            )}>
              {label}
            </label>
          )}
          
          {/* Scanning indicator */}
          {isScanning && (
            <div className="absolute right-3 top-1/2 transform -translate-y-1/2">
              <div className="flex space-x-1">
                <div className="w-1 h-4 bg-yellow-500 animate-pulse rounded-full"></div>
                <div className="w-1 h-4 bg-yellow-500 animate-pulse rounded-full" style={{ animationDelay: '0.2s' }}></div>
                <div className="w-1 h-4 bg-yellow-500 animate-pulse rounded-full" style={{ animationDelay: '0.4s' }}></div>
              </div>
            </div>
          )}
          
          {/* Success checkmark */}
          {showSuccessAnimation && (
            <div className="absolute right-3 top-1/2 transform -translate-y-1/2">
              <div className="w-5 h-5 bg-green-500 rounded-full flex items-center justify-center animate-bounce">
                <svg className="w-3 h-3 text-white" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                </svg>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }
);

AnimatedInput.displayName = 'AnimatedInput';

// Specialized Scanner Input Component
export const ScannerAnimatedInput = forwardRef<HTMLInputElement, Omit<AnimatedInputProps, 'icon'>>(
  (props, ref) => {
    return (
      <AnimatedInput
        ref={ref}
        icon={<Scan className="h-4 w-4" />}
        placeholder="Ready to scan..."
        {...props}
      />
    );
  }
);

ScannerAnimatedInput.displayName = 'ScannerAnimatedInput';

// Search Input Component
export const SearchAnimatedInput = forwardRef<HTMLInputElement, Omit<AnimatedInputProps, 'icon'>>(
  (props, ref) => {
    return (
      <AnimatedInput
        ref={ref}
        icon={<Search className="h-4 w-4" />}
        placeholder="Search..."
        {...props}
      />
    );
  }
);

SearchAnimatedInput.displayName = 'SearchAnimatedInput';