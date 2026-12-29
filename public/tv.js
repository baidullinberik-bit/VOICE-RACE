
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

// ------------------------------
// ОЙЫНШЫЛАРДЫ СҰРЫПТАУ
// ------------------------------

function sortPlayers(players) {
  return [...(players || [])].sort((a, b) => {
    const progressA = Number(a.progress || 0);
    const progressB = Number(b.progress || 0);

    if (progressB !== progressA) {
      return progressB - progressA;
    }

    const speedA = Number(a.speed || 0);
    const speedB = Number(b.speed || 0);

    if (speedB !== speedA) {
      return speedB - speedA;
    }

    return String(a.name || '').localeCompare(
      String(b.name || ''),
      'kk'
    );
  });
}

function getProgress(player) {
  return Math.max(
    0,
    Math.min(100, Number(player.progress || 0))
  );
}

// ------------------------------
// ОЙЫНШЫЛАР ТІЗІМІ
// ------------------------------

function showPlayers(players) {
  $('count').textContent = players.length;

  $('players').innerHTML = players.length
    ? players.map((player, index) => `
        <div class="player-chip">
          ${CAR_ICONS[index % CAR_ICONS.length]}
          <b>${escapeHtml(player.name)}</b>
        </div>
      `).join('')
    : '<p class="muted">Әзірге ойыншы жоқ</p>';
}

// ------------------------------
// ТОП-10 РЕЙТИНГІ
// ------------------------------

function updateRanking(players) {
  const ranked = sortPlayers(players);
  const topTen = ranked.slice(0, 10);

  $('topTen').innerHTML = `
    <div class="ranking-heading">
      🏆 ТОП-10 ОЙЫНШЫ
    </div>

    ${topTen.map((player, index) => {
      const progress = getProgress(player);

      return `
        <div class="ranking-row">
          <span class="ranking-name">
            <b class="rank-number">${index + 1}</b>
            ${escapeHtml(player.name)}
          </span>

          <span class="ranking-score">
            ${Math.round(progress)}%
          </span>
        </div>
      `;
    }).join('')}

    ${ranked.length === 0
      ? '<p class="muted">Рейтинг әзірге бос</p>'
      : ''
    }
  `;
}

// ------------------------------
// БӨЛМЕ КҮЙІ
// ------------------------------

function updateLobbyStatus(room) {
  if (room.status === 'lobby') {
    $('status').textContent = 'Ойыншылардың қосылуын күтеміз';
  } else if (room.status === 'countdown') {
    $('status').textContent = 'ЖАРЫС БАСТАЛУҒА ДАЙЫНДАЛУДА';
  } else if (room.status === 'racing') {
    $('status').textContent = '🏁 ЖАРЫС ЖҮРУДЕ!';
  } else if (room.status === 'finished') {
    $('status').textContent = 'ЖАРЫС АЯҚТАЛДЫ';
  }

  $('start').disabled =
    !room.players?.length || room.status !== 'lobby';
}

// ------------------------------
// ТАЙМЕР
// ------------------------------

function startTimer(endsAt) {
  clearInterval(timerInterval);

  function tick() {
    const remaining = Math.max(
      0,
      Math.ceil((endsAt - Date.now()) / 1000)
    );

    $('timer').textContent = remaining;

    if (remaining <= 0) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
  }

  tick();
  timerInterval = setInterval(tick, 250);
}

// ------------------------------
// КЕРІ САНАУ
// ------------------------------

function startCountdown(seconds = 3) {
  clearInterval(countdownInterval);

  showScreen('raceScreen');

  $('countdownOverlay').classList.remove('hidden');
  $('countdownNumber').textContent = seconds;

  let remaining = seconds;

  countdownInterval = setInterval(() => {
    remaining--;

    if (remaining > 0) {
      $('countdownNumber').textContent = remaining;
    } else {
      clearInterval(countdownInterval);
      countdownInterval = null;

      $('countdownOverlay').classList.add('hidden');
      $('raceStatus').textContent = '🏁 ЖАРЫС БАСТАЛДЫ!';
    }
  }, 1000);
}

// ------------------------------
// ҚОРЫТЫНДЫ РЕЙТИНГ
// ------------------------------

