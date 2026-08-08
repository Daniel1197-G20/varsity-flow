import React, { useState } from "react";
import { BrowserRouter, Routes, Route, NavLink } from "react-router-dom";
import "./styles/global.css";
import "./styles/components.css";
import "./App.css";

import Dashboard from "./pages/Dashboard";
import Library from "./pages/Library";
import Flashcards from "./pages/Flashcards";
import Quiz from "./pages/Quiz";
import Planner from "./pages/Planner";
import Tutor from "./pages/Tutor";
import FirebaseModal from "./components/FirebaseModal";
import { isUsingFirestore } from "./services/storage";
import { ToastProvider } from "./context/ToastContext";

const NAV_ITEMS = [
  { to: "/", label: "Dashboard", icon: "home", end: true },
  { to: "/library", label: "Library", icon: "book" },
  { to: "/flashcards", label: "Flashcards", icon: "cards" },
  { to: "/quiz", label: "Quiz", icon: "quiz" },
  { to: "/planner", label: "Planner", icon: "calendar" },
  { to: "/tutor", label: "AI Voice Tutor", icon: "chat" },
];

function Icon({ name }) {
  const paths = {
    home: <path d="M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10" />,
    book: <path d="M4 4h11a3 3 0 013 3v13H7a3 3 0 01-3-3V4z M4 4v13a3 3 0 003 3" />,
    cards: <path d="M4 8h13v11H4z M8 4h13v11" />,
    quiz: <path d="M12 17h.01 M9.5 9a2.5 2.5 0 015 0c0 1.5-2.5 2-2.5 4 M12 3a9 9 0 100 18 9 9 0 000-18z" />,
    calendar: <path d="M4 8h17 M7 3v5 M18 3v5 M4.5 8h16v13h-16z M8 13h3 M13 13h3 M8 17h3" />,
    chat: <path d="M4 5h17v11H9l-5 4V5z" />,
  };
  return (
    <svg width="19" height="19" viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {paths[name]}
    </svg>
  );
}

export default function App() {
  const [isFirebaseOpen, setIsFirebaseOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const firestoreActive = isUsingFirestore();

  return (
    <ToastProvider>
      <BrowserRouter>
        <div className="app-shell">
          {/* Mobile Top Nav Bar */}
          <header className="mobile-nav-header">
            <div className="mobile-brand">
              <div className="brand-mark" style={{ width: 32, height: 32, fontSize: 12 }}>VA</div>
              <div className="brand-name" style={{ fontSize: 17 }}>
                Varsity<span className="highlight" style={{ marginLeft: 3 }}>AI</span>
              </div>
            </div>
            <button
              type="button"
              className="mobile-menu-toggle"
              onClick={() => setMobileOpen(!mobileOpen)}
              aria-label="Toggle Navigation Menu"
            >
              {mobileOpen ? "✕" : "☰"}
            </button>
          </header>

          {/* Mobile Backdrop */}
          {mobileOpen && (
            <div className="sidebar-overlay" onClick={() => setMobileOpen(false)} />
          )}

          {/* Sidebar */}
          <aside className={`sidebar ${mobileOpen ? "mobile-open" : ""}`}>
            <div className="brand">
              <div className="brand-mark">VA</div>
              <div className="brand-name">
                Varsity<span className="highlight" style={{ marginLeft: 4 }}>AI</span>
              </div>
            </div>

            {/* Firestore Status Pill */}
            <div className="firestore-badge-container">
              <button
                type="button"
                className={`firestore-pill ${firestoreActive ? "active" : "local"}`}
                onClick={() => {
                  setIsFirebaseOpen(true);
                  setMobileOpen(false);
                }}
                title="Configure Cloud Firestore Backend"
              >
                <span className="dot"></span>
                <span className="pill-text">
                  {firestoreActive ? "Cloud Sync Active" : "Local Storage Mode"}
                </span>
                <span className="gear-icon">⚙️</span>
              </button>
            </div>

            <nav className="nav">
              {NAV_ITEMS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) => "nav-link" + (isActive ? " active" : "")}
                >
                  <Icon name={item.icon} />
                  <span>{item.label}</span>
                </NavLink>
              ))}
            </nav>

            <div className="sidebar-footer">
              <p className="footer-tag">Study Smarter. Voice Powered.</p>
            </div>
          </aside>

          {/* Main Content */}
          <main className="main-content">
            <Routes>
              <Route path="/" element={<Dashboard onOpenFirebase={() => setIsFirebaseOpen(true)} />} />
              <Route path="/library" element={<Library />} />
              <Route path="/flashcards" element={<Flashcards />} />
              <Route path="/quiz" element={<Quiz />} />
              <Route path="/planner" element={<Planner />} />
              <Route path="/tutor" element={<Tutor />} />
            </Routes>
          </main>

          <FirebaseModal isOpen={isFirebaseOpen} onClose={() => setIsFirebaseOpen(false)} />
        </div>
      </BrowserRouter>
    </ToastProvider>
  );
}
