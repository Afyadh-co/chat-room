const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

// ── CONFIG ───────────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 3000;
const TEACHER_PASSWORD = process.env.TEACHER_PASSWORD || 'guru1234';
const MAX_MESSAGES = 200;

// ── STATE ────────────────────────────────────────────────────────────────────
// rooms[roomId] = { id, name, code, createdBy, messages[], users Map }
const rooms = new Map();   // key = roomId (slug)
const codesToRoom = new Map(); // key = joinCode (uppercase 6 char)

function generateCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code;
  do {
    code = Array.from({ length: 6 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  } while (codesToRoom.has(code));
  return code;
}

function slugify(name) {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 30);
}

function roomPublicInfo(room) {
  return { id: room.id, name: room.name, code: room.code, userCount: room.users.size };
}

function roomUserList(room) {
  return [...room.users.values()].map(u => ({
    id: u.id, nickname: u.nickname, color: u.color, isTeacher: u.isTeacher
  }));
}

// ── STATIC ───────────────────────────────────────────────────────────────────
app.use(express.static(path.join(__dirname, 'public')));

// REST: list active rooms (for teacher dashboard)
app.get('/api/rooms', (req, res) => {
  const auth = req.headers['x-teacher-password'];
  if (auth !== TEACHER_PASSWORD) return res.status(401).json({ error: 'Unauthorized' });
  res.json([...rooms.values()].map(roomPublicInfo));
});

