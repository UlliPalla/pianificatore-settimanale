import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Plus, Tag, Download, FileSpreadsheet, Calendar, Clock, Smartphone, Cloud, Sparkles, CalendarDays } from 'lucide-react';
import { Activity, Category, DayKey, ViewMode, DailyLog } from './types';
import { 
  loadActivities, 
  saveActivities, 
  loadCategories, 
  saveCategories, 
  loadSelectedDay, 
  saveSelectedDay,
  loadDailyLogs,
  saveDailyLogs,
  exportToCSV
} from './utils/storage';
import { 
  auth, 
  testConnection, 
  generateSyncCode, 
  registerSyncCode, 
  resolveSyncCode, 
  subscribeToActivities, 
  subscribeToCategories, 
  subscribeToDailyLogs,
  saveActivityToCloud, 
  saveActivitiesBatchToCloud,
  deleteActivityFromCloud, 
  saveCategoriesToCloud, 
  deleteCategoryFromCloud, 
  saveDailyLogToCloud,
  seedInitialCloudData,
  googleProvider
} from './lib/firebase';
import { onAuthStateChanged, signInAnonymously, signInWithPopup, signOut, User } from 'firebase/auth';
import { 
  formatDateISO, 
  parseDateISO, 
  getWeekDays, 
  addWeeks, 
  addDays,
  JS_DAY_TO_KEY 
} from './utils/dateUtils';

import { Header } from './components/Header';
import { DaySelector } from './components/DaySelector';
import { InteractiveTimeGrid } from './components/InteractiveTimeGrid';
import { MonthView } from './components/MonthView';
import { YearView } from './components/YearView';
import { WeeklyHoursSidebar } from './components/WeeklyHoursSidebar';
import { StatsView } from './components/StatsView';
import { ActivityModal, RepeatOption } from './components/ActivityModal';
import { AnnualProgrammerModal } from './components/AnnualProgrammerModal';
import { CategoryManagerModal } from './components/CategoryManagerModal';
import { FileBackupModal } from './components/FileBackupModal';
import { SyncModal } from './components/SyncModal';
import { CopyPasteToolbar } from './components/CopyPasteToolbar';
import { DailyLogModal } from './components/DailyLogModal';
import { ExportPeriodModal } from './components/ExportPeriodModal';
import { AiCoachView } from './components/AiCoachView';

const SYNC_TARGET_UID_KEY = 'planner_sync_target_uid';
const SYNC_CODE_KEY = 'planner_sync_code';
const CLIPBOARD_STORAGE_KEY = 'planner_clipboard_v1';

