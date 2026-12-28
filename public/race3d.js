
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

    addTrack();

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
        'Бұл құрылғыда 3D көрініс ашылмады. Браузерді жаңартып көріңіз.';
    }
    console.error(e);
  }
}

function resize() {
  if (!renderer || !camera) return;

  const w = trackEl.clientWidth;
  const h = trackEl.clientHeight;

  if (!w || !h) return;

  renderer.setSize(w, h, false);

  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}

// Ойыншыларды 3D жолға орналастыру
function syncPlayers(room) {
  if (!scene || !clock || !room) return;

  const list = room.players || [];

  list.forEach((player, i) => {
    const lane = (i % 7) -
      (Math.min(list.length, 7) - 1) / 2;

    const progress = Math.max(
      0,
      Math.min(100, Number(player.progress) || 0)
    ) / 100;

    const targetZ = 13 - progress * 76;
    const targetX = lane * 2.7;

    let car = cars.get(player.id);

    // Көлік алғаш қосылғанда бірден сөреге қойылады
    if (!car) {
      car = makeCar(player.car, i, player.name);

      car.position.set(targetX, .02, 13);
      car.visible = true;

      scene.add(car);
      cars.set(player.id, car);
    }

    // Жолақ бойынша орналасуы
    car.position.x = THREE.MathUtils.lerp(
      car.position.x,
      targetX,
      .28
    );

    car.position.y =
      .02 + Math.sin(clock.elapsedTime * 5 + i) * .025;

    // Алға қозғалу ғана: Z азаяды, артқа қайтпайды
    car.position.z = Math.min(
      car.position.z,
      targetZ
    );

    car.visible = true;
    car.rotation.y = 0;

    car.scale.setScalar(
      list.length > 14 ? .72 : 1
    );
  });

  // Ойыннан шыққан ойыншылардың көліктерін алып тастау
  for (const [id, car] of cars) {
    if (!list.some(player => player.id === id)) {
      scene.remove(car);
      cars.delete(id);
    }
  }
}

function animate() {
  requestAnimationFrame(animate);

  if (!renderer || !scene || !camera) return;

  const t = clock.getElapsedTime();

  for (const car of cars.values()) {
    car.rotation.z =
      Math.sin(t * 3 + car.position.x) * .012;

    car.children.forEach(part => {
      if (part.geometry?.type === 'CylinderGeometry') {
        part.rotation.x = t * 2.4;
      }
    });
  }

  renderer.render(scene, camera);
}

window.addEventListener('voice-race-room', e => {
  if (scene && e.detail) {
    syncPlayers(e.detail);
  }
});

window.addEventListener('voice-race-started', () => {
  // Жарыс басталғанда көліктер орнында көрініп тұрады
});

// 3D көріністі іске қосу
init();

// Бет ашылғанда бұрыннан қосылған ойыншыларды көрсету
if (window.voiceRaceRoom) {
  syncPlayers(window.voiceRaceRoom);
}
