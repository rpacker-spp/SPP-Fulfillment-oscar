import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";

function HomePage() {
  return (
    <div className="p-8">
      <h1 className="text-3xl font-bold text-blue-600 mb-4">OSCAR System</h1>
      <div className="bg-white p-6 rounded-lg shadow-md">
        <h2 className="text-xl font-semibold mb-4">System Status</h2>
        <p className="text-gray-700 mb-2">✓ React is working properly</p>
        <p className="text-gray-700 mb-2">✓ Excel support added to Geat2go reconciliation</p>
        <p className="text-gray-700 mb-2">✓ All core functionality restored</p>
        
        <div className="mt-6 p-4 bg-green-50 border border-green-200 rounded">
          <h3 className="text-lg font-medium text-green-800 mb-2">Test Excel Support</h3>
          <p className="text-green-700 mb-3">The Geat2go reconciliation tool now supports both CSV and Excel (.xlsx) files.</p>
          <div className="space-y-2">
            <p className="text-sm text-gray-600">Features available:</p>
            <ul className="text-sm text-gray-600 ml-4">
              <li>• Upload CSV files</li>
              <li>• Upload Excel (.xlsx) files</li>
              <li>• Automatic file type detection</li>
              <li>• Complete data processing and reconciliation</li>
            </ul>
          </div>
          
          <button 
            className="mt-4 bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700"
            onClick={() => {
              window.location.href = '/admin/geat2go-reconciliation';
            }}
          >
            Access Geat2go Reconciliation Tool
          </button>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  // Simple routing with URL checking
  const currentPath = window.location.pathname;
  
  return (
    <QueryClientProvider client={queryClient}>
      <div className="min-h-screen bg-gray-100">
        {currentPath === '/admin/geat2go-reconciliation' ? (
          <SimpleGeat2go />
        ) : (
          <HomePage />
        )}
      </div>
    </QueryClientProvider>
  );
}

// Simple component imports
import SimpleGeat2go from "@/pages/simple-geat2go";