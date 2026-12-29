
const socket = io();

const $ = id => document.getElementById(id);

let roomCode = null;
let currentRoom = null;
let timerInterval = null;
let countdownInterval = null;

const CAR_ICONS = ['🏎️', '🚗', '🏁', '🚘', '🏎️'];

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[char]);
}

function setText(id, value) {
  const element = $(id);
  if (element) element.textContent = value;
}

function setHTML(id, value) {
  const element = $(id);
  if (element) element.innerHTML = value;
}

function showScreen(screenId) {
  ['lobbyScreen', 'raceScreen', 'resultScreen'].forEach(id => {
    const element = $(id);
    if (element) {
      element.classList.toggle('hidden', id !== screenId);
    }
  });
}

function sendRoomTo3D(room) {
  window.voiceRaceRoom = room;

  window.dispatchEvent(new CustomEvent('voice-race-room', {
    detail: room
  }));
}

// ОЙЫНШЫЛАРДЫ СҰРЫПТАУ
function sortPlayers(players) {
  return [...(players || [])].sort((a, b) => {
    const progressA = Number(a.progress || 0);
    const progressB = Number(b.progress || 0);

    if (progressB !== progressA) {
      return progressB - progressA;
    }

    const speedA = Number(a.speed || 0);
    const speedB = Number(b.speed || 0);

    return speedB - speedA;
  });
}

function getProgress(player) {
  return Math.max(
    0,
    Math.min(100, Number(player.progress || 0))
  );
}

// ОЙЫНШЫЛАР ТІЗІМІ
function showPlayers(players) {
  const countElement = $('count');
  const playersElement = $('players');

  players = Array.isArray(players) ? players : [];

  if (countElement) {
    countElement.textContent = players.length;
  }

  if (!playersElement) {
    console.error('HTML ішінде id="players" элементі табылмады!');
    return;
  }

  playersElement.innerHTML = players.length
    ? players.map((player, index) => `
        <div class="player-chip">
          ${CAR_ICONS[index % CAR_ICONS.length]}
          <b>${escapeHtml(player.name)}</b>
        </div>
      `).join('')
    : '<p class="muted">Әзірге ойыншы жоқ</p>';
}

// ТОП-10
function updateRanking(players) {
  const ranked = sortPlayers(players);
  const topTen = ranked.slice(0, 10);

  setHTML('topTen', `
    <div class="ranking-heading">
      🏆 ТОП-10 ОЙЫНШЫ
    </div>

    ${topTen.map((player, index) => `
      <div class="ranking-row">
        <span class="ranking-name">
          <b class="rank-number">${index + 1}</b>
          ${escapeHtml(player.name)}
        </span>

        <span class="ranking-score">
          ${Math.round(getProgress(player))}%
        </span>
      </div>
    `).join('')}

    ${ranked.length === 0
      ? '<p class="muted">Рейтинг әзірге бос</p>'
      : ''
    }
  `);
}

// БӨЛМЕ КҮЙІ
function updateLobbyStatus(room) {
  if (!room) return;

  if (room.status === 'lobby') {
    setText('status', 'Ойыншылардың қосылуын күтеміз');
  } else if (room.status === 'countdown') {
    setText('status', 'ЖАРЫС БАСТАЛУҒА ДАЙЫНДАЛУДА');
  } else if (room.status === 'racing') {
    setText('status', '🏁 ЖАРЫС ЖҮРУДЕ!');
  } else if (room.status === 'finished') {
    setText('status', 'ЖАРЫС АЯҚТАЛДЫ');
  }

  const startButton = $('start');

  if (startButton) {
    startButton.disabled =
      !room.players?.length || room.status !== 'lobby';
  }
}

// ТАЙМЕР
function startTimer(endsAt) {
  clearInterval(timerInterval);

  function tick() {
    const remaining = Math.max(
      0,
      Math.ceil((endsAt - Date.now()) / 1000)
    );

    setText('timer', remaining);

    if (remaining <= 0) {
      clearInterval(timerInterval);
    }
  }

  tick();
  timerInterval = setInterval(tick, 250);
}

// КЕРІ САНАУ
function startCountdown(seconds = 3) {
  clearInterval(countdownInterval);

  showScreen('raceScreen');

  const overlay = $('countdownOverlay');
  if (overlay) overlay.classList.remove('hidden');

  setText('countdownNumber', seconds);

  let remaining = seconds;

  countdownInterval = setInterval(() => {
    remaining--;

    if (remaining > 0) {
      setText('countdownNumber', remaining);
    } else {
      clearInterval(countdownInterval);

      if (overlay) overlay.classList.add('hidden');

      setText('raceStatus', '🏁 ЖАРЫС БАСТАЛДЫ!');
    }
  }, 1000);
}

