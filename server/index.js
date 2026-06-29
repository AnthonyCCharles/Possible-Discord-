const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const { v4: uuidv4 } = require('uuid');
const bcrypt = require('bcryptjs');
const fs = require('fs');
const path = require('path');

const app = express();
app.use(cors({ origin: /^http:\/\/localhost(:\d+)?$/ }));
const server = http.createServer(app);

const io = new Server(server, {
  cors: { origin: /^http:\/\/localhost(:\d+)?$/, methods: ['GET', 'POST'] }
});

const PORT = 3001;
const DATA_FILE = path.join(__dirname, 'data.json');
const MAX_MESSAGE_LENGTH = 2000;
const MAX_USERNAME_LENGTH = 32;
const SALT_ROUNDS = 10;
const TYPING_TIMEOUT_MS = 4000;

// ── Persistence ──────────────────────────────────────────────────────────────

function loadData() {
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    const d = JSON.parse(raw);
    return {
      messages: d.messages || {},
      accounts: d.accounts || {},
      servers: d.servers || null,
    };
  } catch {
    return { messages: {}, accounts: {}, servers: null };
  }
}

function saveData() {
  fs.writeFileSync(DATA_FILE, JSON.stringify({ messages, accounts, servers }, null, 2));
}

const { messages, accounts, servers: savedServers } = loadData();

const servers = savedServers || [
  {
    id: 'main',
    name: 'Possible',
    channels: [
      { id: 'general', name: 'general', type: 'text' },
      { id: 'random', name: 'random', type: 'text' },
      { id: 'voice-general', name: 'General', type: 'voice' },
    ],
  },
];

// Migrate: add default voice channel to servers that have none
servers.forEach(srv => {
  const hasVoice = srv.channels.some(ch => ch.type === 'voice');
  if (!hasVoice) {
    srv.channels.push({ id: uuidv4().slice(0, 8), name: 'General', type: 'voice' });
  }
});

// Ensure message arrays exist for text channels only
servers.forEach(srv =>
  srv.channels.forEach(ch => {
    if (ch.type === 'text') {
      const key = `${srv.id}-${ch.id}`;
      if (!messages[key]) messages[key] = [];
    }
  })
);

if (!savedServers) saveData();
else saveData(); // save migration changes

// ── In-memory runtime state ───────────────────────────────────────────────────

const sessions = new Map();   // token -> user
const socketUsers = new Map(); // socketId -> user
const typingTimers = new Map(); // `${channelKey}:${userId}` -> timeout
// voiceRooms: channelKey -> Map<socketId, { userId, username, color }>
const voiceRooms = new Map();

// ── Helpers ───────────────────────────────────────────────────────────────────

function getChannelKey(serverId, channelId) {
  return `${serverId}-${channelId}`;
}

function leaveAllChannels(socket) {
  socket.rooms.forEach(room => {
    if (room !== socket.id) socket.leave(room);
  });
}

function isUsernameTaken(username) {
  return Object.keys(accounts).some(
    u => u.toLowerCase() === username.toLowerCase()
  );
}

function getOnlineUsers() {
  return Array.from(socketUsers.values());
}

function getVoiceState() {
  const state = {};
  voiceRooms.forEach((members, key) => {
    state[key] = Array.from(members.entries()).map(([socketId, u]) => ({ socketId, ...u }));
  });
  return state;
}

function clearTyping(channelKey, userId) {
  const timerKey = `${channelKey}:${userId}`;
  const timer = typingTimers.get(timerKey);
  if (timer) { clearTimeout(timer); typingTimers.delete(timerKey); }
}

function broadcastTyping(channelKey) {
  const typing = [];
  typingTimers.forEach((_, key) => {
    const [kChannel, kUser] = key.split(':');
    if (kChannel === channelKey) typing.push(kUser);
  });
  io.to(channelKey).emit('typing-update', typing);
}

function handleLeaveVoice(socket, channelKey) {
  const room = voiceRooms.get(channelKey);
  if (!room || !room.has(socket.id)) return;
  room.delete(socket.id);
  if (room.size === 0) voiceRooms.delete(channelKey);
  socket.leave(`voice:${channelKey}`);
  io.emit('voice-user-left', { socketId: socket.id, channelKey });
}

// ── Socket ────────────────────────────────────────────────────────────────────

