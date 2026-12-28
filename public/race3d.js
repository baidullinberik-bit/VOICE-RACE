import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

const canvas = document.getElementById('race3d');
const fallback = document.getElementById('threeFallback');

if (!canvas) {
  if (fallback) fallback.textContent = '3D canvas табылмады.';
  throw new Error('Canvas #race3d табылмады');
}

let renderer;
let scene;
let camera;
let clock;
let animationId;

const cars = new Map();
let currentRoom = null;
let raceStarted = false;

const palette = [
  0xe53935, 0xf4c542, 0x26a6d1, 0xeeeeee,
  0x36b37e, 0xa66bdb, 0xff7b32, 0x4b78dc,
  0xe85d9e, 0x8bc34a
];

const carTypes = {
  gtr: { color: 0xe53935, roof: 0x182c40 },
  supra: { color: 0xf4c542, roof: 0x253a50 },
  ferrari: { color: 0xd9232e, roof: 0x20242c },
  lambo: { color: 0x55c8a5, roof: 0x173d3b },
  bmw: { color: 0x4d8ee8, roof: 0x202b3a },
  porsche: { color: 0xe8e8e8, roof: 0x25384a }
};

function mat(color, metalness = 0.4, roughness = 0.35) {
  return new THREE.MeshStandardMaterial({
    color,
    metalness,
    roughness
  });
}

function addBox(parent, width, height, depth, material, x, y, z) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(width, height, depth),
    material
  );
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

// --------------------------------------------------
// КӨЛІК МОДЕЛІ
// --------------------------------------------------

function makeCar(player, index) {
  const type = String(
    player.carType || player.car || player.vehicle || ''
  ).toLowerCase();

  const spec = carTypes[type] || {
    color: palette[index % palette.length],
    roof: 0x24394e
  };

  const group = new THREE.Group();

  const paint = mat(spec.color, 0.72, 0.24);
  const glass = mat(0x17364d, 0.65, 0.13);
  const dark = mat(0x090d13, 0.15, 0.65);
  const chrome = mat(0xb9c7d4, 0.85, 0.18);
  const roofMat = mat(spec.roof, 0.55, 0.25);

  addBox(group, 2.15, 0.55, 4.25, paint, 0, 0.68, 0);
  addBox(group, 1.98, 0.22, 1.35, paint, 0, 0.98, -1.18);
  addBox(group, 1.55, 0.72, 1.9, glass, 0, 1.18, 0.12);
  addBox(group, 1.38, 0.12, 1.12, roofMat, 0, 1.57, 0.2);

  addBox(group, 2.18, 0.2, 0.25, dark, 0, 0.48, -2.12);
  addBox(group, 2.18, 0.2, 0.25, dark, 0, 0.48, 2.12);

  for (const x of [-1.08, 1.08]) {
    for (const z of [-1.35, 1.35]) {
      const wheel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.43, 0.43, 0.22, 24),
        dark
      );
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(x, 0.48, z);
      group.add(wheel);

      const hub = new THREE.Mesh(
        new THREE.CylinderGeometry(0.19, 0.19, 0.235, 16),
        chrome
      );
      hub.rotation.z = Math.PI / 2;
      hub.position.set(x * 1.01, 0.48, z);
      group.add(hub);
    }
  }

  for (const x of [-0.72, 0.72]) {
    const headlight = new THREE.Mesh(
      new THREE.BoxGeometry(0.48, 0.12, 0.08),
      new THREE.MeshBasicMaterial({ color: 0xeaf7ff })
    );
    headlight.position.set(x, 0.78, -2.16);
    group.add(headlight);

    const taillight = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 0.1, 0.07),
      new THREE.MeshBasicMaterial({ color: 0xff1e25 })
    );
    taillight.position.set(x, 0.78, 2.16);
    group.add(taillight);
  }

  addBox(group, 1.65, 0.09, 0.32, dark, 0, 1.25, 1.85);

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(1.5, 24),
    new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.35
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.08;
  shadow.scale.set(1, 1.55, 1);
  group.add(shadow);

  group.userData.playerId = player.id || player.socketId || player.name || `player-${index}`;
  group.userData.playerName = player.name || `Ойыншы ${index + 1}`;
  group.userData.targetZ = 12;

  // Ойыншы есімінің тақтайшасы
  const labelCanvas = document.createElement('canvas');
  labelCanvas.width = 512;
  labelCanvas.height = 128;

  const ctx = labelCanvas.getContext('2d');
  ctx.fillStyle = 'rgba(5,12,22,0.82)';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#f4c542';
  ctx.lineWidth = 5;
  ctx.strokeRect(4, 4, 504, 120);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 42px Arial';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(group.userData.playerName.slice(0, 20), 256, 64);

  const labelTexture = new THREE.CanvasTexture(labelCanvas);
  const label = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: labelTexture,
      transparent: true,
      depthTest: false
    })
  );
  label.position.set(0, 3.0, 0);
  label.scale.set(4.2, 1.05, 1);
  group.add(label);

  return group;
}

