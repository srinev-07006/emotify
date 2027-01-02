import React, { useState, useEffect, useRef } from 'react';
import Login from './pages/Login';
import Register from './pages/Register';
import Camera from './pages/Camera';
import Result from './pages/Result';
import History from './pages/History';
import Playlists from './pages/Playlists';
import Profile from './pages/Profile';
import AudioPlayerBar from './components/AudioPlayerBar';
import BrandLogo from './components/BrandLogo';
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import {
  getSession,
  handleAuthCallbackUrl,
  signOut,
  syncPreferencesFromUser,
  saveLastResult,
  updatePassword,
} from './services/dataService';
import { getExternalTrackUrl } from './services/musicService';
import { supabase } from './supabaseClient';
import './App.css';

function isSameTrack(a, b) {
  if (!a || !b) return false;
  if (a.previewUrl && b.previewUrl) return a.previewUrl === b.previewUrl;
  return a.title === b.title && a.artist === b.artist;
}

function ResetPasswordScreen({ onDone, onCancel }) {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSave = async () => {
    setError('');
    if (!newPassword || newPassword.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      await updatePassword(newPassword);
      onDone();
    } catch (err) {
      setError(err?.message || 'Could not update password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-screen">
      <div className="auth-hero">
        <div className="auth-logo-mark">
          <BrandLogo size={72} />
        </div>
        <div className="auth-title">Set New Password</div>
      </div>
      <div className="auth-body">
        <div>
          <label className="input-label">New password</label>
          <input
            className="input"
            type="password"
            placeholder="At least 6 characters"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
          />
        </div>
        <div>
          <label className="input-label">Confirm password</label>
          <input
            className="input"
            type="password"
            placeholder="Repeat new password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSave()}
          />
        </div>
        {error && <div className="error-msg">{error}</div>}
        <button className="btn-primary" onClick={handleSave} disabled={loading}>
          {loading ? 'Updating...' : 'Save New Password'}
        </button>
        <button type="button" className="btn-secondary" onClick={onCancel}>
          Continue Without Changing
        </button>
      </div>
    </div>
  );
}

function App() {
  const [page, setPage] = useState('login');
  const [result, setResult] = useState(null);
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem('emotify_theme') === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [currentTrack, setCurrentTrack] = useState(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [audioError, setAudioError] = useState('');
  const audioRef = useRef(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem('emotify_theme', theme);
    } catch {}
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    let active = true;
    let urlListener = null;

    const initAuth = async () => {
      let callbackOutcome = false;
      if (typeof window !== 'undefined' && window.location?.href) {
        callbackOutcome = await handleAuthCallbackUrl(window.location.href);
        if (callbackOutcome && window.history?.replaceState) {
          window.history.replaceState({}, document.title, window.location.pathname);
        }
      }

      if (Capacitor.isNativePlatform()) {
        try {
          const launch = await CapApp.getLaunchUrl();
          if (launch?.url) {
            const launchOutcome = await handleAuthCallbackUrl(launch.url);
            if (launchOutcome) callbackOutcome = launchOutcome;
          }
          urlListener = await CapApp.addListener('appUrlOpen', async ({ url }) => {
            if (!active || !url) return;
            const ok = await handleAuthCallbackUrl(url);
            if (ok === 'recovery' && active) {
              setPage('reset-password');
            } else if (ok && active) {
              setPage('camera');
            }
          });
        } catch {}
      }

      if (active && callbackOutcome === 'recovery') {
        setPage('reset-password');
        return;
      }

      const session = await getSession();
      if (active && session) {
        syncPreferencesFromUser(session.user);
        setPage((prev) => (prev === 'reset-password' ? prev : 'camera'));
      }
    };

    initAuth();

    if (!supabase) {
      return () => {
        active = false;
        urlListener?.remove();
      };
    }

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === 'PASSWORD_RECOVERY') {
        setPage('reset-password');
        return;
      }
      if (!session) {
        setPage((prev) => (prev === 'register' ? 'register' : 'login'));
      } else {
        syncPreferencesFromUser(session.user);
        setPage((prev) => (prev === 'login' || prev === 'register' ? 'camera' : prev));
      }
    });

    return () => {
      active = false;
      urlListener?.remove();
      listener?.subscription?.unsubscribe();
    };
  }, []);

  const navigate = (p, data) => {
    if (data) {
      setResult(data);
      if (p === 'result') saveLastResult(data);
    }
    setPage(p);
  };

  const stopAudio = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.removeAttribute('src');
      audioRef.current.load();
    }
    setCurrentTrack(null);
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setAudioError('');
  };

  const logout = async () => {
    stopAudio();
    await signOut();
    setPage('login');
  };

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio || !currentTrack) return;
    if (audio.paused) {
      setAudioError('');
      audio.play().catch((err) => {
        setIsPlaying(false);
        setAudioError(err?.message || 'Preview playback failed');
      });
    } else {
      audio.pause();
    }
  };

  const playTrack = (track) => {
    if (!track) return;
    const rawPreview = track.previewUrl;
    const previewUrl =
      typeof rawPreview === 'string' && rawPreview.trim()
        ? rawPreview.replace(/^http:\/\//i, 'https://')
        : null;

    if (!previewUrl) {
      const extUrl = getExternalTrackUrl(track);
      if (extUrl) window.open(extUrl, '_blank');
      return;
    }

    if (isSameTrack(currentTrack, track)) {
      togglePlay();
      return;
    }

    const normalizedTrack = { ...track, previewUrl };
    setCurrentTrack(normalizedTrack);
    setCurrentTime(0);
    setDuration(30);
    setAudioError('');
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.src = previewUrl;
      audio.load();
      audio.play().catch((err) => {
        setIsPlaying(false);
        setAudioError(err?.message || 'Tap ▶ to play preview');
      });
    }
  };

  const seekAudio = (time) => {
    if (audioRef.current && Number.isFinite(time)) {
      audioRef.current.currentTime = time;
      setCurrentTime(time);
    }
  };

  return (
    <div className="app">
      {!isOnline && (
        <div className="offline-banner" role="status">
          Offline mode — showing cached playlists & history
        </div>
      )}
      {page === 'login' && <Login navigate={navigate} />}
      {page === 'register' && <Register navigate={navigate} />}
      {page === 'reset-password' && (
        <ResetPasswordScreen
          onDone={() => setPage('camera')}
          onCancel={() => setPage('camera')}
        />
      )}
      {page === 'camera' && (
        <Camera
          navigate={navigate}
          logout={logout}
          theme={theme}
          onToggleTheme={toggleTheme}
        />
      )}
      {page === 'result' && (
        <Result
          result={result}
          navigate={navigate}
          currentTrack={currentTrack}
          isPlaying={isPlaying}
          onPlayTrack={playTrack}
        />
      )}
      {page === 'history' && <History navigate={navigate} />}
      {page === 'playlists' && (
        <Playlists
          navigate={navigate}
          currentTrack={currentTrack}
          isPlaying={isPlaying}
          onPlayTrack={playTrack}
        />
      )}
      {page === 'profile' && (
        <Profile
          navigate={navigate}
          logout={logout}
          theme={theme}
          onToggleTheme={toggleTheme}
        />
      )}

      <audio
        ref={audioRef}
        preload="auto"
        playsInline
        onTimeUpdate={() => audioRef.current && setCurrentTime(audioRef.current.currentTime)}
        onLoadedMetadata={() =>
          audioRef.current && setDuration(audioRef.current.duration || 30)
        }
        onPlay={() => {
          setAudioError('');
          setIsPlaying(true);
        }}
        onPause={() => setIsPlaying(false)}
        onEnded={() => {
          setIsPlaying(false);
          setCurrentTime(0);
        }}
        onError={() => {
          setIsPlaying(false);
          setAudioError('Preview unavailable in this region — tap ↗ to open');
        }}
      />

      <AudioPlayerBar
        track={currentTrack}
        isPlaying={isPlaying}
        currentTime={currentTime}
        duration={duration}
        error={audioError}
        onTogglePlay={togglePlay}
        onSeek={seekAudio}
        onClose={stopAudio}
      />
    </div>
  );
}
export default App;
