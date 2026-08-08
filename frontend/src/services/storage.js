import {
  isFirestoreConfigured,
  fsSaveDocument,
  fsGetDocuments,
  fsDeleteDocument,
  fsSaveFlashcardSet,
  fsGetFlashcardSets,
  fsDeleteFlashcardSet,
  fsSaveQuiz,
  fsGetQuizzes,
  fsSaveQuizResult,
  fsGetQuizResults,
  fsSavePlanner,
  fsGetPlanner,
  fsSaveTutorMessage,
  fsGetTutorHistory,
  fsClearTutorHistory,
} from "./firebase";

const KEYS = {
  documents: "va_documents",
  flashcardSets: "va_flashcard_sets",
  quizzes: "va_quizzes",
  quizResults: "va_quiz_results",
  planner: "va_planner",
  streak: "va_streak",
  tutorHistory: "va_tutor_history",
  firebaseConfig: "va_firebase_config",
};

function readLocal(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeLocal(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    console.error("LocalStorage write error:", e);
  }
}

export function isUsingFirestore() {
  return isFirestoreConfigured();
}

function safeUUID() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "id_" + Date.now() + "_" + Math.random().toString(36).substr(2, 9);
}

// ---------------- Documents ----------------
export function getDocuments() {
  return readLocal(KEYS.documents, []);
}

export async function getDocumentsAsync() {
  if (isFirestoreConfigured()) {
    try {
      const docs = await fsGetDocuments();
      if (docs && docs.length > 0) {
        writeLocal(KEYS.documents, docs);
        return docs;
      }
    } catch (e) {
      console.warn("Firestore fetch documents error, falling back to local:", e);
    }
  }
  return getDocuments();
}

export function saveDocument(docData) {
  const docs = getDocuments();
  const id = docData.id || safeUUID();
  const newDoc = { ...docData, id, createdAt: docData.createdAt || Date.now() };
  const updated = [newDoc, ...docs.filter((d) => d.id !== id)];
  writeLocal(KEYS.documents, updated);

  if (isFirestoreConfigured()) {
    fsSaveDocument(newDoc).catch((err) => console.error("Firestore sync error:", err));
  }

  return newDoc;
}

export function deleteDocument(id) {
  const updated = getDocuments().filter((d) => d.id !== id);
  writeLocal(KEYS.documents, updated);
  if (isFirestoreConfigured()) {
    fsDeleteDocument(id).catch((err) => console.error("Firestore delete error:", err));
  }
}

// ---------------- Flashcard Sets ----------------
export function getFlashcardSets() {
  return readLocal(KEYS.flashcardSets, []);
}

export async function getFlashcardSetsAsync() {
  if (isFirestoreConfigured()) {
    try {
      const sets = await fsGetFlashcardSets();
      if (sets && sets.length > 0) {
        writeLocal(KEYS.flashcardSets, sets);
        return sets;
      }
    } catch (e) {
      console.warn("Firestore fetch flashcards error:", e);
    }
  }
  return getFlashcardSets();
}

export function saveFlashcardSet(setData) {
  const sets = getFlashcardSets();
  const id = setData.id || safeUUID();
  const newSet = { ...setData, id, createdAt: setData.createdAt || Date.now() };
  const updated = [newSet, ...sets.filter((s) => s.id !== id)];
  writeLocal(KEYS.flashcardSets, updated);

  if (isFirestoreConfigured()) {
    fsSaveFlashcardSet(newSet).catch((err) => console.error("Firestore flashcard save error:", err));
  }

  return newSet;
}

export function deleteFlashcardSet(id) {
  const updated = getFlashcardSets().filter((s) => s.id !== id);
  writeLocal(KEYS.flashcardSets, updated);
  if (isFirestoreConfigured()) {
    fsDeleteFlashcardSet(id).catch((err) => console.error("Firestore delete flashcard error:", err));
  }
}

// ---------------- Quizzes ----------------
export function getQuizzes() {
  return readLocal(KEYS.quizzes, []);
}

