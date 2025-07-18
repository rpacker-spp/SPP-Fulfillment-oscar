import React, { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';

// Ripple Effect Component
export const RippleButton = React.forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement> & {
    children: React.ReactNode;
    variant?: 'primary' | 'secondary' | 'ghost';
  }
>(({ className, children, variant = 'primary', onClick, ...props }, ref) => {
  const [ripples, setRipples] = useState<Array<{ x: number; y: number; id: number }>>([]);

  const handleClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const newRipple = { x, y, id: Date.now() };
    
    setRipples(prev => [...prev, newRipple]);
    
    // Remove ripple after animation
    setTimeout(() => {
      setRipples(prev => prev.filter(r => r.id !== newRipple.id));
    }, 600);
    
    if (onClick) onClick(event);
  };

  const variantClasses = {
    primary: 'bg-blue-600 hover:bg-blue-700 text-white',
    secondary: 'bg-gray-200 hover:bg-gray-300 text-gray-800',
    ghost: 'hover:bg-gray-100 text-gray-600'
  };

  return (
    <button
      ref={ref}
      className={cn(
        'relative overflow-hidden px-6 py-3 rounded-lg font-medium transition-all duration-200 transform hover:scale-105 active:scale-95 focus:outline-none focus:ring-2 focus:ring-offset-2',
        variantClasses[variant],
        className
      )}
      onClick={handleClick}
      {...props}
    >
      {children}
      {ripples.map(ripple => (
        <span
          key={ripple.id}
          className="absolute bg-white/30 rounded-full animate-ping"
          style={{
            left: ripple.x - 10,
            top: ripple.y - 10,
            width: 20,
            height: 20,
            animationDuration: '0.6s'
          }}
        />
      ))}
    </button>
  );
});

// Floating Action Button
export const FloatingActionButton: React.FC<{
  icon: React.ReactNode;
  onClick: () => void;
  className?: string;
  tooltip?: string;
}> = ({ icon, onClick, className, tooltip }) => {
  const [isHovered, setIsHovered] = useState(false);

  return (
    <div className="relative group">
      <button
        className={cn(
          'fixed bottom-6 right-6 w-14 h-14 bg-blue-600 hover:bg-blue-700 text-white rounded-full shadow-lg hover:shadow-xl transition-all duration-300 transform hover:scale-110 active:scale-95 z-50',
          'flex items-center justify-center',
          className
        )}
        onClick={onClick}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
      >
        <div className={cn(
          'transition-transform duration-200',
          isHovered ? 'rotate-12 scale-110' : ''
        )}>
          {icon}
        </div>
      </button>
      
      {tooltip && (
        <div className={cn(
          'fixed bottom-6 right-20 bg-gray-800 text-white px-3 py-2 rounded-lg text-sm whitespace-nowrap transition-all duration-200 z-40',
          isHovered ? 'opacity-100 translate-x-0' : 'opacity-0 translate-x-2 pointer-events-none'
        )}>
          {tooltip}
          <div className="absolute top-1/2 -right-1 w-2 h-2 bg-gray-800 transform rotate-45 -translate-y-1/2" />
        </div>
      )}
    </div>
  );
};

// Animated Counter
export const AnimatedCounter: React.FC<{
  value: number;
  duration?: number;
  className?: string;
}> = ({ value, duration = 1000, className }) => {
  const [displayValue, setDisplayValue] = useState(0);

  useEffect(() => {
    const startTime = Date.now();
    const startValue = displayValue;
    const difference = value - startValue;

    const updateValue = () => {
      const elapsed = Date.now() - startTime;
      const progress = Math.min(elapsed / duration, 1);
      
      // Easing function for smooth animation
      const easeOut = 1 - Math.pow(1 - progress, 3);
      const currentValue = Math.round(startValue + (difference * easeOut));
      
      setDisplayValue(currentValue);
      
      if (progress < 1) {
        requestAnimationFrame(updateValue);
      }
    };

    requestAnimationFrame(updateValue);
  }, [value, duration]);

  return (
    <span className={cn('font-mono', className)}>
      {displayValue.toLocaleString()}
    </span>
  );
};

