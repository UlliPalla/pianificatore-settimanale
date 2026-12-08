import React, { useState } from 'react';
import { X, Plus, Trash2, Check, Tag } from 'lucide-react';
import { Category } from '../types';
import { PRESET_COLORS } from '../data/initialData';

interface CategoryManagerModalProps {
  isOpen: boolean;
  categories: Category[];
  onClose: () => void;
  onSaveCategories: (categories: Category[]) => void;
  onDeleteCategory?: (id: string) => void;
}

export const CategoryManagerModal: React.FC<CategoryManagerModalProps> = ({
  isOpen,
  categories,
  onClose,
  onSaveCategories,
  onDeleteCategory
}) => {
  const [newCatName, setNewCatName] = useState('');
  const [selectedColor, setSelectedColor] = useState(PRESET_COLORS[0]);
  const [error, setError] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleAddCategory = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newCatName.trim();
    if (!trimmed) {
      setError('Inserisci un nome per la categoria');
      return;
    }

    if (categories.some(c => c.name.toLowerCase() === trimmed.toLowerCase())) {
      setError('Questa categoria esiste già');
      return;
    }

    const newCat: Category = {
      id: `cat-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      name: trimmed,
      color: selectedColor
    };

    onSaveCategories([...categories, newCat]);
    setNewCatName('');
    setError('');
  };

  const handleDeleteCategory = (id: string) => {
    if (categories.length <= 1) {
      setError('Devi mantenere almeno una categoria.');
      return;
    }
    if (onDeleteCategory) {
      onDeleteCategory(id);
    } else {
      onSaveCategories(categories.filter(c => c.id !== id));
    }
    setConfirmDeleteId(null);
    setError('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in duration-150">
      <div 
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Tag className="w-5 h-5 text-slate-700" />
            <h3 className="font-bold text-slate-800 text-base">
              Gestione Categorie
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-4 space-y-4 max-h-[70vh] overflow-y-auto">
          {/* Add Category Form */}
          <form onSubmit={handleAddCategory} className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-3">
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
              Crea nuova categoria
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={newCatName}
                onChange={e => {
                  setNewCatName(e.target.value);
                  setError('');
                }}
                placeholder="Es. Palestra, Lettura, Riunioni..."
                className="flex-1 bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
              <button
                type="submit"
                className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-sm font-semibold transition-colors flex items-center gap-1 shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Aggiungi</span>
              </button>
            </div>

            {error && <p className="text-xs text-rose-600 font-medium">{error}</p>}

            {/* Color choices */}
            <div>
              <span className="text-xs text-slate-500 block mb-1.5 font-medium">Scegli colore:</span>
              <div className="flex items-center gap-1.5 flex-wrap">
                {PRESET_COLORS.map(color => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => setSelectedColor(color)}
                    className={`w-6 h-6 rounded-full transition-transform flex items-center justify-center ${
                      selectedColor === color ? 'ring-2 ring-offset-2 ring-slate-800 scale-110' : 'hover:scale-105'
                    }`}
                    style={{ backgroundColor: color }}
                  >
                    {selectedColor === color && <Check className="w-3.5 h-3.5 text-white stroke-[3]" />}
                  </button>
                ))}
              </div>
            </div>
          </form>

          {/* Current Categories List */}
          <div>
            <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-2">
              Le tue categorie ({categories.length})
            </label>
            <div className="space-y-1.5">
              {categories.map(cat => (
                <div
                  key={cat.id}
                  className="flex items-center justify-between px-3 py-2.5 bg-slate-50 hover:bg-slate-100 rounded-xl border border-slate-200 transition-colors"
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className="w-4 h-4 rounded-full shrink-0"
                      style={{ backgroundColor: cat.color }}
                    />
                    <span className="font-semibold text-slate-800 text-sm">
                      {cat.name}
                    </span>
                  </div>

                  {confirmDeleteId === cat.id ? (
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-bold text-rose-700">Eliminare?</span>
                      <button
                        type="button"
                        onClick={() => handleDeleteCategory(cat.id)}
                        className="text-[11px] font-bold text-white bg-rose-600 hover:bg-rose-700 px-2 py-1 rounded-md transition-colors shadow-xs"
                      >
                        Sì
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="text-[11px] font-medium text-slate-600 hover:text-slate-800 px-2 py-1 rounded-md hover:bg-slate-200 transition-colors"
                      >
                        No
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        if (categories.length <= 1) {
                          setError('Devi mantenere almeno una categoria.');
                          return;
                        }
                        setConfirmDeleteId(cat.id);
                        setError('');
                      }}
                      className="text-slate-400 hover:text-rose-600 p-1.5 rounded-lg hover:bg-rose-50 transition-colors"
                      title="Elimina categoria"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-3.5 border-t border-slate-100 bg-slate-50 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold rounded-lg transition-colors"
          >
            Fatto
          </button>
        </div>
      </div>
    </div>
  );
};
