
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// ============================================
// VOICE RACE — 3D ENGINE
// ============================================

const canvas = document.getElementById('race3d');
const fallback = document.getElementById('threeFallback');

if (!canvas) {
  throw new Error('race3d canvas табылмады!');
}

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x080f1b);
scene.fog = new THREE.Fog(0x080f1b, 45, 120);

const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 200);
camera.position.set(0, 21, 31);
camera.lookAt(0, 0, -25);

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: false
});

renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

// ============================================
// ЖАРЫҚ
// ============================================

scene.add(new THREE.HemisphereLight(0xb9d9ff, 0x151d29, 2.2));

const mainLight = new THREE.DirectionalLight(0xffffff, 3);
mainLight.position.set(-10, 25, 15);
mainLight.castShadow = true;
scene.add(mainLight);

function addLight(x, y, z, intensity = 65, distance = 38) {
  const light = new THREE.PointLight(0xd9edff, intensity, distance);
  light.position.set(x, y, z);
  scene.add(light);
}

for (let z = 10; z > -75; z -= 18) {
  addLight(-15, 9, z);
  addLight(15, 9, z);
}

// ============================================
// МАТЕРИАЛДАР
// ============================================

function material(color, metalness = 0.3, roughness = 0.5) {
  return new THREE.MeshStandardMaterial({
    color,
    metalness,
    roughness
  });
}

function box(parent, w, h, d, mat, x, y, z) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    mat
  );

  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);

  return mesh;
}

// ============================================
// ЖАРЫС ЖОЛЫ
// ============================================

function createTrack() {
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(180, 180),
    material(0x080e17, 0.05, 0.95)
  );

  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, -0.15, -25);
  ground.receiveShadow = true;
  scene.add(ground);

  const asphalt = new THREE.Mesh(
    new THREE.PlaneGeometry(25, 100),
    material(0x252e38, 0.25, 0.8)
  );

  asphalt.rotation.x = -Math.PI / 2;
  asphalt.position.set(0, 0, -25);
  asphalt.receiveShadow = true;
  scene.add(asphalt);

  // Жолақ сызықтары
  for (let i = -4; i <= 4; i++) {
    const line = new THREE.Mesh(
      new THREE.BoxGeometry(0.045, 0.025, 100),
      new THREE.MeshBasicMaterial({
        color: Math.abs(i) === 4 ? 0xffc928 : 0xb7c6d5,
        transparent: true,
        opacity: Math.abs(i) === 4 ? 0.9 : 0.35
      })
    );

    line.position.set(i * 2.5, 0.025, -25);
    scene.add(line);
  }

  // Жол ортасындағы үзік сызықтар
  for (let z = 12; z > -75; z -= 8) {
    box(
      scene,
      0.16, 0.025, 2.2,
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
      0, 0.035, z
    );
  }

  // Старт сызығы
  box(
    scene, 24, 0.04, 0.4,
    new THREE.MeshBasicMaterial({ color: 0xffffff }),
    0, 0.045, 14
  );

  // Мәре сызығы
  for (let x = -12; x < 12; x += 2) {
    box(
      scene,
      2, 0.04, 1.2,
      new THREE.MeshBasicMaterial({
        color: Math.round(x / 2) % 2 === 0 ? 0xffffff : 0x111111
      }),
      x + 1, 0.05, -68
    );
  }
}

// ============================================
// СТАДИОН ТРИБУНАЛАРЫ
// ============================================

function createStadium() {
  const standMaterial = material(0x172536, 0.3, 0.8);
  const stepMaterial = material(0x293c50, 0.3, 0.7);

  for (const side of [-1, 1]) {
    for (let row = 0; row < 8; row++) {
      box(
        scene,
        8, 1, 94,
        row % 2 ? stepMaterial : standMaterial,
        side * (17 + row * 1.05),
        1.1 + row * 0.85,
        -25
      );
    }

    box(
      scene, 10, 0.6, 100,
      material(0x101b29, 0.6, 0.4),
      side * 25, 9.2, -25
    );

    for (const z of [15, -10, -35, -60]) {
      box(
        scene, 0.5, 9, 0.7,
        material(0x536579, 0.7, 0.4),
        side * 20, 4.5, z
      );
    }
  }

  // Көрермендер
  const crowd = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.28, 0.48, 0.25),
    material(0x8797a8, 0.1, 0.85),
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

