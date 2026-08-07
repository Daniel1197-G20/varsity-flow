import React, { useState } from "react";
import { initFirebase, isFirestoreConfigured } from "../services/firebase";
import "./FirebaseModal.css";

export default function FirebaseModal({ isOpen, onClose }) {
  const [config, setConfig] = useState(() => {
    try {
      const saved = localStorage.getItem("va_firebase_config");
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return {
      apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "",
      authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "",
      projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "",
      storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "",
      messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "",
      appId: import.meta.env.VITE_FIREBASE_APP_ID || "",
    };
  });

  const [statusMsg, setStatusMsg] = useState(
    isFirestoreConfigured()
      ? "🔥 Firestore active and syncing data to the cloud."
      : "⚡ Running in local storage mode. Add Firebase credentials below for cloud sync."
  );

  if (!isOpen) return null;

  function handleSave(e) {
    e.preventDefault();
    if (!config.projectId.trim()) {
      setStatusMsg("⚠️ Please provide a valid Firebase Project ID.");
      return;
    }

    const db = initFirebase(config);
    if (db) {
      setStatusMsg("✅ Successfully connected to Cloud Firestore!");
      setTimeout(() => {
        onClose();
        window.location.reload();
      }, 1200);
    } else {
      setStatusMsg("❌ Failed to connect to Firebase. Check your project ID / API Key.");
    }
  }

  function handleClear() {
    localStorage.removeItem("va_firebase_config");
    setConfig({
      apiKey: "",
      authDomain: "",
      projectId: "",
      storageBucket: "",
      messagingSenderId: "",
      appId: "",
    });
    setStatusMsg("⚡ Cleared Firebase config. Reverted to LocalStorage mode.");
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-card firebase-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title-row">
            <span className="modal-icon">🔥</span>
            <h2>Cloud Firestore Backend Settings</h2>
          </div>
          <button className="close-btn" onClick={onClose}>
            ✕
          </button>
        </div>

        <div className="modal-body">
          <div className="status-banner">
            <p>{statusMsg}</p>
          </div>

          <form onSubmit={handleSave} className="firebase-form">
            <div className="form-group">
              <label>Project ID <span className="req">*</span></label>
              <input
                type="text"
                className="input"
                placeholder="e.g. varsity-flow-app"
                value={config.projectId}
                onChange={(e) => setConfig({ ...config, projectId: e.target.value })}
                required
              />
            </div>

            <div className="form-row">
              <div className="form-group">
                <label>API Key</label>
                <input
                  type="password"
                  className="input"
                  placeholder="AIzaSy..."
                  value={config.apiKey}
                  onChange={(e) => setConfig({ ...config, apiKey: e.target.value })}
                />
              </div>

              <div className="form-group">
                <label>Auth Domain</label>
                <input
                  type="text"
                  className="input"
                  placeholder="varsity-flow.firebaseapp.com"
                  value={config.authDomain}
                  onChange={(e) => setConfig({ ...config, authDomain: e.target.value })}
                />
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label>Storage Bucket</label>
                <input
                  type="text"
                  className="input"
                  placeholder="varsity-flow.appspot.com"
                  value={config.storageBucket}
                  onChange={(e) => setConfig({ ...config, storageBucket: e.target.value })}
                />
              </div>

              <div className="form-group">
                <label>App ID</label>
                <input
                  type="text"
                  className="input"
                  placeholder="1:123456789:web:abcdef"
                  value={config.appId}
                  onChange={(e) => setConfig({ ...config, appId: e.target.value })}
                />
              </div>
            </div>

            <div className="modal-footer">
              <button type="button" className="btn btn-ghost" onClick={handleClear}>
                Reset to Local Storage
              </button>
              <div className="actions-right">
                <button type="button" className="btn btn-secondary" onClick={onClose}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Save & Connect Firestore
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
