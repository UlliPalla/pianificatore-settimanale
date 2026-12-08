import React from 'react';
import { 
  ChevronLeft, 
  ChevronRight, 
  Plus, 
  Check, 
  Calendar as CalendarIcon, 
  Clock,
  Sparkles,
  FileSpreadsheet,
  CheckSquare,
  Square,
  ClipboardPaste,
  Copy,
  FileText,
  Moon,
  Paperclip
} from 'lucide-react';
import { Activity, Category, DailyLog } from '../types';
import { calculateMinutes } from '../utils/storage';
import { 
  getMonthCalendarCells, 
  ITALIAN_MONTHS, 
  ITALIAN_DAYS_ORDERED, 
  formatDateISO, 
  addMonths, 
  parseDateISO
} from '../utils/dateUtils';

interface MonthViewProps {
  currentDate: Date;
  onNavigateDate: (newDate: Date) => void;
  activities: Activity[];
  categories: Category[];
  onOpenNewActivityOnDate: (dateStr: string) => void;
  onOpenEditActivity: (activity: Activity) => void;
  onJumpToDayView: (dateStr: string) => void;
  onOpenCategoryManager: () => void;
  activeCategoryFilter?: string | null;
  onSelectCategoryFilter?: (catId: string | null) => void;
  // Selection and Copy/Paste
  selectedActivityIds?: Set<string>;
  onToggleSelectActivity?: (id: string) => void;
  copiedActivitiesCount?: number;
  onPasteToDate?: (targetDateStr: string) => void;
  onDuplicateActivity?: (activity: Activity) => void;
  // Daily Logs
  dailyLogs?: Record<string, DailyLog>;
  onOpenDailyLog?: (dateStr: string) => void;
}

