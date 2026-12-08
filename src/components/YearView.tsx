import React from 'react';
import { 
  ChevronLeft, 
  ChevronRight, 
  Calendar as CalendarIcon, 
  Clock, 
  CheckCircle2, 
  Sparkles, 
  Layers, 
  ArrowRight,
  TrendingUp
} from 'lucide-react';
import { Activity, Category } from '../types';
import { calculateMinutes } from '../utils/storage';
import { 
  ITALIAN_MONTHS, 
  getMonthCalendarCells, 
  formatDateISO, 
  parseDateISO
} from '../utils/dateUtils';

interface YearViewProps {
  currentDate: Date;
  onNavigateDate: (newDate: Date) => void;
  activities: Activity[];
  categories: Category[];
  onSelectMonth: (monthIndex: number) => void;
  onSelectDay: (dateStr: string) => void;
  onOpenAnnualProgrammer: () => void;
}

export const YearView: React.FC<YearViewProps> = ({
  currentDate,
  onNavigateDate,
  activities,
  categories,
  onSelectMonth,
  onSelectDay,
  onOpenAnnualProgrammer
}) => {
  const selectedYear = currentDate.getFullYear();
  const currentTodayISO = formatDateISO(new Date());

  // Filter activities for this year
  const yearActivities = activities.filter(act => {
    if (act.date) {
      return act.date.startsWith(`${selectedYear}-`);
    }
    return false;
  });

  // Calculate annual statistics
  let totalMinutes = 0;
  let completedCount = 0;
  yearActivities.forEach(act => {
    totalMinutes += calculateMinutes(act.startTime, act.endTime);
    if (act.status === 'completed') completedCount++;
  });
  const totalHours = (totalMinutes / 60).toFixed(0);
  const completionRate = yearActivities.length > 0 ? Math.round((completedCount / yearActivities.length) * 100) : 0;

  // Group activities by date
  const activityCountByDate = new Map<string, number>();
  yearActivities.forEach(act => {
    if (!act.date) return;
    activityCountByDate.set(act.date, (activityCountByDate.get(act.date) || 0) + 1);
  });

  return (
    <div className="space-y-4">
      
      {/* Annual Summary & Action Card */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xs p-4 sm:p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        
        {/* Year Navigator */}
        <div className="flex items-center gap-3">
          <button
            onClick={() => onNavigateDate(new Date(selectedYear - 1, currentDate.getMonth(), 1))}
            className="p-2 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 transition-colors shadow-2xs"
            title="Anno precedente"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          <div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              Anno {selectedYear}
            </h2>
            <p className="text-xs text-slate-500 font-medium">
              Calendario Annuale Programmabile
            </p>
          </div>

          <button
            onClick={() => onNavigateDate(new Date(selectedYear + 1, currentDate.getMonth(), 1))}
            className="p-2 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 transition-colors shadow-2xs"
            title="Anno successivo"
          >
            <ChevronRight className="w-5 h-5" />
          </button>

          <button
            onClick={() => onNavigateDate(new Date())}
            className="px-3 py-1.5 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
          >
            Anno Corrente
          </button>
        </div>

        {/* Annual Metrics */}
        <div className="flex items-center gap-2 sm:gap-4 flex-wrap">
          <div className="bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl text-center min-w-[90px]">
            <div className="text-lg font-black text-slate-900 leading-none">
              {yearActivities.length}
            </div>
            <div className="text-[11px] font-semibold text-slate-500 mt-1">
              Attività
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl text-center min-w-[90px]">
            <div className="text-lg font-black text-blue-700 leading-none">
              {totalHours}h
            </div>
            <div className="text-[11px] font-semibold text-slate-500 mt-1">
              Ore totali
            </div>
          </div>

          <div className="bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-xl text-center min-w-[90px]">
            <div className="text-lg font-black text-emerald-700 leading-none">
              {completionRate}%
            </div>
            <div className="text-[11px] font-semibold text-emerald-800 mt-1">
              Completate
            </div>
          </div>

          {/* Quick Annual Programming Trigger Button */}
          <button
            onClick={onOpenAnnualProgrammer}
            className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-xs flex items-center gap-2 shadow-xs transition-colors"
          >
            <Sparkles className="w-4 h-4 text-amber-300" />
            <span>Programmazione Rapida Anno</span>
          </button>
        </div>

      </div>

      {/* 12 Months Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {ITALIAN_MONTHS.map((monthName, monthIndex) => {
          const cells = getMonthCalendarCells(selectedYear, monthIndex);
          const monthActs = yearActivities.filter(a => {
            if (!a.date) return false;
            const p = a.date.split('-').map(Number);
            return p[1] === monthIndex + 1;
          });

          return (
            <div
              key={monthName}
              className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden flex flex-col hover:border-blue-400 transition-all group"
            >
              {/* Month Card Header */}
              <div 
                onClick={() => onSelectMonth(monthIndex)}
                className="p-3 bg-slate-50/80 border-b border-slate-200 flex items-center justify-between cursor-pointer group-hover:bg-blue-50/50 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <h3 className="font-extrabold text-slate-800 text-sm group-hover:text-blue-700 transition-colors">
                    {monthName}
                  </h3>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                    monthActs.length > 0
                      ? 'bg-blue-100 text-blue-800'
                      : 'bg-slate-200/70 text-slate-500'
                  }`}>
                    {monthActs.length} {monthActs.length === 1 ? 'att.' : 'att.'}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-600 transition-transform group-hover:translate-x-0.5" />
                </div>
              </div>

              {/* Month Mini Calendar Grid */}
              <div className="p-3">
                {/* Weekday initial headers */}
                <div className="grid grid-cols-7 mb-1 text-center text-[10px] font-bold text-slate-400">
                  <span>L</span>
                  <span>M</span>
                  <span>M</span>
                  <span>G</span>
                  <span>V</span>
                  <span>S</span>
                  <span>D</span>
                </div>

                {/* Day cells */}
                <div className="grid grid-cols-7 gap-1">
                  {cells.map(cell => {
                    const count = activityCountByDate.get(cell.date) || 0;
                    const isToday = cell.date === currentTodayISO;

                    return (
                      <button
                        key={cell.date}
                        type="button"
                        onClick={() => onSelectDay(cell.date)}
                        className={`h-7 rounded-lg text-[11px] font-medium flex flex-col items-center justify-center relative transition-all ${
                          !cell.isCurrentMonth
                            ? 'text-slate-300 pointer-events-none'
                            : isToday
                            ? 'bg-blue-600 text-white font-extrabold shadow-2xs'
                            : count > 0
                            ? 'bg-blue-50 text-blue-900 font-bold hover:bg-blue-100'
                            : 'text-slate-700 hover:bg-slate-100'
                        }`}
                        title={`${cell.date}: ${count} attività`}
                      >
                        <span>{cell.dayNumber}</span>
                        {/* Dot indicator for activity */}
                        {cell.isCurrentMonth && count > 0 && !isToday && (
                          <span className="w-1 h-1 rounded-full bg-blue-600 absolute bottom-1" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

            </div>
          );
        })}
      </div>

    </div>
  );
};