// --------------------------------------------------
// ЖАРЫС ЖОЛЫ
// --------------------------------------------------

function addTrack() {
  const asphalt = new THREE.Mesh(
    new THREE.PlaneGeometry(25, 100),
    mat(0x202a35, 0.18, 0.86)
  );
  asphalt.rotation.x = -Math.PI / 2;
  asphalt.position.set(0, 0, -25);
  scene.add(asphalt);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(180, 160),
    mat(0x080e17, 0.05, 0.95)
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, -0.12, -25);
  scene.add(ground);

  for (let i = -4; i <= 4; i++) {
    const line = new THREE.Mesh(
      new THREE.BoxGeometry(0.035, 0.015, 100),
      new THREE.MeshBasicMaterial({
        color: Math.abs(i) === 4 ? 0xffc928 : 0x7f8fa2,
        transparent: true,
        opacity: Math.abs(i) === 4 ? 0.8 : 0.3
      })
    );
    line.position.set(i * 2.5, 0.018, -25);
    scene.add(line);
  }

  for (let z = 12; z > -75; z -= 8) {
    const dash = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.025, 2.2),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.65
      })
    );
    dash.position.set(0, 0.025, z);
    scene.add(dash);
  }

  // Старт сызығы
  const startLine = new THREE.Mesh(
    new THREE.BoxGeometry(24, 0.035, 0.35),
    new THREE.MeshBasicMaterial({ color: 0xffffff })
  );
  startLine.position.set(0, 0.04, 14);
  scene.add(startLine);

  // Мәре сызығы
  for (let x = -12; x < 12; x += 2) {
    const tile = new THREE.Mesh(
      new THREE.BoxGeometry(2, 0.03, 1.2),
      new THREE.MeshBasicMaterial({
        color: Math.round(x / 2) % 2 === 0 ? 0xffffff : 0x111111
      })
    );
    tile.position.set(x + 1, 0.04, -68);
    scene.add(tile);
  }

  // Жарық бағандары
  for (let z = 10; z > -70; z -= 18) {
    for (const x of [-15, 15]) {
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.18, 9, 8),
        mat(0x566579, 0.75, 0.4)
      );
      pole.position.set(x, 4.5, z);
      scene.add(pole);

      const lamp = new THREE.PointLight(0xd9edff, 65, 32, 2);
      lamp.position.set(x, 9, z);
      scene.add(lamp);

      addBox(scene, 2, 0.25, 0.5, mat(0xeaf6ff, 0.1, 0.25), x, 9, z);
    }
  }
}

// --------------------------------------------------
// СТАДИОН ТРИБУНАЛАРЫ
// --------------------------------------------------

