import React, { useState } from 'react';
import {
  Download,
  FileSpreadsheet,
  CheckCircle2,
  Clock,
  Calendar,
  PieChart,
  Sparkles,
  Filter,
  Archive,
  Moon,
  Zap,
  Paperclip,
  FileText,
  LayoutGrid,
  CalendarDays,
  ArrowLeft,
  Heart,
  BatteryCharging,
  Activity as ActivityIcon,
  Footprints,
  TrendingUp,
  Bot,
} from 'lucide-react';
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

  // Garmin & Energy Analytics Series (sorted chronologically, last 14 days in filter)
  const sortedLogs = [...filteredDailyLogs].sort((a, b) => a.date.localeCompare(b.date));
  const chartLogs = sortedLogs.slice(-14);

  const avgOf = (vals: number[]) =>
    vals.length > 0 ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10 : null;

  const avgSleepScore = avgOf(
    sortedLogs.map(l => l.garmin?.sleepScore).filter((v): v is number => typeof v === 'number')
  );
  const avgGarminStress = avgOf(
    sortedLogs.map(l => l.garmin?.stressAvg).filter((v): v is number => typeof v === 'number')
  );
  const avgBodyBattery = avgOf(
    sortedLogs.map(l => l.garmin?.bodyBatteryHigh).filter((v): v is number => typeof v === 'number')
  );
  const avgRestingHr = avgOf(
    sortedLogs.map(l => l.garmin?.restingHr).filter((v): v is number => typeof v === 'number')
  );
  const avgHrv = avgOf(
    sortedLogs.map(l => l.garmin?.hrvAvg).filter((v): v is number => typeof v === 'number')
  );
  const avgSteps = avgOf(
    sortedLogs.map(l => l.garmin?.steps).filter((v): v is number => typeof v === 'number')
  );

  // Readiness / Energy composite index (0-100) from Sleep Score, Body Battery & inverse Stress
  const readinessScore = (() => {
    const parts: number[] = [];
    if (avgSleepScore !== null) parts.push(avgSleepScore);
    if (avgBodyBattery !== null) parts.push(avgBodyBattery);
    if (avgGarminStress !== null) parts.push(Math.max(0, 100 - avgGarminStress));
    if (parts.length === 0) return null;
    return Math.round(parts.reduce((a, b) => a + b, 0) / parts.length);
  })();

  // Hours completed per day for the chart window
  const completedHoursByDate: Record<string, number> = {};
  filteredActivities
    .filter(a => a.status === 'completed' && a.date)
    .forEach(a => {
      const d = a.date as string;
      completedHoursByDate[d] = (completedHoursByDate[d] || 0) + calculateMinutes(a.startTime, a.endTime) / 60;
    });

  const shortDateLabel = (iso: string) => {
    const [, m, d] = iso.split('-');
    return `${d}/${m}`;
  };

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

      {/* Advanced Garmin Metrics & Visual Charts */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 uppercase tracking-wider flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-indigo-600" />
              <span>Analisi Garmin, Energie & Grafici</span>
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Andamento giornaliero di sonno, Body Battery, stress, HRV e correlazione con le ore completate
            </p>
          </div>
          {onSelectView && (
            <button
              type="button"
              onClick={() => onSelectView('chat')}
              className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer shrink-0"
            >
              <Bot className="w-3.5 h-3.5" />
              <span>Chiedi al Coach AI</span>
            </button>
          )}
        </div>

        {/* 6 Garmin KPI Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          <div className="bg-indigo-50/70 border border-indigo-100 rounded-xl p-3">
            <div className="text-[10px] font-bold text-indigo-700 uppercase flex items-center gap-1">
              <Sparkles className="w-3 h-3" />
              <span>Prontezza</span>
            </div>
            <div className="text-xl font-black text-indigo-950 mt-1">
              {readinessScore !== null ? `${readinessScore}/100` : '—'}
            </div>
            <div className="text-[10px] text-indigo-600/80">indice energia</div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
            <div className="text-[10px] font-bold text-slate-500 uppercase flex items-center gap-1">
              <Moon className="w-3 h-3 text-indigo-500" />
              <span>Sleep Score</span>
            </div>
            <div className="text-xl font-black text-slate-900 mt-1">
              {avgSleepScore !== null ? avgSleepScore : '—'}
            </div>
            <div className="text-[10px] text-slate-400">media / 100</div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
            <div className="text-[10px] font-bold text-slate-500 uppercase flex items-center gap-1">
              <BatteryCharging className="w-3 h-3 text-emerald-600" />
              <span>Body Battery</span>
            </div>
            <div className="text-xl font-black text-emerald-700 mt-1">
              {avgBodyBattery !== null ? avgBodyBattery : '—'}
            </div>
            <div className="text-[10px] text-slate-400">picco medio</div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
            <div className="text-[10px] font-bold text-slate-500 uppercase flex items-center gap-1">
              <Zap className="w-3 h-3 text-amber-500" />
              <span>Stress Garmin</span>
            </div>
            <div className="text-xl font-black text-amber-700 mt-1">
              {avgGarminStress !== null ? avgGarminStress : '—'}
            </div>
            <div className="text-[10px] text-slate-400">media / 100</div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
            <div className="text-[10px] font-bold text-slate-500 uppercase flex items-center gap-1">
              <ActivityIcon className="w-3 h-3 text-violet-500" />
              <span>HRV / FC</span>
            </div>
            <div className="text-lg font-black text-violet-800 mt-1">
              {avgHrv !== null ? `${avgHrv}ms` : '—'}
              {avgRestingHr !== null && (
                <span className="text-[11px] font-bold text-rose-600 ml-1">• {Math.round(avgRestingHr)}</span>
              )}
            </div>
            <div className="text-[10px] text-slate-400">HRV e bpm riposo</div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
            <div className="text-[10px] font-bold text-slate-500 uppercase flex items-center gap-1">
              <Footprints className="w-3 h-3 text-sky-600" />
              <span>Passi / Giorno</span>
            </div>
            <div className="text-xl font-black text-sky-800 mt-1">
              {avgSteps !== null ? Math.round(avgSteps).toLocaleString('it-IT') : '—'}
            </div>
            <div className="text-[10px] text-slate-400">media giornaliera</div>
          </div>
        </div>

        {chartLogs.length > 0 ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Chart 1: Ore di Sonno & Sleep Score */}
            <div className="bg-slate-50/70 border border-slate-200 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
                  <Moon className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Ore di Sonno & Sleep Score</span>
                </span>
                <span className="text-[10px] font-semibold text-slate-500">Target: 8h</span>
              </div>
              <div className="relative h-40 flex items-end gap-1.5 pt-4">
                {/* 8h dashed target line */}
                <div
                  className="absolute left-0 right-0 border-t border-dashed border-indigo-300 pointer-events-none"
                  style={{ bottom: `${(8 / 12) * 100}%` }}
                />
                {chartLogs.map(log => {
                  const hrs = log.sleepHours || 0;
                  const pct = Math.min(100, (hrs / 12) * 100);
                  const score = log.garmin?.sleepScore;
                  return (
                    <div
                      key={log.date}
                      className="flex-1 flex flex-col items-center justify-end h-full group min-w-0"
                      title={`${log.date}: ${hrs}h sonno${score !== undefined ? ` • Sleep Score ${score}/100` : ''}`}
                    >
                      {score !== undefined && (
                        <span className="text-[9px] font-extrabold text-indigo-700 mb-0.5">{score}</span>
                      )}
                      <div className="w-full max-w-8 bg-indigo-100 rounded-t-lg overflow-hidden flex items-end h-28">
                        <div
                          className={`w-full rounded-t-lg transition-all ${
                            hrs >= 7.5 ? 'bg-indigo-600' : hrs >= 6.5 ? 'bg-indigo-400' : 'bg-amber-400'
                          }`}
                          style={{ height: `${pct}%` }}
                        />
                      </div>
                      <span className="text-[9px] font-bold text-slate-600 mt-1">{hrs ? `${hrs.toFixed(1)}h` : '-'}</span>
                      <span className="text-[9px] text-slate-400">{shortDateLabel(log.date)}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Chart 2: Body Battery vs Stress Garmin */}
            <div className="bg-slate-50/70 border border-slate-200 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
                  <BatteryCharging className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Body Battery vs Stress (0-100)</span>
                </span>
                <div className="flex items-center gap-2 text-[10px] font-bold">
                  <span className="text-emerald-600">● BB Max</span>
                  <span className="text-amber-600">● Stress</span>
                </div>
              </div>
              <div className="h-40 flex items-end gap-1.5 pt-2">
                {chartLogs.map(log => {
                  const bb = log.garmin?.bodyBatteryHigh ?? 0;
                  const st = log.garmin?.stressAvg ?? 0;
                  return (
                    <div
                      key={log.date}
                      className="flex-1 flex flex-col items-center justify-end h-full min-w-0"
                      title={`${log.date}: Body Battery max ${bb} • Stress medio ${st}`}
                    >
                      <div className="w-full flex items-end justify-center gap-0.5 h-28">
                        <div
                          className="w-2.5 sm:w-3 bg-emerald-500 rounded-t-md transition-all"
                          style={{ height: `${Math.min(100, bb)}%` }}
                        />
                        <div
                          className="w-2.5 sm:w-3 bg-amber-500 rounded-t-md transition-all"
                          style={{ height: `${Math.min(100, st)}%` }}
                        />
                      </div>
                      <span className="text-[9px] font-bold text-slate-600 mt-1">
                        {bb || '-'}/{st || '-'}
                      </span>
                      <span className="text-[9px] text-slate-400">{shortDateLabel(log.date)}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Chart 3: Fasi del Sonno (Profondo / REM / Leggero) */}
            <div className="bg-slate-50/70 border border-slate-200 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-1">
                <span className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
                  <Heart className="w-3.5 h-3.5 text-purple-600" />
                  <span>Fasi del Sonno (Garmin)</span>
                </span>
                <div className="flex items-center gap-2 text-[10px] font-bold">
                  <span className="text-indigo-700">■ Prof.</span>
                  <span className="text-purple-600">■ REM</span>
                  <span className="text-sky-400">■ Legg.</span>
                </div>
              </div>
              <div className="h-36 flex items-end gap-1.5 pt-2">
                {chartLogs.map(log => {
                  const deep = log.garmin?.sleepDeepMin || 0;
                  const rem = log.garmin?.sleepRemMin || 0;
                  const light = log.garmin?.sleepLightMin || 0;
                  const tot = deep + rem + light;
                  const scale = Math.min(100, (tot / 660) * 100);
                  return (
                    <div
                      key={log.date}
                      className="flex-1 flex flex-col items-center justify-end h-full min-w-0"
                      title={`${log.date}: Profondo ${deep}m, REM ${rem}m, Leggero ${light}m`}
                    >
                      <div className="w-full max-w-8 h-24 flex flex-col justify-end">
                        {tot > 0 ? (
                          <div
                            className="w-full flex flex-col rounded-t-lg overflow-hidden"
                            style={{ height: `${scale}%` }}
                          >
                            <div className="bg-sky-400 w-full" style={{ height: `${(light / tot) * 100}%` }} />
                            <div className="bg-purple-500 w-full" style={{ height: `${(rem / tot) * 100}%` }} />
                            <div className="bg-indigo-700 w-full" style={{ height: `${(deep / tot) * 100}%` }} />
                          </div>
                        ) : (
                          <div className="w-full h-1 bg-slate-200 rounded" />
                        )}
                      </div>
                      <span className="text-[9px] text-slate-400 mt-1">{shortDateLabel(log.date)}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Chart 4: Ore Completate per Giorno vs Passi */}
            <div className="bg-slate-50/70 border border-slate-200 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-blue-600" />
                  <span>Ore Completate per Giorno</span>
                </span>
                <span className="text-[10px] font-semibold text-slate-500">Calendario svolto</span>
              </div>
              <div className="h-36 flex items-end gap-1.5 pt-2">
                {chartLogs.map(log => {
                  const hrs = Math.round((completedHoursByDate[log.date] || 0) * 10) / 10;
                  const pct = Math.min(100, (hrs / 10) * 100);
                  return (
                    <div
                      key={log.date}
                      className="flex-1 flex flex-col items-center justify-end h-full min-w-0"
                      title={`${log.date}: ${hrs}h svolte nel calendario`}
                    >
                      <span className="text-[9px] font-bold text-blue-700 mb-0.5">{hrs > 0 ? `${hrs}h` : ''}</span>
                      <div className="w-full max-w-8 bg-blue-100/70 rounded-t-lg overflow-hidden flex items-end h-24">
                        <div
                          className="w-full bg-blue-600 rounded-t-lg transition-all"
                          style={{ height: `${pct}%` }}
                        />
                      </div>
                      <span className="text-[9px] text-slate-400 mt-1">{shortDateLabel(log.date)}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          <p className="text-xs text-slate-400 text-center py-6 bg-slate-50 rounded-xl border border-dashed border-slate-200">
            Nessun dato Garmin o diario giornaliero trovato nel periodo selezionato.
          </p>
        )}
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
