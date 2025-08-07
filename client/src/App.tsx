import React from 'react';

export default function App() {
  return (
    <div className="min-h-screen bg-gray-100 p-8">
      <h1 className="text-3xl font-bold mb-4">OSCAR - System Status</h1>
      <div className="bg-white p-6 rounded-lg shadow">
        <h2 className="text-xl font-semibold mb-2">System Information</h2>
        <p className="text-gray-600">React application is running successfully.</p>
        <p className="text-gray-600 mt-2">Excel support has been added to Geat2go reconciliation.</p>
        <p className="text-gray-600 mt-2">All core functionality is available.</p>
        
        <div className="mt-6 p-4 bg-blue-50 border border-blue-200 rounded">
          <h3 className="text-lg font-medium text-blue-800">Quick Access</h3>
          <div className="mt-2 space-y-1">
            <a href="/login" className="block text-blue-600 hover:text-blue-800">Login</a>
            <a href="/admin/geat2go-reconciliation" className="block text-blue-600 hover:text-blue-800">Geat2go Reconciliation (Excel Support)</a>
          </div>
        </div>
      </div>
    </div>
  );
}