function addStadium() {
  const standMat = mat(0x172536, 0.25, 0.8);
  const stepMat = mat(0x293c50, 0.35, 0.65);
  const roofMat = mat(0x101b29, 0.65, 0.4);

  for (const side of [-1, 1]) {
    for (let row = 0; row < 8; row++) {
      const step = new THREE.Mesh(
        new THREE.BoxGeometry(8, 1.05, 94),
        row % 2 === 0 ? standMat : stepMat
      );
      step.position.set(
        side * (17 + row * 1.05),
        1.1 + row * 0.85,
        -25
      );
      scene.add(step);
    }

    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(10, 0.65, 100),
      roofMat
    );
    roof.position.set(side * 25, 9.2, -25);
    scene.add(roof);

    for (const z of [15, -10, -35, -60]) {
      const pillar = new THREE.Mesh(
        new THREE.BoxGeometry(0.45, 9, 0.65),
        mat(0x536579, 0.7, 0.35)
      );
      pillar.position.set(side * 20, 4.5, z);
      scene.add(pillar);
    }

    const rail = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 1.1, 96),
      mat(0xb7c6d5, 0.8, 0.25)
    );
    rail.position.set(side * 12.8, 0.65, -25);
    scene.add(rail);
  }

  const crowd = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.28, 0.48, 0.25),
    mat(0x8797a8, 0.1, 0.85),
    320
  );

  const dummy = new THREE.Object3D();
  let index = 0;

  for (const side of [-1, 1]) {
    for (let row = 0; row < 8; row++) {
      for (let n = 0; n < 20; n++) {
        dummy.position.set(
          side * (14.5 + row * 1.05),
          1.9 + row * 0.85,
          -68 + n * 4.5
        );
        dummy.scale.set(1, 0.7 + (n % 3) * 0.2, 1);
        dummy.updateMatrix();
        crowd.setMatrixAt(index++, dummy.matrix);
      }
    }
  }

  scene.add(crowd);
}

// --------------------------------------------------
// МӘРЕ АРКАСЫ
// --------------------------------------------------

function addFinishArch() {
  const structure = mat(0x899aab, 0.8, 0.25);
  const dark = mat(0x111b28, 0.55, 0.4);

  addBox(scene, 0.8, 9, 1.1, structure, -12, 4.5, -68);
  addBox(scene, 0.8, 9, 1.1, structure, 12, 4.5, -68);
  addBox(scene, 25, 1.25, 1.5, dark, 0, 9, -68);

  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(12, 1.8, 0.25),
    new THREE.MeshBasicMaterial({
      color: 0xe5edf5
    })
  );
  sign.position.set(0, 9, -67.15);
  scene.add(sign);

  const glow = new THREE.PointLight(0xffffff, 80, 25, 2);
  glow.position.set(0, 10, -65);
  scene.add(glow);

  for (const x of [-11.5, 11.5]) {
    const lamp = new THREE.Mesh(
      new THREE.BoxGeometry(0.3, 0.5, 0.25),
      new THREE.MeshBasicMaterial({ color: 0xffd34d })
    );
    lamp.position.set(x, 7, -67);
    scene.add(lamp);
  }

  // FINISH жазуы
  const finishCanvas = document.createElement('canvas');
  finishCanvas.width = 512;
  finishCanvas.height = 128;
  const ctx = finishCanvas.getContext('2d');
  ctx.fillStyle = '#101b28';
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 76px Arial';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('FINISH', 256, 64);

  const texture = new THREE.CanvasTexture(finishCanvas);
  const finishText = new THREE.Mesh(
    new THREE.PlaneGeometry(11.5, 1.7),
    new THREE.MeshBasicMaterial({ map: texture })
  );
  finishText.position.set(0, 9, -66.98);
  scene.add(finishText);
}

// --------------------------------------------------
// ОЙЫНШЫЛАРДЫ 3D АЛАҢҒА ҚОСУ
// --------------------------------------------------

function getPlayerProgress(player) {
  const values = [
    player.progress,
    player.percent,
    player.distance,
    player.position
  ];

  for (const value of values) {
    if (typeof value === 'number' && Number.isFinite(value)) {
      if (value > 1) return THREE.MathUtils.clamp(value / 100, 0, 1);
      return THREE.MathUtils.clamp(value, 0, 1);
    }
  }

  return 0;
}

