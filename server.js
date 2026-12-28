
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const crypto = require('crypto');

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: { origin: '*' },
  pingInterval: 25000,
  pingTimeout: 20000
});

const PORT = process.env.PORT || 3000;

app.use(express.static(path.join(__dirname, 'public')));
app.get('/health', (_req, res) =>
  res.json({ ok: true, app: 'VOICE RACE' })
);

const rooms = new Map();
const RACE_MS = 60_000;
const COUNTDOWN_MS = 3000;

const makeId = () =>
  crypto.randomBytes(3).toString('hex').toUpperCase();

function publicRoom(room) {
  return {
    code: room.code,
    status: room.status,
    endsAt: room.endsAt,
    players: [...room.players.values()].map(p => ({
      id: p.id,
      name: p.name,
      car: p.car,
      progress: p.progress,
      speed: p.speed
    }))
  };
}

function broadcast(room) {
  io.to(room.code).emit('room:update', publicRoom(room));
}

function getRoom(code) {
  return rooms.get(String(code || '').toUpperCase());
}

function clearRoomTimers(room) {
  if (room.timer) clearTimeout(room.timer);
  if (room.countdownTimer) clearTimeout(room.countdownTimer);

  room.timer = null;
  room.countdownTimer = null;
}

function startCountdown(room) {
  if (!room || room.status !== 'lobby') return false;
  if (!room.players.size) return false;

  clearRoomTimers(room);

  room.status = 'countdown';
  room.endsAt = null;

  broadcast(room);

  io.to(room.code).emit('race:countdown', {
    seconds: 3
  });

  room.countdownTimer = setTimeout(() => {
    if (room.status !== 'countdown') return;

    room.countdownTimer = null;
    room.status = 'racing';
    room.endsAt = Date.now() + RACE_MS;

    io.to(room.code).emit('race:started', {
      endsAt: room.endsAt
    });

    broadcast(room);

    room.timer = setTimeout(() => {
      finish(room);
    }, RACE_MS);

  }, COUNTDOWN_MS);

  return true;
}

function finish(room, winner = null) {
  if (!room || room.status === 'finished') return;

  clearRoomTimers(room);

  room.status = 'finished';
  room.endsAt = null;

  const ranked = [...room.players.values()]
    .sort((a, b) => b.progress - a.progress);

  const actualWinner = winner || ranked[0] || null;

  const ranking = ranked.map((player, index) => ({
    id: player.id,
    place: index + 1,
    name: player.name,
    progress: Math.round(player.progress),
    speed: player.speed
  }));

  const result = {
    winner: actualWinner
      ? {
          id: actualWinner.id,
          name: actualWinner.name
        }
      : null,
    ranking
  };

  room.lastResult = result;

  io.to(room.code).emit('race:finished', result);
  broadcast(room);
}

io.on('connection', socket => {

  // Жаңа бөлме ашу
  socket.on('room:create', (_data, cb) => {
    const code = makeId();

    const room = {
      code,
      status: 'lobby',
      endsAt: null,
      players: new Map(),
      timer: null,
      countdownTimer: null,
      lastResult: null
    };

    rooms.set(code, room);

    socket.join(code);
    socket.data.room = code;
    socket.data.isHost = true;

    if (typeof cb === 'function') {
      cb({
        ok: true,
        room: publicRoom(room)
      });
    }
  });

  // Ойыншыны қосу
  socket.on('room:join', (data = {}, cb) => {
    const room = getRoom(data.code);

    if (!room) {
      return typeof cb === 'function' &&
        cb({ ok: false, error: 'Бөлме табылмады.' });
    }

    if (room.status !== 'lobby') {
      return typeof cb === 'function' &&
        cb({ ok: false, error: 'Жарыс басталып кетті.' });
    }

    const name =
      String(data.name || 'Ойыншы').trim().slice(0, 20) || 'Ойыншы';

    const player = {
      id: socket.id,
      name,
      car: String(data.car || 'gtr').slice(0, 24),
      progress: 0,
      speed: 0
    };

    room.players.set(socket.id, player);

    socket.join(room.code);
    socket.data.room = room.code;

    broadcast(room);

    if (typeof cb === 'function') {
      cb({
        ok: true,
        room: publicRoom(room),
        playerId: socket.id
      });
    }
  });

  // Микрофоннан келетін дыбыс деңгейі
  socket.on('player:voice', data => {
    const room = getRoom(socket.data.room);

    if (!room || room.status !== 'racing') return;

    const player = room.players.get(socket.id);
    if (!player) return;

    const level = Math.max(
      0,
      Math.min(1, Number(data?.level) || 0)
    );

    player.speed = Math.round(level * 260);

    player.progress = Math.min(
      100,
      player.progress + level * 0.42
    );

    if (player.progress >= 100) {
      finish(room, player);
    } else {
      broadcast(room);
    }
  });

  // Жарысты бастау
  socket.on('race:start', (data = {}) => {
    const room = getRoom(data.code);
    if (!room || room.status !== 'lobby') return;

    startCountdown(room);
  });

  // Жарысты қайта бастау
  socket.on('race:restart', (data = {}, cb) => {
    const room = getRoom(data.code);

    if (!room) {
      return typeof cb === 'function' &&
        cb({ ok: false, error: 'Бөлме табылмады.' });
    }

    if (room.status !== 'finished') {
      return typeof cb === 'function' &&
        cb({ ok: false, error: 'Алдымен жарыс аяқталуы керек.' });
    }

    // Қосылған ойыншылар сақталады, тек көрсеткіштері жаңарады.
    for (const player of room.players.values()) {
      player.progress = 0;
      player.speed = 0;
    }

    room.lastResult = null;
    room.status = 'lobby';
    room.endsAt = null;

    broadcast(room);

    const started = startCountdown(room);

    if (typeof cb === 'function') {
      cb({ ok: started });
    }
  });

  // Қатысушы ажырағанда
  socket.on('disconnect', () => {
    const room = getRoom(socket.data.room);
    if (!room) return;

    room.players.delete(socket.id);

    if (room.status === 'racing' && room.players.size === 0) {
      finish(room);
    } else {
      broadcast(room);
    }

    if (!room.players.size && room.status !== 'racing') {
      clearRoomTimers(room);
      rooms.delete(room.code);
    }
  });
});

server.listen(PORT, () => {
  console.log(`VOICE RACE listening on ${PORT}`);
});
