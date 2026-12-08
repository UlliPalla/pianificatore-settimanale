import React, { useState } from 'react';
import { 
  Copy, 
  ClipboardPaste, 
  Trash2, 
  X, 
  CheckSquare, 
  Square, 
  Calendar, 
  ArrowRight, 
  Sparkles, 
  Check, 
  Repeat 
} from 'lucide-react';
import { Activity, DayKey } from '../types';
import { formatDateISO, parseDateISO, addDays, addWeeks, JS_DAY_TO_KEY, ITALIAN_MONTHS } from '../utils/dateUtils';

interface CopyPasteToolbarProps {
  selectedCount: number;
  totalActivitiesCount: number;
  copiedActivities: Activity[];
  currentDate: Date;
  selectedDay: DayKey;
  onCopySelected: () => void;
  onSelectAll: () => void;
  onDeselectAll: () => void;
  onDeleteSelected: () => void;
  onDuplicateSelectedOffset: (offsetDays: number) => void;
  onPasteCopiedToDate: (targetDateStr: string) => void;
  onPasteCopiedToCurrentWeek: () => void;
  onClearClipboard: () => void;
}

export const CopyPasteToolbar: React.FC<CopyPasteToolbarProps> = ({
  selectedCount,
  totalActivitiesCount,
  copiedActivities,
  currentDate,
  selectedDay,
  onCopySelected,
  onSelectAll,
  onDeselectAll,
  onDeleteSelected,
  onDuplicateSelectedOffset,
  onPasteCopiedToDate,
  onPasteCopiedToCurrentWeek,
  onClearClipboard
}) => {
  const [showCustomDateModal, setShowCustomDateModal] = useState(false);
  const [customTargetDate, setCustomTargetDate] = useState(() => formatDateISO(currentDate));
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2500);
  };

  const hasSelection = selectedCount > 0;
  const hasClipboard = copiedActivities.length > 0;

  if (!hasSelection && !hasClipboard) {
    return null;
  }

  const handleCopy = () => {
    onCopySelected();
    showToast(`${selectedCount} ${selectedCount === 1 ? 'attività copiata' : 'attività copiate'} negli appunti!`);
  };

  const handlePasteCurrentDate = () => {
    onPasteCopiedToDate(formatDateISO(currentDate));
    showToast(`${copiedActivities.length} attività incollate nel giorno corrente!`);
  };

  const handlePasteWeek = () => {
    onPasteCopiedToCurrentWeek();
    showToast(`${copiedActivities.length} attività incollate nella settimana corrente!`);
  };

  const handleCustomDatePaste = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customTargetDate) return;
    onPasteCopiedToDate(customTargetDate);
    setShowCustomDateModal(false);
    showToast(`${copiedActivities.length} attività incollate in data ${customTargetDate}!`);
  };

  return (
    <>
      {/* Toast Alert */}
      {toastMessage && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 bg-slate-900 text-white border border-slate-700 px-4 py-2 rounded-xl text-xs font-bold shadow-xl flex items-center gap-2 animate-in fade-in slide-in-from-top-2 duration-200">
          <Check className="w-4 h-4 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Floating Toolbar Container */}
      <aside 
        aria-label="Barra copia e incolla"
        className="fixed bottom-4 sm:bottom-6 left-1/2 -translate-x-1/2 z-40 max-w-[95vw] sm:max-w-2xl w-full px-2"
      >
        <div className="bg-slate-900/95 text-white backdrop-blur-md border border-slate-700/80 shadow-2xl rounded-2xl p-2 sm:p-2.5 flex items-center justify-between gap-2 flex-wrap animate-in fade-in slide-in-from-bottom-4 duration-200">
          
          {/* Left section: Selection info OR Clipboard status */}
          <div className="flex items-center gap-2">
            {hasSelection ? (
              <div className="flex items-center gap-1.5 bg-blue-600/30 border border-blue-500/50 px-2.5 py-1 rounded-xl text-xs font-bold text-blue-200">
                <CheckSquare className="w-3.5 h-3.5 text-blue-400" />
                <span>{selectedCount} selezionat{selectedCount === 1 ? 'a' : 'e'}</span>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 bg-emerald-600/30 border border-emerald-500/50 px-2.5 py-1 rounded-xl text-xs font-bold text-emerald-200">
                <Copy className="w-3.5 h-3.5 text-emerald-400" />
                <span>{copiedActivities.length} negli appunti</span>
              </div>
            )}

            {/* Select all / Deselect toggle */}
            {hasSelection && (
              <button
                type="button"
                onClick={selectedCount === totalActivitiesCount ? onDeselectAll : onSelectAll}
                className="text-[11px] font-semibold text-slate-300 hover:text-white px-2 py-1 rounded-lg hover:bg-slate-800 transition-colors"
              >
                {selectedCount === totalActivitiesCount ? 'Deseleziona' : 'Seleziona tutti'}
              </button>
            )}
          </div>

          {/* Center / Right: Actions */}
          <div className="flex items-center gap-1.5 flex-wrap">
            
            {/* If items are selected: COPY button */}
            {hasSelection && (
              <button
                type="button"
                onClick={handleCopy}
                className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-xs cursor-pointer"
                title="Copia gli eventi selezionati per incollarli altrove"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copia ({selectedCount})</span>
              </button>
            )}

            {/* If items are selected: Quick Duplicate (+1 giorno o +1 settimana) */}
            {hasSelection && (
              <div className="flex items-center bg-slate-800 rounded-xl p-0.5 border border-slate-700 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    onDuplicateSelectedOffset(1);
                    showToast(`${selectedCount} attività duplicate a domani!`);
                  }}
                  className="px-2 py-1 text-[11px] font-bold text-slate-200 hover:text-white hover:bg-slate-700/60 rounded-lg transition-colors"
                  title="Duplica subito al giorno successivo (+1g)"
                >
                  +1g
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDuplicateSelectedOffset(7);
                    showToast(`${selectedCount} attività duplicate alla prossima settimana!`);
                  }}
                  className="px-2 py-1 text-[11px] font-bold text-slate-200 hover:text-white hover:bg-slate-700/60 rounded-lg transition-colors border-l border-slate-700"
                  title="Duplica subito alla prossima settimana (+7g)"
                >
                  +1 sett.
                </button>
              </div>
            )}

            {/* If clipboard has items: PASTE buttons */}
            {hasClipboard && (
              <>
                <button
                  type="button"
                  onClick={handlePasteWeek}
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-xs cursor-pointer"
                  title="Incolla nella settimana attualmente visualizzata"
                >
                  <ClipboardPaste className="w-3.5 h-3.5" />
                  <span>Incolla ({copiedActivities.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowCustomDateModal(true)}
                  className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-800 rounded-xl transition-colors border border-slate-700"
                  title="Incolla in un'altra data specifica"
                >
                  <Calendar className="w-4 h-4 text-amber-400" />
                </button>
              </>
            )}

            {/* If items are selected: DELETE Selected */}
            {hasSelection && (
              showDeleteConfirm ? (
                <div className="flex items-center gap-1 bg-rose-950/80 border border-rose-600/70 p-0.5 rounded-xl">
                  <span className="text-[10px] font-bold text-rose-300 px-1.5">Sicuro?</span>
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteSelected();
                      setShowDeleteConfirm(false);
                      showToast(`${selectedCount} attività eliminate!`);
                    }}
                    className="px-2 py-1 bg-rose-600 hover:bg-rose-500 text-white rounded-lg text-[10px] font-bold"
                  >
                    Sì
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowDeleteConfirm(false)}
                    className="px-1.5 py-1 text-slate-300 hover:text-white text-[10px]"
                  >
                    No
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowDeleteConfirm(true)}
                  className="p-1.5 text-rose-400 hover:text-rose-300 hover:bg-rose-900/30 rounded-xl transition-colors"
                  title="Elimina le attività selezionate"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )
            )}

            {/* Close / Deselect / Clear Clipboard */}
            <button
              type="button"
              onClick={() => {
                if (hasSelection) onDeselectAll();
                if (hasClipboard) onClearClipboard();
              }}
              className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl transition-colors ml-1"
              title={hasSelection ? 'Deseleziona' : 'Svuota appunti'}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

        </div>
      </aside>

      {/* Modal for choosing target date to paste */}
      {showCustomDateModal && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in"
          onClick={() => setShowCustomDateModal(false)}
        >
          <div 
            className="bg-white text-slate-900 rounded-2xl shadow-2xl border border-slate-200 p-5 max-w-sm w-full space-y-4"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-blue-600 text-white flex items-center justify-center">
                  <ClipboardPaste className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="font-bold text-sm text-slate-900">
                    Incolla in Data Specifica
                  </h4>
                  <p className="text-xs text-slate-500">
                    {copiedActivities.length} attività da incollare
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowCustomDateModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCustomDatePaste} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Scegli la Data di Destinazione
                </label>
                <input
                  type="date"
                  value={customTargetDate}
                  onChange={e => setCustomTargetDate(e.target.value)}
                  required
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2 text-sm text-slate-800 font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs text-slate-600 space-y-1">
                <div className="font-semibold text-slate-800 flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-blue-600" />
                  <span>Attività che verranno create:</span>
                </div>
                <div className="max-h-24 overflow-y-auto space-y-0.5 pt-1">
                  {copiedActivities.slice(0, 5).map(a => (
                    <div key={a.id} className="truncate text-slate-700 font-medium">
                      • {a.startTime}-{a.endTime}: {a.title}
                    </div>
                  ))}
                  {copiedActivities.length > 5 && (
                    <div className="text-slate-400 italic">
                      +{copiedActivities.length - 5} altre...
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowCustomDateModal(false)}
                  className="px-3.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Annulla
                </button>
                <button
                  type="submit"
                  className="px-4.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-xs transition-colors flex items-center gap-1.5"
                >
                  <ClipboardPaste className="w-3.5 h-3.5" />
                  <span>Incolla Ora</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};
