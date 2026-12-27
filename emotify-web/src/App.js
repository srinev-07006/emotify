import React, { useState, useEffect, useRef } from 'react';
import Login from './pages/Login';
import Register from './pages/Register';
import Camera from './pages/Camera';
import Result from './pages/Result';
import History from './pages/History';
import Playlists from './pages/Playlists';
import Profile from './pages/Profile';
import AudioPlayerBar from './components/AudioPlayerBar';
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { getSession, handleAuthCallbackUrl, signOut } from './services/dataService';
import { getExternalTrackUrl } from './services/musicService';
import { supabase } from './supabaseClient';
import './App.css';

function isSameTrack(a, b) {
  if (!a || !b) return false;
  if (a.previewUrl && b.previewUrl) return a.previewUrl === b.previewUrl;
  return a.title === b.title && a.artist === b.artist;
}

function App() {
  const [page, setPage] = useState('login');
  const [result, setResult] = useState(null);
  const [currentTrack, setCurrentTrack] = useState(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [audioError, setAudioError] = useState('');
  const audioRef = useRef(null);

  useEffect(() => {
    let active = true;
    let urlListener = null;

    const initAuth = async () => {
      if (typeof window !== 'undefined' && window.location?.href) {
        const handled = await handleAuthCallbackUrl(window.location.href);
        if (handled && window.history?.replaceState) {
          window.history.replaceState({}, document.title, window.location.pathname);
        }
      }

      if (Capacitor.isNativePlatform()) {
        try {
          const launch = await CapApp.getLaunchUrl();
          if (launch?.url) {
            await handleAuthCallbackUrl(launch.url);
          }
          urlListener = await CapApp.addListener('appUrlOpen', async ({ url }) => {
            if (!active || !url) return;
            const ok = await handleAuthCallbackUrl(url);
            if (ok && active) setPage('camera');
          });
        } catch {}
      }

      const session = await getSession();
      if (active && session) setPage('camera');
    };

    initAuth();

    if (!supabase) {
      return () => {
        active = false;
        urlListener?.remove();
      };
    }

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      if (!session) {
        setPage((prev) => (prev === 'register' ? 'register' : 'login'));
      } else {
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
    if (data) setResult(data);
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
      {page === 'login' && <Login navigate={navigate} />}
      {page === 'register' && <Register navigate={navigate} />}
      {page === 'camera' && <Camera navigate={navigate} logout={logout} />}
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
      {page === 'profile' && <Profile navigate={navigate} logout={logout} />}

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
