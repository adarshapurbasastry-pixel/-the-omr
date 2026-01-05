import React, { useEffect, useState } from 'react';
import { Notebook } from '../types';
import { dbService } from '../services/db';
import { Plus, Book, Trash2, Edit2, Search } from 'lucide-react';

interface Props {
  onSelectNotebook: (notebook: Notebook) => void;
}

const Notebooks: React.FC<Props> = ({ onSelectNotebook }) => {
  const [notebooks, setNotebooks] = useState<Notebook[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    loadNotebooks();
  }, []);

  const loadNotebooks = async () => {
    try {
      const data = await dbService.getAllNotebooks();
      setNotebooks(data.sort((a, b) => b.createdAt - a.createdAt));
    } catch (err) {
      console.error("Failed to load notebooks", err);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;

    const notebook: Notebook = {
      id: crypto.randomUUID(),
      name: newName,
      createdAt: Date.now(),
      pageCount: 0,
    };

    await dbService.saveNotebook(notebook);
    setNotebooks([notebook, ...notebooks]);
    setNewName('');
    setShowCreate(false);
  };

  const handleDelete = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (confirm("Delete this notebook and all its answer keys? This cannot be undone.")) {
      await dbService.deleteNotebook(id);
      setNotebooks(notebooks.filter(n => n.id !== id));
    }
  };

  const filteredNotebooks = notebooks.filter(n => 
    n.name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="flex flex-col h-full bg-slate-50">
      {/* Header */}
      <div className="px-6 py-8 bg-white border-b shadow-sm">
        <div className="flex justify-between items-center mb-6">
            <h1 className="text-3xl font-extrabold text-slate-800 tracking-tight">My Library</h1>
            <button 
                onClick={() => setShowCreate(true)}
                className="bg-primary text-white p-3 rounded-full shadow-lg shadow-primary/30 hover:bg-primary/90 active:scale-95 transition-all"
            >
                <Plus size={24} />
            </button>
        </div>

        {/* Search */}
        <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={20} />
            <input 
                type="text"
                placeholder="Search notebooks..." 
                className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:ring-2 focus:ring-primary focus:outline-none transition-all"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
            />
        </div>
      </div>

      {/* Create Modal Overlay */}
      {showCreate && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white rounded-2xl w-full max-w-sm p-6 shadow-2xl scale-100 animate-in zoom-in-95 duration-200">
            <h3 className="text-xl font-bold mb-4">New Notebook</h3>
            <form onSubmit={handleCreate}>
              <input
                autoFocus
                type="text"
                placeholder="Enter subject name (e.g. Physics)"
                className="w-full px-4 py-3 rounded-lg border border-slate-300 mb-4 focus:ring-2 focus:ring-primary focus:border-transparent outline-none"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
              />
              <div className="flex gap-3 justify-end">
                <button 
                  type="button" 
                  onClick={() => setShowCreate(false)}
                  className="px-4 py-2 text-slate-600 font-medium hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button 
                  type="submit" 
                  className="px-6 py-2 bg-primary text-white font-medium rounded-lg hover:bg-primary/90 shadow-md shadow-primary/20"
                >
                  Create
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Grid */}
      <div className="flex-1 overflow-y-auto p-6">
        {notebooks.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-64 text-slate-400 text-center">
                <div className="w-20 h-20 bg-slate-100 rounded-full flex items-center justify-center mb-4">
                    <Book size={32} className="opacity-50"/>
                </div>
                <p className="text-lg font-medium text-slate-500">No notebooks yet</p>
                <p className="text-sm mt-1">Tap the + button to create your first one.</p>
            </div>
        ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filteredNotebooks.map(notebook => (
                <div 
                key={notebook.id}
                onClick={() => onSelectNotebook(notebook)}
                className="group relative bg-white p-5 rounded-2xl border border-slate-100 shadow-sm hover:shadow-lg hover:border-primary/20 hover:-translate-y-1 transition-all duration-300 cursor-pointer"
                >
                <div className="flex items-start justify-between">
                    <div className="p-3 bg-indigo-50 rounded-xl text-primary mb-4 group-hover:bg-primary group-hover:text-white transition-colors">
                        <Book size={24} />
                    </div>
                    <button
                        onClick={(e) => handleDelete(notebook.id, e)}
                        className="p-2 text-slate-300 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors opacity-0 group-hover:opacity-100"
                    >
                        <Trash2 size={18} />
                    </button>
                </div>
                
                <h3 className="font-bold text-xl text-slate-800 mb-1">{notebook.name}</h3>
                <p className="text-slate-500 text-sm">{notebook.pageCount} items</p>
                <p className="text-xs text-slate-300 mt-4 font-medium">
                    Created {new Date(notebook.createdAt).toLocaleDateString()}
                </p>
                </div>
            ))}
            </div>
        )}
      </div>
    </div>
  );
};

export default Notebooks;