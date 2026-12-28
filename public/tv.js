const socket = io();

const $ = id => document.getElementById(id);

let roomCode = null;
let roomCreated = false;

function setText(id, value) {
  const element = $(id);
  if (element) element.textContent = value;
}

function connectRoom() {
  if (roomCreated) return;
  if (!socket.connected) return;

  socket.emit('room:create', {}, result => {
    if (!result || !result.ok || !result.room) {
      console.error('Ойын бөлмесін ашу мүмкін болмады:', result);
      setText('status', 'Бөлмені ашу мүмкін болмады. Бетті жаңартыңыз.');
      return;
    }

    roomCreated = true;
    roomCode = result.room.code;

    setText('roomCode', roomCode);

    const qr = $('qr');

    if (qr) {
      const joinUrl =
        `${location.origin}/join.html?code=${encodeURIComponent(roomCode)}`;

      qr.src =
        'https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=' +
        encodeURIComponent(joinUrl);

      qr.alt = 'VOICE RACE ойынына қосылу QR коды';
    }
  });
}

// Серверге қосылған кезде бөлме ашу
socket.on('connect', () => {
  console.log('VOICE RACE серверіне қосылды:', socket.id);
  connectRoom();
});

socket.on('disconnect', () => {
  setText('status', 'Сервермен байланыс үзілді. Қайта қосылу күтілуде...');
});

// HTML-ге қауіпсіз мәтін шығару
function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[char]);
}

// Ойыншылар тізімін жаңарту
function renderPlayers(players) {
  const count = $('count');
  const list = $('players');

  if (count) {
    count.textContent = players.length;
  }

  if (!list) return;

  if (!players.length) {
    list.innerHTML = '<p class="muted">Әзірге ойыншы жоқ</p>';
    return;
  }

  list.innerHTML = players.map((player, index) => {
    const icons = ['🏎️', '🚗', '🏁', '🏎️', '🚘', '🏁'];
    const name = escapeHtml(player.name || `Ойыншы ${index + 1}`);

    return `
      <div class="player-chip">
        ${icons[index % icons.length]}
        <b>${name}</b>
      </div>
    `;
  }).join('');
}

// Бөлме жаңартылғанда
socket.on('room:update', room => {
  if (!room || room.code !== roomCode) return;

  const players = Array.isArray(room.players) ? room.players : [];

  // 3D көрініске ойыншылар туралы мәлімет жіберу
  window.voiceRaceRoom = room;

  window.dispatchEvent(
    new CustomEvent('voice-race-room', {
      detail: room
    })
  );

  renderPlayers(players);

  const startButton = $('start');

  if (startButton) {
    startButton.disabled =
      players.length === 0 || room.status !== 'lobby';
  }

  if (room.status === 'lobby') {
    setText('status', 'Ойыншылардың қосылуын күтеміз');
  } else if (room.status === 'countdown') {
    setText('status', 'ЖАРЫС БАСТАЛУҒА ДАЙЫНДАЛУДА');
  } else if (room.status === 'racing') {
    setText('status', '🏁 ЖАРЫС ЖҮРУДЕ');
  } else if (room.status === 'finished') {
    setText('status', '🏆 ЖАРЫС АЯҚТАЛДЫ');
  }
});

// Жарысты бастау батырмасы
const startButton = $('start');

if (startButton) {
  startButton.addEventListener('click', () => {
    if (!roomCode || startButton.disabled) return;

    startButton.disabled = true;
    setText('status', 'ЖАРЫС БАСТАЛУҒА ДАЙЫНДАЛУДА...');

    socket.emit('race:start', {
      code: roomCode
    });
  });
}

// Кері санау
socket.on('race:countdown', () => {
  setText('status', '3... 2... 1...');
});

// Жарыс басталды
socket.on('race:started', () => {
  setText('status', '🏁 ЖАРЫС БАСТАЛДЫ!');

  window.dispatchEvent(
    new Event('voice-race-started')
  );
});

// Жарыс аяқталды
socket.on('race:finished', result => {
  if (result && result.winner) {
    setText(
      'status',
      `🏆 ЖЕҢІМПАЗ: ${result.winner.name || 'Ойыншы'}`
    );
  } else {
    setText('status', '🏁 ЖАРЫС АЯҚТАЛДЫ');
  }
});

// Socket.io дайын болса, бөлмені ашу
if (socket.connected) {
  connectRoom();
}
