import React, { useState, useRef, useEffect } from 'react';
import { 
  Plus, 
  Check, 
  CheckCircle2, 
  Circle, 
  X, 
  GripVertical, 
  Trash2, 
  ZoomIn, 
  ZoomOut, 
  Clock, 
  FileText, 
  ChevronLeft, 
  ChevronRight, 
  Calendar as CalendarIcon, 
  Sparkles,
  Copy,
  ClipboardPaste,
  CheckSquare,
  Square,
  Archive,
  Moon,
  Paperclip
} from 'lucide-react';
import { Activity, DayKey, Category, DailyLog } from '../types';
import { DAYS_INFO } from '../data/initialData';
import { calculateMinutes } from '../utils/storage';
import { 
  getWeekDays, 
  formatWeekTitle, 
  formatDateISO, 
  addWeeks, 
  addDays, 
  parseDateISO, 
  JS_DAY_TO_KEY 
} from '../utils/dateUtils';

interface InteractiveTimeGridProps {
  activities: Activity[];
  categories: Category[];
  selectedDay: DayKey;
  onSelectDay: (day: DayKey) => void;
  viewType?: 'week' | 'day';
  currentDate?: Date;
  onNavigateDate?: (newDate: Date) => void;
  onOpenAnnualProgrammer?: () => void;
  onSaveActivity: (activity: Omit<Activity, 'id'> | Activity) => void;
  onDeleteActivity: (id: string) => void;
  onToggleStatus: (id: string) => void;
  onOpenFullModal: (day: DayKey, startTime?: string, endTime?: string, activityToEdit?: Activity, dateStr?: string) => void;
  onOpenCategoryManager: () => void;
  activeCategoryFilter?: string | null;
  onSelectCategoryFilter?: (catId: string | null) => void;
  // Multi-select & Copy/Paste
  selectedActivityIds?: Set<string>;
  onToggleSelectActivity?: (id: string) => void;
  copiedActivitiesCount?: number;
  onPasteToDayColumn?: (dateStr: string, dayKey: DayKey) => void;
  onDuplicateActivity?: (activity: Activity) => void;
  // Daily Logs & Export Period
  dailyLogs?: Record<string, DailyLog>;
  onOpenDailyLog?: (dateStr: string) => void;
  onOpenExportPeriodModal?: () => void;
}

const START_HOUR = 0;   // 00:00
const END_HOUR = 24;    // 24:00
const TOTAL_HOURS = END_HOUR - START_HOUR;
const DEFAULT_HOUR_HEIGHT = 64;

function minutesToTimeString(minutes: number): string {
  const clamped = Math.max(0, Math.min(24 * 60, minutes));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
}

