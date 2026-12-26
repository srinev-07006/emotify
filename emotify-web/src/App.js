import React, { useState, useEffect, useRef } from 'react';
import Login from './pages/Login';
import Register from './pages/Register';
import Camera from './pages/Camera';
import Result from './pages/Result';
import History from './pages/History';
import Playlists from './pages/Playlists';
import Profile from './pages/Profile';
import AudioPlayerBar from './components/AudioPlayerBar';
import { getSession, signOut } from './services/dataService';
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
  const audioRef = useRef(null);

  useEffect(() => {
    let active = true;
    getSession().then((session) => {
      if (active && session) setPage('camera');
    });

    if (!supabase) return () => { active = false; };
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      if (!session) {
        setPage((prev) => (prev === 'register' ? 'register' : 'login'));
      }
    });

    return () => {
      active = false;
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
      audio.play().catch(() => {});
    } else {
      audio.pause();
    }
  };

  const playTrack = (track) => {
    if (!track) return;
    if (!track.previewUrl) {
      const extUrl = track.spotifyUrl || track.songUrl;
      if (extUrl) window.open(extUrl, '_blank');
      return;
    }

    if (isSameTrack(currentTrack, track)) {
      togglePlay();
      return;
    }

    setCurrentTrack(track);
    setCurrentTime(0);
    setDuration(30);
    const audio = audioRef.current;
    if (audio) {
      audio.src = track.previewUrl;
      audio.currentTime = 0;
      audio.play().catch(() => setIsPlaying(false));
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
        onTimeUpdate={() => audioRef.current && setCurrentTime(audioRef.current.currentTime)}
        onLoadedMetadata={() =>
          audioRef.current && setDuration(audioRef.current.duration || 30)
        }
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => {
          setIsPlaying(false);
          setCurrentTime(0);
        }}
        onError={() => setIsPlaying(false)}
      />

      <AudioPlayerBar
        track={currentTrack}
        isPlaying={isPlaying}
        currentTime={currentTime}
        duration={duration}
        onTogglePlay={togglePlay}
        onSeek={seekAudio}
        onClose={stopAudio}
      />
    </div>
  );
}
export default App;
