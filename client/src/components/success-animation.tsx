import React, { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';
import { CheckCircle, Sparkles, Star } from 'lucide-react';

interface SuccessAnimationProps {
  show: boolean;
  message?: string;
  onComplete?: () => void;
  type?: 'scan' | 'complete' | 'achievement';
  className?: string;
}

export const SuccessAnimation: React.FC<SuccessAnimationProps> = ({
  show,
  message = 'Success!',
  onComplete,
  type = 'scan',
  className
}) => {
  const [isVisible, setIsVisible] = useState(false);
  const [particles, setParticles] = useState<Array<{ id: number; x: number; y: number }>>([]);

  useEffect(() => {
    if (show) {
      setIsVisible(true);
      
      // Generate particles for celebration effect
      if (type === 'complete' || type === 'achievement') {
        const newParticles = Array.from({ length: 8 }, (_, i) => ({
          id: i,
          x: Math.random() * 100,
          y: Math.random() * 100,
        }));
        setParticles(newParticles);
      }

      // Auto-hide after animation
      const timer = setTimeout(() => {
        setIsVisible(false);
        onComplete?.();
      }, type === 'scan' ? 1500 : 3000);

      return () => clearTimeout(timer);
    }
  }, [show, onComplete, type]);

  if (!show && !isVisible) return null;

  const getIcon = () => {
    switch (type) {
      case 'scan':
        return <CheckCircle className="h-8 w-8 text-green-500" />;
      case 'complete':
        return <CheckCircle className="h-12 w-12 text-green-500" />;
      case 'achievement':
        return <Star className="h-12 w-12 text-yellow-500" />;
      default:
        return <CheckCircle className="h-8 w-8 text-green-500" />;
    }
  };

  const getAnimationClasses = () => {
    if (type === 'scan') {
      return 'animate-bounce';
    }
    return 'animate-pulse';
  };

  return (
    <div className={cn(
      'fixed inset-0 z-50 flex items-center justify-center pointer-events-none',
      className
    )}>
      {/* Backdrop for complete/achievement */}
      {(type === 'complete' || type === 'achievement') && (
        <div className="absolute inset-0 bg-black/20 animate-pulse" />
      )}
      
      {/* Particles for celebration */}
      {particles.map((particle) => (
        <Sparkles
          key={particle.id}
          className="absolute h-4 w-4 text-yellow-400 animate-ping"
          style={{
            left: `${particle.x}%`,
            top: `${particle.y}%`,
            animationDelay: `${particle.id * 0.1}s`,
            animationDuration: '2s',
          }}
        />
      ))}
      
      {/* Main success indicator */}
      <div className={cn(
        'bg-white rounded-full shadow-lg p-6 flex flex-col items-center space-y-2',
        getAnimationClasses(),
        isVisible ? 'opacity-100 scale-100' : 'opacity-0 scale-75',
        'transition-all duration-500 ease-out'
      )}>
        <div className="relative">
          {getIcon()}
          {type === 'scan' && (
            <div className="absolute inset-0 bg-green-500 rounded-full animate-ping opacity-30" />
          )}
        </div>
        
        <p className={cn(
          'font-medium text-center',
          type === 'scan' ? 'text-sm text-green-700' : 'text-lg text-gray-700'
        )}>
          {message}
        </p>
        
        {type === 'complete' && (
          <div className="flex space-x-1 mt-2">
            <div className="w-2 h-2 bg-green-500 rounded-full animate-bounce" />
            <div className="w-2 h-2 bg-green-500 rounded-full animate-bounce" style={{ animationDelay: '0.1s' }} />
            <div className="w-2 h-2 bg-green-500 rounded-full animate-bounce" style={{ animationDelay: '0.2s' }} />
          </div>
        )}
      </div>
    </div>
  );
};

// Floating success message component
export const FloatingSuccess: React.FC<{
  show: boolean;
  message: string;
  position?: 'top' | 'center' | 'bottom';
}> = ({ show, message, position = 'top' }) => {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    if (show) {
      setIsVisible(true);
      const timer = setTimeout(() => setIsVisible(false), 2000);
      return () => clearTimeout(timer);
    }
  }, [show]);

  const positionClasses = {
    top: 'top-4',
    center: 'top-1/2 -translate-y-1/2',
    bottom: 'bottom-4'
  };

  return (
    <div className={cn(
      'fixed left-1/2 transform -translate-x-1/2 z-50 transition-all duration-300',
      positionClasses[position],
      isVisible ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-4'
    )}>
      <div className="bg-green-500 text-white px-4 py-2 rounded-lg shadow-lg flex items-center space-x-2">
        <CheckCircle className="h-4 w-4" />
        <span className="text-sm font-medium">{message}</span>
      </div>
    </div>
  );
};

// Scan feedback component
export const ScanFeedback: React.FC<{
  show: boolean;
  success: boolean;
  message: string;
}> = ({ show, success, message }) => {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    if (show) {
      setIsVisible(true);
      const timer = setTimeout(() => setIsVisible(false), 1500);
      return () => clearTimeout(timer);
    }
  }, [show]);

  return (
    <div className={cn(
      'fixed top-16 left-1/2 transform -translate-x-1/2 z-40 transition-all duration-300',
      isVisible ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-4'
    )}>
      <div className={cn(
        'px-4 py-2 rounded-lg shadow-lg flex items-center space-x-2',
        success ? 'bg-green-500 text-white' : 'bg-red-500 text-white'
      )}>
        {success ? (
          <CheckCircle className="h-4 w-4 animate-pulse" />
        ) : (
          <div className="h-4 w-4 bg-white rounded-full animate-ping" />
        )}
        <span className="text-sm font-medium">{message}</span>
      </div>
    </div>
  );
};