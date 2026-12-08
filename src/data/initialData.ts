import { Category, DayKey, Activity } from '../types';

export const DAYS_INFO: { key: DayKey; name: string; short: string }[] = [
  { key: 'lun', name: 'Lunedì', short: 'Lun' },
  { key: 'mar', name: 'Martedì', short: 'Mar' },
  { key: 'mer', name: 'Mercoledì', short: 'Mer' },
  { key: 'gio', name: 'Giovedì', short: 'Gio' },
  { key: 'ven', name: 'Venerdì', short: 'Ven' },
  { key: 'sab', name: 'Sabato', short: 'Sab' },
  { key: 'dom', name: 'Domenica', short: 'Dom' },
];

export const INITIAL_CATEGORIES: Category[] = [
  { id: 'cat-lavoro', name: 'Lavoro', color: '#2563eb' },
  { id: 'cat-studio', name: 'Studio', color: '#7c3aed' },
  { id: 'cat-sport', name: 'Sport', color: '#059669' },
  { id: 'cat-personale', name: 'Personale', color: '#d97706' },
  { id: 'cat-relax', name: 'Relax', color: '#e11d48' },
];

export const INITIAL_ACTIVITIES: Activity[] = [
  {
    id: 'act-1',
    day: 'lun',
    title: 'Allenamento',
    startTime: '07:30',
    endTime: '08:30',
    categoryId: 'cat-sport',
    status: 'completed',
    notes: 'Corsa leggera e stretching'
  },
  {
    id: 'act-2',
    day: 'lun',
    title: 'Pianificazione progetti',
    startTime: '09:00',
    endTime: '11:00',
    categoryId: 'cat-lavoro',
    status: 'completed',
    notes: 'Revisione priorità settimanali'
  },
  {
    id: 'act-3',
    day: 'lun',
    title: 'Studio',
    startTime: '15:00',
    endTime: '17:00',
    categoryId: 'cat-studio',
    status: 'planned',
    notes: 'Lettura documentazione e appunti'
  },
  {
    id: 'act-4',
    day: 'mar',
    title: 'Riunione team',
    startTime: '10:00',
    endTime: '11:30',
    categoryId: 'cat-lavoro',
    status: 'planned'
  },
  {
    id: 'act-5',
    day: 'mer',
    title: 'Palestra / Esercizi',
    startTime: '18:00',
    endTime: '19:30',
    categoryId: 'cat-sport',
    status: 'planned'
  },
  {
    id: 'act-6',
    day: 'gio',
    title: 'Studio approfondito',
    startTime: '14:30',
    endTime: '16:30',
    categoryId: 'cat-studio',
    status: 'planned'
  },
  {
    id: 'act-7',
    day: 'ven',
    title: 'Chiusura consegne',
    startTime: '16:00',
    endTime: '18:00',
    categoryId: 'cat-lavoro',
    status: 'planned'
  }
];

export const PRESET_COLORS = [
  '#2563eb', // Blue
  '#0284c7', // Sky
  '#059669', // Emerald
  '#16a34a', // Green
  '#7c3aed', // Violet
  '#9333ea', // Purple
  '#d97706', // Amber
  '#ea580c', // Orange
  '#e11d48', // Rose
  '#475569', // Slate
];
