import React, { useState } from "react";
import Card from "../components/Card";
import { getPlanner, getStreak, logStudyTime, setDailyGoal } from "../services/storage";
import VoiceSettingsBar from "../components/VoiceSettingsBar";
import { useToast } from "../context/ToastContext";
import "./Planner.css";

export default function Planner() {
  const { addToast } = useToast();

  const [planner, setPlannerState] = useState(getPlanner());
  const [streak, setStreakState] = useState(getStreak());
  const [minutesInput, setMinutesInput] = useState(30);
  const [goalInput, setGoalInput] = useState(planner.dailyGoalMinutes || 90);

  function handleLogTime(mins) {
    const amount = mins || parseInt(minutesInput, 10);
    if (!amount || amount <= 0) return;
    const updated = logStudyTime(amount);
    setPlannerState({ ...updated });
    setStreakState(getStreak());
    addToast(`Logged ${amount} minutes of study time!`, "success");
  }

  function handleSaveGoal(e) {
    e.preventDefault();
    const g = parseInt(goalInput, 10);
    if (!g || g <= 0) return;
    setDailyGoal(g);
    setPlannerState(getPlanner());
    addToast(`Updated daily goal to ${g} minutes!`, "info");
  }

  // Get last 7 days chart data
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const dateStr = d.toISOString().slice(0, 10);
    const session = planner.sessions?.find((s) => s.date === dateStr);
    const mins = session ? session.minutes : 0;
    const dayName = d.toLocaleDateString("en-US", { weekday: "short" });
    days.push({ date: dateStr, dayName, mins });
  }

  const maxMins = Math.max(...days.map((d) => d.mins), planner.dailyGoalMinutes || 90, 60);

  return (
    <div>
      <div className="page-header">
        <h1>Study <span className="highlight">Planner & Streaks</span></h1>
        <p>Set daily study targets, log your active recall sessions, and keep your streak alive.</p>
      </div>

      <VoiceSettingsBar />

      <div className="planner-grid">
        {/* Streak Counter Card */}
        <Card>
          <span className="badge badge-amber">Consistency Tracking</span>
          <h3 style={{ fontSize: 18, marginTop: 6 }}>Current Streak</h3>
          <div className="streak-display">
            <span className="streak-flame-lg">🔥</span>
            <span className="mono-stat streak-num">{streak.count}</span>
            <span style={{ color: "var(--text-secondary)", fontWeight: 600 }}>days active</span>
          </div>
          <p style={{ color: "var(--text-secondary)", fontSize: 13.5 }}>
            Log at least 1 session today to extend your study streak!
          </p>
        </Card>

        {/* Daily Goal Settings Card */}
        <Card>
          <span className="badge badge-indigo">Daily Target</span>
          <h3 style={{ fontSize: 18, marginTop: 6 }}>Set Target Minutes</h3>
          <form onSubmit={handleSaveGoal} style={{ marginTop: 14 }}>
            <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
              <input
                type="number"
                className="input"
                style={{ maxWidth: 120 }}
                value={goalInput}
                onChange={(e) => setGoalInput(e.target.value)}
                min="10"
                max="720"
              />
              <button type="submit" className="btn btn-primary">
                Save Goal
              </button>
            </div>
            <p style={{ color: "var(--text-muted)", fontSize: 12.5, marginTop: 8 }}>
              Recommended: 60 - 120 minutes per day for active retention.
            </p>
          </form>
        </Card>
      </div>

      {/* Log Study Session Card */}
      <Card style={{ marginBottom: 24 }}>
        <h3 style={{ marginBottom: 12 }}>Log Study Session</h3>
        <p style={{ color: "var(--text-secondary)", fontSize: 14, marginBottom: 16 }}>
          Track time spent reading lecture notes, taking quizzes, or chatting with the AI voice tutor.
        </p>

        <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <input
            type="number"
            className="input"
            style={{ maxWidth: 120 }}
            value={minutesInput}
            onChange={(e) => setMinutesInput(e.target.value)}
            placeholder="Minutes"
            min="1"
          />
          <button className="btn btn-emerald" style={{ background: "var(--accent-emerald)", color: "#fff" }} onClick={() => handleLogTime()}>
            + Log {minutesInput} Minutes
          </button>
        </div>

        <div className="quick-log-chips">
          <span style={{ fontSize: 13, color: "var(--text-muted)", alignSelf: "center", marginRight: 4 }}>Quick Add:</span>
          {[15, 30, 45, 60, 90].map((mins) => (
            <button key={mins} className="btn btn-ghost btn-sm" onClick={() => handleLogTime(mins)}>
              +{mins}m
            </button>
          ))}
        </div>
      </Card>

      {/* Weekly Activity Bar Chart */}
      <Card>
        <h3 style={{ marginBottom: 16 }}>7-Day Study Session Activity</h3>
        <div className="week-chart">
          {days.map((d, i) => {
            const heightPct = Math.round((d.mins / maxMins) * 100);
            const isGoalMet = d.mins >= (planner.dailyGoalMinutes || 90);
            return (
              <div key={i} className="week-col">
                <div className="week-bar-track">
                  <div
                    className={`week-bar-fill ${isGoalMet ? "goal-met" : ""}`}
                    style={{ height: `${heightPct}%` }}
                    title={`${d.dayName}: ${d.mins} mins`}
                  />
                </div>
                <div className="week-minutes">{d.mins}m</div>
                <div className="week-day">{d.dayName}</div>
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
