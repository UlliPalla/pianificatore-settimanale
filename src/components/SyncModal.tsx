import React, { useState, useRef } from 'react';
import { 
  X, 
  Smartphone, 
  Laptop, 
  Check, 
  Copy, 
  LogIn, 
  LogOut, 
  Cloud, 
  CloudCheck, 
  RefreshCw, 
  AlertCircle,
  ArrowRight,
  Bot,
  Watch,
  Upload,
  Terminal
} from 'lucide-react';
import { User } from 'firebase/auth';
import { DailyLog } from '../types';

interface SyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  syncCode: string;
  activeUid?: string | null;
  isLinked: boolean;
  user: User | null;
  onSignInWithGoogle: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onLinkSyncCode: (code: string) => Promise<boolean>;
  onResetToOwnDevice: () => void;
  onImportGarminLogs?: (logs: DailyLog[]) => void;
  isCloudConnected: boolean;
}

export const SyncModal: React.FC<SyncModalProps> = ({
  isOpen,
  onClose,
  syncCode,
  activeUid,
  isLinked,
  user,
  onSignInWithGoogle,
  onSignOut,
  onLinkSyncCode,
  onResetToOwnDevice,
  onImportGarminLogs,
  isCloudConnected
}) => {
  const [activeTab, setActiveTab] = useState<'devices' | 'agent'>('devices');
  const [inputCode, setInputCode] = useState('');
  const [copied, setCopied] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [linkLoading, setLinkLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [garminImportFeedback, setGarminImportFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const garminFileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleCopy = () => {
    navigator.clipboard.writeText(syncCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleCopyText = (key: string, value: string) => {
    navigator.clipboard.writeText(value);
    setCopiedField(key);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const handleGarminJsonUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !onImportGarminLogs) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const parsed = JSON.parse(String(ev.target?.result || ''));
        const items: DailyLog[] = Array.isArray(parsed)
          ? parsed
          : Array.isArray(parsed.dailyLogs)
          ? parsed.dailyLogs
          : parsed.date
          ? [parsed]
          : [];

        const valid = items.filter(item => item && typeof item.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.date));
        if (valid.length === 0) {
          setGarminImportFeedback({
            type: 'error',
            message: 'File JSON non valido: nessuna giornata con data YYYY-MM-DD trovata.'
          });
          return;
        }

        onImportGarminLogs(valid);
        setGarminImportFeedback({
          type: 'success',
          message: `Importati con successo i dati Garmin di ${valid.length} giorn${valid.length === 1 ? 'o' : 'i'}!`
        });
      } catch {
        setGarminImportFeedback({
          type: 'error',
          message: 'Errore nella lettura del file JSON.'
        });
      }
    };
    reader.readAsText(file);
    if (garminFileInputRef.current) garminFileInputRef.current.value = '';
  };

  const handleLinkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputCode.trim()) return;

    setLinkLoading(true);
    setFeedback(null);
    const success = await onLinkSyncCode(inputCode.trim().toUpperCase());
    setLinkLoading(false);

    if (success) {
      setFeedback({
        type: 'success',
        message: 'Dispositivo collegato con successo! I dati sono sincronizzati.'
      });
      setInputCode('');
    } else {
      setFeedback({
        type: 'error',
        message: 'Codice non trovato o non valido. Verifica il codice e riprova.'
      });
    }
  };

  const envSnippet = `PLANNER_SYNC_CODE=${syncCode || 'TUO_CODICE'}\nGARMIN_EMAIL=tua@email.com\nGARMIN_PASSWORD=tua_password`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in duration-150">
      <div 
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-lg w-full overflow-hidden flex flex-col max-h-[92vh]"
        onClick={e => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
              {activeTab === 'agent' ? <Bot className="w-4 h-4" /> : <Smartphone className="w-4 h-4" />}
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-sm">
                Sincronizzazione Cloud, Agente AI & Garmin
              </h3>
              <p className="text-[11px] text-slate-500">
                Collega dispositivi, Garmin Connect e agenti esterni in tempo reale
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Switcher */}
        <div className="px-4 pt-3 bg-slate-50/70 border-b border-slate-100 flex gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('devices')}
            className={`px-3 py-2 text-xs font-bold rounded-t-xl border-b-2 transition-colors flex items-center gap-1.5 ${
              activeTab === 'devices'
                ? 'border-blue-600 text-blue-700 bg-white'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>Dispositivi & Cloud</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('agent')}
            className={`px-3 py-2 text-xs font-bold rounded-t-xl border-b-2 transition-colors flex items-center gap-1.5 ${
              activeTab === 'agent'
                ? 'border-indigo-600 text-indigo-700 bg-white'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <Bot className="w-3.5 h-3.5" />
            <span>Agente AI & Garmin</span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 space-y-5 overflow-y-auto">

          {/* Cloud status banner */}
          <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
            <div className="flex items-center gap-2">
              <span className={`w-2.5 h-2.5 rounded-full ${isCloudConnected ? 'bg-emerald-500 animate-pulse' : 'bg-amber-400'}`} />
              <span className="font-semibold text-slate-800">
                {isCloudConnected ? 'Cloud Online & Attivo' : 'Connessione al Cloud in corso...'}
              </span>
            </div>
            <span className="text-[11px] text-slate-500">
              Salvataggio in tempo reale
            </span>
          </div>

          {activeTab === 'agent' ? (
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl bg-indigo-50/70 border border-indigo-200 space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-indigo-900">
                  <Watch className="w-4 h-4 text-indigo-600" />
                  <span>Accesso Diretto per Agente AI & Garmin Connect</span>
                </div>
                <p className="text-[11px] text-indigo-900/80 leading-relaxed">
                  L'agente può accedere al tuo calendario in tempo reale usando il tuo <strong>Codice Agente</strong>: aggiorna automaticamente <strong>sonno, stress, Body Battery, HRV, passi e allenamenti</strong> da Garmin e può <strong>creare, modificare o segnare completate</strong> le attività nel calendario.
                </p>
              </div>

              {/* Agent Code & UID */}
              <div className="space-y-2.5">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-bold uppercase text-slate-500 block">
                      Codice Agente (PLANNER_SYNC_CODE)
                    </span>
                    <span className="text-lg font-mono font-black text-slate-900 tracking-wider">
                      {syncCode || 'Caricamento...'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyText('code', syncCode)}
                    className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:border-slate-400 text-slate-700 text-xs font-bold flex items-center gap-1.5"
                  >
                    {copiedField === 'code' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-slate-500" />}
                    <span>{copiedField === 'code' ? 'Copiato!' : 'Copia'}</span>
                  </button>
                </div>

                {activeUid && (
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-[10px] font-bold uppercase text-slate-500 block">
                        ID Calendario Cloud (UID)
                      </span>
                      <span className="text-xs font-mono font-semibold text-slate-700 truncate block">
                        {activeUid}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopyText('uid', activeUid)}
                      className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:border-slate-400 text-slate-700 text-xs font-bold flex items-center gap-1.5 shrink-0"
                    >
                      {copiedField === 'uid' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-slate-500" />}
                      <span>{copiedField === 'uid' ? 'Copiato!' : 'Copia'}</span>
                    </button>
                  </div>
                )}
              </div>

              {/* .env snippet */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                    <Terminal className="w-3.5 h-3.5 text-slate-500" />
                    <span>Configurazione Agente (agent/.env)</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopyText('env', envSnippet)}
                    className="text-[11px] font-bold text-indigo-600 hover:text-indigo-700 flex items-center gap-1"
                  >
                    {copiedField === 'env' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedField === 'env' ? 'Copiato!' : 'Copia .env'}</span>
                  </button>
                </div>
                <pre className="p-3 rounded-xl bg-slate-900 text-slate-100 text-[11px] font-mono overflow-x-auto leading-relaxed">
{envSnippet}
                </pre>
              </div>

              {/* Manual Garmin JSON Import */}
              {onImportGarminLogs && (
                <div className="p-3.5 rounded-xl bg-slate-50 border border-dashed border-slate-300 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-bold text-slate-800 block">
                        Importazione Rapida JSON Garmin
                      </span>
                      <span className="text-[11px] text-slate-500">
                        Carica un file esportato da <code className="font-mono">garmin_sync.py --export-json</code>
                      </span>
                    </div>
                    <input
                      ref={garminFileInputRef}
                      type="file"
                      accept=".json,application/json"
                      onChange={handleGarminJsonUpload}
                      className="hidden"
                      id="garmin-json-import-input"
                    />
                    <label
                      htmlFor="garmin-json-import-input"
                      className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold cursor-pointer flex items-center gap-1.5 shrink-0"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Importa JSON</span>
                    </label>
                  </div>

                  {garminImportFeedback && (
                    <div className={`p-2 rounded-lg text-xs font-medium flex items-center gap-2 ${
                      garminImportFeedback.type === 'success'
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        : 'bg-rose-50 text-rose-800 border border-rose-200'
                    }`}>
                      {garminImportFeedback.type === 'success' ? <Check className="w-3.5 h-3.5 shrink-0" /> : <AlertCircle className="w-3.5 h-3.5 shrink-0" />}
                      <span>{garminImportFeedback.message}</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <>

          {/* Option 1: Sync Code */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Metodo 1 • Codice Sincronizzazione
              </span>
              {isLinked && (
                <span className="text-[11px] font-bold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-md">
                  Dispositivo Collegato
                </span>
              )}
            </div>

            {/* Current Sync Code Box */}
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
              <div>
                <span className="text-[11px] text-slate-500 block font-medium">
                  Il codice di questo calendario:
                </span>
                <span className="text-xl font-mono font-black text-slate-900 tracking-wider">
                  {syncCode || 'Caricamento...'}
                </span>
              </div>

              <button
                type="button"
                onClick={handleCopy}
                className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:border-slate-400 text-slate-700 text-xs font-bold transition-all shadow-xs flex items-center gap-1.5"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span className="text-emerald-600">Copiato!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-slate-500" />
                    <span>Copia</span>
                  </>
                )}
              </button>
            </div>

            <p className="text-[11px] text-slate-500 leading-relaxed">
              Per vedere lo stesso programma sul telefono o su un altro PC: apri questa pagina sull'altro dispositivo e inserisci il codice qui sotto.
            </p>

            {/* Form to enter sync code from other device */}
            <form onSubmit={handleLinkSubmit} className="flex gap-2">
              <input
                type="text"
                value={inputCode}
                onChange={e => setInputCode(e.target.value.toUpperCase())}
                placeholder="Es. AB3XYZ"
                maxLength={8}
                className="flex-1 bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm font-mono font-bold uppercase tracking-wider text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <button
                type="submit"
                disabled={linkLoading || !inputCode.trim()}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-colors shadow-xs flex items-center gap-1.5 shrink-0"
              >
                {linkLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <ArrowRight className="w-3.5 h-3.5" />}
                <span>Collega</span>
              </button>
            </form>

            {/* Feedback alert */}
            {feedback && (
              <div className={`p-2.5 rounded-xl text-xs font-medium flex items-center gap-2 ${
                feedback.type === 'success' 
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : 'bg-rose-50 text-rose-800 border border-rose-200'
              }`}>
                {feedback.type === 'success' ? <Check className="w-4 h-4 shrink-0 text-emerald-600" /> : <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />}
                <span>{feedback.message}</span>
              </div>
            )}

            {isLinked && (
              <div className="text-right">
                <button
                  type="button"
                  onClick={() => {
                    onResetToOwnDevice();
                    setFeedback({ type: 'success', message: 'Tornato al calendario locale di questo dispositivo.' });
                  }}
                  className="text-[11px] text-rose-600 hover:text-rose-700 underline font-medium"
                >
                  Scollega da questo codice
                </button>
              </div>
            )}
          </div>

          {/* Divider */}
          <div className="relative flex items-center justify-center">
            <div className="border-t border-slate-200 w-full" />
            <span className="bg-white px-3 text-[11px] text-slate-400 uppercase font-bold tracking-wider absolute">
              Oppure
            </span>
          </div>

          {/* Option 2: Google Account */}
          <div className="space-y-2">
            <span className="text-xs font-bold text-slate-700 uppercase tracking-wider block">
              Metodo 2 • Accedi con Google
            </span>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Accedendo con il tuo account Google su entrambi i dispositivi, i tuoi dati saranno sincronizzati automaticamente senza bisogno di codici.
            </p>

            {user && !user.isAnonymous ? (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between">
                <div className="text-xs">
                  <span className="text-[10px] text-emerald-700 font-bold block uppercase">Connesso come:</span>
                  <span className="font-bold text-slate-800">{user.email || user.displayName}</span>
                </div>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="text-xs font-semibold text-rose-600 hover:text-rose-700 flex items-center gap-1"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Esci</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onSignInWithGoogle}
                className="w-full py-2.5 px-4 bg-white hover:bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-700 transition-colors shadow-xs flex items-center justify-center gap-2"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                </svg>
                <span>Accedi con Google</span>
              </button>
            )}
          </div>
            </>
          )}

        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-50 border-t border-slate-100 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl transition-colors shadow-xs"
          >
            Fatto
          </button>
        </div>

      </div>
    </div>
  );
};
