import React from 'react';
import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";

// Import pages
import SimpleGeat2go from "@/pages/simple-geat2go";
import Landing from "@/pages/landing";
import Login from "@/pages/login";
import Home from "@/pages/home";
import Dashboard from "@/pages/dashboard";
import OrderSearch from "@/pages/order-search";
import ProductLookup from "@/pages/product-lookup";
import NotFound from "@/pages/not-found";

// Simple router component
function Router() {
  return (
    <Switch>
      <Route path="/login" component={Login} />
      <Route path="/dashboard" component={Dashboard} />
      <Route path="/search" component={OrderSearch} />
      <Route path="/product-lookup" component={ProductLookup} />
      <Route path="/admin/geat2go-reconciliation" component={SimpleGeat2go} />
      <Route path="/" component={Landing} />
      <Route component={NotFound} />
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
              <a href="/dashboard" className="hover:text-blue-200">Dashboard</a>
              <a href="/search" className="hover:text-blue-200">Search</a>
              <a href="/product-lookup" className="hover:text-blue-200">Products</a>
              <a href="/admin/geat2go-reconciliation" className="hover:text-blue-200">Geat2go</a>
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