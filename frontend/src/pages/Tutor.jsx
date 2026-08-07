import React, { useState, useRef, useEffect } from "react";
import { useLocation } from "react-router-dom";
import { getDocuments, getTutorHistory, saveTutorMessage } from "../services/storage";
import { askTutor } from "../services/api";
import { voiceEngine } from "../services/voice";
import VoiceSettingsBar from "../components/VoiceSettingsBar";
import AudioPlayerButton from "../components/AudioPlayerButton";
import AudioVisualizer from "../components/AudioVisualizer";
import "./Tutor.css";

const SAMPLE_PROMPTS = [
  "Explain quantum superposition simply",
  "Summarize key formulas in mechanics",
  "Quiz me on cellular respiration",
  "Give me 3 active recall study tips",
];

export default function Tutor() {
  const location = useLocation();
  const [documents] = useState(getDocuments());
  const [selectedDocId, setSelectedDocId] = useState(location.state?.docId || "");
  const [messages, setMessages] = useState(getTutorHistory());
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [copiedIndex, setCopiedIndex] = useState(null);

  const scrollRef = useRef(null);
  const recognitionRef = useRef(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, loading]);

  // Clean up speech recognition on unmount
  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.stop();
      }
    };
  }, []);

  async function handleSend(textToSend) {
    const question = (textToSend || input).trim();
    if (!question || loading) return;
    setInput("");

    const userMsg = { role: "user", text: question, ts: Date.now() };
    setMessages((m) => [...m, userMsg]);
    saveTutorMessage(userMsg);
    setLoading(true);

    try {
      const doc = documents.find((d) => d.id === selectedDocId);
      const answer = await askTutor(question, doc?.text || null, messages);
      const msgId = `ai-msg-${Date.now()}`;
      const aiMsg = { id: msgId, role: "ai", text: answer, ts: Date.now() };
      setMessages((m) => [...m, aiMsg]);
      saveTutorMessage(aiMsg);

      // Auto-read AI response if voice autoplay is enabled
      if (voiceEngine.autoPlay) {
        voiceEngine.speak(answer, msgId);
      }
    } catch (err) {
      console.error(err);
      const errMsg = {
        id: `ai-err-${Date.now()}`,
        role: "ai",
        text: "Sorry, I couldn't reach the AI service. Please check that your backend is running.",
        ts: Date.now(),
      };
      setMessages((m) => [...m, errMsg]);
    } finally {
      setLoading(false);
    }
  }

  function handleKeyDown(e) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  }

  function toggleSpeechRecognition() {
    if (isListening) {
      if (recognitionRef.current) {
        recognitionRef.current.stop();
      }
      setIsListening(false);
      return;
    }

    const rec = voiceEngine.createRecognition(
      (transcript, isFinal) => {
        setInput(transcript);
        if (isFinal) {
          setIsListening(false);
        }
      },
      (err) => {
        console.error("Speech recognition error:", err);
        setIsListening(false);
      },
      () => {
        setIsListening(false);
      }
    );

    if (!rec) {
      alert("Speech recognition is not supported in this browser. Try Google Chrome or Microsoft Edge.");
      return;
    }

    recognitionRef.current = rec;
    rec.start();
    setIsListening(true);
  }

  function handleCopy(text, index) {
    navigator.clipboard.writeText(text);
    setCopiedIndex(index);
    setTimeout(() => setCopiedIndex(null), 2000);
  }

  function handleClearChat() {
    if (confirm("Clear conversation history?")) {
      setMessages([]);
      localStorage.removeItem("va_tutor_history");
      voiceEngine.stop();
    }
  }

  return (
    <div className="tutor-page">
      <div className="page-header tutor-header-row">
        <div>
          <h1>
            AI <span className="highlight">Tutor & Audio Voice</span>
          </h1>
          <p>Conversational study assistance with natural voice synthesis and speech input.</p>
        </div>
        {messages.length > 0 && (
          <button className="btn btn-ghost btn-sm" onClick={handleClearChat}>
            🗑️ Clear Chat
          </button>
        )}
      </div>

      {/* Voice Controls Bar */}
      <VoiceSettingsBar />

      {documents.length > 0 && (
        <div className="tutor-context-select">
          <label>Study Context:</label>
          <select className="input context-select" value={selectedDocId} onChange={(e) => setSelectedDocId(e.target.value)}>
            <option value="">No document (General Knowledge)</option>
            {documents.map((d) => (
              <option key={d.id} value={d.id}>
                📄 {d.name}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="tutor-chat" ref={scrollRef}>
        {messages.length === 0 && (
          <div className="tutor-empty-card">
            <div className="empty-hero-icon">🎙️</div>
            <h3>Your Personal Voice & AI Study Companion</h3>
            <p>Ask questions out loud or type below. Toggle <strong>Auto-read AI</strong> to hear answers spoken back to you.</p>

            <div className="prompt-chips">
              <span className="chips-label">Try asking:</span>
              {SAMPLE_PROMPTS.map((prompt, i) => (
                <button key={i} className="prompt-chip" onClick={() => handleSend(prompt)}>
                  "{prompt}"
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m, i) => {
          const msgId = m.id || `msg-${i}`;
          return (
            <div key={i} className={`tutor-bubble-row ${m.role}`}>
              <div className="avatar-col">
                <div className={`tutor-avatar ${m.role}`}>
                  {m.role === "ai" ? "🤖" : "👤"}
                </div>
              </div>

              <div className="bubble-content-col">
                <div className={`tutor-bubble ${m.role}`}>
                  <div className="bubble-text">{m.text}</div>

                  {m.role === "ai" && (
                    <div className="bubble-actions">
                      <AudioPlayerButton text={m.text} id={msgId} label="Listen to AI" size="small" />

                      <button
                        type="button"
                        className="bubble-action-btn"
                        onClick={() => handleCopy(m.text, i)}
                        title="Copy text"
                      >
                        {copiedIndex === i ? "✓ Copied" : "📋 Copy"}
                      </button>
                    </div>
                  )}
                </div>
                <div className="bubble-time">
                  {new Date(m.ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                </div>
              </div>
            </div>
          );
        })}

        {loading && (
          <div className="tutor-bubble-row ai">
            <div className="avatar-col">
              <div className="tutor-avatar ai">🤖</div>
            </div>
            <div className="bubble-content-col">
              <div className="tutor-bubble ai loading-bubble">
                <div className="thinking-dots">
                  <span></span>
                  <span></span>
                  <span></span>
                </div>
                <span className="thinking-text">Formulating explanation...</span>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="tutor-input-container">
        {isListening && (
          <div className="listening-indicator">
            <AudioVisualizer isListening={true} size="medium" />
            <span>Listening to your voice... Speak now!</span>
          </div>
        )}

        <div className="tutor-input-row">
          <button
            type="button"
            className={`mic-btn ${isListening ? "active" : ""}`}
            onClick={toggleSpeechRecognition}
            title={isListening ? "Stop listening" : "Click to speak your question"}
          >
            {isListening ? "🔴" : "🎙️"}
          </button>

          <textarea
            className="textarea tutor-textarea"
            placeholder={isListening ? "Listening..." : "Ask a question or speak into mic..."}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            rows={1}
          />

          <button className="btn btn-primary send-btn" onClick={() => handleSend()} disabled={!input.trim() || loading}>
            Send
          </button>
        </div>
      </div>
    </div>
  );
}
