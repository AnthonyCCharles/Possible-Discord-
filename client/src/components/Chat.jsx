import { useRef, useEffect, useCallback } from 'react';
import './Chat.css';

const GROUP_THRESHOLD_MS = 7 * 60 * 1000; // 7 min

function formatTime(iso) {
  const d = new Date(iso);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  if (sameDay) return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ' ' +
    d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatShortTime(iso) {
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function isNewGroup(msg, prev) {
  if (!prev) return true;
  if (msg.userId !== prev.userId) return true;
  return new Date(msg.timestamp) - new Date(prev.timestamp) > GROUP_THRESHOLD_MS;
}

function formatTyping(userIds, users, currentUser) {
  const others = userIds.filter((id) => id !== currentUser?.id);
  if (!others.length) return null;
  const names = others.map((id) => users?.find((x) => x.id === id)?.username ?? 'Someone');
  if (names.length === 1) return `${names[0]} is typing…`;
  if (names.length === 2) return `${names[0]} and ${names[1]} are typing…`;
  return 'Several people are typing…';
}

export default function Chat({ channel, messages, typingUsers = [], currentUser, users, onSendMessage, onTyping }) {
  const inputRef = useRef(null);
  const bottomRef = useRef(null);
  const typingActive = useRef(false);
  const typingTimeout = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const stopTyping = useCallback(() => {
    if (typingActive.current) { typingActive.current = false; onTyping?.(false); }
    clearTimeout(typingTimeout.current);
  }, [onTyping]);

  const handleInput = () => {
    if (!typingActive.current) { typingActive.current = true; onTyping?.(true); }
    clearTimeout(typingTimeout.current);
    typingTimeout.current = setTimeout(stopTyping, 3000);
  };

  const handleSubmit = (e) => {
    e?.preventDefault();
    const content = inputRef.current?.value;
    if (content?.trim()) {
      stopTyping();
      onSendMessage(content);
      inputRef.current.value = '';
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSubmit(); }
  };

  useEffect(() => {
    stopTyping();
    inputRef.current?.focus();
  }, [channel.id]);

  const typingLabel = formatTyping(typingUsers, users, currentUser);

  return (
    <>
      <header className="chat-header">
        <span className="chat-header-icon">#</span>
        <h1 className="chat-header-title">{channel.name}</h1>
      </header>

      <div className="chat-messages">
        {messages.length === 0 && (
          <div className="chat-welcome">
            <div className="chat-welcome-icon">#</div>
            <h2>Welcome to #{channel.name}</h2>
            <p>This is the start of the #{channel.name} channel.</p>
          </div>
        )}

        {messages.map((msg, i) => {
          const prev = i > 0 ? messages[i - 1] : null;
          const isFirst = isNewGroup(msg, prev);

          return (
            <div
              key={msg.id}
              className={`message-group ${isFirst ? 'first-in-group' : 'continued'}`}
            >
              {isFirst ? (
                <div className="message-avatar" style={{ background: msg.color }}>
                  {msg.username.slice(0, 1).toUpperCase()}
                </div>
              ) : (
                <span className="message-timestamp-inline">{formatShortTime(msg.timestamp)}</span>
              )}
              <div className="message-body">
                {isFirst && (
                  <div className="message-meta">
                    <span className="message-username" style={{ color: msg.color }}>
                      {msg.username}
                    </span>
                    <span className="message-time">{formatTime(msg.timestamp)}</span>
                  </div>
                )}
                <div className="message-content">{msg.content}</div>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      <div className="chat-footer">
        <div className="chat-typing">
          {typingLabel && (
            <>
              <span className="typing-dots"><span /><span /><span /></span>
              <span>{typingLabel}</span>
            </>
          )}
        </div>
        <div className="chat-input-box">
          <button className="chat-input-attach" aria-label="Attach file" title="Attach">
            +
          </button>
          <input
            ref={inputRef}
            type="text"
            className="chat-input"
            placeholder={`Message #${channel.name}`}
            maxLength={2000}
            onInput={handleInput}
            onKeyDown={handleKeyDown}
          />
          <div className="chat-input-actions">
            <button className="chat-icon-btn" aria-label="GIF" title="GIF">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                <path d="M11.5 9H13v6h-1.5V9zM9 9H6c-.6 0-1 .5-1 1v4c0 .5.4 1 1 1h3c.6 0 1-.5 1-1v-2H8.5v1.5h-2v-3H10V10c0-.5-.4-1-1-1zm10 1.5V9h-4.5v6H16v-2h2v-1.5h-2v-1H19z"/>
              </svg>
            </button>
            <button className="chat-icon-btn" aria-label="Emoji" title="Emoji">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm3.5-9c.83 0 1.5-.67 1.5-1.5S16.33 8 15.5 8 14 8.67 14 9.5s.67 1.5 1.5 1.5zm-7 0c.83 0 1.5-.67 1.5-1.5S9.33 8 8.5 8 7 8.67 7 9.5 7.67 11 8.5 11zm3.5 6.5c2.33 0 4.31-1.46 5.11-3.5H6.89c.8 2.04 2.78 3.5 5.11 3.5z"/>
              </svg>
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
