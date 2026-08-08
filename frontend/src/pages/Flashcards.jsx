import React, { useState, useEffect } from "react";
import { useLocation } from "react-router-dom";
import Card from "../components/Card";
import {
  getDocuments,
  getFlashcardSets,
  getFlashcardSetsAsync,
  saveFlashcardSet,
  deleteFlashcardSet,
} from "../services/storage";
import { generateFlashcards } from "../services/api";
import AudioPlayerButton from "../components/AudioPlayerButton";
import VoiceSettingsBar from "../components/VoiceSettingsBar";
import ConfirmModal from "../components/ConfirmModal";
import { useToast } from "../context/ToastContext";
import "./Flashcards.css";

export default function Flashcards() {
  const location = useLocation();
  const { addToast } = useToast();

  const [documents] = useState(getDocuments());
  const [sets, setSets] = useState(getFlashcardSets());
  const [activeSet, setActiveSet] = useState(null);
  const [cardIndex, setCardIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);

  const [selectedDocId, setSelectedDocId] = useState(location.state?.docId || "");
  const [generating, setGenerating] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState(null);

  useEffect(() => {
    getFlashcardSetsAsync().then((fetched) => {
      if (fetched) setSets(fetched);
    });
  }, []);

  async function handleGenerateFromDoc() {
    if (!selectedDocId) {
      addToast("Please select a document first.", "info");
      return;
    }
    const doc = documents.find((d) => d.id === selectedDocId);
    if (!doc || !doc.text) return;

    setGenerating(true);
    try {
      const cards = await generateFlashcards(doc.text, 10);
      const newSet = saveFlashcardSet({
        title: `Flashcards: ${doc.name}`,
        docId: doc.id,
        cards,
      });
      setSets(getFlashcardSets());
      setActiveSet(newSet);
      setCardIndex(0);
      setIsFlipped(false);
      addToast(`Generated ${cards.length} flashcards from "${doc.name}"!`, "success");
    } catch (err) {
      console.error(err);
      addToast("Flashcard generation failed. Is the backend running?", "error");
    } finally {
      setGenerating(false);
    }
  }

  function confirmDeleteSet() {
    if (!deleteTargetId) return;
    deleteFlashcardSet(deleteTargetId);
    setSets(getFlashcardSets());
    if (activeSet?.id === deleteTargetId) {
      setActiveSet(null);
    }
    addToast("Flashcard deck deleted", "info");
    setDeleteTargetId(null);
  }

  const currentCard = activeSet?.cards[cardIndex];

  return (
    <div>
      <div className="page-header">
        <h1>Active Recall <span className="highlight">Flashcards</span></h1>
        <p>Master textbook concepts with spaced repetition and AI audio reading.</p>
      </div>

      <VoiceSettingsBar />

      {documents.length > 0 && (
        <Card style={{ marginBottom: 24 }}>
          <h3 style={{ marginBottom: 12, fontSize: 16 }}>Generate Flashcards from Document</h3>
          <div className="generate-row">
            <select
              className="input"
              value={selectedDocId}
              onChange={(e) => setSelectedDocId(e.target.value)}
            >
              <option value="">Select a document...</option>
              {documents.map((d) => (
                <option key={d.id} value={d.id}>
                  📄 {d.name}
                </option>
              ))}
            </select>
            <button
              className="btn btn-amber"
              onClick={handleGenerateFromDoc}
              disabled={generating || !selectedDocId}
            >
              {generating ? <div className="spinner" /> : "✨ Generate AI Cards"}
            </button>
          </div>
        </Card>
      )}

      {/* Interactive Study Mode */}
      {activeSet && currentCard ? (
        <Card style={{ marginBottom: 32 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
            <div>
              <span className="badge badge-amber">Study Mode</span>
              <h2 style={{ fontSize: 20, marginTop: 4 }}>{activeSet.title}</h2>
            </div>
            <button className="btn btn-ghost btn-sm" onClick={() => setActiveSet(null)}>
              ✕ Exit Player
            </button>
          </div>

          <div className="flip-card-wrap" onClick={() => setIsFlipped(!isFlipped)}>
            <div className={`flip-card ${isFlipped ? "is-flipped" : ""}`}>
              <div className="flip-face flip-front">
                <div style={{ position: "absolute", top: 16, right: 16 }}>
                  <AudioPlayerButton text={currentCard.question} id={`q-${cardIndex}`} label="Listen" size="small" />
                </div>
                <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text-muted)", marginBottom: 12, textTransform: "uppercase", letterSpacing: "0.05em" }}>
                  Question (Click to flip)
                </div>
                <div className="flip-text">{currentCard.question}</div>
              </div>

              <div className="flip-face flip-back">
                <div style={{ position: "absolute", top: 16, right: 16 }}>
                  <AudioPlayerButton text={currentCard.answer} id={`a-${cardIndex}`} label="Listen" size="small" />
                </div>
                <div style={{ fontSize: 12, fontWeight: 700, color: "var(--accent-emerald)", marginBottom: 12, textTransform: "uppercase", letterSpacing: "0.05em" }}>
                  Answer
                </div>
                <div className="flip-text">{currentCard.answer}</div>
              </div>
            </div>
          </div>

          <div className="flip-nav">
            <button
              className="btn btn-secondary"
              disabled={cardIndex === 0}
              onClick={() => {
                setCardIndex((i) => i - 1);
                setIsFlipped(false);
              }}
            >
              ← Previous
            </button>

            <span className="card-counter">
              {cardIndex + 1} / {activeSet.cards.length}
            </span>

            <button
              className="btn btn-primary"
              disabled={cardIndex === activeSet.cards.length - 1}
              onClick={() => {
                setCardIndex((i) => i + 1);
                setIsFlipped(false);
              }}
            >
              Next →
            </button>
          </div>
        </Card>
      ) : null}

      {/* Available Flashcard Decks */}
      <div>
        <h3 style={{ marginBottom: 14 }}>Your Decks ({sets.length})</h3>
        {sets.length === 0 ? (
          <Card>
            <div className="empty-state">
              <div className="empty-icon">🎴</div>
              <h3>No Flashcard Decks Yet</h3>
              <p>Select a document above to automatically generate a study set using AI.</p>
            </div>
          </Card>
        ) : (
          <div className="set-grid">
            {sets.map((set) => (
              <Card
                key={set.id}
                className="set-card"
                onClick={() => {
                  setActiveSet(set);
                  setCardIndex(0);
                  setIsFlipped(false);
                }}
              >
                <div className="set-card-header">
                  <span className="badge badge-amber">{set.cards?.length || 0} Cards</span>
                  <button
                    className="delete-x"
                    onClick={(e) => {
                      e.stopPropagation();
                      setDeleteTargetId(set.id);
                    }}
                    title="Delete Deck"
                  >
                    ✕
                  </button>
                </div>
                <div className="set-title">{set.title}</div>
                <div className="set-date">Created {new Date(set.createdAt).toLocaleDateString()}</div>
              </Card>
            ))}
          </div>
        )}
      </div>

      <ConfirmModal
        isOpen={Boolean(deleteTargetId)}
        title="Delete Flashcard Deck?"
        message="Are you sure you want to delete this deck? This action cannot be undone."
        confirmText="Delete Deck"
        variant="danger"
        onConfirm={confirmDeleteSet}
        onCancel={() => setDeleteTargetId(null)}
      />
    </div>
  );
}
