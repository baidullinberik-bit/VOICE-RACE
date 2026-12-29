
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
let selectedCar = 'gtr';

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

    if ($('displayName')) {
      $('displayName').textContent = name;
    }

    showScreen('waitingScreen');

    setStatus(
      microphoneStream
        ? 'МИКРОФОН ДАЙЫН. ЖАРЫСТЫ КҮТІҢІЗ!'
        : 'Микрофонды қосуға дайындалыңыз!'
    );
  });
}

async function startMicrophone() {
  if (!joined) {
    setStatus('Алдымен ойынға қосылыңыз!');
    return;
  }

  if (microphoneStream && analyser) {
    setStatus('МИКРОФОН ҚОСУЛЫ. ЖАРЫСТЫ КҮТІҢІЗ!');
    return;
  }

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

    setStatus('МИКРОФОН ҚОСЫЛДЫ! КЕЛЕСІ ЖАРЫСТЫ КҮТІҢІЗ.');

    const micButton = $('micButton');
    if (micButton) micButton.disabled = true;

    if (racing) {
      startMeasuring();
    }

  } catch (error) {
    console.error('Микрофон қатесі:', error);

    microphoneStream = null;
    analyser = null;
    audioData = null;

    setStatus(
      'Микрофон қосылмады. Браузер баптауынан рұқсат беріңіз.'
    );
  }
}

function measureMicrophone() {
  if (!analyser || !audioData || !racing) {
    animationFrame = null;
    return;
  }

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

  if (socket.connected && joined) {
    socket.emit('player:voice', { level });
  }

  animationFrame = requestAnimationFrame(measureMicrophone);
}

function startMeasuring() {
  if (!racing || !analyser || !audioData) return;

  if (animationFrame !== null) {
    cancelAnimationFrame(animationFrame);
    animationFrame = null;
  }

  measureMicrophone();
}

function pauseMeasuring() {
  if (animationFrame !== null) {
    cancelAnimationFrame(animationFrame);
    animationFrame = null;
  }

  currentSpeed = 0;

  if ($('speed')) $('speed').textContent = '0';
  if ($('meter')) $('meter').style.width = '0%';
}

function stopMicrophone() {
  racing = false;
  pauseMeasuring();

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

  const micButton = $('micButton');
  if (micButton) micButton.disabled = false;
}

async function beginRace() {
  racing = true;

  showScreen('raceScreen');

  setStatus('АЙҚАЙЛАҢЫЗ! КӨЛІГІҢІЗДІ ЖЫЛДАМДАТЫҢЫЗ!');

  if (audioContext?.state === 'suspended') {
    try {
      await audioContext.resume();
    } catch (error) {
      console.error('AudioContext қатесі:', error);
    }
  }

  if (analyser && audioData) {
    startMeasuring();
  } else {
    setStatus('МИКРОФОН ҚОСЫЛМАҒАН! МИКРОФОНДЫ ҚОСЫҢЫЗ.');
  }
}

function showFinished(result) {
  racing = false;
  pauseMeasuring();

  // Микрофонды өшірмейміз.
  // Келесі жарыста автоматты түрде қайта іске қосылады.

  showScreen('finishedScreen');
  setStatus('ЖАРЫС АЯҚТАЛДЫ!');

  const winner = $('winner');

  if (winner) {
    winner.textContent = result?.winner
      ? `🏆 ЖЕҢІМПАЗ: ${result.winner.name}`
      : 'ЖАРЫС АЯҚТАЛДЫ';
  }
}

socket.on('connect', () => {
  setStatus(
    joined
      ? 'Байланыс қайта орнады. Қайта қосылу қажет.'
      : 'Серверге қосылды'
  );
});

socket.on('disconnect', () => {
  racing = false;
  pauseMeasuring();

  setStatus('Байланыс үзілді. Интернетті тексеріңіз.');
});

socket.on('race:countdown', data => {
  setStatus(`ЖАРЫСҚА ДАЙЫНДАЛЫҢЫЗ: ${data?.seconds || 3}`);
});

socket.on('race:started', () => {
  beginRace();
});

socket.on('race:finished', result => {
  showFinished(result);
});

socket.on('race:reset', () => {
  racing = false;
  pauseMeasuring();

  showScreen('waitingScreen');

  setStatus(
    analyser
      ? 'МИКРОФОН ДАЙЫН! КЕЛЕСІ ЖАРЫСТЫ КҮТІҢІЗ.'
      : 'КЕЛЕСІ ЖАРЫСТЫ КҮТІҢІЗ.'
  );

  // Маңызды: микрофон мен AudioContext сақталады.
  // Келесі race:started келгенде автоматты түрде іске қосылады.
});

$('joinButton')?.addEventListener('click', joinRoom);

$('micButton')?.addEventListener('click', startMicrophone);

renderCars();

if (!roomCode) {
  setStatus('Ойынға қосылу үшін QR кодты сканерлеңіз.');
}
