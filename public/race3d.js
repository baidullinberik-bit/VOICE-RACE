
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
import { GLTFLoader } from 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/loaders/GLTFLoader.js';

const canvas = document.getElementById('race3d');
const fallback = document.getElementById('threeFallback');

if (!canvas) {
  throw new Error('VOICE RACE: #race3d canvas табылмады');
}

let renderer;
let scene;
let camera;
let clock;
let currentRoom = null;
let raceStarted = false;
let animationId = null;

const cars = new Map();
const loader = new GLTFLoader();

const TRACK = {
  width: 32,
  startZ: 20,
  finishZ: -82,
  laneGap: 3.5
};

const CAR_FILES = {
  gtr: '/assets/cars/car-01.glb',
  nissan: '/assets/cars/car-01.glb',
  supra: '/assets/cars/car-02.glb',
  toyota: '/assets/cars/car-02.glb',
  ferrari: '/assets/cars/car-03.glb',
  lambo: '/assets/cars/car-04.glb',
  lamborghini: '/assets/cars/car-04.glb',
  bmw: '/assets/cars/car-05.glb',
  mazda: '/assets/cars/car-06.glb',
  rx7: '/assets/cars/car-06.glb'
};

const COLORS = [
  0xe53935, 0xf4c542, 0x26a6d1,
  0xffffff, 0x36b37e, 0xa66bdb,
  0xff7b32, 0x4b78dc, 0xe85d9e
];

const loadedModels = new Map();

function material(color, metalness = 0.4, roughness = 0.35) {
  return new THREE.MeshStandardMaterial({
    color,
    metalness,
    roughness
  });
}

function addBox(parent, w, h, d, mat, x, y, z) {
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

// ------------------------------------------
// ЖАРЫС ЖОЛЫ
// ------------------------------------------

function addTrack() {
  const asphalt = material(0x171e27, 0.22, 0.48);
  const edge = material(0xf3f5f7, 0.3, 0.4);
  const yellow = material(0xffd54f, 0.25, 0.4);
  const dark = material(0x080c12, 0.1, 0.7);

  // Негізгі асфальт
  addBox(
    scene,
    TRACK.width,
    0.3,
    125,
    asphalt,
    0,
    -0.2,
    -31
  );

  // Жолдың екі шеті
  for (const x of [-TRACK.width / 2, TRACK.width / 2]) {
    addBox(scene, 0.45, 0.16, 125, edge, x, 0, -31);
  }

  // Жолақ сызықтары
  const laneCount = 8;

  for (let i = 1; i < laneCount; i++) {
    const x = -TRACK.width / 2 + i * TRACK.width / laneCount;

    for (let z = 18; z > -88; z -= 9) {
      addBox(
        scene,
        0.09,
        0.025,
        4.5,
        edge,
        x,
        -0.025,
        z
      );
    }
  }

  // Старт сызығы
  addBox(scene, TRACK.width, 0.035, 0.45, yellow, 0, 0.015, TRACK.startZ);

  // Мәре сызығы
  addBox(scene, TRACK.width, 0.035, 0.6, edge, 0, 0.015, TRACK.finishZ);

  // Асфальттың сыртқы қара алаңы
  addBox(scene, 70, 0.2, 150, dark, 0, -0.48, -31);
  // Асфальтты қайтадан үстіне орналастыру
  addBox(scene, TRACK.width, 0.3, 125, asphalt, 0, -0.2, -31);
}

// ------------------------------------------
// МӘРЕ АРКАСЫ
// ------------------------------------------

function addFinishArch() {
  const metal = material(0x9bb6d1, 0.85, 0.2);
  const glow = new THREE.MeshStandardMaterial({
    color: 0x00d9ff,
    emissive: 0x007da8,
    emissiveIntensity: 3
  });

  const z = TRACK.finishZ - 2;

  addBox(scene, 0.65, 7, 0.65, metal, -15, 3.5, z);
  addBox(scene, 0.65, 7, 0.65, metal, 15, 3.5, z);
  addBox(scene, 31, 0.7, 0.7, metal, 0, 7, z);

  addBox(scene, 30, 0.12, 0.12, glow, 0, 7.45, z);

  // Мәре аркасының жарықтары
  const light = new THREE.PointLight(0x00bfff, 35, 30);
  light.position.set(0, 8, z);
  scene.add(light);
}

// ------------------------------------------
// СТАДИОН ЖӘНЕ ТРИБУНАЛАР
// ------------------------------------------

function addStadium() {
  const standMat = material(0x172638, 0.55, 0.45);
  const seatMat = material(0x32445b, 0.35, 0.6);
  const poleMat = material(0x778da5, 0.8, 0.3);

  for (const side of [-1, 1]) {
    const x = side * 23;

    // Трибуна негізі
    addBox(scene, 13, 5, 112, standMat, x, 2.1, -31);

    // Қатар-қатар орындықтар
    for (let row = 0; row < 6; row++) {
      addBox(
        scene,
        11,
        0.24,
        110,
        seatMat,
        x,
        0.8 + row * 0.72,
        -31
      );
    }

    // Прожектор тіректері
    for (const z of [-72, -40, -8, 18]) {
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.25, 17, 8),
        poleMat
      );

      pole.position.set(side * 17.5, 8.5, z);
      scene.add(pole);

      const lamp = new THREE.PointLight(0xe5f4ff, 65, 52);
      lamp.position.set(side * 17.5, 17.2, z);
      scene.add(lamp);

      const bulb = new THREE.Mesh(
        new THREE.BoxGeometry(3.5, 0.4, 1.2),
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          emissive: 0xffffff,
          emissiveIntensity: 2
        })
      );

      bulb.position.copy(lamp.position);
      scene.add(bulb);
    }
  }
}

