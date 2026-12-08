import React, { useState, useEffect, useRef } from 'react';
import { GoogleGenAI, Type, FunctionDeclaration } from '@google/genai';
import {
  Bot,
  Send,
  Mic,
  MicOff,
  Sparkles,
  KeyRound,
  Trash2,
  CheckCircle2,
  Moon,
  Zap,
  BatteryCharging,
  Heart,
  Calendar,
  ExternalLink,
  AlertCircle,
  Loader2,
  Settings2,
} from 'lucide-react';
import { Activity, Category, DailyLog, DayKey, SleepQuality } from '../types';
import { formatDateISO, parseDateISO, JS_DAY_TO_KEY } from '../utils/dateUtils';
import { calculateMinutes } from '../utils/storage';

const GEMINI_KEY_STORAGE = 'planner_gemini_api_key_v1';
const CHAT_HISTORY_STORAGE = 'planner_ai_coach_history_v1';

interface ChatActionBadge {
  label: string;
  type: 'add' | 'update' | 'delete' | 'log' | 'category';
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  actions?: ChatActionBadge[];
  timestamp: string;
}

interface AiCoachViewProps {
  activities: Activity[];
  categories: Category[];
  dailyLogs: Record<string, DailyLog>;
  currentDate: Date;
  onSaveActivity: (activity: Activity) => void;
  onDeleteActivity: (id: string) => void;
  onSaveDailyLog: (log: DailyLog) => void;
  onSaveCategories: (categories: Category[]) => void;
}

const TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'add_activity',
    description:
      'Aggiunge una nuova attività nel calendario. Usa SEMPRE la categoria/materia più specifica tra quelle esistenti (es. Fisica, Informatica, Matematica, ecc.) usando il suo categoryId esatto.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: 'Titolo chiaro dell’attività' },
        date: { type: Type.STRING, description: 'Data nel formato YYYY-MM-DD' },
        startTime: { type: Type.STRING, description: 'Ora di inizio HH:MM (es. 12:10)' },
        endTime: { type: Type.STRING, description: 'Ora di fine HH:MM (es. 13:10)' },
        categoryId: {
          type: Type.STRING,
          description: 'ID esatto della categoria (es. cat-fisica, cat-studio, ecc.) preso dalla lista categorie',
        },
        status: {
          type: Type.STRING,
          description: '"planned" per attività future/da fare, "completed" per attività già svolte',
        },
        notes: { type: Type.STRING, description: 'Note opzionali dettagliate' },
      },
      required: ['title', 'date', 'startTime', 'endTime', 'categoryId'],
    },
  },
  {
    name: 'update_activity',
    description: 'Modifica un’attività esistente nel calendario (titolo, data, orari, categoria, stato o note).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        activityId: { type: Type.STRING, description: 'ID esatto dell’attività da modificare' },
        title: { type: Type.STRING },
        date: { type: Type.STRING, description: 'YYYY-MM-DD' },
        startTime: { type: Type.STRING, description: 'HH:MM' },
        endTime: { type: Type.STRING, description: 'HH:MM' },
        categoryId: { type: Type.STRING },
        status: { type: Type.STRING, description: '"planned" o "completed"' },
        notes: { type: Type.STRING },
      },
      required: ['activityId'],
    },
  },
  {
    name: 'delete_activity',
    description: 'Elimina un’attività dal calendario dato il suo ID esatto.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        activityId: { type: Type.STRING, description: 'ID esatto dell’attività da eliminare' },
      },
      required: ['activityId'],
    },
  },
  {
    name: 'create_category',
    description: 'Crea una nuova categoria/materia (es. Fisica, Informatica, Matematica) se non esiste già.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        name: { type: Type.STRING, description: 'Nome della materia o categoria (es. Fisica)' },
        color: { type: Type.STRING, description: 'Colore esadecimale (es. #2563eb, #7c3aed, #059669, #ea580c)' },
      },
      required: ['name', 'color'],
    },
  },
  {
    name: 'update_daily_log',
    description: 'Aggiorna le note del diario giornaliero o i parametri di sonno/stress/energia di una data.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        date: { type: Type.STRING, description: 'Data YYYY-MM-DD' },
        note: { type: Type.STRING, description: 'Nota giornaliera' },
        sleepHours: { type: Type.NUMBER },
        sleepQuality: { type: Type.STRING, description: 'ottimo | buono | sufficiente | scarso' },
        stressLevel: { type: Type.NUMBER, description: 'Intero da 1 a 5' },
        energyLevel: { type: Type.NUMBER, description: 'Intero da 1 a 5' },
      },
      required: ['date'],
    },
  },
];

