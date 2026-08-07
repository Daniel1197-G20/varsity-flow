import React, { useState, useEffect } from "react";
import Card from "../components/Card";
import { getPlanner, logStudyTime, setDailyGoal, getStreak } from "../services/storage";
import VoiceSettingsBar from "../components/VoiceSettingsBar";
import "./Planner.css";

function getLast7Days() {
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400000);
    days.push(d.toISOString().slice(0, 10));
  }
  return days;
}

export default function Planner() {
  const [planner, setPlanner] = useState(getPlanner());
  const [streak, setStreak] = useState(getStreak());
  const [minutesInput, setMinutesInput] = useState(25);
  const [goalInput, setGoalInput] = useState(planner.dailyGoalMinutes || 90);

  useEffect(() => {
    setPlanner(getPlanner());
    setStreak(getStreak());
  }, []);

  function handleLog() {
    const updated = logStudyTime(Number(minutesInput));
    setPlanner(updated);
    setStreak(getStreak());
  }

  function handleGoalSave() {
    setDailyGoal(Number(goalInput));
    setPlanner(getPlanner());
  }

  const days = getLast7Days();
  const maxMinutes = Math.max(planner.dailyGoalMinutes || 90, ...days.map((d) => planner.sessions?.find((s) => s.date === d)?.minutes || 0));

  return (
    <div>
      <div className="page-header">
        <h1><span className="highlight">Study Planner & Goal Tracker</span></h1>
        <p>Set daily targets, track study sessions, and keep your streak synced with Cloud Firestore.</p>
      </div>

      <VoiceSettingsBar />

      <div className="planner-grid">
        <Card>
          <h3 style={{ marginBottom: 4 }}>Current streak</h3>
          <div className="streak-display">
            <span className="streak-flame-lg">🔥</span>
            <span className="mono-stat streak-num">{streak.count}</span>
            <span style={{ color: "var(--ink-soft)", fontSize: 14 }}>day{streak.count !== 1 ? "s" : ""}</span>
          </div>
          <p style={{ fontSize: 13, color: "var(--ink-soft)" }}>Log study time daily to keep your momentum going.</p>
        </Card>

        <Card>
          <h3 style={{ marginBottom: 12 }}>Daily target goal</h3>
          <div className="goal-input-row">
            <input
              type="number"
              className="input"
              value={goalInput}
              min={10}
              step={5}
              onChange={(e) => setGoalInput(e.target.value)}
            />
            <span style={{ color: "var(--ink-soft)", fontSize: 14 }}>minutes / day</span>
          </div>
          <button className="btn btn-ghost" style={{ marginTop: 12 }} onClick={handleGoalSave}>Save goal target</button>
        </Card>
      </div>

      <Card style={{ marginTop: 14, marginBottom: 20 }}>
        <h3 style={{ marginBottom: 12 }}>Log a study session</h3>
        <div className="log-row">
          <input
            type="number"
            className="input"
            value={minutesInput}
            min={5}
            step={5}
            onChange={(e) => setMinutesInput(e.target.value)}
          />
          <span style={{ color: "var(--ink-soft)", fontSize: 14 }}>minutes</span>
          <button className="btn btn-marigold" onClick={handleLog}>+ Log session time</button>
        </div>
      </Card>

      <Card>
        <h3 style={{ marginBottom: 16 }}>Last 7 days progress</h3>
        <div className="week-chart">
          {days.map((date) => {
            const session = planner.sessions?.find((s) => s.date === date);
            const minutes = session ? session.minutes : 0;
            const pct = maxMinutes > 0 ? (minutes / maxMinutes) * 100 : 0;
            const dayLabel = new Date(date + "T00:00:00").toLocaleDateString(undefined, { weekday: "short" });
            const metGoal = minutes >= (planner.dailyGoalMinutes || 90);
            return (
              <div className="week-col" key={date}>
                <div className="week-bar-track">
                  <div className={`week-bar-fill ${metGoal ? "goal-met" : ""}`} style={{ height: `${Math.max(pct, minutes > 0 ? 6 : 0)}%` }} />
                </div>
                <div className="week-minutes">{minutes}m</div>
                <div className="week-day">{dayLabel}</div>
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
