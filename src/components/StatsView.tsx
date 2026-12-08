import React, { useState } from 'react';
import { Download, FileSpreadsheet, CheckCircle2, Clock, Calendar, PieChart, Sparkles, Filter, Archive, Moon, Zap, Paperclip, FileText, LayoutGrid, CalendarDays, ArrowLeft } from 'lucide-react';
import { Activity, Category, DailyLog, ViewMode } from '../types';
import { calculateMinutes, exportToCSV, exportJSONFile } from '../utils/storage';
import { formatDateISO, getWeekDays, ITALIAN_MONTHS } from '../utils/dateUtils';

interface StatsViewProps {
  activities: Activity[];
  categories: Category[];
  dailyLogs?: Record<string, DailyLog>;
  currentDate?: Date;
  onOpenFileBackupModal: () => void;
  onOpenExportPeriodModal?: () => void;
  onSelectView?: (view: ViewMode) => void;
}

export const StatsView: React.FC<StatsViewProps> = ({
  activities,
  categories,
  dailyLogs = {},
  currentDate = new Date(),
  onOpenFileBackupModal,
  onOpenExportPeriodModal,
  onSelectView
}) => {
  const [timeFilter, setTimeFilter] = useState<'all' | 'year' | 'month' | 'week'>('all');

  const now = currentDate;
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1; // 1-12
  const weekDays = getWeekDays(now);
  const weekStart = weekDays[0].date;
  const weekEnd = weekDays[6].date;

  // Filter activities based on selection
  const filteredActivities = activities.filter(act => {
    if (timeFilter === 'all') return true;
    if (!act.date) return timeFilter === 'week'; // legacy acts count in week
    
    if (timeFilter === 'year') {
      return act.date.startsWith(`${currentYear}-`);
    }
    if (timeFilter === 'month') {
      const monthPrefix = `${currentYear}-${String(currentMonth).padStart(2, '0')}`;
      return act.date.startsWith(monthPrefix);
    }
    if (timeFilter === 'week') {
      return act.date >= weekStart && act.date <= weekEnd;
    }
    return true;
  });

  const totalActivities = filteredActivities.length;
  const completedActivities = filteredActivities.filter(a => a.status === 'completed').length;
  const completionRate = totalActivities > 0 ? Math.round((completedActivities / totalActivities) * 100) : 0;

  const totalMinutes = filteredActivities.reduce((acc, a) => acc + calculateMinutes(a.startTime, a.endTime), 0);
  const totalHours = Math.round((totalMinutes / 60) * 10) / 10;

  const completedMinutes = filteredActivities
    .filter(a => a.status === 'completed')
    .reduce((acc, a) => acc + calculateMinutes(a.startTime, a.endTime), 0);
  const completedHours = Math.round((completedMinutes / 60) * 10) / 10;

  // Breakdown per category
  const catStats = categories.map(cat => {
    const catActs = filteredActivities.filter(a => a.categoryId === cat.id);
    const catMinutes = catActs.reduce((acc, a) => acc + calculateMinutes(a.startTime, a.endTime), 0);
    const catHours = Math.round((catMinutes / 60) * 10) / 10;
    const catCompleted = catActs.filter(a => a.status === 'completed').length;
    const percentage = totalMinutes > 0 ? Math.round((catMinutes / totalMinutes) * 100) : 0;

    return {
      ...cat,
      count: catActs.length,
      completed: catCompleted,
      hours: catHours,
      percentage
    };
  });

  // Filter daily logs based on selection
  const filteredDailyLogs = (Object.values(dailyLogs) as DailyLog[]).filter(log => {
    if (timeFilter === 'all') return true;
    if (timeFilter === 'year') return log.date.startsWith(`${currentYear}-`);
    if (timeFilter === 'month') {
      const monthPrefix = `${currentYear}-${String(currentMonth).padStart(2, '0')}`;
      return log.date.startsWith(monthPrefix);
    }
    if (timeFilter === 'week') {
      return log.date >= weekStart && log.date <= weekEnd;
    }
    return true;
  });

  const sleepLogs = filteredDailyLogs.filter(l => typeof l.sleepHours === 'number' && l.sleepHours > 0);
  const avgSleepHours = sleepLogs.length > 0
    ? (sleepLogs.reduce((sum, l) => sum + (l.sleepHours || 0), 0) / sleepLogs.length).toFixed(1)
    : null;

  const stressLogs = filteredDailyLogs.filter(l => typeof l.stressLevel === 'number' && l.stressLevel > 0);
  const avgStressLevel = stressLogs.length > 0
    ? (stressLogs.reduce((sum, l) => sum + (l.stressLevel || 0), 0) / stressLogs.length).toFixed(1)
    : null;

  let totalFilesCount = 0;
  filteredDailyLogs.forEach(l => {
    totalFilesCount += l.attachments?.length || 0;
  });

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      
      {/* Quick Return Bar to other views */}
      {onSelectView && (
        <div className="bg-indigo-50/80 border border-indigo-200/90 rounded-2xl p-3.5 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-bold shadow-xs">
              <PieChart className="w-4 h-4" />
            </div>
            <div>
              <span className="text-xs font-black text-indigo-950 uppercase tracking-wider block">
                Visualizzazione: Statistiche & Report
              </span>
              <span className="text-[11px] text-indigo-700 font-medium">
                Passa rapidamente alle altre viste del calendario:
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap w-full sm:w-auto">
            <button
              onClick={() => onSelectView('week')}
              className="flex-1 sm:flex-initial px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-800 border border-indigo-200 rounded-xl text-xs font-bold transition-colors shadow-2xs flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <LayoutGrid className="w-3.5 h-3.5 text-blue-600" />
              <span>Settimana</span>
            </button>
            <button
              onClick={() => onSelectView('day')}
              className="flex-1 sm:flex-initial px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-800 border border-indigo-200 rounded-xl text-xs font-bold transition-colors shadow-2xs flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Clock className="w-3.5 h-3.5 text-amber-600" />
              <span>Giorno</span>
            </button>
            <button
              onClick={() => onSelectView('month')}
              className="flex-1 sm:flex-initial px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-800 border border-indigo-200 rounded-xl text-xs font-bold transition-colors shadow-2xs flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <CalendarDays className="w-3.5 h-3.5 text-emerald-600" />
              <span>Mese</span>
            </button>
            <button
              onClick={() => onSelectView('year')}
              className="flex-1 sm:flex-initial px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-800 border border-indigo-200 rounded-xl text-xs font-bold transition-colors shadow-2xs flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-purple-600" />
              <span>Anno</span>
            </button>
          </div>
        </div>
      )}

      {/* Top Banner with direct ZIP & CSV Export Action */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-800 tracking-tight flex items-center gap-2">
            <span>Statistiche ed Esportazione</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Esporta il calendario e tutti gli allegati di stress/sonno in un archivio compresso (.ZIP) o in CSV.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {onOpenExportPeriodModal && (
            <button
              onClick={onOpenExportPeriodModal}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center gap-2 cursor-pointer"
            >
              <Archive className="w-4 h-4" />
              <span>Esporta Periodo (.ZIP)</span>
            </button>
          )}

          <button
            onClick={() => exportToCSV(filteredActivities, categories)}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center gap-2"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Esporta CSV</span>
          </button>

          <button
            onClick={onOpenFileBackupModal}
            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center gap-2"
          >
            <Download className="w-4 h-4" />
            <span>Salva / Carica File</span>
          </button>
        </div>
      </div>

      {/* Time Period Filter Pills */}
      <div className="bg-white border border-slate-200 rounded-2xl p-3 shadow-xs flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
          <Filter className="w-4 h-4 text-blue-600" />
          <span>Filtro temporale:</span>
        </div>

        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
          {[
            { id: 'all', label: 'Tutto il Calendario' },
            { id: 'year', label: `Anno ${currentYear}` },
            { id: 'month', label: `${ITALIAN_MONTHS[currentMonth - 1]}` },
            { id: 'week', label: 'Questa Settimana' },
          ].map(p => (
            <button
              key={p.id}
              onClick={() => setTimeFilter(p.id as any)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                timeFilter === p.id
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* 4 Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">
            Attività Totali
          </div>
          <div className="text-2xl font-black text-slate-800 mt-1">
            {totalActivities}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">nel periodo selezionato</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">
            Completate
          </div>
          <div className="text-2xl font-black text-emerald-600 mt-1">
            {completedActivities}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">{completionRate}% completamento</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">
            Ore Pianificate
          </div>
          <div className="text-2xl font-black text-slate-800 mt-1">
            {totalHours}h
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">{totalMinutes} minuti totali</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">
            Ore Svolte
          </div>
          <div className="text-2xl font-black text-blue-600 mt-1">
            {completedHours}h
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">portate a termine</div>
        </div>
      </div>

      {/* Wellness & Diario Summary Cards */}
      <div className="bg-indigo-50/50 border border-indigo-200/80 rounded-2xl p-4 shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-indigo-950 uppercase tracking-wider flex items-center gap-1.5">
            <Moon className="w-4 h-4 text-indigo-600" />
            <span>Benessere, Sonno e Stress nel Periodo</span>
          </span>
          <span className="text-xs font-semibold text-indigo-700">
            {filteredDailyLogs.length} diari registrati
          </span>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="bg-white border border-indigo-100 rounded-xl p-3.5 shadow-2xs">
            <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1">
              <Moon className="w-3.5 h-3.5 text-indigo-600" />
              <span>Media Sonno</span>
            </div>
            <div className="text-xl font-black text-indigo-950 mt-1">
              {avgSleepHours ? `${avgSleepHours}h` : 'Non reg.'}
            </div>
            <div className="text-[10px] text-slate-400 mt-0.5">a notte nel periodo</div>
          </div>

          <div className="bg-white border border-indigo-100 rounded-xl p-3.5 shadow-2xs">
            <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1">
              <Zap className="w-3.5 h-3.5 text-amber-600" />
              <span>Media Stress</span>
            </div>
            <div className="text-xl font-black text-amber-700 mt-1">
              {avgStressLevel ? `${avgStressLevel} / 5` : 'Non reg.'}
            </div>
            <div className="text-[10px] text-slate-400 mt-0.5">valutazione media</div>
          </div>

          <div className="bg-white border border-indigo-100 rounded-xl p-3.5 shadow-2xs">
            <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1">
              <FileText className="w-3.5 h-3.5 text-blue-600" />
              <span>Note Scritte</span>
            </div>
            <div className="text-xl font-black text-blue-700 mt-1">
              {filteredDailyLogs.filter(l => l.note?.trim()).length}
            </div>
            <div className="text-[10px] text-slate-400 mt-0.5">giornate documentate</div>
          </div>

          <div className="bg-white border border-indigo-100 rounded-xl p-3.5 shadow-2xs">
            <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1">
              <Paperclip className="w-3.5 h-3.5 text-purple-600" />
              <span>File & Allegati</span>
            </div>
            <div className="text-xl font-black text-purple-700 mt-1">
              {totalFilesCount}
            </div>
            <div className="text-[10px] text-slate-400 mt-0.5">pronti nello ZIP</div>
          </div>
        </div>
      </div>

      {/* Category Breakdown */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
        <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider mb-4">
          Distribuzione Ore per Categoria
        </h3>

        <div className="space-y-3.5">
          {catStats.map(cat => (
            <div key={cat.id} className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2 font-semibold text-slate-800">
                  <span
                    className="w-3 h-3 rounded-full shrink-0"
                    style={{ backgroundColor: cat.color }}
                  />
                  <span>{cat.name}</span>
                  <span className="text-slate-400 font-normal">
                    ({cat.count} attività, {cat.completed} completate)
                  </span>
                </div>

                <div className="font-bold text-slate-700">
                  {cat.hours} ore <span className="text-slate-400 font-normal">({cat.percentage}%)</span>
                </div>
              </div>

              {/* Progress bar */}
              <div className="w-full bg-slate-100 rounded-full h-2.5 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${cat.percentage}%`,
                    backgroundColor: cat.color
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

    </div>
  );
};
