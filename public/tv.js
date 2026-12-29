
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
    $(id).classList.toggle('hidden', id !== screenId);
  });
}

function sendRoomTo3D(room) {
  window.voiceRaceRoom = room;

  window.dispatchEvent(new CustomEvent('voice-race-room', {
    detail: room
  }));
}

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

function updateRanking(players) {
  const ranked = [...players].sort(
    (a, b) => Number(b.progress || 0) - Number(a.progress || 0)
  );

  $('topTen').innerHTML = ranked.slice(0, 10).map((player, index) => `
    <div class="ranking-row">
      <span>${index + 1}. ${escapeHtml(player.name)}</span>
      <b>${Math.round(Number(player.progress || 0))}%</b>
    </div>
  `).join('') || '<p class="muted">Рейтинг әзірге бос</p>';
}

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
    !room.players.length || room.status !== 'lobby';
}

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
    }
  }

  tick();
  timerInterval = setInterval(tick, 250);
}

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
      $('countdownOverlay').classList.add('hidden');
      $('raceStatus').textContent = '🏁 ЖАРЫС БАСТАЛДЫ!';
    }
  }, 1000);
}

function showResults(result) {
  clearInterval(timerInterval);
  clearInterval(countdownInterval);

  $('countdownOverlay').classList.add('hidden');

  const ranking = result.ranking || [];
  const winner = result.winner;

  showScreen('resultScreen');

  $('winnerName').textContent = winner
    ? `🏆 ${winner.name}`
    : 'ЖЕҢІМПАЗ АНЫҚТАЛМАДЫ';

  const winnerResult = ranking.find(
    player => player.name === winner?.name
  );

  $('winnerProgress').textContent = winnerResult
    ? `Нәтижесі: ${winnerResult.progress}%`
    : '';

  $('topThree').innerHTML = ranking.slice(0, 3).map(player => `
    <div class="ranking-row">
      <span>${player.place}. ${escapeHtml(player.name)}</span>
      <b>${Math.round(Number(player.progress || 0))}%</b>
    </div>
  `).join('') || '<p>Нәтиже жоқ</p>';

  $('fullRanking').innerHTML = ranking.map(player => `
    <div class="ranking-row">
      <span>${player.place}. ${escapeHtml(player.name)}</span>
      <b>${Math.round(Number(player.progress || 0))}%</b>
    </div>
  `).join('') || '<p>Нәтиже жоқ</p>';
}

function createRoom() {
  socket.emit('room:create', {}, result => {
    if (!result?.ok) {
      $('status').textContent = 'Бөлмені ашу мүмкін болмады';
      return;
    }

    roomCode = result.room.code;

    $('roomCode').textContent = '';

    const joinUrl = `${location.origin}/join.html?code=${encodeURIComponent(roomCode)}`;

    $('qr').src =
      `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(joinUrl)}`;

    currentRoom = result.room;
    sendRoomTo3D(currentRoom);
  });
}

// Бөлме жаңартылды
socket.on('room:update', room => {
  if (!roomCode || room.code !== roomCode) return;

  currentRoom = room;

  showPlayers(room.players || []);
  updateLobbyStatus(room);
  sendRoomTo3D(room);

  if (room.status === 'racing') {
    updateRanking(room.players || []);
  }
});

// Кері санау
socket.on('race:countdown', data => {
  startCountdown(data?.seconds || 3);
});

// Жарыс басталды
socket.on('race:started', data => {
  clearInterval(countdownInterval);

  $('countdownOverlay').classList.add('hidden');

  showScreen('raceScreen');

  $('raceStatus').textContent = '🏁 ЖАРЫС БАСТАЛДЫ!';

  const endsAt = Number(data?.endsAt) || Date.now() + 60000;

  startTimer(endsAt);

  window.dispatchEvent(new CustomEvent('voice-race-started', {
    detail: data
  }));
});

// Жарыс аяқталды
socket.on('race:finished', result => {
  showResults(result);

  window.dispatchEvent(new CustomEvent('voice-race-finished', {
    detail: result
  }));
});

// Сервер қатесі
socket.on('connect_error', error => {
  $('status').textContent = 'Серверге қосылу қатесі';
  console.error('Socket connection error:', error);
});

// Жарысты бастау
$('start').addEventListener('click', () => {
  if (!roomCode || !currentRoom?.players?.length) return;

  $('start').disabled = true;

  socket.emit('race:start', {
    code: roomCode
  });
});

// Жарысты қайта бастау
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

// Қайта басталған кездегі күй
socket.on('race:reset', room => {
  clearInterval(timerInterval);
  clearInterval(countdownInterval);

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
});

// Серверге қайта қосылу
socket.on('connect', () => {
  console.log('VOICE RACE серверіне қосылды');
});

// Бөлмені ашу
createRoom();
