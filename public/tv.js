
const socket = io();

const $ = id => document.getElementById(id);

let roomCode = null;
let raceTimer = null;

function showScreen(screenId) {
  ['lobbyScreen', 'raceScreen', 'resultScreen'].forEach(id => {
    const screen = $(id);
    if (screen) screen.classList.toggle('hidden', id !== screenId);
  });
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[char]);
}

function updatePlayers(room) {
  const players = room.players || [];

  if ($('count')) $('count').textContent = players.length;

  if ($('players')) {
    $('players').innerHTML = players.length
      ? players.map((player, index) => `
          <div class="player-chip">
            🏎️ <b>${escapeHtml(player.name)}</b>
          </div>
        `).join('')
      : '<p class="muted">Әзірге ойыншы жоқ</p>';
  }

  if ($('start')) {
    $('start').disabled =
      players.length === 0 || room.status !== 'lobby';
  }

  if ($('status')) {
    $('status').textContent =
      room.status === 'lobby'
        ? 'Ойыншылардың қосылуын күтеміз'
        : room.status === 'countdown'
          ? 'ЖАРЫС БАСТАЛУҒА ДАЙЫНДАЛУДА'
          : room.status === 'racing'
            ? 'ЖАРЫС ЖҮРУДЕ'
            : 'ЖАРЫС АЯҚТАЛДЫ';
  }
}

function startTimer(endsAt) {
  if (raceTimer) clearInterval(raceTimer);

  const update = () => {
    const remaining = Math.max(0, endsAt - Date.now());
    const seconds = Math.ceil(remaining / 1000);

    if ($('timer')) {
      $('timer').textContent =
        `00:${String(seconds).padStart(2, '0')}`;
    }

    if (remaining <= 0 && raceTimer) {
      clearInterval(raceTimer);
      raceTimer = null;
    }
  };

  update();
  raceTimer = setInterval(update, 250);
}

function showCountdown(seconds) {
  showScreen('raceScreen');

  const overlay = $('countdownOverlay');
  const number = $('countdownNumber');

  if (!overlay || !number) return;

  overlay.classList.remove('hidden');

  let current = seconds;

  number.textContent = current;

  const countdown = setInterval(() => {
    current--;

    if (current > 0) {
      number.textContent = current;
    } else {
      clearInterval(countdown);
      number.textContent = 'GO!';
      setTimeout(() => overlay.classList.add('hidden'), 700);
    }
  }, 1000);
}

function showRanking(ranking) {
  const list = ranking || [];

  if ($('topTen')) {
    $('topTen').innerHTML = list.slice(0, 10).map(player => `
      <div class="ranking-row">
        <span>${player.place}.</span>
        <b>${escapeHtml(player.name)}</b>
        <span>${Math.round(player.progress || 0)}%</span>
      </div>
    `).join('');
  }

  if ($('topThree')) {
    $('topThree').innerHTML = list.slice(0, 3).map(player => `
      <div class="ranking-row">
        <b>${player.place}-орын</b>
        <span>${escapeHtml(player.name)}</span>
      </div>
    `).join('');
  }

  if ($('fullRanking')) {
    $('fullRanking').innerHTML = list.map(player => `
      <div class="ranking-row">
        <span>${player.place}-орын</span>
        <b>${escapeHtml(player.name)}</b>
        <span>${Math.round(player.progress || 0)}%</span>
      </div>
    `).join('');
  }
}

// Бөлме құру және QR код шығару
function connectRoom() {
  socket.emit('room:create', {}, result => {
    if (!result?.ok) {
      if ($('status')) $('status').textContent = 'Бөлмені ашу мүмкін болмады';
      return;
    }

    roomCode = result.room.code;

    // Бөлме кодын экранда көрсетпейміз
    if ($('roomCode')) $('roomCode').hidden = true;

    const joinUrl =
      `${location.origin}/join.html?code=${encodeURIComponent(roomCode)}`;

    if ($('qr')) {
      $('qr').src =
        `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(joinUrl)}`;
    }

    window.voiceRaceRoom = result.room;
    window.dispatchEvent(new CustomEvent('voice-race-room', {
      detail: result.room
    }));
  });
}

// Ойыншылар мен бөлме күйінің жаңаруы
socket.on('room:update', room => {
  if (room.code !== roomCode) return;

  window.voiceRaceRoom = room;

  window.dispatchEvent(new CustomEvent('voice-race-room', {
    detail: room
  }));

  updatePlayers(room);

  if (room.status === 'finished') {
    showScreen('resultScreen');
  }
});

// Кері санау
socket.on('race:countdown', data => {
  showCountdown(data?.seconds || 3);
});

// Жарыстың басталуы
socket.on('race:started', data => {
  showScreen('raceScreen');

  window.dispatchEvent(new Event('voice-race-started'));

  if (data?.endsAt) startTimer(data.endsAt);

  if ($('raceStatus')) {
    $('raceStatus').textContent = '🏁 ЖАРЫС БАСТАЛДЫ!';
  }
});

// Жарыстың аяқталуы
socket.on('race:finished', result => {
  if (raceTimer) {
    clearInterval(raceTimer);
    raceTimer = null;
  }

  showScreen('resultScreen');

  const winner = result?.winner;

  if ($('winnerName')) {
    $('winnerName').textContent =
      winner ? winner.name : 'Жеңімпаз анықталмады';
  }

  if ($('winnerProgress')) {
    $('winnerProgress').textContent =
      winner ? '🏆 ЖЕҢІМПАЗ' : 'ЖАРЫС АЯҚТАЛДЫ';
  }

  showRanking(result?.ranking || []);
});

// Жарысты бастау батырмасы
if ($('start')) {
  $('start').addEventListener('click', () => {
    if (!roomCode) return;

    $('start').disabled = true;
    socket.emit('race:start', { code: roomCode });
  });
}

// Қайта бастау әзірге сервер жағынан қосылмаған.
// Келесі қадамда осы функцияны іске қосамыз.
if ($('restart')) {
  $('restart').addEventListener('click', () => {
    socket.emit('race:restart', { code: roomCode });
  });
}

// Сервермен байланыс
socket.on('connect', () => {
  console.log('VOICE RACE серверіне қосылды');
});

socket.on('connect_error', error => {
  console.error('Серверге қосылу қатесі:', error.message);
});

connectRoom();
