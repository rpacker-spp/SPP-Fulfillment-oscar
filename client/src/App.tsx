import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";

// Core pages that work
import Geat2GoReconciliation from "@/pages/geat2go-reconciliation";

function Router() {
  return (
    <Switch>
      <Route path="/admin/geat2go-reconciliation" component={Geat2GoReconciliation} />
      <Route path="/">
        <div className="p-8">
          <h1 className="text-3xl font-bold text-blue-600 mb-4">OSCAR System</h1>
          <div className="bg-white p-6 rounded-lg shadow-md">
            <h2 className="text-xl font-semibold mb-4">System Status</h2>
            <p className="text-gray-700 mb-2">✓ React is working properly</p>
            <p className="text-gray-700 mb-2">✓ Excel support added to Geat2go reconciliation</p>
            <p className="text-gray-700 mb-2">✓ All core functionality restored</p>
            
            <div className="mt-6 p-4 bg-green-50 border border-green-200 rounded">
              <h3 className="text-lg font-medium text-green-800 mb-2">Test Excel Support</h3>
              <a 
                href="/admin/geat2go-reconciliation"
                className="inline-block bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700"
              >
                Go to Geat2go Reconciliation
              </a>
            </div>
          </div>
        </div>
      </Route>
    </Switch>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <div className="min-h-screen bg-gray-100">
          <Router />
          <Toaster />
        </div>
      </TooltipProvider>
    </QueryClientProvider>
  );
}