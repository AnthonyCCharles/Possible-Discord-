import { useState } from 'react';
import './ChannelList.css';

function SpeakerIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" className="channel-icon-svg">
      <path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02z"/>
    </svg>
  );
}

export default function ChannelList({ channels, currentChannel, onSelectChannel, onCreateChannel, voiceState, mutedUsers, speakingUsers, currentVoiceKey, onJoinVoice }) {
  const [creating, setCreating] = useState(false);
  const [createType, setCreateType] = useState('text');
  const [name, setName] = useState('');

  const textChannels = channels.filter(ch => ch.type !== 'voice');
  const voiceChannels = channels.filter(ch => ch.type === 'voice');

  const handleCreate = (e) => {
    e.preventDefault();
    const trimmed = name.trim();
    const type = createType; // capture before reset
    if (!trimmed) return;
    onCreateChannel(trimmed, type);
    setName('');
    setCreating(false);
    setCreateType('text');
  };

  return (
    <div className="channel-list">
      {/* Text channels */}
      <div className="channel-list-header">
        <span>Text Channels</span>
        <button className="channel-add-btn" title="Add channel" onClick={() => { setCreateType('text'); setCreating(true); }}>+</button>
      </div>
      <ul className="channel-list-ul">
        {textChannels.map((ch) => (
          <li key={ch.id}>
            <button
              className={`channel-item ${currentChannel?.id === ch.id ? 'active' : ''}`}
              onClick={() => onSelectChannel(ch)}
            >
              <span className="channel-icon">#</span>
              <span className="channel-name">{ch.name}</span>
            </button>
          </li>
        ))}
        {creating && createType === 'text' && (
          <li>
            <form className="channel-create-form" onSubmit={handleCreate}>
              <span className="channel-icon">#</span>
              <input
                className="channel-create-input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="new-channel"
                maxLength={32}
                autoFocus
                onKeyDown={(e) => e.key === 'Escape' && (setCreating(false), setName(''))}
              />
            </form>
          </li>
        )}
      </ul>

      {/* Voice channels */}
      <div className="channel-list-header" style={{ marginTop: '12px' }}>
        <span>Voice Channels</span>
        <button className="channel-add-btn" title="Add voice channel" onClick={() => { setCreateType('voice'); setCreating(true); }}>+</button>
      </div>
      <ul className="channel-list-ul">
        {voiceChannels.map((ch) => {
          const key = `${ch.serverId || ''}-${ch.id}`;
          // Find members using the channelKey from voiceState
          const members = Object.entries(voiceState || {}).find(([k]) => k.endsWith(`-${ch.id}`))?.[1] || [];
          const isActive = currentVoiceKey && currentVoiceKey.endsWith(`-${ch.id}`);

          return (
            <li key={ch.id}>
              <button
                className={`channel-item voice-channel-item ${isActive ? 'active' : ''}`}
                onClick={() => onJoinVoice(ch)}
              >
                <SpeakerIcon />
                <span className="channel-name">{ch.name}</span>
                {members.length > 0 && (
                  <span className="voice-member-count">{members.length}</span>
                )}
              </button>
              {members.length > 0 && (
                <ul className="voice-members-list">
                  {members.map((m) => {
                    const isMuted = mutedUsers?.[m.userId];
                    const isSpeaking = !isMuted && speakingUsers?.[m.userId];
                    const micState = isMuted ? 'muted' : isSpeaking ? 'speaking' : 'idle';
                    return (
                      <li key={m.userId} className="voice-member">
                        <div className={`voice-member-avatar ${isSpeaking ? 'speaking' : ''}`} style={{ background: m.color }}>
                          {m.username.slice(0, 1).toUpperCase()}
                        </div>
                        <span className="voice-member-name">{m.username}</span>
                        <span className={`voice-member-mic ${micState}`} title={isMuted ? 'Muted' : isSpeaking ? 'Speaking' : 'In voice'}>
                          {isMuted ? (
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
                              <path d="M19 11h-1.7c0 .74-.16 1.43-.43 2.05l1.23 1.23c.56-.98.9-2.09.9-3.28zm-4.02.17c0-.06.02-.11.02-.17V5c0-1.66-1.34-3-3-3S9 3.34 9 5v.18l5.98 5.99zM4.27 3L3 4.27l6.01 6.01V11c0 1.66 1.33 3 2.99 3 .22 0 .44-.03.65-.08l1.66 1.66c-.71.33-1.5.52-2.31.52-2.76 0-5.3-2.1-5.3-5.1H5c0 3.41 2.72 6.23 6 6.72V21h2v-3.28c.91-.13 1.77-.45 2.54-.9L19.73 21 21 19.73 4.27 3z"/>
                            </svg>
                          ) : (
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
                              <path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3zm-1-9c0-.55.45-1 1-1s1 .45 1 1v6c0 .55-.45 1-1 1s-1-.45-1-1V5zm6 6c0 2.76-2.24 5-5 5s-5-2.24-5-5H5c0 3.53 2.61 6.43 6 6.92V21h2v-3.08c3.39-.49 6-3.39 6-6.92h-2z"/>
                            </svg>
                          )}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </li>
          );
        })}
        {creating && createType === 'voice' && (
          <li>
            <form className="channel-create-form" onSubmit={handleCreate}>
              <SpeakerIcon />
              <input
                className="channel-create-input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Voice Channel"
                maxLength={32}
                autoFocus
                onKeyDown={(e) => e.key === 'Escape' && (setCreating(false), setName(''))}
              />
            </form>
          </li>
        )}
      </ul>
    </div>
  );
}
