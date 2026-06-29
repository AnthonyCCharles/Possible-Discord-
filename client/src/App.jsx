import { useState, useEffect, useRef } from 'react';
import { io } from 'socket.io-client';
import ServerList from './components/ServerList';
import ChannelList from './components/ChannelList';
import Chat from './components/Chat';
import UserPanel from './components/UserPanel';
import Auth from './components/Auth';
import VoiceBar from './components/VoiceBar';
import { useVoice } from './hooks/useVoice';
import './App.css';

const socket = io('http://localhost:3001', { autoConnect: true });

export default function App() {
  const [authed, setAuthed] = useState(false);
  const [authError, setAuthError] = useState('');
  const [servers, setServers] = useState([]);
  const [currentServer, setCurrentServer] = useState(null);
  const [currentChannel, setCurrentChannel] = useState(null);
  const [user, setUser] = useState(null);
  const [users, setUsers] = useState([]);
  const [messages, setMessages] = useState([]);
  const [typingUsers, setTypingUsers] = useState([]);
  const [connected, setConnected] = useState(true);
  const [voiceState, setVoiceState] = useState({}); // channelKey -> [{ userId, username, color }]
  const [currentVoiceChannel, setCurrentVoiceChannel] = useState(null); // { serverId, channelId, name }
  const [mutedUsers, setMutedUsers] = useState({}); // userId -> bool

  const currentChannelRef = useRef(null);
  const currentServerRef = useRef(null);
  const userRef = useRef(null);

  useEffect(() => { currentChannelRef.current = currentChannel; }, [currentChannel]);
  useEffect(() => { currentServerRef.current = currentServer; }, [currentServer]);
  useEffect(() => { userRef.current = user; }, [user]);

  const [speakingUsers, setSpeakingUsers] = useState({});

  const voice = useVoice(socket, user, (isSpeaking) => {
    socket.emit('voice-speaking', { speaking: isSpeaking });
    setSpeakingUsers((prev) => ({ ...prev, [userRef.current?.id]: isSpeaking }));
  });
  const voiceRef = useRef(voice);
  useEffect(() => { voiceRef.current = voice; });

  // Try session resume once connected
  useEffect(() => {
    const tryResume = () => {
      const token = localStorage.getItem('chat-token');
      if (token) socket.emit('auth', { action: 'resume', token });
    };
    if (socket.connected) {
      tryResume();
    } else {
      socket.once('connect', tryResume);
    }
  }, []);

  useEffect(() => {
    socket.on('connect', () => {
      setConnected(true);
      const token = localStorage.getItem('chat-token');
      if (token) socket.emit('auth', { action: 'resume', token });
    });

    socket.on('disconnect', () => setConnected(false));

    socket.on('auth-ok', ({ user: u, token, servers: srvs, users: onlineUsers, voiceState: vs }) => {
      localStorage.setItem('chat-token', token);
      setUser(u);
      setServers(srvs);
      setUsers(onlineUsers);
      setVoiceState(vs || {});
      setAuthError('');
      setAuthed(true);

      const ch = currentChannelRef.current;
      const srv = currentServerRef.current;
      if (ch && srv) {
        socket.emit('join-channel', { serverId: srv.id, channelId: ch.id });
      } else if (srvs?.[0]) {
        const firstSrv = srvs[0];
        setCurrentServer(firstSrv);
        const firstText = firstSrv.channels?.find(c => c.type !== 'voice');
        if (firstText) setCurrentChannel(firstText);
      }
    });

    socket.on('auth-error', (msg) => {
      localStorage.removeItem('chat-token');
      setAuthError(msg);
      setAuthed(false);
    });

    socket.on('channel-messages', (msgs) => setMessages(msgs || []));
    socket.on('new-message', (msg) => setMessages((m) => [...m, msg]));
    socket.on('typing-update', (userIds) => setTypingUsers(userIds));

    socket.on('user-joined', (u) =>
      setUsers((prev) => prev.some((x) => x.id === u.id) ? prev : [...prev, u])
    );
    socket.on('user-updated', (u) =>
      setUsers((prev) => prev.map((x) => (x.id === u.id ? u : x)))
    );
    socket.on('user-left', (u) =>
      setUsers((prev) => prev.filter((x) => x.id !== u.id))
    );

    socket.on('server-created', (srv) => setServers((prev) => [...prev, srv]));
    socket.on('channel-created', ({ serverId, channel }) =>
      setServers((prev) =>
        prev.map((s) => s.id === serverId ? { ...s, channels: [...s.channels, channel] } : s)
      )
    );

    // ── Voice presence events ──
    socket.on('voice-user-joined', ({ socketId, userId, username, color, channelKey }) => {
      setVoiceState((prev) => {
        const current = prev[channelKey] || [];
        if (current.some(m => m.socketId === socketId)) return prev;
        return { ...prev, [channelKey]: [...current, { socketId, userId, username, color }] };
      });
      voiceRef.current.handleVoiceUserJoined({ socketId, userId, username, color });
    });

    socket.on('voice-user-left', ({ socketId, channelKey }) => {
      setVoiceState((prev) => {
        const current = prev[channelKey] || [];
        return { ...prev, [channelKey]: current.filter(m => m.socketId !== socketId) };
      });
      voiceRef.current.handleVoiceUserLeft({ socketId });
    });

    socket.on('voice-mute-update', ({ userId, muted }) =>
      setMutedUsers((prev) => ({ ...prev, [userId]: muted }))
    );
    socket.on('voice-speaking-update', ({ userId, speaking }) =>
      setSpeakingUsers((prev) => ({ ...prev, [userId]: speaking }))
    );

    socket.on('voice-room-state', (members) => voiceRef.current.handleVoiceRoomState(members));
    socket.on('voice-offer', (data) => voiceRef.current.handleOffer(data));
    socket.on('voice-answer', (data) => voiceRef.current.handleAnswer(data));
    socket.on('voice-ice', (data) => voiceRef.current.handleIce(data));

    return () => {
      socket.off('connect');
      socket.off('disconnect');
      socket.off('auth-ok');
      socket.off('auth-error');
      socket.off('channel-messages');
      socket.off('new-message');
      socket.off('typing-update');
      socket.off('user-joined');
      socket.off('user-updated');
      socket.off('user-left');
      socket.off('server-created');
      socket.off('channel-created');
      socket.off('voice-user-joined');
      socket.off('voice-user-left');
      socket.off('voice-mute-update');
      socket.off('voice-speaking-update');
      socket.off('voice-room-state');
      socket.off('voice-offer');
      socket.off('voice-answer');
      socket.off('voice-ice');
    };
  }, []);

  // Join text channel
  useEffect(() => {
    if (!currentServer || !currentChannel) return;
    socket.emit('join-channel', { serverId: currentServer.id, channelId: currentChannel.id });
    setTypingUsers([]);
  }, [currentServer, currentChannel]);

  // Keep currentServer in sync when channels are added
  useEffect(() => {
    if (!currentServer) return;
    const updated = servers.find((s) => s.id === currentServer.id);
    if (updated) setCurrentServer(updated);
  }, [servers]);

  const handleAuth = ({ action, username, password }) => {
    if (!socket.connected) {
      setAuthError('Not connected to server. Make sure the server is running and refresh the page.');
      return;
    }
    setAuthError('');
    socket.emit('auth', { action, username, password });
  };

  const sendMessage = (content) => {
    if (!content.trim() || !currentServer || !currentChannel) return;
    socket.emit('send-message', { serverId: currentServer.id, channelId: currentChannel.id, content });
  };

  const sendTyping = (isTyping) => {
    if (!currentServer || !currentChannel) return;
    socket.emit(isTyping ? 'typing-start' : 'typing-stop', {
      serverId: currentServer.id, channelId: currentChannel.id,
    });
  };

  const setUsername = (username, onError) => {
    socket.once('username-ok', (confirmed) => setUser((u) => u ? { ...u, username: confirmed } : u));
    socket.once('username-error', (msg) => onError?.(msg));
    socket.emit('set-username', username);
  };

  const handleSignOut = () => {
    localStorage.removeItem('chat-token');
    setAuthed(false);
    setUser(null);
    setUsers([]);
    setServers([]);
    setMessages([]);
    setCurrentServer(null);
    setCurrentChannel(null);
    setCurrentVoiceChannel(null);
    setAuthError('');
  };

  const createServer = (name) => socket.emit('create-server', { name });

  const createChannel = (name, type) => {
    if (!currentServer) return;
    socket.emit('create-channel', { serverId: currentServer.id, name, type });
  };

  const handleJoinVoice = async (channel) => {
    if (!currentServer) return;
    // Toggle: if already in this channel, leave
    const key = `${currentServer.id}-${channel.id}`;
    if (currentVoiceChannel && `${currentVoiceChannel.serverId}-${currentVoiceChannel.channelId}` === key) {
      handleLeaveVoice();
      return;
    }
    try {
      await voice.joinVoice(currentServer.id, channel.id);
      setCurrentVoiceChannel({ serverId: currentServer.id, channelId: channel.id, name: channel.name });
    } catch {
      alert('Could not access microphone. Please allow microphone access and try again.');
    }
  };

  const handleLeaveVoice = () => {
    if (!currentVoiceChannel) return;
    voice.leaveVoice(currentVoiceChannel.serverId, currentVoiceChannel.channelId);
    setCurrentVoiceChannel(null);

    // Remove self from local voiceState
    const key = `${currentVoiceChannel.serverId}-${currentVoiceChannel.channelId}`;
    setVoiceState((prev) => ({
      ...prev,
      [key]: (prev[key] || []).filter(m => m.userId !== user?.id),
    }));
  };

  const currentVoiceKey = currentVoiceChannel
    ? `${currentVoiceChannel.serverId}-${currentVoiceChannel.channelId}`
    : null;

  if (!authed) {
    return <Auth onAuth={handleAuth} error={authError} />;
  }

  return (
    <div className="app">
      {!connected && <div className="reconnect-banner">Disconnected — reconnecting…</div>}
      <ServerList
        servers={servers}
        currentServer={currentServer}
        onSelectServer={setCurrentServer}
        onCreateServer={createServer}
      />
      <aside className="channel-sidebar">
        {currentServer && (
          <>
            <header className="server-header">
              <h2>{currentServer.name}</h2>
              <span className="server-header-caret">⌄</span>
            </header>
            <ChannelList
              channels={currentServer.channels || []}
              currentChannel={currentChannel}
              onSelectChannel={setCurrentChannel}
              onCreateChannel={createChannel}
              voiceState={voiceState}
              mutedUsers={mutedUsers}
              speakingUsers={speakingUsers}
              currentVoiceKey={currentVoiceKey}
              onJoinVoice={handleJoinVoice}
            />
          </>
        )}
        {currentVoiceChannel && (
          <VoiceBar
            channelName={currentVoiceChannel.name}
            onLeave={handleLeaveVoice}
            onToggleMute={() => {
          const nowMuted = voice.toggleMute();
          socket.emit('voice-mute', { muted: nowMuted });
          setMutedUsers((prev) => ({ ...prev, [user?.id]: nowMuted }));
          return nowMuted;
        }}
          />
        )}
      </aside>
      <main className="main-content">
        {currentChannel ? (
          <Chat
            channel={currentChannel}
            messages={messages}
            typingUsers={typingUsers}
            currentUser={user}
            users={users}
            onSendMessage={sendMessage}
            onTyping={sendTyping}
          />
        ) : (
          <div className="no-channel">
            <div className="no-channel-icon">#</div>
            <p>Select a channel to start chatting</p>
          </div>
        )}
      </main>
      <UserPanel user={user} users={users} onSetUsername={setUsername} onSignOut={handleSignOut} />
    </div>
  );
}
