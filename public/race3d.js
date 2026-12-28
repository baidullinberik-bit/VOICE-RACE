
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
import { GLTFLoader } from 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/loaders/GLTFLoader.js';

const canvas = document.getElementById('race3d');
const trackEl = document.querySelector('.track');
const fallback = document.getElementById('threeFallback');

if (!canvas || !trackEl) {
  console.error('3D canvas немесе .track элементі табылмады');
}

let renderer, scene, camera, clock;

const cars = new Map();
const loader = new GLTFLoader();
const carModels = new Map();

const CAR_FILES = [
  './assets/cars/car-01.glb',
  './assets/cars/car-02.glb',
  './assets/cars/car-03.glb',
  './assets/cars/car-04.glb',
  './assets/cars/car-05.glb',
  './assets/cars/car-06.glb'
];

const PALETTE = [
  0xe53935,
  0xf4c542,
  0x26a6d1,
  0xeceff1,
  0x36b37e,
  0xa66bdb
];

const LANE_GAP = 2.65;
const START_Z = 13;
const FINISH_Z = -68;

function makeMaterial(color, metalness = 0.55, roughness = 0.32) {
  return new THREE.MeshStandardMaterial({
    color,
    metalness,
    roughness
  });
}

// GLB көліктің өлшемін бір қалыпқа келтіру
function normalizeModel(root) {
  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  box.getSize(size);

  const maxDim = Math.max(size.x, size.y, size.z) || 1;
  root.scale.setScalar(4.7 / maxDim);
  root.updateMatrixWorld(true);

  const newBox = new THREE.Box3().setFromObject(root);
  const center = new THREE.Vector3();
  newBox.getCenter(center);

  root.position.x -= center.x;
  root.position.z -= center.z;
  root.position.y -= newBox.min.y;

  root.updateMatrixWorld(true);
}

// Көліктердің бояуын өзгерту
function recolorModel(root, color) {
  const paint = new THREE.Color(color);

  root.traverse(obj => {
    if (!obj.isMesh) return;

    obj.castShadow = true;
    obj.receiveShadow = true;

    const materials = Array.isArray(obj.material)
      ? obj.material
      : [obj.material];

    const updated = materials.map(old => {
      if (!old) return old;

      const mat = old.clone();
      const name = (
        (obj.name || '') + ' ' + (mat.name || '')
      ).toLowerCase();

      if (!/glass|window|tire|tyre|rubber|wheel|rim|light|lamp|chrome|metal|brake|windshield/.test(name)) {
        if (mat.color) mat.color.lerp(paint, 0.38);
        if ('metalness' in mat) mat.metalness = Math.max(mat.metalness, 0.35);
        if ('roughness' in mat) mat.roughness = Math.min(mat.roughness, 0.42);
      }

      return mat;
    });

    obj.material = Array.isArray(obj.material)
      ? updated
      : updated[0];
  });
}

// GLB модельдерді жүктеу
async function loadCarModels() {
  await Promise.all(
    CAR_FILES.map((url, index) => {
      return new Promise(resolve => {
        loader.load(
          url,
          gltf => {
            const model = gltf.scene;

            normalizeModel(model);
            model.rotation.y = Math.PI;
            model.userData.wheels = [];

            model.traverse(obj => {
              if (!obj.isMesh) return;

              if (/wheel|tire|tyre|шина|диск/i.test(obj.name || '')) {
                model.userData.wheels.push(obj);
              }
            });

            carModels.set(index, model);
            resolve();
          },
          undefined,
          error => {
            console.warn('Көлік жүктелмеді:', url, error);
            resolve();
          }
        );
      });
    })
  );
}

// GLB табылмаған жағдайда қолданылатын көлік
function makeFallbackCar(color) {
  const group = new THREE.Group();

  const paint = makeMaterial(color, 0.72, 0.24);
  const glass = makeMaterial(0x17364d, 0.65, 0.13);
  const dark = makeMaterial(0x090d13, 0.15, 0.65);
  const chrome = makeMaterial(0xb9c7d4, 0.85, 0.18);

  const body = new THREE.Mesh(
    new THREE.BoxGeometry(2.05, 0.58, 4.2),
    paint
  );
  body.position.y = 0.66;
  group.add(body);

  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(1.52, 0.72, 1.85),
    glass
  );
  cabin.position.set(0, 1.18, 0.1);
  group.add(cabin);

  for (const x of [-1.04, 1.04]) {
    for (const z of [-1.35, 1.35]) {
      const wheel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.42, 0.22, 28),
        dark
      );

      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(x, 0.45, z);
      wheel.userData.isWheel = true;
      group.add(wheel);

      const hub = new THREE.Mesh(
        new THREE.CylinderGeometry(0.19, 0.19, 0.235, 20),
        chrome
      );

      hub.rotation.z = Math.PI / 2;
      hub.position.set(x * 1.01, 0.45, z);
      group.add(hub);
    }
  }

  group.userData.wheels = [];

  group.traverse(obj => {
    if (obj.userData.isWheel) {
      group.userData.wheels.push(obj);
    }
  });

  return group;
}

