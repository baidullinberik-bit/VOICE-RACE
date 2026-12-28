
const socket = io();
const $ = id => document.getElementById(id);

let roomCode = null;
let roomCreated = false;
let timerInterval = null;
let latestRoom = null;

function setText(id, value) {
  const element = $(id);
  if (element) element.textContent = value;
}

function showScreen(screenId) {
  ['lobbyScreen', 'raceScreen', 'resultScreen'].forEach(id => {
    const element = $(id);
    if (element) element.classList.toggle('hidden', id !== screenId);
  });

  if (screenId === 'raceScreen') {
    setTimeout(() => {
      window.dispatchEvent(new Event('voice-race-resize'));
    }, 100);
  }
}

function connectRoom() {
  if (roomCreated || !socket.connected) return;

  socket.emit('room:create', {}, result => {
    if (!result?.ok || !result.room) {
      setText('lobbyStatus', 'Бөлмені ашу мүмкін болмады. Бетті жаңартыңыз.');
      return;
    }

    roomCreated = true;
    roomCode = result.room.code;
    setText('roomCode', roomCode);

    const joinUrl =
      `${location.origin}/join.html?code=${encodeURIComponent(roomCode)}`;

    const qr = $('qr');
    if (qr) {
      qr.src =
        'https://api.qrserver.com/v1/create-qr-code/?size=260x260&data=' +
        encodeURIComponent(joinUrl);
    }
  });
}

socket.on('connect', connectRoom);

socket.on('disconnect', () => {
  setText('lobbyStatus', 'Сервермен байланыс үзілді...');
});

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[char]);
}

function getRanking(players) {
  return [...players].sort((a, b) =>
    Number(b.progress || 0) - Number(a.progress || 0)
  );
}

function renderTopTen(players) {
  const container = $('topTen');
  if (!container) return;

  const ranking = getRanking(players).slice(0, 10);

  container.innerHTML = ranking.length
    ? ranking.map((player, index) => `
        <div class="ranking-row">
          <span class="rank-number">${index + 1}</span>
          <b>${escapeHtml(player.name)}</b>
          <span class="rank-progress">${Math.round(Number(player.progress) || 0)}%</span>
        </div>
      `).join('')
    : '<p class="muted">Қатысушылар жоқ</p>';
}

function renderResults(result) {
  const ranking = Array.isArray(result?.ranking)
    ? result.ranking
    : [];

  const winner = result?.winner ||
    (ranking.length ? ranking[0] : null);

  setText('winnerName', winner?.name || 'Жеңімпаз анықталмады');

  const winnerProgress = ranking.find(p =>
    p.id === winner?.id || p.name === winner?.name
  );

  setText(
    'winnerProgress',
    winnerProgress
      ? `НӘТИЖЕ: ${Math.round(Number(winnerProgress.progress) || 0)}%`
      : ''
  );

  const topThree = $('topThree');
  if (topThree) {
    topThree.innerHTML = ranking.slice(0, 3).map((player, index) => `
      <div class="podium-card place-${index + 1}">
        <div class="podium-medal">${['🥇', '🥈', '🥉'][index]}</div>
        <div class="podium-place">${index + 1}-ОРЫН</div>
        <b>${escapeHtml(player.name)}</b>
        <span>${Math.round(Number(player.progress) || 0)}%</span>
      </div>
    `).join('') || '<p class="muted">Нәтиже жоқ</p>';
  }

  const fullRanking = $('fullRanking');
  if (fullRanking) {
    fullRanking.innerHTML = ranking.map(player => `
      <div class="ranking-row">
        <span class="rank-number">${player.place}</span>
        <b>${escapeHtml(player.name)}</b>
        <span class="rank-progress">${Math.round(Number(player.progress) || 0)}%</span>
      </div>
    `).join('') || '<p class="muted">Қатысушылар жоқ</p>';
  }

  showScreen('resultScreen');
}

function updateTimer(endsAt) {
  clearInterval(timerInterval);

  function tick() {
    const remaining = Math.max(0, endsAt - Date.now());
    const seconds = Math.ceil(remaining / 1000);
    const minutes = Math.floor(seconds / 60);
    const rest = seconds % 60;

    setText(
      'timer',
      `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`
    );

    if (remaining <= 0) clearInterval(timerInterval);
  }

  tick();
  timerInterval = setInterval(tick, 200);
}

function showCountdown(seconds = 3) {
  showScreen('raceScreen');

  const overlay = $('countdownOverlay');
  const number = $('countdownNumber');

  if (!overlay || !number) return;

  overlay.classList.remove('hidden');
  number.textContent = seconds;
}

function hideCountdown() {
  $('countdownOverlay')?.classList.add('hidden');
}

socket.on('room:update', room => {
  if (!room || room.code !== roomCode) return;

  latestRoom = room;
  window.voiceRaceRoom = room;

  window.dispatchEvent(new CustomEvent('voice-race-room', {
    detail: room
  }));

  const players = Array.isArray(room.players) ? room.players : [];
  setText('count', players.length);

  const startButton = $('start');
  if (startButton) {
    startButton.disabled = !players.length || room.status !== 'lobby';
  }

  if (room.status === 'lobby') {
    showScreen('lobbyScreen');
    setText('lobbyStatus', 'Ойыншылардың қосылуын күтеміз');
  }

  if (room.status === 'countdown') {
    showScreen('raceScreen');
    setText('raceStatus', 'ЖАРЫСҚА ДАЙЫНДАЛ!');
    renderTopTen(players);
  }

  if (room.status === 'racing') {
    showScreen('raceScreen');
    setText('raceStatus', '🏁 ЖАРЫС БАСТАЛДЫ!');
    renderTopTen(players);

    if (room.endsAt) updateTimer(room.endsAt);
  }

  if (room.status === 'finished') {
    clearInterval(timerInterval);
  }
});

$('start')?.addEventListener('click', () => {
  if (!roomCode || !latestRoom || latestRoom.status !== 'lobby') return;

  $('start').disabled = true;
  socket.emit('race:start', { code: roomCode });
});

socket.on('race:countdown', data => {
  showScreen('raceScreen');
  setText('raceStatus', 'ЖАРЫСҚА ДАЙЫНДАЛ!');
  showCountdown(data?.seconds || 3);
});

socket.on('race:started', data => {
  hideCountdown();
  showScreen('raceScreen');
  setText('raceStatus', '🏁 ЖАРЫС БАСТАЛДЫ!');

  if (data?.endsAt) updateTimer(data.endsAt);

  window.dispatchEvent(new Event('voice-race-started'));
});

socket.on('race:finished', result => {
  clearInterval(timerInterval);
  hideCountdown();
  renderResults(result);
  window.dispatchEvent(new Event('voice-race-finished'));
});

$('restart')?.addEventListener('click', () => {
  if (!roomCode || !socket.connected) return;

  $('restart').disabled = true;

  socket.emit('race:restart', { code: roomCode }, result => {
    $('restart').disabled = false;

    if (!result?.ok) {
      alert(result?.error || 'Жарысты қайта бастау мүмкін болмады.');
    }
  });
});

if (socket.connected) connectRoom();
