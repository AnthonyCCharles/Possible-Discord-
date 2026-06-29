import { useState, useEffect } from 'react';
import './UserPanel.css';

export default function UserPanel({ user, users, onSetUsername, onSignOut }) {
  const [editing, setEditing] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (user?.username && !editing) setNameInput(user.username);
  }, [user?.username]);

  const handleSave = () => {
    const trimmed = nameInput.trim();
    if (!trimmed) return;
    setError('');
    onSetUsername(trimmed, (errMsg) => setError(errMsg));
    setEditing(false);
  };

  return (
    <aside className="user-panel">
      <div className="user-panel-section">
        <div className="user-panel-label">ONLINE — {users.length}</div>
        <ul className="user-panel-list">
          {users.map((u) => (
            <li key={u.id} className="user-panel-item">
              <div className="user-panel-avatar" style={{ background: u.color }}>
                {u.username.slice(0, 1).toUpperCase()}
              </div>
              <span className="user-panel-name">{u.username}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="user-panel-me">
        <div className="user-panel-avatar me" style={{ background: user?.color }}>
          {user?.username?.slice(0, 1).toUpperCase()}
        </div>
        {editing ? (
          <div className="user-panel-edit">
            <input
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') handleSave(); if (e.key === 'Escape') setEditing(false); }}
              autoFocus
              maxLength={32}
              className="user-panel-input"
            />
            <button type="button" className="user-panel-save" onClick={handleSave}>Save</button>
          </div>
        ) : (
          <div className="user-panel-me-info">
            <span className="user-panel-me-name">{user?.username}</span>
            <button type="button" className="user-panel-edit-btn" onClick={() => { setNameInput(user?.username ?? ''); setError(''); setEditing(true); }}>
              Edit name
            </button>
          </div>
        )}
        {error && <div className="user-panel-error">{error}</div>}
        <button type="button" className="user-panel-signout" onClick={onSignOut} title="Sign out">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
            <path d="M17 7l-1.41 1.41L18.17 11H8v2h10.17l-2.58 2.58L17 17l5-5-5-5zM4 5h8V3H4c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h8v-2H4V5z"/>
          </svg>
        </button>
      </div>
    </aside>
  );
}
