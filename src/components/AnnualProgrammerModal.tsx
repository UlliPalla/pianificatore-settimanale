import React, { useState } from 'react';
import { 
  X, 
  Calendar, 
  Sparkles, 
  Copy, 
  Repeat, 
  Check, 
  Clock, 
  ArrowRight,
  ShieldCheck,
  AlertCircle
} from 'lucide-react';
import { Activity, Category, DayKey } from '../types';
import { DAYS_INFO } from '../data/initialData';
import { 
  getWeekDays, 
  addWeeks, 
  formatDateISO, 
  parseDateISO, 
  JS_DAY_TO_KEY,
  ITALIAN_MONTHS
} from '../utils/dateUtils';

interface AnnualProgrammerModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentDate: Date;
  currentActivities: Activity[];
  categories: Category[];
  onBatchSaveActivities: (activitiesToAdd: Activity[]) => Promise<void>;
}

export const AnnualProgrammerModal: React.FC<AnnualProgrammerModalProps> = ({
  isOpen,
  onClose,
  currentDate,
  currentActivities,
  categories,
  onBatchSaveActivities
}) => {
  const [activeTab, setActiveTab] = useState<'cloneWeek' | 'recurringSeries'>('cloneWeek');
  
  // Clone Week State
  const [weeksToClone, setWeeksToClone] = useState<number>(12); // e.g. 12 weeks, or rest of year
  const [isCloning, setIsCloning] = useState(false);
  const [cloneSuccessMessage, setCloneSuccessMessage] = useState('');

  // Recurring Series State
  const [seriesTitle, setSeriesTitle] = useState('');
  const [seriesDay, setSeriesDay] = useState<DayKey>('lun');
  const [seriesStartTime, setSeriesStartTime] = useState('09:00');
  const [seriesEndTime, setSeriesEndTime] = useState('10:00');
  const [seriesCategoryId, setSeriesCategoryId] = useState(categories[0]?.id || 'cat-generale');
  const [seriesWeeksCount, setSeriesWeeksCount] = useState<number>(52);
  const [isCreatingSeries, setIsCreatingSeries] = useState(false);
  const [seriesSuccessMessage, setSeriesSuccessMessage] = useState('');

  if (!isOpen) return null;

  const currentYear = currentDate.getFullYear();
  const currentWeekDays = getWeekDays(currentDate);
  const weekStartISO = currentWeekDays[0].date;
  const weekEndISO = currentWeekDays[6].date;

  // Activities present in the current week
  const weekActivities = currentActivities.filter(a => {
    if (a.date) {
      return a.date >= weekStartISO && a.date <= weekEndISO;
    }
    return true; // legacy week activities
  });

  // Handle cloning the current week's schedule across future weeks
  const handleCloneWeek = async () => {
    if (weekActivities.length === 0) return;
    setIsCloning(true);
    setCloneSuccessMessage('');

    try {
      const newActivities: Activity[] = [];
      const mondayCurrent = parseDateISO(weekStartISO);

      for (let weekOffset = 1; weekOffset <= weeksToClone; weekOffset++) {
        const targetMonday = addWeeks(mondayCurrent, weekOffset);
        const targetWeekDays = getWeekDays(targetMonday);
        const dayKeyToDateMap = new Map(targetWeekDays.map(d => [d.key, d.date]));

        weekActivities.forEach(act => {
          const targetDate = dayKeyToDateMap.get(act.day) || formatDateISO(targetMonday);
          newActivities.push({
            id: `act-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
            title: act.title,
            date: targetDate,
            day: act.day,
            startTime: act.startTime,
            endTime: act.endTime,
            categoryId: act.categoryId,
            status: 'planned',
            notes: act.notes || '',
            recurring: true
          });
        });
      }

      await onBatchSaveActivities(newActivities);
      setCloneSuccessMessage(`Salvate con successo ${newActivities.length} attività per le prossime ${weeksToClone} settimane!`);
      setTimeout(() => {
        setIsCloning(false);
      }, 1200);
    } catch (e) {
      console.error(e);
      setIsCloning(false);
    }
  };

  // Handle creating an annual recurring event (e.g. weekly gym or meeting)
  const handleCreateRecurringSeries = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!seriesTitle.trim()) return;

    setIsCreatingSeries(true);
    setSeriesSuccessMessage('');

    try {
      const newActivities: Activity[] = [];
      const mondayCurrent = parseDateISO(weekStartISO);
      const dayOffsetMap: Record<DayKey, number> = { lun: 0, mar: 1, mer: 2, gio: 3, ven: 4, sab: 5, dom: 6 };
      const dayOffset = dayOffsetMap[seriesDay] ?? 0;

      for (let w = 0; w < seriesWeeksCount; w++) {
        const baseMon = addWeeks(mondayCurrent, w);
        const targetDate = new Date(baseMon.getFullYear(), baseMon.getMonth(), baseMon.getDate() + dayOffset, 12, 0, 0);
        const dateISO = formatDateISO(targetDate);

        newActivities.push({
          id: `act-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
          title: seriesTitle.trim(),
          date: dateISO,
          day: seriesDay,
          startTime: seriesStartTime,
          endTime: seriesEndTime,
          categoryId: seriesCategoryId,
          status: 'planned',
          notes: 'Programmazione annuale',
          recurring: true
        });
      }

      await onBatchSaveActivities(newActivities);
      setSeriesSuccessMessage(`Programmate con successo ${newActivities.length} sessioni di "${seriesTitle}" per tutto l'anno!`);
      setSeriesTitle('');
      setTimeout(() => {
        setIsCreatingSeries(false);
      }, 1200);
    } catch (e) {
      console.error(e);
      setIsCreatingSeries(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 backdrop-blur-sm animate-in fade-in duration-150 overflow-y-auto">
      <div 
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-lg w-full overflow-hidden my-auto"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-xs">
              <Sparkles className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <h3 className="font-extrabold text-slate-900 text-base">
                Programmatore Annuale
              </h3>
              <p className="text-xs text-slate-500 font-medium">
                Pianifica e memorizza attività per tutto il {currentYear}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Switcher */}
        <div className="flex border-b border-slate-200 bg-slate-50 p-1">
          <button
            onClick={() => setActiveTab('cloneWeek')}
            className={`flex-1 py-2 text-xs font-bold rounded-xl transition-all flex items-center justify-center gap-1.5 ${
              activeTab === 'cloneWeek'
                ? 'bg-white text-slate-900 shadow-2xs border border-slate-200'
                : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            <Copy className="w-3.5 h-3.5 text-blue-600" />
            <span>Clona Settimana sull'Anno</span>
          </button>

          <button
            onClick={() => setActiveTab('recurringSeries')}
            className={`flex-1 py-2 text-xs font-bold rounded-xl transition-all flex items-center justify-center gap-1.5 ${
              activeTab === 'recurringSeries'
                ? 'bg-white text-slate-900 shadow-2xs border border-slate-200'
                : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            <Repeat className="w-3.5 h-3.5 text-amber-600" />
            <span>Attività Ricorrente Annuale</span>
          </button>
        </div>

        {/* Tab 1: Clone Week to Future Weeks */}
        {activeTab === 'cloneWeek' && (
          <div className="p-5 space-y-4">
            <div className="bg-blue-50/50 border border-blue-200/80 rounded-xl p-3.5 text-xs text-blue-900 space-y-1">
              <div className="font-bold flex items-center gap-1.5 text-blue-950">
                <Calendar className="w-4 h-4 text-blue-600" />
                <span>Settimana di riferimento: {currentWeekDays[0].dayNumber} {currentWeekDays[0].monthShort} - {currentWeekDays[6].dayNumber} {currentWeekDays[6].monthShort} {currentYear}</span>
              </div>
              <p className="text-blue-800/90 leading-relaxed">
                Questa settimana contiene <strong>{weekActivities.length} attività</strong>. Puoi clonarle e ripeterle automaticamente sulle settimane successive per programmare l'intero anno in un clic!
              </p>
            </div>

            {cloneSuccessMessage && (
              <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 p-3 rounded-xl text-xs font-semibold flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{cloneSuccessMessage}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                Per quanto tempo vuoi ripetere la settimana?
              </label>

              <div className="grid grid-cols-3 gap-2">
                {[
                  { weeks: 4, label: '1 Mese (4 sett.)' },
                  { weeks: 12, label: '3 Mesi (12 sett.)' },
                  { weeks: 52, label: 'Tutto l\'Anno (52 sett.)' },
                ].map(opt => (
                  <button
                    key={opt.weeks}
                    type="button"
                    onClick={() => setWeeksToClone(opt.weeks)}
                    className={`py-2 px-2 rounded-xl text-xs font-bold border transition-all text-center ${
                      weeksToClone === opt.weeks
                        ? 'border-blue-600 bg-blue-50 text-blue-900 ring-2 ring-blue-600/30'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
              <span className="text-xs text-slate-500 font-medium">
                Verranno create ~{weekActivities.length * weeksToClone} attività
              </span>

              <button
                type="button"
                disabled={isCloning || weekActivities.length === 0}
                onClick={handleCloneWeek}
                className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl shadow-xs transition-colors flex items-center gap-1.5"
              >
                {isCloning ? (
                  <span>Salvataggio...</span>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    <span>Clona per {weeksToClone} settimane</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {/* Tab 2: Program Recurring Series */}
        {activeTab === 'recurringSeries' && (
          <form onSubmit={handleCreateRecurringSeries} className="p-5 space-y-4">
            {seriesSuccessMessage && (
              <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 p-3 rounded-xl text-xs font-semibold flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{seriesSuccessMessage}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Nome Attività Ricorrente
              </label>
              <input
                type="text"
                value={seriesTitle}
                onChange={e => setSeriesTitle(e.target.value)}
                placeholder="Es. Palestra / Corsa / Riunione Direttivo..."
                required
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Giorno della settimana
              </label>
              <div className="grid grid-cols-7 gap-1">
                {DAYS_INFO.map(d => (
                  <button
                    key={d.key}
                    type="button"
                    onClick={() => setSeriesDay(d.key)}
                    className={`py-1.5 rounded-lg text-xs font-bold transition-colors ${
                      seriesDay === d.key
                        ? 'bg-slate-900 text-white shadow-2xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {d.short}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Ora Inizio
                </label>
                <input
                  type="time"
                  value={seriesStartTime}
                  onChange={e => setSeriesStartTime(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-1.5 text-xs sm:text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Ora Fine
                </label>
                <input
                  type="time"
                  value={seriesEndTime}
                  onChange={e => setSeriesEndTime(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-1.5 text-xs sm:text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Categoria
              </label>
              <select
                value={seriesCategoryId}
                onChange={e => setSeriesCategoryId(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-1.5 text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {categories.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Durata programmazione
              </label>
              <select
                value={seriesWeeksCount}
                onChange={e => setSeriesWeeksCount(Number(e.target.value))}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-1.5 text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value={4}>4 settimane (1 mese)</option>
                <option value={12}>12 settimane (3 mesi)</option>
                <option value={26}>26 settimane (6 mesi)</option>
                <option value={52}>52 settimane (Tutto l'Anno)</option>
              </select>
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors"
              >
                Chiudi
              </button>
              <button
                type="submit"
                disabled={isCreatingSeries}
                className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold rounded-xl shadow-xs transition-colors flex items-center gap-1.5"
              >
                <Repeat className="w-4 h-4 text-amber-400" />
                <span>Programma per l'Anno</span>
              </button>
            </div>
          </form>
        )}

      </div>
    </div>
  );
};
