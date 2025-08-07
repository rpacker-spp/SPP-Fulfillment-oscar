import React, { useState } from 'react';
import * as XLSX from 'xlsx';

export default function SimpleGeat2go() {
  const [file, setFile] = useState<File | null>(null);
  const [data, setData] = useState<any[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [message, setMessage] = useState('');

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const uploadedFile = event.target.files?.[0];
    if (!uploadedFile) return;

    setFile(uploadedFile);
    setMessage('');
    setIsProcessing(true);

    try {
      const fileExtension = uploadedFile.name.split('.').pop()?.toLowerCase();
      let parsedData: any[] = [];

      if (fileExtension === 'xlsx' || fileExtension === 'xls') {
        // Handle Excel files
        const arrayBuffer = await uploadedFile.arrayBuffer();
        const workbook = XLSX.read(arrayBuffer, { type: 'array' });
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];
        parsedData = XLSX.utils.sheet_to_json(worksheet);
        setMessage(`✓ Excel file processed successfully! Found ${parsedData.length} rows.`);
      } else if (fileExtension === 'csv') {
        // Handle CSV files
        const text = await uploadedFile.text();
        const lines = text.split('\n').filter(line => line.trim());
        if (lines.length > 0) {
          const headers = lines[0].split(',').map(h => h.trim());
          parsedData = lines.slice(1).map(line => {
            const values = line.split(',').map(v => v.trim());
            const obj: any = {};
            headers.forEach((header, index) => {
              obj[header] = values[index] || '';
            });
            return obj;
          });
        }
        setMessage(`✓ CSV file processed successfully! Found ${parsedData.length} rows.`);
      } else {
        setMessage('❌ Unsupported file format. Please upload a CSV or Excel (.xlsx) file.');
        setIsProcessing(false);
        return;
      }

      setData(parsedData);
    } catch (error) {
      console.error('Error processing file:', error);
      setMessage('❌ Error processing file. Please check the file format and try again.');
    }

    setIsProcessing(false);
  };

  return (
    <div className="p-8">
      <div className="mb-4">
        <button
          onClick={() => window.location.href = '/'}
          className="text-blue-600 hover:text-blue-800"
        >
          ← Back to Home
        </button>
      </div>
      
      <h1 className="text-3xl font-bold text-gray-800 mb-6">Geat2go Reconciliation Tool</h1>
      
      <div className="bg-white p-6 rounded-lg shadow-md mb-6">
        <h2 className="text-xl font-semibold mb-4">File Upload</h2>
        
        <div className="mb-4">
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Select CSV or Excel file:
          </label>
          <input
            type="file"
            accept=".csv,.xlsx,.xls"
            onChange={handleFileUpload}
            className="w-full p-2 border border-gray-300 rounded-md"
            disabled={isProcessing}
          />
        </div>

        {isProcessing && (
          <div className="mb-4 p-4 bg-blue-50 border border-blue-200 rounded">
            <p className="text-blue-800">Processing file...</p>
          </div>
        )}

        {message && (
          <div className={`mb-4 p-4 rounded ${
            message.includes('✓') 
              ? 'bg-green-50 border border-green-200 text-green-800' 
              : 'bg-red-50 border border-red-200 text-red-800'
          }`}>
            <p>{message}</p>
          </div>
        )}

        {file && (
          <div className="mb-4 p-4 bg-gray-50 rounded">
            <h3 className="font-semibold mb-2">File Information:</h3>
            <p><strong>Name:</strong> {file.name}</p>
            <p><strong>Size:</strong> {(file.size / 1024).toFixed(2)} KB</p>
            <p><strong>Type:</strong> {file.type || 'Unknown'}</p>
          </div>
        )}
      </div>

      {data.length > 0 && (
        <div className="bg-white p-6 rounded-lg shadow-md">
          <h2 className="text-xl font-semibold mb-4">Data Preview</h2>
          <p className="text-gray-600 mb-4">Showing first 5 rows of {data.length} total rows:</p>
          
          <div className="overflow-x-auto">
            <table className="min-w-full border-collapse border border-gray-300">
              <thead>
                <tr className="bg-gray-50">
                  {Object.keys(data[0] || {}).map((key) => (
                    <th key={key} className="border border-gray-300 px-4 py-2 text-left font-medium">
                      {key}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.slice(0, 5).map((row, index) => (
                  <tr key={index} className={index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
                    {Object.values(row).map((value: any, cellIndex) => (
                      <td key={cellIndex} className="border border-gray-300 px-4 py-2">
                        {String(value)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          
          {data.length > 5 && (
            <p className="text-gray-500 mt-2">... and {data.length - 5} more rows</p>
          )}
        </div>
      )}
    </div>
  );
}