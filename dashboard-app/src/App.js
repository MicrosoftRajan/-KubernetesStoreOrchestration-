import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Plus, Trash2, ExternalLink, Loader2, Store } from 'lucide-react';

const API_BASE = 'http://localhost:3001/api';

function App() {
  const [stores, setStores] = useState([]);
  const [newStoreName, setNewStoreName] = useState('');
  const [engine, setEngine] = useState('woocommerce');
  const [loading, setLoading] = useState(false);

  const fetchStores = async () => {
    try {
      const response = await axios.get(`${API_BASE}/stores`);
      setStores(response.data);
    } catch (error) {
      console.error('Error fetching stores:', error);
    }
  };

  useEffect(() => {
    fetchStores();
    const interval = setInterval(fetchStores, 5000);
    return () => clearInterval(interval);
  }, []);

  const createStore = async (e) => {
    e.preventDefault();
    if (!newStoreName) return;
    setLoading(true);
    try {
      await axios.post(`${API_BASE}/stores`, { name: newStoreName, engine });
      setNewStoreName('');
      fetchStores();
    } catch (error) {
      alert('Failed to create store: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const deleteStore = async (id) => {
    if (!window.confirm('Are you sure you want to delete this store?')) return;
    try {
      await axios.delete(`${API_BASE}/stores/${id}`);
      fetchStores();
    } catch (error) {
      alert('Failed to delete store: ' + error.message);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 p-8">
      <div className="max-w-4xl mx-auto">
        <header className="flex justify-between items-center mb-8">
          <h1 className="text-3xl font-bold text-gray-900 flex items-center gap-2">
            <Store className="w-8 h-8 text-blue-600" />
            Store Orchestrator
          </h1>
        </header>

        <section className="bg-white p-6 rounded-lg shadow-sm mb-8">
          <h2 className="text-xl font-semibold mb-4">Create New Store</h2>
          <form onSubmit={createStore} className="flex gap-4">
            <input
              type="text"
              placeholder="Store Name"
              className="flex-1 border rounded px-4 py-2"
              value={newStoreName}
              onChange={(e) => setNewStoreName(e.target.value)}
              disabled={loading}
            />
            <select
              className="border rounded px-4 py-2"
              value={engine}
              onChange={(e) => setEngine(e.target.value)}
              disabled={loading}
            >
              <option value="woocommerce">WooCommerce</option>
              <option value="medusa">MedusaJS (Stub)</option>
            </select>
            <button
              type="submit"
              className="bg-blue-600 text-white px-6 py-2 rounded font-medium flex items-center gap-2 disabled:bg-blue-300"
              disabled={loading || !newStoreName}
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              Create Store
            </button>
          </form>
        </section>

        <section>
          <h2 className="text-xl font-semibold mb-4">Existing Stores</h2>
          <div className="grid gap-4">
            {stores.length === 0 ? (
              <p className="text-gray-500 text-center py-8">No stores yet. Create one above!</p>
            ) : (
              stores.map((store) => (
                <div key={store.id} className="bg-white p-6 rounded-lg shadow-sm flex justify-between items-center">
                  <div>
                    <h3 className="text-lg font-bold">{store.name}</h3>
                    <div className="flex gap-4 text-sm text-gray-500 mt-1">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                        store.status === 'Ready' ? 'bg-green-100 text-green-700' : 
                        store.status === 'Failed' ? 'bg-red-100 text-red-700' : 'bg-blue-100 text-blue-700'
                      }`}>
                        {store.status}
                      </span>
                      <span>Created: {new Date(store.createdAt).toLocaleString()}</span>
                    </div>
                    {store.status === 'Ready' && (
                      <a 
                        href={store.url} 
                        target="_blank" 
                        rel="noreferrer"
                        className="text-blue-600 hover:underline text-sm flex items-center gap-1 mt-2"
                      >
                        {store.url} <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                  <button
                    onClick={() => deleteStore(store.id)}
                    className="p-2 text-gray-400 hover:text-red-600 transition-colors"
                  >
                    <Trash2 className="w-5 h-5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

export default App;
