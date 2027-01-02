import React, { useState } from 'react';
import BrandLogo from '../components/BrandLogo';
import { signIn, sendPasswordReset } from '../services/dataService';
import { isSupabaseConfigured } from '../supabaseClient';

function Login({ navigate }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [forgotMode, setForgotMode] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [loading, setLoading] = useState(false);

  const login = async () => {
    setLoading(true);
    setError('');
    setInfo('');
    try {
      await signIn(email, password);
      navigate('camera');
    } catch (err) {
      setError(err?.message || 'Incorrect email or password.');
    } finally {
      setLoading(false);
    }
  };

  const requestReset = async () => {
    setLoading(true);
    setError('');
    setInfo('');
    try {
      await sendPasswordReset(email);
      setInfo('Password reset email sent. Check your inbox and spam folder.');
    } catch (err) {
      setError(err?.message || 'Failed to send password reset email.');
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
        <div className="auth-title">
          {forgotMode ? 'Reset Password' : 'Log in to Emotify'}
        </div>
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
            onKeyDown={(e) => e.key === 'Enter' && forgotMode && requestReset()}
          />
        </div>
        {!forgotMode && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <label className="input-label" style={{ marginBottom: 0 }}>Password</label>
              <button
                type="button"
                className="text-link-btn"
                onClick={() => {
                  setForgotMode(true);
                  setError('');
                  setInfo('');
                }}
              >
                Forgot password?
              </button>
            </div>
            <input
              className="input"
              type="password"
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && login()}
            />
          </div>
        )}
        {error && <div className="error-msg">{error}</div>}
        {info && <div className="success-msg">{info}</div>}
        {forgotMode ? (
          <>
            <button className="btn-primary" onClick={requestReset} disabled={loading}>
              {loading ? 'Sending...' : 'Send Reset Link'}
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                setForgotMode(false);
                setError('');
                setInfo('');
              }}
            >
              Back to Log In
            </button>
          </>
        ) : (
          <>
            <button className="btn-primary" onClick={login} disabled={loading}>
              {loading ? 'Logging in...' : 'Log In'}
            </button>
            <div className="divider"><span>or</span></div>
            <button className="btn-secondary" onClick={() => navigate('register')}>
              Sign up for Emotify
            </button>
          </>
        )}
      </div>
    </div>
  );
}

export default Login;
