
const socket = io();

const $ = id => document.getElementById(id);

let roomCode = null;
let roomCreated = false;
let latestRoom = null;

let timerInterval = null;
let countdownInterval = null;

// ========================================
// ЭКРАНДАРДЫ БАСҚАРУ
// ========================================

function showScreen(screenId) {
  const screens = [
    'lobbyScreen',
    'raceScreen',
    'resultScreen'
  ];

  screens.forEach(id => {
    const element = $(id);

    if (element) {
      element.classList.toggle('hidden', id !== screenId);
    }
  });

  if (screenId === 'raceScreen') {
    setTimeout(() => {
      window.dispatchEvent(new Event('resize'));
    }, 150);
  }
}

// ========================================
// МӘТІНДІ ЖАҢАРТУ
// ========================================

function setText(id, value) {
  const element = $(id);

  if (element) {
    element.textContent = value;
  }
}

// ========================================
// HTML ҚАУІПСІЗДІГІ
// ========================================

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[char]);
}

// ========================================
// ОЙЫН БӨЛМЕСІН АШУ
// ========================================

function connectRoom() {
  if (roomCreated || !socket.connected) return;

  socket.emit('room:create', {}, result => {
    if (!result || !result.ok || !result.room) {
      console.error('Бөлмені ашу мүмкін болмады:', result);

      setText(
        'lobbyStatus',
        'Бөлмені ашу мүмкін болмады. Бетті жаңартыңыз.'
      );

      return;
    }

    roomCreated = true;
    roomCode = result.room.code;
    latestRoom = result.room;

    setText('roomCode', roomCode);

    // Бастапқы экранда тек QR, қатысушылар саны және батырма көрінеді.
    const roomCodeElement = $('roomCode');

    if (roomCodeElement?.parentElement) {
      roomCodeElement.parentElement.style.display = 'none';
    }

    // QR код жасау
    const joinUrl =
      `${location.origin}/join.html?code=${encodeURIComponent(roomCode)}`;

    const qr = $('qr');

    if (qr) {
      qr.src =
        'https://api.qrserver.com/v1/create-qr-code/?size=260x260&data=' +
        encodeURIComponent(joinUrl);

      qr.alt = 'VOICE RACE ойынына қосылу QR коды';
    }

    console.log('VOICE RACE бөлмесі ашылды:', roomCode);
  });
}

// ========================================
// SOCKET.IO БАЙЛАНЫСЫ
// ========================================

socket.on('connect', () => {
  console.log('Серверге қосылды:', socket.id);
  connectRoom();
});

socket.on('disconnect', () => {
  console.warn('Сервермен байланыс үзілді');

  setText(
    'lobbyStatus',
    'Сервермен байланыс үзілді. Қайта қосылу күтілуде...'
  );
});

socket.on('connect_error', error => {
  console.error('Байланыс қатесі:', error.message);
});

// ========================================
// РЕЙТИНГТІ СҰРЫПТАУ
// ========================================

function getRanking(players) {
  return [...players].sort((a, b) => {
    return (
      (Number(b.progress) || 0) -
      (Number(a.progress) || 0)
    );
  });
}

// ========================================
// ТОП-10 КӨРСЕТУ
// ========================================

function renderTopTen(players) {
  const container = $('topTen');

  if (!container) return;

  const ranking = getRanking(players).slice(0, 10);

  if (!ranking.length) {
    container.innerHTML =
      '<p class="muted">Қатысушылар жоқ</p>';

    return;
  }

  container.innerHTML = ranking.map((player, index) => {
    const name = escapeHtml(
      player.name || `Ойыншы ${index + 1}`
    );

    const progress = Math.round(
      Number(player.progress) || 0
    );

    return `
      <div class="ranking-row">
        <span class="rank-number">${index + 1}</span>
        <b>${name}</b>
        <span class="rank-progress">${progress}%</span>
      </div>
    `;
  }).join('');
}

// ========================================
// ЖАРЫС ТАЙМЕРІ
// ========================================

