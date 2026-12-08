import React from 'react';
import { DayKey, Activity } from '../types';
import { DAYS_INFO } from '../data/initialData';
import { getWeekDays } from '../utils/dateUtils';

interface DaySelectorProps {
  selectedDay: DayKey;
  onSelectDay: (day: DayKey) => void;
  activities: Activity[];
  currentDate?: Date;
}

export const DaySelector: React.FC<DaySelectorProps> = ({
  selectedDay,
  onSelectDay,
  activities,
  currentDate
}) => {
  const referenceDate = currentDate || new Date();
  const weekDays = getWeekDays(referenceDate);
  const weekDayMap = new Map(weekDays.map(d => [d.key, d]));

  return (
    <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
      {DAYS_INFO.map(day => {
        const isSelected = selectedDay === day.key;
        const weekDayInfo = weekDayMap.get(day.key);
        const dayDate = weekDayInfo?.date;

        // Filter activities for this specific day
        const dayActivities = activities.filter(a => {
          if (a.date && dayDate) {
            return a.date === dayDate;
          }
          return a.day === day.key;
        });

        const count = dayActivities.length;
        const completed = dayActivities.filter(a => a.status === 'completed').length;

        return (
          <button
            key={day.key}
            onClick={() => onSelectDay(day.key)}
            className={`flex-1 min-w-[90px] sm:min-w-[110px] py-2 px-2.5 rounded-xl text-center border transition-all ${
              isSelected
                ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100 hover:border-slate-300'
            }`}
          >
            <div className="text-xs font-bold uppercase tracking-wider leading-none">
              {day.name} {weekDayInfo ? `${weekDayInfo.dayNumber} ${weekDayInfo.monthShort}` : ''}
            </div>
            <div className={`text-[11px] mt-1 font-medium leading-none ${
              isSelected ? 'text-slate-300' : 'text-slate-400'
            }`}>
              {completed}/{count} completate
            </div>
          </button>
        );
      })}
    </div>
  );
};
