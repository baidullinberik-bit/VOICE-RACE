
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

app.get('/health', (_req, res) => {
  res.json({ ok: true, app: 'VOICE RACE' });
});

const rooms = new Map();

const RACE_MS = 60_000;
const COUNTDOWN_MS = 3000;

function makeId() {
  let code;

  do {
    code = crypto.randomBytes(3).toString('hex').toUpperCase();
  } while (rooms.has(code));

  return code;
}

function getRoom(code) {
  return rooms.get(String(code || '').toUpperCase());
}

function getRanking(room) {
  return [...room.players.values()].sort((a, b) => {
    return b.progress - a.progress;
  });
}

function publicRoom(room) {
  return {
    code: room.code,
    status: room.status,
    endsAt: room.endsAt,
    players: [...room.players.values()].map(player => ({
      id: player.id,
      name: player.name,
      car: player.car,
      progress: Math.round(player.progress * 100) / 100,
      speed: player.speed
    }))
  };
}

function broadcast(room) {
  io.to(room.code).emit('room:update', publicRoom(room));
}

function clearRoomTimers(room) {
  if (room.countdownTimer) {
    clearTimeout(room.countdownTimer);
    room.countdownTimer = null;
  }

  if (room.timer) {
    clearTimeout(room.timer);
    room.timer = null;
  }
}

function finish(room) {
  if (!room || room.status === 'finished') return;

  clearRoomTimers(room);

  room.status = 'finished';
  room.endsAt = null;

  const ranked = getRanking(room);

  const actualWinner = ranked[0]
    ? {
        id: ranked[0].id,
        name: ranked[0].name
      }
    : null;

  io.to(room.code).emit('race:finished', {
    winner: actualWinner
      ? {
          id: actualWinner.id,
          name: actualWinner.name
        }
      : null,

    ranking: ranked.map((player, index) => ({
      place: index + 1,
      id: player.id,
      name: player.name,
      progress: Math.round(player.progress)
    }))
  });

  broadcast(room);
}

function startRace(room) {
  if (!room || room.status !== 'countdown') return;

  room.status = 'racing';
  room.endsAt = Date.now() + RACE_MS;

  const startTime = Date.now();

  // Барлық ойыншының есептеу уақытын жарыс басталған сәттен бастау
  for (const player of room.players.values()) {
    player.lastVoiceAt = startTime;
    player.speed = 0;
  }

  io.to(room.code).emit('race:started', {
    endsAt: room.endsAt
  });

  broadcast(room);

  room.timer = setTimeout(() => {
    finish(room);
  }, RACE_MS);
}

function startCountdown(room) {
  if (!room || room.status !== 'lobby') return;
  if (!room.players.size) return;

  clearRoomTimers(room);

  room.status = 'countdown';
  room.firstWinner = null;

  io.to(room.code).emit('race:countdown', {
    seconds: 3
  });

  broadcast(room);

  room.countdownTimer = setTimeout(() => {
    startRace(room);
  }, COUNTDOWN_MS);
}

function restartRace(room) {
  if (!room || room.status !== 'finished') return;

  clearRoomTimers(room);

  room.status = 'lobby';
  room.endsAt = null;
  room.firstWinner = null;

  for (const player of room.players.values()) {
    player.progress = 0;
    player.speed = 0;
    player.lastVoiceAt = null;
  }

  const updatedRoom = publicRoom(room);

  io.to(room.code).emit('race:reset', updatedRoom);

  broadcast(room);
}