// ── SOCKET.IO ────────────────────────────────────────────────────────────────
io.on('connection', (socket) => {

  // ── TEACHER: CREATE ROOM ──────────────────────────────────────────────────
  socket.on('createRoom', ({ teacherPassword, roomName }) => {
    if (teacherPassword !== TEACHER_PASSWORD) {
      socket.emit('createRoomResult', { ok: false, error: 'Password guru salah.' });
      return;
    }
    if (!roomName || !roomName.trim()) {
      socket.emit('createRoomResult', { ok: false, error: 'Nama kelas tidak boleh kosong.' });
      return;
    }

    const id = slugify(roomName.trim());
    if (!id) {
      socket.emit('createRoomResult', { ok: false, error: 'Nama kelas tidak valid.' });
      return;
    }

    // Allow duplicate names but each gets unique code
    const code = generateCode();
    const room = {
      id: id + '_' + code,   // unique key per creation
      name: roomName.trim().slice(0, 40),
      code,
      createdBy: socket.id,
      messages: [],
      users: new Map()
    };
    rooms.set(room.id, room);
    codesToRoom.set(code, room.id);

    socket.emit('createRoomResult', { ok: true, room: roomPublicInfo(room) });
    console.log(`[GURU] Room dibuat: "${room.name}" code=${code}`);
  });

  // ── TEACHER: DELETE ROOM ──────────────────────────────────────────────────
  socket.on('deleteRoom', ({ roomId, teacherPassword }) => {
    const authorized = (socket.userInfo && socket.userInfo.isTeacher) || teacherPassword === TEACHER_PASSWORD;
    if (!authorized) return;
    const room = rooms.get(roomId);
    if (!room) return;

    io.to(roomId).emit('roomClosed', { reason: 'Guru menutup ruang kelas ini.' });
    codesToRoom.delete(room.code);
    rooms.delete(roomId);
    console.log(`[GURU] Room dihapus: ${roomId}`);
  });

  // ── VERIFY CODE (before join) ─────────────────────────────────────────────
  socket.on('verifyCode', ({ code }) => {
    const clean = (code || '').toUpperCase().trim();
    const roomId = codesToRoom.get(clean);
    if (!roomId) {
      socket.emit('verifyCodeResult', { ok: false, error: 'Kode kelas tidak ditemukan. Cek lagi ya!' });
      return;
    }
    const room = rooms.get(roomId);
    socket.emit('verifyCodeResult', { ok: true, roomId, roomName: room.name });
  });

  // ── JOIN ROOM ─────────────────────────────────────────────────────────────
  socket.on('join', ({ nickname, roomId, color, teacherPassword }) => {
    if (!nickname || !roomId) return;

    const isTeacher = teacherPassword === TEACHER_PASSWORD;
    const room = rooms.get(roomId);

    if (!room) {
      socket.emit('joinError', { error: 'Ruang kelas tidak ditemukan.' });
      return;
    }

    const cleanNick = nickname.trim().slice(0, 20);
    socket.join(roomId);

    const userInfo = {
      id: socket.id,
      nickname: cleanNick,
      color: color || '#7C3AED',
      isTeacher,
      roomId
    };
    room.users.set(socket.id, userInfo);
    socket.userInfo = userInfo;

    socket.emit('history', room.messages);

    const sysMsg = {
      id: Date.now() + Math.random(),
      type: 'system',
      text: `${cleanNick} bergabung! ${isTeacher ? '👩‍🏫' : '🎉'}`,
      timestamp: Date.now()
    };
    room.messages.push(sysMsg);
    io.to(roomId).emit('message', sysMsg);
    io.to(roomId).emit('users', roomUserList(room));
    console.log(`[${room.name}] ${cleanNick}${isTeacher ? ' (GURU)' : ''} joined`);
  });

  // ── CHAT ──────────────────────────────────────────────────────────────────
  socket.on('chat', ({ text }) => {
    const u = socket.userInfo;
    if (!u || !text || !text.trim()) return;
    const room = rooms.get(u.roomId);
    if (!room) return;

    const msg = {
      id: Date.now() + Math.random(),
      type: 'chat',
      sender: u.nickname,
      color: u.color,
      isTeacher: u.isTeacher,
      text: text.trim().slice(0, 300),
      timestamp: Date.now()
    };
    room.messages.push(msg);
    if (room.messages.length > MAX_MESSAGES) room.messages.shift();
    io.to(u.roomId).emit('message', msg);
  });

  // ── DELETE MESSAGE ────────────────────────────────────────────────────────
  socket.on('deleteMessage', ({ msgId }) => {
    const u = socket.userInfo;
    if (!u || !u.isTeacher) return;
    const room = rooms.get(u.roomId);
    if (!room) return;
    const idx = room.messages.findIndex(m => m.id === msgId);
    if (idx !== -1) room.messages.splice(idx, 1);
    io.to(u.roomId).emit('messageDeleted', { msgId });
  });

  // ── CLEAR ALL ─────────────────────────────────────────────────────────────
  socket.on('clearAll', () => {
    const u = socket.userInfo;
    if (!u || !u.isTeacher) return;
    const room = rooms.get(u.roomId);
    if (!room) return;
    room.messages = [];
    io.to(u.roomId).emit('allCleared');
    const sysMsg = { id: Date.now(), type: 'system', text: `Guru membersihkan semua pesan 🧹`, timestamp: Date.now() };
    room.messages.push(sysMsg);
    io.to(u.roomId).emit('message', sysMsg);
  });

  // ── KICK ──────────────────────────────────────────────────────────────────
  socket.on('kickUser', ({ userId }) => {
    const u = socket.userInfo;
    if (!u || !u.isTeacher) return;
    const target = io.sockets.sockets.get(userId);
    if (!target) return;
    const name = target.userInfo?.nickname || 'Murid';
    target.emit('kicked');
    target.disconnect(true);
    const room = rooms.get(u.roomId);
    const sysMsg = { id: Date.now(), type: 'system', text: `${name} dikeluarkan oleh guru 🚫`, timestamp: Date.now() };
    if (room) { room.messages.push(sysMsg); io.to(u.roomId).emit('message', sysMsg); }
  });

  // ── DISCONNECT ────────────────────────────────────────────────────────────
  socket.on('disconnect', () => {
    const u = socket.userInfo;
    if (!u) return;
    const room = rooms.get(u.roomId);
    if (!room) return;
    room.users.delete(socket.id);
    const sysMsg = { id: Date.now() + Math.random(), type: 'system', text: `${u.nickname} meninggalkan ruang chat 👋`, timestamp: Date.now() };
    room.messages.push(sysMsg);
    io.to(u.roomId).emit('message', sysMsg);
    io.to(u.roomId).emit('users', roomUserList(room));
  });
});

server.listen(PORT, () => {
  console.log(`\n🚀 Ruang Ngobrol Kelas → http://localhost:${PORT}`);
  console.log(`🔑 Password guru : ${TEACHER_PASSWORD}`);
  console.log(`   Ganti: TEACHER_PASSWORD=xxx node server.js\n`);
});
