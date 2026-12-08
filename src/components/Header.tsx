import React, { useState, useRef, useEffect } from 'react';
import { 
  Calendar, 
  Plus, 
  FileSpreadsheet, 
  Download, 
  Tag, 
  BarChart3, 
  LayoutGrid, 
  Clock, 
  Smartphone, 
  Sparkles,
  CalendarDays,
  Archive,
  FileText,
  ChevronDown,
  Wrench,
  Bot
} from 'lucide-react';
import { ViewMode } from '../types';

interface HeaderProps {
  currentView: ViewMode;
  onSelectView: (view: ViewMode) => void;
  onOpenNewActivity: () => void;
  onOpenCategoryManager: () => void;
  onOpenFileBackupModal: () => void;
  onExportCSV: () => void;
  onOpenSyncModal: () => void;
  onOpenAnnualProgrammer?: () => void;
  onOpenExportPeriodModal?: () => void;
  onOpenDailyLogToday?: () => void;
  isCloudConnected: boolean;
  isLinked: boolean;
}

const VIEW_TABS: { 
  id: ViewMode; 
  label: string; 
  shortLabel: string; 
  icon: React.ComponentType<{ className?: string }>; 
  iconColor: string; 
}[] = [
  { id: 'week', label: 'Settimana', shortLabel: 'Sett.', icon: LayoutGrid, iconColor: 'text-blue-500' },
  { id: 'day', label: 'Giorno', shortLabel: 'Giorno', icon: Clock, iconColor: 'text-amber-500' },
  { id: 'month', label: 'Mese', shortLabel: 'Mese', icon: CalendarDays, iconColor: 'text-emerald-500' },
  { id: 'year', label: 'Anno', shortLabel: 'Anno', icon: Sparkles, iconColor: 'text-purple-500' },
  { id: 'stats', label: 'Statistiche', shortLabel: 'Stats', icon: BarChart3, iconColor: 'text-indigo-500' },
  { id: 'chat', label: 'Coach AI', shortLabel: 'AI', icon: Bot, iconColor: 'text-violet-600' }
];

