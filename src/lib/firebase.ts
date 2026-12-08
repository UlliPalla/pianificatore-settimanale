import { initializeApp } from 'firebase/app';
import { 
  getAuth, 
  signInAnonymously, 
  GoogleAuthProvider, 
  signInWithPopup, 
  signOut,
  onAuthStateChanged,
  User 
} from 'firebase/auth';
import { 
  getFirestore, 
  doc, 
  getDocFromServer,
  collection,
  setDoc,
  deleteDoc,
  onSnapshot,
  getDoc,
  writeBatch
} from 'firebase/firestore';
import firebaseConfigJson from '../../firebase-applet-config.json';
import { Activity, Category, DailyLog } from '../types';

// Initialize Firebase
const firebaseConfig = {
  apiKey: firebaseConfigJson.apiKey,
  authDomain: firebaseConfigJson.authDomain,
  projectId: firebaseConfigJson.projectId,
  storageBucket: firebaseConfigJson.storageBucket,
  messagingSenderId: firebaseConfigJson.messagingSenderId,
  appId: firebaseConfigJson.appId,
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(
  app, 
  firebaseConfigJson.firestoreDatabaseId && firebaseConfigJson.firestoreDatabaseId !== '(default)'
    ? firebaseConfigJson.firestoreDatabaseId
    : undefined
);

// Google Auth Provider
export const googleProvider = new GoogleAuthProvider();

// Test Connection on boot as required by Firebase skill
export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('Firebase client is currently offline or unreachable.');
    }
    return false;
  }
}

// Generate an easy-to-type 6-character sync code for cross-device sharing
export function generateSyncCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no easily confused letters like I/1/O/0
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

// Save or link a Sync Code to a user UID
export async function registerSyncCode(syncCode: string, uid: string) {
  try {
    const codeRef = doc(db, 'syncCodes', syncCode.toUpperCase().trim());
    await setDoc(codeRef, {
      targetUid: uid,
      createdAt: new Date().toISOString()
    }, { merge: true });
    return true;
  } catch (e) {
    console.error('Error registering sync code:', e);
    return false;
  }
}

// Resolve a Sync Code to find the linked target UID
export async function resolveSyncCode(syncCode: string): Promise<string | null> {
  try {
    const codeRef = doc(db, 'syncCodes', syncCode.toUpperCase().trim());
    const snap = await getDoc(codeRef);
    if (snap.exists()) {
      const data = snap.data();
      return data?.targetUid || null;
    }
    return null;
  } catch (e) {
    console.error('Error resolving sync code:', e);
    return null;
  }
}

// Subscribe to real-time activities for a target UID
export function subscribeToActivities(
  targetUid: string,
  onUpdate: (activities: Activity[]) => void
) {
  const activitiesRef = collection(db, 'users', targetUid, 'activities');
  return onSnapshot(activitiesRef, (snapshot) => {
    const acts: Activity[] = [];
    snapshot.forEach(docSnap => {
      const data = docSnap.data();
      acts.push({
        id: docSnap.id,
        date: data.date || '',
        title: data.title || '',
        day: data.day || 'lun',
        startTime: data.startTime || '08:00',
        endTime: data.endTime || '09:00',
        categoryId: data.categoryId || 'cat-generale',
        status: data.status || 'planned',
        notes: data.notes || '',
        recurring: data.recurring || false,
        ...(data.source ? { source: data.source } : {})
      });
    });
    onUpdate(acts);
  }, (err) => {
    console.warn('Realtime activities sync warning:', err);
  });
}

// Subscribe to real-time categories for a target UID
export function subscribeToCategories(
  targetUid: string,
  onUpdate: (categories: Category[]) => void
) {
  const categoriesRef = collection(db, 'users', targetUid, 'categories');
  return onSnapshot(categoriesRef, (snapshot) => {
    const cats: Category[] = [];
    snapshot.forEach(docSnap => {
      const data = docSnap.data();
      cats.push({
        id: docSnap.id,
        name: data.name || '',
        color: data.color || '#3b82f6'
      });
    });
    if (cats.length > 0) {
      onUpdate(cats);
    }
  }, (err) => {
    console.warn('Realtime categories sync warning:', err);
  });
}

// Save single activity to Cloud
export async function saveActivityToCloud(targetUid: string, activity: Activity) {
  try {
    const actRef = doc(db, 'users', targetUid, 'activities', activity.id);
    await setDoc(actRef, {
      id: activity.id,
      date: activity.date || '',
      title: activity.title,
      day: activity.day,
      startTime: activity.startTime,
      endTime: activity.endTime,
      categoryId: activity.categoryId,
      status: activity.status || 'planned',
      notes: activity.notes || '',
      recurring: activity.recurring || false,
      ...(activity.source ? { source: activity.source } : {}),
      updatedAt: new Date().toISOString()
    });
  } catch (err) {
    console.error('Error saving activity to cloud:', err);
  }
}

// Save multiple activities in batch to Cloud (useful for recurring events or annual imports)
export async function saveActivitiesBatchToCloud(targetUid: string, newActivities: Activity[]) {
  if (!newActivities || newActivities.length === 0) return;
  try {
    // Process in chunks of 400 to respect Firestore batch limit of 500
    const chunkSize = 400;
    for (let i = 0; i < newActivities.length; i += chunkSize) {
      const chunk = newActivities.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      chunk.forEach(act => {
        const actRef = doc(db, 'users', targetUid, 'activities', act.id);
        batch.set(actRef, {
          id: act.id,
          date: act.date || '',
          title: act.title,
          day: act.day,
          startTime: act.startTime,
          endTime: act.endTime,
          categoryId: act.categoryId,
          status: act.status || 'planned',
          notes: act.notes || '',
          recurring: act.recurring || false,
          ...(act.source ? { source: act.source } : {}),
          updatedAt: new Date().toISOString()
        });
      });
      await batch.commit();
    }
  } catch (err) {
    console.error('Error batch saving activities to cloud:', err);
  }
}