// ============================================
// FINISH АРКАСЫ
// ============================================

function createFinish() {
  const structure = material(0x899aab, 0.8, 0.25);

  box(scene, 0.8, 9, 1.1, structure, -12, 4.5, -68);
  box(scene, 0.8, 9, 1.1, structure, 12, 4.5, -68);

  box(
    scene, 25, 1.25, 1.5,
    material(0x111b28, 0.6, 0.4),
    0, 9, -68
  );

  const signCanvas = document.createElement('canvas');
  signCanvas.width = 512;
  signCanvas.height = 128;

  const ctx = signCanvas.getContext('2d');
  ctx.fillStyle = '#101b28';
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 76px Arial';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('FINISH', 256, 64);

  const signTexture = new THREE.CanvasTexture(signCanvas);

  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(11.5, 1.7),
    new THREE.MeshBasicMaterial({ map: signTexture })
  );

  sign.position.set(0, 9, -67.1);
  scene.add(sign);

  addLight(0, 10, -65, 80, 25);
}

// ============================================
// АЛТЫ GLB КӨЛІК
// ============================================

const CAR_FILES = {
  gtr: '/assets/cars/car-01.glb',
  supra: '/assets/cars/car-02.glb',
  ferrari: '/assets/cars/car-03.glb',
  lambo: '/assets/cars/car-04.glb',
  lamborghini: '/assets/cars/car-04.glb',
  bmw: '/assets/cars/car-05.glb',
  mazda: '/assets/cars/car-06.glb',
  rx7: '/assets/cars/car-06.glb'
};

const CAR_COLORS = [
  0xe53935,
  0xf4c542,
  0x26a6d1,
  0xeeeeee,
  0x36b37e,
  0xa66bdb,
  0xff7b32,
  0x4b78dc
];

const loader = new GLTFLoader();
const loadedModels = new Map();
const cars = new Map();

function normalizeModel(model) {
  const bounds = new THREE.Box3().setFromObject(model);
  const size = bounds.getSize(new THREE.Vector3());
  const center = bounds.getCenter(new THREE.Vector3());

  // Модельді ортасына орналастыру
  model.position.sub(center);

  // Көліктердің шамалас өлшемі
  const maxLength = 4.4;
  const maxWidth = 2.0;
  const maxHeight = 1.7;

  const scale = Math.min(
    maxLength / Math.max(size.x, 0.001),
    maxWidth / Math.max(size.z, 0.001),
    maxHeight / Math.max(size.y, 0.001)
  );

  model.scale.multiplyScalar(scale);

  // Жол деңгейіне түсіру
  const newBounds = new THREE.Box3().setFromObject(model);
  model.position.y -= newBounds.min.y;

  model.traverse(object => {
    if (object.isMesh) {
      object.castShadow = true;
      object.receiveShadow = true;
    }
  });

  return model;
}

function loadCarModels() {
  for (const [type, url] of Object.entries(CAR_FILES)) {
    if (loadedModels.has(type)) continue;

    loader.load(
      url,
      gltf => {
        const model = normalizeModel(gltf.scene);
        loadedModels.set(type, model);

        console.log('3D көлік жүктелді:', type, url);

        // Бұрын fallback көрсетіліп тұрса, GLB моделіне ауыстыру
        for (const car of cars.values()) {
          if (car.userData.carType === type) {
            replaceCarModel(car, type);
          }
        }
      },
      undefined,
      error => {
        console.error('GLB жүктелмеді:', url, error);
      }
    );
  }
}