export const MonthView: React.FC<MonthViewProps> = ({
  currentDate,
  onNavigateDate,
  activities,
  categories,
  onOpenNewActivityOnDate,
  onOpenEditActivity,
  onJumpToDayView,
  onOpenCategoryManager,
  activeCategoryFilter,
  onSelectCategoryFilter,
  selectedActivityIds,
  onToggleSelectActivity,
  copiedActivitiesCount = 0,
  onPasteToDate,
  onDuplicateActivity,
  dailyLogs = {},
  onOpenDailyLog
}) => {
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const cells = getMonthCalendarCells(year, month);
  const monthName = ITALIAN_MONTHS[month];

  // Map category for quick lookups
  const categoryMap = new Map<string, Category>(categories.map(c => [c.id, c]));

  // Filter activities for this month
  const monthActivities = activities.filter(act => {
    if (activeCategoryFilter && act.categoryId !== activeCategoryFilter) return false;
    if (act.date) {
      const parts = act.date.split('-').map(Number);
      return parts[0] === year && parts[1] === month + 1;
    }
    return false;
  });

  // Calculate statistics for the month
  let totalMinutes = 0;
  let completedCount = 0;
  monthActivities.forEach(act => {
    totalMinutes += calculateMinutes(act.startTime, act.endTime);
    if (act.status === 'completed') completedCount++;
  });
  const totalHours = (totalMinutes / 60).toFixed(1);

  // Group activities by date
  const activitiesByDate = new Map<string, Activity[]>();
  activities.forEach(act => {
    if (!act.date) return;
    if (activeCategoryFilter && act.categoryId !== activeCategoryFilter) return;
    const existing = activitiesByDate.get(act.date) || [];
    existing.push(act);
    activitiesByDate.set(act.date, existing);
  });

  // Sort activities in each cell by startTime
  activitiesByDate.forEach((list) => {
    list.sort((a, b) => (a.startTime || '').localeCompare(b.startTime || ''));
  });

  return (
    <div className="bg-white border border-slate-200 rounded-2xl shadow-xs flex flex-col overflow-hidden">
      
      {/* Month Header Bar & Controls */}
      <div className="p-3 sm:p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-3 flex-wrap">
        
        {/* Navigation buttons */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => onNavigateDate(addMonths(currentDate, -1))}
            className="p-1.5 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 transition-colors shadow-2xs"
            title="Mese precedente"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <h2 className="text-base sm:text-lg font-extrabold text-slate-900 min-w-[150px] text-center">
            {monthName} {year}
          </h2>

          <button
            onClick={() => onNavigateDate(addMonths(currentDate, 1))}
            className="p-1.5 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 transition-colors shadow-2xs"
            title="Mese successivo"
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          <button
            onClick={() => onNavigateDate(new Date())}
            className="px-2.5 py-1 text-xs font-bold text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-100 transition-colors shadow-2xs"
          >
            Oggi
          </button>
        </div>

        {/* Month Stats Summary Pills */}
        <div className="flex items-center gap-2 flex-wrap text-xs">
          <div className="bg-white px-2.5 py-1 rounded-xl border border-slate-200 font-semibold text-slate-700 flex items-center gap-1.5 shadow-2xs">
            <CalendarIcon className="w-3.5 h-3.5 text-blue-600" />
            <span>{monthActivities.length} attività nel mese</span>
          </div>
          <div className="bg-white px-2.5 py-1 rounded-xl border border-slate-200 font-semibold text-slate-700 flex items-center gap-1.5 shadow-2xs">
            <Clock className="w-3.5 h-3.5 text-emerald-600" />
            <span>{totalHours} ore programmate</span>
          </div>
          {monthActivities.length > 0 && (
            <div className="bg-emerald-50 text-emerald-800 border border-emerald-200 px-2.5 py-1 rounded-xl font-bold flex items-center gap-1 shadow-2xs">
              <Check className="w-3.5 h-3.5" />
              <span>{completedCount}/{monthActivities.length} completate</span>
            </div>
          )}
        </div>
      </div>

      {/* Category Filter Row */}
      {categories.length > 0 && onSelectCategoryFilter && (
        <div className="px-3 py-2 border-b border-slate-200 bg-white flex items-center gap-1.5 overflow-x-auto text-xs">
          <span className="text-slate-500 font-medium shrink-0">Filtra:</span>
          <button
            onClick={() => onSelectCategoryFilter(null)}
            className={`px-2.5 py-1 rounded-lg font-semibold shrink-0 transition-colors ${
              activeCategoryFilter === null
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            Tutte
          </button>
          {categories.map(cat => {
            const isSelected = activeCategoryFilter === cat.id;
            return (
              <button
                key={cat.id}
                onClick={() => onSelectCategoryFilter(isSelected ? null : cat.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-semibold shrink-0 border transition-all ${
                  isSelected
                    ? 'ring-2 ring-slate-800 text-slate-900 bg-white border-slate-400'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: cat.color }} />
                <span>{cat.name}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Calendar Grid */}
      <div className="flex-1 overflow-x-auto">
        <div className="min-w-[650px]">
          {/* Weekday headers */}
          <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50/80">
            {ITALIAN_DAYS_ORDERED.map(d => (
              <div
                key={d.key}
                className="py-2.5 text-center text-xs font-bold text-slate-600 uppercase tracking-wider border-r last:border-r-0 border-slate-200"
              >
                {d.name}
              </div>
            ))}
          </div>

          {/* Month Days Matrix */}
          <div className="grid grid-cols-7 auto-rows-fr bg-slate-100 gap-[1px]">
            {cells.map((cell) => {
              const dayActs = activitiesByDate.get(cell.date) || [];
              const isCellToday = cell.isToday;

              return (
                <div
                  key={cell.date}
                  className={`min-h-[105px] sm:min-h-[125px] p-1.5 sm:p-2 flex flex-col justify-between transition-colors relative group ${
                    cell.isCurrentMonth
                      ? 'bg-white hover:bg-blue-50/20'
                      : 'bg-slate-50/60 text-slate-400'
                  }`}
                >
                  {/* Top day number & quick action */}
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <button
                      onClick={() => onJumpToDayView(cell.date)}
                      className={`text-xs font-bold w-6 h-6 rounded-full flex items-center justify-center transition-all ${
                        isCellToday
                          ? 'bg-blue-600 text-white font-extrabold shadow-xs'
                          : cell.isCurrentMonth
                          ? 'text-slate-800 hover:bg-slate-100'
                          : 'text-slate-400 hover:bg-slate-200'
                      }`}
                      title={`Visualizza ${cell.date} nel dettaglio`}
                    >
                      {cell.dayNumber}
                    </button>

                    {/* Quick Action buttons */}
                    <div className="flex items-center gap-1">
                      {/* Daily Log indicator */}
                      {onOpenDailyLog && (() => {
                        const dayLog = dailyLogs[cell.date];
                        const hasLog = Boolean(dayLog && (dayLog.note || (dayLog.attachments && dayLog.attachments.length > 0) || dayLog.sleepHours));
                        return (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenDailyLog(cell.date);
                            }}
                            className={`p-1 rounded-md text-[10px] font-bold transition-all cursor-pointer ${
                              hasLog
                                ? 'text-indigo-700 bg-indigo-50 border border-indigo-200'
                                : 'opacity-0 group-hover:opacity-100 text-slate-400 hover:text-slate-700 hover:bg-slate-100'
                            }`}
                            title={hasLog ? 'Visualizza/modifica diario e allegati' : 'Aggiungi nota o file di sonno/stress'}
                          >
                            {dayLog?.sleepHours ? (
                              <span className="flex items-center gap-0.5 font-bold">
                                <Moon className="w-2.5 h-2.5 text-indigo-600" />
                                <span>{dayLog.sleepHours}h</span>
                              </span>
                            ) : (
                              <FileText className="w-3 h-3 text-indigo-600" />
                            )}
                          </button>
                        );
                      })()}

                      {copiedActivitiesCount > 0 && onPasteToDate && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onPasteToDate(cell.date);
                          }}
                          className="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow-2xs transition-colors cursor-pointer"
                          title={`Incolla ${copiedActivitiesCount} attività in questo giorno`}
                        >
                          Incolla
                        </button>
                      )}

                      {/* Quick Add Button on Hover */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenNewActivityOnDate(cell.date);
                        }}
                        className="opacity-0 group-hover:opacity-100 p-1 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-200/80 transition-opacity"
                        title="Aggiungi attività in questo giorno"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Activities list in day */}
                  <div className="flex-1 space-y-1 overflow-y-auto max-h-[80px] sm:max-h-[90px] pr-0.5">
                    {dayActs.slice(0, 3).map(act => {
                      const cat = categoryMap.get(act.categoryId);
                      const isCompleted = act.status === 'completed';
                      const isActSelected = selectedActivityIds?.has(act.id) ?? false;

                      return (
                        <div
                          key={act.id}
                          onClick={() => onOpenEditActivity(act)}
                          className={`px-1.5 py-1 rounded-md text-[11px] font-semibold border flex items-center gap-1 cursor-pointer transition-all hover:scale-[1.01] ${
                            isCompleted
                              ? 'bg-slate-100 text-slate-400 border-slate-200 line-through'
                              : 'bg-white hover:bg-slate-50 text-slate-800 border-slate-200 shadow-2xs'
                          } ${isActSelected ? 'ring-2 ring-blue-600 bg-blue-50/60 shadow-xs' : ''}`}
                        >
                          {onToggleSelectActivity && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onToggleSelectActivity(act.id);
                              }}
                              className="p-0.5 rounded text-slate-400 hover:text-slate-700 shrink-0"
                              title={isActSelected ? 'Deseleziona' : 'Seleziona'}
                            >
                              {isActSelected ? (
                                <CheckSquare className="w-3 h-3 text-blue-600" />
                              ) : (
                                <Square className="w-3 h-3 opacity-50" />
                              )}
                            </button>
                          )}

                          <span
                            className="w-1.5 h-1.5 rounded-full shrink-0"
                            style={{ backgroundColor: cat?.color || '#3b82f6' }}
                          />
                          <span className="font-bold text-[10px] text-slate-500 shrink-0">
                            {act.startTime}
                          </span>
                          <span className="truncate flex-1">
                            {act.title}
                          </span>
                          {isCompleted && (
                            <Check className="w-2.5 h-2.5 text-emerald-600 shrink-0" />
                          )}
                        </div>
                      );
                    })}

                    {/* If more than 3 activities, display badge */}
                    {dayActs.length > 3 && (
                      <button
                        onClick={() => onJumpToDayView(cell.date)}
                        className="text-[10px] font-bold text-blue-600 hover:text-blue-800 hover:underline block text-left pt-0.5"
                      >
                        +{dayActs.length - 3} altre attività...
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

    </div>
  );
};
