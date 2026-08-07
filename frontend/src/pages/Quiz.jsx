import React, { useState, useEffect } from "react";
import { useLocation } from "react-router-dom";
import Card from "../components/Card";
import {
  getDocuments,
  getQuizzes,
  getQuizzesAsync,
  saveQuiz,
  saveQuizResult,
  getQuizResults,
} from "../services/storage";
import { generateQuiz } from "../services/api";
import AudioPlayerButton from "../components/AudioPlayerButton";
import VoiceSettingsBar from "../components/VoiceSettingsBar";
import "./Quiz.css";

export default function Quiz() {
  const location = useLocation();
  const [documents] = useState(getDocuments());
  const [selectedDocId, setSelectedDocId] = useState(location.state?.docId || (documents[0]?.id ?? ""));
  const [generating, setGenerating] = useState(false);
  const [quiz, setQuiz] = useState(null);
  const [answers, setAnswers] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [pastResults, setPastResults] = useState(getQuizResults());

  useEffect(() => {
    getQuizzesAsync().then(() => {
      setPastResults(getQuizResults());
    });
  }, []);

  async function handleGenerate() {
    const doc = documents.find((d) => d.id === selectedDocId);
    if (!doc) return;
    setGenerating(true);
    try {
      const questions = await generateQuiz(doc.text);
      const newQuiz = saveQuiz({ title: doc.name, docId: doc.id, questions });
      setQuiz(newQuiz);
      setAnswers({});
      setSubmitted(false);
    } catch (err) {
      console.error(err);
      alert("Quiz generation failed. Check that the backend is running.");
    } finally {
      setGenerating(false);
    }
  }

  function selectAnswer(qIndex, optIndex) {
    if (submitted) return;
    setAnswers((prev) => ({ ...prev, [qIndex]: optIndex }));
  }

  function handleSubmit() {
    const score = quiz.questions.reduce(
      (sum, q, i) => sum + (answers[i] === q.correctIndex ? 1 : 0),
      0
    );
    saveQuizResult({ title: quiz.title, score, total: quiz.questions.length });
    setSubmitted(true);
    setPastResults(getQuizResults());
  }

  const allAnswered = quiz && quiz.questions.every((_, i) => answers[i] !== undefined);
  const score = quiz ? quiz.questions.reduce((sum, q, i) => sum + (answers[i] === q.correctIndex ? 1 : 0), 0) : 0;

  if (quiz) {
    return (
      <div>
        <button className="btn btn-ghost" style={{ marginBottom: 16 }} onClick={() => setQuiz(null)}>
          ← Back
        </button>
        <div className="page-header">
          <h1>{quiz.title}</h1>
          {submitted && (
            <p className="quiz-score-line">
              You scored <span className="mono-stat highlight">{score}/{quiz.questions.length}</span> ({Math.round((score / quiz.questions.length) * 100)}%)
            </p>
          )}
        </div>

        <VoiceSettingsBar />

        <div className="quiz-list">
          {quiz.questions.map((q, i) => {
            const userAnswer = answers[i];
            return (
              <Card key={i} className="quiz-q-card">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, marginBottom: 12 }}>
                  <div className="quiz-q-text">{i + 1}. {q.question}</div>
                  <AudioPlayerButton text={q.question} id={`quiz-q-${i}`} label="Listen" size="small" />
                </div>

                <div className="quiz-options">
                  {q.options.map((opt, oi) => {
                    let cls = "quiz-option";
                    if (userAnswer === oi) cls += " selected";
                    if (submitted) {
                      if (oi === q.correctIndex) cls += " correct";
                      else if (userAnswer === oi) cls += " incorrect";
                    }
                    return (
                      <div key={oi} className={cls} onClick={() => selectAnswer(i, oi)}>
                        {opt}
                      </div>
                    );
                  })}
                </div>
                {submitted && q.explanation && (
                  <div className="quiz-explanation">
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                      <strong>Explanation:</strong>
                      <AudioPlayerButton text={q.explanation} id={`quiz-exp-${i}`} label="Listen Explanation" size="small" />
                    </div>
                    <div>{q.explanation}</div>
                  </div>
                )}
              </Card>
            );
          })}
        </div>

        {!submitted && (
          <button className="btn btn-primary" style={{ marginTop: 12 }} onClick={handleSubmit} disabled={!allAnswered}>
            Submit quiz
          </button>
        )}
      </div>
    );
  }

  return (
    <div>
      <div className="page-header">
        <h1><span className="highlight">Practice Quiz & Voice</span></h1>
        <p>Test yourself with AI-generated questions synced with Cloud Firestore.</p>
      </div>

      <VoiceSettingsBar />

      <Card style={{ marginBottom: 24 }}>
        <h3 style={{ marginBottom: 14 }}>Generate a new quiz</h3>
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
              {generating ? <div className="spinner" /> : "⚡ Generate Quiz"}
            </button>
          </div>
        )}
      </Card>

      {pastResults.length > 0 && (
        <Card>
          <h3 style={{ marginBottom: 14 }}>Past Quiz Results</h3>
          <div className="results-list">
            {pastResults.slice(0, 8).map((r, i) => (
              <div className="result-row" key={r.id || i}>
                <span>{r.title}</span>
                <span className="mono-stat">{r.score}/{r.total} ({Math.round((r.score / r.total) * 100)}%)</span>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
