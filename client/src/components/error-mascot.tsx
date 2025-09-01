import React, { useState, useEffect } from "react";
import { AlertTriangle, RefreshCw, Wifi, WifiOff, Lightbulb, Coffee, Heart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface ErrorMascotProps {
  error: Error | string | null;
  errorType?: 'network' | 'auth' | 'api' | 'generic' | 'timeout';
  onRetry?: () => void;
  onDismiss?: () => void;
  className?: string;
}

// Mascot personalities and responses
const mascotPersonalities = {
  cheerful: {
    name: "Optimistic Ollie",
    emoji: "😊",
    color: "bg-blue-100 border-blue-300",
    messages: {
      network: "Oops! Looks like we're having trouble connecting. No worries though - these things happen!",
      auth: "Time for a quick login refresh! Even superheroes need to show their ID sometimes.",
      api: "The system is taking a little break. Let's give it a moment to catch its breath!",
      timeout: "Things are moving a bit slow today. Patience is a superpower too!",
      generic: "Something unexpected happened, but don't worry - we'll figure this out together!"
    }
  },
  technical: {
    name: "Technical Terry",
    emoji: "🤓",
    color: "bg-purple-100 border-purple-300",
    messages: {
      network: "Network connectivity issue detected. Checking connection status...",
      auth: "Authentication token expired or invalid. Refreshing session...",
      api: "API endpoint temporarily unavailable. System resilience protocols activating...",
      timeout: "Request timeout exceeded. Optimizing connection parameters...",
      generic: "Unexpected error encountered. Running diagnostic protocols..."
    }
  },
  friendly: {
    name: "Helpful Harry",
    emoji: "🦸‍♂️",
    color: "bg-green-100 border-green-300",
    messages: {
      network: "Looks like the internet is playing hide and seek! Let's help it find its way back.",
      auth: "Time to verify your superhero credentials! A quick login should do the trick.",
      api: "Our backend team is probably having their coffee break. Let's give them a moment!",
      timeout: "The system is thinking really hard about your request. Sometimes the best solutions take time!",
      generic: "Every hero faces challenges! This is just another puzzle for us to solve together."
    }
  }
};

// Troubleshooting tips based on error type
const troubleshootingTips = {
  network: [
    "Check your internet connection",
    "Try refreshing the page",
    "Disable VPN if you're using one",
    "Clear your browser cache"
  ],
  auth: [
    "Click the login button to refresh your session",
    "Clear your browser cookies for this site",
    "Try logging out and back in",
    "Contact your administrator if issues persist"
  ],
  api: [
    "Wait a moment and try again",
    "Check if the service is under maintenance",
    "Try a different action first",
    "Contact support if the problem continues"
  ],
  timeout: [
    "Check your internet speed",
    "Try again with a faster connection",
    "Wait a moment before retrying",
    "Break large operations into smaller steps"
  ],
  generic: [
    "Try refreshing the page",
    "Clear your browser cache",
    "Try a different browser",
    "Contact support with error details"
  ]
};

export function ErrorMascot({ 
  error, 
  errorType = 'generic', 
  onRetry, 
  onDismiss,
  className = "" 
}: ErrorMascotProps) {
  const [currentPersonality, setCurrentPersonality] = useState<keyof typeof mascotPersonalities>('friendly');
  const [isAnimating, setIsAnimating] = useState(true);
  const [showTips, setShowTips] = useState(false);

  useEffect(() => {
    // Random personality selection with some logic
    const personalities: (keyof typeof mascotPersonalities)[] = ['cheerful', 'technical', 'friendly'];
    const randomPersonality = personalities[Math.floor(Math.random() * personalities.length)];
    setCurrentPersonality(randomPersonality);

    // Stop animation after a moment
    const timer = setTimeout(() => setIsAnimating(false), 2000);
    return () => clearTimeout(timer);
  }, [error]);

  if (!error) return null;

  const personality = mascotPersonalities[currentPersonality];
  const tips = troubleshootingTips[errorType];
  const errorMessage = typeof error === 'string' ? error : error.message;

  const getErrorIcon = () => {
    switch (errorType) {
      case 'network':
        return <WifiOff className="h-6 w-6 text-red-500" />;
      case 'auth':
        return <AlertTriangle className="h-6 w-6 text-yellow-500" />;
      case 'timeout':
        return <Coffee className="h-6 w-6 text-orange-500" />;
      default:
        return <AlertTriangle className="h-6 w-6 text-red-500" />;
    }
  };

  return (
    <Card className={`${personality.color} ${className} ${isAnimating ? 'animate-bounce' : ''} max-w-md mx-auto shadow-lg`}>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-3">
          <div className="text-2xl">{personality.emoji}</div>
          <div className="flex-1">
            <div className="font-semibold text-lg">{personality.name}</div>
            <Badge variant="secondary" className="text-xs">
              Error Guide
            </Badge>
          </div>
          {getErrorIcon()}
        </CardTitle>
      </CardHeader>
      
      <CardContent className="space-y-4">
        {/* Main message */}
        <div className="bg-white/50 rounded-lg p-3">
          <p className="text-sm font-medium text-gray-800">
            {personality.messages[errorType]}
          </p>
        </div>

        {/* Error details (collapsed by default) */}
        <details className="bg-white/30 rounded-lg">
          <summary className="p-2 cursor-pointer text-xs text-gray-600 hover:text-gray-800">
            Technical Details
          </summary>
          <div className="p-2 pt-0 text-xs text-gray-700 font-mono bg-gray-50 rounded-b-lg">
            {errorMessage}
          </div>
        </details>

        {/* Troubleshooting tips */}
        <div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setShowTips(!showTips)}
            className="mb-2 text-xs"
          >
            <Lightbulb className="h-3 w-3 mr-1" />
            {showTips ? 'Hide' : 'Show'} Troubleshooting Tips
          </Button>
          
          {showTips && (
            <div className="bg-white/50 rounded-lg p-3 space-y-2">
              <div className="text-xs font-medium text-gray-700 mb-2">Try these steps:</div>
              {tips.map((tip, index) => (
                <div key={index} className="flex items-start gap-2 text-xs text-gray-600">
                  <div className="text-blue-500 font-bold">{index + 1}.</div>
                  <div>{tip}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Action buttons */}
        <div className="flex gap-2 pt-2">
          {onRetry && (
            <Button 
              onClick={onRetry} 
              size="sm" 
              className="flex-1"
              variant="default"
            >
              <RefreshCw className="h-3 w-3 mr-1" />
              Try Again
            </Button>
          )}
          {onDismiss && (
            <Button 
              onClick={onDismiss} 
              size="sm" 
              variant="outline"
              className="flex-1"
            >
              <Heart className="h-3 w-3 mr-1" />
              Got It
            </Button>
          )}
        </div>

        {/* Personality switcher */}
        <div className="flex justify-center gap-1 pt-2 border-t border-white/30">
          {Object.entries(mascotPersonalities).map(([key, p]) => (
            <Button
              key={key}
              variant={currentPersonality === key ? "default" : "ghost"}
              size="sm"
              onClick={() => setCurrentPersonality(key as keyof typeof mascotPersonalities)}
              className="text-xs px-2 py-1 h-auto"
            >
              {p.emoji} {p.name.split(' ')[1]}
            </Button>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}