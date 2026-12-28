
const carColors = {
  gtr: '#e33b35',
  supra: '#f4c542',
  ferrari: '#d9232e',
  lambo: '#55c8a5',
  bmw: '#4d8ee8',
  porsche: '#eeeeee'
};

function updateCarPreview() {
  const id = document.getElementById('car')?.value || 'gtr';
  const preview = document.getElementById('phoneCarPreview');

  if (preview) {
    preview.style.setProperty(
      '--car-color',
      carColors[id] || '#e33b35'
    );
  }
}

document.getElementById('car')?.addEventListener(
  'change',
  updateCarPreview
);

updateCarPreview();

const socket = io();

const $ = id => document.getElementById(id);

let myId = null;
let ctx = null;
let stream = null;
let raf = null;
let lastSend = 0;

const params = new URLSearchParams(location.search);

if (params.get('code')) {
  $('code').value = params.get('code');
}

// ОЙЫНҒА ҚОСЫЛУ
$('join').addEventListener('click', () => {
  const name = $('name').value.trim();
  const code = $('code').value.trim().toUpperCase();

  if (!name || !code) {
    $('message').textContent =
      'Есім мен бөлме кодын енгізіңіз.';
    return;
  }

  socket.emit('room:join', {
    name,
    code,
    car: $('car').value
  }, r => {
    if (!r?.ok) {
      $('message').textContent =
        r?.error || 'Қосылу мүмкін болмады';
      return;
    }

    myId = r.playerId;

    $('joinPanel').classList.add('hidden');
    $('controlPanel').classList.remove('hidden');

    $('micState').textContent =
      'Жарыс басталғанда микрофонды қосыңыз.';
  });
});

// МИКРОФОНДЫ ҚОСУ
$('mic').addEventListener('click', async () => {
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: false,
        autoGainControl: false
      }
    });

    ctx = new (
      window.AudioContext || window.webkitAudioContext
    )();

    if (ctx.state === 'suspended') {
      await ctx.resume();
    }

    const source = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();

    analyser.fftSize = 1024;

    source.connect(analyser);

    const data = new Uint8Array(analyser.fftSize);

    $('micState').textContent =
      '🎤 МИКРОФОН ҚОСУЛЫ — АЙҚАЙЛАҢЫЗ!';

    $('mic').disabled = true;

    // ДАУЫС ДЕҢГЕЙІН ӨЛШЕУ
    function loop(t) {
      analyser.getByteTimeDomainData(data);

      let sum = 0;

      for (const v of data) {
        const n = (v - 128) / 128;
        sum += n * n;
      }

      const rms = Math.sqrt(sum / data.length);

      // Тыныштықтағы шуды елемеу
      const noiseGate = 0.035;

      let level = 0;

      if (rms > noiseGate) {
        level = Math.max(
          0,
          Math.min(1, (rms - noiseGate) / 0.22)
        );
      }

      // Телефондағы жылдамдық өлшегіші
      $('meterFill').style.width =
        (level * 100) + '%';

      $('speed').textContent =
        Math.round(level * 260);

      // Серверге дыбыс деңгейін жіберу
      if (t - lastSend > 100) {
        socket.emit('player:voice', { level });
        lastSend = t;
      }

      raf = requestAnimationFrame(loop);
    }

    loop(0);

  } catch (e) {
    $('micState').textContent =
      'Микрофонға рұқсат берілмеді. Браузер баптауын тексеріңіз.';
  }
});

// ЖАРЫСТЫҢ БАСТАЛУЫ
socket.on('race:started', () => {
  $('micState').textContent =
    '🏁 ЖАРЫС БАСТАЛДЫ — АЙҚАЙЛАҢЫЗ!';
});

// ЖАРЫСТЫҢ АЯҚТАЛУЫ
socket.on('race:finished', r => {
  cancelAnimationFrame(raf);

  $('micState').textContent =
    r.winner?.id === myId
      ? '🏆 СІЗ ЖЕҢІМПАЗСЫЗ!'
      : 'ЖАРЫС АЯҚТАЛДЫ';

  if (stream) {
    stream.getTracks().forEach(track => track.stop());
  }

  if (ctx) {
    ctx.close();
  }
});