function stopTimer() {
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
}

function updateTimer(endsAt) {
  stopTimer();

  if (!endsAt) return;

  function tick() {
    const remaining = Math.max(
      0,
      Number(endsAt) - Date.now()
    );

    const seconds = Math.ceil(remaining / 1000);

    const minutes = Math.floor(seconds / 60);
    const rest = seconds % 60;

    setText(
      'timer',
      `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`
    );

    if (remaining <= 0) {
      stopTimer();
    }
  }

  tick();

  timerInterval = setInterval(tick, 200);
}

// ========================================
// КЕРІ САНАҚ
// ========================================

function hideCountdown() {
  if (countdownInterval) {
    clearInterval(countdownInterval);
    countdownInterval = null;
  }

  $('countdownOverlay')?.classList.add('hidden');
}

function showCountdown(seconds = 3) {
  showScreen('raceScreen');

  hideCountdown();

  const overlay = $('countdownOverlay');
  const number = $('countdownNumber');

  if (!overlay || !number) return;

  let current = Number(seconds) || 3;

  overlay.classList.remove('hidden');
  number.textContent = current;

  countdownInterval = setInterval(() => {
    current--;

    if (current <= 0) {
      hideCountdown();
      return;
    }

    number.textContent = current;
  }, 1000);
}

// ========================================
// ЖЕҢІМПАЗ ЖӘНЕ ҮЗДІК ҮШТІК
// ========================================

function renderResults(result) {
  const ranking = Array.isArray(result?.ranking)
    ? result.ranking
    : [];

  const winner = result?.winner ||
    (ranking.length ? ranking[0] : null);

  // Жеңімпаздың аты
  setText(
    'winnerName',
    winner?.name || 'Жеңімпаз анықталмады'
  );

  // Жеңімпаздың нәтижесі
  const winnerResult = ranking.find(player =>
    winner &&
    (
      player.id === winner.id ||
      player.name === winner.name
    )
  );

  setText(
    'winnerProgress',
    winnerResult
      ? `НӘТИЖЕ: ${Math.round(Number(winnerResult.progress) || 0)}%`
      : ''
  );

  // Үздік үштік
  const topThree = $('topThree');

  if (topThree) {
    const medals = ['🥇', '🥈', '🥉'];

    topThree.innerHTML = ranking
      .slice(0, 3)
      .map((player, index) => `
        <div class="podium-card place-${index + 1}">
          <div class="podium-medal">${medals[index]}</div>

          <div class="podium-place">
            ${index + 1}-ОРЫН
          </div>

          <b>${escapeHtml(player.name)}</b>

          <span>
            ${Math.round(Number(player.progress) || 0)}%
          </span>
        </div>
      `)
      .join('') || '<p class="muted">Нәтиже жоқ</p>';
  }

  // Барлық қатысушылар рейтингі
  const fullRanking = $('fullRanking');

  if (fullRanking) {
    fullRanking.innerHTML = ranking.map((player, index) => `
      <div class="ranking-row">
        <span class="rank-number">
          ${player.place || index + 1}
        </span>

        <b>${escapeHtml(player.name)}</b>

        <span class="rank-progress">
          ${Math.round(Number(player.progress) || 0)}%
        </span>
      </div>
    `).join('') || '<p class="muted">Қатысушылар жоқ</p>';
  }

  showScreen('resultScreen');
}

// ========================================
// ҚАТЫСУШЫЛАР САНЫ ЖӘНЕ БӨЛМЕ ЖАҒДАЙЫ
// ========================================

