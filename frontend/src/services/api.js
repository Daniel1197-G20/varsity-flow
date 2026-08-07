import axios from "axios";

// During local dev, Vite proxies /api to the backend (see vite.config.js).
// In production, set VITE_API_BASE_URL to your deployed backend URL.
const API_BASE = import.meta.env.VITE_API_BASE_URL || "";

export async function uploadDocument(file) {
  const formData = new FormData();
  formData.append("document", file);
  const res = await axios.post(`${API_BASE}/api/upload-doc`, formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return res.data.extractedText;
}

export async function generateSummary(text) {
  const res = await axios.post(`${API_BASE}/api/summarize`, { text });
  return res.data.summary;
}

export async function generateFlashcards(text, count = 10) {
  const res = await axios.post(`${API_BASE}/api/flashcards`, { text, count });
  return res.data.cards; // [{ question, answer }]
}

export async function generateQuiz(text, count = 8) {
  const res = await axios.post(`${API_BASE}/api/quiz`, { text, count });
  return res.data.questions; // [{ question, options: [], correctIndex, explanation }]
}

export async function askTutor(question, context = null, history = []) {
  const res = await axios.post(`${API_BASE}/api/ask`, { question, context, history });
  return res.data.answer;
}
