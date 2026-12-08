import React, { useState } from 'react';
import { Clock, Filter, CheckCircle2, ChevronRight, Calendar } from 'lucide-react';
import { Activity, Category, DayKey } from '../types';
import { DAYS_INFO } from '../data/initialData';
import { calculateMinutes } from '../utils/storage';
import { getWeekDays } from '../utils/dateUtils';

interface WeeklyHoursSidebarProps {
  activities: Activity[];
  categories: Category[];
  selectedDay: DayKey;
  currentDate?: Date;
  onSelectDay?: (day: DayKey) => void;
  activeCategoryFilter: string | null;
  onSelectCategoryFilter: (catId: string | null) => void;
}

export const WeeklyHoursSidebar: React.FC<WeeklyHoursSidebarProps> = ({
  activities,
  categories,
  selectedDay,
  currentDate,
  onSelectDay,
  activeCategoryFilter,
  onSelectCategoryFilter
}) => {
  const [scope, setScope] = useState<'week' | 'day'>('week');

  const referenceDate = currentDate || new Date();
  const weekDays = getWeekDays(referenceDate);
  const weekStart = weekDays[0].date;
  const weekEnd = weekDays[6].date;
  const selectedDayInfo = DAYS_INFO.find(d => d.key === selectedDay);
  const selectedWeekDay = weekDays.find(d => d.key === selectedDay);

  // Filter activities based on scope and week
  const targetActivities = activities.filter(a => {
    // If activity has date, check if in week range
    if (a.date) {
      if (scope === 'week') {
        return a.date >= weekStart && a.date <= weekEnd;
      }
      return selectedWeekDay ? a.date === selectedWeekDay.date : a.day === selectedDay;
    }
    // Fallback for legacy activities
    if (scope === 'week') return true;
    return a.day === selectedDay;
  });

  // Total minutes & hours
  const totalMinutes = targetActivities.reduce((sum, a) => sum + calculateMinutes(a.startTime, a.endTime), 0);
  const totalHours = (totalMinutes / 60).toFixed(1).replace('.0', '');

  const completedMinutes = targetActivities
    .filter(a => a.status === 'completed')
    .reduce((sum, a) => sum + calculateMinutes(a.startTime, a.endTime), 0);
  const completedHours = (completedMinutes / 60).toFixed(1).replace('.0', '');

  // Category breakdown
  const categoryStats = categories.map(cat => {
    const catActs = targetActivities.filter(a => a.categoryId === cat.id);
    const catMinutes = catActs.reduce((sum, a) => sum + calculateMinutes(a.startTime, a.endTime), 0);
    const catHours = (catMinutes / 60).toFixed(1).replace('.0', '');
    const percentage = totalMinutes > 0 ? Math.round((catMinutes / totalMinutes) * 100) : 0;
    const completedCount = catActs.filter(a => a.status === 'completed').length;

    return {
      ...cat,
      minutes: catMinutes,
      hours: catHours,
      count: catActs.length,
      completedCount,
      percentage
    };
  }).filter(c => c.count > 0 || scope === 'week');

  // Day by day quick hours in the active week
  const dayStats = weekDays.map(d => {
    const dayActs = activities.filter(a => {
      if (a.date) return a.date === d.date;
      return a.day === d.key;
    });
    const dayMin = dayActs.reduce((sum, a) => sum + calculateMinutes(a.startTime, a.endTime), 0);
    return {
      ...d,
      hours: (dayMin / 60).toFixed(1).replace('.0', ''),
      count: dayActs.length
    };
  });

  return (
    <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden flex flex-col">
      
      {/* Header */}
      <div className="p-4 border-b border-slate-100 bg-slate-50/70">
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <div className="flex items-center gap-1.5 text-slate-800">
            <Clock className="w-4 h-4 text-slate-600" />
            <h3 className="font-bold text-sm">
              Ore Programmate
            </h3>
          </div>

          {/* Scope pills */}
          <div className="flex items-center bg-slate-200/70 p-0.5 rounded-lg text-[11px] font-semibold">
            <button
              onClick={() => setScope('week')}
              className={`px-2 py-1 rounded-md transition-colors ${
                scope === 'week'
                  ? 'bg-white text-slate-900 shadow-xs font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Settimana
            </button>
            <button
              onClick={() => setScope('day')}
              className={`px-2 py-1 rounded-md transition-colors ${
                scope === 'day'
                  ? 'bg-white text-slate-900 shadow-xs font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {selectedDayInfo?.short || 'Giorno'}
            </button>
          </div>
        </div>

        {/* Big Total Counter */}
        <div className="flex items-baseline justify-between">
          <div>
            <span className="text-2xl font-black text-slate-900 tracking-tight">
              {totalHours}
            </span>
            <span className="text-xs font-semibold text-slate-500 ml-1">ore in totale</span>
          </div>

          <div className="text-right">
            <span className="text-xs font-bold text-emerald-600 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
              {completedHours}h completate
            </span>
          </div>
        </div>
      </div>

      {/* Categories Hours Breakdown */}
      <div className="p-4 space-y-3 flex-1 overflow-y-auto max-h-[420px]">
        <div className="flex items-center justify-between text-xs text-slate-500 font-bold uppercase tracking-wider">
          <span>Per Categoria</span>
          {activeCategoryFilter && (
            <button
              onClick={() => onSelectCategoryFilter(null)}
              className="text-blue-600 hover:text-blue-700 capitalize font-medium text-[11px]"
            >
              Mostra tutte
            </button>
          )}
        </div>

        {categoryStats.length === 0 ? (
          <p className="text-xs text-slate-400 py-3 text-center italic">
            Nessuna attività programmata per questo periodo.
          </p>
        ) : (
          categoryStats.map(cat => {
            const isFilterActive = activeCategoryFilter === cat.id;

            return (
              <div
                key={cat.id}
                onClick={() => onSelectCategoryFilter(isFilterActive ? null : cat.id)}
                className={`p-2.5 rounded-xl border transition-all cursor-pointer ${
                  isFilterActive
                    ? 'bg-blue-50/50 border-blue-400 ring-1 ring-blue-400 shadow-xs'
                    : 'bg-slate-50/50 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                }`}
                title={`Filtra calendario per ${cat.name}`}
              >
                <div className="flex items-center justify-between mb-1.5 text-xs">
                  <div className="flex items-center gap-2 min-w-0 font-semibold text-slate-800">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: cat.color }}
                    />
                    <span className="truncate">{cat.name}</span>
                    <span className="text-[11px] text-slate-400 font-normal">
                      ({cat.count})
                    </span>
                  </div>

                  <div className="font-bold text-slate-900 shrink-0 ml-2">
                    {cat.hours}h
                    <span className="text-slate-400 font-normal text-[11px] ml-1">
                      ({cat.percentage}%)
                    </span>
                  </div>
                </div>

                {/* Progress bar */}
                <div className="w-full bg-slate-200 rounded-full h-1.5 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${cat.percentage}%`,
                      backgroundColor: cat.color
                    }}
                  />
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Quick Day-by-Day Hours Overview (Footer of sidebar) */}
      <div className="p-3 border-t border-slate-100 bg-slate-50/70">
        <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2 flex items-center justify-between">
          <span>Ore per giorno ({weekStart.slice(5)} - {weekEnd.slice(5)})</span>
          <span className="text-slate-400 font-normal">Clicca per aprire</span>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center">
          {dayStats.map(d => {
            const isSelected = d.key === selectedDay;
            return (
              <button
                key={d.key}
                type="button"
                onClick={() => onSelectDay && onSelectDay(d.key)}
                className={`py-1 rounded-lg transition-colors ${
                  isSelected
                    ? 'bg-slate-900 text-white font-bold'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <div className="text-[10px] leading-tight font-semibold">
                  {d.short}
                </div>
                <div className={`text-[10px] leading-tight font-bold mt-0.5 ${
                  isSelected ? 'text-blue-300' : 'text-slate-800'
                }`}>
                  {d.hours}h
                </div>
              </button>
            );
          })}
        </div>
      </div>

    </div>
  );
};