// Көліктің көшірмесін жасау
function cloneCar(index) {
  const color = PALETTE[index % PALETTE.length];
  const source = carModels.get(index);

  let model;

  if (source) {
    model = source.clone(true);
    model.userData.wheels = [];

    model.traverse(obj => {
      if (!obj.isMesh) return;

      obj.castShadow = true;
      obj.receiveShadow = true;

      if (/wheel|tire|tyre|шина|диск/i.test(obj.name || '')) {
        model.userData.wheels.push(obj);
      }
    });

    recolorModel(model, color);
  } else {
    model = makeFallbackCar(color);
  }

  return model;
}

// Стадион мен жарыс жолы
function addTrack() {
  const asphalt = new THREE.Mesh(
    new THREE.PlaneGeometry(27, 112),
    makeMaterial(0x252d36, 0.22, 0.72)
  );

  asphalt.rotation.x = -Math.PI / 2;
  asphalt.position.set(0, 0, -27);
  asphalt.receiveShadow = true;
  scene.add(asphalt);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(190, 180),
    makeMaterial(0x080e17, 0.05, 0.96)
  );

  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, -0.13, -27);
  scene.add(ground);

  // Жолдың шеттері
  for (const x of [-13.7, 13.7]) {
    const edge = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.035, 112),
      makeMaterial(0xd4dce5, 0.35, 0.42)
    );

    edge.position.set(x, 0.025, -27);
    scene.add(edge);
  }

  // Жолақ сызықтары
  for (let i = -5; i <= 5; i++) {
    const line = new THREE.Mesh(
      new THREE.BoxGeometry(0.035, 0.018, 112),
      new THREE.MeshBasicMaterial({
        color: Math.abs(i) === 5 ? 0xffc928 : 0xb7c4d3,
        transparent: true,
        opacity: Math.abs(i) === 5 ? 0.8 : 0.26
      })
    );

    line.position.set(i * LANE_GAP, 0.025, -27);
    scene.add(line);
  }

  // Старт сызығы
  for (let z = 12; z > -75; z -= 8) {
    const dash = new THREE.Mesh(
      new THREE.BoxGeometry(0.13, 0.022, 2.1),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.52
      })
    );

    dash.position.set(0, 0.03, z);
    scene.add(dash);
  }

  // Трибуна
  for (const side of [-1, 1]) {
    const stand = new THREE.Mesh(
      new THREE.BoxGeometry(17, 7, 100),
      makeMaterial(0x182434, 0.18, 0.78)
    );

    stand.position.set(side * 23, 3.1, -27);
    scene.add(stand);

    for (let row = 0; row < 8; row++) {
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(17, 0.16, 100),
        makeMaterial(
          row % 2 ? 0x35465b : 0x26384c,
          0.12,
          0.8
        )
      );

      strip.position.set(side * 23, 0.8 + row * 0.78, -27);
      scene.add(strip);
    }
  }

  // Стадион прожекторлары
  for (let z = 10; z > -70; z -= 18) {
    for (const x of [-15, 15]) {
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.18, 9, 10),
        makeMaterial(0x657487, 0.72, 0.38)
      );

      pole.position.set(x, 4.5, z);
      scene.add(pole);

      const lamp = new THREE.PointLight(0xd9edff, 115, 38, 2);
      lamp.position.set(x, 9, z);
      scene.add(lamp);
    }
  }

  // Мәреге арналған арка
  const gantry = new THREE.Group();
  const postMat = makeMaterial(0xb7c5d6, 0.75, 0.28);

  for (const x of [-12, 12]) {
    const post = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 7, 0.42),
      postMat
    );

    post.position.set(x, 3.5, FINISH_Z - 1.8);
    gantry.add(post);
  }

  const beam = new THREE.Mesh(
    new THREE.BoxGeometry(24.4, 0.7, 0.55),
    postMat
  );

  beam.position.set(0, 7, FINISH_Z - 1.8);
  gantry.add(beam);
  scene.add(gantry);

  // Мәре жолағы
  for (let x = -12; x < 12; x += 2) {
    const tile = new THREE.Mesh(
      new THREE.BoxGeometry(2, 0.035, 1.2),
      new THREE.MeshBasicMaterial({
        color: Math.round(x / 2) % 2 === 0 ? 0xffffff : 0x111111
      })
    );

    tile.position.set(x + 1, 0.04, FINISH_Z);
    scene.add(tile);
  }
}

