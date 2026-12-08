export type DayKey = 'lun' | 'mar' | 'mer' | 'gio' | 'ven' | 'sab' | 'dom';

export interface Category {
  id: string;
  name: string;
  color: string; // e.g. '#2563eb', '#059669', etc.
}

export type ActivityStatus = 'planned' | 'completed';

export interface Activity {
  id: string;
  date?: string; // Format 'YYYY-MM-DD', e.g. '2026-10-05'
  day: DayKey;
  title: string;
  description?: string;
  startTime: string; // '08:00'
  endTime: string;   // '09:00'
  categoryId: string;
  status: ActivityStatus;
  notes?: string;
  recurring?: boolean;
  source?: 'manual' | 'garmin' | 'agent';
}

export type ViewMode = 'week' | 'day' | 'month' | 'year' | 'stats' | 'chat';

export type DayAttachmentCategory = 'sonno' | 'stress' | 'salute' | 'lavoro' | 'generale';

export interface DayAttachment {
  id: string;
  name: string;
  size: number;
  type: string;
  category: DayAttachmentCategory;
  dataUrl: string; // Base64 data URL
  uploadedAt: string;
}

export type SleepQuality = 'ottimo' | 'buono' | 'sufficiente' | 'scarso';

export interface GarminMetrics {
  sleepScore?: number;          // 0-100
  sleepDeepMin?: number;        // minuti sonno profondo
  sleepLightMin?: number;       // minuti sonno leggero
  sleepRemMin?: number;         // minuti sonno REM
  sleepAwakeMin?: number;       // minuti sveglio
  stressAvg?: number;           // 0-100
  stressMax?: number;           // 0-100
  bodyBatteryHigh?: number;     // 0-100
  bodyBatteryLow?: number;      // 0-100
  bodyBatteryCharged?: number;
  bodyBatteryDrained?: number;
  restingHr?: number;           // bpm
  hrvAvg?: number;              // ms
  hrvStatus?: string;           // es. 'BALANCED', 'LOW', 'UNBALANCED'
  steps?: number;
  calories?: number;
  syncedAt?: string;            // ISO timestamp
}

export interface DailyLog {
  date: string; // 'YYYY-MM-DD'
  note?: string; // Daily reflection / notes on the day
  sleepHours?: number; // e.g. 7.5
  sleepQuality?: SleepQuality;
  stressLevel?: number; // 1 (molto basso/rilassato) to 5 (molto alto/stressato)
  energyLevel?: number; // 1 to 5
  garmin?: GarminMetrics;
  source?: 'manual' | 'garmin' | 'agent';
  attachments: DayAttachment[];
  updatedAt?: string;
}