// ЖАРЫС НӘТИЖЕСІ
function showResults(result) {
  clearInterval(timerInterval);
  clearInterval(countdownInterval);

  const overlay = $('countdownOverlay');
  if (overlay) overlay.classList.add('hidden');

  const ranking = result?.ranking || result?.players || [];

  // Сервер жіберген жеңімпазды бірінші орынға қоямыз
  const winner = result?.winner || ranking[0] || null;

  showScreen('resultScreen');

  setText(
    'winnerName',
    winner ? `🏆 ${escapeHtml(winner.name)}` : 'ЖЕҢІМПАЗ АНЫҚТАЛМАДЫ'
  );

  setText(
    'winnerProgress',
    winner
      ? `Нәтижесі: ${Math.round(getProgress(winner))}%`
      : ''
  );

  const sorted = [...ranking].sort((a, b) =>
    Number(a.place || 999999) - Number(b.place || 999999)
  );

  setHTML('topThree', sorted.slice(0, 3).map((player, index) => `
    <div class="ranking-row">
      <span class="ranking-name">
        <b class="rank-number">${player.place || index + 1}</b>
        ${escapeHtml(player.name)}
      </span>
      <b>${Math.round(getProgress(player))}%</b>
    </div>
  `).join('') || '<p>Нәтиже жоқ</p>');

  setHTML('fullRanking', sorted.map((player, index) => `
    <div class="ranking-row">
      <span class="ranking-name">
        <b class="rank-number">${player.place || index + 1}</b>
        ${escapeHtml(player.name)}
      </span>
      <b>${Math.round(getProgress(player))}%</b>
    </div>
  `).join('') || '<p>Нәтиже жоқ</p>');
}

// БӨЛМЕ ҚҰРУ
function createRoom() {
  const status = $('status');

  socket.emit('room:create', {}, result => {
    if (!result?.ok) {
      if (status) status.textContent = 'Бөлмені ашу мүмкін болмады';
      return;
    }

    roomCode = result.room.code;

    setText('roomCode', '');

    const joinUrl =
      `${location.origin}/join.html?code=${encodeURIComponent(roomCode)}`;

    const qr = $('qr');

    if (qr) {
      qr.src =
        `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(joinUrl)}`;
    }

    currentRoom = result.room;

    sendRoomTo3D(currentRoom);
    showPlayers(currentRoom.players || []);
    updateLobbyStatus(currentRoom);
  });
}

// БӨЛМЕ ЖАҢАРТЫЛДЫ
socket.on('room:update', room => {
  if (!roomCode || room.code !== roomCode) return;

  currentRoom = room;

  showPlayers(room.players || []);
  updateLobbyStatus(room);
  sendRoomTo3D(room);

  if (
    room.status === 'racing' ||
    room.status === 'countdown'
  ) {
    updateRanking(room.players || []);
  }
});

// КЕРІ САНАУ
socket.on('race:countdown', data => {
  startCountdown(data?.seconds || 3);
});

// ЖАРЫС БАСТАЛДЫ
socket.on('race:started', data => {
  clearInterval(countdownInterval);

  const overlay = $('countdownOverlay');
  if (overlay) overlay.classList.add('hidden');

  showScreen('raceScreen');

  setText('raceStatus', '🏁 ЖАРЫС БАСТАЛДЫ!');

  const endsAt = Number(data?.endsAt) || Date.now() + 60000;

  startTimer(endsAt);

  if (currentRoom?.players) {
    updateRanking(currentRoom.players);
  }

  window.dispatchEvent(new CustomEvent('voice-race-started', {
    detail: data
  }));
});

// ЖАРЫС АЯҚТАЛДЫ
socket.on('race:finished', result => {
  showResults(result);

  window.dispatchEvent(new CustomEvent('voice-race-finished', {
    detail: result
  }));
});

// ҚАЙТА БАСТАУ
function resetGame(room) {
  clearInterval(timerInterval);
  clearInterval(countdownInterval);

  setText('timer', '60');
  setText('raceStatus', 'ЖАРЫСҚА ДАЙЫНДАЛЫҢЫЗ!');

  setHTML('topTen', '');
  setText('winnerName', 'ЖЕҢІМПАЗ');
  setText('winnerProgress', '');
  setHTML('topThree', '');
  setHTML('fullRanking', '');

  const overlay = $('countdownOverlay');
  if (overlay) overlay.classList.add('hidden');

  showScreen('lobbyScreen');

  if (room) {
    currentRoom = room;

    showPlayers(room.players || []);
    updateLobbyStatus(room);
    sendRoomTo3D(room);
  }

  window.dispatchEvent(new CustomEvent('voice-race-reset'));
}

socket.on('race:reset', room => {
  resetGame(room);
});

// ҚОСЫЛУ ҚАТЕСІ
socket.on('connect_error', error => {
  setText('status', 'Серверге қосылу қатесі');
  console.error('Socket connection error:', error);
});

// ЖАРЫСТЫ БАСТАУ
const startButton = $('start');

if (startButton) {
  startButton.addEventListener('click', () => {
    if (!roomCode || !currentRoom?.players?.length) {
      setText('status', 'Алдымен ойыншылардың қосылуын күтіңіз!');
      return;
    }

    if (currentRoom.status !== 'lobby') {
      setText('status', 'Жарысты бастау мүмкін емес.');
      return;
    }

    startButton.disabled = true;

    socket.emit('race:start', {
      code: roomCode
    });
  });
} else {
  console.error('HTML ішінде id="start" батырмасы табылмады!');
}

// ҚАЙТА БАСТАУ
const restartButton = $('restart');

if (restartButton) {
  restartButton.addEventListener('click', () => {
    if (!roomCode) return;

    restartButton.disabled = true;

    socket.emit('race:restart', {
      code: roomCode
    });

    setTimeout(() => {
      restartButton.disabled = false;
    }, 1500);
  });
}

// СЕРВЕРГЕ ҚОСЫЛУ
socket.on('connect', () => {
  console.log('VOICE RACE серверіне қосылды');
});

socket.on('disconnect', () => {
  setText('status', 'Сервермен байланыс үзілді');
});

// БӨЛМЕНІ АШУ
createRoom();
