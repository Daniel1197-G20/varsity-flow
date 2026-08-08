import React, { useRef, useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import Card from "../components/Card";
import {
  getStreak,
  getPlanner,
  getDocuments,
  getDocumentsAsync,
  getFlashcardSets,
  getFlashcardSetsAsync,
  getQuizResults,
  getQuizzesAsync,
  saveDocument,
  isUsingFirestore,
} from "../services/storage";
import { uploadDocument } from "../services/api";
import AudioPlayerButton from "../components/AudioPlayerButton";
import VoiceSettingsBar from "../components/VoiceSettingsBar";
import { useToast } from "../context/ToastContext";
import "./Dashboard.css";

function timeAgo(ts) {
  const diff = Date.now() - ts;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export default function Dashboard({ onOpenFirebase }) {
  const navigate = useNavigate();
  const fileInputRef = useRef(null);
  const { addToast } = useToast();

  const [uploading, setUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [streak, setStreak] = useState(getStreak());
  const [planner, setPlanner] = useState(getPlanner());
  const [documents, setDocuments] = useState(getDocuments());
  const [flashcardSets, setFlashcardSets] = useState(getFlashcardSets());
  const [quizResults, setQuizResults] = useState(getQuizResults());
  const firestoreActive = isUsingFirestore();

  useEffect(() => {
    setStreak(getStreak());
    setPlanner(getPlanner());

    // Async sync from Firestore
    getDocumentsAsync().then((d) => d && setDocuments(d));
    getFlashcardSetsAsync().then((f) => f && setFlashcardSets(f));
    getQuizzesAsync().then(() => setQuizResults(getQuizResults()));
  }, []);

  const today = new Date().toISOString().slice(0, 10);
  const todaySession = planner.sessions?.find((s) => s.date === today);
  const todayMinutes = todaySession ? todaySession.minutes : 0;
  const goalPct = Math.min(100, Math.round((todayMinutes / (planner.dailyGoalMinutes || 90)) * 100));

  const avgQuizScore = quizResults.length
    ? Math.round(quizResults.reduce((sum, r) => sum + (r.score / r.total) * 100, 0) / quizResults.length)
    : null;

  const recentActivity = [
    ...documents.map((d) => ({ type: "doc", label: d.name, sub: "Document uploaded", ts: d.createdAt || Date.now() })),
    ...flashcardSets.map((f) => ({ type: "cards", label: f.title, sub: "Flashcards generated", ts: f.createdAt || Date.now() })),
    ...quizResults.map((q) => ({ type: "quiz", label: q.title, sub: `Scored ${q.score}/${q.total}`, ts: q.takenAt || Date.now() })),
  ]
    .sort((a, b) => b.ts - a.ts)
    .slice(0, 5);

  async function processFile(file) {
    if (!file) return;
    setUploading(true);
    try {
      const extractedText = await uploadDocument(file);
      const doc = saveDocument({ name: file.name, text: extractedText });
      setDocuments(getDocuments());
      addToast(`Uploaded "${file.name}" successfully!`, "success");
      navigate("/library", { state: { newDocId: doc.id } });
    } catch (err) {
      console.error(err);
      addToast("Could not process that document. Verify that the backend is running.", "error");
    } finally {
      setUploading(false);
    }
  }

  function handleFileSelect(e) {
    const file = e.target.files[0];
    if (file) {
      processFile(file);
      e.target.value = "";
    }
  }

  function handleDragOver(e) {
    e.preventDefault();
    setIsDragging(true);
  }

  function handleDragLeave(e) {
    e.preventDefault();
    setIsDragging(false);
  }

  function handleDrop(e) {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processFile(e.dataTransfer.files[0]);
    }
  }

  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  return (
    <div>
      <div className="dash-header">
        <div>
          <h1>{greeting}<span className="highlight">.</span></h1>
          <p>Study smarter with AI Voice, Firestore sync, and active recall.</p>
        </div>

        <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
          {streak.count > 0 && (
            <div className="streak-pill">
              <span className="streak-flame">🔥</span>
              <div>
                <div className="mono-stat streak-count">{streak.count} day{streak.count !== 1 ? "s" : ""}</div>
                <div className="streak-label">Keep it alive today</div>
              </div>
            </div>
          )}

          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onOpenFirebase}
          >
            <span>{firestoreActive ? "🔥 Cloud Firestore" : "⚡ Local Storage"}</span>
          </button>
        </div>
      </div>

      <VoiceSettingsBar />

      {/* Voice Spotlight Hero Card */}
      <Card className="voice-hero-card" style={{ marginBottom: 24, color: "#ffffff" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 16 }}>
          <div>
            <div className="badge badge-amber" style={{ marginBottom: 8 }}>
              FEATURE SPOTLIGHT: AUDIO VOICE & FIRESTORE
            </div>
            <h3 style={{ color: "#ffffff", fontSize: 20, marginBottom: 6 }}>
              Listen to AI Answers & Sync Decks to Firestore
            </h3>
            <p style={{ color: "var(--text-secondary)", fontSize: 14.5, maxWidth: 520 }}>
              Speak directly to your AI Voice Tutor using your microphone, hear summaries out loud, and keep all your study decks saved to Cloud Firestore!
            </p>
          </div>
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <AudioPlayerButton
              text="Welcome to Varsity AI! Ask me any study question or listen to your lecture summaries out loud."
              id="dash-voice-demo"
              label="🔊 Listen to AI Voice"
            />
            <button className="btn btn-amber" onClick={() => navigate("/tutor")}>
              Ask Voice AI →
            </button>
          </div>
        </div>
      </Card>

      <div className="stats-row">
        <Card className="stat-card">
          <div className="mono-stat stat-value">{documents.length}</div>
          <div className="stat-label">Uploaded Documents</div>
        </Card>
        <Card className="stat-card">
          <div className="mono-stat stat-value">{avgQuizScore !== null ? `${avgQuizScore}%` : "—"}</div>
          <div className="stat-label">Avg. Quiz Score</div>
        </Card>
        <Card className="stat-card">
          <div className="mono-stat stat-value">{flashcardSets.length}</div>
          <div className="stat-label">Flashcard Decks</div>
        </Card>
      </div>

      <Card className="goal-card">
        <div className="goal-header">
          <h3>Today's Study Goal</h3>
          <span className="mono-stat">{todayMinutes}m / {planner.dailyGoalMinutes || 90}m</span>
        </div>
        <div className="progress-track">
          <div className="progress-fill" style={{ width: `${goalPct}%` }} />
        </div>
        <button className="btn btn-ghost btn-sm" style={{ marginTop: 14 }} onClick={() => navigate("/planner")}>
          Log study time →
        </button>
      </Card>

      {/* Drag and Drop File Upload */}
      <Card
        className={`upload-card ${isDragging ? "dragging" : ""}`}
        onClick={() => !uploading && fileInputRef.current.click()}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.docx,.doc,image/*,.txt,.md"
          style={{ display: "none" }}
          onChange={handleFileSelect}
        />
        <div className="upload-icon">{uploading ? <div className="spinner" /> : "⬆"}</div>
        <div>
          <div className="upload-title">{uploading ? "Extracting document content..." : "Upload notes, PDF or textbook chapter"}</div>
          <div className="upload-sub">Drag & drop files here or click to browse. Generates audio summaries, cards & quizzes automatically.</div>
        </div>
      </Card>

      <Card>
        <h3 style={{ marginBottom: 14 }}>Recent Activity</h3>
        {recentActivity.length === 0 ? (
          <p style={{ color: "var(--text-secondary)", fontSize: 14 }}>Nothing yet — upload your first document to get started.</p>
        ) : (
          <div className="activity-list">
            {recentActivity.map((item, i) => (
              <div className="activity-row" key={i}>
                <span className={`activity-dot dot-${item.type}`} />
                <div className="activity-text">
                  <div className="activity-label">{item.label}</div>
                  <div className="activity-sub">{item.sub}</div>
                </div>
                <div className="activity-time">{timeAgo(item.ts)}</div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
