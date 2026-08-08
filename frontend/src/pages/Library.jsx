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
import ConfirmModal from "../components/ConfirmModal";
import { useToast } from "../context/ToastContext";
import "./Library.css";

export default function Library() {
  const navigate = useNavigate();
  const fileInputRef = useRef(null);
  const { addToast } = useToast();

  const [documents, setDocuments] = useState(getDocuments());
  const [searchQuery, setSearchQuery] = useState("");
  const [uploading, setUploading] = useState(false);
  const [expandedId, setExpandedId] = useState(null);
  const [summarizingId, setSummarizingId] = useState(null);
  const [deleteTargetId, setDeleteTargetId] = useState(null);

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
      addToast(`Uploaded "${file.name}"`, "success");
    } catch (err) {
      console.error(err);
      addToast("Could not process file. Ensure backend server is running.", "error");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  async function handleSummarize(doc) {
    setSummarizingId(doc.id);
    try {
      const summary = await generateSummary(doc.text);
      saveDocument({ ...doc, summary });
      setDocuments(getDocuments());
      addToast("AI Summary generated successfully!", "success");
    } catch (err) {
      console.error(err);
      addToast("Summary generation failed.", "error");
    } finally {
      setSummarizingId(null);
    }
  }

  function confirmDelete() {
    if (!deleteTargetId) return;
    deleteDocument(deleteTargetId);
    setDocuments(getDocuments());
    addToast("Document deleted", "info");
    setDeleteTargetId(null);
  }

  const filteredDocs = documents.filter((d) =>
    d.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (d.summary && d.summary.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  return (
    <div>
      <div className="page-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", flexWrap: "wrap", gap: 16 }}>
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

      <div className="library-toolbar">
        <div className="search-input-wrapper">
          <span className="search-icon">🔍</span>
          <input
            type="text"
            className="input search-input"
            placeholder="Search documents by title or summary content..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
      </div>

      {filteredDocs.length === 0 ? (
        <Card>
          <div className="empty-state">
            <div className="empty-icon">📁</div>
            <h3>{searchQuery ? "No matching documents found" : "No documents uploaded yet"}</h3>
            <p>{searchQuery ? "Try clearing your search query to see all documents." : "Upload your first lecture note, PDF, or textbook chapter to generate summaries, flashcards, and quizzes."}</p>
            {!searchQuery && (
              <button className="btn btn-primary" onClick={() => fileInputRef.current.click()}>
                Upload First Document
              </button>
            )}
          </div>
        </Card>
      ) : (
        <div className="doc-list">
          {filteredDocs.map((doc) => (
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
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8, flexWrap: "wrap", gap: 8 }}>
                        <span className="badge badge-indigo">AI Summary</span>
                        <AudioPlayerButton text={doc.summary} id={`doc-summary-${doc.id}`} label="Listen to Summary" size="small" />
                      </div>
                      <p>{doc.summary}</p>
                    </div>
                  ) : (
                    <button className="btn btn-ghost" style={{ marginBottom: 14 }} onClick={() => handleSummarize(doc)} disabled={summarizingId === doc.id}>
                      {summarizingId === doc.id ? <div className="spinner" /> : "⚡ Generate AI Summary"}
                    </button>
                  )}

                  <div className="doc-actions">
                    <button className="btn btn-amber btn-sm" onClick={() => navigate("/flashcards", { state: { docId: doc.id } })}>
                      🎴 Flashcards
                    </button>
                    <button className="btn btn-primary btn-sm" onClick={() => navigate("/quiz", { state: { docId: doc.id } })}>
                      📝 Generate Quiz
                    </button>
                    <button className="btn btn-secondary btn-sm" onClick={() => navigate("/tutor", { state: { docId: doc.id } })}>
                      🎙️ Ask AI Voice Tutor
                    </button>
                    <button className="btn btn-danger btn-sm" onClick={() => setDeleteTargetId(doc.id)}>
                      🗑️ Delete
                    </button>
                  </div>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      {/* Styled Confirmation Modal */}
      <ConfirmModal
        isOpen={Boolean(deleteTargetId)}
        title="Delete Document?"
        message="Are you sure you want to delete this document from your library and Firestore?"
        confirmText="Delete Document"
        variant="danger"
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTargetId(null)}
      />
    </div>
  );
}
