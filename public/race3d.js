import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
import { GLTFLoader } from 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/loaders/GLTFLoader.js';

const canvas = document.getElementById('race3d');
const fallback = document.getElementById('threeFallback');
const trackEl = document.querySelector('.track');

if (!canvas || !trackEl) {
  if (fallback) fallback.textContent = '3D canvas табылмады. index.html ішіндегі #race3d элементін тексеріңіз.';
  throw new Error('3D canvas not found');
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

const PALETTE = [0xe53935, 0xf4c542, 0xd9232e, 0x55c8a5, 0x4d8ee8, 0xeceff1];
const LANE_GAP = 2.65;
const START_Z = 13;
const FINISH_Z = -68;

function makeMaterial(color, metalness = 0.55, roughness = 0.32) {
  return new THREE.MeshStandardMaterial({ color, metalness, roughness });
}

function normalizeModel(root) {
  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  box.getSize(size);

  const maxDim = Math.max(size.x, size.y, size.z) || 1;
  root.scale.setScalar(4.7 / maxDim);
  root.updateMatrixWorld(true);

  const scaledBox = new THREE.Box3().setFromObject(root);
  const center = new THREE.Vector3();
  scaledBox.getCenter(center);

  root.position.x -= center.x;
  root.position.z -= center.z;
  root.position.y -= scaledBox.min.y;
  root.updateMatrixWorld(true);
}

async function loadCarModels() {
  await Promise.all(CAR_FILES.map((url, index) => new Promise(resolve => {
    loader.load(
      url,
      gltf => {
        const model = gltf.scene;
        normalizeModel(model);

        // Егер көлік артқа қарап тұрса, Math.PI орнына 0 қой.
        model.rotation.y = Math.PI;

        model.userData.wheels = [];

        model.traverse(obj => {
          if (!obj.isMesh) return;

          obj.castShadow = true;
          obj.receiveShadow = true;

          if (/wheel|tire|tyre|шина|диск/i.test(obj.name || '')) {
            model.userData.wheels.push(obj);
          }
        });

        carModels.set(index, model);
        console.log(`3D көлік жүктелді: ${url}`);
        resolve();
      },
      undefined,
      error => {
        console.warn(`3D көлік жүктелмеді: ${url}`, error);
        resolve();
      }
    );
  })));
}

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

  const hood = new THREE.Mesh(
    new THREE.BoxGeometry(1.9, 0.18, 1.25),
    paint
  );
  hood.position.set(0, 0.98, -1.25);
  group.add(hood);

  group.userData.wheels = [];

  for (const x of [-1.04, 1.04]) {
    for (const z of [-1.35, 1.35]) {
      const wheel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.42, 0.22, 28),
        dark
      );

      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(x, 0.45, z);
      group.add(wheel);
      group.userData.wheels.push(wheel);

      const hub = new THREE.Mesh(
        new THREE.CylinderGeometry(0.19, 0.19, 0.235, 20),
        chrome
      );

      hub.rotation.z = Math.PI / 2;
      hub.position.set(x * 1.01, 0.45, z);
      group.add(hub);
    }
  }

  for (const x of [-0.68, 0.68]) {
    const head = new THREE.Mesh(
      new THREE.BoxGeometry(0.48, 0.12, 0.08),
      makeMaterial(0xeaf7ff, 0.2, 0.15)
    );
    head.position.set(x, 0.78, -2.12);
    group.add(head);

    const tail = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 0.1, 0.07),
      makeMaterial(0xff1e25, 0.2, 0.18)
    );
    tail.position.set(x, 0.78, 2.12);
    group.add(tail);
  }

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(1.45, 28),
    new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.3
    })
  );

  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  shadow.scale.set(1, 1.5, 1);
  group.add(shadow);

  return group;
}