function replaceCarModel(car, type) {
  const source = loadedModels.get(type);
  if (!source) return;

  if (car.userData.model) {
    car.remove(car.userData.model);
  }

  const model = source.clone(true);

  // Көліктің алдыңғы жағын жол бағытына қарату.
  // Егер модель артқа қарап тұрса, Math.PI мәнін 0-ге ауыстыруға болады.
  model.rotation.y = Math.PI;

  car.add(model);
  car.userData.model = model;
}

// ============================================
// GLB ЖҮКТЕЛГЕНШЕ ҚАРАПАЙЫМ КӨЛІК
// ============================================

function makeFallbackCar(index) {
  const group = new THREE.Group();

  const paint = material(CAR_COLORS[index % CAR_COLORS.length], 0.7, 0.25);
  const glass = material(0x17364d, 0.6, 0.15);
  const dark = material(0x090d13, 0.1, 0.7);

  box(group, 2.1, 0.6, 4.2, paint, 0, 0.65, 0);
  box(group, 1.6, 0.7, 1.8, glass, 0, 1.15, 0);
  box(group, 1.4, 0.12, 1.1, paint, 0, 1.55, 0);

  for (const x of [-1.08, 1.08]) {
    for (const z of [-1.35, 1.35]) {
      const wheel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.42, 0.22, 20),
        dark
      );

      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(x, 0.43, z);
      group.add(wheel);
    }
  }

  return group;
}

// ============================================
// ОЙЫНШЫНЫҢ АТЫ
// ============================================

function makeNameLabel(name) {
  const labelCanvas = document.createElement('canvas');
  labelCanvas.width = 512;
  labelCanvas.height = 128;

  const ctx = labelCanvas.getContext('2d');

  ctx.fillStyle = 'rgba(5,12,22,0.85)';
  ctx.fillRect(0, 0, 512, 128);

  ctx.strokeStyle = '#f4c542';
  ctx.lineWidth = 5;
  ctx.strokeRect(4, 4, 504, 120);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 42px Arial';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.fillText(String(name).slice(0, 20), 256, 64);

  const texture = new THREE.CanvasTexture(labelCanvas);

  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthTest: false
    })
  );

  sprite.position.set(0, 3, 0);
  sprite.scale.set(4.2, 1.05, 1);

  return sprite;
}

// ============================================
// ОЙЫНШЫ КӨЛІГІН ЖАСАУ
// ============================================

function getCarType(player) {
  const type = String(
    player.carType || player.car || player.vehicle || 'gtr'
  ).toLowerCase();

  return CAR_FILES[type] ? type : 'gtr';
}

function makePlayerCar(player, index) {
  const group = new THREE.Group();
  const type = getCarType(player);

  group.userData.playerId = String(
    player.id || player.socketId || player.name || `player-${index}`
  );

  group.userData.carType = type;
  group.userData.targetX = 0;
  group.userData.targetZ = 12;
  group.userData.speedFactor = 0;

  group.add(makeNameLabel(player.name || `Ойыншы ${index + 1}`));

  const model = loadedModels.get(type);

  if (model) {
    const cloned = model.clone(true);
    cloned.rotation.y = Math.PI;
    group.add(cloned);
    group.userData.model = cloned;
  } else {
    const fallbackCar = makeFallbackCar(index);
    group.add(fallbackCar);
    group.userData.model = fallbackCar;
  }

  return group;
}

// ============================================
// ПРОГРЕСС
// ============================================

function getProgress(player) {
  const value = Number(player.progress ?? player.percent ?? 0);

  if (!Number.isFinite(value)) return 0;

  return THREE.MathUtils.clamp(value / 100, 0, 1);
}

// ============================================
// ОЙЫНШЫЛАРДЫ 3D АЛАҢҒА ҚОСУ
// ============================================

let currentRoom = null;
let raceStarted = false;

