
const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const QRCode = require("qrcode");
const crypto = require("crypto");
const path = require("path");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = process.env.PORT || 3000;

// ЖАРЫС ҰЗАҚТЫҒЫ — 60 СЕКУНД
const RACE_MS = 60000;
const COUNTDOWN_MS = 3000;

app.use(express.static(path.join(__dirname, "public")));

app.get("/health", (req, res) => {
  res.json({ ok: true, game: "VOICE CAR RACE" });
});

let players = new Map();

let race = {
  status: "waiting",
  startedAt: null,
  endsAt: null,
  countdownEndsAt: null
};

let timer = null;

function publicPlayers() {
  return [...players.values()]
    .map(p => ({
      id: p.id,
      name: p.name,
      car: p.car,
      color: p.color,
      progress: Math.round(p.progress * 100) / 100,
      speed: p.speed,
      level: p.level
    }))
    .sort((a, b) => b.progress - a.progress);
}

function state() {
  return {
    players: publicPlayers(),
    status: race.status,
    startedAt: race.startedAt,
    endsAt: race.endsAt,
    countdownEndsAt: race.countdownEndsAt,
    remaining: race.status === "racing"
      ? Math.max(0, race.endsAt - Date.now())
      : 0
  };
}

function broadcast() {
  io.emit("game:update", state());
}

function finishRace() {
  if (race.status !== "racing") return;

  clearInterval(timer);
  timer = null;

  race.status = "finished";

  for (const p of players.values()) {
    p.speed = 0;
    p.level = 0;
  }

  io.emit("race:finished", {
    winners: publicPlayers().slice(0, 3),
    players: publicPlayers()
  });

  broadcast();
}

function startRace() {
  if (race.status !== "waiting" || players.size === 0) return;

  race.status = "countdown";
  race.countdownEndsAt = Date.now() + COUNTDOWN_MS;

  broadcast();

  setTimeout(() => {
    if (race.status !== "countdown") return;

    race.status = "racing";
    race.startedAt = Date.now();
    race.endsAt = race.startedAt + RACE_MS;

    for (const p of players.values()) {
      p.progress = 0;
      p.speed = 0;
      p.level = 0;
    }

    io.emit("race:started", {
      duration: RACE_MS
    });

    let previous = Date.now();

    timer = setInterval(() => {
      const now = Date.now();

      const dt = Math.min(
        (now - previous) / 1000,
        0.1
      );

      previous = now;

      for (const p of players.values()) {
        const targetSpeed = p.level * 100;

        p.speed +=
          (targetSpeed - p.speed) * 0.25;

        p.progress +=
          p.speed * dt / 90;

        p.progress = Math.min(p.progress, 100);
      }

      broadcast();

      if (now >= race.endsAt) {
        finishRace();
      }
    }, 50);

  }, COUNTDOWN_MS);
}

function restartRace() {
  clearInterval(timer);
  timer = null;

  race = {
    status: "waiting",
    startedAt: null,
    endsAt: null,
    countdownEndsAt: null
  };

  for (const p of players.values()) {
    p.progress = 0;
    p.speed = 0;
    p.level = 0;
    p.car = Math.floor(Math.random() * 6);
  }

  broadcast();
}

io.on("connection", async socket => {

  const host = process.env.RENDER_EXTERNAL_URL
    || `${socket.handshake.headers["x-forwarded-proto"] || "http"}://${socket.handshake.headers.host}`;

  const joinUrl = `${host}/join.html`;

  try {
    const qr = await QRCode.toDataURL(joinUrl, {
      width: 350,
      margin: 2
    });

    socket.emit("tv:qr", {
      qr,
      joinUrl
    });

  } catch (err) {
    console.error("QR error:", err);
  }

  socket.emit("game:update", state());

  socket.on("player:join", data => {

    if (race.status !== "waiting") {
      socket.emit(
        "join:error",
        "Жарыс басталған. Келесі ойынды күтіңіз."
      );
      return;
    }

    const name = String(data?.name || "")
      .trim()
      .slice(0, 20);

    if (!name) return;

    const colors = [
      "#ff3030",
      "#00aaff",
      "#ffd700",
      "#00e676",
      "#b266ff",
      "#ff7b00"
    ];

    const player = {
      id: socket.id,
      name,
      car: Math.floor(Math.random() * 6),
      color: colors[
        Math.floor(Math.random() * colors.length)
      ],
      progress: 0,
      speed: 0,
      level: 0
    };

    players.set(socket.id, player);

    socket.emit("player:joined", {
      id: socket.id
    });

    broadcast();
  });

  socket.on("player:voice", data => {

    const p = players.get(socket.id);

    if (!p || race.status !== "racing") return;

    const level = Number(data?.level);

    if (!Number.isFinite(level)) return;

    p.level = Math.max(
      0,
      Math.min(1, level)
    );
  });

  socket.on("race:start", () => {
    startRace();
  });

  socket.on("race:restart", () => {

    if (
      race.status === "finished" ||
      race.status === "waiting"
    ) {
      restartRace();
    }

  });

  socket.on("disconnect", () => {
    players.delete(socket.id);
    broadcast();
  });

});

server.listen(PORT, "0.0.0.0", () => {
  console.log(
    `VOICE CAR RACE running on port ${PORT}`
  );

  console.log("Race duration: 60 seconds");
});
