import { Activity, Category, DayKey, DailyLog } from '../types';
import { INITIAL_ACTIVITIES, INITIAL_CATEGORIES } from '../data/initialData';

const STORAGE_KEY_ACTIVITIES = 'planner_chiaro_activities_v2';
const STORAGE_KEY_CATEGORIES = 'planner_chiaro_categories_v2';
const STORAGE_KEY_SELECTED_DAY = 'planner_chiaro_day_v2';
const STORAGE_KEY_DAILY_LOGS = 'planner_chiaro_daily_logs_v1';

export function loadActivities(): Activity[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_ACTIVITIES);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch (err) {
    console.error('Errore caricamento attività', err);
  }
  return INITIAL_ACTIVITIES;
}

export function saveActivities(activities: Activity[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_ACTIVITIES, JSON.stringify(activities));
  } catch (err) {
    console.error('Errore salvataggio attività', err);
  }
}

export function loadCategories(): Category[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_CATEGORIES);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch (err) {
    console.error('Errore caricamento categorie', err);
  }
  return INITIAL_CATEGORIES;
}

export function saveCategories(categories: Category[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_CATEGORIES, JSON.stringify(categories));
  } catch (err) {
    console.error('Errore salvataggio categorie', err);
  }
}

export function loadSelectedDay(): DayKey {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_SELECTED_DAY);
    if (raw && ['lun', 'mar', 'mer', 'gio', 'ven', 'sab', 'dom'].includes(raw)) {
      return raw as DayKey;
    }
  } catch (err) {
    console.error('Errore caricamento giorno', err);
  }
  
  const jsDay = new Date().getDay();
  const map: Record<number, DayKey> = {
    1: 'lun', 2: 'mar', 3: 'mer', 4: 'gio', 5: 'ven', 6: 'sab', 0: 'dom'
  };
  return map[jsDay] || 'lun';
}

export function saveSelectedDay(day: DayKey): void {
  try {
    localStorage.setItem(STORAGE_KEY_SELECTED_DAY, day);
  } catch (err) {
    console.error('Errore salvataggio giorno', err);
  }
}

export function loadDailyLogs(): Record<string, DailyLog> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_DAILY_LOGS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (typeof parsed === 'object' && parsed !== null) {
        return parsed;
      }
    }
  } catch (err) {
    console.error('Errore caricamento note giornaliere', err);
  }
  return {};
}

export function saveDailyLogs(logs: Record<string, DailyLog>): void {
  try {
    localStorage.setItem(STORAGE_KEY_DAILY_LOGS, JSON.stringify(logs));
  } catch (err) {
    console.error('Errore salvataggio note giornaliere', err);
  }
}

export function calculateMinutes(startTime: string, endTime: string): number {
  if (!startTime || !endTime) return 0;
  const [h1, m1] = startTime.split(':').map(Number);
  const [h2, m2] = endTime.split(':').map(Number);
  const diff = (h2 * 60 + m2) - (h1 * 60 + m1);
  return diff > 0 ? diff : 60;
}

