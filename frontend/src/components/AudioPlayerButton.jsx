import React, { useState, useEffect } from "react";
import { voiceEngine } from "../services/voice";
import AudioVisualizer from "./AudioVisualizer";
import "./AudioPlayerButton.css";

export default function AudioPlayerButton({ text, id, label = "Listen", size = "normal", className = "" }) {
  const [voiceState, setVoiceState] = useState(() => ({
    currentlySpeakingId: voiceEngine.currentlySpeakingId,
    isSpeaking: voiceEngine.synth?.speaking,
  }));

  useEffect(() => {
    const unsubscribe = voiceEngine.subscribe((state) => {
      setVoiceState(state);
    });
    return unsubscribe;
  }, []);

  const isCurrent = voiceState.currentlySpeakingId === id;

  function handleToggle(e) {
    e.stopPropagation();
    if (isCurrent) {
      voiceEngine.stop();
    } else {
      voiceEngine.speak(text, id);
    }
  }

  return (
    <button
      type="button"
      className={`audio-player-btn ${size} ${isCurrent ? "playing" : ""} ${className}`}
      onClick={handleToggle}
      title={isCurrent ? "Stop speech" : "Read text out loud with AI voice"}
    >
      {isCurrent ? (
        <>
          <AudioVisualizer isPlaying={true} size={size === "small" ? "small" : "medium"} />
          <span className="audio-btn-label">Stop Voice</span>
        </>
      ) : (
        <>
          <span className="audio-btn-icon">🔊</span>
          <span className="audio-btn-label">{label}</span>
        </>
      )}
    </button>
  );
}
