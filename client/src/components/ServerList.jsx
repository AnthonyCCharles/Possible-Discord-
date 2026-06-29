import { useState } from 'react';
import './ServerList.css';

export default function ServerList({ servers, currentServer, onSelectServer, onCreateServer }) {
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');

  const handleCreate = (e) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    onCreateServer(trimmed);
    setName('');
    setCreating(false);
  };

  return (
    <nav className="server-list">
      <div className="server-pill-wrap">
        <div className="server-list-home" title="Home">P</div>
      </div>
      <div className="server-list-divider" />
      {servers.map((server) => {
        const isActive = currentServer?.id === server.id;
        return (
          <div key={server.id} className={`server-pill-wrap ${isActive ? 'active' : ''}`}>
            <div className="server-pill-indicator" />
            <button
              className="server-pill"
              onClick={() => onSelectServer(server)}
              title={server.name}
            >
              {server.name.slice(0, 2).toUpperCase()}
            </button>
          </div>
        );
      })}
      <div className="server-list-divider" />
      {creating ? (
        <form className="server-create-form" onSubmit={handleCreate}>
          <input
            className="server-create-input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Name"
            maxLength={32}
            autoFocus
            onBlur={() => { if (!name.trim()) setCreating(false); }}
            onKeyDown={(e) => e.key === 'Escape' && setCreating(false)}
          />
        </form>
      ) : (
        <div className="server-pill-wrap">
          <button className="server-pill server-add" title="Add a Server" onClick={() => setCreating(true)}>
            +
          </button>
        </div>
      )}
    </nav>
  );
}