export const Header: React.FC<HeaderProps> = ({
  currentView,
  onSelectView,
  onOpenNewActivity,
  onOpenCategoryManager,
  onOpenFileBackupModal,
  onExportCSV,
  onOpenSyncModal,
  onOpenAnnualProgrammer,
  onOpenExportPeriodModal,
  onOpenDailyLogToday,
  isCloudConnected,
  isLinked
}) => {
  const [isToolsMenuOpen, setIsToolsMenuOpen] = useState(false);
  const toolsMenuRef = useRef<HTMLDivElement>(null);

  // Close tools dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (toolsMenuRef.current && !toolsMenuRef.current.contains(event.target as Node)) {
        setIsToolsMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-xs">
      {/* Top Bar: Logo, Quick Actions, Tools */}
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4">
        
        {/* Brand Logo & Title */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-slate-900 text-white flex items-center justify-center font-bold text-sm shadow-xs">
            <Calendar className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <h1 className="text-sm sm:text-base font-extrabold text-slate-900 leading-tight">
                Planner Annuale
              </h1>
              <span className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-md">
                2026
              </span>
            </div>
            <p className="text-[11px] text-slate-400 font-medium hidden md:block">
              Calendario, orari, diario e statistiche
            </p>
          </div>
        </div>

        {/* Right side buttons */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">

          {/* Sincronizza PC/Telefono */}
          <button
            onClick={onOpenSyncModal}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-xl border transition-all ${
              isLinked
                ? 'bg-blue-50 border-blue-200 text-blue-800'
                : isCloudConnected
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-white hover:bg-slate-100 border-slate-200 text-slate-700'
            }`}
            title="Sincronizza PC e Telefono"
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span className="hidden md:inline">
              {isLinked ? 'Sincronizzato' : 'Cloud'}
            </span>
            <span className={`w-2 h-2 rounded-full ${isCloudConnected ? 'bg-emerald-500' : 'bg-amber-400'}`} />
          </button>

          {/* Diario Oggi */}
          {onOpenDailyLogToday && (
            <button
              onClick={onOpenDailyLogToday}
              className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-xl transition-colors shadow-2xs"
              title="Apri il diario di oggi per scrivere note e caricare file di sonno/stress"
            >
              <FileText className="w-3.5 h-3.5 text-indigo-600" />
              <span className="hidden sm:inline">Diario Oggi</span>
              <span className="sm:hidden">Diario</span>
            </button>
          )}

          {/* Esporta Periodo (.ZIP con cartelle per giorno) */}
          {onOpenExportPeriodModal && (
            <button
              onClick={onOpenExportPeriodModal}
              className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-bold text-purple-700 bg-purple-50 hover:bg-purple-100 border border-purple-200 rounded-xl transition-all shadow-2xs"
              title="Esporta periodo personalizzato in archivio compresso .ZIP diviso in cartelle per giorno"
            >
              <Archive className="w-3.5 h-3.5 text-purple-600" />
              <span className="hidden sm:inline">Esporta .ZIP</span>
              <span className="sm:hidden">.ZIP</span>
            </button>
          )}

          {/* Strumenti Dropdown (Programma Anno, Categorie, File, CSV) */}
          <div className="relative" ref={toolsMenuRef}>
            <button
              onClick={() => setIsToolsMenuOpen(!isToolsMenuOpen)}
              className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl transition-colors"
              title="Altri strumenti e impostazioni"
            >
              <Wrench className="w-3.5 h-3.5 text-slate-600" />
              <span className="hidden lg:inline">Strumenti</span>
              <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-150 ${isToolsMenuOpen ? 'rotate-180' : ''}`} />
            </button>

            {isToolsMenuOpen && (
              <div className="absolute right-0 mt-1.5 w-56 bg-white rounded-2xl shadow-xl border border-slate-200 py-1.5 z-50 animate-in fade-in duration-100">
                <div className="px-3 py-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-100">
                  Opzioni & Strumenti
                </div>

                {onOpenAnnualProgrammer && (
                  <button
                    onClick={() => {
                      setIsToolsMenuOpen(false);
                      onOpenAnnualProgrammer();
                    }}
                    className="w-full text-left px-3 py-2 text-xs font-bold text-slate-700 hover:bg-blue-50 hover:text-blue-700 flex items-center gap-2 transition-colors"
                  >
                    <Sparkles className="w-4 h-4 text-amber-500" />
                    <span>Programmatore Annuale</span>
                  </button>
                )}

                <button
                  onClick={() => {
                    setIsToolsMenuOpen(false);
                    onOpenCategoryManager();
                  }}
                  className="w-full text-left px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-slate-900 flex items-center gap-2 transition-colors"
                >
                  <Tag className="w-4 h-4 text-indigo-500" />
                  <span>Gestisci Categorie</span>
                </button>

                <button
                  onClick={() => {
                    setIsToolsMenuOpen(false);
                    onOpenFileBackupModal();
                  }}
                  className="w-full text-left px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-slate-900 flex items-center gap-2 transition-colors"
                >
                  <Download className="w-4 h-4 text-emerald-600" />
                  <span>Salva / Carica Backup File</span>
                </button>

                <button
                  onClick={() => {
                    setIsToolsMenuOpen(false);
                    onExportCSV();
                  }}
                  className="w-full text-left px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-slate-900 flex items-center gap-2 transition-colors border-t border-slate-100"
                >
                  <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                  <span>Esporta CSV (Excel)</span>
                </button>
              </div>
            )}
          </div>

          {/* Nuova Attività button */}
          <button
            onClick={onOpenNewActivity}
            className="flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-xl shadow-xs transition-colors shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span className="hidden sm:inline">Nuova Attività</span>
            <span className="sm:hidden">Nuova</span>
          </button>
        </div>

      </div>

      {/* Prominent, Highly-Visible View Switcher Bar */}
      <div className="bg-slate-100/90 border-t border-slate-200/80 px-2 sm:px-6 lg:px-8 py-1.5 sm:py-2">
        <div className="max-w-7xl mx-auto flex items-center justify-center">
          <nav 
            className="grid grid-cols-6 gap-1 sm:gap-2 w-full max-w-4xl"
            aria-label="Modalità di visualizzazione del calendario"
          >
            {VIEW_TABS.map(tab => {
              const Icon = tab.icon;
              const isActive = currentView === tab.id;
              const isStats = tab.id === 'stats';
              const isChat = tab.id === 'chat';

              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onSelectView(tab.id)}
                  className={`flex items-center justify-center gap-1 sm:gap-2 py-2 px-1 sm:px-3 rounded-xl text-xs font-extrabold transition-all duration-150 cursor-pointer ${
                    isActive
                      ? isChat
                        ? 'bg-violet-600 text-white shadow-md ring-2 ring-violet-400/40 scale-[1.02]'
                        : isStats
                        ? 'bg-indigo-600 text-white shadow-md ring-2 ring-indigo-400/40 scale-[1.02]'
                        : 'bg-slate-900 text-white shadow-md ring-2 ring-slate-800/30 scale-[1.02]'
                      : isChat
                      ? 'bg-violet-50 hover:bg-violet-100 text-violet-900 border border-violet-200 hover:border-violet-300 shadow-2xs'
                      : isStats
                      ? 'bg-indigo-50 hover:bg-indigo-100 text-indigo-900 border border-indigo-200 hover:border-indigo-300 shadow-2xs'
                      : 'bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 hover:border-slate-300 hover:text-slate-900 shadow-2xs'
                  }`}
                  title={`Visualizzazione ${tab.label}`}
                >
                  <Icon className={`w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 ${isActive ? 'text-white' : tab.iconColor}`} />
                  <span className="hidden sm:inline">{tab.label}</span>
                  <span className="sm:hidden text-[11px] truncate">{tab.shortLabel}</span>
                  {isStats && !isActive && (
                    <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 shrink-0 hidden md:inline-block" />
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </div>
    </header>
  );
};
