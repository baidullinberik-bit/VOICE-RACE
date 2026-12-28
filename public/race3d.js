```javascript
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

const canvas = document.getElementById('race3d');
const fallback = document.getElementById('threeFallback');
const trackEl = document.querySelector('.track');

if (!canvas || !trackEl) {
  throw new Error('3D canvas not found');
}

let renderer, scene, camera, clock;
const cars = new Map();

const palette = [
  '#e53935', '#f4c542', '#26a6d1', '#eeeeee',
  '#36b37e', '#a66bdb', '#ff7b32', '#4b78dc'
];

const carTypes = {
  gtr: { color: 0xe53935, accent: 0xffffff, roof: 0x182c40 },
  supra: { color: 0xf4c542, accent: 0x171717, roof: 0x253a50 },
  ferrari: { color: 0xd9232e, accent: 0xffd45a, roof: 0x20242c },
  lambo: { color: 0x55c8a5, accent: 0xffffff, roof: 0x173d3b },
  bmw: { color: 0x4d8ee8, accent: 0xffffff, roof: 0x202b3a },
  porsche: { color: 0xe8e8e8, accent: 0xd9232e, roof: 0x25384a }
};

function material(color, metalness = .45, roughness = .3) {
  return new THREE.MeshStandardMaterial({
    color,
    metalness,
    roughness
  });
}

// --------------------------------------------------
// КӨЛІК
// --------------------------------------------------

function makeCar(type = 'gtr', index = 0, name = 'Racer') {
  const spec = carTypes[type] || {
    color: new THREE.Color(
      palette[index % palette.length]
    ).getHex(),
    accent: 0xffffff,
    roof: 0x24394e
  };

  const group = new THREE.Group();

  const paint = material(spec.color, .72, .24);
  const glass = material(0x17364d, .65, .13);
  const dark = material(0x090d13, .15, .65);
  const chrome = material(0xb9c7d4, .85, .18);

  const body = new THREE.Mesh(
    new THREE.BoxGeometry(2.15, .55, 4.25),
    paint
  );
  body.position.y = .68;
  group.add(body);

  const hood = new THREE.Mesh(
    new THREE.BoxGeometry(1.98, .22, 1.35),
    paint
  );
  hood.position.set(0, .98, -1.18);
  group.add(hood);

  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(1.55, .72, 1.9),
    glass
  );
  cabin.position.set(0, 1.18, .12);
  group.add(cabin);

  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(1.38, .12, 1.12),
    material(spec.roof, .55, .25)
  );
  roof.position.set(0, 1.57, .2);
  group.add(roof);

  const frontBumper = new THREE.Mesh(
    new THREE.BoxGeometry(2.18, .2, .25),
    dark
  );
  frontBumper.position.set(0, .48, -2.12);
  group.add(frontBumper);

  const rearBumper = new THREE.Mesh(
    new THREE.BoxGeometry(2.18, .2, .25),
    dark
  );
  rearBumper.position.set(0, .48, 2.12);
  group.add(rearBumper);

  // Дөңгелектер
  for (const x of [-1.08, 1.08]) {
    for (const z of [-1.35, 1.35]) {
      const wheel = new THREE.Mesh(
        new THREE.CylinderGeometry(.43, .43, .22, 24),
        dark
      );
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(x, .48, z);
      group.add(wheel);

      const hub = new THREE.Mesh(
        new THREE.CylinderGeometry(.19, .19, .235, 16),
        chrome
      );
      hub.rotation.z = Math.PI / 2;
      hub.position.set(x * 1.01, .48, z);
      group.add(hub);
    }
  }

  // Алдыңғы және артқы шамдар
  for (const x of [-.72, .72]) {
    const head = new THREE.Mesh(
      new THREE.BoxGeometry(.48, .12, .08),
      material(0xeaf7ff, .2, .15)
    );
    head.position.set(x, .78, -2.16);
    group.add(head);

    const tail = new THREE.Mesh(
      new THREE.BoxGeometry(.5, .1, .07),
      material(0xff1e25, .2, .18)
    );
    tail.position.set(x, .78, 2.16);
    group.add(tail);
  }

  // Спойлер
  const spoiler = new THREE.Mesh(
    new THREE.BoxGeometry(1.65, .09, .32),
    dark
  );
  spoiler.position.set(0, 1.25, 1.85);
  group.add(spoiler);

  // Көлеңке
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(1.5, 24),
    new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: .35
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = .08;
  shadow.scale.set(1, 1.55, 1);
  group.add(shadow);

  group.userData.name = name;
  return group;
}

// --------------------------------------------------
// ЖАРЫС ЖОЛЫ
// --------------------------------------------------

function addTrack() {
  const asphalt = new THREE.Mesh(
    new THREE.PlaneGeometry(25, 100),
    material(0x202a35, .18, .86)
  );
  asphalt.rotation.x = -Math.PI / 2;
  asphalt.position.set(0, 0, -25);
  scene.add(asphalt);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(180, 160),
    material(0x080e17, .05, .95)
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, -.12, -25);
  scene.add(ground);

  // Жолақтар
  for (let i = -4; i <= 4; i++) {
    const line = new THREE.Mesh(
      new THREE.BoxGeometry(.035, .015, 100),
      new THREE.MeshBasicMaterial({
        color: i === -4 || i === 4
          ? 0xffc928
          : 0x7f8fa2,
        transparent: true,
        opacity: i === -4 || i === 4 ? .8 : .3
      })
    );

    line.position.set(i * 2.5, .018, -25);
    scene.add(line);
  }

  // Ортадағы үзік сызықтар
  for (let z = 12; z > -75; z -= 8) {
    const dash = new THREE.Mesh(
      new THREE.BoxGeometry(.16, .025, 2.2),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: .65
      })
    );

    dash.position.set(0, .025, z);
    scene.add(dash);
  }

  // Жарық бағандары
  for (let z = 10; z > -70; z -= 18) {
    for (const x of [-15, 15]) {
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(.12, .18, 9, 8),
        material(0x566579, .75, .4)
      );
      pole.position.set(x, 4.5, z);
      scene.add(pole);

      const lamp = new THREE.PointLight(
        0xd9edff, 95, 32, 2
      );
      lamp.position.set(x, 9, z);
      scene.add(lamp);

      const panel = new THREE.Mesh(
        new THREE.BoxGeometry(2, .25, .5),
        material(0xeaf6ff, .1, .25)
      );
      panel.position.set(x, 9, z);
      scene.add(panel);
    }
  }

  // Мәре сызығы
  for (let x = -12; x < 12; x += 2) {
    const tile = new THREE.Mesh(
      new THREE.BoxGeometry(2, .03, 1.2),
      new THREE.MeshBasicMaterial({
        color: Math.round(x / 2) % 2 === 0
          ? 0xffffff
          : 0x111111
      })
    );

    tile.position.set(x, .04, -68);
    scene.add(tile);
  }
}

// --------------------------------------------------
// ЖАҢА: СТАДИОН ТРИБУНАЛАРЫ
// --------------------------------------------------

function addStadium() {
  const standMat = material(0x172536, .25, .8);
  const stepMat = material(0x293c50, .35, .65);
  const roofMat = material(0x101b29, .65, .4);

  // Екі жақтағы трибуналар
  for (const side of [-1, 1]) {
    for (let row = 0; row < 8; row++) {
      const step = new THREE.Mesh(
        new THREE.BoxGeometry(8, 1.05, 94),
        row % 2 === 0 ? standMat : stepMat
      );

      step.position.set(
        side * (17 + row * 1.05),
        1.1 + row * .85,
        -25
      );

      scene.add(step);
    }

    // Трибунаның төбесі
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(10, .65, 100),
      roofMat
    );

    roof.position.set(side * 25, 9.2, -25);
    scene.add(roof);

    // Төбені ұстайтын тіректер
    for (const z of [15, -10, -35, -60]) {
      const pillar = new THREE.Mesh(
        new THREE.BoxGeometry(.45, 9, .65),
        material(0x536579, .7, .35)
      );

      pillar.position.set(side * 20, 4.5, z);
      scene.add(pillar);
    }

    // Трибунаның алдыңғы қоршауы
    const rail = new THREE.Mesh(
      new THREE.BoxGeometry(.2, 1.1, 96),
      material(0xb7c6d5, .8, .25)
    );

    rail.position.set(side * 12.8, .65, -25);
    scene.add(rail);
  }

  // Көрермендердің шартты силуэттері
  const crowdGeometry = new THREE.BoxGeometry(.28, .48, .25);
  const crowdMaterial = new THREE.MeshStandardMaterial({
    color: 0x8797a8,
    roughness: .85
  });

  const crowd = new THREE.InstancedMesh(
    crowdGeometry,
    crowdMaterial,
    320
  );

  const dummy = new THREE.Object3D();
  let index = 0;

  for (const side of [-1, 1]) {
    for (let row = 0; row < 8; row++) {
      for (let n = 0; n < 20; n++) {
        dummy.position.set(
          side * (14.5 + row * 1.05),
          1.9 + row * .85,
          -68 + n * 4.5
        );

        dummy.scale.set(
          1,
          .7 + (n % 3) * .2,
          1
        );

        dummy.updateMatrix();
        crowd.setMatrixAt(index++, dummy.matrix);
      }
    }
  }

  scene.add(crowd);
}

// --------------------------------------------------
// ЖАҢА: МӘРЕ АРКАСЫ
// --------------------------------------------------

function addFinishArch() {
  const structure = material(0x899aab, .8, .25);
  const dark = material(0x111b28, .55, .4);

  // Сол жақ тірек
  const left = new THREE.Mesh(
    new THREE.BoxGeometry(.8, 9, 1.1),
    structure
  );
  left.position.set(-12, 4.5, -68);
  scene.add(left);

  // Оң жақ тірек
  const right = new THREE.Mesh(
    new THREE.BoxGeometry(.8, 9, 1.1),
    structure
  );
  right.position.set(12, 4.5, -68);
  scene.add(right);

  // Жоғарғы арка
  const top = new THREE.Mesh(
    new THREE.BoxGeometry(25, 1.25, 1.5),
    dark
  );
  top.position.set(0, 9, -68);
  scene.add(top);

  // FINISH жазуының орнына жарық панель
  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(12, 1.8, .25),
    material(0xe5edf5, .25, .2)
  );
  sign.position.set(0, 9, -67.15);
  scene.add(sign);

  // Арканың жарығы
  const glow = new THREE.PointLight(
    0xffffff, 90, 25, 2
  );
  glow.position.set(0, 10, -65);
  scene.add(glow);

  // Қапталдағы жарық белгілері
  for (const x of [-11.5, 11.5]) {
    const lamp = new THREE.Mesh(
      new THREE.BoxGeometry(.3, .5, .25),
      new THREE.MeshBasicMaterial({
        color: 0xffd34d
      })
    );

    lamp.position.set(x, 7, -67);
    scene.add(lamp);
  }
}

// --------------------------------------------------
// 3D ІСКЕ ҚОСУ
// --------------------------------------------------

function init() {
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
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x080f1b);
    scene.fog = new THREE.Fog(0x080f1b, 35, 105);

    camera = new THREE.PerspectiveCamera(48, 1, .1, 180);
    camera.position.set(0, 19, 29);
    camera.lookAt(0, 0, -25);

    scene.add(
      new THREE.HemisphereLight(
        0xa9d5ff, 0x121923, 2.2
      )
    );

    const key = new THREE.DirectionalLight(0xffffff, 3);
    key.position.set(-8, 18, 12);
    scene.add(key);

    // Жарыс алаңы
    addTrack();

    // Жаңа стадион
    addStadium();

    // Жаңа мәреге арналған арка
    addFinishArch();

    clock = new THREE.Clock();

    resize();
    window.addEventListener('resize', resize);

    animate();

    if (fallback) {
      fallback.style.display = 'none';
    }

  } catch (e) {
    if (fallback) {
      fallback.textContent =
        'Бұл құрылғыда 3D көрініс ашылмады. Браузерді жаңартып көр
