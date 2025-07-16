function App() {
  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-blue-600 text-white shadow-lg">
        <div className="container mx-auto px-4 py-4">
          <h1 className="text-xl font-bold">SUPERTeam - Loading Test</h1>
        </div>
      </header>
      <main className="container mx-auto px-4 py-6">
        <div className="bg-white rounded-lg shadow p-6">
          <h2 className="text-2xl font-bold mb-4">App Loading Test</h2>
          <p className="text-gray-600">If you can see this, the React app is working correctly!</p>
          <div className="mt-4 p-4 bg-green-100 rounded">
            <p className="text-green-800">✅ React is rendering successfully</p>
          </div>
        </div>
      </main>
    </div>
  );
}

export default App;
