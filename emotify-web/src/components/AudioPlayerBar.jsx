import React from "react";
import { getExternalTrackUrl } from "../services/musicService";

function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs < 10 ? "0" : ""}${secs}`;
}

function AudioPlayerBar({
  track,
  isPlaying,
  currentTime,
  duration,
  error,
  onTogglePlay,
  onSeek,
  onClose,
}) {
  if (!track) return null;

  const externalUrl = getExternalTrackUrl(track);
  const pct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div className="player-bar">
      <div
        className="player-progress-track"
        onClick={(e) => {
          if (!duration || !onSeek) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
          onSeek(ratio * duration);
        }}
      >
        <div className="player-progress-fill" style={{ width: `${pct}%` }} />
      </div>

      <div className="player-content">
        <div className="player-art">
          {track.albumArt ? (
            <img src={track.albumArt} alt={track.title} />
          ) : (
            "🎵"
          )}
        </div>

        <div className="player-info">
          <div className="player-title">{track.title}</div>
          <div className="player-meta" style={error ? { color: "#ff6b6b" } : undefined}>
            {error || `${track.artist} · ${formatTime(currentTime)} / ${formatTime(duration || 30)}`}
          </div>
        </div>

        <div className="player-controls">
          <button
            className="player-play-btn"
            onClick={onTogglePlay}
            aria-label={isPlaying ? "Pause preview" : "Play preview"}
          >
            {isPlaying ? "⏸" : "▶"}
          </button>
          {externalUrl && (
            <button
              className="player-ext-btn"
              onClick={() => window.open(externalUrl, "_blank")}
              title="Open in YouTube Music"
              aria-label="Open in YouTube Music"
            >
              ↗
            </button>
          )}
          <button
            className="player-close-btn"
            onClick={onClose}
            title="Close player"
            aria-label="Close player"
          >
            ✕
          </button>
        </div>
      </div>
    </div>
  );
}

export default AudioPlayerBar;
