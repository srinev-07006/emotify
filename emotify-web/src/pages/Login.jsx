import React, { useState } from 'react';
import { signIn } from '../services/dataService';
import { isSupabaseConfigured } from '../supabaseClient';

function Login({ navigate }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const login = async () => {
    setLoading(true);
    setError('');
    try {
      await signIn(email, password);
      navigate('camera');
    } catch (err) {
      setError(err?.message || 'Incorrect email or password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-screen">
      <div className="auth-hero">
        <div className="auth-logo-mark">🎵</div>
        <div className="auth-title">Log in to Emotify</div>
      </div>
      <div className="auth-body">
        {!isSupabaseConfigured() && (
          <div className="error-msg">
            Missing Supabase keys. Set REACT_APP_SUPABASE_URL and REACT_APP_SUPABASE_ANON_KEY in .env.local.
          </div>
        )}
        <div>
          <label className="input-label">Email address</label>
          <input
            className="input"
            type="email"
            placeholder="name@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <div>
          <label className="input-label">Password</label>
          <input
            className="input"
            type="password"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && login()}
          />
        </div>
        {error && <div className="error-msg">{error}</div>}
        <button className="btn-primary" onClick={login} disabled={loading}>
          {loading ? 'Logging in...' : 'Log In'}
        </button>
        <div className="divider"><span>or</span></div>
        <button className="btn-secondary" onClick={() => navigate('register')}>
          Sign up for Emotify
        </button>
      </div>
    </div>
  );
}

export default Login;