function syncPlayers(room) {
  if (!room || !Array.isArray(room.players)) return;

  currentRoom = room;

  raceStarted = room.status === 'racing';

  const activeIds = new Set();

  room.players.forEach((player, index) => {
    const id = String(
      player.id || player.socketId || player.name || `player-${index}`
    );

    activeIds.add(id);

    let car = cars.get(id);

    if (!car) {
      car = makePlayerCar(player, index);
      cars.set(id, car);
      scene.add(car);
    }

    // Ойыншыларды жолақтарға орналастыру
    const lane = index % 9;
    const laneX = (lane - 4) * 2.5;

    car.userData.targetX = laneX;
    car.userData.targetZ = 12 - getProgress(player) * 80;

    // Аты өзгерсе, тақтайшасын жаңарту
    const label = car.children.find(
      child => child.isSprite
    );

    if (label) {
      car.remove(label);
      label.material.map.dispose();
      label.material.dispose();
    }

    car.add(makeNameLabel(player.name || `Ойыншы ${index + 1}`));

    if (!raceStarted) {
      car.position.set(laneX, 0, 12);
    }
  });

  // Ойыннан шыққан қатысушының көлігін алып тастау
  for (const [id, car] of cars.entries()) {
    if (!activeIds.has(id)) {
      scene.remove(car);
      cars.delete(id);
    }
  }
}

// ============================================
// TV.JS-ПЕН БАЙЛАНЫС
// ============================================

window.addEventListener('voice-race-room', event => {
  syncPlayers(event.detail);
});

window.addEventListener('voice-race-started', () => {
  raceStarted = true;
});

window.addEventListener('voice-race-reset', () => {
  raceStarted = false;

  for (const car of cars.values()) {
    car.position.set(car.userData.targetX || 0, 0, 12);
    car.userData.targetZ = 12;
    car.userData.speedFactor = 0;
  }
});

// ============================================
// ЭКРАН ӨЛШЕМІ
// ============================================

function resize() {
  const parent = canvas.parentElement;

  const width = Math.max(320, parent.clientWidth);
  const height = Math.max(220, parent.clientHeight);

  renderer.setSize(width, height, false);

  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}

window.addEventListener('resize', resize);

// ============================================
// АНИМАЦИЯ
// ============================================

const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);

  const delta = Math.min(clock.getDelta(), 0.05);

  for (const car of cars.values()) {
    const data = car.userData;

    if (raceStarted) {
      const previousZ = car.position.z;

      car.position.z = THREE.MathUtils.damp(
        car.position.z,
        data.targetZ,
        3.8,
        delta
      );

      car.position.x = THREE.MathUtils.damp(
        car.position.x,
        data.targetX,
        5.5,
        delta
      );

      const movement = Math.abs(car.position.z - previousZ);

      data.speedFactor = THREE.MathUtils.damp(
        data.speedFactor || 0,
        delta > 0 ? movement / delta : 0,
        4,
        delta
      );

      car.position.y =
        Math.sin(performance.now() * 0.012) *
        Math.min(data.speedFactor / 90, 0.025);

    } else {
      car.position.z = THREE.MathUtils.damp(
        car.position.z,
        12,
        5,
        delta
      );

      car.position.x = THREE.MathUtils.damp(
        car.position.x,
        data.targetX,
        5,
        delta
      );

      car.position.y = 0;
    }
  }

  renderer.render(scene, camera);
}

// ============================================
// ІСКЕ ҚОСУ
// ============================================

function init() {
  createTrack();
  createStadium();
  createFinish();

  resize();

  loadCarModels();

  // 3D модуль кеш ашылса, бөлмедегі ойыншыларды алу
  if (window.voiceRaceRoom) {
    syncPlayers(window.voiceRaceRoom);
  }

  if (fallback) {
    fallback.textContent = '3D жарыс алаңы дайындалуда...';
  }

  animate();

  console.log('VOICE RACE 3D іске қосылды');
}

try {
  init();
} catch (error) {
  console.error('VOICE RACE 3D қатесі:', error);

  if (fallback) {
    fallback.textContent = '3D қатесі: ' + error.message;
  }
}
