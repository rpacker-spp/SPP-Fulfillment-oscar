import React from 'react';

export default function SimpleDashboard() {
  return (
    <div className="max-w-6xl mx-auto p-6">
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-800 mb-2">OSCAR Dashboard</h1>
        <p className="text-gray-600">Welcome to the Order Fulfillment Management System</p>
      </div>
      
      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6 mb-8">
        <div className="bg-white p-6 rounded-lg shadow-md border-l-4 border-blue-500">
          <h3 className="text-lg font-semibold text-gray-800 mb-2">Excel Processing</h3>
          <p className="text-gray-600 mb-4">Upload and process CSV and Excel files for reconciliation</p>
          <a 
            href="/admin/geat2go-reconciliation"
            className="inline-block bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700"
          >
            Access Geat2go Tool
          </a>
        </div>
        
        <div className="bg-white p-6 rounded-lg shadow-md border-l-4 border-green-500">
          <h3 className="text-lg font-semibold text-gray-800 mb-2">Order Search</h3>
          <p className="text-gray-600 mb-4">Search and manage BigCommerce orders</p>
          <a 
            href="/search"
            className="inline-block bg-green-600 text-white px-4 py-2 rounded hover:bg-green-700"
          >
            Search Orders
          </a>
        </div>
        
        <div className="bg-white p-6 rounded-lg shadow-md border-l-4 border-purple-500">
          <h3 className="text-lg font-semibold text-gray-800 mb-2">Product Lookup</h3>
          <p className="text-gray-600 mb-4">Find product information and inventory</p>
          <a 
            href="/products"
            className="inline-block bg-purple-600 text-white px-4 py-2 rounded hover:bg-purple-700"
          >
            Lookup Products
          </a>
        </div>
      </div>
      
      <div className="bg-green-50 border border-green-200 rounded-lg p-6">
        <h2 className="text-xl font-semibold text-green-800 mb-3">Recent Updates</h2>
        <div className="space-y-2">
          <div className="flex items-center">
            <span className="text-green-600 mr-2">✅</span>
            <span className="text-green-700">Excel (.xlsx) file support added to Geat2go reconciliation tool</span>
          </div>
          <div className="flex items-center">
            <span className="text-green-600 mr-2">✅</span>
            <span className="text-green-700">React hook violations resolved - stable application</span>
          </div>
          <div className="flex items-center">
            <span className="text-green-600 mr-2">✅</span>
            <span className="text-green-700">Performance optimizations completed</span>
          </div>
          <div className="flex items-center">
            <span className="text-green-600 mr-2">✅</span>
            <span className="text-green-700">CSV and Excel processing fully functional</span>
          </div>
        </div>
      </div>
    </div>
  );
}