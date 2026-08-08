import React, { useState, useEffect } from "react";
import { voiceEngine } from "../services/voice";
import AudioVisualizer from "./AudioVisualizer";
import "./VoiceSettingsBar.css";

export default function VoiceSettingsBar({ compact = false }) {
  const [voiceState, setVoiceState] = useState(() => ({
    voices: voiceEngine.getVoices(),
    selectedVoice: voiceEngine.selectedVoice,
    rate: voiceEngine.rate,
    pitch: voiceEngine.pitch,
    autoPlay: voiceEngine.autoPlay,
    currentlySpeakingId: voiceEngine.currentlySpeakingId,
    isSpeaking: voiceEngine.synth?.speaking,
  }));

  const [expanded, setExpanded] = useState(!compact);

  useEffect(() => {
    const unsubscribe = voiceEngine.subscribe((state) => {
      setVoiceState(state);
    });
    return unsubscribe;
  }, []);

  const voices = voiceState.voices;
  const isSpeaking = voiceState.currentlySpeakingId !== null;

  return (
    <div className={`voice-settings-bar ${compact ? "compact" : ""}`}>
      <div className="voice-bar-main">
        <div className="voice-badge">
          <span className="voice-icon">🎙️</span>
          <span className="voice-title">Audio AI Engine</span>
          {isSpeaking && <AudioVisualizer isPlaying={true} size="small" />}
        </div>

        <div className="voice-controls-inline">
          {/* Voice selector */}
          {voices.length > 0 ? (
            <select
              className="voice-select"
              value={voiceState.selectedVoice?.name || ""}
              onChange={(e) => voiceEngine.setVoice(e.target.value)}
              title="Select AI Accent / Voice"
            >
              {voices.map((v) => (
                <option key={v.name} value={v.name}>
                  {v.name} ({v.lang})
                </option>
              ))}
            </select>
          ) : (
            <span className="voice-loading">Loading browser voices...</span>
          )}

          {/* Speed Selector */}
          <div className="speed-pills" title="Playback Speed">
            {[0.8, 1.0, 1.25, 1.5].map((speed) => (
              <button
                key={speed}
                type="button"
                className={`speed-btn ${voiceState.rate === speed ? "active" : ""}`}
                onClick={() => voiceEngine.setRate(speed)}
              >
                {speed}x
              </button>
            ))}
          </div>

          {/* Auto play toggle */}
          <label className="autoplay-toggle" title="Automatically speak AI responses aloud">
            <input
              type="checkbox"
              checked={voiceState.autoPlay}
              onChange={(e) => voiceEngine.setAutoPlay(e.target.checked)}
            />
            <span className="toggle-slider"></span>
            <span className="toggle-label">Auto-read AI</span>
          </label>

          {/* Stop Button if speaking */}
          {isSpeaking && (
            <button
              type="button"
              className="stop-speech-btn"
              onClick={() => voiceEngine.stop()}
              title="Stop speaking"
            >
              🛑 Stop Voice
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
