import React, { useEffect, useState } from 'react';
import BrandLogo from '../components/BrandLogo';
import { getExternalTrackUrl } from '../services/musicService';
import {
  getPlaylists,
  createPlaylist as createPlaylistRecord,
  getPlaylistSongs,
  deletePlaylist as deletePlaylistRecord,
  removeSongFromPlaylist,
} from '../services/dataService';

function isSameTrack(a, b) {
  if (!a || !b) return false;
  if (a.previewUrl && b.previewUrl) return a.previewUrl === b.previewUrl;
  return a.title === b.title && a.artist === b.artist;
}

function Playlists({ navigate, currentTrack, isPlaying, onPlayTrack }) {
  const [playlists, setPlaylists] = useState([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [selected, setSelected] = useState(null);
  const [songs, setSongs] = useState([]);

  useEffect(() => { loadPlaylists(); }, []);

  const loadPlaylists = async () => {
    try {
      const list = await getPlaylists();
      setPlaylists(list);
    } catch { }
    setLoading(false);
  };

  const createPlaylist = async () => {
    if (!newName.trim()) return;
    try {
      await createPlaylistRecord(newName);
      setNewName(''); setCreating(false);
      loadPlaylists();
    } catch { }
  };

  const openPlaylist = async (playlist) => {
    setSelected(playlist);
    try {
      const list = await getPlaylistSongs(playlist.id);
      setSongs(list);
    } catch { setSongs([]); }
  };

  const deletePlaylist = async (id) => {
    if (!window.confirm('Delete this playlist?')) return;
    try {
      await deletePlaylistRecord(id);
      if (selected && selected.id === id) setSelected(null);
      loadPlaylists();
    } catch { }
  };

  const removeSong = async (songId) => {
    try {
      await removeSongFromPlaylist(songId);
      setSongs(songs.filter(s => s.id !== songId));
    } catch { }
  };

  if (selected) {
    return (
      <div className="result-screen">
        <div className="topbar">
          <button className="back-btn" onClick={() => setSelected(null)}>‹</button>
          <div className="topbar-logo"><BrandLogo size={24} />emo<span>tify</span></div>
          <div style={{ width: 36 }} />
        </div>
        <div className="playlist-header">
          <div className="playlist-title">{selected.name}</div>
          <div className="playlist-count">{songs.length} songs</div>
        </div>
        <div className="song-list">
          {songs.length === 0
            ? <div className="empty-state">
                <div className="empty-icon">🎵</div>
                <div className="empty-title">No songs yet</div>
                <div className="empty-sub">Add songs from the result screen</div>
              </div>
            : songs.map(function(song, i) {
                const active = isSameTrack(currentTrack, song);
                return (
                  <div
                    className={`song-row${active ? ' song-row-active' : ''}`}
                    key={song.id}
                    style={{ position: 'relative' }}
                    onClick={() => onPlayTrack && onPlayTrack(song)}
                  >
                    <div className="song-num">{active && isPlaying ? '♫' : i + 1}</div>
                    <div className="song-art">
                      {song.albumArt
                        ? <img src={song.albumArt} alt={song.title}
                            style={{ width:'100%', height:'100%', objectFit:'cover', borderRadius:4 }} />
                        : '🎵'}
                    </div>
                    <div className="song-info">
                      <div className="song-title" style={{ color: active ? '#1DB954' : undefined }}>{song.title}</div>
                      <div className="song-artist">{song.artist}</div>
                    </div>
                    {song.album && <div className="song-album">{song.album}</div>}
                    <div
                      style={{ display:'flex', alignItems:'center', gap:6, flexShrink:0 }}
                      onClick={e => e.stopPropagation()}
                    >
                      {song.previewUrl && (
                        <button
                          className="song-play-btn"
                          onClick={() => onPlayTrack && onPlayTrack(song)}
                          title={active && isPlaying ? 'Pause preview' : 'Play 30s preview'}
                        >
                          {active && isPlaying ? '⏸' : '▶'}
                        </button>
                      )}
                      {getExternalTrackUrl(song) && (
                        <button
                          className="song-ext-btn"
                          onClick={() => window.open(getExternalTrackUrl(song), '_blank')}
                          title="Open in YouTube Music"
                        >
                          ↗
                        </button>
                      )}
                      <button onClick={() => removeSong(song.id)}
                        style={{ background:'none', border:'none', color:'var(--text-muted)', fontSize:18, cursor:'pointer', padding:'0 4px' }}>
                        ✕
                      </button>
                    </div>
                  </div>
                );
              })
          }
        </div>
      </div>
    );
  }

  return (
    <div className="history-screen">
      <div className="topbar">
        <button className="back-btn" onClick={() => navigate('camera')}>‹</button>
        <div className="topbar-logo"><BrandLogo size={24} />emo<span>tify</span></div>
        <button className="icon-btn" onClick={() => setCreating(true)}>＋</button>
      </div>

      <div className="playlist-header">
        <div className="playlist-title">Your Playlists</div>
        <div className="playlist-count">{playlists.length} playlists</div>
      </div>

      {creating && (
        <div style={{ padding:'0 24px 16px', display:'flex', gap:8 }}>
          <input className="input" placeholder="Playlist name"
            value={newName} onChange={e => setNewName(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && createPlaylist()}
            style={{ flex:1, marginBottom:0 }} autoFocus />
          <button className="btn-primary"
            style={{ width:'auto', padding:'0 16px', marginTop:0 }}
            onClick={createPlaylist}>Create</button>
          <button className="btn-secondary"
            style={{ width:'auto', padding:'0 16px' }}
            onClick={() => setCreating(false)}>Cancel</button>
        </div>
      )}

      <div className="history-list">
        {loading
          ? <div className="loading-overlay"><div className="spinner" /></div>
          : playlists.length === 0
            ? <div className="empty-state">
                <div className="empty-icon">🎵</div>
                <div className="empty-title">No playlists yet</div>
                <div className="empty-sub">Tap + to create your first playlist</div>
              </div>
            : playlists.map(function(p) {
                return (
                  <div className="history-card" key={p.id}
                    onClick={() => openPlaylist(p)}>
                    <div className="history-emoji-box">
                      {p.coverArt
                        ? <img src={p.coverArt} alt={p.name}
                            style={{ width:'100%', height:'100%', objectFit:'cover', borderRadius:8 }} />
                        : '🎵'}
                    </div>
                    <div className="history-info">
                      <div className="history-emotion">{p.name}</div>
                      <div className="history-conf">{p.songCount} songs</div>
                    </div>
                    <button onClick={e => { e.stopPropagation(); deletePlaylist(p.id); }}
                      style={{ background:'none', border:'none', color:'var(--text-muted)', fontSize:16, cursor:'pointer' }}>
                      🗑
                    </button>
                  </div>
                );
              })
        }
      </div>
    </div>
  );
}

export default Playlists;