function showResults(result) {
  clearInterval(timerInterval);
  clearInterval(countdownInterval);

  timerInterval = null;
  countdownInterval = null;

  $('countdownOverlay').classList.add('hidden');

  // Сервер жіберген дайын рейтингті сақтау
  const ranking = [...(result.ranking || result.players || [])]
    .sort((a, b) => Number(a.place || 999999) - Number(b.place || 999999));

  // Жеңімпазды сервердің жауабынан тікелей алу
  const winner = result.winner || ranking[0] || null;

  // Жеңімпаздың рейтингтегі нәтижесі
  const winnerResult = winner
    ? ranking.find(player => player.id === winner.id)
    : null;

  showScreen('resultScreen');

  $('winnerName').textContent = winner
    ? `🏆 ${winner.name}`
    : 'ЖЕҢІМПАЗ АНЫҚТАЛМАДЫ';

  $('winnerProgress').textContent = winnerResult
    ? `Нәтижесі: ${Math.round(getProgress(winnerResult))}%`
    : winner
      ? 'Жеңімпаз анықталды!'
      : '';

  // ҮЗДІК ҮШТІК
  $('topThree').innerHTML = ranking.slice(0, 3).map((player, index) => {
    const place = Number(player.place) || index + 1;

    return `
      <div class="ranking-row">
        <span class="ranking-name">
          <b class="rank-number">${place}</b>
          ${escapeHtml(player.name)}
        </span>

        <b>${Math.round(getProgress(player))}%</b>
      </div>
    `;
  }).join('') || '<p>Нәтиже жоқ</p>';

  // ТОЛЫҚ РЕЙТИНГ
  $('fullRanking').innerHTML = ranking.map((player, index) => {
    const place = Number(player.place) || index + 1;

    return `
      <div class="ranking-row">
        <span class="ranking-name">
          <b class="rank-number">${place}</b>
          ${escapeHtml(player.name)}
        </span>

        <b>${Math.round(getProgress(player))}%</b>
      </div>
    `;
  }).join('') || '<p>Нәтиже жоқ</p>';
}

// ------------------------------
// QR КОД ЖӘНЕ БӨЛМЕ АШУ
// ------------------------------

function createRoom() {
  socket.emit('room:create', {}, result => {
    if (!result?.ok) {
      $('status').textContent = 'Бөлмені ашу мүмкін болмады';
      return;
    }

    roomCode = result.room.code;

    $('roomCode').textContent = '';

    const joinUrl =
      `${location.origin}/join.html?code=${encodeURIComponent(roomCode)}`;

    $('qr').src =
      `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(joinUrl)}`;

    currentRoom = result.room;

    sendRoomTo3D(currentRoom);
    showPlayers(currentRoom.players || []);
    updateLobbyStatus(currentRoom);
  });
}

// ------------------------------
// БӨЛМЕ ЖАҢАРТЫЛДЫ
// ------------------------------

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

// ------------------------------
// КЕРІ САНАУ
// ------------------------------

socket.on('race:countdown', data => {
  startCountdown(data?.seconds || 3);
});

// ------------------------------
// ЖАРЫС БАСТАЛДЫ
// ------------------------------

socket.on('race:started', data => {
  clearInterval(countdownInterval);
  countdownInterval = null;

  $('countdownOverlay').classList.add('hidden');

  showScreen('raceScreen');

  $('raceStatus').textContent = '🏁 ЖАРЫС БАСТАЛДЫ!';

  const endsAt = Number(data?.endsAt) || Date.now() + 60000;

  startTimer(endsAt);

  if (currentRoom?.players) {
    updateRanking(currentRoom.players);
  }

  window.dispatchEvent(new CustomEvent('voice-race-started', {
    detail: data
  }));
});

// ------------------------------
// ЖАРЫС АЯҚТАЛДЫ
// ------------------------------

socket.on('race:finished', result => {
  showResults(result);

  window.dispatchEvent(new CustomEvent('voice-race-finished', {
    detail: result
  }));
});

// ------------------------------
// ҚАЙТА БАСТАУ
// ------------------------------

function resetGame(room) {
  clearInterval(timerInterval);
  clearInterval(countdownInterval);

  timerInterval = null;
  countdownInterval = null;

  $('timer').textContent = '60';
  $('raceStatus').textContent = 'ЖАРЫСҚА ДАЙЫНДАЛЫҢЫЗ!';
  $('topTen').innerHTML = '';

  $('winnerName').textContent = 'ЖЕҢІМПАЗ';
  $('winnerProgress').textContent = '';
  $('topThree').innerHTML = '';
  $('fullRanking').innerHTML = '';

  $('countdownOverlay').classList.add('hidden');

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

// ------------------------------
// ҚАТЕЛЕР
// ------------------------------

socket.on('connect_error', error => {
  $('status').textContent = 'Серверге қосылу қатесі';
  console.error('Socket connection error:', error);
});

// ------------------------------
// ЖАРЫСТЫ БАСТАУ
// ------------------------------

$('start').addEventListener('click', () => {
  if (!roomCode || !currentRoom?.players?.length) return;

  $('start').disabled = true;

  socket.emit('race:start', {
    code: roomCode
  });
});

// ------------------------------
// ЖАРЫСТЫ ҚАЙТА БАСТАУ
// ------------------------------

$('restart').addEventListener('click', () => {
  if (!roomCode) return;

  $('restart').disabled = true;

  socket.emit('race:restart', {
    code: roomCode
  });

  setTimeout(() => {
    $('restart').disabled = false;
  }, 1500);
});

// ------------------------------
// СЕРВЕРГЕ ҚОСЫЛУ
// ------------------------------

socket.on('connect', () => {
  console.log('VOICE RACE серверіне қосылды');
});

// ------------------------------
// БӨЛМЕНІ АШУ
// ------------------------------

createRoom();
