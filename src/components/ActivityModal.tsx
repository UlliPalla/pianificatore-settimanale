import React, { useState, useEffect } from 'react';
import { X, Trash2, Check, Clock, Calendar, Repeat, ArrowRight, Sparkles, Copy } from 'lucide-react';
import { Activity, DayKey, Category } from '../types';
import { DAYS_INFO } from '../data/initialData';
import { formatDateISO, parseDateISO, JS_DAY_TO_KEY, addDays, ITALIAN_MONTHS, getMondayOfWeek } from '../utils/dateUtils';

export type RepeatOption = 'none' | '4weeks' | '12weeks' | 'allYear';

interface ActivityModalProps {
  isOpen: boolean;
  activityToEdit: Activity | null;
  defaultDay: DayKey;
  initialDate?: string;
  categories: Category[];
  initialStartTime?: string;
  initialEndTime?: string;
  onClose: () => void;
  onSave: (activity: Omit<Activity, 'id'> | Activity, repeatOption?: RepeatOption) => void;
  onDelete?: (id: string) => void;
  onDuplicate?: (activity: Activity) => void;
  onOpenCategoryManager?: () => void;
}

export const ActivityModal: React.FC<ActivityModalProps> = ({
  isOpen,
  activityToEdit,
  defaultDay,
  initialDate,
  categories,
  initialStartTime,
  initialEndTime,
  onClose,
  onSave,
  onDelete,
  onDuplicate,
  onOpenCategoryManager
}) => {
  const [title, setTitle] = useState('');
  const [date, setDate] = useState<string>(() => initialDate || formatDateISO(new Date()));
  const [day, setDay] = useState<DayKey>(defaultDay);
  const [startTime, setStartTime] = useState(initialStartTime || '08:00');
  const [endTime, setEndTime] = useState(initialEndTime || '09:00');
  const [categoryId, setCategoryId] = useState<string>('');
  const [notes, setNotes] = useState('');
  const [isCompleted, setIsCompleted] = useState(false);
  const [repeatOption, setRepeatOption] = useState<RepeatOption>('none');
  const [error, setError] = useState('');
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  useEffect(() => {
    if (activityToEdit) {
      setTitle(activityToEdit.title);
      const actDate = activityToEdit.date || initialDate || formatDateISO(new Date());
      setDate(actDate);
      setDay(activityToEdit.day);
      setStartTime(activityToEdit.startTime);
      setEndTime(activityToEdit.endTime);
      setCategoryId(activityToEdit.categoryId);
      setNotes(activityToEdit.notes || activityToEdit.description || '');
      setIsCompleted(activityToEdit.status === 'completed');
      setRepeatOption('none');
    } else {
      setTitle('');
      const targetDate = initialDate || formatDateISO(new Date());
      setDate(targetDate);
      // Sync day from targetDate
      const dObj = parseDateISO(targetDate);
      setDay(JS_DAY_TO_KEY[dObj.getDay()] || defaultDay);
      setStartTime(initialStartTime || '08:00');
      setEndTime(initialEndTime || '09:00');
      setCategoryId(categories[0]?.id || '');
      setNotes('');
      setIsCompleted(false);
      setRepeatOption('none');
    }
    setError('');
    setShowDeleteConfirm(false);
  }, [activityToEdit, defaultDay, initialDate, initialStartTime, initialEndTime, isOpen, categories]);

  if (!isOpen) return null;

  // Handle date input change: automatically sync weekday
  const handleDateChange = (newDateStr: string) => {
    setDate(newDateStr);
    if (newDateStr) {
      const parsed = parseDateISO(newDateStr);
      const derivedKey = JS_DAY_TO_KEY[parsed.getDay()];
      if (derivedKey) {
        setDay(derivedKey);
      }
    }
  };

  // Handle day pill click: adjust date to match that day of the current week
  const handleDaySelect = (selectedKey: DayKey) => {
    setDay(selectedKey);
    // Find matching date in the week of current date
    const currentDateObj = parseDateISO(date);
    const monday = getMondayOfWeek(currentDateObj);
    const dayIndices: Record<DayKey, number> = { lun: 0, mar: 1, mer: 2, gio: 3, ven: 4, sab: 5, dom: 6 };
    const targetOffset = dayIndices[selectedKey] ?? 0;
    const newTargetDate = addDays(monday, targetOffset);
    setDate(formatDateISO(newTargetDate));
  };

  const parsedCurrentDate = parseDateISO(date);
  const formattedReadableDate = `${parsedCurrentDate.getDate()} ${ITALIAN_MONTHS[parsedCurrentDate.getMonth()]} ${parsedCurrentDate.getFullYear()}`;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Inserisci il titolo dell\'attività');
      return;
    }

    const payload: Activity = {
      ...(activityToEdit ? { id: activityToEdit.id } : { id: `act-${Date.now()}-${Math.random().toString(36).substring(2, 6)}` }),
      title: title.trim(),
      date,
      day,
      startTime,
      endTime,
      categoryId: categoryId || categories[0]?.id || 'cat-generale',
      status: isCompleted ? 'completed' : 'planned',
      notes: notes.trim(),
      recurring: repeatOption !== 'none'
    };

    onSave(payload, repeatOption);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 backdrop-blur-sm animate-in fade-in duration-150 overflow-y-auto">
      <div 
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden my-auto"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-slate-900 text-white flex items-center justify-center shadow-xs">
              <Calendar className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-slate-800 text-sm sm:text-base leading-tight">
                {activityToEdit ? 'Modifica Attività' : 'Nuova Attività nel Calendario'}
              </h3>
              <p className="text-[11px] text-slate-500 font-medium">
                {formattedReadableDate}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-4 sm:p-5 space-y-3.5 max-h-[80vh] overflow-y-auto">
          {error && (
            <p className="text-xs text-rose-600 font-semibold bg-rose-50 p-2.5 rounded-lg border border-rose-200">
              {error}
            </p>
          )}

          {/* Titolo */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Nome Attività *
            </label>
            <input
              type="text"
              autoFocus
              value={title}
              onChange={e => {
                setTitle(e.target.value);
                setError('');
              }}
              placeholder="Es. Corsa al parco, Studio analisi, Lavoro..."
              className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white"
            />
          </div>

          {/* Data specifica nel calendario */}
          <div className="bg-blue-50/40 p-3 rounded-xl border border-blue-100 space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-blue-600" />
                <span>Data Programmata</span>
              </label>
              
              {/* Quick Jump Date buttons */}
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => handleDateChange(formatDateISO(new Date()))}
                  className="px-2 py-0.5 text-[11px] font-semibold bg-white border border-slate-200 rounded-md text-slate-600 hover:text-slate-900 shadow-2xs"
                >
                  Oggi
                </button>
                <button
                  type="button"
                  onClick={() => handleDateChange(formatDateISO(addDays(parseDateISO(date), 1)))}
                  className="px-1.5 py-0.5 text-[11px] font-semibold bg-white border border-slate-200 rounded-md text-slate-600 hover:text-slate-900 shadow-2xs"
                  title="Giorno successivo"
                >
                  +1g
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="date"
                value={date}
                onChange={e => handleDateChange(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-1.5 text-xs sm:text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-2xs"
              />
            </div>

            {/* Giorno della settimana sincronizzato */}
            <div className="grid grid-cols-7 gap-1 pt-1">
              {DAYS_INFO.map(d => (
                <button
                  key={d.key}
                  type="button"
                  onClick={() => handleDaySelect(d.key)}
                  className={`py-1 rounded-lg text-xs font-bold transition-colors ${
                    day === d.key
                      ? 'bg-slate-900 text-white shadow-2xs'
                      : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200/80'
                  }`}
                >
                  {d.short}
                </button>
              ))}
            </div>
          </div>

          {/* Orari Inizio e Fine */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-slate-500" />
                <span>Dalle ore</span>
              </label>
              <input
                type="time"
                value={startTime}
                onChange={e => setStartTime(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-1.5 text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-slate-500" />
                <span>Alle ore</span>
              </label>
              <input
                type="time"
                value={endTime}
                onChange={e => setEndTime(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-1.5 text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium"
              />
            </div>
          </div>

          {/* Programmazione Programmabile: Ripetizione per l'Anno */}
          {!activityToEdit && (
            <div className="bg-amber-50/60 p-3 rounded-xl border border-amber-200 space-y-1.5">
              <label className="text-xs font-bold text-amber-900 uppercase tracking-wider flex items-center gap-1.5">
                <Repeat className="w-3.5 h-3.5 text-amber-700" />
                <span>Programma / Ripeti nel Calendario</span>
              </label>
              <select
                value={repeatOption}
                onChange={e => setRepeatOption(e.target.value as RepeatOption)}
                className="w-full bg-white border border-amber-300 rounded-xl px-3 py-1.5 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500 shadow-2xs"
              >
                <option value="none">Solo questa data ({formattedReadableDate})</option>
                <option value="4weeks">Ripeti ogni settimana per il prossimo mese (4 settimane)</option>
                <option value="12weeks">Ripeti ogni settimana per 3 mesi (12 settimane)</option>
                <option value="allYear">Ripeti ogni settimana per tutto l'anno (fino al 31 Dicembre)</option>
              </select>
              {repeatOption !== 'none' && (
                <p className="text-[11px] text-amber-800 font-medium flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-amber-600 shrink-0" />
                  Salverà automaticamente l'attività in ogni settimana nel cloud e sul dispositivo!
                </p>
              )}
            </div>
          )}

          {/* Categoria */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Categoria
              </label>
              {onOpenCategoryManager && (
                <button
                  type="button"
                  onClick={onOpenCategoryManager}
                  className="text-xs text-blue-600 hover:text-blue-700 font-medium"
                >
                  + Gestisci categorie
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {categories.map(cat => {
                const isSelected = (categoryId || categories[0]?.id) === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoryId(cat.id)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-semibold border transition-all ${
                      isSelected
                        ? 'ring-2 ring-slate-800 ring-offset-1 text-slate-900 bg-white border-slate-300 shadow-2xs'
                        : 'bg-slate-100 text-slate-600 border-transparent hover:bg-slate-200'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: cat.color }}
                    />
                    <span>{cat.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Note opzionali */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Note (opzionale)
            </label>
            <input
              type="text"
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="Dettagli, luogo, promemoria..."
              className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-1.5 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white"
            />
          </div>

          {/* Stato completato */}
          <div className="flex items-center gap-2 pt-0.5">
            <input
              type="checkbox"
              id="act-completed"
              checked={isCompleted}
              onChange={e => setIsCompleted(e.target.checked)}
              className="w-4 h-4 rounded text-blue-600 border-slate-300 focus:ring-blue-500 cursor-pointer"
            />
            <label htmlFor="act-completed" className="text-xs font-medium text-slate-700 cursor-pointer select-none">
              Segna come già completata
            </label>
          </div>

          {/* Action buttons */}
          <div className="pt-2 flex items-center justify-between border-t border-slate-100">
            <div className="flex items-center gap-1.5">
              {activityToEdit && onDelete && (
                showDeleteConfirm ? (
                  <div className="flex items-center gap-1.5 bg-rose-50 border border-rose-200 px-2 py-1 rounded-xl">
                    <span className="text-xs font-bold text-rose-700">Confermi?</span>
                    <button
                      type="button"
                      onClick={() => {
                        onDelete(activityToEdit.id);
                        onClose();
                      }}
                      className="text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 px-2 py-0.5 rounded-lg transition-colors shadow-2xs"
                    >
                      Sì, elimina
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowDeleteConfirm(false)}
                      className="text-xs font-medium text-slate-600 hover:text-slate-800 px-1.5 py-0.5 rounded-lg hover:bg-rose-100/50 transition-colors"
                    >
                      Annulla
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowDeleteConfirm(true)}
                    className="text-xs font-semibold text-rose-600 hover:text-rose-700 flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl hover:bg-rose-50 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Elimina</span>
                  </button>
                )
              )}

              {activityToEdit && onDuplicate && (
                <button
                  type="button"
                  onClick={() => {
                    onDuplicate(activityToEdit);
                    onClose();
                  }}
                  className="text-xs font-semibold text-blue-600 hover:text-blue-700 flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl hover:bg-blue-50 transition-colors"
                  title="Crea subito una copia di questa attività"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Duplica</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors"
              >
                Annulla
              </button>
              <button
                type="submit"
                className="px-4.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-all shadow-xs"
              >
                Salva
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
