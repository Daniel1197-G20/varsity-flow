import React from "react";
import "./AudioVisualizer.css";

export default function AudioVisualizer({ isPlaying = false, isListening = false, size = "medium" }) {
  if (!isPlaying && !isListening) return null;

  const barCount = size === "small" ? 4 : size === "large" ? 8 : 6;
  const bars = Array.from({ length: barCount }, (_, i) => i);

  return (
    <div className={`audio-visualizer ${size} ${isListening ? "listening" : "playing"}`} title={isListening ? "Listening to your voice..." : "Playing AI voice output..."}>
      {bars.map((b) => (
        <span
          key={b}
          className="audio-bar"
          style={{
            animationDelay: `${(b * 0.15).toFixed(2)}s`,
            animationDuration: isListening ? "0.6s" : "0.8s",
          }}
        />
      ))}
    </div>
  );
}
