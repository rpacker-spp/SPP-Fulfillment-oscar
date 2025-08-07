import React from 'react';
import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";

// Import simplified pages that work
import SimpleGeat2go from "@/pages/simple-geat2go";
import SimpleLanding from "@/pages/simple-landing";
import SimpleLogin from "@/pages/simple-login";

// Simple router component
function Router() {
  return (
    <Switch>
      <Route path="/login" component={SimpleLogin} />
      <Route path="/admin/geat2go-reconciliation" component={SimpleGeat2go} />
      <Route path="/" component={SimpleLanding} />
      <Route path="*">
        <div className="max-w-2xl mx-auto p-6 text-center">
          <h1 className="text-2xl font-bold text-gray-800 mb-4">Page Not Found</h1>
          <p className="text-gray-600 mb-4">The page you're looking for doesn't exist or is temporarily unavailable.</p>
          <div className="space-x-4">
            <a href="/" className="text-blue-600 hover:text-blue-800">Go Home</a>
            <a href="/admin/geat2go-reconciliation" className="text-blue-600 hover:text-blue-800">Geat2go Tool</a>
          </div>
        </div>
      </Route>
    </Switch>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <div className="min-h-screen bg-gray-50">
        {/* Simple navigation bar */}
        <nav className="bg-blue-600 text-white p-4 shadow-md">
          <div className="flex items-center justify-between max-w-6xl mx-auto">
            <h1 className="text-xl font-bold">OSCAR</h1>
            <div className="flex space-x-4">
              <a href="/" className="hover:text-blue-200">Home</a>
              <a href="/admin/geat2go-reconciliation" className="hover:text-blue-200 bg-green-600 px-2 py-1 rounded">Excel Tool</a>
              <a href="/login" className="hover:text-blue-200">Login</a>
            </div>
          </div>
        </nav>
        
        <main className="max-w-6xl mx-auto pt-4">
          <Router />
        </main>
      </div>
    </QueryClientProvider>
  );
}