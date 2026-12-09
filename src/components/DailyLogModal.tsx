import React, { useState, useEffect, useRef } from 'react';
import { 
  X, 
  Moon, 
  Zap, 
  Heart, 
  FileText, 
  Paperclip, 
  Upload, 
  Trash2, 
  Download, 
  Check, 
  ChevronLeft, 
  ChevronRight, 
  Smile, 
  AlertCircle,
  FileIcon,
  Image as ImageIcon,
  Watch,
  Activity as ActivityIcon,
  BatteryCharging,
  Footprints,
  RefreshCw,
  KeyRound,
  ExternalLink
} from 'lucide-react';
import { DailyLog, DayAttachment, DayAttachmentCategory, GarminMetrics, SleepQuality } from '../types';
import { addDays, formatDateISO, parseDateISO } from '../utils/dateUtils';
import {
  getGarminSyncConfig,
  saveGarminSyncConfig,
  clearGarminSyncToken,
  triggerGarminSyncForDate,
} from '../utils/garminTrigger';

interface DailyLogModalProps {
  isOpen: boolean;
  dateStr?: string; // 'YYYY-MM-DD'
  date?: string;
  initialLog?: DailyLog;
  existingLog?: DailyLog;
  onClose: () => void;
  onSaveLog?: (log: DailyLog) => void;
  onSave?: (log: DailyLog) => void;
  onNavigateDate?: (newDateStr: string) => void;
}

const SLEEP_QUALITIES: { id: SleepQuality; label: string; icon: string }[] = [
  { id: 'ottimo', label: 'Ottimo', icon: '🌟' },
  { id: 'buono', label: 'Buono', icon: '😊' },
  { id: 'sufficiente', label: 'Sufficiente', icon: '😐' },
  { id: 'scarso', label: 'Scarso', icon: '😴' },
];

const STRESS_LEVELS: { level: number; label: string; color: string; desc: string }[] = [
  { level: 1, label: '1 - Rilassato', color: 'bg-emerald-500 text-white border-emerald-600', desc: 'Calmo e sereno' },
  { level: 2, label: '2 - Basso', color: 'bg-teal-500 text-white border-teal-600', desc: 'Sotto controllo' },
  { level: 3, label: '3 - Medio', color: 'bg-amber-500 text-white border-amber-600', desc: 'Impegnativo ma gestibile' },
  { level: 4, label: '4 - Alto', color: 'bg-orange-500 text-white border-orange-600', desc: 'Tensione elevata' },
  { level: 5, label: '5 - Molto Alto', color: 'bg-rose-600 text-white border-rose-700', desc: 'Forte sovraccarico' },
];

