import React, { useRef, useState } from 'react';
import { X, Download, Upload, FileSpreadsheet, Check, AlertCircle } from 'lucide-react';
import { Activity, Category } from '../types';
import { exportJSONFile, exportToCSV } from '../utils/storage';

interface FileBackupModalProps {
  isOpen: boolean;
  activities: Activity[];
  categories: Category[];
  onClose: () => void;
  onImportData: (importedActivities: Activity[], importedCategories?: Category[]) => void;
}

export const FileBackupModal: React.FC<FileBackupModalProps> = ({
  isOpen,
  activities,
  categories,
  onClose,
  onImportData
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  if (!isOpen) return null;

  const handleDownloadJSON = () => {
    exportJSONFile(activities, categories);
    setSuccessMsg('File JSON scaricato con successo!');
    setTimeout(() => setSuccessMsg(''), 3000);
  };

  const handleDownloadCSV = () => {
    exportToCSV(activities, categories);
    setSuccessMsg('File CSV scaricato con successo!');
    setTimeout(() => setSuccessMsg(''), 3000);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = event => {
      try {
        const text = event.target?.result as string;
        const data = JSON.parse(text);

        if (Array.isArray(data)) {
          // Format was direct array of activities
          onImportData(data);
          setSuccessMsg(`${data.length} attività caricate con successo!`);
          setTimeout(() => onClose(), 1500);
        } else if (data.attivita && Array.isArray(data.attivita)) {
          // Format was full backup with categories
          onImportData(data.attivita, data.categorie);
          setSuccessMsg('Dati e categorie ripristinati con successo!');
          setTimeout(() => onClose(), 1500);
        } else if (data.activities && Array.isArray(data.activities)) {
          // Legacy format
          onImportData(data.activities, data.categories);
          setSuccessMsg('Dati ripristinati con successo!');
          setTimeout(() => onClose(), 1500);
        } else {
          setErrorMsg('Formato file non riconosciuto.');
        }
      } catch (err) {
        setErrorMsg('Errore nella lettura del file JSON.');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in duration-150">
      <div 
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-lg w-full overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <h3 className="font-bold text-slate-800 text-base">
            Salvataggio ed Esportazione Dati
          </h3>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 space-y-4 text-sm text-slate-600">
          {successMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center gap-2 text-xs font-semibold">
              <Check className="w-4 h-4 text-emerald-600" />
              <span>{successMsg}</span>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-center gap-2 text-xs font-semibold">
              <AlertCircle className="w-4 h-4 text-rose-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Option 1: Save JSON file */}
          <div className="p-4 rounded-xl border border-slate-200 hover:border-slate-300 transition-colors bg-slate-50/50">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h4 className="font-bold text-slate-800 text-sm">
                  1. Salva file dati (JSON)
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  Salva sul tuo computer tutte le attività e le tue categorie personalizzate in un file da conservare.
                </p>
              </div>
              <button
                type="button"
                onClick={handleDownloadJSON}
                className="px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold text-xs transition-colors flex items-center gap-1.5 shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Scarica File</span>
              </button>
            </div>
          </div>

          {/* Option 2: Export CSV */}
          <div className="p-4 rounded-xl border border-slate-200 hover:border-slate-300 transition-colors bg-slate-50/50">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h4 className="font-bold text-slate-800 text-sm flex items-center gap-1.5">
                  <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                  2. Esporta in CSV (Excel / Fogli Google)
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  Scarica un foglio di calcolo con giorni, orari, durata in ore, categorie e statistiche generali.
                </p>
              </div>
              <button
                type="button"
                onClick={handleDownloadCSV}
                className="px-3 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-semibold text-xs transition-colors flex items-center gap-1.5 shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Esporta CSV</span>
              </button>
            </div>
          </div>

          {/* Option 3: Restore / Import JSON */}
          <div className="p-4 rounded-xl border border-slate-200 hover:border-slate-300 transition-colors bg-slate-50/50">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h4 className="font-bold text-slate-800 text-sm">
                  3. Carica file salvato in precedenza
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  Ripristina i dati da un file JSON precedentemente salvato.
                </p>
              </div>
              <div>
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileUpload}
                  accept=".json"
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3 py-2 bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 rounded-lg font-semibold text-xs transition-colors flex items-center gap-1.5 shrink-0"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Scegli File</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-3.5 border-t border-slate-100 bg-slate-50 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold rounded-lg transition-colors"
          >
            Chiudi
          </button>
        </div>
      </div>
    </div>
  );
};