io.on('connection', (socket) => {

  // ── Auth ──
  socket.on('auth', async ({ action, username, password, token }) => {
    try {
      if (action === 'resume' && token) {
        const user = sessions.get(token);
        if (!user) { socket.emit('auth-error', 'Session expired. Please log in.'); return; }
        socketUsers.set(socket.id, user);
        socket.emit('auth-ok', { user, token, servers, users: getOnlineUsers(), voiceState: getVoiceState() });
        socket.broadcast.emit('user-joined', user);
        return;
      }

      if (!username || !password) { socket.emit('auth-error', 'Username and password required.'); return; }
      const trimName = username.trim().slice(0, MAX_USERNAME_LENGTH);
      if (!trimName) { socket.emit('auth-error', 'Username cannot be empty.'); return; }

      if (action === 'register') {
        if (isUsernameTaken(trimName)) { socket.emit('auth-error', 'Username is already taken.'); return; }
        const colors = ['#5865F2', '#57F287', '#FEE75C', '#ED4245', '#EB459E'];
        const user = { id: uuidv4().slice(0, 8), username: trimName, color: colors[Math.floor(Math.random() * colors.length)] };
        const hash = await bcrypt.hash(password, SALT_ROUNDS);
        accounts[trimName] = { ...user, passwordHash: hash };
        saveData();
        const newToken = uuidv4();
        sessions.set(newToken, user);
        socketUsers.set(socket.id, user);
        socket.emit('auth-ok', { user, token: newToken, servers, users: getOnlineUsers(), voiceState: getVoiceState() });
        socket.broadcast.emit('user-joined', user);

      } else if (action === 'login') {
        const account = Object.values(accounts).find(a => a.username.toLowerCase() === trimName.toLowerCase());
        if (!account) { socket.emit('auth-error', 'Invalid username or password.'); return; }
        const match = await bcrypt.compare(password, account.passwordHash);
        if (!match) { socket.emit('auth-error', 'Invalid username or password.'); return; }
        const user = { id: account.id, username: account.username, color: account.color };
        const newToken = uuidv4();
        sessions.set(newToken, user);
        socketUsers.set(socket.id, user);
        socket.emit('auth-ok', { user, token: newToken, servers, users: getOnlineUsers(), voiceState: getVoiceState() });
        socket.broadcast.emit('user-joined', user);
      }
    } catch {
      socket.emit('auth-error', 'Server error. Please try again.');
    }
  });

  // ── Text channel join ──
  socket.on('join-channel', ({ serverId, channelId }) => {
    leaveAllChannels(socket);
    const key = getChannelKey(serverId, channelId);
    socket.join(key);
    if (!messages[key]) messages[key] = [];
    socket.emit('channel-messages', messages[key]);
  });

  // ── Messaging ──
  socket.on('send-message', ({ serverId, channelId, content }) => {
    const user = socketUsers.get(socket.id);
    if (!user) return;
    if (typeof content !== 'string') return;
    const trimmed = content.trim();
    if (!trimmed || trimmed.length > MAX_MESSAGE_LENGTH) return;
    const key = getChannelKey(serverId, channelId);
    clearTyping(key, user.id);
    broadcastTyping(key);
    if (!messages[key]) messages[key] = [];
    const msg = { id: uuidv4(), userId: user.id, username: user.username, color: user.color, content: trimmed, timestamp: new Date().toISOString() };
    messages[key].push(msg);
    saveData();
    io.to(key).emit('new-message', msg);
  });

  // ── Typing ──
  socket.on('typing-start', ({ serverId, channelId }) => {
    const user = socketUsers.get(socket.id);
    if (!user) return;
    const key = getChannelKey(serverId, channelId);
    const timerKey = `${key}:${user.id}`;
    clearTyping(key, user.id);
    const timer = setTimeout(() => { typingTimers.delete(timerKey); broadcastTyping(key); }, TYPING_TIMEOUT_MS);
    typingTimers.set(timerKey, timer);
    broadcastTyping(key);
  });

  socket.on('typing-stop', ({ serverId, channelId }) => {
    const user = socketUsers.get(socket.id);
    if (!user) return;
    const key = getChannelKey(serverId, channelId);
    clearTyping(key, user.id);
    broadcastTyping(key);
  });

  // ── Voice: join ──
  socket.on('join-voice', ({ serverId, channelId }) => {
    const user = socketUsers.get(socket.id);
    if (!user) return;
    const key = getChannelKey(serverId, channelId);

    // Leave any current voice channel first
    voiceRooms.forEach((_, channelKey) => handleLeaveVoice(socket, channelKey));

    if (!voiceRooms.has(key)) voiceRooms.set(key, new Map());
    const room = voiceRooms.get(key);

    // Send joiner the list of existing members (with their socketIds for WebRTC)
    const existing = Array.from(room.entries()).map(([sid, u]) => ({ socketId: sid, ...u }));
    socket.emit('voice-room-state', existing);

    // Add self to room
    room.set(socket.id, { userId: user.id, username: user.username, color: user.color });
    socket.join(`voice:${key}`);

    // Tell everyone this user joined (include socketId so peers can initiate WebRTC)
    io.emit('voice-user-joined', { socketId: socket.id, userId: user.id, username: user.username, color: user.color, channelKey: key });
  });

  // ── Voice: leave ──
  socket.on('leave-voice', ({ serverId, channelId }) => {
    const key = getChannelKey(serverId, channelId);
    handleLeaveVoice(socket, key);
  });

  // ── Voice: mute state broadcast ──
  socket.on('voice-mute', ({ muted }) => {
    const user = socketUsers.get(socket.id);
    if (!user) return;
    io.emit('voice-mute-update', { userId: user.id, muted });
  });

  socket.on('voice-speaking', ({ speaking }) => {
    const user = socketUsers.get(socket.id);
    if (!user) return;
    io.emit('voice-speaking-update', { userId: user.id, speaking });
  });

  // ── WebRTC signaling (server just forwards) ──
  socket.on('voice-offer', ({ to, offer }) => {
    io.to(to).emit('voice-offer', { from: socket.id, offer });
  });
  socket.on('voice-answer', ({ to, answer }) => {
    io.to(to).emit('voice-answer', { from: socket.id, answer });
  });
  socket.on('voice-ice', ({ to, candidate }) => {
    io.to(to).emit('voice-ice', { from: socket.id, candidate });
  });

  // ── Username change ──
  socket.on('set-username', (newUsername) => {
    const user = socketUsers.get(socket.id);
    if (!user) return;
    if (typeof newUsername !== 'string') return;
    const trimmed = newUsername.trim().slice(0, MAX_USERNAME_LENGTH);
    if (!trimmed) return;
    const taken = Object.values(accounts).some(a => a.id !== user.id && a.username.toLowerCase() === trimmed.toLowerCase());
    if (taken) { socket.emit('username-error', 'That username is already taken.'); return; }
    const oldUsername = user.username;
    const account = accounts[oldUsername];
    if (account) { delete accounts[oldUsername]; account.username = trimmed; accounts[trimmed] = account; saveData(); }
    user.username = trimmed;
    socket.emit('username-ok', trimmed);
    socket.broadcast.emit('user-updated', user);
  });

  // ── Create server ──
  socket.on('create-server', ({ name }) => {
    if (typeof name !== 'string') return;
    const trimmed = name.trim().slice(0, 32);
    if (!trimmed) return;
    const newServer = {
      id: uuidv4().slice(0, 8),
      name: trimmed,
      channels: [
        { id: uuidv4().slice(0, 8), name: 'general', type: 'text' },
        { id: uuidv4().slice(0, 8), name: 'General', type: 'voice' },
      ],
    };
    servers.push(newServer);
    saveData();
    io.emit('server-created', newServer);
  });

  // ── Create channel ──
  socket.on('create-channel', ({ serverId, name, type }) => {
    if (typeof name !== 'string') return;
    const channelType = type === 'voice' ? 'voice' : 'text';
    const rawName = name.trim().slice(0, 32);
    if (!rawName) return;
    const formattedName = channelType === 'text'
      ? rawName.toLowerCase().replace(/\s+/g, '-')
      : rawName;
    const srv = servers.find(s => s.id === serverId);
    if (!srv) return;
    const newChannel = { id: uuidv4().slice(0, 8), name: formattedName, type: channelType };
    srv.channels.push(newChannel);
    saveData();
    io.emit('channel-created', { serverId, channel: newChannel });
  });

  // ── Disconnect ──
  socket.on('disconnect', () => {
    const user = socketUsers.get(socket.id);
    if (user) {
      socketUsers.delete(socket.id);
      io.emit('user-left', user);

      // Leave all voice channels
      voiceRooms.forEach((_, channelKey) => handleLeaveVoice(socket, channelKey));

      // Clear typing timers
      const affectedChannels = new Set();
      typingTimers.forEach((_, key) => {
        if (key.endsWith(`:${user.id}`)) affectedChannels.add(key.slice(0, key.lastIndexOf(':')));
      });
      affectedChannels.forEach(channelKey => { clearTyping(channelKey, user.id); broadcastTyping(channelKey); });
    }
  });
});

server.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