function timeStringToMinutes(timeStr: string): number {
  if (!timeStr) return 0;
  const [h, m] = timeStr.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export const InteractiveTimeGrid: React.FC<InteractiveTimeGridProps> = ({
  activities,
  categories,
  selectedDay,
  onSelectDay,
  viewType = 'week',
  currentDate,
  onNavigateDate,
  onOpenAnnualProgrammer,
  onSaveActivity,
  onDeleteActivity,
  onToggleStatus,
  onOpenFullModal,
  onOpenCategoryManager,
  activeCategoryFilter: externalCategoryFilter,
  onSelectCategoryFilter: externalSetCategoryFilter,
  selectedActivityIds,
  onToggleSelectActivity,
  copiedActivitiesCount = 0,
  onPasteToDayColumn,
  onDuplicateActivity,
  dailyLogs = {},
  onOpenDailyLog,
  onOpenExportPeriodModal
}) => {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const gridContainerRef = useRef<HTMLDivElement>(null);

  const [isSelectionMode, setIsSelectionMode] = useState(false);

  const referenceDate = currentDate || new Date();
  const weekDays = getWeekDays(referenceDate);
  const weekDayMap = new Map(weekDays.map(d => [d.key, d]));

  // Hour height state (pixels per hour, user adjustable up to 380px for extra-wide slots)
  const [hourHeight, setHourHeight] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('planner_hour_height');
      if (saved) {
        const parsed = Number(saved);
        if (!isNaN(parsed) && parsed >= 40 && parsed <= 380) {
          return parsed;
        }
      }
    } catch {
      // ignore
    }
    return DEFAULT_HOUR_HEIGHT;
  });

  const updateHourHeight = (newVal: number) => {
    const clamped = Math.max(40, Math.min(380, newVal));
    if (scrollContainerRef.current) {
      const currentScroll = scrollContainerRef.current.scrollTop;
      const ratio = currentScroll / hourHeight;
      scrollContainerRef.current.scrollTop = ratio * clamped;
    }
    setHourHeight(clamped);
    try {
      localStorage.setItem('planner_hour_height', clamped.toString());
    } catch {
      // ignore
    }
  };

  // Category filter state
  const [internalCategoryFilter, setInternalCategoryFilter] = useState<string | null>(null);
  const activeCategoryFilter = externalCategoryFilter !== undefined ? externalCategoryFilter : internalCategoryFilter;
  const setActiveCategoryFilter = (catId: string | null) => {
    if (externalSetCategoryFilter) {
      externalSetCategoryFilter(catId);
    } else {
      setInternalCategoryFilter(catId);
    }
  };

  // 1. Drag-to-Create state
  const [isCreatingDrag, setIsCreatingDrag] = useState(false);
  const [dragCreateDay, setDragCreateDay] = useState<DayKey | null>(null);
  const [dragCreateDate, setDragCreateDate] = useState<string | null>(null);
  const [dragCreateStartMin, setDragCreateStartMin] = useState<number | null>(null);
  const [dragCreateCurrentMin, setDragCreateCurrentMin] = useState<number | null>(null);

  // Quick Create Dialog state
  const [pendingSelection, setPendingSelection] = useState<{
    day: DayKey;
    date: string;
    startMin: number;
    endMin: number;
  } | null>(null);
  const [quickTitle, setQuickTitle] = useState('');
  const [quickCategoryId, setQuickCategoryId] = useState<string>(categories[0]?.id || '');

  // 2. Drag-to-Move Existing Activity
  const [movingActivity, setMovingActivity] = useState<{
    activity: Activity;
    duration: number;
    startClientX: number;
    startClientY: number;
    initialStartMin: number;
    currentStartMin: number;
    currentDay: DayKey;
    currentDate: string;
    hasMoved: boolean;
  } | null>(null);

  // 3. Drag-to-Resize Existing Activity
  const [resizingActivity, setResizingActivity] = useState<{
    activity: Activity;
    initialEndMin: number;
    currentEndMin: number;
  } | null>(null);

  // Auto scroll to 07:30 on initial mount
  useEffect(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 7.5 * hourHeight;
    }
  }, []);

  // Update quick category if categories change
  useEffect(() => {
    if (!categories.some(c => c.id === quickCategoryId)) {
      setQuickCategoryId(categories[0]?.id || '');
    }
  }, [categories, quickCategoryId]);

  // Filter activities
  const filteredActivities = activeCategoryFilter
    ? activities.filter(a => a.categoryId === activeCategoryFilter)
    : activities;

  // Days to show: all 7 if 'week', only selectedDay if 'day'
  const displayedDays = viewType === 'week'
    ? weekDays
    : weekDays.filter(d => d.key === selectedDay);

  // Helper: Calculate minutes and day from MouseEvent on the grid
  const getMinutesFromClientY = (trackElem: HTMLElement, clientY: number): number => {
    const rect = trackElem.getBoundingClientRect();
    const relativeY = clientY - rect.top;
    const clampedY = Math.max(0, Math.min(TOTAL_HOURS * hourHeight, relativeY));
    const rawMinutes = (clampedY / hourHeight) * 60;
    const snapped = Math.round(rawMinutes / 15) * 15;
    return Math.max(0, Math.min(24 * 60, snapped));
  };

  // Helper: Find day column under cursor
  const getDayFromClientX = (clientX: number): { key: DayKey; date: string } => {
    if (viewType === 'day') {
      const match = weekDayMap.get(selectedDay);
      return { key: selectedDay, date: match ? match.date : formatDateISO(referenceDate) };
    }
    const dayElements = document.querySelectorAll<HTMLElement>('[data-day-track]');
    for (const elem of Array.from(dayElements)) {
      const rect = elem.getBoundingClientRect();
      if (clientX >= rect.left && clientX <= rect.right) {
        const day = elem.getAttribute('data-day-track') as DayKey;
        const colDate = elem.getAttribute('data-day-date') || '';
        if (day) return { key: day, date: colDate };
      }
    }
    const fallback = weekDayMap.get(selectedDay);
    return { key: selectedDay, date: fallback ? fallback.date : formatDateISO(referenceDate) };
  };

  // Global mousemove and mouseup listeners for drag-move and resize
  useEffect(() => {
    const handleWindowMouseMove = (e: MouseEvent) => {
      // 1. Moving Activity
      if (movingActivity) {
        const { key: targetDay, date: targetDate } = getDayFromClientX(e.clientX);
        const trackElem = document.querySelector<HTMLElement>(`[data-day-track="${targetDay}"]`);

        if (trackElem) {
          const rect = trackElem.getBoundingClientRect();
          const relativeY = e.clientY - rect.top;
          const rawMinutes = (relativeY / hourHeight) * 60;
          const deltaX = Math.abs(e.clientX - movingActivity.startClientX);
          const deltaY = Math.abs(e.clientY - movingActivity.startClientY);
          const hasMoved = deltaX > 5 || deltaY > 5 || movingActivity.hasMoved;

          const snapped = Math.round(rawMinutes / 15) * 15;
          const maxStart = 24 * 60 - movingActivity.duration;
          const clampedStart = Math.max(0, Math.min(maxStart, snapped));

          setMovingActivity(prev => prev ? {
            ...prev,
            hasMoved,
            currentDay: targetDay,
            currentDate: targetDate,
            currentStartMin: clampedStart
          } : null);
        }
      }

      // 2. Resizing Activity
      if (resizingActivity) {
        const targetDay = resizingActivity.activity.day;
        const trackElem = document.querySelector<HTMLElement>(`[data-day-track="${targetDay}"]`);
        if (trackElem) {
          const rect = trackElem.getBoundingClientRect();
          const relativeY = e.clientY - rect.top;
          const rawMinutes = (relativeY / hourHeight) * 60;
          const snapped = Math.round(rawMinutes / 15) * 15;
          const startMin = timeStringToMinutes(resizingActivity.activity.startTime);
          const clampedEnd = Math.max(startMin + 15, Math.min(24 * 60, snapped));

          setResizingActivity(prev => prev ? {
            ...prev,
            currentEndMin: clampedEnd
          } : null);
        }
      }
    };

    const handleWindowMouseUp = () => {
      // Finish moving
      if (movingActivity) {
        if (movingActivity.hasMoved) {
          const newStartTime = minutesToTimeString(movingActivity.currentStartMin);
          const newEndTime = minutesToTimeString(movingActivity.currentStartMin + movingActivity.duration);
          
          onSaveActivity({
            ...movingActivity.activity,
            day: movingActivity.currentDay,
            date: movingActivity.currentDate,
            startTime: newStartTime,
            endTime: newEndTime
          });
        }
        setMovingActivity(null);
      }

      // Finish resizing
      if (resizingActivity) {
        const newEndTime = minutesToTimeString(resizingActivity.currentEndMin);
        onSaveActivity({
          ...resizingActivity.activity,
          endTime: newEndTime
        });
        setResizingActivity(null);
      }
    };

    if (movingActivity || resizingActivity) {
      window.addEventListener('mousemove', handleWindowMouseMove);
      window.addEventListener('mouseup', handleWindowMouseUp);
      return () => {
        window.removeEventListener('mousemove', handleWindowMouseMove);
        window.removeEventListener('mouseup', handleWindowMouseUp);
      };
    }
  }, [movingActivity, resizingActivity, onSaveActivity, viewType, selectedDay, hourHeight]);

  // Track Drag-to-Create Handlers
  const handleTrackMouseDown = (day: DayKey, dateStr: string, e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0 || movingActivity || resizingActivity) return;
    const trackElem = e.currentTarget;
    const minutes = getMinutesFromClientY(trackElem, e.clientY);

    setIsCreatingDrag(true);
    setDragCreateDay(day);
    setDragCreateDate(dateStr);
    setDragCreateStartMin(minutes);
    setDragCreateCurrentMin(minutes + 30);
    setPendingSelection(null);
  };

  const handleTrackMouseMove = (day: DayKey, e: React.MouseEvent<HTMLDivElement>) => {
    if (!isCreatingDrag || dragCreateDay !== day || dragCreateStartMin === null) return;
    const trackElem = e.currentTarget;
    const minutes = getMinutesFromClientY(trackElem, e.clientY);
    setDragCreateCurrentMin(minutes);
  };

  const handleTrackMouseUp = (day: DayKey, dateStr: string) => {
    if (!isCreatingDrag || dragCreateDay !== day || dragCreateStartMin === null || dragCreateCurrentMin === null) {
      setIsCreatingDrag(false);
      return;
    }

    const min1 = Math.min(dragCreateStartMin, dragCreateCurrentMin);
    let min2 = Math.max(dragCreateStartMin, dragCreateCurrentMin);
    if (min2 - min1 < 30) {
      min2 = Math.min(24 * 60, min1 + 30);
    }

    setIsCreatingDrag(false);
    setDragCreateDay(null);
    setDragCreateDate(null);
    setDragCreateStartMin(null);
    setDragCreateCurrentMin(null);

    setPendingSelection({
      day,
      date: dateStr,
      startMin: min1,
      endMin: min2
    });
    setQuickTitle('');
  };

  // Quick slot click
  const handleSlotClick = (day: DayKey, dateStr: string, hour: number) => {
    if (isCreatingDrag || movingActivity || resizingActivity) return;
    setPendingSelection({
      day,
      date: dateStr,
      startMin: hour * 60,
      endMin: Math.min(24 * 60, (hour + 1) * 60)
    });
    setQuickTitle('');
  };

  // Start dragging an activity card
  const handleActivityCardMouseDown = (act: Activity, dayDate: string, e: React.MouseEvent) => {
    if (e.button !== 0) return;
    e.stopPropagation();

    const startMin = timeStringToMinutes(act.startTime);
    const endMin = timeStringToMinutes(act.endTime);
    const duration = Math.max(15, endMin - startMin);

    setMovingActivity({
      activity: act,
      duration,
      startClientX: e.clientX,
      startClientY: e.clientY,
      initialStartMin: startMin,
      currentStartMin: startMin,
      currentDay: act.day,
      currentDate: act.date || dayDate,
      hasMoved: false
    });
  };

  // Start resizing bottom edge
  const handleResizeHandleMouseDown = (act: Activity, e: React.MouseEvent) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const endMin = timeStringToMinutes(act.endTime);

    setResizingActivity({
      activity: act,
      initialEndMin: endMin,
      currentEndMin: endMin
    });
  };

  // Quick save activity
  const handleQuickCreate = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!pendingSelection) return;
    const finalTitle = (quickTitle || 'Nuova attività').trim();

    onSaveActivity({
      day: pendingSelection.day,
      date: pendingSelection.date,
      title: finalTitle,
      startTime: minutesToTimeString(pendingSelection.startMin),
      endTime: minutesToTimeString(pendingSelection.endMin),
      categoryId: quickCategoryId || categories[0]?.id || 'cat-generale',
      status: 'planned'
    });

    setPendingSelection(null);
    setQuickTitle('');
  };

  // Current time line
  const now = new Date();
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const currentTopY = (currentMinutes / 60) * hourHeight;
  const todayISO = formatDateISO(now);

  return (
    <div className="bg-white border border-slate-200 rounded-2xl shadow-xs flex flex-col overflow-hidden">
      
      {/* 1. Date Navigation & Week Toolbar */}
      <div className="p-3 sm:p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2">
          {onNavigateDate && (
            <>
              <button
                type="button"
                onClick={() => onNavigateDate(addWeeks(referenceDate, -1))}
                className="p-1.5 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 transition-colors shadow-2xs"
                title="Settimana precedente"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <h2 className="text-sm sm:text-base font-extrabold text-slate-900 min-w-[200px] text-center">
                {formatWeekTitle(referenceDate)}
              </h2>

              <button
                type="button"
                onClick={() => onNavigateDate(addWeeks(referenceDate, 1))}
                className="p-1.5 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 transition-colors shadow-2xs"
                title="Settimana successiva"
              >
                <ChevronRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => onNavigateDate(new Date())}
                className="px-2.5 py-1 text-xs font-bold text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-100 transition-colors shadow-2xs"
              >
                Oggi
              </button>

              {/* Native Date Picker shortcut to jump to any date */}
              <div className="relative flex items-center ml-1">
                <input
                  type="date"
                  value={formatDateISO(referenceDate)}
                  onChange={(e) => {
                    if (e.target.value) {
                      onNavigateDate(parseDateISO(e.target.value));
                    }
                  }}
                  className="bg-white border border-slate-200 text-slate-700 text-xs font-semibold px-2 py-1 rounded-xl shadow-2xs cursor-pointer hover:bg-slate-50"
                  title="Seleziona una data per navigare nel calendario"
                />
              </div>
            </>
          )}
        </div>

        <div className="flex items-center gap-2">
          {onToggleSelectActivity && (
            <button
              type="button"
              onClick={() => setIsSelectionMode(!isSelectionMode)}
              className={`px-3 py-1.5 text-xs font-bold rounded-xl border transition-colors flex items-center gap-1.5 shadow-2xs ${
                isSelectionMode || (selectedActivityIds && selectedActivityIds.size > 0)
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
              title="Attiva la selezione multipla per copiare o eliminare eventi"
            >
              <CheckSquare className="w-3.5 h-3.5" />
              <span>
                {selectedActivityIds && selectedActivityIds.size > 0
                  ? `${selectedActivityIds.size} Selezionati`
                  : 'Seleziona eventi'}
              </span>
            </button>
          )}

          {/* Quick Export ZIP button */}
          {onOpenExportPeriodModal && (
            <button
              type="button"
              onClick={onOpenExportPeriodModal}
              className="px-3 py-1.5 text-xs font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-xl transition-colors flex items-center gap-1.5 shadow-2xs cursor-pointer"
              title="Esporta il periodo selezionato in archivio compresso (.ZIP)"
            >
              <Archive className="w-3.5 h-3.5 text-indigo-600" />
              <span>Esporta .ZIP</span>
            </button>
          )}

          {/* Quick Annual Programming button */}
          {onOpenAnnualProgrammer && (
            <button
              type="button"
              onClick={onOpenAnnualProgrammer}
              className="px-3 py-1.5 text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-xl transition-colors flex items-center gap-1.5 shadow-2xs"
              title="Clona questa settimana per tutto l'anno o programma routine ricorrenti"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              <span>Programma per l'Anno</span>
            </button>
          )}
        </div>
      </div>

      {/* 2. Category Filter & Management Bar */}
      <div className="p-3 border-b border-slate-200 bg-white flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-xs font-semibold text-slate-500 mr-1">Filtra:</span>
          
          <button
            onClick={() => setActiveCategoryFilter(null)}
            className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
              activeCategoryFilter === null
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
            }`}
          >
            Tutte ({activities.length})
          </button>

          {categories.map(cat => {
            const count = activities.filter(a => a.categoryId === cat.id).length;
            const isSelected = activeCategoryFilter === cat.id;
            return (
              <button
                key={cat.id}
                onClick={() => setActiveCategoryFilter(isSelected ? null : cat.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition-all border ${
                  isSelected
                    ? 'ring-2 ring-slate-800 text-slate-900 bg-white border-slate-400 shadow-2xs'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: cat.color }}
                />
                <span>{cat.name}</span>
                <span className="text-slate-400 font-normal">({count})</span>
              </button>
            );
          })}
        </div>

        <button
          onClick={onOpenCategoryManager}
          className="text-xs font-semibold text-blue-600 hover:text-blue-700 hover:underline px-2 py-1"
        >
          + Gestisci Categorie
        </button>
      </div>

      {/* 3. Hour Height / Zoom Controls Bar */}
      <div className="px-3 py-2 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between gap-2 flex-wrap text-xs">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 font-semibold text-slate-700">
            <Clock className="w-3.5 h-3.5 text-blue-600" />
            <span>Altezza ore:</span>
          </div>

          <div className="flex items-center gap-1 bg-white border border-slate-200 p-0.5 rounded-lg shadow-2xs overflow-x-auto">
            {[
              { label: 'Compatta', height: 48 },
              { label: 'Normale', height: 64 },
              { label: 'Media', height: 96 },
              { label: 'Ampia', height: 130 },
              { label: 'Spaziosa', height: 180 },
              { label: 'Gigante', height: 260 },
              { label: 'Massima', height: 360 },
            ].map(preset => (
              <button
                key={preset.height}
                type="button"
                onClick={() => updateHourHeight(preset.height)}
                className={`px-2 py-1 rounded-md text-[11px] font-bold transition-colors whitespace-nowrap cursor-pointer ${
                  Math.abs(hourHeight - preset.height) < 10
                    ? 'bg-slate-900 text-white shadow-2xs'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        {/* Zoom slider & buttons */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => updateHourHeight(hourHeight - 16)}
            disabled={hourHeight <= 42}
            className="p-1 rounded-md hover:bg-slate-200 text-slate-600 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
            title="Diminuisci altezza oraria (-)"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>

          <div className="flex items-center gap-1.5">
            <input
              type="range"
              min="40"
              max="360"
              step="4"
              value={hourHeight}
              onChange={e => updateHourHeight(Number(e.target.value))}
              className="w-20 sm:w-32 accent-slate-900 h-1.5 bg-slate-200 rounded-lg cursor-pointer"
              title={`Scala altezza: ${hourHeight}px per ora`}
            />
            <span className="text-[11px] font-mono text-slate-500 min-w-[38px] text-right font-bold">
              {hourHeight}px
            </span>
          </div>

          <button
            type="button"
            onClick={() => updateHourHeight(hourHeight + 16)}
            disabled={hourHeight >= 360}
            className="p-1 rounded-md hover:bg-slate-200 text-slate-600 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
            title="Aumenta altezza oraria (+)"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* 4. Grid Container */}
      <div 
        ref={scrollContainerRef}
        className="overflow-x-auto overflow-y-auto max-h-[78vh] select-none relative bg-white"
      >
        <div 
          ref={gridContainerRef}
          className="min-w-[700px] sm:min-w-full flex flex-col"
        >
          
          {/* Header row with Days */}
          <div className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 flex">
            {/* Time label corner */}
            <div className="w-14 sm:w-16 shrink-0 border-r border-slate-200 p-2 text-center text-xs font-bold text-slate-400 uppercase">
              Ora
            </div>

            {/* Day columns */}
            <div className="flex-1 grid" style={{ gridTemplateColumns: `repeat(${displayedDays.length}, minmax(0, 1fr))` }}>
              {displayedDays.map(day => {
                const isSelected = day.key === selectedDay;
                const isDayToday = day.date === todayISO;
                
                const dayActs = activities.filter(a => {
                  if (a.date) return a.date === day.date;
                  return a.day === day.key;
                });
                const completedCount = dayActs.filter(a => a.status === 'completed').length;

                return (
                  <div
                    key={day.key}
                    onClick={() => onSelectDay(day.key)}
                    className={`p-2.5 text-center border-r border-slate-200 cursor-pointer transition-colors ${
                      isSelected ? 'bg-blue-50/70 border-b-2 border-b-blue-600' : 'hover:bg-slate-100/50'
                    }`}
                  >
                    <div className="flex items-center justify-center gap-1.5">
                      <span className={`text-xs font-bold tracking-tight ${
                        isSelected ? 'text-blue-700' : isDayToday ? 'text-slate-900 font-extrabold' : 'text-slate-700'
                      }`}>
                        {day.name} {day.dayNumber} {day.monthShort}
                      </span>
                      {isDayToday && (
                        <span className="w-2 h-2 rounded-full bg-blue-600" title="Oggi" />
                      )}
                    </div>

                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {completedCount}/{dayActs.length} completate
                    </div>

                    {/* Daily Log & Wellness Button / Badge */}
                    {onOpenDailyLog && (() => {
                      const dayLog = dailyLogs[day.date];
                      const hasNote = Boolean(dayLog?.note && dayLog.note.trim());
                      const hasSleep = typeof dayLog?.sleepHours === 'number' && dayLog.sleepHours > 0;
                      const hasFiles = Boolean(dayLog?.attachments && dayLog.attachments.length > 0);
                      const hasAnyLog = hasNote || hasSleep || hasFiles;

                      return (
                        <div className="mt-1 flex items-center justify-center gap-1 flex-wrap">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenDailyLog(day.date);
                            }}
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold transition-all cursor-pointer ${
                              hasAnyLog
                                ? 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 shadow-2xs'
                                : 'bg-slate-100 hover:bg-slate-200 text-slate-600 border border-slate-200/80'
                            }`}
                            title={`Diario, note e file sonno/stress per ${day.name} ${day.dayNumber}`}
                          >
                            {hasSleep ? (
                              <>
                                <Moon className="w-3 h-3 text-indigo-600" />
                                <span>{dayLog?.sleepHours}h</span>
                              </>
                            ) : (
                              <>
                                <FileText className="w-3 h-3 text-indigo-600" />
                                <span>{hasNote ? 'Nota' : '+ Diario'}</span>
                              </>
                            )}

                            {hasFiles && (
                              <span className="inline-flex items-center gap-0.5 text-indigo-700 font-extrabold ml-0.5">
                                <Paperclip className="w-2.5 h-2.5" />
                                <span>{dayLog?.attachments.length}</span>
                              </span>
                            )}
                          </button>
                        </div>
                      );
                    })()}

                    {copiedActivitiesCount > 0 && onPasteToDayColumn && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onPasteToDayColumn(day.date, day.key);
                        }}
                        className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow-2xs transition-colors cursor-pointer"
                        title={`Incolla ${copiedActivitiesCount} attività in ${day.name} ${day.dayNumber}`}
                      >
                        <ClipboardPaste className="w-3 h-3" />
                        <span>Incolla ({copiedActivitiesCount})</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Grid Body */}
          <div className="flex relative" style={{ height: `${TOTAL_HOURS * hourHeight}px` }}>
            
            {/* Left Time Gutter */}
            <div className="w-14 sm:w-16 shrink-0 border-r border-slate-200 bg-slate-50/70 sticky left-0 z-10 select-none">
              {Array.from({ length: TOTAL_HOURS }).map((_, i) => {
                const hour = START_HOUR + i;
                const timeStr = `${hour.toString().padStart(2, '0')}:00`;
                const q1TimeStr = `${hour.toString().padStart(2, '0')}:15`;
                const halfTimeStr = `${hour.toString().padStart(2, '0')}:30`;
                const q3TimeStr = `${hour.toString().padStart(2, '0')}:45`;
                return (
                  <div
                    key={hour}
                    className="border-b border-slate-100 flex flex-col justify-between items-end pr-2 pt-1 text-xs text-slate-400 font-medium relative"
                    style={{ height: `${hourHeight}px` }}
                  >
                    <span>{timeStr}</span>
                    {hourHeight >= 160 && (
                      <span className="text-[10px] text-slate-300 font-normal absolute top-1/4 -translate-y-1/2 right-2">
                        {q1TimeStr}
                      </span>
                    )}
                    {hourHeight >= 76 && (
                      <span className={`text-[10px] text-slate-300 font-normal ${hourHeight >= 160 ? 'absolute top-1/2 -translate-y-1/2 right-2' : 'pb-0.5'}`}>
                        {halfTimeStr}
                      </span>
                    )}
                    {hourHeight >= 160 && (
                      <span className="text-[10px] text-slate-300 font-normal absolute top-3/4 -translate-y-1/2 right-2">
                        {q3TimeStr}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Day tracks */}
            <div 
              className="flex-1 grid relative bg-white" 
              style={{ gridTemplateColumns: `repeat(${displayedDays.length}, minmax(0, 1fr))` }}
            >
              {/* Horizontal hour lines */}
              <div className="absolute inset-0 pointer-events-none">
                {Array.from({ length: TOTAL_HOURS }).map((_, i) => (
                  <div
                    key={i}
                    className="border-b border-slate-200/80 relative"
                    style={{ height: `${hourHeight}px` }}
                  >
                    {/* Quarter hour line at 15 mins if extra large */}
                    {hourHeight >= 160 && (
                      <div className="absolute top-1/4 left-0 right-0 border-b border-dotted border-slate-100" />
                    )}
                    {/* Half hour dotted line */}
                    <div className="absolute top-1/2 left-0 right-0 border-b border-dotted border-slate-200/70" />
                    {/* Quarter hour line at 45 mins if extra large */}
                    {hourHeight >= 160 && (
                      <div className="absolute top-3/4 left-0 right-0 border-b border-dotted border-slate-100" />
                    )}
                  </div>
                ))}
              </div>

              {/* Columns for each day */}
              {displayedDays.map(day => {
                const isSelected = day.key === selectedDay;
                const isDayToday = day.date === todayISO;
                
                const dayActs = filteredActivities.filter(a => {
                  if (a.date) return a.date === day.date;
                  return a.day === day.key;
                });

                // Drag-to-create active on this day
                const isCurrentlyCreating = isCreatingDrag && dragCreateDay === day.key && dragCreateStartMin !== null && dragCreateCurrentMin !== null;
                const dragMin1 = isCurrentlyCreating ? Math.min(dragCreateStartMin!, dragCreateCurrentMin!) : 0;
                const dragMin2 = isCurrentlyCreating ? Math.max(dragCreateStartMin!, dragCreateCurrentMin!) : 0;
                const dragDuration = isCurrentlyCreating ? Math.max(15, dragMin2 - dragMin1) : 0;

                // Moving activity preview target on this day
                const isMoveTargetDay = movingActivity && movingActivity.hasMoved && movingActivity.currentDay === day.key;

                return (
                  <div
                    key={day.key}
                    data-day-track={day.key}
                    data-day-date={day.date}
                    onMouseDown={e => handleTrackMouseDown(day.key, day.date, e)}
                    onMouseMove={e => handleTrackMouseMove(day.key, e)}
                    onMouseUp={() => handleTrackMouseUp(day.key, day.date)}
                    className={`relative border-r border-slate-200 cursor-pointer ${
                      isSelected ? 'bg-blue-50/20' : ''
                    }`}
                    style={{ height: `${TOTAL_HOURS * hourHeight}px` }}
                  >
                    {/* Clickable slot helpers */}
                    {Array.from({ length: TOTAL_HOURS }).map((_, h) => (
                      <div
                        key={h}
                        onClick={() => handleSlotClick(day.key, day.date, h)}
                        className="absolute left-0 right-0 hover:bg-blue-50/40 transition-colors"
                        style={{
                          top: `${h * hourHeight}px`,
                          height: `${hourHeight}px`
                        }}
                      />
                    ))}

                    {/* Drag-to-Create Ghost Rectangle */}
                    {isCurrentlyCreating && (
                      <div
                        className="absolute left-1 right-1 rounded-xl bg-blue-500/20 border-2 border-dashed border-blue-500 z-30 p-2 pointer-events-none flex flex-col justify-between"
                        style={{
                          top: `${(dragMin1 / 60) * hourHeight}px`,
                          height: `${(dragDuration / 60) * hourHeight}px`
                        }}
                      >
                        <span className="text-[11px] font-bold text-blue-900">
                          {minutesToTimeString(dragMin1)} - {minutesToTimeString(dragMin2)}
                        </span>
                        <span className="text-[10px] text-blue-700 font-medium">
                          Rilascia per creare
                        </span>
                      </div>
                    )}

                    {/* Drag-to-Move Ghost Preview */}
                    {isMoveTargetDay && (
                      <div
                        className="absolute left-1 right-1 rounded-xl bg-amber-500/20 border-2 border-dashed border-amber-600 z-30 p-2 pointer-events-none"
                        style={{
                          top: `${(movingActivity.currentStartMin / 60) * hourHeight}px`,
                          height: `${(movingActivity.duration / 60) * hourHeight}px`
                        }}
                      >
                        <span className="text-xs font-bold text-amber-900 truncate block">
                          Sposta: {minutesToTimeString(movingActivity.currentStartMin)} - {minutesToTimeString(movingActivity.currentStartMin + movingActivity.duration)}
                        </span>
                      </div>
                    )}

                    {/* Render Activity Cards */}
                    {dayActs.map(act => {
                      const startMin = timeStringToMinutes(act.startTime);
                      const endMin = timeStringToMinutes(act.endTime);
                      
                      // Check if currently resizing this activity
                      const effectiveEndMin = resizingActivity && resizingActivity.activity.id === act.id
                        ? resizingActivity.currentEndMin
                        : endMin;

                      const duration = Math.max(15, effectiveEndMin - startMin);
                      const topPx = (startMin / 60) * hourHeight;
                      const heightPx = (duration / 60) * hourHeight;

                      const category = categories.find(c => c.id === act.categoryId);
                      const catColor = category?.color || '#3b82f6';
                      const isCompleted = act.status === 'completed';
                      const isBeingMoved = movingActivity && movingActivity.activity.id === act.id;
                      const isActSelected = selectedActivityIds?.has(act.id) ?? false;

                      return (
                        <div
                          key={act.id}
                          onMouseDown={e => handleActivityCardMouseDown(act, day.date, e)}
                          onClick={e => {
                            e.stopPropagation();
                            if (isSelectionMode && onToggleSelectActivity) {
                              onToggleSelectActivity(act.id);
                            } else {
                              onOpenFullModal(day.key, act.startTime, act.endTime, act, act.date || day.date);
                            }
                          }}
                          className={`absolute left-1.5 right-1.5 rounded-xl border p-2 transition-shadow select-none group flex flex-col justify-between overflow-hidden cursor-grab active:cursor-grabbing ${
                            isCompleted
                              ? 'bg-slate-100/95 border-slate-300/80 text-slate-500 shadow-2xs opacity-85'
                              : 'bg-white shadow-xs hover:shadow-md'
                          } ${isBeingMoved ? 'opacity-40 ring-2 ring-blue-500' : ''} ${
                            isActSelected ? 'ring-2 ring-blue-600 bg-blue-50/50 shadow-md' : ''
                          }`}
                          style={{
                            top: `${topPx}px`,
                            height: `${heightPx}px`,
                            borderLeftWidth: '5px',
                            borderLeftColor: catColor,
                            zIndex: isBeingMoved ? 35 : isActSelected ? 25 : 15
                          }}
                        >
                          {/* Card Content Top Header */}
                          <div className="flex items-start justify-between gap-1 overflow-hidden">
                            <div className="min-w-0 flex-1 flex items-start">
                              {/* Selection Checkbox */}
                              {onToggleSelectActivity && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onToggleSelectActivity(act.id);
                                  }}
                                  className={`p-0.5 rounded-md transition-colors mr-1 shrink-0 ${
                                    isActSelected 
                                      ? 'text-blue-600 bg-blue-100 hover:bg-blue-200' 
                                      : isSelectionMode 
                                      ? 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'
                                      : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100 opacity-0 group-hover:opacity-100'
                                  }`}
                                  title={isActSelected ? 'Deseleziona' : 'Seleziona per copiare'}
                                >
                                  {isActSelected ? (
                                    <CheckSquare className="w-3.5 h-3.5 text-blue-600" />
                                  ) : (
                                    <Square className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              )}

                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5">
                                  <span className={`font-bold text-xs leading-tight truncate ${
                                    isCompleted ? 'line-through text-slate-500' : 'text-slate-900'
                                  }`}>
                                    {act.title}
                                  </span>
                                </div>

                                <div className="text-[11px] font-medium text-slate-500 flex items-center gap-1 mt-0.5">
                                  <Clock className="w-3 h-3 text-slate-400 shrink-0" />
                                  <span>{act.startTime} - {act.endTime}</span>
                                </div>
                              </div>
                            </div>

                            {/* Status, Duplicate & Delete action buttons */}
                            <div 
                              className="flex items-center gap-0.5 shrink-0"
                              onClick={e => e.stopPropagation()}
                            >
                              {onDuplicateActivity && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onDuplicateActivity(act);
                                  }}
                                  className="p-1 rounded-md text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors opacity-80 group-hover:opacity-100"
                                  title="Duplica subito questa attività"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onToggleStatus(act.id);
                                }}
                                className={`p-1 rounded-md transition-colors ${
                                  isCompleted 
                                    ? 'text-emerald-600 bg-emerald-50 hover:bg-emerald-100' 
                                    : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'
                                }`}
                                title={isCompleted ? 'Segna come da fare' : 'Segna come completata'}
                              >
                                {isCompleted ? (
                                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                                ) : (
                                  <Circle className="w-4 h-4" />
                                )}
                              </button>

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onDeleteActivity(act.id);
                                }}
                                className="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors opacity-80 group-hover:opacity-100"
                                title="Elimina attività"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {/* Middle: Notes & Category Pill */}
                          {(heightPx >= 58 || hourHeight >= 70) && (
                            <div className="mt-1 flex flex-col gap-1 overflow-hidden">
                              {/* Category Pill */}
                              {category && (
                                <div className="flex items-center gap-1">
                                  <span
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold text-white max-w-full truncate shadow-2xs"
                                    style={{ backgroundColor: catColor }}
                                  >
                                    {category.name}
                                  </span>
                                </div>
                              )}

                              {/* Notes preview if present */}
                              {act.notes && heightPx >= 75 && (
                                <p className="text-[10px] text-slate-500 line-clamp-2 italic leading-tight flex items-start gap-1">
                                  <FileText className="w-2.5 h-2.5 text-slate-400 shrink-0 mt-0.5" />
                                  <span className="truncate">{act.notes}</span>
                                </p>
                              )}
                            </div>
                          )}

                          {/* Resize Handle at Bottom */}
                          <div
                            onMouseDown={e => handleResizeHandleMouseDown(act, e)}
                            className="absolute bottom-0 left-0 right-0 h-2.5 cursor-ns-resize hover:bg-slate-300/40 flex items-center justify-center transition-colors group-hover:block"
                            title="Trascina per allungare o accorciare la durata"
                          >
                            <div className="w-6 h-1 rounded-full bg-slate-300 opacity-60 group-hover:opacity-100" />
                          </div>
                        </div>
                      );
                    })}

                    {/* Current Time Indicator Red/Blue Line */}
                    {isDayToday && (
                      <div
                        className="absolute left-0 right-0 z-20 pointer-events-none flex items-center"
                        style={{ top: `${currentTopY}px` }}
                      >
                        <span className="w-2 h-2 rounded-full bg-rose-600 -ml-1 shrink-0 shadow-xs" />
                        <div className="flex-1 border-b-2 border-rose-500" />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

        </div>
      </div>

      {/* Quick Create Dialog Popover */}
      {pendingSelection && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-2xs animate-in fade-in"
          onClick={() => setPendingSelection(null)}
        >
          <div 
            className="bg-white rounded-2xl shadow-xl border border-slate-200 p-4 max-w-sm w-full space-y-3"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div>
                <h4 className="font-bold text-slate-900 text-sm">
                  Nuova Attività Rapida
                </h4>
                <p className="text-xs text-slate-500 font-medium">
                  {pendingSelection.date} ({pendingSelection.day.toUpperCase()}) · {minutesToTimeString(pendingSelection.startMin)} - {minutesToTimeString(pendingSelection.endMin)}
                </p>
              </div>
              <button
                onClick={() => setPendingSelection(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleQuickCreate} className="space-y-3">
              <div>
                <input
                  type="text"
                  autoFocus
                  value={quickTitle}
                  onChange={e => setQuickTitle(e.target.value)}
                  placeholder="Nome attività (es. Studio, Allenamento, Riunione...)"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                  Categoria
                </label>
                <div className="flex flex-wrap gap-1">
                  {categories.map(cat => {
                    const isSelected = quickCategoryId === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setQuickCategoryId(cat.id)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border transition-all ${
                          isSelected
                            ? 'ring-2 ring-slate-800 bg-white border-slate-400'
                            : 'bg-slate-100 text-slate-600 border-transparent hover:bg-slate-200'
                        }`}
                      >
                        <span className="w-2 h-2 rounded-full" style={{ backgroundColor: cat.color }} />
                        <span>{cat.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    const sel = pendingSelection;
                    setPendingSelection(null);
                    onOpenFullModal(
                      sel.day, 
                      minutesToTimeString(sel.startMin), 
                      minutesToTimeString(sel.endMin), 
                      undefined,
                      sel.date
                    );
                  }}
                  className="text-xs text-blue-600 hover:text-blue-800 font-semibold"
                >
                  Più dettagli...
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPendingSelection(null)}
                    className="px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
                  >
                    Annulla
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-xs"
                  >
                    Crea
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};
