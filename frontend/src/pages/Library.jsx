import React, { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import Card from "../components/Card";
import {
  getDocuments,
  getDocumentsAsync,
  saveDocument,
  deleteDocument,
} from "../services/storage";
import { uploadDocument, generateSummary } from "../services/api";
import AudioPlayerButton from "../components/AudioPlayerButton";
import VoiceSettingsBar from "../components/VoiceSettingsBar";
import "./Library.css";

export default function Library() {
  const navigate = useNavigate();
  const fileInputRef = useRef(null);
  const [documents, setDocuments] = useState(getDocuments());
  const [uploading, setUploading] = useState(false);
  const [expandedId, setExpandedId] = useState(null);
  const [summarizingId, setSummarizingId] = useState(null);

  useEffect(() => {
    getDocumentsAsync().then((fetched) => {
      if (fetched) setDocuments(fetched);
    });
  }, []);

  async function handleFileSelect(e) {
    const file = e.target.files[0];
    if (!file) return;
    setUploading(true);
    try {
      const extractedText = await uploadDocument(file);
      const savedDoc = saveDocument({ name: file.name, text: extractedText });
      setDocuments(getDocuments());
      setExpandedId(savedDoc.id);
    } catch (err) {
      console.error(err);
      alert("Could not process that file. Check that the backend is running.");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  async function handleSummarize(doc) {
    setSummarizingId(doc.id);
    try {
      const summary = await generateSummary(doc.text);
      const saved = saveDocument({ ...doc, summary });
      setDocuments(getDocuments());
    } catch (err) {
      console.error(err);
      alert("Summary generation failed.");
    } finally {
      setSummarizingId(null);
    }
  }

  function handleDelete(id) {
    if (!confirm("Delete this document?")) return;
    deleteDocument(id);
    setDocuments(getDocuments());
  }

  return (
    <div>
      <div className="page-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
        <div>
          <h1>Your <span className="highlight">Document Library</span></h1>
          <p>Uploaded lecture notes, PDFs, and textbook chapters synced with Cloud Firestore.</p>
        </div>
        <div>
          <input ref={fileInputRef} type="file" accept=".pdf,.docx,.doc,image/*,.txt,.md" style={{ display: "none" }} onChange={handleFileSelect} />
          <button className="btn btn-primary" onClick={() => fileInputRef.current.click()} disabled={uploading}>
            {uploading ? <div className="spinner" /> : "📂 Upload Document"}
          </button>
        </div>
      </div>

      <VoiceSettingsBar />

      {documents.length === 0 ? (
        <Card>
          <div className="empty-state">
            <h3>No documents uploaded yet</h3>
            <p>Upload your first lecture note, PDF, or textbook chapter to generate summaries, flashcards, and quizzes.</p>
          </div>
        </Card>
      ) : (
        <div className="doc-list">
          {documents.map((doc) => (
            <Card key={doc.id} className="doc-card">
              <div className="doc-row" onClick={() => setExpandedId(expandedId === doc.id ? null : doc.id)}>
                <div className="doc-icon">📄</div>
                <div className="doc-info">
                  <div className="doc-name">{doc.name}</div>
                  <div className="doc-meta">{new Date(doc.createdAt).toLocaleDateString()} · {doc.text ? doc.text.length.toLocaleString() : 0} characters</div>
                </div>
                <div className="doc-chevron">{expandedId === doc.id ? "▲" : "▼"}</div>
              </div>

              {expandedId === doc.id && (
                <div className="doc-expanded">
                  {doc.summary ? (
                    <div className="doc-summary">
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                        <span className="badge badge-indigo">AI Summary</span>
                        <AudioPlayerButton text={doc.summary} id={`doc-summary-${doc.id}`} label="Listen to Summary" size="small" />
                      </div>
                      <p>{doc.summary}</p>
                    </div>
                  ) : (
                    <button className="btn btn-ghost" onClick={() => handleSummarize(doc)} disabled={summarizingId === doc.id}>
                      {summarizingId === doc.id ? <div className="spinner" /> : "⚡ Generate AI Summary"}
                    </button>
                  )}

                  <div className="doc-actions">
                    <button className="btn btn-marigold" onClick={() => navigate("/flashcards", { state: { docId: doc.id } })}>
                      🎴 Flashcards
                    </button>
                    <button className="btn btn-primary" onClick={() => navigate("/quiz", { state: { docId: doc.id } })}>
                      📝 Generate Quiz
                    </button>
                    <button className="btn btn-ghost" onClick={() => navigate("/tutor", { state: { docId: doc.id } })}>
                      🎙️ Ask AI Voice Tutor
                    </button>
                    <button className="btn btn-danger" onClick={() => handleDelete(doc.id)}>
                      🗑️ Delete
                    </button>
                  </div>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
