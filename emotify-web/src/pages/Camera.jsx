import React, { useRef, useEffect, useState } from "react";
import * as faceapi from "@vladmandic/face-api/dist/face-api.js";
import BrandLogo from "../components/BrandLogo";
import { analyzeFrames, preloadEmotionModel } from "../services/emotionDetector";
import { recommendTracks, LANGUAGES } from "../services/musicService";
import {
  saveEmotionScan,
  getPreferences,
  saveLocalPreferences,
  getLastResult,
} from "../services/dataService";

function Camera({ navigate, logout, theme = "dark", onToggleTheme }) {
  const videoRef = useRef(null);
  const overlayRef = useRef(null);
  const modelsLoadedRef = useRef(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [modelsLoaded, setModelsLoaded] = useState(false);
  const [aiReady, setAiReady] = useState(false);
  const [aiError, setAiError] = useState("");
  const [scanning, setScanning] = useState(false);
  const [countdown, setCountdown] = useState(null);
  const [faceDetected, setFaceDetected] = useState(false);
  const [mode, setMode] = useState(() => getPreferences().mode);
  const [language, setLanguage] = useState(() => getPreferences().language);
  const [lastResult] = useState(() => getLastResult());
  const detectionInterval = useRef(null);

  useEffect(() => {
    loadModels();
    return () => stopCamera();
  }, []);

  const loadModels = async () => {
    const base = process.env.PUBLIC_URL || "";
    try {
      await faceapi.nets.tinyFaceDetector.loadFromUri(`${base}/models`);
      modelsLoadedRef.current = true;
      setModelsLoaded(true);
    } catch (err) {
      console.warn("Face detector failed to load, using full-frame fallback:", err);
      modelsLoadedRef.current = false;
      setModelsLoaded(true);
    }
    preloadEmotionModel()
      .then(() => {
        setAiError("");
        setAiReady(true);
      })
      .catch((err) => {
        console.error("Emotion ONNX load error:", err);
        setAiError(err?.message || "Failed to load emotion model");
        setAiReady(false);
      });
    startCamera();
  };

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: 640, height: 480 },
        audio: false,
      });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.onloadedmetadata = () => {
          setCameraReady(true);
          startFaceTracking();
        };
      }
    } catch {
      alert("Camera access denied. Please enable camera permission.");
    }
  };

  const stopCamera = () => {
    if (detectionInterval.current) clearInterval(detectionInterval.current);
    if (videoRef.current && videoRef.current.srcObject) {
      videoRef.current.srcObject.getTracks().forEach((t) => t.stop());
    }
  };

  const startFaceTracking = () => {
    if (detectionInterval.current) clearInterval(detectionInterval.current);
    detectionInterval.current = setInterval(async () => {
      if (!videoRef.current || !modelsLoadedRef.current) return;
      try {
        const detection = await faceapi.detectSingleFace(
          videoRef.current,
          new faceapi.TinyFaceDetectorOptions({
            inputSize: 224,
            scoreThreshold: 0.4,
          }),
        );
        setFaceDetected(!!detection);
        if (overlayRef.current && videoRef.current) {
          const overlay = overlayRef.current;
          overlay.width = videoRef.current.videoWidth;
          overlay.height = videoRef.current.videoHeight;
          const ctx = overlay.getContext("2d");
          ctx.clearRect(0, 0, overlay.width, overlay.height);
          if (detection) {
            const box = detection.box;
            ctx.strokeStyle = "#1DB954";
            ctx.lineWidth = 2;
            ctx.strokeRect(box.x, box.y, box.width, box.height);
          }
        }
      } catch { }
    }, 300);
  };

  const captureFrameCanvas = async () => {
    const video = videoRef.current;
    const frameCanvas = document.createElement("canvas");
    let faceFound = false;

    if (modelsLoadedRef.current) {
      const detection = await faceapi.detectSingleFace(
        video,
        new faceapi.TinyFaceDetectorOptions({
          inputSize: 224,
          scoreThreshold: 0.4,
        }),
      );
      if (detection) {
        faceFound = true;
        const box = detection.box;
        const padX = Math.round(box.width * 0.12);
        const padY = Math.round(box.height * 0.12);
        const x = Math.max(0, box.x - padX);
        const y = Math.max(0, box.y - padY);
        const w = Math.min(video.videoWidth - x, box.width + padX * 2);
        const h = Math.min(video.videoHeight - y, box.height + padY * 2);
        frameCanvas.width = w;
        frameCanvas.height = h;
        frameCanvas.getContext("2d").drawImage(video, x, y, w, h, 0, 0, w, h);
      } else {
        frameCanvas.width = video.videoWidth;
        frameCanvas.height = video.videoHeight;
        frameCanvas.getContext("2d").drawImage(video, 0, 0);
      }
    } else {
      frameCanvas.width = video.videoWidth;
      frameCanvas.height = video.videoHeight;
      frameCanvas.getContext("2d").drawImage(video, 0, 0);
    }
    return { canvas: frameCanvas, faceFound };
  };

  const startScan = async () => {
    if (!cameraReady || scanning) return;
    setScanning(true);

    const TOTAL = 5000;
    const FRAME_COUNT = 6;
    const INTERVAL = 850;
    const captures = [];

    let remaining = 5;
    setCountdown(remaining);
    const countTimer = setInterval(() => {
      remaining -= 1;
      setCountdown(remaining);
      if (remaining <= 0) clearInterval(countTimer);
    }, 1000);

    for (let i = 0; i < FRAME_COUNT; i++) {
      await new Promise((r) => setTimeout(r, i === 0 ? 0 : INTERVAL));
      try {
        const frame = await captureFrameCanvas();
        captures.push(frame);
      } catch { }
    }

    const elapsed = INTERVAL * (FRAME_COUNT - 1);
    if (TOTAL > elapsed) {
      await new Promise((r) => setTimeout(r, TOTAL - elapsed));
    }
    clearInterval(countTimer);
    setCountdown(null);

    const faceCaptures = captures.filter((c) => c.faceFound).map((c) => c.canvas);
    const canvasesToAnalyze =
      faceCaptures.length > 0 ? faceCaptures : captures.map((c) => c.canvas);

    if (canvasesToAnalyze.length === 0) {
      alert("Could not capture frames from camera.");
      setScanning(false);
      return;
    }

    try {
      const analysis = await analyzeFrames(canvasesToAnalyze);
      saveEmotionScan(analysis.dominant, analysis.dominantConfidence).catch(() => { });
      const defaultGenre = getPreferences().genre || "all";

      await Promise.all(
        analysis.breakdown.map(async (item) => {
          item.songs = await recommendTracks(item.emotion, mode, defaultGenre, language);
        })
      );

      stopCamera();
      navigate("result", {
        breakdown: analysis.breakdown,
        dominant: analysis.dominant,
        totalFrames: analysis.totalFrames,
        mode,
        genre: defaultGenre,
        language,
      });
    } catch (err) {
      alert(err?.message || "Emotion detection failed. Please try again.");
      setScanning(false);
    }
  };

  return (
    <div className="camera-screen">
      <div className="topbar">
        <img
          src={`${process.env.PUBLIC_URL || ""}/wordmark.png`}
          alt="Emotify"
          className="topbar-wordmark"
        />
        <div className="topbar-actions" style={{ gap: 4 }}>
          {onToggleTheme && (
            <button
              className="icon-btn"
              onClick={onToggleTheme}
              title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            >
              {theme === "dark" ? "☀️" : "🌙"}
            </button>
          )}
          <button className="icon-btn" onClick={() => navigate("profile")} title="Profile">
            👤
          </button>
          <button className="icon-btn" onClick={() => navigate("playlists")} title="Playlists">
            ♪
          </button>
          <button className="icon-btn" onClick={() => navigate("history")} title="History">
            ☰
          </button>
          <button className="icon-btn" onClick={logout} title="Log out">
            ↪
          </button>
        </div>
      </div>
      <div className="camera-container">
        <div className="camera-label">
          {scanning && countdown !== null
            ? `Scanning... ${countdown}s`
            : aiError
              ? `AI error: ${aiError}`
              : !modelsLoaded || !aiReady
                ? "Loading on-device AI..."
                : faceDetected
                  ? "✓ Face detected — tap to scan"
                  : "Position your face in the frame"}
        </div>
        <div className="video-frame" style={{ position: "relative" }}>
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              display: "block",
              transform: "scaleX(-1)",
            }}
          />
          <canvas
            ref={overlayRef}
            style={{
              display: "block",
              position: "absolute",
              top: 0,
              left: 0,
              width: "100%",
              height: "100%",
              transform: "scaleX(-1)",
              pointerEvents: "none",
            }}
          />
          {scanning && countdown !== null && (
            <div
              style={{
                position: "absolute",
                inset: 0,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                background: "rgba(0,0,0,0.4)",
              }}
            >
              <div
                style={{
                  width: 80,
                  height: 80,
                  borderRadius: "50%",
                  background: "#1DB954",
                  color: "#000",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 36,
                  fontWeight: 700,
                }}
              >
                {countdown}
              </div>
            </div>
          )}
          <div className="corner corner-tl" />
          <div className="corner corner-tr" />
          <div className="corner corner-bl" />
          <div className="corner corner-br" />
        </div>
        {scanning ? (
          <div className="loading-overlay">
            <div className="spinner" />
            <div className="loading-text">Analyzing emotions on-device...</div>
          </div>
        ) : (
          <button
            className="capture-btn"
            onClick={startScan}
            style={{ opacity: cameraReady ? 1 : 0.5 }}
          >
            <div className="capture-inner">📸</div>
          </button>
        )}
        <div className="mode-toggle" aria-label="Recommendation mode">
          <button
            type="button"
            className={`mode-pill${mode === "match" ? " mode-pill-active" : ""}`}
            onClick={() => {
              setMode("match");
              saveLocalPreferences({ mode: "match" });
            }}
            disabled={scanning}
          >
            🎯 Match Mood
          </button>
          <button
            type="button"
            className={`mode-pill${mode === "uplift" ? " mode-pill-active" : ""}`}
            onClick={() => {
              setMode("uplift");
              saveLocalPreferences({ mode: "uplift" });
            }}
            disabled={scanning}
          >
            ☀️ Lift Mood
          </button>
          <select
            className="lang-select"
            aria-label="Song language"
            value={language}
            disabled={scanning}
            onChange={(e) => {
              const next = e.target.value;
              setLanguage(next);
              saveLocalPreferences({ language: next });
            }}
          >
            {LANGUAGES.map((l) => (
              <option key={l.id} value={l.id}>
                🌐 {l.label}
              </option>
            ))}
          </select>
        </div>
        <div
          style={{
            fontSize: 12,
            color: "#535353",
            textAlign: "center",
            padding: "0 24px",
          }}
        >
          Hold still for 5 seconds
        </div>
        {lastResult && !scanning && (
          <button
            type="button"
            className="text-link-btn"
            onClick={() => {
              stopCamera();
              navigate("result", lastResult);
            }}
          >
            View Last Scan ({lastResult.dominant}) →
          </button>
        )}
      </div>
    </div>
  );
}

export default Camera;