export async function getQuizzesAsync() {
  if (isFirestoreConfigured()) {
    try {
      const quizzes = await fsGetQuizzes();
      if (quizzes && quizzes.length > 0) {
        writeLocal(KEYS.quizzes, quizzes);
        return quizzes;
      }
    } catch (e) {
      console.warn("Firestore get quizzes error:", e);
    }
  }
  return getQuizzes();
}

export function saveQuiz(quizData) {
  const quizzes = getQuizzes();
  const id = quizData.id || safeUUID();
  const newQuiz = { ...quizData, id, createdAt: quizData.createdAt || Date.now() };
  const updated = [newQuiz, ...quizzes.filter((q) => q.id !== id)];
  writeLocal(KEYS.quizzes, updated);

  if (isFirestoreConfigured()) {
    fsSaveQuiz(newQuiz).catch((err) => console.error("Firestore quiz save error:", err));
  }

  return newQuiz;
}

export function getQuizResults() {
  return readLocal(KEYS.quizResults, []);
}

export function saveQuizResult(result) {
  const results = getQuizResults();
  const newResult = { ...result, id: safeUUID(), takenAt: Date.now() };
  const updated = [newResult, ...results];
  writeLocal(KEYS.quizResults, updated);

  if (isFirestoreConfigured()) {
    fsSaveQuizResult(newResult).catch((err) => console.error("Firestore quiz result save error:", err));
  }
}

// ---------------- Planner & Streaks ----------------
export function getPlanner() {
  return readLocal(KEYS.planner, { dailyGoalMinutes: 90, sessions: [] });
}

export function logStudyTime(minutes) {
  const planner = getPlanner();
  const today = new Date().toISOString().slice(0, 10);
  const existing = planner.sessions.find((s) => s.date === today);

  if (existing) {
    existing.minutes += minutes;
  } else {
    planner.sessions.push({ date: today, minutes });
  }

  writeLocal(KEYS.planner, planner);
  updateStreak();

  if (isFirestoreConfigured()) {
    fsSavePlanner(planner).catch((err) => console.error("Firestore planner save error:", err));
  }

  return planner;
}

export function setDailyGoal(minutes) {
  const planner = getPlanner();
  planner.dailyGoalMinutes = minutes;
  writeLocal(KEYS.planner, planner);

  if (isFirestoreConfigured()) {
    fsSavePlanner(planner).catch((err) => console.error("Firestore planner goal save error:", err));
  }
}

export function getStreak() {
  return readLocal(KEYS.streak, { count: 1, lastActiveDate: new Date().toISOString().slice(0, 10) });
}

function updateStreak() {
  const streak = getStreak();
  const today = new Date().toISOString().slice(0, 10);
  if (streak.lastActiveDate === today) return streak;

  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  const newCount = streak.lastActiveDate === yesterday ? streak.count + 1 : 1;
  const updated = { count: newCount, lastActiveDate: today };
  writeLocal(KEYS.streak, updated);
  return updated;
}

// ---------------- Tutor Chat History ----------------
export function getTutorHistory() {
  return readLocal(KEYS.tutorHistory, []);
}

export async function getTutorHistoryAsync() {
  if (isFirestoreConfigured()) {
    try {
      const history = await fsGetTutorHistory();
      if (history && history.length > 0) {
        writeLocal(KEYS.tutorHistory, history);
        return history;
      }
    } catch (e) {
      console.warn("Firestore tutor history error:", e);
    }
  }
  return getTutorHistory();
}

export function saveTutorMessage(entry) {
  const history = getTutorHistory();
  const msg = { ...entry, id: entry.id || `msg_${Date.now()}` };
  const updated = [...history, msg].slice(-100);
  writeLocal(KEYS.tutorHistory, updated);

  if (isFirestoreConfigured()) {
    fsSaveTutorMessage(msg).catch((err) => console.error("Firestore tutor msg error:", err));
  }
}

export function clearTutorHistory() {
  writeLocal(KEYS.tutorHistory, []);
  if (isFirestoreConfigured()) {
    fsClearTutorHistory().catch((err) => console.error("Firestore clear history error:", err));
  }
}
