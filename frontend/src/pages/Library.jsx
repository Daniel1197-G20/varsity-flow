import React, { useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import Card from "../components/Card";
import { getDocuments, saveDocument, deleteDocument } from "../services/storage";
import { uploadDocument, generateSummary } from "../services/api";
import "./Library.css";

import AudioPlayerButton from "../components/AudioPlayerButton";

export default function Library() {
  const navigate = useNavigate();
  const fileInputRef = useRef(null);
  const [documents, setDocuments] = useState(getDocuments());
  const [uploading, setUploading] = useState(false);
  const [expandedId, setExpandedId] = useState(null);
  const [summarizingId, setSummarizingId] = useState(null);

  async function handleFileSelect(e) {
    const file = e.target.files[0];
    if (!file) return;
    setUploading(true);
    try {
      const extractedText = await uploadDocument(file);
      saveDocument({ name: file.name, text: extractedText });
      setDocuments(getDocuments());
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
      const updated = documents.map((d) => (d.id === doc.id ? { ...d, summary } : d));
      setDocuments(updated);
      localStorage.setItem("va_documents", JSON.stringify(updated));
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
          <h1>Your <span className="highlight">Library</span></h1>
          <p>Every document you've uploaded, in one place.</p>
        </div>
        <div>
          <input ref={fileInputRef} type="file" accept=".pdf,.docx,.doc,image/*" style={{ display: "none" }} onChange={handleFileSelect} />
          <button className="btn btn-primary" onClick={() => fileInputRef.current.click()} disabled={uploading}>
            {uploading ? <div className="spinner" /> : "+ Upload document"}
          </button>
        </div>
      </div>

      {documents.length === 0 ? (
        <Card>
          <div className="empty-state">
            <h3>No documents yet</h3>
            <p>Upload your first lecture note, PDF, or textbook chapter to get started.</p>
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
                  <div className="doc-meta">{new Date(doc.createdAt).toLocaleDateString()} · {doc.text.length.toLocaleString()} characters</div>
                </div>
                <div className="doc-chevron">{expandedId === doc.id ? "▲" : "▼"}</div>
              </div>

              {expandedId === doc.id && (
                <div className="doc-expanded">
                  {doc.summary ? (
                    <div className="doc-summary">
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                        <span className="badge badge-indigo">Summary</span>
                        <AudioPlayerButton text={doc.summary} id={`doc-summary-${doc.id}`} label="Listen to Summary" size="small" />
                      </div>
                      <p>{doc.summary}</p>
                    </div>
                  ) : (
                    <button className="btn btn-ghost" onClick={() => handleSummarize(doc)} disabled={summarizingId === doc.id}>
                      {summarizingId === doc.id ? <div className="spinner" /> : "Generate summary"}
                    </button>
                  )}

                  <div className="doc-actions">
                    <button className="btn btn-marigold" onClick={() => navigate("/flashcards", { state: { docId: doc.id } })}>
                      Make flashcards
                    </button>
                    <button className="btn btn-primary" onClick={() => navigate("/quiz", { state: { docId: doc.id } })}>
                      Generate quiz
                    </button>
                    <button className="btn btn-ghost" onClick={() => navigate("/tutor", { state: { docId: doc.id } })}>
                      Ask AI Tutor
                    </button>
                    <button className="btn btn-danger" onClick={() => handleDelete(doc.id)}>
                      Delete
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