io.on('connection', socket => {

  console.log('Қосылды:', socket.id);

  // ЖАҢА БӨЛМЕ АШУ
  socket.on('room:create', (_data, callback) => {
    const code = makeId();

    const room = {
      code,
      status: 'lobby',
      endsAt: null,
      players: new Map(),
      timer: null,
      countdownTimer: null,
      firstWinner: null
    };

    rooms.set(code, room);

    socket.join(code);
    socket.data.room = code;
    socket.data.role = 'tv';

    if (typeof callback === 'function') {
      callback({
        ok: true,
        room: publicRoom(room)
      });
    }

    console.log('Бөлме ашылды:', code);
  });

  // ОЙЫНШЫ ҚОСЫЛУ
  socket.on('room:join', (data = {}, callback) => {
    const room = getRoom(data.code);

    if (!room) {
      if (typeof callback === 'function') {
        callback({
          ok: false,
          error: 'Бөлме табылмады.'
        });
      }
      return;
    }

    if (room.status !== 'lobby') {
      if (typeof callback === 'function') {
        callback({
          ok: false,
          error: 'Жарыс басталып кетті.'
        });
      }
      return;
    }

    const name = String(data.name || 'Ойыншы')
      .trim()
      .slice(0, 20) || 'Ойыншы';

    const car = String(data.car || 'gtr').slice(0, 24);

    const player = {
      id: socket.id,
      name,
      car,
      progress: 0,
      speed: 0,
      lastVoiceAt: null
    };

    room.players.set(socket.id, player);

    socket.join(room.code);
    socket.data.room = room.code;
    socket.data.role = 'player';

    broadcast(room);

    if (typeof callback === 'function') {
      callback({
        ok: true,
        room: publicRoom(room),
        playerId: socket.id
      });
    }

    console.log(`${name} ойынға қосылды: ${room.code}`);
  });

  // МИКРОФОН ДЫБЫСЫ
  socket.on('player:voice', data => {
    const room = getRoom(socket.data.room);

    if (!room || room.status !== 'racing') return;

    const player = room.players.get(socket.id);

    if (!player) return;

    const rawLevel = Number(data?.level);

    if (!Number.isFinite(rawLevel)) return;

    const level = Math.max(0, Math.min(1, rawLevel));

    const now = Date.now();

    if (player.lastVoiceAt === null) {
      player.lastVoiceAt = now;
    }

    // Әр дыбыс хабарламасының арасындағы уақытты есептеу
    // Бір хабарламада ең көбі 250 мс есептеледі
    const elapsed = Math.max(
      0,
      Math.min(250, now - player.lastVoiceAt)
    );

    player.lastVoiceAt = now;

    // Дыбыс деңгейіне қарай жылдамдық
    player.speed = Math.round(level * 260);

    // Прогресс енді хабарлама санына емес, нақты уақытқа байланысты
    // 60 секунд бойы үздіксіз ең жоғары дыбыс болса, 100%-ға жетеді
    const progressGain =
      level * (100 / RACE_MS) * elapsed;

    player.progress = Math.min(
      100,
      player.progress + progressGain
    );

    // 100%-ға жеткен ойыншы жарысты ерте аяқтамайды.
    // Барлық ойыншы үшін жарыс 60 секундқа созылады.

    broadcast(room);
  });

  // ЖАРЫСТЫ БАСТАУ
  socket.on('race:start', data => {
    const room = getRoom(data?.code);

    if (!room) return;
    if (socket.data.role !== 'tv') return;
    if (socket.data.room !== room.code) return;

    startCountdown(room);
  });

  // ЖАРЫСТЫ ҚАЙТА БАСТАУ
  socket.on('race:restart', data => {
    const room = getRoom(data?.code);

    if (!room) return;
    if (socket.data.role !== 'tv') return;
    if (socket.data.room !== room.code) return;

    restartRace(room);
  });

  // БАЙЛАНЫС ҮЗІЛУІ
  socket.on('disconnect', () => {
    const room = getRoom(socket.data.room);

    if (!room) return;

    if (socket.data.role === 'player') {
      room.players.delete(socket.id);
      broadcast(room);

      console.log('Ойыншы шықты:', socket.id);
    }

    if (!room.players.size && room.status === 'lobby') {
      clearRoomTimers(room);
      rooms.delete(room.code);
    }

    console.log('Байланыс үзілді:', socket.id);
  });
});

server.listen(PORT, () => {
  console.log(`VOICE RACE сервері іске қосылды: ${PORT}`);
});
