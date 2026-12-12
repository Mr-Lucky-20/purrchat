const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  },
  pingTimeout: 60000,
  pingInterval: 25000
});

const PORT = process.env.PORT || 3000;
const MAX_HISTORY = 80;
const MAX_MESSAGE_LEN = 800;
const MAX_DATA_URL_LEN = 120000;

// In-memory store per room (auto-cleaned when empty for a while)
const rooms = new Map();

function sanitizeRoomId(raw) {
  if (!raw || typeof raw !== 'string') return 'meow-lounge';
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32);
  return cleaned || 'meow-lounge';
}

function getOrCreateRoom(roomId) {
  if (!rooms.has(roomId)) {
    rooms.set(roomId, {
      id: roomId,
      messages: [],
      users: new Map()
    });
  }
  return rooms.get(roomId);
}

function sanitizeDataUrl(raw) {
  if (typeof raw !== 'string') return null;
  if (!/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(raw)) {
    return null;
  }
  return raw.length <= MAX_DATA_URL_LEN ? raw : null;
}

function getRoomUserList(room) {
  return Array.from(room.users.values()).map((u) => ({
    id: u.id,
    name: u.name,
    igHandle: u.igHandle,
    catId: u.catId,
    pfp: u.pfp || null
  }));
}

app.use(express.static(path.join(__dirname, 'public')));

app.get('/health', (_req, res) => {
  res.status(200).json({
    status: 'purring',
    uptime: Math.floor(process.uptime()),
    activeRooms: rooms.size
  });
});

// Support clean invite URLs like /r/my-cat-club
app.get('/r/:roomId', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

io.on('connection', (socket) => {
  let currentRoomId = null;

  socket.on('join-room', (payload = {}) => {
    const roomId = sanitizeRoomId(payload.roomId);
    const name = String(payload.name || 'Mystery Kitty').trim().slice(0, 24) || 'Mystery Kitty';
    const igHandle = String(payload.igHandle || '').trim().replace(/^@+/, '').slice(0, 30);
    const catId = String(payload.catId || 'mochi').slice(0, 20);
    const pfp = sanitizeDataUrl(payload.pfp);

    // Leave previous room if any
    if (currentRoomId && rooms.has(currentRoomId)) {
      const prevRoom = rooms.get(currentRoomId);
      const leavingUser = prevRoom.users.get(socket.id);
      prevRoom.users.delete(socket.id);
      socket.leave(currentRoomId);
      if (leavingUser) {
        io.to(currentRoomId).emit('room-users', getRoomUserList(prevRoom));
        io.to(currentRoomId).emit('system-notice', {
          text: `${leavingUser.name} padded out of the room`,
          type: 'leave',
          ts: Date.now()
        });
      }
    }

    currentRoomId = roomId;
    const room = getOrCreateRoom(roomId);
    const user = { id: socket.id, name, igHandle, catId, pfp };
    room.users.set(socket.id, user);
    socket.join(roomId);

    // Send room history & current users to joiner
    socket.emit('room-joined', {
      roomId,
      selfId: socket.id,
      history: room.messages,
      users: getRoomUserList(room)
    });

    // Notify everyone in room
    io.to(roomId).emit('room-users', getRoomUserList(room));
    socket.to(roomId).emit('system-notice', {
      text: `${name}${igHandle ? ` (@${igHandle})` : ''} pounced into the chat!`,
      type: 'join',
      catId,
      ts: Date.now()
    });
  });

  socket.on('send-message', (payload = {}) => {
    if (!currentRoomId || !rooms.has(currentRoomId)) return;
    const room = rooms.get(currentRoomId);
    const user = room.users.get(socket.id);
    if (!user) return;

    const text = String(payload.text || '').trim().slice(0, MAX_MESSAGE_LEN);
    const sticker = payload.sticker ? String(payload.sticker).slice(0, 32) : null;
    const stickerImage = sanitizeDataUrl(payload.stickerImage);
    const customAnim =
      payload.customAnim && typeof payload.customAnim === 'object'
        ? {
            style: String(payload.customAnim.style || 'rain').slice(0, 20),
            emoji: String(payload.customAnim.emoji || '🐾').slice(0, 12),
            caption: String(payload.customAnim.caption || '').trim().slice(0, 32),
            image: sanitizeDataUrl(payload.customAnim.image)
          }
        : null;

    if (!text && !sticker && !stickerImage && !customAnim) return;

    const msg = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      senderId: socket.id,
      name: user.name,
      igHandle: user.igHandle,
      catId: user.catId,
      pfp: user.pfp || null,
      text,
      sticker,
      stickerImage,
      animHint: payload.animHint || null,
      customAnim,
      reactions: {},
      ts: Date.now()
    };

    room.messages.push(msg);
    if (room.messages.length > MAX_HISTORY) {
      room.messages.shift();
    }

    io.to(currentRoomId).emit('new-message', msg);
  });

  socket.on('react-message', ({ messageId, emoji } = {}) => {
    if (!currentRoomId || !rooms.has(currentRoomId)) return;
    const room = rooms.get(currentRoomId);
    const msg = room.messages.find((m) => m.id === messageId);
    if (!msg || !emoji) return;

    const safeEmoji = String(emoji).slice(0, 8);
    if (!msg.reactions[safeEmoji]) {
      msg.reactions[safeEmoji] = [];
    }
    const idx = msg.reactions[safeEmoji].indexOf(socket.id);
    if (idx === -1) {
      msg.reactions[safeEmoji].push(socket.id);
    } else {
      msg.reactions[safeEmoji].splice(idx, 1);
      if (msg.reactions[safeEmoji].length === 0) {
        delete msg.reactions[safeEmoji];
      }
    }

    io.to(currentRoomId).emit('message-reaction', {
      messageId,
      reactions: msg.reactions
    });
  });

  socket.on('typing', (isTyping) => {
    if (!currentRoomId || !rooms.has(currentRoomId)) return;
    const room = rooms.get(currentRoomId);
    const user = room.users.get(socket.id);
    if (!user) return;
    socket.to(currentRoomId).emit('user-typing', {
      userId: socket.id,
      name: user.name,
      isTyping: Boolean(isTyping)
    });
  });

  socket.on('disconnect', () => {
    if (!currentRoomId || !rooms.has(currentRoomId)) return;
    const room = rooms.get(currentRoomId);
    const leavingUser = room.users.get(socket.id);
    room.users.delete(socket.id);
    if (leavingUser) {
      io.to(currentRoomId).emit('room-users', getRoomUserList(room));
      io.to(currentRoomId).emit('system-notice', {
        text: `${leavingUser.name} curled up for a nap`,
        type: 'leave',
        ts: Date.now()
      });
    }
    if (room.users.size === 0 && room.messages.length === 0) {
      rooms.delete(currentRoomId);
    }
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`PurrChat server purring on http://localhost:${PORT}`);
});