const QUICK_PROMPTS = [
  'Come sono messo con sonno, stress e Body Battery oggi? Come mi consigli di organizzare lo studio?',
  'Cosa ho in programma oggi e domani?',
  'Analizza l’andamento della mia settimana tra energie Garmin e ore svolte',
  'Consigliami gli orari migliori per studiare le materie più impegnative oggi',
];

function dateToDayKey(dateStr: string): DayKey {
  const d = parseDateISO(dateStr);
  return JS_DAY_TO_KEY[d.getDay()] || 'lun';
}

export const AiCoachView: React.FC<AiCoachViewProps> = ({
  activities,
  categories,
  dailyLogs,
  currentDate,
  onSaveActivity,
  onDeleteActivity,
  onSaveDailyLog,
  onSaveCategories,
}) => {
  const [apiKey, setApiKey] = useState<string>(() => localStorage.getItem(GEMINI_KEY_STORAGE) || '');
  const [keyInput, setKeyInput] = useState('');
  const [showKeyConfig, setShowKeyConfig] = useState<boolean>(() => !localStorage.getItem(GEMINI_KEY_STORAGE));

  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    try {
      const raw = localStorage.getItem(CHAT_HISTORY_STORAGE);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return [
      {
        id: 'welcome',
        role: 'assistant',
        text:
          'Ciao! Sono il tuo **Coach AI Gemini** collegato direttamente al tuo calendario e ai tuoi dati **Garmin Connect**.\n\n' +
          'Puoi parlarmi (anche col microfono 🎙️) per:\n' +
          '• **Segnare o modificare attività** (es. *"Dalle 12:10 alle 13:10 ho fatto Fisica, segnamelo"* — uso automaticamente la materia dedicata!)\n' +
          '• **Sapere cosa hai in programma** oggi o questa settimana\n' +
          '• **Gestire al meglio le tue energie** in base a Sonno, Stress, Body Battery e HRV.',
        timestamp: new Date().toISOString(),
      },
    ];
  });

  const [inputText, setInputText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isListening, setIsListening] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    try {
      localStorage.setItem(CHAT_HISTORY_STORAGE, JSON.stringify(messages.slice(-40)));
    } catch {
      // ignore
    }
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const todayISO = formatDateISO(new Date());
  const todayLog = dailyLogs[todayISO];
  const todayActs = activities.filter(a => a.date === todayISO);
  const todayCompletedHours =
    Math.round(
      (todayActs
        .filter(a => a.status === 'completed')
        .reduce((acc, a) => acc + calculateMinutes(a.startTime, a.endTime), 0) /
        60) *
        10
    ) / 10;

  const handleSaveApiKey = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = keyInput.trim();
    if (!trimmed) return;
    localStorage.setItem(GEMINI_KEY_STORAGE, trimmed);
    setApiKey(trimmed);
    setKeyInput('');
    setShowKeyConfig(false);
    setErrorMsg(null);
  };

  const handleClearKey = () => {
    localStorage.removeItem(GEMINI_KEY_STORAGE);
    setApiKey('');
    setShowKeyConfig(true);
  };

  const handleClearChat = () => {
    const fresh: ChatMessage[] = [
      {
        id: `welcome-${Date.now()}`,
        role: 'assistant',
        text: 'Chat ripulita! Dimmi pure cosa vuoi pianificare, segnare sul calendario o analizzare sulle tue energie.',
        timestamp: new Date().toISOString(),
      },
    ];
    setMessages(fresh);
  };

  const toggleVoiceInput = () => {
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      setErrorMsg('Il riconoscimento vocale non è supportato da questo browser (usa Chrome, Edge o Safari).');
      return;
    }

    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }

    const rec = new SpeechRec();
    rec.lang = 'it-IT';
    rec.interimResults = false;
    rec.maxAlternatives = 1;

    rec.onstart = () => {
      setIsListening(true);
      setErrorMsg(null);
    };
    rec.onresult = (event: any) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        setInputText(prev => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    rec.onerror = () => {
      setIsListening(false);
    };
    rec.onend = () => {
      setIsListening(false);
    };

    recognitionRef.current = rec;
    rec.start();
  };

  const buildSystemPrompt = () => {
    const recentLogs = (Object.values(dailyLogs) as DailyLog[])
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 14)
      .map(l => ({
        date: l.date,
        sleepHours: l.sleepHours,
        sleepQuality: l.sleepQuality,
        stressLevel: l.stressLevel,
        energyLevel: l.energyLevel,
        note: l.note,
        garmin: l.garmin,
      }));

    // Include activities around current date (+/- 14 days)
    const refTime = currentDate.getTime();
    const relevantActs = activities
      .filter(a => {
        if (!a.date) return true;
        const diffDays = Math.abs((parseDateISO(a.date).getTime() - refTime) / 86400000);
        return diffDays <= 14;
      })
      .sort((a, b) => (a.date || '').localeCompare(b.date || '') || a.startTime.localeCompare(b.startTime))
      .map(a => ({
        id: a.id,
        date: a.date,
        day: a.day,
        startTime: a.startTime,
        endTime: a.endTime,
        title: a.title,
        categoryId: a.categoryId,
        status: a.status,
        notes: a.notes,
      }));

    const todayObj = new Date();
    const todayFormatted = todayObj.toLocaleDateString('it-IT', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });

    return `Sei il Coach AI personale dell'utente integrato nel suo Pianificatore Settimanale.
Rispondi sempre in italiano, in modo chiaro, concreto, empatico e diretto.
Oggi è ${todayFormatted} (${todayISO}), ora locale ${todayObj.toTimeString().slice(0, 5)}.

REGOLE FONDAMENTALI PER LE MODIFICHE AL CALENDARIO:
1. Quando l'utente descrive attività già fatte (es. "stamattina ho fatto fisica dalle 12:10 alle 13:10") usa status="completed". Quando pianifica attività future usa status="planned".
2. REGOLA MATERIE/CATEGORIE: Controlla SEMPRE la lista delle categorie disponibili qui sotto. Se l'utente cita una materia specifica (es. Fisica, Informatica, Matematica, ecc.) usa SEMPRE l'ID della categoria dedicata a quella materia! Se la categoria specifica della materia non esiste ancora, puoi crearla prima con create_category oppure usare la più specifica disponibile.
3. Puoi chiamare più tool in un solo turno (es. aggiungere più attività e aggiornare il diario).
4. Quando l'utente chiede consigli su energie, recupero o gestione dello studio, usa SEMPRE i dati reali di Garmin (ore di sonno, Sleep Score, fasi Deep/REM, Stress medio, Body Battery, HRV, FC a riposo, Passi) presenti nei dailyLogs qui sotto.

CATEGORIE DISPONIBILI:
${JSON.stringify(categories, null, 2)}

ATTIVITÀ RECENTI E PROSSIME (±14 giorni):
${JSON.stringify(relevantActs, null, 2)}

DIARI E DATI GARMIN (ultimi 14 giorni):
${JSON.stringify(recentLogs, null, 2)}`;
  };

  const handleSend = async (customText?: string) => {
    const promptText = (customText ?? inputText).trim();
    if (!promptText || isLoading) return;

    if (!apiKey) {
      setShowKeyConfig(true);
      setErrorMsg('Inserisci prima la tua Gemini API Key gratuita per attivare il Coach AI.');
      return;
    }

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      text: promptText,
      timestamp: new Date().toISOString(),
    };

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setInputText('');
    setIsLoading(true);
    setErrorMsg(null);

    // Local mutable copies so chained tool calls within the same turn stay consistent
    let liveCategories = [...categories];
    let liveActivities = [...activities];
    const performedActions: ChatActionBadge[] = [];

    try {
      const ai = new GoogleGenAI({ apiKey });

      const historyContents: any[] = nextMessages.slice(-12).map(m => ({
        role: m.role === 'user' ? 'user' : 'model',
        parts: [{ text: m.text }],
      }));

      let response = await ai.models.generateContent({
        model: 'gemini-3.5-flash-lite',
        contents: historyContents,
        config: {
          systemInstruction: buildSystemPrompt(),
          tools: [{ functionDeclarations: TOOL_DECLARATIONS }],
        },
      });

      // Handle up to 4 rounds of function calls
      let rounds = 0;
      while (response.functionCalls && response.functionCalls.length > 0 && rounds < 4) {
        rounds++;
        const modelContent = response.candidates?.[0]?.content;
        if (modelContent) {
          historyContents.push(modelContent);
        }

        const functionResponseParts: any[] = [];

        for (const call of response.functionCalls) {
          const args = (call.args || {}) as Record<string, any>;
          let toolResult: Record<string, any> = { ok: true };

          try {
            if (call.name === 'create_category') {
              const catName = String(args.name || '').trim();
              const existing = liveCategories.find(c => c.name.toLowerCase() === catName.toLowerCase());
              if (existing) {
                toolResult = { ok: true, category: existing, alreadyExisted: true };
              } else {
                const newCat: Category = {
                  id: `cat-${catName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36).slice(-3)}`,
                  name: catName,
                  color: String(args.color || '#6366f1'),
                };
                liveCategories = [...liveCategories, newCat];
                onSaveCategories(liveCategories);
                performedActions.push({ label: `Nuova categoria: ${newCat.name}`, type: 'category' });
                toolResult = { ok: true, category: newCat };
              }
            } else if (call.name === 'add_activity') {
              const dateStr = String(args.date || todayISO);
              const requestedCat = String(args.categoryId || '');
              const matchedCat =
                liveCategories.find(
                  c =>
                    c.id.toLowerCase() === requestedCat.toLowerCase() ||
                    c.name.toLowerCase() === requestedCat.toLowerCase()
                ) || liveCategories[0];

              const newAct: Activity = {
                id: `ai-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                date: dateStr,
                day: dateToDayKey(dateStr),
                title: String(args.title || 'Attività'),
                startTime: String(args.startTime || '09:00'),
                endTime: String(args.endTime || '10:00'),
                categoryId: matchedCat ? matchedCat.id : 'cat-personale',
                status: args.status === 'completed' ? 'completed' : 'planned',
                notes: args.notes ? String(args.notes) : '',
                source: 'agent',
              };
              onSaveActivity(newAct);
              liveActivities = [...liveActivities, newAct];
              performedActions.push({
                label: `Aggiunta: ${newAct.title} (${newAct.startTime}-${newAct.endTime} • ${matchedCat?.name || newAct.categoryId})`,
                type: 'add',
              });
              toolResult = { ok: true, activity: newAct };
            } else if (call.name === 'update_activity') {
              const target = liveActivities.find(a => a.id === args.activityId);
              if (!target) {
                toolResult = { ok: false, error: `Attività ${args.activityId} non trovata` };
              } else {
                const updatedDate = args.date ? String(args.date) : target.date;
                const updated: Activity = {
                  ...target,
                  ...(args.title ? { title: String(args.title) } : {}),
                  ...(updatedDate ? { date: updatedDate, day: dateToDayKey(updatedDate) } : {}),
                  ...(args.startTime ? { startTime: String(args.startTime) } : {}),
                  ...(args.endTime ? { endTime: String(args.endTime) } : {}),
                  ...(args.categoryId ? { categoryId: String(args.categoryId) } : {}),
                  ...(args.status === 'completed' || args.status === 'planned' ? { status: args.status } : {}),
                  ...(args.notes !== undefined ? { notes: String(args.notes) } : {}),
                };
                onSaveActivity(updated);
                liveActivities = liveActivities.map(a => (a.id === updated.id ? updated : a));
                performedActions.push({ label: `Modificata: ${updated.title}`, type: 'update' });
                toolResult = { ok: true, activity: updated };
              }
            } else if (call.name === 'delete_activity') {
              const target = liveActivities.find(a => a.id === args.activityId);
              onDeleteActivity(String(args.activityId));
              liveActivities = liveActivities.filter(a => a.id !== args.activityId);
              performedActions.push({ label: `Eliminata: ${target?.title || args.activityId}`, type: 'delete' });
              toolResult = { ok: true, deleted: args.activityId };
            } else if (call.name === 'update_daily_log') {
              const d = String(args.date || todayISO);
              const existing = dailyLogs[d];
              const updatedLog: DailyLog = {
                date: d,
                note: args.note !== undefined ? String(args.note) : existing?.note || '',
                sleepHours: args.sleepHours !== undefined ? Number(args.sleepHours) : existing?.sleepHours,
                sleepQuality: (args.sleepQuality as SleepQuality | undefined) || existing?.sleepQuality,
                stressLevel: args.stressLevel !== undefined ? Number(args.stressLevel) : existing?.stressLevel,
                energyLevel: args.energyLevel !== undefined ? Number(args.energyLevel) : existing?.energyLevel,
                garmin: existing?.garmin,
                source: existing?.source || 'agent',
                attachments: existing?.attachments || [],
                updatedAt: new Date().toISOString(),
              };
              onSaveDailyLog(updatedLog);
              performedActions.push({ label: `Diario aggiornato (${d})`, type: 'log' });
              toolResult = { ok: true, date: d };
            }
          } catch (toolErr: any) {
            toolResult = { ok: false, error: toolErr?.message || 'Errore esecuzione tool' };
          }

          functionResponseParts.push({
            functionResponse: {
              name: call.name,
              response: toolResult,
            },
          });
        }

        historyContents.push({
          role: 'user',
          parts: functionResponseParts,
        });

        response = await ai.models.generateContent({
          model: 'gemini-3.5-flash-lite',
          contents: historyContents,
          config: {
            systemInstruction: buildSystemPrompt(),
            tools: [{ functionDeclarations: TOOL_DECLARATIONS }],
          },
        });
      }

      const replyText =
        response.text ||
        (performedActions.length > 0
          ? 'Ho applicato le modifiche richieste al tuo calendario!'
          : 'Non ho ricevuto testo di risposta. Riprova.');

      setMessages(prev => [
        ...prev,
        {
          id: `assistant-${Date.now()}`,
          role: 'assistant',
          text: replyText,
          actions: performedActions.length > 0 ? performedActions : undefined,
          timestamp: new Date().toISOString(),
        },
      ]);
    } catch (err: any) {
      console.error('Gemini Coach error:', err);
      const msg = err?.message || 'Errore nella comunicazione con Gemini.';
      if (msg.includes('API_KEY_INVALID') || msg.includes('401') || msg.includes('403')) {
        setErrorMsg('API Key Gemini non valida o scaduta. Controllala cliccando sull’icona chiave in alto.');
        setShowKeyConfig(true);
      } else {
        setErrorMsg(`Errore Gemini: ${msg}`);
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-4">
      {/* Live Energy & Garmin Status Bar */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white rounded-2xl p-4 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center shrink-0">
            <Bot className="w-5 h-5 text-indigo-300" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm sm:text-base font-extrabold tracking-tight">
                Coach AI & Assistente Calendario
              </h2>
              <span className="px-2 py-0.5 text-[10px] font-bold bg-indigo-500/30 text-indigo-200 rounded-full border border-indigo-400/30">
                Gemini 3.5
              </span>
            </div>
            <p className="text-[11px] text-slate-300">
              Parla o scrivi per segnare attività, spostare impegni e gestire al meglio le energie
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {todayLog?.sleepHours !== undefined && (
            <span className="px-2.5 py-1 rounded-xl bg-white/10 text-[11px] font-bold flex items-center gap-1">
              <Moon className="w-3.5 h-3.5 text-indigo-300" />
              {todayLog.sleepHours}h
            </span>
          )}
          {todayLog?.garmin?.bodyBatteryHigh !== undefined && (
            <span className="px-2.5 py-1 rounded-xl bg-white/10 text-[11px] font-bold flex items-center gap-1">
              <BatteryCharging className="w-3.5 h-3.5 text-emerald-400" />
              BB {todayLog.garmin.bodyBatteryHigh}
            </span>
          )}
          {todayLog?.garmin?.stressAvg !== undefined && (
            <span className="px-2.5 py-1 rounded-xl bg-white/10 text-[11px] font-bold flex items-center gap-1">
              <Zap className="w-3.5 h-3.5 text-amber-400" />
              Stress {todayLog.garmin.stressAvg}
            </span>
          )}
          {todayLog?.garmin?.hrvAvg !== undefined && (
            <span className="px-2.5 py-1 rounded-xl bg-white/10 text-[11px] font-bold flex items-center gap-1">
              <Heart className="w-3.5 h-3.5 text-rose-400" />
              HRV {todayLog.garmin.hrvAvg}
            </span>
          )}
          <span className="px-2.5 py-1 rounded-xl bg-white/10 text-[11px] font-bold flex items-center gap-1">
            <Calendar className="w-3.5 h-3.5 text-sky-300" />
            {todayCompletedHours}h oggi
          </span>

          <button
            type="button"
            onClick={() => setShowKeyConfig(prev => !prev)}
            className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-slate-200 transition-colors"
            title="Configura Gemini API Key"
          >
            <Settings2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleClearChat}
            className="p-1.5 rounded-xl bg-white/10 hover:bg-rose-500/30 text-slate-200 transition-colors"
            title="Nuova conversazione"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Gemini API Key Setup Panel */}
      {showKeyConfig && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 space-y-3 shadow-xs">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2.5">
              <KeyRound className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h3 className="text-xs font-extrabold text-amber-950 uppercase tracking-wider">
                  Collega la tua Gemini API Key (Gratuita)
                </h3>
                <p className="text-xs text-amber-900/80 leading-relaxed">
                  La chiave viene salvata <strong>solo nel tuo browser</strong> (mai su GitHub) e permette al Coach AI di leggere i tuoi dati Garmin e modificare il calendario parlando con te.
                </p>
                <a
                  href="https://aistudio.google.com/apikey"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-bold text-indigo-700 hover:underline"
                >
                  <span>Ottieni gratis la tua API Key su Google AI Studio</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>
            {apiKey && (
              <button
                type="button"
                onClick={handleClearKey}
                className="text-[11px] font-bold text-rose-600 hover:underline shrink-0"
              >
                Rimuovi chiave
              </button>
            )}
          </div>

          <form onSubmit={handleSaveApiKey} className="flex gap-2">
            <input
              type="password"
              value={keyInput}
              onChange={e => setKeyInput(e.target.value)}
              placeholder={apiKey ? 'Chiave già salvata (incolla per sostituirla)' : 'Incolla qui la tua Gemini API Key (AIza...)'}
              className="flex-1 bg-white border border-amber-300 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <button
              type="submit"
              disabled={!keyInput.trim()}
              className="px-4 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-colors shrink-0"
            >
              Salva Chiave
            </button>
          </form>
        </div>
      )}

      {/* Main Chat Container */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xs flex flex-col h-[560px] overflow-hidden">
        {/* Messages List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.map(msg => {
            const isUser = msg.role === 'user';
            return (
              <div key={msg.id} className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-xs sm:text-sm leading-relaxed space-y-2 ${
                    isUser
                      ? 'bg-slate-900 text-white rounded-br-sm'
                      : 'bg-slate-50 border border-slate-200 text-slate-800 rounded-bl-sm'
                  }`}
                >
                  {msg.actions && msg.actions.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pb-1.5 border-b border-slate-200/80">
                      {msg.actions.map((act, idx) => (
                        <span
                          key={idx}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-bold"
                        >
                          <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                          <span>{act.label}</span>
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="whitespace-pre-wrap">{msg.text}</div>
                </div>
              </div>
            );
          })}

          {isLoading && (
            <div className="flex justify-start">
              <div className="bg-indigo-50 border border-indigo-200 text-indigo-800 rounded-2xl rounded-bl-sm px-4 py-2.5 text-xs font-semibold flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
                <span>Sto analizzando calendario ed energie...</span>
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Quick Prompts */}
        <div className="px-3 py-2 bg-slate-50 border-t border-slate-100 flex items-center gap-1.5 overflow-x-auto">
          <Sparkles className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
          {QUICK_PROMPTS.map((qp, idx) => (
            <button
              key={idx}
              type="button"
              disabled={isLoading}
              onClick={() => handleSend(qp)}
              className="px-2.5 py-1 rounded-full bg-white hover:bg-indigo-50 border border-slate-200 hover:border-indigo-300 text-[11px] font-semibold text-slate-700 hover:text-indigo-700 whitespace-nowrap transition-colors shrink-0 cursor-pointer"
            >
              {qp}
            </button>
          ))}
        </div>

        {/* Input Bar with Voice Microphone */}
        <form
          onSubmit={e => {
            e.preventDefault();
            handleSend();
          }}
          className="p-3 bg-white border-t border-slate-200 flex items-center gap-2"
        >
          <button
            type="button"
            onClick={toggleVoiceInput}
            className={`p-2.5 rounded-xl border transition-all shrink-0 cursor-pointer ${
              isListening
                ? 'bg-rose-600 text-white border-rose-600 animate-pulse shadow-xs'
                : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
            }`}
            title={isListening ? 'Ferma registrazione vocale' : 'Parla con Gemini (Microfono Italiano)'}
          >
            {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>

          <input
            type="text"
            value={inputText}
            onChange={e => setInputText(e.target.value)}
            placeholder={
              isListening
                ? 'Ti sto ascoltando...'
                : 'Scrivi o parla (es. "Dalle 15 alle 16:30 segno Matematica" oppure "Come gestisco le energie oggi?")'
            }
            className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white"
          />

          <button
            type="submit"
            disabled={isLoading || !inputText.trim()}
            className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-colors shadow-xs flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">Invia</span>
          </button>
        </form>
      </div>
    </div>
  );
};
