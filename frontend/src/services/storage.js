// ============================================================
// Local storage layer for the MVP.
// Everything lives in the browser for now — no accounts yet.
// Swap this out for real backend persistence once you add auth.
// ============================================================

const KEYS = {
  documents: "va_documents",
  flashcardSets: "va_flashcard_sets",
  quizzes: "va_quizzes",
  quizResults: "va_quiz_results",
  planner: "va_planner",
  streak: "va_streak",
  tutorHistory: "va_tutor_history",
};

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function write(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

// ---------------- Documents ----------------
export function getDocuments() {
  return read(KEYS.documents, []);
}
export function saveDocument(doc) {
  const docs = getDocuments();
  const updated = [{ ...doc, id: doc.id || crypto.randomUUID(), createdAt: Date.now() }, ...docs];
  write(KEYS.documents, updated);
  return updated[0];
}
export function deleteDocument(id) {
  write(KEYS.documents, getDocuments().filter((d) => d.id !== id));
}

// ---------------- Flashcards ----------------
export function getFlashcardSets() {
  return read(KEYS.flashcardSets, []);
}
export function saveFlashcardSet(set) {
  const sets = getFlashcardSets();
  const newSet = { ...set, id: crypto.randomUUID(), createdAt: Date.now() };
  write(KEYS.flashcardSets, [newSet, ...sets]);
  return newSet;
}
export function deleteFlashcardSet(id) {
  write(KEYS.flashcardSets, getFlashcardSets().filter((s) => s.id !== id));
}

// ---------------- Quizzes ----------------
export function getQuizzes() {
  return read(KEYS.quizzes, []);
}
export function saveQuiz(quiz) {
  const quizzes = getQuizzes();
  const newQuiz = { ...quiz, id: crypto.randomUUID(), createdAt: Date.now() };
  write(KEYS.quizzes, [newQuiz, ...quizzes]);
  return newQuiz;
}
export function getQuizResults() {
  return read(KEYS.quizResults, []);
}
export function saveQuizResult(result) {
  const results = getQuizResults();
  write(KEYS.quizResults, [{ ...result, id: crypto.randomUUID(), takenAt: Date.now() }, ...results]);
}

// ---------------- Planner & streaks ----------------
export function getPlanner() {
  return read(KEYS.planner, { dailyGoalMinutes: 90, sessions: [] });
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
  write(KEYS.planner, planner);
  updateStreak();
  return planner;
}
export function setDailyGoal(minutes) {
  const planner = getPlanner();
  planner.dailyGoalMinutes = minutes;
  write(KEYS.planner, planner);
}

export function getStreak() {
  return read(KEYS.streak, { count: 0, lastActiveDate: null });
}
function updateStreak() {
  const streak = getStreak();
  const today = new Date().toISOString().slice(0, 10);
  if (streak.lastActiveDate === today) return streak;

  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  const newCount = streak.lastActiveDate === yesterday ? streak.count + 1 : 1;
  const updated = { count: newCount, lastActiveDate: today };
  write(KEYS.streak, updated);
  return updated;
}

// ---------------- Tutor chat history ----------------
export function getTutorHistory() {
  return read(KEYS.tutorHistory, []);
}
export function saveTutorMessage(entry) {
  const history = getTutorHistory();
  write(KEYS.tutorHistory, [...history, entry].slice(-100));
}