socket.on('room:update', room => {
  if (!room || room.code !== roomCode) return;

  latestRoom = room;

  // 3D көрініске бөлме деректерін жіберу
  window.voiceRaceRoom = room;

  window.dispatchEvent(
    new CustomEvent('voice-race-room', {
      detail: room
    })
  );

  const players = Array.isArray(room.players)
    ? room.players
    : [];

  // Қатысушылар саны
  setText('count', players.length);

  // Бастапқы экрандағы батырма
  const startButton = $('start');

  if (startButton) {
    startButton.disabled =
      players.length === 0 ||
      room.status !== 'lobby';
  }

  // Бөлме күту режимінде
  if (room.status === 'lobby') {
    showScreen('lobbyScreen');

    setText(
      'lobbyStatus',
      'Ойыншылардың қосылуын күтеміз'
    );
  }

  // Кері санау режимі
  if (room.status === 'countdown') {
    showScreen('raceScreen');

    setText(
      'raceStatus',
      'ЖАРЫСҚА ДАЙЫНДАЛ!'
    );

    renderTopTen(players);
  }

  // Жарыс жүріп жатыр
  if (room.status === 'racing') {
    showScreen('raceScreen');

    setText(
      'raceStatus',
      '🏁 ЖАРЫС БАСТАЛДЫ!'
    );

    renderTopTen(players);

    if (room.endsAt) {
      updateTimer(room.endsAt);
    }
  }

  // Жарыс аяқталды
  if (room.status === 'finished') {
    stopTimer();
    hideCountdown();
  }
});

// ========================================
// ОЙЫНДЫ БАСТАУ
// ========================================

const startButton = $('start');

if (startButton) {
  startButton.addEventListener('click', () => {
    if (!roomCode || !socket.connected) return;

    if (!latestRoom || latestRoom.status !== 'lobby') {
      return;
    }

    if (!latestRoom.players?.length) {
      return;
    }

    startButton.disabled = true;

    setText(
      'lobbyStatus',
      'ЖАРЫС БАСТАЛУҒА ДАЙЫНДАЛУДА...'
    );

    socket.emit('race:start', {
      code: roomCode
    });
  });
}

// ========================================
// СЕРВЕРДЕН КЕРІ САНАҚ КЕЛДІ
// ========================================

socket.on('race:countdown', data => {
  stopTimer();

  showScreen('raceScreen');

  setText(
    'raceStatus',
    'ЖАРЫСҚА ДАЙЫНДАЛ!'
  );

  showCountdown(data?.seconds || 3);
});

// ========================================
// ЖАРЫС БАСТАЛДЫ
// ========================================

socket.on('race:started', data => {
  hideCountdown();

  showScreen('raceScreen');

  setText(
    'raceStatus',
    '🏁 ЖАРЫС БАСТАЛДЫ!'
  );

  if (data?.endsAt) {
    updateTimer(data.endsAt);
  }

  window.dispatchEvent(
    new Event('voice-race-started')
  );
});

// ========================================
// ЖАРЫС АЯҚТАЛДЫ
// ========================================

socket.on('race:finished', result => {
  stopTimer();
  hideCountdown();

  console.log('Жарыс нәтижесі:', result);

  renderResults(result);

  window.dispatchEvent(
    new Event('voice-race-finished')
  );
});

// ========================================
// ЖАРЫСТЫ ҚАЙТА БАСТАУ
// ========================================

const restartButton = $('restart');

if (restartButton) {
  restartButton.addEventListener('click', () => {
    if (!roomCode || !socket.connected) {
      alert('Сервермен байланыс жоқ.');
      return;
    }

    if (!latestRoom || latestRoom.status !== 'finished') {
      return;
    }

    restartButton.disabled = true;

    restartButton.textContent = 'ДАЙЫНДАЛУДА...';

    socket.emit(
      'race:restart',
      { code: roomCode },
      result => {
        restartButton.disabled = false;

        restartButton.textContent =
          'ЖАРЫСТЫ ҚАЙТА БАСТАУ';

        if (!result?.ok) {
          alert(
            result?.error ||
            'Жарысты қайта бастау мүмкін болмады.'
          );
        }
      }
    );
  });
}

// ========================================
// БАСТАПҚЫ КҮЙ
// ========================================

showScreen('lobbyScreen');

if (socket.connected) {
  connectRoom();
}

console.log('VOICE RACE TV жүйесі дайын.');