// Loading Dots Animation
export const LoadingDots: React.FC<{ className?: string }> = ({ className }) => {
  return (
    <div className={cn('flex space-x-1', className)}>
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className="w-2 h-2 bg-blue-600 rounded-full animate-bounce"
          style={{
            animationDelay: `${i * 0.1}s`,
            animationDuration: '0.6s'
          }}
        />
      ))}
    </div>
  );
};

// Pulse Effect
export const PulseEffect: React.FC<{
  children: React.ReactNode;
  className?: string;
  trigger?: boolean;
}> = ({ children, className, trigger = false }) => {
  return (
    <div className={cn(
      'transition-all duration-300',
      trigger ? 'animate-pulse scale-105' : '',
      className
    )}>
      {children}
    </div>
  );
};

// Slide In Animation
export const SlideIn: React.FC<{
  children: React.ReactNode;
  direction?: 'left' | 'right' | 'up' | 'down';
  delay?: number;
  className?: string;
}> = ({ children, direction = 'up', delay = 0, className }) => {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setIsVisible(true), delay);
    return () => clearTimeout(timer);
  }, [delay]);

  const directionClasses = {
    left: isVisible ? 'translate-x-0' : '-translate-x-full',
    right: isVisible ? 'translate-x-0' : 'translate-x-full',
    up: isVisible ? 'translate-y-0' : 'translate-y-full',
    down: isVisible ? 'translate-y-0' : '-translate-y-full'
  };

  return (
    <div className={cn(
      'transition-all duration-500 ease-out',
      directionClasses[direction],
      isVisible ? 'opacity-100' : 'opacity-0',
      className
    )}>
      {children}
    </div>
  );
};

// Hover Lift Effect
export const HoverLift: React.FC<{
  children: React.ReactNode;
  className?: string;
  intensity?: 'light' | 'medium' | 'strong';
}> = ({ children, className, intensity = 'medium' }) => {
  const intensityClasses = {
    light: 'hover:scale-102 hover:shadow-md',
    medium: 'hover:scale-105 hover:shadow-lg',
    strong: 'hover:scale-110 hover:shadow-xl'
  };

  return (
    <div className={cn(
      'transition-all duration-200 ease-out',
      intensityClasses[intensity],
      className
    )}>
      {children}
    </div>
  );
};

// Progress Bar with Animation
export const AnimatedProgressBar: React.FC<{
  progress: number;
  className?: string;
  showPercentage?: boolean;
}> = ({ progress, className, showPercentage = false }) => {
  const [animatedProgress, setAnimatedProgress] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => setAnimatedProgress(progress), 100);
    return () => clearTimeout(timer);
  }, [progress]);

  return (
    <div className={cn('w-full', className)}>
      <div className="relative w-full h-3 bg-gray-200 rounded-full overflow-hidden">
        <div
          className="h-full bg-gradient-to-r from-blue-500 to-blue-600 rounded-full transition-all duration-1000 ease-out relative"
          style={{ width: `${Math.min(animatedProgress, 100)}%` }}
        >
          <div className="absolute inset-0 bg-white/20 animate-pulse" />
        </div>
      </div>
      {showPercentage && (
        <div className="text-sm text-gray-600 mt-1 text-center">
          <AnimatedCounter value={Math.round(progress)} />%
        </div>
      )}
    </div>
  );
};

// Shake Animation (for errors)
export const ShakeAnimation: React.FC<{
  children: React.ReactNode;
  trigger: boolean;
  className?: string;
}> = ({ children, trigger, className }) => {
  const [isShaking, setIsShaking] = useState(false);

  useEffect(() => {
    if (trigger) {
      setIsShaking(true);
      const timer = setTimeout(() => setIsShaking(false), 500);
      return () => clearTimeout(timer);
    }
  }, [trigger]);

  return (
    <div className={cn(
      'transition-all duration-100',
      isShaking ? 'animate-bounce' : '',
      className
    )}>
      {children}
    </div>
  );
};