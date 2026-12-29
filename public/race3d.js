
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
let resizeObserver = null;

const cars = new Map();
const loader = new GLTFLoader();
const loadedModels = new Map();

const TRACK = {
  width: 32,
  startZ: 20,
  finishZ: -82,
  length: 102
};

// КӨЛІКТЕР
const CAR_FILES = {
  gtr: '/assets/cars/car-01.glb',
  nissan: '/assets/cars/car-01.glb',
  'nissan-gtr': '/assets/cars/car-01.glb',
  'car-01': '/assets/cars/car-01.glb',
  'car-01.glb': '/assets/cars/car-01.glb',

  supra: '/assets/cars/car-02.glb',
  toyota: '/assets/cars/car-02.glb',
  'toyota-supra': '/assets/cars/car-02.glb',
  'car-02': '/assets/cars/car-02.glb',
  'car-02.glb': '/assets/cars/car-02.glb',

  ferrari: '/assets/cars/car-03.glb',
  'car-03': '/assets/cars/car-03.glb',
  'car-03.glb': '/assets/cars/car-03.glb',

  lambo: '/assets/cars/car-04.glb',
  lamborghini: '/assets/cars/car-04.glb',
  'car-04': '/assets/cars/car-04.glb',
  'car-04.glb': '/assets/cars/car-04.glb',

  bmw: '/assets/cars/car-05.glb',
  'bmw-m4': '/assets/cars/car-05.glb',
  'car-05': '/assets/cars/car-05.glb',
  'car-05.glb': '/assets/cars/car-05.glb',

  mazda: '/assets/cars/car-06.glb',
  rx7: '/assets/cars/car-06.glb',
  'mazda-rx7': '/assets/cars/car-06.glb',
  'car-06': '/assets/cars/car-06.glb',
  'car-06.glb': '/assets/cars/car-06.glb'
};

const COLORS = [
  0xe53935, 0xf4c542, 0x26a6d1,
  0xffffff, 0x36b37e, 0xa66bdb,
  0xff7b32, 0x4b78dc, 0xe85d9e,
  0x00c9a7, 0xff4d6d, 0x9ca3af
];

