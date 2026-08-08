import React, { useState, useEffect } from "react";
import { useLocation } from "react-router-dom";
import Card from "../components/Card";
import {
  getDocuments,
  getQuizzes,
  getQuizzesAsync,
  saveQuiz,
  saveQuizResult,
} from "../services/storage";
import { generateQuiz } from "../services/api";
import AudioPlayerButton from "../components/AudioPlayerButton";
import VoiceSettingsBar from "../components/VoiceSettingsBar";
import { useToast } from "../context/ToastContext";
import "./Quiz.css";

export default function Quiz() {
  const location = useLocation();
  const { addToast } = useToast();

  const [documents] = useState(getDocuments());
  const [quizzes, setQuizzes] = useState(getQuizzes());
  const [selectedDocId, setSelectedDocId] = useState(location.state?.docId || "");
  const [generating, setGenerating] = useState(false);

  // Active quiz state
  const [activeQuiz, setActiveQuiz] = useState(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [userAnswers, setUserAnswers] = useState({});
  const [showExplanation, setShowExplanation] = useState(false);
  const [isCompleted, setIsCompleted] = useState(false);

  useEffect(() => {
    getQuizzesAsync().then((fetched) => {
      if (fetched) setQuizzes(fetched);
    });
  }, []);

  async function handleGenerateQuiz() {
    if (!selectedDocId) {
      addToast("Please select a document first.", "info");
      return;
    }
    const doc = documents.find((d) => d.id === selectedDocId);
    if (!doc || !doc.text) return;

    setGenerating(true);
    try {
      const questions = await generateQuiz(doc.text, 8);
      const newQuiz = saveQuiz({
        title: `Quiz: ${doc.name}`,
        docId: doc.id,
        questions,
      });
      setQuizzes(getQuizzes());
      startQuiz(newQuiz);
      addToast(`Generated ${questions.length} quiz questions!`, "success");
    } catch (err) {
      console.error(err);
      addToast("Quiz generation failed. Verify that backend is running.", "error");
    } finally {
      setGenerating(false);
    }
  }

  function startQuiz(quiz) {
    setActiveQuiz(quiz);
    setCurrentIdx(0);
    setUserAnswers({});
    setShowExplanation(false);
    setIsCompleted(false);
  }

  function handleSelectOption(optionIdx) {
    if (userAnswers[currentIdx] !== undefined) return; // already answered
    setUserAnswers((prev) => ({ ...prev, [currentIdx]: optionIdx }));
    setShowExplanation(true);
  }

  function handleNextQuestion() {
    setShowExplanation(false);
    if (currentIdx < activeQuiz.questions.length - 1) {
      setCurrentIdx((i) => i + 1);
    } else {
      // Complete quiz
      setIsCompleted(true);
      const correctCount = activeQuiz.questions.reduce((sum, q, idx) => {
        return sum + (userAnswers[idx] === q.correctIndex ? 1 : 0);
      }, 0);

      saveQuizResult({
        quizId: activeQuiz.id,
        title: activeQuiz.title,
        score: correctCount,
        total: activeQuiz.questions.length,
      });

      addToast(`Completed quiz with score ${correctCount}/${activeQuiz.questions.length}!`, "success");
    }
  }

  const currentQ = activeQuiz?.questions[currentIdx];
  const selectedOption = userAnswers[currentIdx];

  return (
    <div>
      <div className="page-header">
        <h1>Practice <span className="highlight">Quizzes</span></h1>
        <p>Test your knowledge with multiple-choice questions and instant AI feedback.</p>
      </div>

      <VoiceSettingsBar />

      {documents.length > 0 && (
        <Card style={{ marginBottom: 24 }}>
          <h3 style={{ marginBottom: 12, fontSize: 16 }}>Generate Quiz from Document</h3>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
            <select
              className="input"
              style={{ flex: 1, minWidth: 220 }}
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
              className="btn btn-primary"
              onClick={handleGenerateQuiz}
              disabled={generating || !selectedDocId}
            >
              {generating ? <div className="spinner" /> : "📝 Generate Quiz"}
            </button>
          </div>
        </Card>
      )}

      {/* Active Quiz View */}
      {activeQuiz && !isCompleted && currentQ ? (
        <Card style={{ marginBottom: 32 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
            <span className="badge badge-emerald">Question {currentIdx + 1} of {activeQuiz.questions.length}</span>
            <button className="btn btn-ghost btn-sm" onClick={() => setActiveQuiz(null)}>
              ✕ Exit Quiz
            </button>
          </div>

          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 16, marginBottom: 20 }}>
            <h2 style={{ fontSize: 20, lineHeight: 1.4 }}>{currentQ.question}</h2>
            <AudioPlayerButton text={currentQ.question} id={`quiz-q-${currentIdx}`} label="Listen" size="small" />
          </div>

          <div className="quiz-options">
            {currentQ.options.map((opt, idx) => {
              const isSelected = selectedOption === idx;
              const isCorrect = currentQ.correctIndex === idx;
              const answered = selectedOption !== undefined;

              let btnClass = "option-button";
              if (answered) {
                if (isCorrect) btnClass += " correct";
                else if (isSelected) btnClass += " incorrect";
              } else if (isSelected) {
                btnClass += " selected";
              }

              return (
                <button
                  key={idx}
                  type="button"
                  className={btnClass}
                  onClick={() => handleSelectOption(idx)}
                  disabled={answered}
                >
                  <span className="option-index">{String.fromCharCode(65 + idx)}</span>
                  <span>{opt}</span>
                </button>
              );
            })}
          </div>

          {showExplanation && (
            <div className="explanation-box">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                <strong>{selectedOption === currentQ.correctIndex ? "✅ Correct!" : "❌ Incorrect"}</strong>
                <AudioPlayerButton text={currentQ.explanation} id={`quiz-exp-${currentIdx}`} label="Listen to Explanation" size="small" />
              </div>
              <p>{currentQ.explanation}</p>
            </div>
          )}

          {selectedOption !== undefined && (
            <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 20 }}>
              <button className="btn btn-primary" onClick={handleNextQuestion}>
                {currentIdx < activeQuiz.questions.length - 1 ? "Next Question →" : "Finish Quiz →"}
              </button>
            </div>
          )}
        </Card>
      ) : null}

      {/* Quiz Completion Banner */}
      {activeQuiz && isCompleted ? (
        <Card style={{ marginBottom: 32 }}>
          <div className="quiz-score-banner">
            <span className="badge badge-emerald">Quiz Completed</span>
            <div className="score-number">
              {activeQuiz.questions.reduce((sum, q, idx) => sum + (userAnswers[idx] === q.correctIndex ? 1 : 0), 0)} / {activeQuiz.questions.length}
            </div>
            <p style={{ color: "var(--text-secondary)", marginBottom: 20 }}>
              Great job practicing active recall! Keep reviewing your flashcards to solidify these concepts.
            </p>
            <div style={{ display: "flex", gap: 12, justifyContent: "center" }}>
              <button className="btn btn-secondary" onClick={() => startQuiz(activeQuiz)}>
                🔄 Retake Quiz
              </button>
              <button className="btn btn-primary" onClick={() => setActiveQuiz(null)}>
                Back to Quizzes
              </button>
            </div>
          </div>
        </Card>
      ) : null}

      {/* Available Quizzes */}
      <div>
        <h3 style={{ marginBottom: 14 }}>Your Saved Quizzes ({quizzes.length})</h3>
        {quizzes.length === 0 ? (
          <Card>
            <div className="empty-state">
              <div className="empty-icon">📝</div>
              <h3>No Quizzes Created Yet</h3>
              <p>Select a document above to generate a practice multiple-choice quiz using AI.</p>
            </div>
          </Card>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 16 }}>
            {quizzes.map((quiz) => (
              <Card key={quiz.id} className="card-interactive" onClick={() => startQuiz(quiz)}>
                <span className="badge badge-indigo" style={{ marginBottom: 8 }}>
                  {quiz.questions?.length || 0} Questions
                </span>
                <h4 style={{ fontSize: 16, marginBottom: 6 }}>{quiz.title}</h4>
                <div style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>
                  Created {new Date(quiz.createdAt).toLocaleDateString()}
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
