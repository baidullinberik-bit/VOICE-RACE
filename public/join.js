
const socket = io();

const $ = id => document.getElementById(id);

const params = new URLSearchParams(location.search);
const roomCode = params.get('code') || '';

let audioContext = null;
let analyser = null;
let microphoneStream = null;
let microphoneSource = null;
let audioData = null;
let animationFrame = null;

let joined = false;
let racing = false;
let currentPlayerId = null;
let currentSpeed = 0;

const CARS = [
  { id: 'gtr', name: 'NISSAN GT-R', emoji: '🏎️' },
  { id: 'supra', name: 'TOYOTA SUPRA', emoji: '🚗' },
  { id: 'ferrari', name: 'FERRARI', emoji: '🏎️' },
  { id: 'lamborghini', name: 'LAMBORGHINI', emoji: '🚘' },
  { id: 'bmw', name: 'BMW M4', emoji: '🚗' },
  { id: 'mazda', name: 'MAZDA RX-7', emoji: '🏎️' }
];

function setStatus(message) {
  const element = $('status');
  if (element) element.textContent = message;
}

function showScreen(id) {
  [
    'joinScreen',
    'waitingScreen',
    'raceScreen',
    'finishedScreen'
  ].forEach(screenId => {
    const element = $(screenId);
    if (element) {
      element.classList.toggle('hidden', screenId !== id);
    }
  });
}

function renderCars() {
  const container = $('cars');

  if (!container) return;

  container.innerHTML = CARS.map(car => `
    <button
      type="button"
      class="car-option"
      data-car="${car.id}">
      <span>${car.emoji}</span>
      <b>${car.name}</b>
    </button>
  `).join('');

  container.querySelectorAll('.car-option').forEach(button => {
    button.addEventListener('click', () => {
      container.querySelectorAll('.car-option').forEach(item => {
        item.classList.remove('selected');
      });

      button.classList.add('selected');
      selectedCar = button.dataset.car;
    });
  });

  selectedCar = CARS[0].id;

  container.querySelector('[data-car="gtr"]')
    ?.classList.add('selected');
}

let selectedCar = 'gtr';

function joinRoom() {
  const name = $('playerName')?.value.trim();

  if (!name) {
    setStatus('Атыңызды енгізіңіз!');
    return;
  }

  if (!roomCode) {
    setStatus('QR код арқылы қайта кіріңіз.');
    return;
  }

  if (!socket.connected) {
    setStatus('Серверге қосылу күтілуде...');
    return;
  }

  setStatus('Ойынға қосылуда...');

  socket.emit('room:join', {
    code: roomCode,
    name,
    car: selectedCar
  }, result => {
    if (!result?.ok) {
      setStatus(result?.error || 'Қосылу мүмкін болмады.');
      return;
    }

    joined = true;
    currentPlayerId = result.playerId;

    $('displayName').textContent = name;

    showScreen('waitingScreen');
    setStatus('Микрофонды қосуға дайындалыңыз!');
  });
}

async function startMicrophone() {
  try {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Браузер микрофонға рұқсат бермейді.');
    }

    microphoneStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: false
      }
    });

    audioContext = new (
      window.AudioContext || window.webkitAudioContext
    )();

    if (audioContext.state === 'suspended') {
      await audioContext.resume();
    }

    analyser = audioContext.createAnalyser();
    analyser.fftSize = 1024;
    analyser.smoothingTimeConstant = 0.35;

    audioData = new Uint8Array(analyser.fftSize);

    microphoneSource = audioContext.createMediaStreamSource(
      microphoneStream
    );

    microphoneSource.connect(analyser);

    setStatus('МИКРОФОН ҚОСЫЛДЫ! ЖАРЫСТЫ КҮТІҢІЗ.');

    $('micButton').disabled = true;

  } catch (error) {
    console.error('Микрофон қатесі:', error);

    setStatus(
      'Микрофон қосылмады. Браузер баптауынан рұқсат беріңіз.'
    );
  }
}

function measureMicrophone() {
  if (!analyser || !audioData || !racing) return;

  analyser.getByteTimeDomainData(audioData);

  let sum = 0;

  for (let i = 0; i < audioData.length; i++) {
    const sample = (audioData[i] - 128) / 128;
    sum += sample * sample;
  }

  const rms = Math.sqrt(sum / audioData.length);

  const level = Math.max(
    0,
    Math.min(1, (rms - 0.015) * 9)
  );

  currentSpeed = Math.round(level * 260);

  const speedElement = $('speed');
  const meterElement = $('meter');

  if (speedElement) {
    speedElement.textContent = currentSpeed;
  }

  if (meterElement) {
    meterElement.style.width = `${level * 100}%`;
  }

  socket.emit('player:voice', {
    level
  });

  animationFrame = requestAnimationFrame(measureMicrophone);
}

function stopMicrophone() {
  racing = false;

  if (animationFrame) {
    cancelAnimationFrame(animationFrame);
    animationFrame = null;
  }

  if (microphoneStream) {
    microphoneStream.getTracks().forEach(track => track.stop());
    microphoneStream = null;
  }

  if (audioContext) {
    audioContext.close().catch(() => {});
    audioContext = null;
  }

  analyser = null;
  audioData = null;
  microphoneSource = null;
}

function beginRace() {
  racing = true;

  showScreen('raceScreen');

  setStatus('АЙҚАЙЛАҢЫЗ! КӨЛІГІҢІЗДІ ЖЫЛДАМДАТЫҢЫЗ!');

  if (analyser) {
    if (audioContext?.state === 'suspended') {
      audioContext.resume().catch(console.error);
    }

    measureMicrophone();
  }
}

function showFinished() {
  racing = false;

  if (animationFrame) {
    cancelAnimationFrame(animationFrame);
    animationFrame = null;
  }

  showScreen('finishedScreen');
  setStatus('ЖАРЫС АЯҚТАЛДЫ!');
}

socket.on('connect', () => {
  setStatus('Серверге қосылды');

  if (joined) {
    setStatus('Байланыс қайта орнады. Қайта қосылу қажет.');
  }
});

socket.on('disconnect', () => {
  setStatus('Байланыс үзілді. Интернетті тексеріңіз.');
});

socket.on('race:countdown', data => {
  setStatus(`ЖАРЫСҚА ДАЙЫНДАЛЫҢЫЗ: ${data?.seconds || 3}`);
});

socket.on('race:started', () => {
  beginRace();
});

socket.on('race:finished', result => {
  showFinished();

  const winner = $('winner');

  if (winner) {
    winner.textContent = result?.winner
      ? `🏆 ЖЕҢІМПАЗ: ${result.winner.name}`
      : 'ЖАРЫС АЯҚТАЛДЫ';
  }
});

socket.on('race:reset', () => {
  racing = false;
  currentSpeed = 0;

  if (animationFrame) {
    cancelAnimationFrame(animationFrame);
    animationFrame = null;
  }

  showScreen('waitingScreen');

  if ($('speed')) $('speed').textContent = '0';
  if ($('meter')) $('meter').style.width = '0%';

  setStatus('КЕЛЕСІ ЖАРЫСТЫ КҮТІҢІЗ');
});

$('joinButton')?.addEventListener('click', joinRoom);

$('micButton')?.addEventListener('click', startMicrophone);

renderCars();

if (!roomCode) {
  setStatus('Ойынға қосылу үшін QR кодты сканерлеңіз.');
}