function makeMaterial(color, metalness = 0.4, roughness = 0.35) {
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

// ------------------------------
// ЖАРЫС ЖОЛЫ
// ------------------------------

function addTrack() {
  const ground = makeMaterial(0x080c12, 0.1, 0.8);
  const asphalt = makeMaterial(0x202a35, 0.25, 0.42);
  const edge = makeMaterial(0xeaf5ff, 0.3, 0.4);
  const yellow = makeMaterial(0xffd54f, 0.3, 0.35);

  addBox(scene, 100, 0.2, 170, ground, 0, -0.55, -31);
  addBox(scene, TRACK.width, 0.3, 125, asphalt, 0, -0.2, -31);

  for (const x of [-TRACK.width / 2, TRACK.width / 2]) {
    addBox(scene, 0.4, 0.16, 125, edge, x, 0, -31);
  }

  // Жолақтардың үзік сызықтары
  for (let i = 1; i < 8; i++) {
    const x = -TRACK.width / 2 + i * TRACK.width / 8;

    for (let z = 18; z > -88; z -= 9) {
      addBox(
        scene, 0.07, 0.025, 4,
        edge, x, -0.025, z
      );
    }
  }

  addBox(
    scene, TRACK.width, 0.04, 0.45,
    yellow, 0, 0.015, TRACK.startZ
  );

  addBox(
    scene, TRACK.width, 0.04, 0.6,
    edge, 0, 0.015, TRACK.finishZ
  );
}

// ------------------------------
// МӘРЕ АРКАСЫ
// ------------------------------

function addFinishArch() {
  const metal = makeMaterial(0x9bb6d1, 0.85, 0.2);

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

  const light = new THREE.PointLight(0x00bfff, 35, 35);
  light.position.set(0, 8, z);
  scene.add(light);
}

// ------------------------------
// СТАДИОН
// ------------------------------

function addStadium() {
  const standMat = makeMaterial(0x172638, 0.55, 0.45);
  const seatMat = makeMaterial(0x32445b, 0.35, 0.6);
  const poleMat = makeMaterial(0x778da5, 0.8, 0.3);

  for (const side of [-1, 1]) {
    const x = side * 23;

    addBox(scene, 13, 5, 112, standMat, x, 2.1, -31);

    for (let row = 0; row < 6; row++) {
      addBox(
        scene, 11, 0.24, 110,
        seatMat, x, 0.8 + row * 0.72, -31
      );
    }

    for (const z of [-72, -40, -8, 18]) {
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.25, 17, 8),
        poleMat
      );

      pole.position.set(side * 17.5, 8.5, z);
      scene.add(pole);

      const lamp = new THREE.PointLight(0xe5f4ff, 55, 52);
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

// ------------------------------
// ЖАРЫҚ
// ------------------------------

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

// ------------------------------
// ҚОСАЛҚЫ КӨЛІК
// ------------------------------

function makeFallbackCar(color) {
  const group = new THREE.Group();

  const paint = makeMaterial(color, 0.75, 0.22);
  const glass = makeMaterial(0x142d45, 0.65, 0.15);
  const rubber = makeMaterial(0x090b0f, 0.1, 0.8);

  addBox(group, 2.1, 0.65, 4.4, paint, 0, 0.75, 0);
  addBox(group, 1.55, 0.7, 2.1, glass, 0, 1.35, 0);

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

// ------------------------------
// КӨЛІК ТҮРІН АНЫҚТАУ
// ------------------------------

function getCarType(player) {
  const value = String(
    player.carType || player.car || player.vehicle || 'gtr'
  ).toLowerCase().trim();

  const filename = value.split('/').pop().replace(/^.*\//, '');

  return CAR_FILES[value]
    ? value
    : CAR_FILES[filename]
      ? filename
      : 'gtr';
}

// ------------------------------
// GLB МОДЕЛІН ЖҮКТЕУ
// ------------------------------

function getModel(type) {
  if (!loadedModels.has(type)) {
    const url = CAR_FILES[type];

    const promise = loader.loadAsync(url).then(gltf => {
      const model = gltf.scene;

      const box = new THREE.Box3().setFromObject(model);
      const size = new THREE.Vector3();
      box.getSize(size);

      const maxDim = Math.max(size.x, size.y, size.z) || 1;

      model.scale.setScalar(4.8 / maxDim);
      model.updateMatrixWorld(true);

      const scaledBox = new THREE.Box3().setFromObject(model);
      const center = new THREE.Vector3();
      scaledBox.getCenter(center);

      model.position.x -= center.x;
      model.position.z -= center.z;
      model.position.y -= scaledBox.min.y;

      return model;
    }).catch(error => {
      console.error('GLB жүктеу қатесі:', url, error);
      return null;
    });

    loadedModels.set(type, promise);
  }

  return loadedModels.get(type);
}

// ------------------------------
// ОЙЫНШЫ КӨЛІГІН ҚҰРУ
// ------------------------------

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
    progress: 0,
    speed: 0,
    displayScale: 1
  };

  scene.add(group);
  cars.set(player.id, group);

  getModel(group.userData.carType).then(model => {
    if (!model || !cars.has(player.id)) return;

    const car = cars.get(player.id);
    if (!car) return;

    const clone = model.clone(true);

    clone.traverse(object => {
      if (!object.isMesh) return;

      object.castShadow = true;
      object.receiveShadow = true;

      const sourceMaterials = Array.isArray(object.material)
        ? object.material
        : [object.material];

      const newMaterials = sourceMaterials.map(old => {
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
        ? newMaterials
        : newMaterials[0];
    });

    car.remove(car.userData.fallbackCar);
    car.add(clone);
    car.userData.model = clone;
  });

  return group;
}

// ------------------------------
// КАМЕРАНЫ БЕЙІМДЕУ
// ------------------------------

function updateCamera(count = 1) {
  if (!camera) return;

  const zoom = Math.max(1, count / 8);

  camera.position.set(
    0,
    46 + zoom * 3,
    34 + zoom * 5
  );

  camera.lookAt(0, 0, -29);
}

// ------------------------------
// ОЙЫНШЫЛАРДЫ СИНХРОНДАУ
// ------------------------------

function syncPlayers(room) {
  if (!room || !Array.isArray(room.players)) return;

  currentRoom = room;

  const players = room.players;

  // Ойыннан шыққан ойыншылардың көлігін өшіру
  for (const [id, car] of cars) {
    if (!players.some(player => player.id === id)) {
      scene.remove(car);
      cars.delete(id);
    }
  }

  const count = Math.max(players.length, 1);

  // Қатысушыларға қарай арақашықтық
  const gap = Math.min(3.5, Math.max(0.9, 28 / count));
  const totalWidth = (count - 1) * gap;
  const startX = -totalWidth / 2;

  // Көлік өлшемін қатысушылар санына қарай реттеу
  const scale = Math.min(1, Math.max(0.35, 8 / count));

  players.forEach((player, index) => {
    if (!player.id) return;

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
    data.displayScale = scale;
  });

  raceStarted = room.status === 'racing';

  updateCamera(count);
}

// ------------------------------
// ӨЛШЕМДІ БЕЙІМДЕУ
// ------------------------------

function resize() {
  if (!renderer || !camera) return;

  const parent = canvas.parentElement;

  const width = Math.max(
    320,
    parent?.clientWidth || window.innerWidth
  );

  const height = Math.max(
    240,
    parent?.clientHeight || window.innerHeight
  );

  renderer.setSize(width, height, false);

  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}

// ------------------------------
// АНИМАЦИЯ
// ------------------------------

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

    const scale = data.displayScale || 1;
    car.scale.setScalar(scale);

    const movement = raceStarted
      ? data.speed / 260
      : 0;

    car.position.y =
      Math.sin(performance.now() * 0.012 + car.position.x) *
      0.018 * movement;
  }

  renderer.render(scene, camera);
}

// ------------------------------
// 3D ІСКЕ ҚОСУ
// ------------------------------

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
    scene.fog = new THREE.Fog(0x070d18, 75, 180);

    camera = new THREE.PerspectiveCamera(48, 1, 0.1, 300);
    camera.position.set(0, 49, 39);
    camera.lookAt(0, 0, -29);

    addLighting();
    addTrack();
    addStadium();
    addFinishArch();

    clock = new THREE.Clock();

    resize();

    window.addEventListener('resize', resize);

    if (window.ResizeObserver && canvas.parentElement) {
      resizeObserver = new ResizeObserver(resize);
      resizeObserver.observe(canvas.parentElement);
    }

    // Бөлме жаңартылғанда
    window.addEventListener('voice-race-room', event => {
      syncPlayers(event.detail);
    });

    // Жарыс басталғанда
    window.addEventListener('voice-race-started', () => {
      raceStarted = true;
    });

    // Қайта басталғанда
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

    // Жарыс аяқталғанда
    window.addEventListener('voice-race-finished', () => {
      raceStarted = false;
    });

    // Бұрыннан келген бөлме дерегі
    if (window.voiceRaceRoom) {
      syncPlayers(window.voiceRaceRoom);
    }

    animate();

    if (fallback) {
      fallback.style.display = 'none';
    }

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
