import React, { useState, useEffect } from "react";
import BrandLogo from "../components/BrandLogo";
import {
  getFeedback,
  saveFeedback,
  getPlaylists,
  addSongToPlaylist,
} from "../services/dataService";
import { recommendTracks, getExternalTrackUrl, GENRES, LANGUAGES } from "../services/musicService";

const EMOJI = {
  happy: "😊",
  sad: "😢",
  angry: "😠",
  neutral: "😐",
  fear: "😨",
  surprise: "😲",
  disgust: "🤢",
};

function isSameTrack(a, b) {
  if (!a || !b) return false;
  if (a.previewUrl && b.previewUrl) return a.previewUrl === b.previewUrl;
  return a.title === b.title && a.artist === b.artist;
}

function feedbackKey(title, artist, emotion) {
  return `${(title || "").trim().toLowerCase()}|${(artist || "").trim().toLowerCase()}|${(emotion || "unknown").trim().toLowerCase()}`;
}

function SongRow({
  song,
  index,
  emotion,
  initialFeedback,
  onFeedbackSaved,
  isActive,
  isPlaying,
  onPlayTrack,
  onOpenPlaylistPicker,
}) {
  const [feedback, setFeedback] = useState(
    initialFeedback !== undefined ? initialFeedback : null
  );

  useEffect(() => {
    setFeedback(initialFeedback !== undefined ? initialFeedback : null);
  }, [initialFeedback]);

  const submitFeedback = async (liked) => {
    setFeedback(liked);
    if (onFeedbackSaved) {
      onFeedbackSaved(song, emotion, liked);
    }
    try {
      await saveFeedback({
        songTitle: song.title,
        songArtist: song.artist,
        emotion: emotion || "unknown",
        liked,
      });
    } catch {}
  };

  const canPlay = Boolean(song.previewUrl);

  return (
    <div
      className={`song-row${isActive ? " song-row-active" : ""}`}
      onClick={() => onPlayTrack(song)}
    >
      <div className="song-num">
        {isActive && isPlaying ? "♫" : index + 1}
      </div>
      <div className="song-art">
        {song.albumArt ? (
          <img
            src={song.albumArt}
            alt={song.title}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              borderRadius: 4,
            }}
          />
        ) : (
          "🎵"
        )}
      </div>
      <div className="song-info">
        <div
          className="song-title"
          style={{ color: isActive ? "#1DB954" : undefined }}
        >
          {song.title}
        </div>
        <div className="song-artist">{song.artist}</div>
      </div>
      {song.album && <div className="song-album">{song.album}</div>}
      <div
        style={{
          display: "flex",
          gap: 6,
          alignItems: "center",
          flexShrink: 0,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={() => submitFeedback(true)}
          style={{
            background: "none",
            border: "none",
            fontSize: 16,
            cursor: "pointer",
            opacity: feedback === true ? 1 : 0.3,
          }}
          title="Like song"
        >
          👍
        </button>
        <button
          onClick={() => submitFeedback(false)}
          style={{
            background: "none",
            border: "none",
            fontSize: 16,
            cursor: "pointer",
            opacity: feedback === false ? 1 : 0.3,
          }}
          title="Dislike song (won't be recommended again)"
        >
          👎
        </button>
        <button
          onClick={() => onOpenPlaylistPicker(song)}
          style={{
            background: "none",
            border: "1px solid #282828",
            borderRadius: 500,
            color: "#B3B3B3",
            fontSize: 11,
            padding: "4px 8px",
            cursor: "pointer",
          }}
          title="Add to playlist"
        >
          +
        </button>
        {canPlay && (
          <button
            className="song-play-btn"
            onClick={() => onPlayTrack(song)}
            title={isActive && isPlaying ? "Pause preview" : "Play 30s preview"}
            aria-label={isActive && isPlaying ? "Pause preview" : "Play preview"}
          >
            {isActive && isPlaying ? "⏸" : "▶"}
          </button>
        )}
        {getExternalTrackUrl(song) && (
          <button
            className="song-ext-btn"
            onClick={() => window.open(getExternalTrackUrl(song), "_blank")}
            title="Open in YouTube Music"
            aria-label="Open in YouTube Music"
          >
            ↗
          </button>
        )}
      </div>
    </div>
  );
}