// 3D көріністі іске қосу
function init() {
  if (!canvas || !trackEl) return;

  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true
    });

    renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, 2)
    );

    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x080f1b);
    scene.fog = new THREE.Fog(0x080f1b, 48, 125);

    camera = new THREE.PerspectiveCamera(51, 1, 0.1, 220);

    // Жоғарыдан қиғаш камера
    camera.position.set(0, 36, 34);
    camera.lookAt(0, 0, -27);

    scene.add(
      new THREE.HemisphereLight(0xb9dcff, 0x111923, 2.0)
    );

    const key = new THREE.DirectionalLight(0xffffff, 3.4);
    key.position.set(-10, 24, 12);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    scene.add(key);

    addTrack();

    clock = new THREE.Clock();

    resize();
    window.addEventListener('resize', resize);

    animate();

    if (fallback) fallback.style.display = 'none';

    loadCarModels().then(() => {
      if (window.voiceRaceRoom) {
        syncPlayers(window.voiceRaceRoom);
      }
    });

  } catch (error) {
    console.error('3D іске қосу қатесі:', error);

    if (fallback) {
      fallback.textContent = '3D көріністі ашу мүмкін болмады.';
    }
  }
}

// Экран өлшемін реттеу
function resize() {
  if (!renderer || !camera || !trackEl) return;

  const w = trackEl.clientWidth;
  const h = trackEl.clientHeight;

  if (!w || !h) return;

  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}

// Ойыншы таңдаған көлікті анықтау
function getCarIndex(player, i) {
  const raw = String(player.car || '').toLowerCase();
  const digits = raw.match(/\d+/);

  if (digits) {
    const n = Number(digits[0]);
    if (n >= 1 && n <= 6) return n - 1;
  }

  const aliases = [
    'gtr',
    'supra',
    'ferrari',
    'lambo',
    'bmw',
    'porsche'
  ];

  const found = aliases.findIndex(name => raw.includes(name));

  return found >= 0 ? found : i % 6;
}

// Ойыншыларды 3D алаңға орналастыру
function syncPlayers(room) {
  if (!scene || !clock || !room) return;

  const list = Array.isArray(room.players)
    ? room.players
    : [];

  const visiblePlayers = list.slice(0, 10);
  const laneCount = Math.max(visiblePlayers.length, 1);

  visiblePlayers.forEach((player, i) => {
    const lane = i - (laneCount - 1) / 2;

    const progress = THREE.MathUtils.clamp(
      Number(player.progress) || 0,
      0,
      100
    ) / 100;

    const targetZ = START_Z + progress * (FINISH_Z - START_Z);
    const targetX = lane * LANE_GAP;

    let car = cars.get(player.id);

    if (!car) {
      const modelIndex = getCarIndex(player, i);

      car = cloneCar(modelIndex);
      car.position.set(targetX, 0.03, START_Z);

      car.userData.targetZ = START_Z;
      car.userData.targetX = targetX;

      scene.add(car);
      cars.set(player.id, car);
    }

    car.userData.targetX = targetX;
    car.userData.targetZ = targetZ;
    car.userData.playerName = player.name || `Ойыншы ${i + 1}`;

    car.visible = true;
    car.scale.setScalar(list.length > 8 ? 0.72 : 0.9);
  });

  // Ойыннан кеткен ойыншылардың көліктерін алып тастау
  for (const [id, car] of cars) {
    if (!visiblePlayers.some(player => player.id === id)) {
      scene.remove(car);
      cars.delete(id);
    }
  }
}

// Көліктердің қозғалыс анимациясы
function animate() {
  requestAnimationFrame(animate);

  if (!renderer || !scene || !camera) return;

  const delta = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  for (const car of cars.values()) {
    const targetX = car.userData.targetX ?? car.position.x;
    const targetZ = car.userData.targetZ ?? START_Z;

    car.position.x = THREE.MathUtils.damp(
      car.position.x,
      targetX,
      7,
      delta
    );

    car.position.z = THREE.MathUtils.damp(
      car.position.z,
      targetZ,
      4.5,
      delta
    );

    car.position.y = 0.025 + Math.sin(
      t * 5 + car.position.x
    ) * 0.018;

    car.rotation.z = Math.sin(
      t * 2.7 + car.position.x
    ) * 0.008;

    for (const wheel of car.userData.wheels || []) {
      wheel.rotation.x += delta * 7;
    }
  }

  renderer.render(scene, camera);
}

// Серверден бөлме жаңартуы келгенде
window.addEventListener('voice-race-room', event => {
  if (event.detail) {
    syncPlayers(event.detail);
  }
});

window.addEventListener('voice-race-started', () => {
  // Жарыс қозғалысын progress жаңартулары басқарады.
});

init();

if (window.voiceRaceRoom) {
  syncPlayers(window.voiceRaceRoom);
}