// ------------------------------------------
// ЖАРЫҚТАР
// ------------------------------------------

function addLighting() {
  scene.add(
    new THREE.HemisphereLight(0x9ccfff, 0x101723, 2.2)
  );

  const main = new THREE.DirectionalLight(0xffffff, 3.5);
  main.position.set(-18, 35, 24);
  main.castShadow = true;
  scene.add(main);

  const blue = new THREE.PointLight(0x147dff, 35, 100);
  blue.position.set(-12, 9, -35);
  scene.add(blue);

  const cyan = new THREE.PointLight(0x00d9ff, 30, 100);
  cyan.position.set(12, 8, -60);
  scene.add(cyan);
}

// ------------------------------------------
// КӨЛІКТІҢ ҚАРАПАЙЫМ ҚОСАЛҚЫ НҰСҚАСЫ
// ------------------------------------------

function makeFallbackCar(color) {
  const group = new THREE.Group();

  const paint = material(color, 0.75, 0.22);
  const glass = material(0x142d45, 0.65, 0.15);
  const rubber = material(0x090b0f, 0.1, 0.8);

  addBox(group, 2.1, 0.65, 4.4, paint, 0, 0.75, 0);
  addBox(group, 1.55, 0.7, 2.1, glass, 0, 1.35, 0.1);

  for (const x of [-1.05, 1.05]) {
    for (const z of [-1.35, 1.35]) {
      const wheel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.42, 0.22, 16),
        rubber
      );

      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(x, 0.42, z);
      group.add(wheel);
    }
  }

  return group;
}

// ------------------------------------------
// GLB МОДЕЛЬДІ ҚАЛЫПҚА КЕЛТІРУ
// ------------------------------------------

function normalizeModel(root, color) {
  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  box.getSize(size);

  const maxDim = Math.max(size.x, size.y, size.z) || 1;

  root.scale.setScalar(4.8 / maxDim);
  root.updateMatrixWorld(true);

  const scaled = new THREE.Box3().setFromObject(root);
  const center = new THREE.Vector3();
  scaled.getCenter(center);

  root.position.x -= center.x;
  root.position.z -= center.z;
  root.position.y -= scaled.min.y;

  root.traverse(object => {
    if (!object.isMesh) return;

    object.castShadow = true;
    object.receiveShadow = true;

    const mats = Array.isArray(object.material)
      ? object.material
      : [object.material];

    const updated = mats.map(old => {
      if (!old) return old;

      const mat = old.clone();
      const name = `${object.name} ${mat.name}`.toLowerCase();

      if (
        !/glass|window|tire|tyre|rubber|wheel|rim|light|lamp|chrome|metal|brake/.test(name)
      ) {
        if (mat.color) {
          mat.color.lerp(new THREE.Color(color), 0.32);
        }
      }

      return mat;
    });

    object.material = Array.isArray(object.material)
      ? updated
      : updated[0];
  });

  return root;
}

function loadCarModel(type, color) {
  const url = CAR_FILES[type];

  if (!url) return Promise.resolve(null);

  return loader.loadAsync(url).then(gltf => {
    const model = gltf.scene.clone(true);
    return normalizeModel(model, color);
  }).catch(error => {
    console.error('Көлік моделін жүктеу қатесі:', url, error);
    return null;
  });
}

// ------------------------------------------
// ОЙЫНШЫ КӨЛІГІ
// ------------------------------------------

function getCarType(player) {
  const value = String(
    player.carType || player.car || player.vehicle || 'gtr'
  ).toLowerCase();

  return CAR_FILES[value] ? value : 'gtr';
}

