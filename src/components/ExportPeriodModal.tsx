import React, { useState, useMemo } from 'react';
import { 
  X, 
  Archive, 
  FileSpreadsheet, 
  Calendar, 
  Download, 
  CheckCircle2, 
  Clock, 
  FileText, 
  Paperclip, 
  Sparkles,
  ArrowRight,
  Filter
} from 'lucide-react';
import { Activity, Category, DailyLog } from '../types';
import { formatDateISO, getWeekDays, addWeeks, addMonths, parseDateISO, calculateMinutes } from '../utils/dateUtils';
import { generateAndDownloadZip } from '../utils/exportZip';
import { exportToCSV } from '../utils/storage';

interface ExportPeriodModalProps {
  isOpen: boolean;
  onClose: () => void;
  activities: Activity[];
  categories: Category[];
  dailyLogs: Record<string, DailyLog>;
  currentDate?: Date;
}

export const ExportPeriodModal: React.FC<ExportPeriodModalProps> = ({
  isOpen,
  onClose,
  activities,
  categories,
  dailyLogs,
  currentDate = new Date()
}) => {
  // Default range: current week
  const weekDays = useMemo(() => getWeekDays(currentDate), [currentDate]);
  const defaultStart = weekDays[0].date;
  const defaultEnd = weekDays[6].date;

  const [startDate, setStartDate] = useState(defaultStart);
  const [endDate, setEndDate] = useState(defaultEnd);
  const [isExportingZip, setIsExportingZip] = useState(false);

  // Set quick ranges
  const handleSetQuickRange = (rangeType: 'this_week' | 'last_week' | 'this_month' | 'last_month' | 'last_30_days' | 'this_year') => {
    const today = new Date();

    if (rangeType === 'this_week') {
      const days = getWeekDays(today);
      setStartDate(days[0].date);
      setEndDate(days[6].date);
    } else if (rangeType === 'last_week') {
      const days = getWeekDays(addWeeks(today, -1));
      setStartDate(days[0].date);
      setEndDate(days[6].date);
    } else if (rangeType === 'this_month') {
      const y = today.getFullYear();
      const m = today.getMonth();
      const first = new Date(y, m, 1);
      const last = new Date(y, m + 1, 0);
      setStartDate(formatDateISO(first));
      setEndDate(formatDateISO(last));
    } else if (rangeType === 'last_month') {
      const y = today.getFullYear();
      const m = today.getMonth() - 1;
      const first = new Date(y, m, 1);
      const last = new Date(y, m + 1, 0);
      setStartDate(formatDateISO(first));
      setEndDate(formatDateISO(last));
    } else if (rangeType === 'last_30_days') {
      const past = new Date(today);
      past.setDate(past.getDate() - 30);
      setStartDate(formatDateISO(past));
      setEndDate(formatDateISO(today));
    } else if (rangeType === 'this_year') {
      const y = today.getFullYear();
      setStartDate(`${y}-01-01`);
      setEndDate(`${y}-12-31`);
    }
  };

  // Preview metrics for the selected range
  const preview = useMemo(() => {
    if (!startDate || !endDate) {
      return { actsCount: 0, completedCount: 0, totalHours: '0', notesCount: 0, filesCount: 0, totalFileSizeKb: 0 };
    }

    const filteredActs = activities.filter(a => {
      if (!a.date) return false;
      return a.date >= startDate && a.date <= endDate;
    });

    const completed = filteredActs.filter(a => a.status === 'completed').length;
    const totalMins = filteredActs.reduce((sum, a) => {
      const [h1, m1] = a.startTime.split(':').map(Number);
      const [h2, m2] = a.endTime.split(':').map(Number);
      const diff = (h2 * 60 + m2) - (h1 * 60 + m1);
      return sum + (diff > 0 ? diff : 60);
    }, 0);

    const filteredLogs = (Object.values(dailyLogs) as DailyLog[]).filter(l => l.date >= startDate && l.date <= endDate);
    const notesCount = filteredLogs.filter(l => l.note && l.note.trim().length > 0).length;

    let filesCount = 0;
    let totalSizeBytes = 0;
    filteredLogs.forEach(l => {
      if (l.attachments) {
        filesCount += l.attachments.length;
        l.attachments.forEach(att => {
          totalSizeBytes += att.size || 0;
        });
      }
    });

    return {
      actsCount: filteredActs.length,
      completedCount: completed,
      totalHours: (totalMins / 60).toFixed(1),
      notesCount,
      filesCount,
      totalFileSizeKb: Math.round(totalSizeBytes / 1024)
    };
  }, [startDate, endDate, activities, dailyLogs]);

  if (!isOpen) return null;

  const handleDownloadZip = async () => {
    if (!startDate || !endDate) return;
    setIsExportingZip(true);
    try {
      await generateAndDownloadZip({
        startDate,
        endDate,
        activities,
        categories,
        dailyLogs
      });
    } catch (e) {
      console.error('Errore esportazione ZIP:', e);
      alert('Si è verificato un errore durante la creazione dello ZIP.');
    } finally {
      setIsExportingZip(false);
    }
  };

  const handleDownloadCsvOnly = () => {
    if (!startDate || !endDate) return;
    const filteredActs = activities.filter(a => a.date && a.date >= startDate && a.date <= endDate);
    exportToCSV(filteredActs, categories);
  };

  return (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150 overflow-y-auto"
      onClick={onClose}
    >
      <div 
        className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-xl w-full my-auto overflow-hidden flex flex-col max-h-[92vh] animate-in zoom-in-95 duration-150"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-200 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-indigo-600/30 border border-indigo-400/30 flex items-center justify-center text-indigo-300">
              <Archive className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-black tracking-tight text-white">
                Esporta Periodo Personalizzato
              </h3>
              <p className="text-xs text-slate-300">
                Scegli le date e scarica un file compresso (.ZIP) o foglio Excel
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-4 sm:p-6 space-y-5 overflow-y-auto">
          
          {/* Quick Period Presets */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <Filter className="w-3.5 h-3.5 text-blue-600" />
              <span>Scorciatoie Periodo Rapido</span>
            </label>

            <div className="flex items-center gap-1.5 flex-wrap">
              {[
                { id: 'this_week', label: 'Questa Settimana' },
                { id: 'last_week', label: 'Settimana Scorsa' },
                { id: 'this_month', label: 'Questo Mese' },
                { id: 'last_month', label: 'Mese Scorso' },
                { id: 'last_30_days', label: 'Ultimi 30 Giorni' },
                { id: 'this_year', label: 'Tutto l\'Anno' },
              ].map(p => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleSetQuickRange(p.id as any)}
                  className="px-2.5 py-1.5 rounded-xl text-xs font-bold border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 hover:border-slate-300 transition-colors shadow-2xs"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {/* Date Range Inputs */}
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
            <span className="text-xs font-bold text-slate-800 uppercase tracking-wider block">
              Seleziona Intervallo Date
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Da (Giorno Inizio):
                </label>
                <input
                  type="date"
                  value={startDate}
                  onChange={e => setStartDate(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-2xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  A (Giorno Fine):
                </label>
                <input
                  type="date"
                  value={endDate}
                  onChange={e => setEndDate(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-2xs"
                />
              </div>
            </div>
          </div>

          {/* Live Preview Box */}
          <div className="bg-indigo-50/60 border border-indigo-200/80 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-indigo-950 uppercase tracking-wider flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                <span>Contenuti Trovati nel Periodo Selezionato</span>
              </span>
              <span className="font-mono text-indigo-700 font-bold">
                {startDate} → {endDate}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
              <div className="bg-white p-2.5 rounded-xl border border-indigo-100 shadow-2xs">
                <div className="text-lg font-black text-slate-900">{preview.actsCount}</div>
                <div className="text-[10px] font-semibold text-slate-500 uppercase mt-0.5">Attività ({preview.totalHours}h)</div>
              </div>

              <div className="bg-white p-2.5 rounded-xl border border-indigo-100 shadow-2xs">
                <div className="text-lg font-black text-emerald-600">{preview.completedCount}</div>
                <div className="text-[10px] font-semibold text-slate-500 uppercase mt-0.5">Completate</div>
              </div>

              <div className="bg-white p-2.5 rounded-xl border border-indigo-100 shadow-2xs">
                <div className="text-lg font-black text-blue-600">{preview.notesCount}</div>
                <div className="text-[10px] font-semibold text-slate-500 uppercase mt-0.5">Note Giornaliere</div>
              </div>

              <div className="bg-white p-2.5 rounded-xl border border-indigo-100 shadow-2xs">
                <div className="text-lg font-black text-purple-600">{preview.filesCount}</div>
                <div className="text-[10px] font-semibold text-slate-500 uppercase mt-0.5">File & Allegati</div>
              </div>
            </div>

            <p className="text-[11px] text-indigo-900/80 leading-relaxed">
              📁 <strong>Organizzazione in cartelle giornaliere:</strong> Il file ZIP suddivide tutti i contenuti in <strong>cartelle separate per ogni giorno</strong> (es. <code className="bg-white/80 px-1 py-0.5 rounded font-mono text-[10px]">2026-10-26_lunedi/</code>), contenenti i rispettivi file/grafici di sonno e stress, la nota del diario e le attività. Alla radice troverai anche <strong>attivita_calendario.csv</strong> (Excel), <strong>diario_completo_periodo.md</strong> e <strong>riepilogo_periodo.txt</strong>.
            </p>
          </div>

          {/* Export Action Buttons */}
          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              disabled={isExportingZip}
              onClick={handleDownloadZip}
              className="w-full py-3.5 px-4 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-2xl text-xs sm:text-sm font-bold transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer"
            >
              <Archive className="w-4 h-4" />
              <span>{isExportingZip ? 'Creazione file ZIP in corso...' : 'Scarica Pacchetto (.ZIP con Cartelle Giornaliere)'}</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadCsvOnly}
              className="w-full py-2.5 px-4 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-2xl text-xs font-bold transition-colors flex items-center justify-center gap-2 shadow-2xs"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
              <span>Esporta solo Foglio di Calcolo CSV (Excel)</span>
            </button>
          </div>

        </div>

        {/* Footer */}
        <div className="p-3 bg-slate-50 border-t border-slate-200 text-center">
          <button
            type="button"
            onClick={onClose}
            className="text-xs font-semibold text-slate-500 hover:text-slate-800"
          >
            Chiudi finestra
          </button>
        </div>

      </div>
    </div>
  );
};
