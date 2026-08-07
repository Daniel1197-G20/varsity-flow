import React, { useState, useEffect } from "react";
import { useLocation } from "react-router-dom";
import Card from "../components/Card";
import { getDocuments, getFlashcardSets, saveFlashcardSet, deleteFlashcardSet } from "../services/storage";
import { generateFlashcards } from "../services/api";
import "./Flashcards.css";

import AudioPlayerButton from "../components/AudioPlayerButton";
import VoiceSettingsBar from "../components/VoiceSettingsBar";

export default function Flashcards() {
  const location = useLocation();
  const [documents] = useState(getDocuments());
  const [sets, setSets] = useState(getFlashcardSets());
  const [selectedDocId, setSelectedDocId] = useState(location.state?.docId || (documents[0]?.id ?? ""));
  const [generating, setGenerating] = useState(false);
  const [activeSet, setActiveSet] = useState(null);
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  async function handleGenerate() {
    const doc = documents.find((d) => d.id === selectedDocId);
    if (!doc) return;
    setGenerating(true);
    try {
      const cards = await generateFlashcards(doc.text);
      const newSet = saveFlashcardSet({ title: doc.name, docId: doc.id, cards });
      setSets(getFlashcardSets());
      openSet(newSet);
    } catch (err) {
      console.error(err);
      alert("Flashcard generation failed. Check that the backend is running.");
    } finally {
      setGenerating(false);
    }
  }

  function openSet(set) {
    setActiveSet(set);
    setCardIndex(0);
    setFlipped(false);
  }

  function handleDelete(id, e) {
    e.stopPropagation();
    if (!confirm("Delete this flashcard set?")) return;
    deleteFlashcardSet(id);
    setSets(getFlashcardSets());
    if (activeSet?.id === id) setActiveSet(null);
  }

  function next() {
    setFlipped(false);
    setCardIndex((i) => Math.min(i + 1, activeSet.cards.length - 1));
  }
  function prev() {
    setFlipped(false);
    setCardIndex((i) => Math.max(i - 1, 0));
  }

  if (activeSet) {
    const card = activeSet.cards[cardIndex];
    return (
      <div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
          <button className="btn btn-ghost" onClick={() => setActiveSet(null)}>
            ← Back to sets
          </button>
          <AudioPlayerButton
            text={flipped ? `Answer: ${card.answer}` : `Question: ${card.question}`}
            id={`card-${activeSet.id}-${cardIndex}-${flipped ? "back" : "front"}`}
            label={flipped ? "Read Answer" : "Read Question"}
          />
        </div>

        <div className="page-header">
          <h1>{activeSet.title}</h1>
          <p>Card {cardIndex + 1} of {activeSet.cards.length} · Tap card to flip</p>
        </div>

        <div className="flip-card-wrap" onClick={() => setFlipped(!flipped)}>
          <div className={`flip-card ${flipped ? "is-flipped" : ""}`}>
            <div className="flip-face flip-front">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
                <span className="badge badge-indigo">Question</span>
                <AudioPlayerButton text={card.question} id={`q-${cardIndex}`} label="Listen" size="small" />
              </div>
              <p className="flip-text">{card.question}</p>
            </div>
            <div className="flip-face flip-back">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
                <span className="badge badge-sage">Answer</span>
                <AudioPlayerButton text={card.answer} id={`a-${cardIndex}`} label="Listen" size="small" />
              </div>
              <p className="flip-text">{card.answer}</p>
            </div>
          </div>
        </div>

        <div className="flip-nav">
          <button className="btn btn-ghost" onClick={prev} disabled={cardIndex === 0}>← Previous</button>
          <button className="btn btn-primary" onClick={next} disabled={cardIndex === activeSet.cards.length - 1}>Next →</button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="page-header">
        <h1><span className="highlight">Flashcards</span></h1>
        <p>Turn any document into a reviewable flashcard deck.</p>
      </div>

      <Card style={{ marginBottom: 24 }}>
        <h3 style={{ marginBottom: 14 }}>Generate a new set</h3>
        {documents.length === 0 ? (
          <p style={{ fontSize: 14, color: "var(--ink-soft)" }}>Upload a document in your Library first.</p>
        ) : (
          <div className="generate-row">
            <select className="input" value={selectedDocId} onChange={(e) => setSelectedDocId(e.target.value)}>
              {documents.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
            <button className="btn btn-marigold" onClick={handleGenerate} disabled={generating}>
              {generating ? <div className="spinner" /> : "Generate flashcards"}
            </button>
          </div>
        )}
      </Card>

      {sets.length === 0 ? (
        <Card>
          <div className="empty-state">
            <h3>No flashcard sets yet</h3>
            <p>Generate your first set from a document above.</p>
          </div>
        </Card>
      ) : (
        <div className="set-grid">
          {sets.map((set) => (
            <Card key={set.id} className="set-card" onClick={() => openSet(set)}>
              <div className="set-card-header">
                <span className="badge badge-marigold">{set.cards.length} cards</span>
                <button className="delete-x" onClick={(e) => handleDelete(set.id, e)}>×</button>
              </div>
              <div className="set-title">{set.title}</div>
              <div className="set-date">{new Date(set.createdAt).toLocaleDateString()}</div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