function addPlayerCar(player, index) {
  const color = COLORS[index % COLORS.length];
  const group = new THREE.Group();

  const fallbackCar = makeFallbackCar(color);
  group.add(fallbackCar);

  group.userData = {
    playerId: player.id,
    carType: getCarType(player),
    color,
    fallbackCar,
    targetX: 0,
    targetZ: TRACK.startZ,
    progress: 0
  };

  scene.add(group);

  cars.set(player.id, group);

  const type = group.userData.carType;

  if (!loadedModels.has(type)) {
    loadedModels.set(type, loadCarModel(type, color));
  }

  loadedModels.get(type).then(model => {
    if (!model || !cars.has(player.id)) return;

    const car = cars.get(player.id);
    if (!car) return;

    const data = car.userData;
    car.remove(data.fallbackCar);

    const clone = model.clone(true);
    car.add(clone);

    data.model = clone;
  });

  return group;
}

// ------------------------------------------
// ОЙЫНШЫЛАРДЫ ЖОЛАҚТАРҒА ОРНАЛАСТЫРУ
// ------------------------------------------

function syncPlayers(room) {
  if (!room || !Array.isArray(room.players)) return;

  currentRoom = room;

  const players = room.players;

  // Бөлмеден шыққан ойыншылардың көліктерін алып тастау
  for (const [id, car] of cars) {
    if (!players.some(player => player.id === id)) {
      scene.remove(car);
      cars.delete(id);
    }
  }

  const count = Math.max(players.length, 1);
  const gap = Math.min(
    TRACK.laneGap,
    (TRACK.width - 4) / count
  );

  const totalWidth = (count - 1) * gap;
  const startX = -totalWidth / 2;

  players.forEach((player, index) => {
    let car = cars.get(player.id);

    if (!car) {
      car = addPlayerCar(player, index);
    }

    const data = car.userData;

    data.targetX = startX + index * gap;
    data.progress = Number(player.progress || 0);

    const progress = THREE.MathUtils.clamp(
      data.progress / 100,
      0,
      1
    );

    data.targetZ =
      TRACK.startZ +
      (TRACK.finishZ - TRACK.startZ) * progress;

    data.speed = Number(player.speed || 0);
  });

  raceStarted = room.status === 'racing';
}

// ------------------------------------------
// КАМЕРА ӨЛШЕМІ
// ------------------------------------------

function resize() {
  if (!renderer || !camera) return;

  const parent = canvas.parentElement;
  const width = Math.max(320, parent?.clientWidth || window.innerWidth);
  const height = Math.max(240, parent?.clientHeight || window.innerHeight);

  renderer.setSize(width, height, false);

  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}

// ------------------------------------------
// АНИМАЦИЯ
// ------------------------------------------

function animate() {
  animationId = requestAnimationFrame(animate);

  const delta = Math.min(clock.getDelta(), 0.05);

  for (const car of cars.values()) {
    const data = car.userData;

    car.position.x = THREE.MathUtils.damp(
      car.position.x,
      data.targetX,
      5,
      delta
    );

    car.position.z = THREE.MathUtils.damp(
      car.position.z,
      data.targetZ,
      raceStarted ? 3.5 : 5,
      delta
    );

    const movement = raceStarted ? data.speed / 260 : 0;

    car.position.y =
      Math.sin(performance.now() * 0.012 + car.position.x) *
      0.018 * movement;
  }

  renderer.render(scene, camera);
}

// ------------------------------------------
// 3D САХНАНЫ ІСКЕ ҚОСУ
// ------------------------------------------

function init() {
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false
    });

    renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, 1.8)
    );

    renderer.shadowMap.enabled = true;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x070d18);
    scene.fog = new THREE.Fog(0x070d18, 75, 160);

    // Жоғарыдан қиғаш камера
    camera = new THREE.PerspectiveCamera(48, 1, 0.1, 250);
    camera.position.set(0, 46, 34);
    camera.lookAt(0, 0, -29);

    addLighting();
    addTrack();
    addStadium();
    addFinishArch();

    clock = new THREE.Clock();

    resize();

    window.addEventListener('resize', resize);

    if (window.ResizeObserver && canvas.parentElement) {
      new ResizeObserver(resize).observe(canvas.parentElement);
    }

    window.addEventListener('voice-race-room', event => {
      syncPlayers(event.detail);
    });

    window.addEventListener('voice-race-started', () => {
      raceStarted = true;
    });

    window.addEventListener('voice-race-reset', () => {
      raceStarted = false;

      if (currentRoom) {
        syncPlayers({
          ...currentRoom,
          status: 'lobby',
          players: currentRoom.players.map(player => ({
            ...player,
            progress: 0,
            speed: 0
          }))
        });
      }
    });

    if (window.voiceRaceRoom) {
      syncPlayers(window.voiceRaceRoom);
    }

    animate();

    if (fallback) fallback.style.display = 'none';

    console.log('VOICE RACE 3D дайын');
  } catch (error) {
    console.error('VOICE RACE 3D қатесі:', error);

    if (fallback) {
      fallback.style.display = 'block';
      fallback.textContent =
        '3D көріністі ашу мүмкін болмады. Консоль қатесін тексеріңіз.';
    }
  }
}

init();