function syncPlayers(room) {
  if (!room || !Array.isArray(room.players)) return;

  currentRoom = room;

  const activeIds = new Set();

  room.players.forEach((player, index) => {
    const id = String(
      player.id || player.socketId || player.name || `player-${index}`
    );

    activeIds.add(id);

    let car = cars.get(id);

    if (!car) {
      car = makeCar(player, index);
      cars.set(id, car);
      scene.add(car);
    }

    const lane = index % 9;
    const laneX = (lane - 4) * 2.5;

    car.position.x = laneX;

    const progress = getPlayerProgress(player);
    const targetZ = 12 - progress * 80;

    car.userData.targetZ = targetZ;
    car.userData.playerName = player.name || `Ойыншы ${index + 1}`;

    // Қозғалыс тек алға қарай
    if (!raceStarted) {
      car.position.z = 12;
    } else {
      car.position.z = Math.min(car.position.z, targetZ);
    }
  });

  for (const [id, car] of cars.entries()) {
    if (!activeIds.has(id)) {
      scene.remove(car);
      car.traverse(object => {
        if (object.geometry) object.geometry.dispose();
        if (object.material) {
          if (Array.isArray(object.material)) {
            object.material.forEach(m => m.dispose());
          } else {
            object.material.dispose();
          }
        }
      });
      cars.delete(id);
    }
  }
}

// --------------------------------------------------
// КАМЕРА ЖӘНЕ ӨЛШЕМ
// --------------------------------------------------

function resize() {
  if (!renderer || !camera) return;

  const parent = canvas.parentElement;
  const width = Math.max(320, parent?.clientWidth || window.innerWidth);
  const height = Math.max(220, parent?.clientHeight || 420);

  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}

// --------------------------------------------------
// АНИМАЦИЯ
// --------------------------------------------------

function animate() {
  animationId = requestAnimationFrame(animate);

  const delta = Math.min(clock.getDelta(), 0.05);

  for (const car of cars.values()) {
    if (raceStarted) {
      const target = car.userData.targetZ ?? car.position.z;
      // Көлік артқа жүрмейді
      if (target < car.position.z) {
        car.position.z = Math.max(target, car.position.z - delta * 18);
      }
    }
  }

  if (renderer && scene && camera) {
    renderer.render(scene, camera);
  }
}

// --------------------------------------------------
// ІСКЕ ҚОСУ
// --------------------------------------------------

function init() {
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true
    });

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x080f1b);
    scene.fog = new THREE.Fog(0x080f1b, 35, 105);

    camera = new THREE.PerspectiveCamera(48, 1, 0.1, 180);
    camera.position.set(0, 19, 29);
    camera.lookAt(0, 0, -25);

    scene.add(
      new THREE.HemisphereLight(0xa9d5ff, 0x121923, 2.2)
    );

    const key = new THREE.DirectionalLight(0xffffff, 3);
    key.position.set(-8, 18, 12);
    scene.add(key);

    addTrack();
    addStadium();
    addFinishArch();

    clock = new THREE.Clock();

    resize();
    window.addEventListener('resize', resize);

    // tv.js жіберген ойыншылар тізімін қабылдау
    window.addEventListener('voice-race-room', event => {
      syncPlayers(event.detail);
    });

    window.addEventListener('voice-race-started', () => {
      raceStarted = true;
    });

    // 3D модуль кеш жүктелсе де, бөлмедегі ойыншыларды алу
    if (window.voiceRaceRoom) {
      syncPlayers(window.voiceRaceRoom);
    }

    animate();

    if (fallback) fallback.style.display = 'none';

  } catch (error) {
    console.error('VOICE RACE 3D қатесі:', error);

    if (fallback) {
      fallback.style.display = 'block';
      fallback.textContent =
        'Бұл құрылғыда 3D көрініс ашылмады. Браузерді жаңартып көріңіз.';
    }
  }
}

init();