export default function App() {
  // Calendar date state: tracks the currently focused date across week, day, month, year views
  const [currentDate, setCurrentDate] = useState<Date>(() => new Date());

  // Initialize activities and make sure legacy entries have valid dates in the current week
  const [activities, setActivities] = useState<Activity[]>(() => {
    const raw = loadActivities();
    const currentWeek = getWeekDays(new Date());
    const weekMap = new Map(currentWeek.map(w => [w.key, w.date]));

    return raw.map(act => {
      if (!act.date && act.day) {
        return {
          ...act,
          date: weekMap.get(act.day) || formatDateISO(new Date())
        };
      }
      return act;
    });
  });

  const [categories, setCategories] = useState<Category[]>(loadCategories);
  const [selectedDay, setSelectedDay] = useState<DayKey>(loadSelectedDay);
  const [currentView, setCurrentView] = useState<ViewMode>('week');
  const [activeCategoryFilter, setActiveCategoryFilter] = useState<string | null>(null);

  // Multi-Selection and Clipboard state
  const [selectedActivityIds, setSelectedActivityIds] = useState<Set<string>>(() => new Set<string>());
  const [copiedActivities, setCopiedActivities] = useState<Activity[]>(() => {
    try {
      const raw = localStorage.getItem(CLIPBOARD_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  });

  // Save clipboard to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(CLIPBOARD_STORAGE_KEY, JSON.stringify(copiedActivities));
    } catch {
      // ignore
    }
  }, [copiedActivities]);

  // Modals state
  const [isActivityModalOpen, setIsActivityModalOpen] = useState(false);
  const [editingActivity, setEditingActivity] = useState<Activity | null>(null);
  const [modalInitialTimes, setModalInitialTimes] = useState<{ 
    start?: string; 
    end?: string; 
    day?: DayKey;
    date?: string;
  }>({});

  const [isAnnualProgrammerOpen, setIsAnnualProgrammerOpen] = useState(false);
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [isFileBackupModalOpen, setIsFileBackupModalOpen] = useState(false);
  const [isSyncModalOpen, setIsSyncModalOpen] = useState(false);

  // Daily Log & Period Export State
  const [dailyLogs, setDailyLogs] = useState<Record<string, DailyLog>>(loadDailyLogs);
  const [isDailyLogModalOpen, setIsDailyLogModalOpen] = useState(false);
  const [dailyLogDate, setDailyLogDate] = useState<string>(() => formatDateISO(new Date()));
  const [isExportPeriodModalOpen, setIsExportPeriodModalOpen] = useState(false);

  // Cloud & Multi-Device Sync State
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [activeUid, setActiveUid] = useState<string | null>(() => {
    return localStorage.getItem(SYNC_TARGET_UID_KEY) || null;
  });
  const [syncCode, setSyncCode] = useState<string>(() => {
    return localStorage.getItem(SYNC_CODE_KEY) || '';
  });
  const [isCloudConnected, setIsCloudConnected] = useState(false);
  const isInitialCloudSyncDone = useRef(false);

  // 1. Initialize Firebase & Auth on boot
  useEffect(() => {
    testConnection().then(connected => {
      setIsCloudConnected(connected);
    });

    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      if (user) {
        setCurrentUser(user);
        const storedTarget = localStorage.getItem(SYNC_TARGET_UID_KEY);
        const effectiveUid = storedTarget || user.uid;
        setActiveUid(effectiveUid);

        // Generate or register sync code for this user
        let code = localStorage.getItem(SYNC_CODE_KEY);
        if (!code) {
          code = generateSyncCode();
          localStorage.setItem(SYNC_CODE_KEY, code);
        }
        setSyncCode(code);
        await registerSyncCode(code, effectiveUid);
      } else {
        // Sign in anonymously by default so every visitor has a cloud session
        try {
          const cred = await signInAnonymously(auth);
          setCurrentUser(cred.user);
          const effectiveUid = localStorage.getItem(SYNC_TARGET_UID_KEY) || cred.user.uid;
          setActiveUid(effectiveUid);

          let code = localStorage.getItem(SYNC_CODE_KEY);
          if (!code) {
            code = generateSyncCode();
            localStorage.setItem(SYNC_CODE_KEY, code);
          }
          setSyncCode(code);
          await registerSyncCode(code, effectiveUid);
        } catch (e) {
          console.warn('Anonymous sign-in error:', e);
        }
      }
    });

    return () => unsubscribeAuth();
  }, []);

  // 2. Real-time Firestore sync when activeUid is available
  useEffect(() => {
    if (!activeUid) return;

    let isFirstSnapshot = true;

    // Listen to activities
    const unsubActivities = subscribeToActivities(activeUid, (remoteActs) => {
      setIsCloudConnected(true);
      if (isFirstSnapshot) {
        isFirstSnapshot = false;
        if (remoteActs.length === 0) {
          // If remote is empty, seed with current local activities so nothing is lost
          const localActs = loadActivities();
          const localCats = loadCategories();
          if (localActs.length > 0) {
            seedInitialCloudData(activeUid, localActs, localCats);
            return;
          }
        }
      }

      setActivities(remoteActs);
      saveActivities(remoteActs);
      isInitialCloudSyncDone.current = true;
    });

    // Listen to categories
    const unsubCategories = subscribeToCategories(activeUid, (remoteCats) => {
      if (remoteCats && remoteCats.length > 0) {
        setCategories(remoteCats);
        saveCategories(remoteCats);
      }
    });

    // Listen to daily logs
    const unsubDailyLogs = subscribeToDailyLogs(activeUid, (remoteLogs) => {
      if (remoteLogs && Object.keys(remoteLogs).length > 0) {
        setDailyLogs(prev => {
          const merged = { ...prev, ...remoteLogs };
          saveDailyLogs(merged);
          return merged;
        });
      }
    });

    return () => {
      unsubActivities();
      unsubCategories();
      unsubDailyLogs();
    };
  }, [activeUid]);

  // Sync state to local storage as fast cache
  useEffect(() => {
    saveActivities(activities);
  }, [activities]);

  useEffect(() => {
    saveCategories(categories);
  }, [categories]);

  useEffect(() => {
    saveDailyLogs(dailyLogs);
  }, [dailyLogs]);

  useEffect(() => {
    saveSelectedDay(selectedDay);
  }, [selectedDay]);

  // Save / Update Activity with optional recurrence
  const handleSaveActivity = async (
    activityData: Omit<Activity, 'id'> | Activity, 
    repeatOption: RepeatOption = 'none'
  ) => {
    let finalActivity: Activity;

    if ('id' in activityData && activityData.id) {
      finalActivity = activityData as Activity;
      setActivities(prev => prev.map(a => (a.id === finalActivity.id ? finalActivity : a)));
    } else {
      finalActivity = {
        ...(activityData as Omit<Activity, 'id'>),
        id: `act-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`
      };
      setActivities(prev => [...prev, finalActivity]);
    }

    // Push base activity to Cloud
    const targetUid = activeUid || currentUser?.uid;
    if (targetUid) {
      await saveActivityToCloud(targetUid, finalActivity);
    }

    // Handle repeat options across weeks/months/year
    if (repeatOption !== 'none') {
      const baseDate = parseDateISO(finalActivity.date || formatDateISO(currentDate));
      let repeatCount = 0;

      if (repeatOption === '4weeks') {
        repeatCount = 4;
      } else if (repeatOption === '12weeks') {
        repeatCount = 12;
      } else if (repeatOption === 'allYear') {
        const currentYear = baseDate.getFullYear();
        const endOfYear = new Date(currentYear, 11, 31, 12, 0, 0);
        const diffMs = endOfYear.getTime() - baseDate.getTime();
        const remainingWeeks = Math.max(1, Math.min(52, Math.floor(diffMs / (7 * 24 * 60 * 60 * 1000))));
        repeatCount = remainingWeeks;
      }

      if (repeatCount > 0) {
        const recurringList: Activity[] = [];
        for (let w = 1; w <= repeatCount; w++) {
          const futureDate = addWeeks(baseDate, w);
          recurringList.push({
            ...finalActivity,
            id: `act-${Date.now()}-${w}-${Math.random().toString(36).substring(2, 6)}`,
            date: formatDateISO(futureDate),
            status: 'planned',
            recurring: true
          });
        }

        setActivities(prev => [...prev, ...recurringList]);
        saveActivities([...activities, finalActivity, ...recurringList]);

        if (targetUid) {
          await saveActivitiesBatchToCloud(targetUid, recurringList);
        }
      }
    }
  };

  // Batch save multiple activities (e.g. from Annual Programmer or Copy/Paste)
  const handleBatchSaveActivities = async (newActivities: Activity[]) => {
    if (!newActivities || newActivities.length === 0) return;

    setActivities(prev => {
      const combined = [...prev, ...newActivities];
      saveActivities(combined);
      return combined;
    });

    const targetUid = activeUid || currentUser?.uid;
    if (targetUid) {
      await saveActivitiesBatchToCloud(targetUid, newActivities);
    }
  };

  // Delete Activity
  const handleDeleteActivity = async (id: string) => {
    setActivities(prev => prev.filter(a => a.id !== id));
    setSelectedActivityIds(prev => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
    const targetUid = activeUid || currentUser?.uid;
    if (targetUid) {
      await deleteActivityFromCloud(targetUid, id);
    }
  };

  // Toggle Activity Status
  const handleToggleStatus = async (id: string) => {
    const act = activities.find(a => a.id === id);
    if (!act) return;

    const updated: Activity = {
      ...act,
      status: act.status === 'completed' ? 'planned' : 'completed'
    };

    setActivities(prev => prev.map(a => (a.id === id ? updated : a)));

    const targetUid = activeUid || currentUser?.uid;
    if (targetUid) {
      await saveActivityToCloud(targetUid, updated);
    }
  };

  // ==========================================
  // MULTI-SELECTION AND COPY / PASTE HANDLERS
  // ==========================================
  const handleToggleSelectActivity = (id: string) => {
    setSelectedActivityIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSelectAllActivities = () => {
    setSelectedActivityIds(new Set(activities.map(a => a.id)));
  };

  const handleDeselectAll = () => {
    setSelectedActivityIds(new Set<string>());
  };

  const handleCopySelected = () => {
    const selected = activities.filter(a => selectedActivityIds.has(a.id));
    if (selected.length > 0) {
      setCopiedActivities(selected);
      setSelectedActivityIds(new Set<string>());
    }
  };

  const handleClearClipboard = () => {
    setCopiedActivities([]);
    try {
      localStorage.removeItem(CLIPBOARD_STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  const handleDeleteSelected = () => {
    const idsToDelete: string[] = Array.from(selectedActivityIds);
    if (idsToDelete.length === 0) return;

    setActivities(prev => prev.filter(a => !selectedActivityIds.has(a.id)));
    setSelectedActivityIds(new Set<string>());

    const targetUid = activeUid || currentUser?.uid;
    if (targetUid) {
      idsToDelete.forEach(id => deleteActivityFromCloud(targetUid, id));
    }
  };

  const handleDuplicateSelectedOffset = (offsetDays: number) => {
    const selected = activities.filter(a => selectedActivityIds.has(a.id));
    if (selected.length === 0) return;

    const duplicates: Activity[] = selected.map(act => {
      const baseDate = act.date ? parseDateISO(act.date) : parseDateISO(formatDateISO(currentDate));
      const targetDate = addDays(baseDate, offsetDays);
      const targetDateISO = formatDateISO(targetDate);
      const targetDayKey = JS_DAY_TO_KEY[targetDate.getDay()] || 'lun';

      return {
        ...act,
        id: `act-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        date: targetDateISO,
        day: targetDayKey,
        status: 'planned'
      };
    });

    handleBatchSaveActivities(duplicates);
    setSelectedActivityIds(new Set<string>());
  };

  const handleDuplicateSingleActivity = (act: Activity) => {
    const newAct: Activity = {
      ...act,
      id: `act-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      title: act.title.endsWith('(Copia)') ? act.title : `${act.title} (Copia)`,
      status: 'planned'
    };
    handleSaveActivity(newAct);
  };

  const handlePasteCopiedToDate = (targetDateStr: string) => {
    if (copiedActivities.length === 0) return;
    const targetDate = parseDateISO(targetDateStr);
    const targetDayKey = JS_DAY_TO_KEY[targetDate.getDay()] || 'lun';

    const pasted: Activity[] = copiedActivities.map((act, idx) => ({
      ...act,
      id: `act-${Date.now()}-${idx}-${Math.random().toString(36).substring(2, 6)}`,
      date: targetDateStr,
      day: targetDayKey,
      status: 'planned',
      recurring: false
    }));

    handleBatchSaveActivities(pasted);
  };

  const handlePasteCopiedToCurrentWeek = () => {
    if (copiedActivities.length === 0) return;
    const weekDays = getWeekDays(currentDate);
    const dayDateMap = new Map(weekDays.map(d => [d.key, d.date]));

    const pasted: Activity[] = copiedActivities.map((act, idx) => {
      const targetDateStr = dayDateMap.get(act.day) || formatDateISO(currentDate);
      return {
        ...act,
        id: `act-${Date.now()}-${idx}-${Math.random().toString(36).substring(2, 6)}`,
        date: targetDateStr,
        day: act.day,
        status: 'planned',
        recurring: false
      };
    });

    handleBatchSaveActivities(pasted);
  };

  // Keyboard Shortcuts (Ctrl+C, Ctrl+V, Delete, Escape)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore if user is currently typing in an input, textarea or select
      const activeTagName = (document.activeElement?.tagName || '').toLowerCase();
      if (['input', 'textarea', 'select'].includes(activeTagName)) {
        return;
      }

      // Copy: Ctrl+C / Cmd+C
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') {
        if (selectedActivityIds.size > 0) {
          e.preventDefault();
          handleCopySelected();
        }
      }

      // Paste: Ctrl+V / Cmd+V
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v') {
        if (copiedActivities.length > 0) {
          e.preventDefault();
          handlePasteCopiedToDate(formatDateISO(currentDate));
        }
      }

      // Escape: Deselect or clear
      if (e.key === 'Escape') {
        if (selectedActivityIds.size > 0) {
          setSelectedActivityIds(new Set<string>());
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedActivityIds, copiedActivities, currentDate]);

  // Save Categories
  const handleSaveCategories = async (newCats: Category[]) => {
    setCategories(newCats);
    saveCategories(newCats);
    const targetUid = activeUid || currentUser?.uid;
    if (targetUid) {
      await saveCategoriesToCloud(targetUid, newCats);
    }
  };

  // Delete Category
  const handleDeleteCategory = async (categoryId: string) => {
    const remaining = categories.filter(c => c.id !== categoryId);
    setCategories(remaining);
    saveCategories(remaining);

    // Reassign activities with this category to the fallback first category
    if (remaining.length > 0) {
      const fallbackCatId = remaining[0].id;
      const updatedActs = activities.map(act => 
        act.categoryId === categoryId ? { ...act, categoryId: fallbackCatId } : act
      );
      setActivities(updatedActs);
      saveActivities(updatedActs);

      const targetUid = activeUid || currentUser?.uid;
      if (targetUid) {
        updatedActs
          .filter(a => a.categoryId === fallbackCatId)
          .forEach(a => saveActivityToCloud(targetUid, a));
      }
    }

    const targetUid = activeUid || currentUser?.uid;
    if (targetUid) {
      await deleteCategoryFromCloud(targetUid, categoryId);
    }
  };

  // Open Activity Modal with specific day and date
  const handleOpenFullModal = (
    day: DayKey, 
    startTime?: string, 
    endTime?: string, 
    activityToEdit?: Activity,
    dateStr?: string
  ) => {
    setSelectedDay(day);
    setEditingActivity(activityToEdit || null);
    setModalInitialTimes({ 
      start: startTime, 
      end: endTime, 
      day, 
      date: dateStr || (activityToEdit ? activityToEdit.date : formatDateISO(currentDate)) 
    });
    setIsActivityModalOpen(true);
  };

  // Jump from month/year view into day view
  const handleJumpToDayView = (dateStr: string) => {
    const dObj = parseDateISO(dateStr);
    setCurrentDate(dObj);
    const dayKey = JS_DAY_TO_KEY[dObj.getDay()] || 'lun';
    setSelectedDay(dayKey);
    setCurrentView('day');
  };

  // Jump from year view into month view
  const handleSelectMonthFromYearView = (monthIndex: number) => {
    setCurrentDate(new Date(currentDate.getFullYear(), monthIndex, 1, 12, 0, 0));
    setCurrentView('month');
  };

  // Link Sync Code (e.g. Phone entering PC code)
  const handleLinkSyncCode = async (inputCode: string): Promise<boolean> => {
    const targetUid = await resolveSyncCode(inputCode);
    if (!targetUid) return false;

    localStorage.setItem(SYNC_TARGET_UID_KEY, targetUid);
    setActiveUid(targetUid);
    return true;
  };

  // Reset back to own device
  const handleResetToOwnDevice = () => {
    localStorage.removeItem(SYNC_TARGET_UID_KEY);
    if (currentUser) {
      setActiveUid(currentUser.uid);
    }
  };

  // Sign In with Google
  const handleSignInWithGoogle = async () => {
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      setCurrentUser(cred.user);
      localStorage.removeItem(SYNC_TARGET_UID_KEY);
      setActiveUid(cred.user.uid);
      if (syncCode) {
        await registerSyncCode(syncCode, cred.user.uid);
      }
    } catch (e) {
      console.error('Google sign-in error:', e);
    }
  };

  // Sign Out
  const handleSignOut = async () => {
    try {
      await signOut(auth);
      localStorage.removeItem(SYNC_TARGET_UID_KEY);
      setCurrentUser(null);
    } catch (e) {
      console.error('Sign-out error:', e);
    }
  };

  // Restore data from file
  const handleImportData = (importedActivities: Activity[], importedCategories?: Category[]) => {
    if (importedActivities && Array.isArray(importedActivities)) {
      setActivities(importedActivities);
      if (activeUid) {
        seedInitialCloudData(activeUid, importedActivities, importedCategories || categories);
      }
    }
    if (importedCategories && Array.isArray(importedCategories)) {
      setCategories(importedCategories);
      if (activeUid) {
        saveCategoriesToCloud(activeUid, importedCategories);
      }
    }
  };

  // Daily Log Handlers
  const handleOpenDailyLog = (dateStr: string) => {
    setDailyLogDate(dateStr);
    setIsDailyLogModalOpen(true);
  };

  const handleSaveDailyLog = async (log: DailyLog) => {
    setDailyLogs(prev => {
      const next = { ...prev, [log.date]: log };
      saveDailyLogs(next);
      return next;
    });

    const targetUid = activeUid || currentUser?.uid;
    if (targetUid) {
      try {
        await saveDailyLogToCloud(targetUid, log);
      } catch (err) {
        console.warn('Could not sync daily log to cloud:', err);
      }
    }
  };

  const handleImportGarminLogs = async (importedLogs: DailyLog[]) => {
    const targetUid = activeUid || currentUser?.uid;
    const mergedEntries: DailyLog[] = [];

    setDailyLogs(prev => {
      const next = { ...prev };
      importedLogs.forEach(item => {
        const existing = next[item.date];
        const merged: DailyLog = {
          date: item.date,
          note: item.note || existing?.note || '',
          sleepHours: item.sleepHours ?? existing?.sleepHours,
          sleepQuality: item.sleepQuality ?? existing?.sleepQuality,
          stressLevel: item.stressLevel ?? existing?.stressLevel,
          energyLevel: item.energyLevel ?? existing?.energyLevel,
          garmin: { ...(existing?.garmin || {}), ...(item.garmin || {}) },
          source: item.source || 'garmin',
          attachments: existing?.attachments || item.attachments || [],
          updatedAt: new Date().toISOString()
        };
        next[item.date] = merged;
        mergedEntries.push(merged);
      });
      saveDailyLogs(next);
      return next;
    });

    if (targetUid) {
      for (const entry of mergedEntries) {
        try {
          await saveDailyLogToCloud(targetUid, entry);
        } catch (err) {
          console.warn('Could not sync imported Garmin log to cloud:', err);
        }
      }
    }
  };

  const isLinkedToAnotherDevice = Boolean(
    currentUser && activeUid && activeUid !== currentUser.uid
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col font-sans pb-16">
      
      {/* Top Navigation */}
      <Header
        currentView={currentView}
        onSelectView={setCurrentView}
        onOpenNewActivity={() => handleOpenFullModal(selectedDay, '08:00', '09:00', undefined, formatDateISO(currentDate))}
        onOpenCategoryManager={() => setIsCategoryModalOpen(true)}
        onOpenFileBackupModal={() => setIsFileBackupModalOpen(true)}
        onExportCSV={() => exportToCSV(activities, categories)}
        onOpenSyncModal={() => setIsSyncModalOpen(true)}
        onOpenAnnualProgrammer={() => setIsAnnualProgrammerOpen(true)}
        onOpenExportPeriodModal={() => setIsExportPeriodModalOpen(true)}
        onOpenDailyLogToday={() => handleOpenDailyLog(formatDateISO(new Date()))}
        isCloudConnected={isCloudConnected}
        isLinked={isLinkedToAnotherDevice}
      />

      {/* Main Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-3 sm:py-5">
        
        {/* Mobile quick action pills */}
        <div className="flex sm:hidden items-center justify-between gap-1.5 mb-3 bg-white p-2 rounded-xl border border-slate-200 text-xs">
          <button
            onClick={() => setIsAnnualProgrammerOpen(true)}
            className="flex-1 py-1.5 px-1.5 bg-blue-50 rounded-lg font-bold text-blue-700 flex items-center justify-center gap-1 border border-blue-200"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
            <span>Programma</span>
          </button>
          <button
            onClick={() => handleOpenDailyLog(formatDateISO(new Date()))}
            className="flex-1 py-1.5 px-1.5 bg-indigo-50 rounded-lg font-semibold text-indigo-700 border border-indigo-200 flex items-center justify-center gap-1"
          >
            <Calendar className="w-3.5 h-3.5 text-indigo-600" />
            <span>Diario</span>
          </button>
          <button
            onClick={() => setIsExportPeriodModalOpen(true)}
            className="flex-1 py-1.5 px-1.5 bg-emerald-50 rounded-lg font-semibold text-emerald-700 border border-emerald-200 flex items-center justify-center gap-1"
          >
            <Download className="w-3.5 h-3.5 text-emerald-600" />
            <span>ZIP</span>
          </button>
        </div>

        {/* View 1 & 2: Week and Day with LIVE Hours Sidebar */}
        {(currentView === 'week' || currentView === 'day') && (
          <div className="flex flex-col lg:flex-row items-start gap-4">
            
            {/* Primary Schedule Grid Area */}
            <div className="flex-1 min-w-0 w-full space-y-3">
              {currentView === 'day' && (
                <DaySelector
                  selectedDay={selectedDay}
                  onSelectDay={setSelectedDay}
                  activities={activities}
                  currentDate={currentDate}
                />
              )}

              <InteractiveTimeGrid
                activities={activities}
                categories={categories}
                selectedDay={selectedDay}
                onSelectDay={setSelectedDay}
                viewType={currentView}
                currentDate={currentDate}
                onNavigateDate={setCurrentDate}
                onOpenAnnualProgrammer={() => setIsAnnualProgrammerOpen(true)}
                onSaveActivity={handleSaveActivity}
                onDeleteActivity={handleDeleteActivity}
                onToggleStatus={handleToggleStatus}
                onOpenFullModal={handleOpenFullModal}
                onOpenCategoryManager={() => setIsCategoryModalOpen(true)}
                activeCategoryFilter={activeCategoryFilter}
                onSelectCategoryFilter={setActiveCategoryFilter}
                // Multi-select & Copy/Paste props
                selectedActivityIds={selectedActivityIds}
                onToggleSelectActivity={handleToggleSelectActivity}
                copiedActivitiesCount={copiedActivities.length}
                onPasteToDayColumn={(dateStr, dayKey) => handlePasteCopiedToDate(dateStr)}
                onDuplicateActivity={handleDuplicateSingleActivity}
                // Daily logs & period export
                dailyLogs={dailyLogs}
                onOpenDailyLog={handleOpenDailyLog}
                onOpenExportPeriodModal={() => setIsExportPeriodModalOpen(true)}
              />
            </div>

            {/* Sidebar: Live Hours by Category */}
            <aside className="w-full lg:w-72 xl:w-80 shrink-0 lg:sticky lg:top-20">
              <WeeklyHoursSidebar
                activities={activities}
                categories={categories}
                selectedDay={selectedDay}
                currentDate={currentDate}
                onSelectDay={setSelectedDay}
                activeCategoryFilter={activeCategoryFilter}
                onSelectCategoryFilter={setActiveCategoryFilter}
              />
            </aside>
          </div>
        )}

        {/* View 3: Month Calendar View */}
        {currentView === 'month' && (
          <MonthView
            currentDate={currentDate}
            onNavigateDate={setCurrentDate}
            activities={activities}
            categories={categories}
            onOpenNewActivityOnDate={(dateStr) => {
              const dObj = parseDateISO(dateStr);
              const dayKey = JS_DAY_TO_KEY[dObj.getDay()] || 'lun';
              handleOpenFullModal(dayKey, '09:00', '10:00', undefined, dateStr);
            }}
            onOpenEditActivity={(act) => {
              handleOpenFullModal(act.day, act.startTime, act.endTime, act, act.date);
            }}
            onJumpToDayView={handleJumpToDayView}
            onOpenCategoryManager={() => setIsCategoryModalOpen(true)}
            activeCategoryFilter={activeCategoryFilter}
            onSelectCategoryFilter={setActiveCategoryFilter}
            selectedActivityIds={selectedActivityIds}
            onToggleSelectActivity={handleToggleSelectActivity}
            copiedActivitiesCount={copiedActivities.length}
            onPasteToDate={handlePasteCopiedToDate}
            onDuplicateActivity={handleDuplicateSingleActivity}
            dailyLogs={dailyLogs}
            onOpenDailyLog={handleOpenDailyLog}
          />
        )}

        {/* View 4: Year Calendar Overview */}
        {currentView === 'year' && (
          <YearView
            currentDate={currentDate}
            onNavigateDate={setCurrentDate}
            activities={activities}
            categories={categories}
            onSelectMonth={handleSelectMonthFromYearView}
            onSelectDay={handleJumpToDayView}
            onOpenAnnualProgrammer={() => setIsAnnualProgrammerOpen(true)}
          />
        )}

        {/* View 5: Full Stats & CSV Export */}
        {currentView === 'stats' && (
          <StatsView
            activities={activities}
            categories={categories}
            currentDate={currentDate}
            dailyLogs={dailyLogs}
            onOpenFileBackupModal={() => setIsFileBackupModalOpen(true)}
            onOpenExportPeriodModal={() => setIsExportPeriodModalOpen(true)}
            onSelectView={setCurrentView}
          />
        )}

        {/* View 6: Integrated Gemini AI Coach & Calendar Assistant */}
        {currentView === 'chat' && (
          <AiCoachView
            activities={activities}
            categories={categories}
            dailyLogs={dailyLogs}
            currentDate={currentDate}
            onSaveActivity={handleSaveActivity}
            onDeleteActivity={handleDeleteActivity}
            onSaveDailyLog={handleSaveDailyLog}
            onSaveCategories={handleSaveCategories}
          />
        )}

      </main>

      {/* Floating Copy / Paste Toolbar */}
      <CopyPasteToolbar
        selectedCount={selectedActivityIds.size}
        totalActivitiesCount={activities.length}
        copiedActivities={copiedActivities}
        currentDate={currentDate}
        selectedDay={selectedDay}
        onCopySelected={handleCopySelected}
        onSelectAll={handleSelectAllActivities}
        onDeselectAll={handleDeselectAll}
        onDeleteSelected={handleDeleteSelected}
        onDuplicateSelectedOffset={handleDuplicateSelectedOffset}
        onPasteCopiedToDate={handlePasteCopiedToDate}
        onPasteCopiedToCurrentWeek={handlePasteCopiedToCurrentWeek}
        onClearClipboard={handleClearClipboard}
      />

      {/* MODALS */}
      {/* Activity Add/Edit Modal */}
      <ActivityModal
        isOpen={isActivityModalOpen}
        activityToEdit={editingActivity}
        defaultDay={modalInitialTimes.day || selectedDay}
        initialDate={modalInitialTimes.date || formatDateISO(currentDate)}
        categories={categories}
        initialStartTime={modalInitialTimes.start}
        initialEndTime={modalInitialTimes.end}
        onClose={() => {
          setIsActivityModalOpen(false);
          setEditingActivity(null);
          setModalInitialTimes({});
        }}
        onSave={handleSaveActivity}
        onDelete={handleDeleteActivity}
        onDuplicate={handleDuplicateSingleActivity}
        onOpenCategoryManager={() => setIsCategoryModalOpen(true)}
      />

      {/* Annual Programmer Modal */}
      <AnnualProgrammerModal
        isOpen={isAnnualProgrammerOpen}
        onClose={() => setIsAnnualProgrammerOpen(false)}
        currentDate={currentDate}
        currentActivities={activities}
        categories={categories}
        onBatchSaveActivities={handleBatchSaveActivities}
      />

      {/* Category Manager Modal */}
      <CategoryManagerModal
        isOpen={isCategoryModalOpen}
        categories={categories}
        onClose={() => setIsCategoryModalOpen(false)}
        onSaveCategories={handleSaveCategories}
        onDeleteCategory={handleDeleteCategory}
      />

      {/* File Backup & Export Modal */}
      <FileBackupModal
        isOpen={isFileBackupModalOpen}
        activities={activities}
        categories={categories}
        onClose={() => setIsFileBackupModalOpen(false)}
        onImportData={handleImportData}
      />

      {/* Multi-Device Cloud Sync Modal */}
      <SyncModal
        isOpen={isSyncModalOpen}
        onClose={() => setIsSyncModalOpen(false)}
        syncCode={syncCode}
        activeUid={activeUid || currentUser?.uid || null}
        isLinked={isLinkedToAnotherDevice}
        user={currentUser}
        onSignInWithGoogle={handleSignInWithGoogle}
        onSignOut={handleSignOut}
        onLinkSyncCode={handleLinkSyncCode}
        onResetToOwnDevice={handleResetToOwnDevice}
        onImportGarminLogs={handleImportGarminLogs}
        isCloudConnected={isCloudConnected}
      />

      {/* Daily Notes, Sleep/Stress & Attachments Modal */}
      <DailyLogModal
        isOpen={isDailyLogModalOpen}
        dateStr={dailyLogDate}
        date={dailyLogDate}
        initialLog={dailyLogs[dailyLogDate]}
        existingLog={dailyLogs[dailyLogDate]}
        onClose={() => setIsDailyLogModalOpen(false)}
        onSaveLog={handleSaveDailyLog}
        onSave={handleSaveDailyLog}
        onNavigateDate={handleOpenDailyLog}
      />

      {/* Export Custom Period to ZIP Modal */}
      <ExportPeriodModal
        isOpen={isExportPeriodModalOpen}
        onClose={() => setIsExportPeriodModalOpen(false)}
        activities={activities}
        categories={categories}
        dailyLogs={dailyLogs}
        currentDate={currentDate}
      />

    </div>
  );
}