function Result({ result, navigate, currentTrack, isPlaying, onPlayTrack }) {
  const breakdown = result && result.breakdown ? result.breakdown : null;
  const legacy = result && result.emotion ? result : null;
  const [activeEmotion, setActiveEmotion] = useState(0);
  const [mode, setMode] = useState((result && result.mode) || "match");
  const [genre, setGenre] = useState((result && result.genre) || "all");
  const [language, setLanguage] = useState(
    (result && result.language) || localStorage.getItem("emotify_language") || "all"
  );
  const [customSongs, setCustomSongs] = useState({});
  const [loadingSongs, setLoadingSongs] = useState(false);
  const [feedbackMap, setFeedbackMap] = useState({});
  const [playlists, setPlaylists] = useState([]);
  const [showPlaylistPicker, setShowPlaylistPicker] = useState(null);

  useEffect(() => {
    getFeedback()
      .then((list) => {
        const map = {};
        for (const fb of list || []) {
          map[feedbackKey(fb.songTitle, fb.songArtist, fb.emotion)] = fb.liked;
        }
        setFeedbackMap(map);
      })
      .catch(() => {});
  }, []);

  const handleFeedbackSaved = (song, emotion, liked) => {
    setFeedbackMap((prev) => ({
      ...prev,
      [feedbackKey(song.title, song.artist, emotion)]: liked,
    }));
  };

  const fetchRecommendations = async (emotion, nextMode, nextGenre, nextLanguage) => {
    setLoadingSongs(true);
    try {
      const tracks = await recommendTracks(emotion, nextMode, nextGenre, nextLanguage);
      setCustomSongs((prev) => ({
        ...prev,
        [emotion]: tracks || [],
      }));
    } catch {
    } finally {
      setLoadingSongs(false);
    }
  };

  const loadPlaylists = async () => {
    try {
      const list = await getPlaylists();
      setPlaylists(list);
    } catch {}
  };

  const addToPlaylist = async (playlistId, song) => {
    try {
      await addSongToPlaylist(playlistId, song);
      setShowPlaylistPicker(null);
      alert("Added to playlist!");
    } catch {
      alert("Failed to add song");
    }
  };

  const openPlaylistPicker = (song) => {
    loadPlaylists();
    setShowPlaylistPicker(song);
  };

  const PlaylistPicker = () => (
    <div
      className="modal-backdrop"
      onClick={() => setShowPlaylistPicker(null)}
    >
      <div
        className="modal-sheet"
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 4 }}>
          Add to Playlist
        </div>
        <div style={{ fontSize: 13, color: "#535353", marginBottom: 16 }}>
          {showPlaylistPicker && showPlaylistPicker.title}
        </div>
        {playlists.length === 0 ? (
          <div style={{ color: "#535353", fontSize: 14, marginBottom: 16 }}>
            No playlists yet. Create one from the playlists screen.
          </div>
        ) : (
          playlists.map(function (p) {
            return (
              <div
                key={p.id}
                onClick={() => addToPlaylist(p.id, showPlaylistPicker)}
                style={{
                  padding: "12px 0",
                  borderBottom: "1px solid #282828",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                }}
              >
                <div
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 6,
                    background: "#282828",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 20,
                    overflow: "hidden",
                    flexShrink: 0,
                  }}
                >
                  {p.coverArt ? (
                    <img
                      src={p.coverArt}
                      alt={p.name}
                      style={{
                        width: "100%",
                        height: "100%",
                        objectFit: "cover",
                      }}
                    />
                  ) : (
                    "🎵"
                  )}
                </div>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 14 }}>{p.name}</div>
                  <div style={{ fontSize: 12, color: "#535353" }}>
                    {p.songCount} songs
                  </div>
                </div>
              </div>
            );
          })
        )}
        <button
          className="btn-secondary"
          style={{ marginTop: 16 }}
          onClick={() => setShowPlaylistPicker(null)}
        >
          Cancel
        </button>
      </div>
    </div>
  );

  const renderControls = (targetEmotion) => (
    <div className="rec-controls">
      <div className="mode-toggle" style={{ justifyContent: "flex-start" }}>
        <button
          type="button"
          className={`mode-pill${mode === "match" ? " mode-pill-active" : ""}`}
          onClick={() => {
            setMode("match");
            fetchRecommendations(targetEmotion, "match", genre, language);
          }}
        >
          🎯 Match
        </button>
        <button
          type="button"
          className={`mode-pill${mode === "uplift" ? " mode-pill-active" : ""}`}
          onClick={() => {
            setMode("uplift");
            fetchRecommendations(targetEmotion, "uplift", genre, language);
          }}
        >
          ☀️ Uplift
        </button>
        <button
          type="button"
          className="mode-pill"
          style={{ marginLeft: "auto" }}
          onClick={() => fetchRecommendations(targetEmotion, mode, genre, language)}
          title="Refresh tracks"
        >
          ↻ Refresh
        </button>
      </div>

      <div className="genre-chips">
        {GENRES.map((g) => (
          <button
            key={g.id}
            type="button"
            className={`genre-chip${genre === g.id ? " genre-chip-active" : ""}`}
            onClick={() => {
              setGenre(g.id);
              fetchRecommendations(targetEmotion, mode, g.id, language);
            }}
          >
            {g.label}
          </button>
        ))}
      </div>

      <div className="lang-row">
        <span className="lang-row-label">Language</span>
        <select
          className="lang-select"
          aria-label="Filter songs by language"
          value={language}
          onChange={(e) => {
            const nextLang = e.target.value;
            setLanguage(nextLang);
            localStorage.setItem("emotify_language", nextLang);
            fetchRecommendations(targetEmotion, mode, genre, nextLang);
          }}
        >
          {LANGUAGES.map((l) => (
            <option key={l.id} value={l.id}>
              🌐 {l.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );

  if (breakdown) {
    const current = breakdown[activeEmotion];
    const songs = customSongs[current.emotion] || current.songs || [];

    return (
      <div className="result-screen">
        <div className="topbar">
          <button className="back-btn" onClick={() => navigate("camera")}>
            ‹
          </button>
          <div className="topbar-logo">
            <BrandLogo size={24} />
            emo<span>tify</span>
          </div>
          <button className="icon-btn" onClick={() => navigate("history")}>
            ☰
          </button>
        </div>

        <div className="result-layout">
          <div className="result-sidebar">
            <div style={{ padding: "16px 24px 8px" }}>
              <div
                style={{
                  fontSize: 11,
                  color: "#535353",
                  marginBottom: 10,
                  fontWeight: 600,
                  letterSpacing: "1px",
                  textTransform: "uppercase",
                }}
              >
                Detected over 5 seconds
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {breakdown.map(function (item, i) {
                  const active = i === activeEmotion;
                  return (
                    <button
                      key={i}
                      onClick={() => {
                        setActiveEmotion(i);
                        if (
                          !customSongs[item.emotion] &&
                          (mode !== ((result && result.mode) || "match") ||
                            genre !== ((result && result.genre) || "all") ||
                            language !== ((result && result.language) || "all"))
                        ) {
                          fetchRecommendations(item.emotion, mode, genre, language);
                        }
                      }}
                      style={{
                        padding: "8px 14px",
                        borderRadius: 500,
                        border: active ? "2px solid #1DB954" : "2px solid #282828",
                        background: active ? "#1DB954" : "#1a1a1a",
                        color: active ? "#000" : "#fff",
                        fontWeight: 600,
                        fontSize: 13,
                        cursor: "pointer",
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                      }}
                    >
                      {EMOJI[item.emotion] || "🎵"} {item.emotion} {item.percentage}
                      %
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="emotion-hero">
              <div className="emotion-avatar">{EMOJI[current.emotion] || "🎵"}</div>
              <div style={{ flex: 1 }}>
                <div className="emotion-tag">
                  {mode === "uplift" ? "Uplift from" : "Matching"} emotion
                </div>
                <div className="emotion-name">{current.emotion}</div>
                <div className="emotion-conf-text">
                  {current.percentage}% of the time
                </div>
                <div className="confidence-bar">
                  <div
                    className="confidence-fill"
                    style={{ width: current.percentage + "%" }}
                  />
                </div>
              </div>
            </div>

            {renderControls(current.emotion)}
          </div>

          <div className="result-main">
            <div className="playlist-header">
              <div className="playlist-title">
                {mode === "uplift" ? "Uplifting tracks" : `Songs for ${current.emotion}`}
              </div>
              <div className="playlist-count">{songs.length} tracks</div>
            </div>

            <div className="song-list">
              {loadingSongs ? (
                <div className="loading-overlay">
                  <div className="spinner" />
                  <div className="loading-text">Curating tracks...</div>
                </div>
              ) : songs.length === 0 ? (
                <div className="empty-state">
                  <div className="empty-icon">🎵</div>
                  <div className="empty-title">No songs found</div>
                </div>
              ) : (
                songs.map(function (song, i) {
                  return (
                    <SongRow
                      key={`${current.emotion}-${i}-${song.title}`}
                      song={song}
                      index={i}
                      emotion={current.emotion}
                      initialFeedback={feedbackMap[feedbackKey(song.title, song.artist, current.emotion)]}
                      onFeedbackSaved={handleFeedbackSaved}
                      isActive={isSameTrack(currentTrack, song)}
                      isPlaying={isPlaying}
                      onPlayTrack={onPlayTrack}
                      onOpenPlaylistPicker={openPlaylistPicker}
                    />
                  );
                })
              )}
            </div>
          </div>
        </div>

        {showPlaylistPicker && <PlaylistPicker />}
      </div>
    );
  }

  // Legacy single emotion fallback
  const emotion = legacy ? legacy.emotion : "unknown";
  const confidence = legacy ? (legacy.confidence * 100).toFixed(1) : 0;
  const songs = customSongs[emotion] || (legacy ? legacy.songs || [] : []);

  return (
    <div className="result-screen">
      <div className="topbar">
        <button className="back-btn" onClick={() => navigate("camera")}>
          ‹
        </button>
        <div className="topbar-logo">
          <BrandLogo size={24} />
          emo<span>tify</span>
        </div>
        <button className="icon-btn" onClick={() => navigate("history")}>
          ☰
        </button>
      </div>

      <div className="result-layout">
        <div className="result-sidebar">
          <div className="emotion-hero">
            <div className="emotion-avatar">{EMOJI[emotion] || "🎵"}</div>
            <div style={{ flex: 1 }}>
              <div className="emotion-tag">Detected emotion</div>
              <div className="emotion-name">{emotion}</div>
              <div className="emotion-conf-text">{confidence}% confidence</div>
              <div className="confidence-bar">
                <div
                  className="confidence-fill"
                  style={{ width: confidence + "%" }}
                />
              </div>
            </div>
          </div>

          {renderControls(emotion)}
        </div>

        <div className="result-main">
          <div className="playlist-header">
            <div className="playlist-title">Songs for you</div>
            <div className="playlist-count">{songs.length} tracks</div>
          </div>

          <div className="song-list">
            {loadingSongs ? (
              <div className="loading-overlay">
                <div className="spinner" />
                <div className="loading-text">Curating tracks...</div>
              </div>
            ) : songs.length === 0 ? (
              <div className="empty-state">
                <div className="empty-icon">🎵</div>
                <div className="empty-title">No songs found</div>
              </div>
            ) : (
              songs.map(function (song, i) {
                return (
                  <SongRow
                    key={`${emotion}-${i}-${song.title}`}
                    song={song}
                    index={i}
                    emotion={emotion}
                    initialFeedback={feedbackMap[feedbackKey(song.title, song.artist, emotion)]}
                    onFeedbackSaved={handleFeedbackSaved}
                    isActive={isSameTrack(currentTrack, song)}
                    isPlaying={isPlaying}
                    onPlayTrack={onPlayTrack}
                    onOpenPlaylistPicker={openPlaylistPicker}
                  />
                );
              })
            )}
          </div>
        </div>
      </div>

      {showPlaylistPicker && <PlaylistPicker />}
    </div>
  );
}

export default Result;
