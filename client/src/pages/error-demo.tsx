import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ErrorMascot } from "@/components/error-mascot";
import { useErrorMascot } from "@/hooks/useErrorMascot";
import { Bug, Wifi, Shield, Clock, AlertTriangle } from "lucide-react";

export default function ErrorDemo() {
  const { errorState, handleNetworkError, handleAuthError, handleApiError, handleTimeoutError, showError, clearError } = useErrorMascot();

  const errorDemos = [
    {
      title: "Network Error",
      description: "Simulate a connection problem",
      icon: <Wifi className="h-4 w-4" />,
      color: "bg-red-50 border-red-200",
      action: () => handleNetworkError("Failed to connect to server. Please check your internet connection.")
    },
    {
      title: "Authentication Error", 
      description: "Simulate login issues",
      icon: <Shield className="h-4 w-4" />,
      color: "bg-yellow-50 border-yellow-200",
      action: () => handleAuthError("Your session has expired. Please log in again to continue.")
    },
    {
      title: "API Error",
      description: "Simulate server problems",
      icon: <Bug className="h-4 w-4" />,
      color: "bg-purple-50 border-purple-200", 
      action: () => handleApiError("The BigCommerce API is temporarily unavailable. Please try again later.")
    },
    {
      title: "Timeout Error",
      description: "Simulate slow responses",
      icon: <Clock className="h-4 w-4" />,
      color: "bg-orange-50 border-orange-200",
      action: () => handleTimeoutError("Request took too long to complete. The server might be busy.")
    },
    {
      title: "Generic Error",
      description: "Simulate unexpected issues",
      icon: <AlertTriangle className="h-4 w-4" />,
      color: "bg-gray-50 border-gray-200",
      action: () => showError("Something unexpected happened while processing your request.")
    }
  ];

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="text-center">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">Error Mascot Demo</h1>
        <p className="text-gray-600">
          Meet our friendly error guides! They help users troubleshoot issues with personality and charm.
        </p>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        {/* Demo buttons */}
        <div className="space-y-4">
          <h2 className="text-xl font-semibold text-gray-800">Try Different Error Types</h2>
          {errorDemos.map((demo, index) => (
            <Card key={index} className={`${demo.color} cursor-pointer hover:shadow-md transition-shadow`}>
              <CardContent className="p-4">
                <Button
                  onClick={demo.action}
                  variant="ghost"
                  className="w-full justify-start h-auto p-0"
                >
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-white rounded-lg">
                      {demo.icon}
                    </div>
                    <div className="text-left">
                      <div className="font-semibold">{demo.title}</div>
                      <div className="text-sm text-gray-600">{demo.description}</div>
                    </div>
                  </div>
                </Button>
              </CardContent>
            </Card>
          ))}

          {errorState.error && (
            <Button 
              onClick={clearError}
              variant="outline"
              className="w-full"
            >
              Clear Error
            </Button>
          )}
        </div>

        {/* Error mascot display */}
        <div className="space-y-4">
          <h2 className="text-xl font-semibold text-gray-800">Error Mascot</h2>
          {errorState.error ? (
            <ErrorMascot
              error={errorState.error}
              errorType={errorState.errorType}
              onRetry={() => {
                console.log("Retry action triggered");
                clearError();
              }}
              onDismiss={clearError}
            />
          ) : (
            <Card className="bg-gray-50 border-gray-200">
              <CardContent className="p-8 text-center">
                <div className="text-6xl mb-4">🦸‍♂️</div>
                <p className="text-gray-600">
                  Click on an error type above to see our helpful mascots in action!
                </p>
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      {/* Features explanation */}
      <Card className="bg-blue-50 border-blue-200">
        <CardHeader>
          <CardTitle className="text-blue-800">Features of Our Error Mascots</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid md:grid-cols-2 gap-4 text-sm">
            <div className="space-y-2">
              <div className="font-semibold text-blue-700">🎭 Multiple Personalities</div>
              <p className="text-blue-600">Cheerful Ollie, Technical Terry, and Helpful Harry each have unique approaches to helping users.</p>
              
              <div className="font-semibold text-blue-700">🔧 Smart Troubleshooting</div>
              <p className="text-blue-600">Context-aware tips based on the specific type of error encountered.</p>
            </div>
            <div className="space-y-2">
              <div className="font-semibold text-blue-700">🎨 Visual Feedback</div>
              <p className="text-blue-600">Animated mascots with color-coded backgrounds for different error types.</p>
              
              <div className="font-semibold text-blue-700">⚡ Quick Actions</div>
              <p className="text-blue-600">One-click retry buttons and easy-to-follow step-by-step guidance.</p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}