function cloneCar(index, color) {
  const source = carModels.get(index);

  if (!source) {
    return makeFallbackCar(color);
  }

  const model = source.clone(true);
  model.userData.wheels = [];

  model.traverse(obj => {
    if (!obj.isMesh) return;

    obj.castShadow = true;
    obj.receiveShadow = true;

    if (/wheel|tire|tyre|шина|диск/i.test(obj.name || '')) {
      model.userData.wheels.push(obj);
    }
  });

  return model;
}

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

  for (const x of [-13.7, 13.7]) {
    const edge = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.035, 112),
      makeMaterial(0xd4dce5, 0.35, 0.42)
    );

    edge.position.set(x, 0.025, -27);
    scene.add(edge);
  }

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
        makeMaterial(row % 2 ? 0x35465b : 0x26384c, 0.12, 0.8)
      );

      strip.position.set(side * 23, 0.8 + row * 0.78, -27);
      scene.add(strip);
    }
  }

  // Прожекторлар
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

      const panel = new THREE.Mesh(
        new THREE.BoxGeometry(2.2, 0.25, 0.55),
        new THREE.MeshBasicMaterial({ color: 0xeaf6ff })
      );

      panel.position.set(x, 9, z);
      scene.add(panel);
    }
  }

  // Мәре аркасы
  const postMat = makeMaterial(0xb7c5d6, 0.75, 0.28);

  for (const x of [-12, 12]) {
    const post = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 7, 0.42),
      postMat
    );

    post.position.set(x, 3.5, -69.8);
    scene.add(post);
  }

  const beam = new THREE.Mesh(
    new THREE.BoxGeometry(24.4, 0.7, 0.55),
    postMat
  );

  beam.position.set(0, 7, -69.8);
  scene.add(beam);

  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(10, 1.25, 0.2),
    new THREE.MeshBasicMaterial({ color: 0x101b2a })
  );

  sign.position.set(0, 7, -69.48);
  scene.add(sign);

  const finishCanvas = document.createElement('canvas');
  finishCanvas.width = 512;
  finishCanvas.height = 128;

  const ctx = finishCanvas.getContext('2d');
  ctx.fillStyle = '#101b2a';
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 76px Arial';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('FINISH', 256, 64);

  const finishTexture = new THREE.CanvasTexture(finishCanvas);

  const finishText = new THREE.Mesh(
    new THREE.PlaneGeometry(9.5, 1.2),
    new THREE.MeshBasicMaterial({ map: finishTexture })
  );

  finishText.position.set(0, 7, -69.35);
  scene.add(finishText);

  // Мәре сызығы
  for (let x = -12; x < 12; x += 2) {
    const tile = new THREE.Mesh(
      new THREE.BoxGeometry(2, 0.035, 1.2),
      new THREE.MeshBasicMaterial({
        color: Math.round(x / 2) % 2 === 0 ? 0xffffff : 0x111111
      })
    );

    tile.position.set(x + 1, 0.04, -68);
    scene.add(tile);
  }
}

function getCarIndex(player, index) {
  const raw = String(player.car || player.carType || player.vehicle || '').toLowerCase();

  const digits = raw.match(/\d+/);

  if (digits) {
    const n = Number(digits[0]);
    if (n >= 1 && n <= 6) return n - 1;
  }

  const aliases = [
    ['gtr', 'nissan'],
    ['supra', 'toyota'],
    ['ferrari'],
    ['lambo', 'lamborghini'],
    ['bmw'],
    ['mazda', 'rx7', 'rx-7']
  ];

  const found = aliases.findIndex(group =>
    group.some(name => raw.includes(name))
  );

  return found >= 0 ? found : index % 6;
}

