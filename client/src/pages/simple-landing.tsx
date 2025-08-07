import React from 'react';

export default function SimpleLanding() {
  return (
    <div className="max-w-4xl mx-auto p-6">
      <div className="text-center mb-8">
        <h1 className="text-4xl font-bold text-blue-600 mb-4">OSCAR</h1>
        <p className="text-xl text-gray-600">Order Fulfillment Management System</p>
      </div>
      
      <div className="grid md:grid-cols-2 gap-6 mb-8">
        <div className="bg-white p-6 rounded-lg shadow-md">
          <h2 className="text-2xl font-semibold mb-4">System Features</h2>
          <ul className="space-y-2 text-gray-700">
            <li>• Order search and fulfillment tracking</li>
            <li>• Barcode scanning for product verification</li>
            <li>• BigCommerce API integration</li>
            <li>• Progressive Web App (PWA) support</li>
            <li>• Excel and CSV file processing</li>
          </ul>
        </div>
        
        <div className="bg-white p-6 rounded-lg shadow-md">
          <h2 className="text-2xl font-semibold mb-4">Recent Updates</h2>
          <ul className="space-y-2 text-gray-700">
            <li>• ✅ Excel support added to Geat2go reconciliation</li>
            <li>• ✅ React hook issues resolved</li>
            <li>• ✅ Stable routing system implemented</li>
            <li>• ✅ Performance optimizations completed</li>
          </ul>
        </div>
      </div>
      
      <div className="bg-green-50 border border-green-200 rounded-lg p-6 mb-6">
        <h3 className="text-lg font-semibold text-green-800 mb-3">Test Excel Functionality</h3>
        <p className="text-green-700 mb-4">
          The Geat2go reconciliation tool now supports both CSV and Excel (.xlsx) file uploads 
          with automatic file type detection and complete data processing.
        </p>
        <a 
          href="/admin/geat2go-reconciliation"
          className="inline-block bg-green-600 text-white px-4 py-2 rounded hover:bg-green-700"
        >
          Access Geat2go Reconciliation Tool
        </a>
      </div>
      
      <div className="text-center">
        <a 
          href="/login"
          className="inline-block bg-blue-600 text-white px-6 py-3 rounded-lg hover:bg-blue-700 text-lg"
        >
          Login to OSCAR
        </a>
      </div>
    </div>
  );
}