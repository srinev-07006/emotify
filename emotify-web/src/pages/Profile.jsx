import React, { useEffect, useState } from 'react';
import BrandLogo from '../components/BrandLogo';
import {
  getProfileAndAnalytics,
  getPreferences,
  updateProfile,
  updatePassword,
} from '../services/dataService';
import { GENRES, LANGUAGES } from '../services/musicService';

const EMOJI = { happy:'😊', sad:'😢', angry:'😠', neutral:'😐', fear:'😨', surprise:'😲', disgust:'🤢' };
const COLORS = {
  happy:'#1DB954', sad:'#4A90D9', angry:'#E74C3C',
  neutral:'#95A5A6', fear:'#9B59B6', surprise:'#F39C12', disgust:'#27AE60'
};

function Profile({ navigate, logout, theme = 'dark', onToggleTheme }) {
  const [profile, setProfile] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [feedback, setFeedback] = useState([]);
  const [tab, setTab] = useState('profile');
  const [loading, setLoading] = useState(true);

  const [displayName, setDisplayName] = useState('');
  const [prefMode, setPrefMode] = useState(() => getPreferences().mode);
  const [prefGenre, setPrefGenre] = useState(() => getPreferences().genre);
  const [prefLanguage, setPrefLanguage] = useState(() => getPreferences().language);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState({ type: '', text: '' });
  const [passwordMsg, setPasswordMsg] = useState({ type: '', text: '' });

  useEffect(() => { loadData(); }, []);

  const loadData = async () => {
    try {
      const data = await getProfileAndAnalytics();
      setProfile(data.profile);
      setAnalytics(data.analytics);
      setFeedback(data.feedback);
      if (data.profile) {
        setDisplayName(data.profile.name || '');
        if (data.profile.preferences) {
          setPrefMode(data.profile.preferences.mode || 'match');
          setPrefGenre(data.profile.preferences.genre || 'all');
          setPrefLanguage(data.profile.preferences.language || 'all');
        }
      }
    } catch { }
    setLoading(false);
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSavingSettings(true);
    setSettingsMsg({ type: '', text: '' });
    try {
      const prefs = { mode: prefMode, genre: prefGenre, language: prefLanguage };
      const updatedUser = await updateProfile({ name: displayName, preferences: prefs });
      setProfile((prev) =>
        prev
          ? {
              ...prev,
              name: updatedUser?.user_metadata?.name || displayName.trim(),
              preferences: prefs,
            }
          : prev
      );
      setSettingsMsg({ type: 'success', text: 'Profile and default preferences saved.' });
    } catch (err) {
      setSettingsMsg({ type: 'error', text: err?.message || 'Could not save settings.' });
    } finally {
      setSavingSettings(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPasswordMsg({ type: '', text: '' });
    if (!newPassword || newPassword.length < 6) {
      setPasswordMsg({ type: 'error', text: 'Password must be at least 6 characters.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordMsg({ type: 'error', text: 'Passwords do not match.' });
      return;
    }
    setSavingPassword(true);
    try {
      await updatePassword(newPassword);
      setNewPassword('');
      setConfirmPassword('');
      setPasswordMsg({ type: 'success', text: 'Password updated successfully.' });
    } catch (err) {
      setPasswordMsg({ type: 'error', text: err?.message || 'Could not update password.' });
    } finally {
      setSavingPassword(false);
    }
  };

  if (loading) return (
    <div className="history-screen">
      <div className="loading-overlay"><div className="spinner" /></div>
    </div>
  );

  return (
    <div className="history-screen">
      <div className="topbar">
        <button className="back-btn" onClick={() => navigate('camera')}>‹</button>
        <div className="topbar-logo"><BrandLogo size={24} />emo<span>tify</span></div>
        <div className="topbar-actions">
          {onToggleTheme && (
            <button
              className="icon-btn"
              onClick={onToggleTheme}
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {theme === 'dark' ? '☀️' : '🌙'}
            </button>
          )}
          <button className="icon-btn" onClick={logout} title="Log out">↪</button>
        </div>
      </div>

      <div className="profile-container">
      {/* Profile header */}
      <div className="profile-header">
        <div style={{ display:'flex', alignItems:'center', gap:16, marginBottom:20 }}>
          <div style={{
            width:64, height:64, borderRadius:'50%',
            background:'#1DB954', display:'flex',
            alignItems:'center', justifyContent:'center',
            fontSize:28, fontWeight:700, color:'#000', flexShrink:0,
          }}>
            {profile && profile.name ? profile.name[0].toUpperCase() : '?'}
          </div>
          <div>
            <div style={{ fontSize:20, fontWeight:700 }}>{profile && profile.name}</div>
            <div style={{ fontSize:13, color:'var(--text-muted)' }}>{profile && profile.email}</div>
          </div>
        </div>

        {/* Stats row */}
        <div style={{ display:'flex', gap:8, marginBottom:20 }}>
          {[
            { label:'Total Scans', value: profile && profile.totalScans },
            { label:'Top Mood', value: profile && (EMOJI[profile.dominantEmotion] + ' ' + (profile.dominantEmotion || 'none')) },
            { label:'Songs Liked', value: feedback.filter(f => f.liked).length },
          ].map(function(stat, i) {
            return (
              <div key={i} style={{
                flex:1, background:'var(--surface2)', borderRadius:12,
                padding:'12px 8px', textAlign:'center',
              }}>
                <div style={{ fontSize:18, fontWeight:700, color:'var(--green)' }}>{stat.value}</div>
                <div style={{ fontSize:11, color:'var(--text-muted)', marginTop:2 }}>{stat.label}</div>
              </div>
            );
          })}
        </div>

        {/* Tabs */}
        <div style={{ display:'flex', gap:0, borderBottom:'1px solid var(--surface3)' }}>
          {['profile', 'analytics', 'feedback'].map(function(t) {
            return (
              <button key={t} onClick={() => setTab(t)} style={{
                flex:1, padding:'12px 0',
                background:'none', border:'none',
                borderBottom: tab === t ? '2px solid var(--green)' : '2px solid transparent',
                color: tab === t ? 'var(--white)' : 'var(--text-muted)',
                fontWeight:600, fontSize:13, cursor:'pointer',
                textTransform:'capitalize',
              }}>{t}</button>
            );
          })}
        </div>
      </div>

      {/* Tab content */}
      <div className="profile-content">

        {/* Profile tab */}
        {tab === 'profile' && (
          <div style={{ display:'flex', flexDirection:'column', gap:24 }}>
            {onToggleTheme && (
              <div className="settings-card" style={{ display:'flex', alignItems:'center', justifyContent:'space-between', gap:12 }}>
                <div>
                  <div className="settings-card-title" style={{ marginBottom:4 }}>Appearance</div>
                  <div style={{ fontSize:13, color:'var(--text-dim)' }}>
                    Current theme: {theme === 'dark' ? 'Dark Mode' : 'Light Mode'}
                  </div>
                </div>
                <button
                  type="button"
                  className="mode-pill mode-pill-active"
                  onClick={onToggleTheme}
                >
                  {theme === 'dark' ? '☀️ Light Mode' : '🌙 Dark Mode'}
                </button>
              </div>
            )}

            <div>
              <div style={{ fontSize:13, color:'var(--text-muted)', marginBottom:16, fontWeight:600, letterSpacing:'1px', textTransform:'uppercase' }}>
                Account Info
              </div>
              {[
                { label:'Name', value: profile && profile.name },
                { label:'Email', value: profile && profile.email },
                { label:'Member since', value: profile && profile.joinedAt ? profile.joinedAt.substring(0,10) : '-' },
                { label:'Total scans', value: profile && profile.totalScans },
                { label:'Dominant emotion', value: profile && (EMOJI[profile.dominantEmotion] + ' ' + profile.dominantEmotion) },
              ].map(function(item, i) {
                return (
                  <div key={i} style={{
                    display:'flex', justifyContent:'space-between',
                    padding:'14px 0', borderBottom:'1px solid var(--border-subtle)',
                  }}>
                    <div style={{ fontSize:14, color:'var(--text-muted)' }}>{item.label}</div>
                    <div style={{ fontSize:14, fontWeight:500 }}>{item.value}</div>
                  </div>
                );
              })}
            </div>

            <form className="settings-card" onSubmit={handleSaveSettings}>
              <div className="settings-card-title">Display Name &amp; Scan Defaults</div>
              <div style={{ display:'flex', flexDirection:'column', gap:12 }}>
                <div>
                  <label className="input-label">Display Name</label>
                  <input
                    className="input"
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Your name"
                  />
                </div>
                <div className="settings-grid">
                  <div>
                    <label className="input-label">Default Mode</label>
                    <select
                      className="input"
                      value={prefMode}
                      onChange={(e) => setPrefMode(e.target.value)}
                    >
                      <option value="match">🎯 Match Mood</option>
                      <option value="uplift">☀️ Lift Mood</option>
                    </select>
                  </div>
                  <div>
                    <label className="input-label">Default Genre</label>
                    <select
                      className="input"
                      value={prefGenre}
                      onChange={(e) => setPrefGenre(e.target.value)}
                    >
                      {GENRES.map((g) => (
                        <option key={g.id} value={g.id}>{g.label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="input-label">Default Language</label>
                    <select
                      className="input"
                      value={prefLanguage}
                      onChange={(e) => setPrefLanguage(e.target.value)}
                    >
                      {LANGUAGES.map((l) => (
                        <option key={l.id} value={l.id}>{l.label}</option>
                      ))}
                    </select>
                  </div>
                </div>
                {settingsMsg.text && (
                  <div className={settingsMsg.type === 'error' ? 'error-msg' : 'success-msg'}>
                    {settingsMsg.text}
                  </div>
                )}
                <button className="btn-primary" type="submit" disabled={savingSettings}>
                  {savingSettings ? 'Saving...' : 'Save Preferences'}
                </button>
              </div>
            </form>

            <form className="settings-card" onSubmit={handleChangePassword}>
              <div className="settings-card-title">Security</div>
              <div style={{ display:'flex', flexDirection:'column', gap:12 }}>
                <div>
                  <label className="input-label">New Password</label>
                  <input
                    className="input"
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="At least 6 characters"
                  />
                </div>
                <div>
                  <label className="input-label">Confirm Password</label>
                  <input
                    className="input"
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repeat new password"
                  />
                </div>
                {passwordMsg.text && (
                  <div className={passwordMsg.type === 'error' ? 'error-msg' : 'success-msg'}>
                    {passwordMsg.text}
                  </div>
                )}
                <button className="btn-secondary" type="submit" disabled={savingPassword}>
                  {savingPassword ? 'Updating...' : 'Update Password'}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Analytics tab */}
        {tab === 'analytics' && analytics && (
          <div className="profile-analytics-grid">
            <div>
              <div style={{ fontSize:13, color:'var(--text-muted)', marginBottom:16, fontWeight:600, letterSpacing:'1px', textTransform:'uppercase' }}>
                Mood Breakdown
              </div>

              {analytics.breakdown.map(function(item, i) {
                const color = COLORS[item.emotion] || '#1DB954';
                return (
                  <div key={i} style={{ marginBottom:16 }}>
                    <div style={{ display:'flex', justifyContent:'space-between', marginBottom:6 }}>
                      <div style={{ fontSize:14, fontWeight:500 }}>
                        {EMOJI[item.emotion]} {item.emotion}
                      </div>
                      <div style={{ fontSize:13, color:'var(--text-muted)' }}>
                        {item.count} scans · {item.percentage}%
                      </div>
                    </div>
                    <div style={{ height:6, background:'var(--surface2)', borderRadius:3, overflow:'hidden' }}>
                      <div style={{
                        height:'100%', width: item.percentage + '%',
                        background: color, borderRadius:3,
                        transition:'width 0.6s ease',
                      }} />
                    </div>
                  </div>
                );
              })}
            </div>

            <div>
              <div style={{ fontSize:13, color:'var(--text-muted)', marginBottom:12, fontWeight:600, letterSpacing:'1px', textTransform:'uppercase' }}>
                Recent Scans
              </div>
              {analytics.recentHistory.map(function(item, i) {
                return (
                  <div key={i} style={{
                    display:'flex', alignItems:'center', gap:12,
                    padding:'10px 0', borderBottom:'1px solid var(--border-subtle)',
                  }}>
                    <div style={{ fontSize:24 }}>{EMOJI[item.emotion] || '🎵'}</div>
                    <div>
                      <div style={{ fontWeight:600, textTransform:'capitalize' }}>{item.emotion}</div>
                      <div style={{ fontSize:12, color:'var(--text-muted)' }}>
                        {((item.confidence || 0) * 100).toFixed(1)}% confidence
                      </div>
                    </div>
                    <div style={{ marginLeft:'auto', fontSize:12, color:'var(--text-muted)' }}>
                      {item.detectedAt ? item.detectedAt.substring(0,10) : ''}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Feedback tab */}
        {tab === 'feedback' && (
          <div>
            <div style={{ fontSize:13, color:'var(--text-muted)', marginBottom:16, fontWeight:600, letterSpacing:'1px', textTransform:'uppercase' }}>
              Song Feedback
            </div>
            {feedback.length === 0
              ? <div className="empty-state">
                  <div className="empty-icon">👍</div>
                  <div className="empty-title">No feedback yet</div>
                  <div className="empty-sub">Like or dislike songs from the result screen</div>
                </div>
              : <div className="profile-feedback-grid">
                {feedback.map(function(f, i) {
                  return (
                    <div key={i} style={{
                      display:'flex', alignItems:'center', gap:12,
                      padding:'12px', background:'var(--surface)', borderRadius:8, border:'1px solid var(--border-subtle)',
                    }}>
                      <div style={{ fontSize:24 }}>{f.liked ? '👍' : '👎'}</div>
                      <div style={{ flex:1, minWidth:0 }}>
                        <div style={{ fontWeight:600, fontSize:14, whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{f.songTitle}</div>
                        <div style={{ fontSize:12, color:'var(--text-muted)', whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{f.songArtist}</div>
                      </div>
                      <div style={{
                        fontSize:11, color: COLORS[f.emotion] || '#1DB954',
                        fontWeight:600, textTransform:'capitalize', flexShrink:0,
                      }}>
                        {EMOJI[f.emotion]} {f.emotion}
                      </div>
                    </div>
                  );
                })}
                </div>
            }
          </div>
        )}
      </div>
      </div>
    </div>
  );
}

export default Profile;