const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const crypto = require('crypto');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' }, pingInterval: 25000, pingTimeout: 20000 });
const PORT = process.env.PORT || 3000;
app.use(express.static(path.join(__dirname, 'public')));
app.get('/health', (_req, res) => res.json({ ok: true, app: 'VOICE RACE' }));

const rooms = new Map();
const RACE_MS = 60_000;
const makeId = () => crypto.randomBytes(3).toString('hex').toUpperCase();
function publicRoom(room) {
  return { code: room.code, status: room.status, endsAt: room.endsAt,
    players: [...room.players.values()].map(p => ({ id: p.id, name: p.name, car: p.car, progress: p.progress, speed: p.speed })) };
}
function broadcast(room) { io.to(room.code).emit('room:update', publicRoom(room)); }
function getRoom(code) { return rooms.get(String(code || '').toUpperCase()); }

io.on('connection', socket => {
  socket.on('room:create', (_data, cb) => {
    const code = makeId();
    const room = { code, status: 'lobby', endsAt: null, players: new Map(), timer: null };
    rooms.set(code, room); socket.join(code); socket.data.room = code;
    if (typeof cb === 'function') cb({ ok: true, room: publicRoom(room) });
  });

  socket.on('room:join', (data = {}, cb) => {
    const room = getRoom(data.code);
    if (!room) return typeof cb === 'function' && cb({ ok: false, error: 'Бөлме табылмады.' });
    if (room.status !== 'lobby') return typeof cb === 'function' && cb({ ok: false, error: 'Жарыс басталып кетті.' });
    const name = String(data.name || 'Ойыншы').trim().slice(0, 20) || 'Ойыншы';
    const player = { id: socket.id, name, car: String(data.car || 'gtr').slice(0, 24), progress: 0, speed: 0 };
    room.players.set(socket.id, player); socket.join(room.code); socket.data.room = room.code;
    broadcast(room);
    if (typeof cb === 'function') cb({ ok: true, room: publicRoom(room), playerId: socket.id });
  });

  socket.on('player:voice', data => {
    const room = getRoom(socket.data.room); if (!room || room.status !== 'racing') return;
    const player = room.players.get(socket.id); if (!player) return;
    const level = Math.max(0, Math.min(1, Number(data.level) || 0));
    player.speed = Math.round(level * 260);
    // Progress is server-authoritative; voice intensity contributes to forward movement.
    player.progress = Math.min(100, player.progress + level * 0.42);
    if (player.progress >= 100) finish(room, player);
    else broadcast(room);
  });

  socket.on('race:start', data => {
    const room = getRoom(data && data.code); if (!room || room.status !== 'lobby') return;
    if (!room.players.size) return;
    room.status = 'countdown'; broadcast(room);
    io.to(room.code).emit('race:countdown', { seconds: 3 });
    setTimeout(() => {
      if (room.status !== 'countdown') return;
      room.status = 'racing'; room.endsAt = Date.now() + RACE_MS;
      io.to(room.code).emit('race:started', { endsAt: room.endsAt }); broadcast(room);
      room.timer = setTimeout(() => finish(room, null), RACE_MS);
    }, 3000);
  });

  socket.on('disconnect', () => {
    const room = getRoom(socket.data.room); if (!room) return;
    room.players.delete(socket.id); broadcast(room);
    if (!room.players.size && room.status !== 'racing') rooms.delete(room.code);
  });
});

function finish(room, winner) {
  if (!room || room.status === 'finished') return;
  room.status = 'finished'; if (room.timer) clearTimeout(room.timer);
  const ranked = [...room.players.values()].sort((a,b) => b.progress - a.progress);
  const actualWinner = winner || ranked[0] || null;
  io.to(room.code).emit('race:finished', { winner: actualWinner ? { id: actualWinner.id, name: actualWinner.name } : null, ranking: ranked.map((p,i) => ({ place: i+1, name: p.name, progress: Math.round(p.progress) })) });
  broadcast(room);
}

server.listen(PORT, () => console.log(`VOICE RACE listening on ${PORT}`));
