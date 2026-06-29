import { useState } from 'react';
import './Auth.css';

export default function Auth({ onAuth, error }) {
  const [mode, setMode] = useState('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!username.trim() || !password) return;
    onAuth({ action: mode, username: username.trim(), password });
  };

  return (
    <div className="auth-overlay">
      <div className="auth-card">
        <div className="auth-logo">P</div>
        <h1 className="auth-title">Welcome to Possible</h1>
        <p className="auth-subtitle">
          {mode === 'login' ? 'Sign in to continue.' : 'Create your account.'}
        </p>

        <form className="auth-form" onSubmit={handleSubmit}>
          <label className="auth-label">
            USERNAME
            <input
              className="auth-input"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              maxLength={32}
              autoFocus
              autoComplete="username"
            />
          </label>
          <label className="auth-label">
            PASSWORD
            <input
              className="auth-input"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            />
          </label>
          {error && <div className="auth-error">{error}</div>}
          <button className="auth-submit" type="submit">
            {mode === 'login' ? 'Log In' : 'Register'}
          </button>
        </form>

        <div className="auth-switch">
          {mode === 'login' ? (
            <>
              Need an account?{' '}
              <button type="button" onClick={() => setMode('register')}>Register</button>
            </>
          ) : (
            <>
              Already have an account?{' '}
              <button type="button" onClick={() => setMode('login')}>Log In</button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