function syncPlayers(room) {
  if (!scene || !clock || !room) return;

  const list = Array.isArray(room.players) ? room.players : [];
  const waiting = room.status === 'lobby' || room.status === 'countdown';
  const visiblePlayers = list.slice(0, 10);
  const laneCount = Math.max(visiblePlayers.length, 1);

  visiblePlayers.forEach((player, i) => {
    const id = String(player.id || player.socketId || player.name || `player-${i}`);
    const lane = i - (laneCount - 1) / 2;
    const progressValue = Number(player.progress) || 0;
    const progress = THREE.MathUtils.clamp(progressValue, 0, 100) / 100;

    const targetZ = START_Z + progress * (-68 - START_Z);
    const targetX = lane * LANE_GAP;

    let car = cars.get(id);

    if (!car) {
      const modelIndex = getCarIndex(player, i);
      car = cloneCar(modelIndex, PALETTE[modelIndex]);

      car.position.set(targetX, 0.03, START_Z);

      const labelCanvas = document.createElement('canvas');
      labelCanvas.width = 512;
      labelCanvas.height = 112;

      const labelCtx = labelCanvas.getContext('2d');
      labelCtx.fillStyle = 'rgba(5,12,22,0.82)';
      labelCtx.fillRect(0, 0, 512, 112);
      labelCtx.strokeStyle = '#ffc928';
      labelCtx.lineWidth = 5;
      labelCtx.strokeRect(3, 3, 506, 106);
      labelCtx.fillStyle = '#fff';
      labelCtx.font = 'bold 42px Arial';
      labelCtx.textAlign = 'center';
      labelCtx.textBaseline = 'middle';
      labelCtx.fillText(String(player.name || `Ойыншы ${i + 1}`).slice(0, 20), 256, 56);

      const labelTexture = new THREE.CanvasTexture(labelCanvas);
      const label = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: labelTexture,
          transparent: true,
          depthTest: false
        })
      );

      label.position.set(0, 3.0, 0);
      label.scale.set(4.2, 0.92, 1);
      car.add(label);

      car.userData.targetZ = START_Z;
      car.userData.targetX = targetX;

      scene.add(car);
      cars.set(id, car);
    }

    car.userData.targetX = targetX;
    car.userData.targetZ = waiting ? START_Z : targetZ;
    car.userData.playerName = player.name || `Ойыншы ${i + 1}`;
    car.visible = true;
    car.scale.setScalar(visiblePlayers.length > 8 ? 0.72 : 0.9);

    if (waiting) {
      car.position.z = START_Z;
    }
  });

  for (const [id, car] of cars) {
    if (!visiblePlayers.some(player =>
      String(player.id || player.socketId || player.name) === id
    )) {
      scene.remove(car);
      cars.delete(id);
    }
  }
}

function resize() {
  if (!renderer || !camera || !trackEl) return;

  const width = trackEl.clientWidth;
  const height = trackEl.clientHeight;

  if (!width || !height) return;

  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}

function animate() {
  requestAnimationFrame(animate);

  if (!renderer || !scene || !camera || !clock) return;

  const delta = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  for (const car of cars.values()) {
    const targetX = car.userData.targetX ?? car.position.x;
    const targetZ = car.userData.targetZ ?? START_Z;

    car.position.x = THREE.MathUtils.damp(car.position.x, targetX, 7, delta);
    car.position.z = THREE.MathUtils.damp(car.position.z, targetZ, 4.5, delta);
    car.position.y = 0.025 + Math.sin(t * 5 + car.position.x) * 0.018;
    car.rotation.z = Math.sin(t * 2.7 + car.position.x) * 0.008;

    for (const wheel of car.userData.wheels || []) {
      wheel.rotation.x += delta * 7;
    }
  }

  renderer.render(scene, camera);
}

function init() {
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true
    });

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x080f1b);
    scene.fog = new THREE.Fog(0x080f1b, 48, 125);

    camera = new THREE.PerspectiveCamera(51, 1, 0.1, 220);
    camera.position.set(0, 36, 34);
    camera.lookAt(0, 0, -27);

    scene.add(new THREE.HemisphereLight(0xb9dcff, 0x111923, 2.0));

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
    console.error('VOICE RACE 3D қатесі:', error);

    if (fallback) {
      fallback.style.display = 'block';
      fallback.textContent = 'Бұл құрылғыда 3D көрініс ашылмады. Браузерді жаңартып көріңіз.';
    }
  }
}

window.addEventListener('voice-race-room', event => {
  if (event.detail) {
    window.voiceRaceRoom = event.detail;
    syncPlayers(event.detail);
  }
});

window.addEventListener('voice-race-started', () => {
  // Жарыс қозғалысын ойыншылардың progress көрсеткіші басқарады.
});

init();

if (window.voiceRaceRoom) {
  syncPlayers(window.voiceRaceRoom);
}