// Delete single activity from Cloud
export async function deleteActivityFromCloud(targetUid: string, activityId: string) {
  try {
    const actRef = doc(db, 'users', targetUid, 'activities', activityId);
    await deleteDoc(actRef);
  } catch (err) {
    console.error('Error deleting activity from cloud:', err);
  }
}

// Save categories batch to Cloud
export async function saveCategoriesToCloud(targetUid: string, categories: Category[]) {
  try {
    const batch = writeBatch(db);
    categories.forEach(cat => {
      const catRef = doc(db, 'users', targetUid, 'categories', cat.id);
      batch.set(catRef, {
        id: cat.id,
        name: cat.name,
        color: cat.color
      });
    });
    await batch.commit();
  } catch (err) {
    console.error('Error saving categories to cloud:', err);
  }
}

// Delete a category from Cloud
export async function deleteCategoryFromCloud(targetUid: string, categoryId: string) {
  try {
    const catRef = doc(db, 'users', targetUid, 'categories', categoryId);
    await deleteDoc(catRef);
  } catch (err) {
    console.error('Error deleting category from cloud:', err);
  }
}

// Seed initial local data into cloud if cloud is empty
export async function seedInitialCloudData(
  targetUid: string, 
  initialActivities: Activity[], 
  initialCategories: Category[]
) {
  try {
    const batch = writeBatch(db);
    initialActivities.forEach(act => {
      const actRef = doc(db, 'users', targetUid, 'activities', act.id);
      batch.set(actRef, {
        id: act.id,
        date: act.date || '',
        title: act.title,
        day: act.day,
        startTime: act.startTime,
        endTime: act.endTime,
        categoryId: act.categoryId,
        status: act.status || 'planned',
        notes: act.notes || '',
        recurring: act.recurring || false,
        updatedAt: new Date().toISOString()
      });
    });

    initialCategories.forEach(cat => {
      const catRef = doc(db, 'users', targetUid, 'categories', cat.id);
      batch.set(catRef, {
        id: cat.id,
        name: cat.name,
        color: cat.color
      });
    });

    await batch.commit();
  } catch (err) {
    console.error('Error seeding initial cloud data:', err);
  }
}

// Subscribe to real-time daily logs for a target UID
export function subscribeToDailyLogs(
  targetUid: string,
  onUpdate: (logs: Record<string, DailyLog>) => void
) {
  const logsRef = collection(db, 'users', targetUid, 'dailyLogs');
  return onSnapshot(logsRef, (snapshot) => {
    const logs: Record<string, DailyLog> = {};
    snapshot.forEach(docSnap => {
      const data = docSnap.data();
      logs[docSnap.id] = {
        date: docSnap.id,
        note: data.note || '',
        sleepHours: data.sleepHours ?? undefined,
        sleepQuality: data.sleepQuality ?? undefined,
        stressLevel: data.stressLevel ?? undefined,
        energyLevel: data.energyLevel ?? undefined,
        ...(data.garmin ? { garmin: data.garmin } : {}),
        ...(data.source ? { source: data.source } : {}),
        attachments: Array.isArray(data.attachments) ? data.attachments : [],
        updatedAt: data.updatedAt
      };
    });
    onUpdate(logs);
  }, (err) => {
    console.warn('Realtime daily logs sync warning:', err);
  });
}

// Save a daily log to Cloud
export async function saveDailyLogToCloud(targetUid: string, log: DailyLog) {
  try {
    if (!targetUid || !log || !log.date) return;
    const logRef = doc(db, 'users', targetUid, 'dailyLogs', log.date);
    
    // Firestore does not accept 'undefined' values - clean data properly
    const cleanData: Record<string, any> = {
      date: log.date,
      note: log.note || '',
      sleepHours: (log.sleepHours !== undefined && log.sleepHours !== null && !isNaN(log.sleepHours)) ? log.sleepHours : null,
      sleepQuality: log.sleepQuality || null,
      stressLevel: (log.stressLevel !== undefined && log.stressLevel !== null) ? log.stressLevel : null,
      energyLevel: (log.energyLevel !== undefined && log.energyLevel !== null) ? log.energyLevel : null,
      attachments: Array.isArray(log.attachments) ? log.attachments : [],
      updatedAt: new Date().toISOString()
    };

    if (log.garmin) {
      const cleanGarmin: Record<string, any> = {};
      Object.entries(log.garmin).forEach(([k, v]) => {
        if (v !== undefined && v !== null) {
          cleanGarmin[k] = v;
        }
      });
      cleanData.garmin = cleanGarmin;
    }

    if (log.source) {
      cleanData.source = log.source;
    }
    
    await setDoc(logRef, cleanData, { merge: true });
  } catch (err) {
    console.warn('Could not save daily log to cloud (may exceed doc size limit):', err);
  }
}

// Delete a daily log from Cloud
export async function deleteDailyLogFromCloud(targetUid: string, dateStr: string) {
  try {
    const logRef = doc(db, 'users', targetUid, 'dailyLogs', dateStr);
    await deleteDoc(logRef);
  } catch (err) {
    console.error('Error deleting daily log from cloud:', err);
  }
}