// Salva tutti i dati in un file JSON scaricabile
export function exportJSONFile(activities: Activity[], categories: Category[]): void {
  const data = {
    formato: 'PianificatoreAnnualeProgrammabile',
    dataEsportazione: new Date().toISOString(),
    totaleAttivita: activities.length,
    categorie: categories,
    attivita: activities
  };
  const jsonStr = JSON.stringify(data, null, 2);
  const blob = new Blob([jsonStr], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `calendario_annuale_${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// Esporta le attività e statistiche in formato CSV (compatibile con Excel/Fogli Google)
export function exportToCSV(activities: Activity[], categories: Category[]): void {
  const catMap = new Map(categories.map(c => [c.id, c.name]));
  
  const dayNames: Record<DayKey, string> = {
    lun: 'Lunedì',
    mar: 'Martedì',
    mer: 'Mercoledì',
    gio: 'Giovedì',
    ven: 'Venerdì',
    sab: 'Sabato',
    dom: 'Domenica'
  };

  // Ordina per data (se presente) e per orario d'inizio
  const sortedActivities = [...activities].sort((a, b) => {
    if (a.date && b.date) {
      const dateCmp = a.date.localeCompare(b.date);
      if (dateCmp !== 0) return dateCmp;
    }
    return (a.startTime || '').localeCompare(b.startTime || '');
  });

  // Sezione 1: Dettaglio di tutte le attività
  const headers = [
    'Data (AAAA-MM-GG)',
    'Giorno',
    'Ora Inizio',
    'Ora Fine',
    'Durata (Minuti)',
    'Durata (Ore)',
    'Attività',
    'Categoria',
    'Stato',
    'Note'
  ];

  const rows = sortedActivities.map(act => {
    const mins = calculateMinutes(act.startTime, act.endTime);
    const hours = (mins / 60).toFixed(2).replace('.', ',');
    const catName = catMap.get(act.categoryId) || 'Generale';
    const statusName = act.status === 'completed' ? 'Completata' : 'Pianificata';
    const cleanTitle = `"${(act.title || '').replace(/"/g, '""')}"`;
    const cleanNotes = `"${(act.notes || act.description || '').replace(/"/g, '""')}"`;

    return [
      act.date || 'Non specificata',
      dayNames[act.day] || act.day,
      act.startTime,
      act.endTime,
      mins,
      hours,
      cleanTitle,
      `"${catName}"`,
      statusName,
      cleanNotes
    ].join(';');
  });

  // Sezione 2: Riepilogo Statistiche per categoria
  const categoryStats: Record<string, { minutes: number; count: number; completedCount: number }> = {};
  let totalMinutes = 0;
  let totalCompleted = 0;

  activities.forEach(act => {
    const mins = calculateMinutes(act.startTime, act.endTime);
    totalMinutes += mins;
    if (act.status === 'completed') totalCompleted++;

    const catName = catMap.get(act.categoryId) || 'Senza Categoria';
    if (!categoryStats[catName]) {
      categoryStats[catName] = { minutes: 0, count: 0, completedCount: 0 };
    }
    categoryStats[catName].minutes += mins;
    categoryStats[catName].count++;
    if (act.status === 'completed') {
      categoryStats[catName].completedCount++;
    }
  });

  const summaryHeaders = ['', '', '', '', '', '', '', '', ''];
  const summaryTitle = ['--- RIEPILOGO STATISTICHE ---', '', '', '', '', '', '', '', ''].join(';');
  const summaryTableHeaders = ['Categoria', 'Attività Totali', 'Attività Completate', 'Ore Totali', '% Completamento', '', '', '', ''].join(';');
  
  const summaryRows = Object.entries(categoryStats).map(([catName, stats]) => {
    const hours = (stats.minutes / 60).toFixed(2).replace('.', ',');
    const rate = stats.count > 0 ? Math.round((stats.completedCount / stats.count) * 100) : 0;
    return [`"${catName}"`, stats.count, stats.completedCount, hours, `${rate}%`, '', '', '', ''].join(';');
  });

  const totalHours = (totalMinutes / 60).toFixed(2).replace('.', ',');
  const overallRate = activities.length > 0 ? Math.round((totalCompleted / activities.length) * 100) : 0;
  const totalRow = ['TOTALE GENERALE', activities.length, totalCompleted, totalHours, `${overallRate}%`, '', '', '', ''].join(';');

  // UTF-8 BOM (\uFEFF) garantisce che Excel apra correttamente i caratteri accentati (Lunedì, ecc.)
  const csvContent = '\uFEFF' + [
    headers.join(';'),
    ...rows,
    summaryHeaders.join(';'),
    summaryTitle,
    summaryTableHeaders,
    ...summaryRows,
    totalRow
  ].join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `statistiche_settimana_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
