import { initializeApp, getApps } from "firebase/app";
import {
  getFirestore,
  collection,
  doc,
  setDoc,
  getDocs,
  deleteDoc,
  query,
  orderBy,
  onSnapshot,
  serverTimestamp,
} from "firebase/firestore";

// Read from env or local user configuration
function getStoredConfig() {
  try {
    const custom = localStorage.getItem("va_firebase_config");
    if (custom) return JSON.parse(custom);
  } catch (e) {
    console.warn("Error reading custom firebase config:", e);
  }

  // Fallback to Vite env variables or demo project setup
  return {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "",
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "",
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "",
    storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "",
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "",
    appId: import.meta.env.VITE_FIREBASE_APP_ID || "",
  };
}

let app = null;
let db = null;

export function isFirestoreConfigured() {
  const cfg = getStoredConfig();
  return Boolean(cfg && cfg.projectId && cfg.projectId.trim().length > 0);
}

export function initFirebase(customConfig = null) {
  if (customConfig) {
    localStorage.setItem("va_firebase_config", JSON.stringify(customConfig));
  }

  const config = customConfig || getStoredConfig();

  if (!config.projectId) {
    console.warn("Firestore not configured yet. Using LocalStorage fallback mode.");
    return null;
  }

  try {
    if (!getApps().length) {
      app = initializeApp(config);
    } else {
      app = getApps()[0];
    }
    db = getFirestore(app);
    return db;
  } catch (err) {
    console.error("Firebase initialization failed:", err);
    return null;
  }
}

// Auto-initialize if config exists
if (isFirestoreConfigured()) {
  initFirebase();
}

export { db };

function safeUUID() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "id_" + Date.now() + "_" + Math.random().toString(36).substr(2, 9);
}

// ---------------- Firestore Helper Operations ----------------

// Documents
export async function fsSaveDocument(document) {
  if (!db) return null;
  const docRef = doc(collection(db, "documents"), document.id || safeUUID());
  const data = {
    ...document,
    id: docRef.id,
    updatedAt: serverTimestamp(),
  };
  await setDoc(docRef, data, { merge: true });
  return data;
}

export async function fsGetDocuments() {
  if (!db) return [];
  const q = query(collection(db, "documents"));
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => d.data());
}

export async function fsDeleteDocument(id) {
  if (!db) return;
  await deleteDoc(doc(db, "documents", id));
}

// Flashcard Sets
export async function fsSaveFlashcardSet(set) {
  if (!db) return null;
  const setRef = doc(collection(db, "flashcard_sets"), set.id || safeUUID());
  const data = {
    ...set,
    id: setRef.id,
    updatedAt: serverTimestamp(),
  };
  await setDoc(setRef, data, { merge: true });
  return data;
}

export async function fsGetFlashcardSets() {
  if (!db) return [];
  const q = query(collection(db, "flashcard_sets"));
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => d.data());
}

export async function fsDeleteFlashcardSet(id) {
  if (!db) return;
  await deleteDoc(doc(db, "flashcard_sets", id));
}

// Quizzes
export async function fsSaveQuiz(quiz) {
  if (!db) return null;
  const quizRef = doc(collection(db, "quizzes"), quiz.id || safeUUID());
  const data = {
    ...quiz,
    id: quizRef.id,
    updatedAt: serverTimestamp(),
  };
  await setDoc(quizRef, data, { merge: true });
  return data;
}

export async function fsGetQuizzes() {
  if (!db) return [];
  const q = query(collection(db, "quizzes"));
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => d.data());
}

export async function fsSaveQuizResult(result) {
  if (!db) return null;
  const resRef = doc(collection(db, "quiz_results"), result.id || safeUUID());
  const data = {
    ...result,
    id: resRef.id,
    takenAt: Date.now(),
  };
  await setDoc(resRef, data);
  return data;
}

export async function fsGetQuizResults() {
  if (!db) return [];
  const q = query(collection(db, "quiz_results"));
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => d.data());
}

// Planner & Streaks
export async function fsSavePlanner(plannerData) {
  if (!db) return null;
  const plannerRef = doc(db, "user_planner", "default");
  await setDoc(plannerRef, plannerData, { merge: true });
  return plannerData;
}

export async function fsGetPlanner() {
  if (!db) return null;
  const snapshot = await getDocs(collection(db, "user_planner"));
  if (!snapshot.empty) {
    return snapshot.docs[0].data();
  }
  return null;
}

// Tutor Chat History
export async function fsSaveTutorMessage(msg) {
  if (!db) return null;
  const msgRef = doc(collection(db, "tutor_history"), msg.id || `msg_${Date.now()}`);
  await setDoc(msgRef, msg, { merge: true });
  return msg;
}

export async function fsGetTutorHistory() {
  if (!db) return [];
  const q = query(collection(db, "tutor_history"), orderBy("ts", "asc"));
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => d.data());
}

export async function fsClearTutorHistory() {
  if (!db) return;
  const snapshot = await getDocs(collection(db, "tutor_history"));
  const promises = snapshot.docs.map((d) => deleteDoc(d.ref));
  await Promise.all(promises);
}