const ATTACHMENT_CATEGORIES: { id: DayAttachmentCategory; label: string; icon: string; color: string }[] = [
  { id: 'sonno', label: 'Sonno', icon: '🌙', color: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  { id: 'stress', label: 'Stress', icon: '⚡', color: 'bg-amber-50 text-amber-700 border-amber-200' },
  { id: 'salute', label: 'Salute & Corpo', icon: '❤️', color: 'bg-rose-50 text-rose-700 border-rose-200' },
  { id: 'lavoro', label: 'Lavoro / Studio', icon: '💼', color: 'bg-blue-50 text-blue-700 border-blue-200' },
  { id: 'generale', label: 'Altro', icon: '📁', color: 'bg-slate-100 text-slate-700 border-slate-300' },
];

export const DailyLogModal: React.FC<DailyLogModalProps> = ({
  isOpen,
  dateStr: propDateStr,
  date: propDate,
  initialLog: propInitialLog,
  existingLog: propExistingLog,
  onClose,
  onSaveLog,
  onSave,
  onNavigateDate
}) => {
  const effectiveDateStr = propDateStr || propDate || formatDateISO(new Date());
  const effectiveLog = propInitialLog || propExistingLog;
  const saveHandler = onSaveLog || onSave;

  const [note, setNote] = useState('');
  const [sleepHours, setSleepHours] = useState<number | undefined>(undefined);
  const [sleepQuality, setSleepQuality] = useState<SleepQuality | undefined>(undefined);
  const [stressLevel, setStressLevel] = useState<number | undefined>(undefined);
  const [energyLevel, setEnergyLevel] = useState<number | undefined>(undefined);
  const [garminMetrics, setGarminMetrics] = useState<GarminMetrics | undefined>(undefined);
  const [attachments, setAttachments] = useState<DayAttachment[]>([]);
  const [selectedUploadCategory, setSelectedUploadCategory] = useState<DayAttachmentCategory>('sonno');
  const [isSavedFeedback, setIsSavedFeedback] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Garmin on-demand single-day sync state
  const [garminSyncStatus, setGarminSyncStatus] = useState<'idle' | 'triggering' | 'waiting' | 'done' | 'error'>('idle');
  const [garminSyncMsg, setGarminSyncMsg] = useState<string | null>(null);
  const [showGhTokenSetup, setShowGhTokenSetup] = useState(false);
  const [ghTokenInput, setGhTokenInput] = useState('');
  const [hasGhToken, setHasGhToken] = useState<boolean>(() => Boolean(getGarminSyncConfig().token));
  const lastSyncedAtRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (effectiveLog) {
      setNote(effectiveLog.note || '');
      setSleepHours(effectiveLog.sleepHours);
      setSleepQuality(effectiveLog.sleepQuality);
      setStressLevel(effectiveLog.stressLevel);
      setEnergyLevel(effectiveLog.energyLevel);
      setGarminMetrics(effectiveLog.garmin);
      setAttachments(effectiveLog.attachments || []);

      // Detect when Firestore pushes freshly synced Garmin data while waiting
      if (
        garminSyncStatus === 'waiting' &&
        effectiveLog.garmin?.syncedAt &&
        effectiveLog.garmin.syncedAt !== lastSyncedAtRef.current
      ) {
        setGarminSyncStatus('done');
        setGarminSyncMsg(`Dati Garmin aggiornati per il ${effectiveDateStr}!`);
        lastSyncedAtRef.current = effectiveLog.garmin.syncedAt;
      }
    } else {
      setNote('');
      setSleepHours(undefined);
      setSleepQuality(undefined);
      setStressLevel(undefined);
      setEnergyLevel(undefined);
      setGarminMetrics(undefined);
      setAttachments([]);
    }
    setIsSavedFeedback(false);
  }, [effectiveLog, effectiveDateStr, isOpen]);

  useEffect(() => {
    // Reset sync feedback when switching day or reopening modal
    setGarminSyncStatus('idle');
    setGarminSyncMsg(null);
    lastSyncedAtRef.current = effectiveLog?.garmin?.syncedAt;
  }, [effectiveDateStr, isOpen]);

  const handleRefreshFromGarmin = async () => {
    setGarminSyncStatus('triggering');
    setGarminSyncMsg(null);
    lastSyncedAtRef.current = effectiveLog?.garmin?.syncedAt;

    const result = await triggerGarminSyncForDate(effectiveDateStr, true);
    if (result.ok) {
      setGarminSyncStatus('waiting');
      setGarminSyncMsg(`Sincronizzazione Garmin avviata per il ${effectiveDateStr}! I dati appariranno qui automaticamente tra ~25 secondi...`);
      setShowGhTokenSetup(false);
    } else {
      setGarminSyncStatus('error');
      setGarminSyncMsg(result.error || 'Impossibile avviare la sincronizzazione.');
      if (result.needsToken) {
        setShowGhTokenSetup(true);
      }
    }
  };

  const handleSaveGhToken = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ghTokenInput.trim()) return;
    saveGarminSyncConfig(ghTokenInput.trim());
    setHasGhToken(true);
    setGhTokenInput('');
    setShowGhTokenSetup(false);
    setGarminSyncMsg(null);
    setGarminSyncStatus('idle');
  };

  if (!isOpen) return null;

  const dateObj = parseDateISO(effectiveDateStr);
  const formattedDayTitle = dateObj.toLocaleDateString('it-IT', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    Array.from(files).forEach((file: File) => {
      // Check size (max 5MB per file to keep memory light and performant)
      if (file.size > 5 * 1024 * 1024) {
        alert(`Il file "${file.name}" supera i 5MB. Si consiglia di caricare file fino a 5MB per prestazioni ottimali.`);
      }

      const reader = new FileReader();
      reader.onload = (uploadEvent) => {
        const result = uploadEvent.target?.result as string;
        if (!result) return;

        const newAttachment: DayAttachment = {
          id: `att-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
          name: file.name,
          size: file.size,
          type: file.type || 'application/octet-stream',
          category: selectedUploadCategory,
          dataUrl: result,
          uploadedAt: new Date().toISOString()
        };

        setAttachments(prev => [newAttachment, ...prev]);
      };
      reader.readAsDataURL(file);
    });

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleDeleteAttachment = (id: string) => {
    setAttachments(prev => prev.filter(a => a.id !== id));
  };

  const handleDownloadAttachment = (att: DayAttachment) => {
    const a = document.createElement('a');
    a.href = att.dataUrl;
    a.download = att.name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleSave = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const updatedLog: DailyLog = {
      date: effectiveDateStr,
      note: note.trim(),
      sleepHours: sleepHours !== undefined && !isNaN(sleepHours) ? sleepHours : undefined,
      sleepQuality: sleepQuality || undefined,
      stressLevel: stressLevel !== undefined ? stressLevel : undefined,
      energyLevel: energyLevel !== undefined ? energyLevel : undefined,
      ...(garminMetrics ? { garmin: garminMetrics } : {}),
      ...(effectiveLog?.source ? { source: effectiveLog.source } : {}),
      attachments,
      updatedAt: new Date().toISOString()
    };

    if (saveHandler) {
      try {
        saveHandler(updatedLog);
      } catch (err) {
        console.error('Error invoking saveHandler:', err);
      }
    }
    setIsSavedFeedback(true);
    setTimeout(() => {
      setIsSavedFeedback(false);
      onClose();
    }, 400);
  };

  return (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150 overflow-y-auto"
      onClick={onClose}
    >
      <div 
        className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-2xl w-full my-auto overflow-hidden flex flex-col max-h-[92vh] animate-in zoom-in-95 duration-150"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-200 bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-950 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {onNavigateDate && (
              <button
                type="button"
                onClick={() => onNavigateDate(formatDateISO(addDays(dateObj, -1)))}
                className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors"
                title="Giorno precedente"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            )}

            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-indigo-300">
                  Diario & Benessere
                </span>
                <span className="text-xs text-slate-400 font-mono">
                  {effectiveDateStr}
                </span>
              </div>
              <h3 className="text-base sm:text-lg font-black tracking-tight capitalize text-white">
                {formattedDayTitle}
              </h3>
            </div>

            {onNavigateDate && (
              <button
                type="button"
                onClick={() => onNavigateDate(formatDateISO(addDays(dateObj, 1)))}
                className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors"
                title="Giorno successivo"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">

          {/* On-Demand Garmin Sync Bar for Selected Day */}
          <div className="bg-sky-50/80 border border-sky-200 rounded-2xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-xl bg-sky-600 text-white flex items-center justify-center shadow-2xs shrink-0">
                  <Watch className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-xs font-extrabold text-sky-950 block">
                    Garmin Connect • {effectiveDateStr}
                  </span>
                  <span className="text-[10px] text-sky-700 font-medium">
                    Aggiorna sonno, stress, Body Battery, HRV, passi e allenamenti di questo giorno
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleRefreshFromGarmin}
                  disabled={garminSyncStatus === 'triggering' || garminSyncStatus === 'waiting'}
                  className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-60 text-white text-xs font-bold shadow-2xs transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${garminSyncStatus === 'triggering' || garminSyncStatus === 'waiting' ? 'animate-spin' : ''}`} />
                  <span>
                    {garminSyncStatus === 'triggering'
                      ? 'Invio...'
                      : garminSyncStatus === 'waiting'
                      ? 'Sincronizzazione...'
                      : 'Aggiorna da Garmin'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowGhTokenSetup(prev => !prev)}
                  className="p-1.5 rounded-xl bg-white hover:bg-sky-100 text-sky-700 border border-sky-200 transition-colors cursor-pointer"
                  title="Configura token GitHub per l'aggiornamento con 1 click"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {garminSyncMsg && (
              <div
                className={`p-2.5 rounded-xl text-xs font-medium flex items-center gap-2 ${
                  garminSyncStatus === 'done'
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : garminSyncStatus === 'error'
                    ? 'bg-rose-50 text-rose-800 border border-rose-200'
                    : 'bg-white text-sky-900 border border-sky-200'
                }`}
              >
                {garminSyncStatus === 'done' ? (
                  <Check className="w-4 h-4 shrink-0 text-emerald-600" />
                ) : garminSyncStatus === 'error' ? (
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5 shrink-0 text-sky-600 animate-spin" />
                )}
                <span>{garminSyncMsg}</span>
              </div>
            )}

            {showGhTokenSetup && (
              <div className="bg-white border border-sky-200 rounded-xl p-3 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    Per attivare l'aggiornamento con 1 click, crea una sola volta un{' '}
                    <a
                      href="https://github.com/settings/personal-access-tokens/new"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sky-700 font-bold underline inline-flex items-center gap-0.5"
                    >
                      GitHub Fine-Grained Token <ExternalLink className="w-3 h-3" />
                    </a>{' '}
                    selezionando solo il repo <strong>pianificatore-settimanale</strong> con permesso{' '}
                    <strong>Actions: Read and write</strong>. Resta salvato solo nel tuo browser.
                  </p>
                  {hasGhToken && (
                    <button
                      type="button"
                      onClick={() => {
                        clearGarminSyncToken();
                        setHasGhToken(false);
                      }}
                      className="text-[10px] font-bold text-rose-600 hover:underline shrink-0"
                    >
                      Rimuovi
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="password"
                    value={ghTokenInput}
                    onChange={e => setGhTokenInput(e.target.value)}
                    placeholder={hasGhToken ? 'Token già salvato (incolla per sostituire)' : 'Incolla github_pat_...'}
                    className="flex-1 bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                  <button
                    type="button"
                    onClick={handleSaveGhToken as any}
                    disabled={!ghTokenInput.trim()}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold shrink-0 cursor-pointer"
                  >
                    Salva Token
                  </button>
                </div>
              </div>
            )}
          </div>
          
          {/* Section 1: Note Giornaliere */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-blue-600" />
                <span>Nota sulla Giornata</span>
              </label>
              <span className="text-[11px] text-slate-400 font-medium">
                {note.length} caratteri
              </span>
            </div>
            
            <textarea
              value={note}
              onChange={e => setNote(e.target.value)}
              rows={4}
              placeholder="Scrivi cosa è successo oggi, riflessioni, impegni chiave, come ti sei sentito, vittorie o momenti di difficoltà..."
              className="w-full bg-slate-50 border border-slate-300 rounded-2xl p-3.5 text-xs sm:text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition-all leading-relaxed"
            />
          </div>

          {/* Garmin Connect Synced Metrics Banner */}
          {garminMetrics && (
            <div className="bg-gradient-to-br from-sky-50 via-indigo-50/70 to-emerald-50/60 border border-sky-200 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-xl bg-sky-600 text-white flex items-center justify-center shadow-2xs">
                    <Watch className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-xs font-extrabold text-sky-950 uppercase tracking-wider block">
                      Dati Garmin Connect
                    </span>
                    {garminMetrics.syncedAt && (
                      <span className="text-[10px] text-sky-700/80 font-medium">
                        Sincronizzato il {new Date(garminMetrics.syncedAt).toLocaleString('it-IT')}
                      </span>
                    )}
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] font-bold uppercase tracking-wide">
                  Auto-Sync
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {garminMetrics.sleepScore !== undefined && (
                  <div className="bg-white/90 rounded-xl p-2.5 border border-sky-100">
                    <div className="text-[10px] font-bold text-slate-500 uppercase flex items-center gap-1">
                      <Moon className="w-3 h-3 text-indigo-500" />
                      <span>Sleep Score</span>
                    </div>
                    <div className="text-base font-black text-indigo-900 mt-0.5">
                      {garminMetrics.sleepScore}<span className="text-[11px] font-semibold text-slate-400">/100</span>
                    </div>
                  </div>
                )}

                {garminMetrics.stressAvg !== undefined && (
                  <div className="bg-white/90 rounded-xl p-2.5 border border-sky-100">
                    <div className="text-[10px] font-bold text-slate-500 uppercase flex items-center gap-1">
                      <Zap className="w-3 h-3 text-amber-500" />
                      <span>Stress Medio</span>
                    </div>
                    <div className="text-base font-black text-amber-900 mt-0.5">
                      {garminMetrics.stressAvg}
                      {garminMetrics.stressMax !== undefined && (
                        <span className="text-[10px] font-semibold text-slate-400 ml-1">max {garminMetrics.stressMax}</span>
                      )}
                    </div>
                  </div>
                )}

                {(garminMetrics.bodyBatteryHigh !== undefined || garminMetrics.bodyBatteryLow !== undefined) && (
                  <div className="bg-white/90 rounded-xl p-2.5 border border-sky-100">
                    <div className="text-[10px] font-bold text-slate-500 uppercase flex items-center gap-1">
                      <BatteryCharging className="w-3 h-3 text-emerald-600" />
                      <span>Body Battery</span>
                    </div>
                    <div className="text-base font-black text-emerald-900 mt-0.5">
                      {garminMetrics.bodyBatteryHigh ?? '-'}
                      <span className="text-[10px] font-semibold text-slate-400 ml-1">
                        / min {garminMetrics.bodyBatteryLow ?? '-'}
                      </span>
                    </div>
                  </div>
                )}

                {garminMetrics.restingHr !== undefined && (
                  <div className="bg-white/90 rounded-xl p-2.5 border border-sky-100">
                    <div className="text-[10px] font-bold text-slate-500 uppercase flex items-center gap-1">
                      <Heart className="w-3 h-3 text-rose-500" />
                      <span>FC Riposo</span>
                    </div>
                    <div className="text-base font-black text-rose-900 mt-0.5">
                      {garminMetrics.restingHr} <span className="text-[10px] font-semibold text-slate-400">bpm</span>
                    </div>
                  </div>
                )}

                {garminMetrics.hrvAvg !== undefined && (
                  <div className="bg-white/90 rounded-xl p-2.5 border border-sky-100">
                    <div className="text-[10px] font-bold text-slate-500 uppercase flex items-center gap-1">
                      <ActivityIcon className="w-3 h-3 text-violet-500" />
                      <span>HRV</span>
                    </div>
                    <div className="text-base font-black text-violet-900 mt-0.5">
                      {garminMetrics.hrvAvg} <span className="text-[10px] font-semibold text-slate-400">ms</span>
                      {garminMetrics.hrvStatus && (
                        <span className="block text-[9px] font-bold text-violet-600 uppercase">{garminMetrics.hrvStatus}</span>
                      )}
                    </div>
                  </div>
                )}

                {garminMetrics.steps !== undefined && (
                  <div className="bg-white/90 rounded-xl p-2.5 border border-sky-100">
                    <div className="text-[10px] font-bold text-slate-500 uppercase flex items-center gap-1">
                      <Footprints className="w-3 h-3 text-sky-600" />
                      <span>Passi</span>
                    </div>
                    <div className="text-base font-black text-sky-900 mt-0.5">
                      {garminMetrics.steps.toLocaleString('it-IT')}
                    </div>
                  </div>
                )}

                {(garminMetrics.sleepDeepMin !== undefined || garminMetrics.sleepRemMin !== undefined) && (
                  <div className="bg-white/90 rounded-xl p-2.5 border border-sky-100 col-span-2">
                    <div className="text-[10px] font-bold text-slate-500 uppercase">
                      Fasi del Sonno (min)
                    </div>
                    <div className="flex items-center gap-3 mt-1 text-xs font-bold text-slate-700 flex-wrap">
                      {garminMetrics.sleepDeepMin !== undefined && (
                        <span>Profondo: <strong className="text-indigo-700">{garminMetrics.sleepDeepMin}m</strong></span>
                      )}
                      {garminMetrics.sleepRemMin !== undefined && (
                        <span>REM: <strong className="text-purple-700">{garminMetrics.sleepRemMin}m</strong></span>
                      )}
                      {garminMetrics.sleepLightMin !== undefined && (
                        <span>Leggero: <strong className="text-sky-700">{garminMetrics.sleepLightMin}m</strong></span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Section 2: Sonno & Stress Tracker */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-50 p-4 rounded-2xl border border-slate-200">
            
            {/* Monitoraggio Sonno */}
            <div className="space-y-3">
              <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-900 uppercase tracking-wider">
                <Moon className="w-4 h-4 text-indigo-600" />
                <span>Monitoraggio Sonno</span>
              </div>

              {/* Ore di Sonno */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Ore di sonno notturno:
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    max="24"
                    value={sleepHours !== undefined ? sleepHours : ''}
                    onChange={e => setSleepHours(e.target.value === '' ? undefined : parseFloat(e.target.value))}
                    placeholder="es. 7.5"
                    className="w-24 bg-white border border-slate-300 rounded-xl px-3 py-1.5 text-sm font-bold text-slate-800 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                  <span className="text-xs font-bold text-slate-600">ore</span>

                  {/* Preset quick buttons */}
                  <div className="flex items-center gap-1 ml-auto">
                    {[6, 7, 7.5, 8].map(h => (
                      <button
                        key={h}
                        type="button"
                        onClick={() => setSleepHours(h)}
                        className={`px-2 py-1 rounded-lg text-[10px] font-bold border transition-colors ${
                          sleepHours === h
                            ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        {h}h
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Qualità del sonno */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1.5">
                  Qualità del riposo:
                </label>
                <div className="grid grid-cols-4 gap-1.5">
                  {SLEEP_QUALITIES.map(sq => (
                    <button
                      key={sq.id}
                      type="button"
                      onClick={() => setSleepQuality(sleepQuality === sq.id ? undefined : sq.id)}
                      className={`p-2 rounded-xl border text-center transition-all ${
                        sleepQuality === sq.id
                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs scale-[1.02]'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <div className="text-sm">{sq.icon}</div>
                      <div className="text-[10px] font-bold mt-0.5 truncate">{sq.label}</div>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Monitoraggio Stress & Energia */}
            <div className="space-y-3">
              <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900 uppercase tracking-wider">
                <Zap className="w-4 h-4 text-amber-600" />
                <span>Livello di Stress & Pressione</span>
              </div>

              {/* Stress Level 1-5 */}
              <div>
                <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 mb-1.5">
                  <span>Valutazione stress della giornata:</span>
                  {stressLevel && (
                    <span className="font-bold text-slate-900">
                      {STRESS_LEVELS.find(s => s.level === stressLevel)?.desc}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-5 gap-1.5">
                  {STRESS_LEVELS.map(st => {
                    const isSelected = stressLevel === st.level;
                    return (
                      <button
                        key={st.level}
                        type="button"
                        onClick={() => setStressLevel(isSelected ? undefined : st.level)}
                        className={`p-2 rounded-xl border text-center transition-all ${
                          isSelected
                            ? `${st.color} shadow-xs font-black scale-[1.03]`
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100 font-bold'
                        }`}
                        title={st.desc}
                      >
                        <div className="text-xs font-black">{st.level}</div>
                        <div className="text-[9px] uppercase tracking-tighter truncate opacity-90 mt-0.5">
                          {st.label.split(' - ')[1]}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Livello Energia */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Livello di energia / lucidità (1-5):
                </label>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map(lvl => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setEnergyLevel(energyLevel === lvl ? undefined : lvl)}
                      className={`flex-1 py-1.5 rounded-xl border text-xs font-bold transition-all ${
                        energyLevel === lvl
                          ? 'bg-amber-500 text-white border-amber-500 shadow-2xs font-black'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      ⚡ {lvl}
                    </button>
                  ))}
                </div>
              </div>
            </div>

          </div>

          {/* Section 3: File & Allegati (Sonno / Stress / Report / Documenti) */}
          <div className="space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <label className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                <Paperclip className="w-4 h-4 text-indigo-600" />
                <span>Carica File relativi a Stress / Sonno / Salute</span>
              </label>

              <span className="text-[11px] font-bold text-slate-500">
                {attachments.length} allegat{attachments.length === 1 ? 'o' : 'i'}
              </span>
            </div>

            {/* Upload Toolbar: Select Tag + Choose File */}
            <div className="bg-slate-50 border border-dashed border-slate-300 rounded-2xl p-3.5 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-semibold text-slate-600">Categoria allegato:</span>
                <div className="flex items-center gap-1 flex-wrap">
                  {ATTACHMENT_CATEGORIES.map(cat => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setSelectedUploadCategory(cat.id)}
                      className={`px-2.5 py-1 rounded-xl text-xs font-bold border transition-all flex items-center gap-1 ${
                        selectedUploadCategory === cat.id
                          ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                          : `${cat.color} hover:bg-slate-200/80`
                      }`}
                    >
                      <span>{cat.icon}</span>
                      <span>{cat.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  onChange={handleFileUpload}
                  className="hidden"
                  id="daily-log-file-input"
                />
                <label
                  htmlFor="daily-log-file-input"
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold cursor-pointer transition-colors shadow-xs flex items-center justify-center gap-1.5"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Carica File / Screenshot</span>
                </label>
              </div>
            </div>

            {/* List of Attachments */}
            {attachments.length === 0 ? (
              <p className="text-xs text-slate-400 py-3 text-center italic bg-slate-50/50 rounded-xl border border-slate-100">
                Nessun file caricato per questa giornata. Puoi allegare screenshot dell'orologio (Oura, Garmin, Apple Health), file CSV del sonno, diari o referti.
              </p>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {attachments.map(att => {
                  const isImage = att.type.startsWith('image/');
                  const isPdf = att.type.includes('pdf');
                  const kb = (att.size / 1024).toFixed(1);
                  const catInfo = ATTACHMENT_CATEGORIES.find(c => c.id === att.category) || ATTACHMENT_CATEGORIES[0];

                  return (
                    <div
                      key={att.id}
                      className="bg-white border border-slate-200 rounded-xl p-2.5 flex items-center justify-between gap-3 shadow-2xs hover:border-slate-300 transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {isImage ? (
                          <div className="w-10 h-10 rounded-lg overflow-hidden border border-slate-200 shrink-0 bg-slate-100 flex items-center justify-center">
                            <img src={att.dataUrl} alt={att.name} className="w-full h-full object-cover" />
                          </div>
                        ) : (
                          <div className="w-10 h-10 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0 border border-indigo-100 font-bold text-xs">
                            {isPdf ? 'PDF' : <FileIcon className="w-4 h-4" />}
                          </div>
                        )}

                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 truncate">
                            {att.name}
                          </p>
                          <div className="flex items-center gap-2 mt-0.5 text-[11px] text-slate-500">
                            <span className={`px-1.5 py-0.2 rounded-md font-bold text-[10px] ${catInfo.color}`}>
                              {catInfo.icon} {catInfo.label}
                            </span>
                            <span>{kb} KB</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleDownloadAttachment(att)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors"
                          title="Scarica file"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteAttachment(att.id)}
                          className="p-1.5 rounded-lg text-rose-500 hover:text-rose-700 hover:bg-rose-50 transition-colors"
                          title="Elimina allegato"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Footer Save Action */}
          <div className="pt-3 border-t border-slate-200 flex items-center justify-between">
            <span className="text-xs text-slate-400">
              I file e le note saranno inclusi nell'archivio ZIP durante l'esportazione del periodo.
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors"
              >
                Annulla
              </button>

              <button
                type="submit"
                className={`px-5 py-2 rounded-xl text-xs font-bold text-white transition-all shadow-xs flex items-center gap-1.5 ${
                  isSavedFeedback ? 'bg-emerald-600' : 'bg-slate-900 hover:bg-slate-800'
                }`}
              >
                {isSavedFeedback ? (
                  <>
                    <Check className="w-4 h-4" />
                    <span>Salvato!</span>
                  </>
                ) : (
                  <span>Salva Diario</span>
                )}
              </button>
            </div>
          </div>

        </form>
      </div>
    </div>
  );
};
