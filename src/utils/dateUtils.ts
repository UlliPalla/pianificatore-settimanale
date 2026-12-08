import { DayKey } from '../types';

export const ITALIAN_MONTHS = [
  'Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno',
  'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre'
];

export const ITALIAN_MONTHS_SHORT = [
  'Gen', 'Feb', 'Mar', 'Apr', 'Mag', 'Giu',
  'Lug', 'Ago', 'Set', 'Ott', 'Nov', 'Dic'
];

export const ITALIAN_DAYS_ORDERED: { key: DayKey; name: string; short: string }[] = [
  { key: 'lun', name: 'Lunedì', short: 'Lun' },
  { key: 'mar', name: 'Martedì', short: 'Mar' },
  { key: 'mer', name: 'Mercoledì', short: 'Mer' },
  { key: 'gio', name: 'Giovedì', short: 'Gio' },
  { key: 'ven', name: 'Venerdì', short: 'Ven' },
  { key: 'sab', name: 'Sabato', short: 'Sab' },
  { key: 'dom', name: 'Domenica', short: 'Dom' },
];

export const JS_DAY_TO_KEY: Record<number, DayKey> = {
  1: 'lun',
  2: 'mar',
  3: 'mer',
  4: 'gio',
  5: 'ven',
  6: 'sab',
  0: 'dom'
};

export const KEY_TO_JS_DAY: Record<DayKey, number> = {
  lun: 1,
  mar: 2,
  mer: 3,
  gio: 4,
  ven: 5,
  sab: 6,
  dom: 0
};

// Formats a Date object to YYYY-MM-DD in local time
export function formatDateISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

// Parses a YYYY-MM-DD string to local midday Date to prevent timezone edge shifts
export function parseDateISO(isoString: string): Date {
  if (!isoString) return new Date();
  const parts = isoString.split('-').map(Number);
  if (parts.length === 3 && !isNaN(parts[0]) && !isNaN(parts[1]) && !isNaN(parts[2])) {
    return new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
  }
  return new Date();
}

// Gets the Monday of the week for a given Date
export function getMondayOfWeek(d: Date): Date {
  const date = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12, 0, 0);
  const day = date.getDay();
  // day 0 is Sunday, so diff is -6 days; otherwise diff is 1 - day
  const diff = day === 0 ? -6 : 1 - day;
  date.setDate(date.getDate() + diff);
  return date;
}

// Adds or subtracts days
export function addDays(date: Date, days: number): Date {
  const res = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12, 0, 0);
  res.setDate(res.getDate() + days);
  return res;
}

// Adds or subtracts weeks
export function addWeeks(date: Date, weeks: number): Date {
  return addDays(date, weeks * 7);
}

// Adds or subtracts months
export function addMonths(date: Date, months: number): Date {
  const res = new Date(date.getFullYear(), date.getMonth() + months, 1, 12, 0, 0);
  // Cap to last day of month if original day exceeds month limit
  const maxDay = new Date(res.getFullYear(), res.getMonth() + 1, 0).getDate();
  res.setDate(Math.min(date.getDate(), maxDay));
  return res;
}

// Gets week number (ISO 8601)
export function getWeekNumber(date: Date): number {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
}

export interface WeekDayInfo {
  key: DayKey;
  date: string; // 'YYYY-MM-DD'
  dayNumber: number; // 1..31
  monthName: string;
  monthShort: string;
  name: string; // 'Lunedì'
  short: string; // 'Lun'
  isToday: boolean;
  fullDate: Date;
}

// Returns the 7 days of the week for any date
export function getWeekDays(referenceDate: Date): WeekDayInfo[] {
  const monday = getMondayOfWeek(referenceDate);
  const todayISO = formatDateISO(new Date());

  return Array.from({ length: 7 }).map((_, i) => {
    const current = addDays(monday, i);
    const iso = formatDateISO(current);
    const dayKey = JS_DAY_TO_KEY[current.getDay()];
    const info = ITALIAN_DAYS_ORDERED.find(d => d.key === dayKey) || ITALIAN_DAYS_ORDERED[i];

    return {
      key: dayKey,
      date: iso,
      dayNumber: current.getDate(),
      monthName: ITALIAN_MONTHS[current.getMonth()],
      monthShort: ITALIAN_MONTHS_SHORT[current.getMonth()],
      name: info.name,
      short: info.short,
      isToday: iso === todayISO,
      fullDate: current
    };
  });
}

// Formats a week range title: e.g. "5 - 11 Ottobre 2026 (Settimana 41)"
export function formatWeekTitle(referenceDate: Date): string {
  const days = getWeekDays(referenceDate);
  const first = days[0];
  const last = days[6];
  const weekNum = getWeekNumber(referenceDate);

  if (first.fullDate.getMonth() === last.fullDate.getMonth()) {
    return `${first.dayNumber} - ${last.dayNumber} ${last.monthName} ${last.fullDate.getFullYear()} · Sett. ${weekNum}`;
  } else if (first.fullDate.getFullYear() === last.fullDate.getFullYear()) {
    return `${first.dayNumber} ${first.monthShort} - ${last.dayNumber} ${last.monthShort} ${last.fullDate.getFullYear()} · Sett. ${weekNum}`;
  } else {
    return `${first.dayNumber} ${first.monthShort} ${first.fullDate.getFullYear()} - ${last.dayNumber} ${last.monthShort} ${last.fullDate.getFullYear()} · Sett. ${weekNum}`;
  }
}

// Formats a day title: e.g. "Lunedì 5 Ottobre 2026"
export function formatDayFullTitle(date: Date): string {
  const dayKey = JS_DAY_TO_KEY[date.getDay()];
  const info = ITALIAN_DAYS_ORDERED.find(d => d.key === dayKey);
  const dayName = info ? info.name : '';
  return `${dayName} ${date.getDate()} ${ITALIAN_MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

export interface MonthCalendarCell {
  date: string; // 'YYYY-MM-DD'
  dayNumber: number;
  dayKey: DayKey;
  isCurrentMonth: boolean;
  isToday: boolean;
  fullDate: Date;
}

// Generates the 35 or 42 grid cells for a month calendar
export function getMonthCalendarCells(year: number, month: number): MonthCalendarCell[] {
  const firstDayOfMonth = new Date(year, month, 1, 12, 0, 0);
  const lastDayOfMonth = new Date(year, month + 1, 0, 12, 0, 0);
  const todayISO = formatDateISO(new Date());

  // Determine starting Monday
  const startingMonday = getMondayOfWeek(firstDayOfMonth);

  const cells: MonthCalendarCell[] = [];
  let current = new Date(startingMonday);

  // We want full weeks until after the last day of the month
  while (current <= lastDayOfMonth || cells.length % 7 !== 0 || cells.length < 35) {
    const iso = formatDateISO(current);
    cells.push({
      date: iso,
      dayNumber: current.getDate(),
      dayKey: JS_DAY_TO_KEY[current.getDay()],
      isCurrentMonth: current.getMonth() === month,
      isToday: iso === todayISO,
      fullDate: new Date(current)
    });
    current = addDays(current, 1);
  }

  return cells;
}

// Calculates duration in minutes between two HH:MM strings
export function calculateMinutes(startTime: string, endTime: string): number {
  if (!startTime || !endTime) return 0;
  const [sh, sm] = startTime.split(':').map(Number);
  const [eh, em] = endTime.split(':').map(Number);
  const totalStart = (sh || 0) * 60 + (sm || 0);
  const totalEnd = (eh || 0) * 60 + (em || 0);
  return Math.max(0, totalEnd - totalStart);
}
