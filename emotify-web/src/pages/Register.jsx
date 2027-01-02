import React, { useState } from 'react';
import BrandLogo from '../components/BrandLogo';
import { signUp } from '../services/dataService';

function Register({ navigate }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);

  const register = async () => {
    setLoading(true);
    setError('');
    setNotice('');
    try {
      const data = await signUp(name, email, password);
      if (data?.session) {
        navigate('camera');
      } else {
        setNotice('Account created! Check your email to confirm, then log in.');
      }
    } catch (err) {
      setError(err?.message || 'Registration failed. Email may already be in use.');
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
        <div className="auth-title">Create your account</div>
      </div>
      <div className="auth-body">
        <div>
          <label className="input-label">What's your name?</label>
          <input
            className="input"
            placeholder="Enter your name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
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
            placeholder="Create a password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && register()}
          />
        </div>
        {error && <div className="error-msg">{error}</div>}
        {notice && (
          <div style={{ background: '#1DB95420', border: '1px solid #1DB954', borderRadius: 8, padding: '10px 14px', fontSize: 13, color: '#1DB954' }}>
            {notice}
          </div>
        )}
        <button className="btn-primary" onClick={register} disabled={loading}>
          {loading ? 'Creating account...' : 'Sign Up'}
        </button>
        <div className="divider"><span>or</span></div>
        <button className="btn-secondary" onClick={() => navigate('login')}>
          Log in instead
        </button>
      </div>
    </div>
  );
}

export default Register;
