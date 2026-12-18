// Voxel bedroom on the homepage. Every object is built from boxes; the HTML links in .room-keys
// stay the accessible way to reach the same content, so the scene is purely an enhancement.
const room = document.querySelector('[data-room]');
const stage = room?.querySelector('[data-room-stage]');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

if (stage) {
  import('./three.module.js')
    .then(THREE => buildRoom(THREE))
    .catch(error => console.warn('Room 3D unavailable, links stay visible.', error));
}

function buildRoom(THREE) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  } catch (error) {
    console.warn('WebGL unavailable, links stay visible.', error);
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  stage.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 75);
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const materials = new Map();
  const picks = [];
  const groups = {};
  let target = scene;
  let activeKey;

  // Deterministic random so the floor and books look the same on every visit.
  let seed = 271;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const pickFrom = list => list[Math.floor(random() * list.length)];

  function material(color, glow) {
    const key = color + ':' + glow;
    if (!materials.has(key)) {
      materials.set(key, glow
        ? new THREE.MeshBasicMaterial({ color, toneMapped: false })
        : new THREE.MeshStandardMaterial({ color, roughness: .86 }));
    }
    return materials.get(key);
  }
  function box(x, y, z, w, h, d, color, glow = false) {
    const mesh = new THREE.Mesh(geometry, material(color, glow));
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, d);
    mesh.castShadow = Math.max(w, h, d) > .15 && !glow;
    mesh.receiveShadow = !glow;
    target.add(mesh);
    if (activeKey) {
      mesh.userData.key = activeKey;
      picks.push(mesh);
    }
    return mesh;
  }
  // Builds the boxes of `build` inside a group placed at (x, y, z); coordinates inside are local.
  function group(x, y, z, build) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    target.add(g);
    const previous = target;
    target = g;
    build(g);
    target = previous;
    return g;
  }
  function thing(key, x, y, z, build) {
    const previous = activeKey;
    activeKey = key;
    const g = group(x, y, z, build);
    activeKey = previous;
    groups[key] = g;
    return g;
  }
  // A glowing box that can be switched off (lamp bulbs, lantern paper, garland, neon).
  function bulb(list, x, y, z, w, h, d, onColor, offColor) {
    const mesh = box(x, y, z, w, h, d, onColor, true);
    mesh.userData.on = mesh.material;
    mesh.userData.off = material(offColor, false);
    list.push(mesh);
    return mesh;
  }
  function setLit(list, lit) {
    for (const mesh of list) mesh.material = lit ? mesh.userData.on : mesh.userData.off;
  }
  function point(color, intensity, distance, x, y, z) {
    const light = new THREE.PointLight(color, intensity, distance, 2);
    light.position.set(x, y, z);
    scene.add(light);
    return light;
  }

  // Daylight: sky fill plus a sun coming through the window on the left wall.
  const hemi = new THREE.HemisphereLight('#fffaf2', '#c9b391', 1.9);
  const sun = new THREE.DirectionalLight('#fff0d6', 2.4);
  sun.position.set(-9, 9, 2.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 9, bottom: -9, near: .1, far: 40 });
  sun.shadow.normalBias = .04;
  const fill = new THREE.DirectionalLight('#ffffff', .55);
  fill.position.set(6, 6, 8);
  scene.add(hemi, sun, fill);

  // Shell: raised slab, staggered oak floor, two cutaway walls.
  box(0, -.54, 0, 10.38, .32, 8.38, '#8f7155');
  box(0, -.30, 0, 10.18, .24, 8.18, '#b89470');
  box(0, -.14, 0, 10, .14, 8, '#a9865f');
  const boards = ['#dcbd93', '#d3b287', '#e2c69f', '#cfab7f', '#d8b88c', '#e6cca6'];
  for (let row = 0; row < 20; row++) {
    for (let col = -1; col < 6; col++) {
      const start = Math.max(-4.99, -5 + col * 2 + (row % 2));
      const end = Math.min(4.99, -3 + col * 2 + (row % 2));
      if (end > start) box((start + end) / 2, -.036, -3.8 + row * .4, end - start - .02, .085, .383, pickFrom(boards));
    }
  }
  box(0, 2.32, -4.10, 10.22, 4.65, .25, '#f2ede5');
  box(-5.09, 2.32, 0, .25, 4.65, 8.22, '#ebe4d9');
  box(0, .16, -3.93, 10, .29, .13, '#e0d5c4');
  box(-4.94, .16, 0, .13, .29, 8, '#e0d5c4');
  box(0, 4.66, -4.10, 10.25, .085, .29, '#d8c9b2');
  box(-5.09, 4.66, 0, .29, .085, 8.21, '#d8c9b2');
  box(4.98, 2.33, -4.10, .14, 4.66, .29, '#e3d8c8');
  box(-5.09, 2.33, 3.99, .29, 4.66, .14, '#e3d8c8');

  // Window on the left wall: bright sky, clouds, wooden shutters that fold against the wall.
  const windowZ = .2;
  box(-4.93, 2.9, windowZ, .05, 1.9, 2.0, '#bfe2f5', true);
  box(-4.905, 2.45, windowZ, .02, .8, 2.0, '#d9eefa', true);
  for (const [y, z, w] of [[3.35, -.4, .5], [3.43, -.25, .3], [3.15, .75, .6], [3.23, .9, .3], [2.7, -.1, .4]]) {
    box(-4.895, y, windowZ + z, .02, .12, w, '#ffffff', true);
  }
  for (const z of [-1.0, 0, 1.0]) box(-4.86, 2.9, windowZ + z, .12, 2.0, .08, '#fbfaf7');
  for (const y of [1.93, 2.9, 3.87]) box(-4.86, y, windowZ, .12, .08, 2.08, '#fbfaf7');
  box(-4.78, 1.83, windowZ, .34, .08, 2.3, '#fbfaf7');

  const shutterColor = ['#cfa678', '#c39a6c'];
  function shutterPanel(dir) {
    // dir = +1: panel extends toward +z from the hinge, -1 toward -z.
    for (const y of [1.93, 3.87]) box(.0, y, dir * .5, .06, .08, 1.0, '#b88c5e');
    for (const z of [.04, .96]) box(0, 2.9, dir * z, .06, 2.0, .08, '#b88c5e');
    for (let i = 0; i < 14; i++) box(.01, 2.05 + i * .13, dir * .5, .045, .07, .86, shutterColor[i % 2]);
  }
  let shuttersOpen = true;
  let leftShutter;
  let rightShutter;
  thing('shutters', 0, 0, 0, () => {
    leftShutter = group(-4.74, 0, windowZ - 1.0, () => shutterPanel(1));
    rightShutter = group(-4.74, 0, windowZ + 1.0, () => shutterPanel(-1));
  });
  leftShutter.rotation.y = Math.PI * .97;
  rightShutter.rotation.y = -Math.PI * .97;

  // Garland across both walls.
  const garlandBulbs = [];
  thing('garland', 0, 0, 0, () => {
    for (let i = 0; i < 34; i++) {
      const x = -4.7 + i * .285;
      const y = 4.38 - .18 * Math.sin(i / 33 * Math.PI);
      box(x, y, -3.93, .29, .014, .014, '#8a7a66');
      if (i % 2 === 0) bulb(garlandBulbs, x, y - .06, -3.9, .06, .08, .06, ['#ffe3a3', '#ffd08a', '#fff1c9'][i % 3], '#d9d2c4');
    }
    for (let i = 0; i < 26; i++) {
      const z = -3.7 + i * .29;
      const y = 4.38 - .16 * Math.sin(i / 25 * Math.PI);
      box(-4.93, y, z, .014, .014, .3, '#8a7a66');
      if (i % 2 === 0) bulb(garlandBulbs, -4.9, y - .06, z, .06, .08, .06, ['#ffd08a', '#fff1c9', '#ffe3a3'][i % 3], '#d9d2c4');
    }
  });
  const garlandLight = point('#ffd9a0', 6, 9, -1.5, 4.0, -2.4);

  // Desk in the back-left corner.
  box(-3.2, 1.18, -3.35, 2.7, .12, 1.15, '#dcbb8f');
  box(-3.2, 1.1, -2.79, 2.7, .05, .03, '#c6a173');
  for (const x of [-4.45, -1.95]) {
    for (const z of [-3.85, -2.88]) box(x, .56, z, .07, 1.1, .07, '#2f2f33');
  }
  box(-3.2, .25, -3.85, 2.5, .05, .05, '#2f2f33');
  // Chair.
  box(-3.0, .62, -2.25, .72, .08, .68, '#f4f1ea');
  box(-3.0, 1.05, -1.93, .72, .78, .07, '#f4f1ea');
  for (const x of [-3.3, -2.7]) {
    for (const z of [-2.55, -1.95]) box(x, .3, z, .05, .6, .05, '#2f2f33');
  }

  thing('laptop', -3.35, 1.24, -3.3, () => {
    box(0, .03, 0, .98, .05, .66, '#c9ccd2');
    for (let j = 0; j < 4; j++) {
      for (let i = 0; i < 11; i++) box(-.38 + i * .076, .062, -.2 + j * .07, .06, .012, .055, '#3a3d44');
    }
    box(0, .062, .21, .32, .01, .16, '#b9bcc3');
    group(0, .05, -.32, g => {
      g.rotation.x = -.22;
      box(0, .33, 0, .98, .66, .04, '#c9ccd2');
      box(0, .34, .022, .9, .58, .01, '#20283a', true);
      box(0, .58, .03, .9, .07, .01, '#f6f4ef', true);
      box(-.18, .4, .03, .48, .26, .01, '#e8b48a', true);
      box(.25, .44, .03, .28, .05, .01, '#f6f4ef', true);
      box(.25, .36, .03, .22, .04, .01, '#9fb7e8', true);
      box(.22, .27, .03, .16, .06, .01, '#e4573d', true);
      for (let i = 0; i < 3; i++) box(-.28 + i * .28, .14, .03, .22, .12, .01, ['#c7d6c1', '#f1d7b6', '#c9cfe6'][i], true);
    });
  });

  const lampBulbs = [];
  let lampLight;
  thing('lamp', -4.2, 1.24, -3.55, () => {
    box(0, .03, 0, .28, .05, .28, '#2f2f33');
    box(0, .32, 0, .04, .58, .04, '#2f2f33');
    group(0, .6, 0, g => {
      g.rotation.z = -.5;
      box(.22, 0, 0, .46, .04, .04, '#2f2f33');
      box(.46, -.06, 0, .2, .14, .2, '#2f2f33');
      bulb(lampBulbs, .46, -.15, 0, .13, .03, .13, '#fff1cf', '#e8e2d4');
    });
  });
  lampLight = point('#ffcf8f', 0, 4.5, -3.9, 1.6, -3.4);

  thing('phone', -2.45, 1.25, -2.98, () => {
    box(0, .02, 0, .22, .03, .42, '#1f2024');
    box(0, .038, 0, .19, .005, .37, '#7fa7e3', true);
    box(0, .04, -.1, .12, .005, .07, '#ffffff', true);
  });

  thing('bonsai', -2.2, 1.24, -3.65, g => {
    box(0, .07, 0, .42, .13, .28, '#3d4a5c');
    box(0, .145, 0, .36, .02, .22, '#5b4636');
    box(-.02, .26, 0, .05, .22, .05, '#6b4a32');
    box(.06, .38, 0, .14, .04, .04, '#6b4a32');
    groups.bonsaiLeaves = group(0, .4, 0, () => {
      box(-.08, .06, 0, .26, .12, .22, '#5d8a4e');
      box(.14, .1, .02, .2, .1, .18, '#6f9c5a');
      box(.02, .17, -.02, .18, .09, .16, '#7fae63');
    });
  });

  // Shelf above the desk with a figure and books.
  box(-3.2, 2.85, -3.73, 2.4, .08, .45, '#dcbb8f');
  for (const x of [-4.2, -2.2]) box(x, 2.74, -3.88, .05, .16, .14, '#2f2f33');
  for (let i = 0; i < 6; i++) {
    const h = .32 + random() * .2;
    box(-2.75 + i * .1, 2.89 + h / 2, -3.75, .085, h, .3, ['#c4553f', '#2f4f7d', '#e6c26a', '#5f7f63', '#efe9df', '#1f2024'][i]);
  }
  box(-2.08, 3.0, -3.75, .07, .22, .26, '#2f2f33');

  thing('figure', -3.85, 2.89, -3.7, () => {
    box(0, .03, 0, .32, .05, .32, '#1f2024');
    box(-.05, .14, 0, .07, .18, .08, '#e58a2e');
    box(.05, .14, 0, .07, .18, .08, '#e58a2e');
    box(0, .26, 0, .18, .05, .1, '#2f55a4');
    box(0, .36, 0, .2, .16, .12, '#e58a2e');
    box(-.15, .37, 0, .08, .14, .07, '#f2c9a0');
    box(.15, .37, 0, .08, .14, .07, '#f2c9a0');
    box(0, .5, 0, .14, .14, .13, '#f2c9a0');
    box(0, .6, 0, .2, .08, .16, '#1f2024');
    box(-.08, .66, 0, .07, .1, .1, '#1f2024');
    box(.07, .68, -.02, .07, .12, .1, '#1f2024');
    box(0, .7, -.03, .06, .1, .08, '#1f2024');
    box(0, .5, .07, .1, .02, .01, '#1f2024');
  });

  thing('photo', -3.3, 3.75, -3.95, () => {
    box(0, 0, 0, .62, .76, .05, '#1f2024');
    box(0, 0, .03, .52, .66, .01, '#f3eee6');
    box(0, -.03, .04, .44, .52, .01, '#a9c4d8');
    box(0, .06, .05, .16, .18, .01, '#e6bf9c');
    box(0, .14, .055, .18, .06, .01, '#2a2422');
    box(0, -.17, .05, .3, .2, .01, '#2f4f7d');
  });

  // Japanese "拓" poster for Takuzo, drawn as voxel strokes.
  thing('poster', -.6, 3.75, -3.94, g => {
    group(0, 0, 0, inner => {
      groups.posterSwing = inner;
      box(0, -.7, 0, 1.02, 1.42, .04, '#f7f3ea');
      box(0, -.38, .025, .62, .62, .01, '#d8452f');
      const ink = '#1d1d1f';
      for (const [x, y, w, h] of [
        [-.2, -.38, .05, .42], [-.2, -.25, .2, .05], [-.24, -.5, .14, .05],
        [.08, -.21, .3, .05], [.02, -.33, .05, .2], [.1, -.45, .22, .05], [.12, -.55, .05, .17], [.14, -.62, .2, .04],
      ]) box(x, y, .035, w, h, .012, ink);
      for (let i = 0; i < 4; i++) box(0, -1.04 - i * .065, .025, .72 - i * .16, .02, .01, '#8a847a');
    });
    box(0, 0, .02, .05, .05, .03, '#8a847a');
  });

  const neonTubes = [];
  thing('neon', .85, 3.05, -3.95, () => {
    box(0, 0, 0, 1.06, 1.46, .04, '#141428');
    box(0, -.45, .025, .96, .5, .01, '#1f1640');
    for (let i = 0; i < 5; i++) bulb(neonTubes, 0, -.25 - i * .1, .032, .96, .012, .01, '#ff4fb8', '#3a2b52');
    for (let i = 0; i < 6; i++) bulb(neonTubes, -.4 + i * .16, -.45, .033, .012, .5, .01, '#40e0ff', '#2b3a52');
    bulb(neonTubes, 0, .02, .032, .4, .4, .01, '#ff8a3d', '#4a3040');
    for (const [x, h] of [[-.36, .36], [-.24, .52], [-.1, .3], [.2, .46], [.34, .26]]) box(x, -.2 + h / 2, .036, .1, h, .01, '#0b0b18');
    bulb(neonTubes, 0, .52, .033, .7, .1, .01, '#ff4fb8', '#3a2b52');
  });

  // Clock showing the visitor's local time.
  let hourHand;
  let minuteHand;
  thing('clock', 4.15, 3.75, -3.94, () => {
    box(0, 0, 0, .72, .72, .05, '#1f2024');
    box(0, 0, .03, .62, .62, .01, '#fbfaf7');
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2;
      box(Math.sin(a) * .25, Math.cos(a) * .25, .04, .035, .035, .01, '#1f2024');
    }
    hourHand = group(0, 0, .045, () => box(0, .08, 0, .035, .17, .01, '#1f2024'));
    minuteHand = group(0, 0, .05, () => box(0, .12, 0, .025, .25, .01, '#d8452f'));
  });
  function clockAngles(date = new Date()) {
    const minutes = date.getMinutes() + date.getSeconds() / 60;
    return {
      hour: -((date.getHours() % 12) + minutes / 60) / 12 * Math.PI * 2,
      minute: -minutes / 60 * Math.PI * 2,
    };
  }
  function setClock() {
    const { hour, minute } = clockAngles();
    hourHand.rotation.z = hour;
    minuteHand.rotation.z = minute;
  }
  setClock();

  // Monstera below the posters.
  const leaf = ['#4f8a4c', '#5f9a55', '#6fae5f'];
  box(-1.0, .22, -3.4, .5, .44, .5, '#f4f1ea');
  box(-1.0, .45, -3.4, .42, .03, .42, '#5b4636');
  for (const [x, y, z, w] of [[0, .9, 0, .5], [-.25, 1.2, .1, .44], [.25, 1.35, -.05, .46], [.05, 1.65, .05, .4], [-.2, .75, .25, .36], [.3, .95, .2, .34]]) {
    box(-1.0 + x, y, -3.4 + z, w, .1, w * .8, pickFrom(leaf));
  }
  for (const [x, z] of [[0, 0], [-.18, .08], [.2, -.03]]) box(-1.0 + x, .9, -3.4 + z, .04, .9, .04, '#4a6b3c');

  // TV cabinet, TV, white console and the blue pad.
  box(3.15, .38, -3.45, 2.6, .62, .9, '#efe9df');
  box(3.15, .71, -3.45, 2.66, .05, .94, '#dcbb8f');
  for (const x of [2.5, 3.8]) box(x, .38, -2.995, 1.2, .5, .02, '#e6dfd3');
  for (const x of [2.5, 3.8]) box(x, .45, -2.98, .2, .03, .02, '#b8a88f');
  for (const x of [1.95, 4.35]) box(x, .04, -3.45, .08, .08, .8, '#2f2f33');
  thing('console', 0, 0, 0, () => {
    box(3.05, .78, -3.55, .5, .06, .26, '#1f2024');
    box(3.05, .95, -3.55, .08, .3, .08, '#1f2024');
    box(3.05, 1.7, -3.6, 2.0, 1.16, .08, '#1f2024');
    box(3.05, 1.71, -3.555, 1.88, 1.04, .01, '#9fd3f0', true);
    box(3.05, 1.43, -3.55, 1.88, .48, .01, '#7fbf5f', true);
    box(3.05, 1.27, -3.545, 1.88, .16, .01, '#5e9c48', true);
    for (const [x, y, w, h, c] of [
      [2.55, 1.98, .3, .1, '#ffffff'], [2.7, 2.03, .2, .08, '#ffffff'], [3.5, 1.95, .26, .09, '#ffffff'],
      [3.3, 1.62, .34, .3, '#b5573c'], [3.3, 1.8, .4, .08, '#7a2f24'], [3.38, 1.55, .08, .14, '#4a2e22'],
      [2.55, 1.52, .1, .18, '#6b4a32'], [2.55, 1.66, .26, .18, '#3f7f3a'],
      [2.92, 1.3, .1, .1, '#f08a2e'], [3.0, 1.3, .1, .1, '#f08a2e'], [2.96, 1.38, .06, .08, '#4f9a3e'],
    ]) box(x, y, -3.54, w, h, .01, c, true);
    box(4.3, 1.04, -3.5, .24, .6, .3, '#f4f3f0');
    box(4.3, 1.3, -3.345, .16, .03, .01, '#1f2024');
    box(4.36, .86, -3.345, .03, .03, .01, '#eaeaea', true);
  });
  thing('pad', 2.1, .78, -3.15, () => {
    box(0, .03, 0, .44, .07, .24, '#2f6fd6');
    box(-.2, .02, .08, .12, .06, .16, '#2f6fd6');
    box(.2, .02, .08, .12, .06, .16, '#2f6fd6');
    box(-.1, .075, -.02, .06, .03, .06, '#1f2024');
    box(.08, .075, .04, .06, .03, .06, '#1f2024');
    for (const [x, z, c] of [[.13, -.06, '#e3c23a'], [.17, -.02, '#d8452f'], [.09, -.02, '#3a7fd6'], [.13, .02, '#4fae4a']]) {
      box(x, .074, z, .03, .02, .03, c);
    }
    box(0, .072, -.06, .04, .02, .04, '#f4f3f0');
  });

  // Left wall: cork board, low cabinet with the turntable, record crate.
  thing('board', -4.93, 2.6, 3.15, () => {
    box(0, 0, 0, .06, 1.0, 1.36, '#8a6a45');
    box(.035, 0, 0, .02, .88, 1.24, '#c99c64');
    for (const [y, z, c, r] of [[.22, -.36, '#fff3a6', .1], [.2, .1, '#ffd0d6', -.08], [-.16, -.25, '#c9e8f0', .06], [-.1, .32, '#d7f0c4', -.1], [.26, .44, '#ffffff', 0]]) {
      const note = box(.05, y, z, .01, .3, .3, c);
      note.rotation.x = r;
      box(.06, y + .12, z, .015, .035, .035, '#d8452f');
    }
  });
  box(-4.55, .38, 3.1, .74, .66, 1.5, '#d6b086');
  box(-4.55, .73, 3.1, .78, .05, 1.54, '#c49a6c');
  box(-4.17, .38, 3.1, .02, .5, 1.36, '#c49a6c');
  box(-4.55, 1.08, 3.62, .5, .66, .44, '#1f2024');
  box(-4.29, 1.14, 3.62, .01, .22, .22, '#3a3d44');
  box(-4.29, .88, 3.62, .01, .14, .14, '#3a3d44');

  let platter;
  let tonearm;
  thing('music', -4.55, .76, 2.9, () => {
    box(0, .06, 0, .64, .1, .74, '#c49a6c');
    platter = group(-.02, .13, -.05, () => {
      box(0, 0, 0, .5, .03, .5, '#1f2024');
      box(0, .018, 0, .16, .01, .16, '#d8452f');
      box(.12, .018, 0, .04, .01, .04, '#3a3d44');
    });
    tonearm = group(.24, .17, .26, () => {
      box(0, -.03, 0, .08, .06, .08, '#c9ccd2');
      box(0, 0, -.16, .025, .02, .32, '#c9ccd2');
      box(0, -.01, -.33, .05, .03, .06, '#2f2f33');
    });
  });

  let pulledRecord;
  thing('vinyls', -4.5, 0, 1.75, () => {
    box(0, .03, 0, .62, .05, .5, '#c49a6c');
    for (const z of [-.24, .24]) box(0, .25, z, .62, .45, .04, '#c49a6c');
    for (const x of [-.29, .29]) box(x, .25, 0, .04, .45, .46, '#c49a6c');
    const sleeves = ['#2f4f7d', '#e6c26a', '#d8452f', '#1f2024', '#7fae63', '#efe9df', '#a35d8a'];
    for (let i = 0; i < 7; i++) {
      const sleeve = group(-.21 + i * .07, .32, 0, () => box(0, 0, 0, .05, .52, .44, sleeves[i]));
      if (i === 2) pulledRecord = sleeve;
    }
  });

  // Floor: round rug with a zabuton cushion.
  for (let row = -6; row <= 6; row++) {
    const half = Math.sqrt(Math.max(0, 6.5 * 6.5 - row * row));
    const cells = Math.round(half);
    box(-.6, .02, 1.1 + row * .25, cells * 2 * .25, .04, .25, Math.abs(row) > 4 || cells < 5 ? '#c9c3b8' : '#d9d4cb');
  }
  box(-.9, .1, 1.35, .9, .12, .9, '#b5483a');
  box(-.9, .17, 1.35, .1, .03, .1, '#8f3428');

  // Low futon bed on a tatami base.
  let duvet;
  let pillowB;
  thing('bed', 2.75, 0, 2.3, () => {
    box(0, .07, 0, 2.5, .14, 3.1, '#d6c795');
    for (let i = 0; i < 2; i++) box(0, .142, -.78 + i * 1.55, 2.48, .01, .02, '#b8a874');
    box(0, .26, 0, 2.24, .24, 2.86, '#f6f3ec');
    box(-.5, .45, -1.12, .9, .16, .5, '#ebe7df');
    pillowB = group(.5, .45, -1.12, () => box(0, 0, 0, .9, .16, .5, '#34488a'));
    duvet = group(0, .42, .35, () => {
      box(0, 0, 0, 2.3, .1, 2.0, '#2c3e78');
      box(0, .01, -.92, 2.32, .1, .2, '#f6f3ec');
      for (let i = 0; i < 3; i++) box(0, .055, -.4 + i * .5, 2.3, .01, .03, '#25356a');
    });
  });
  const madeDuvet = { x: 0, z: .35, ry: 0, rz: 0 };
  const unmadeDuvet = { x: .45, z: .75, ry: .32, rz: -.06 };

  // Andon lantern next to the bed.
  const andonPaper = [];
  thing('andon', 4.45, 0, .3, () => {
    for (const [x, z] of [[-.22, -.22], [.22, -.22], [-.22, .22], [.22, .22]]) box(x, .55, z, .06, 1.1, .06, '#3b2a20');
    for (const y of [.12, 1.08]) box(0, y, 0, .5, .05, .5, '#3b2a20');
    bulb(andonPaper, 0, .62, 0, .4, .86, .4, '#ffe6b8', '#f3ead8');
    for (const y of [.4, .84]) box(0, y, 0, .48, .03, .48, '#3b2a20');
  });
  const andonLight = point('#ffcf8a', 0, 5, 4.2, .9, .4);

  // Soft contact shadow below the diorama.
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = shadowCanvas.height = 128;
  const shadowContext = shadowCanvas.getContext('2d');
  const gradient = shadowContext.createRadialGradient(64, 64, 10, 64, 64, 62);
  gradient.addColorStop(0, '#6b5a46');
  gradient.addColorStop(.55, '#6b5a4680');
  gradient.addColorStop(1, '#6b5a4600');
  shadowContext.fillStyle = gradient;
  shadowContext.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.Mesh(new THREE.PlaneGeometry(16, 13), new THREE.MeshBasicMaterial({
    map: new THREE.CanvasTexture(shadowCanvas), transparent: true, depthWrite: false, opacity: .45,
  }));
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = -.72;
  scene.add(contactShadow);

  // Camera, rendering and a small tween loop that only runs while something moves.
  const defaultAngle = .64;
  let angle = defaultAngle;
  let elevation = .64;
  let frame = 0;
  let width = 0;
  let height = 0;
  const tweens = [];
  let ticking = false;
  let musicOn = false;

  function render() {
    frame = 0;
    const { clientWidth: w, clientHeight: h } = stage;
    if (!w || !h) return;
    if (w !== width || h !== height) {
      renderer.setSize(w, h, false);
      width = w;
      height = h;
    }
    const aspect = w / h;
    // Keep the whole room in view; on narrow screens it shrinks instead of being cropped.
    const halfHeight = Math.max(6.5, (aspect < .8 ? 7.4 : 8.4) / aspect);
    camera.left = -halfHeight * aspect;
    camera.right = halfHeight * aspect;
    camera.top = halfHeight;
    camera.bottom = -halfHeight;
    camera.position.set(20 * Math.sin(angle), 20 * Math.tan(elevation) + 1.6, 20 * Math.cos(angle));
    camera.lookAt(aspect < .8 ? -.2 : .4, 1.75, -.1);
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
  }
  function redraw() {
    if (!frame && !ticking) frame = requestAnimationFrame(render);
  }
  const ease = t => 1 - (1 - t) ** 3;
  const lerp = (a, b, t) => a + (b - a) * t;
  function animate(duration, step) {
    if (reduceMotion) {
      step(1);
      redraw();
      return;
    }
    tweens.push({ start: performance.now(), duration, step });
    if (!ticking) {
      ticking = true;
      cancelAnimationFrame(frame);
      frame = 0;
      requestAnimationFrame(tick);
    }
  }
  function tick(now) {
    for (let i = tweens.length - 1; i >= 0; i--) {
      const tween = tweens[i];
      const t = Math.min(1, (now - tween.start) / tween.duration);
      tween.step(t);
      if (t >= 1) tweens.splice(i, 1);
    }
    if (musicOn && !reduceMotion) platter.rotation.y -= .06;
    render();
    if (tweens.length || (musicOn && !reduceMotion)) requestAnimationFrame(tick);
    else ticking = false;
  }
  function keepTicking() {
    if (!ticking && !reduceMotion) {
      ticking = true;
      requestAnimationFrame(tick);
    }
  }

  // Object behaviours. Toggles return their new state for aria-pressed.
  const state = { lamp: false, andon: false, garland: true, neon: true, bed: true };
  setLit(lampBulbs, false);
  setLit(andonPaper, false);
  const toggles = {
    shutters() {
      shuttersOpen = !shuttersOpen;
      const from = leftShutter.rotation.y;
      const to = shuttersOpen ? Math.PI * .97 : 0;
      const sunFrom = sun.intensity;
      const sunTo = shuttersOpen ? 2.4 : .35;
      const hemiFrom = hemi.intensity;
      const hemiTo = shuttersOpen ? 1.9 : 1.1;
      animate(800, t => {
        const k = ease(t);
        leftShutter.rotation.y = lerp(from, to, k);
        rightShutter.rotation.y = -lerp(from, to, k);
        sun.intensity = lerp(sunFrom, sunTo, k);
        hemi.intensity = lerp(hemiFrom, hemiTo, k);
      });
      return shuttersOpen;
    },
    lamp() {
      state.lamp = !state.lamp;
      setLit(lampBulbs, state.lamp);
      lampLight.intensity = state.lamp ? 7 : 0;
      redraw();
      return state.lamp;
    },
    andon() {
      state.andon = !state.andon;
      setLit(andonPaper, state.andon);
      andonLight.intensity = state.andon ? 6 : 0;
      redraw();
      return state.andon;
    },
    garland() {
      state.garland = !state.garland;
      setLit(garlandBulbs, state.garland);
      garlandLight.intensity = state.garland ? 6 : 0;
      redraw();
      return state.garland;
    },
    neon() {
      state.neon = !state.neon;
      setLit(neonTubes, state.neon);
      redraw();
      return state.neon;
    },
    bed() {
      state.bed = !state.bed;
      const from = state.bed ? unmadeDuvet : madeDuvet;
      const to = state.bed ? madeDuvet : unmadeDuvet;
      animate(600, t => {
        const k = ease(t);
        duvet.position.x = lerp(from.x, to.x, k);
        duvet.position.z = lerp(from.z, to.z, k);
        duvet.position.y = .42 + Math.sin(Math.PI * t) * .25;
        duvet.rotation.y = lerp(from.ry, to.ry, k);
        duvet.rotation.z = lerp(from.rz, to.rz, k);
        pillowB.rotation.y = state.bed ? lerp(.4, 0, k) : lerp(0, .4, k);
      });
      return state.bed;
    },
    music() {
      musicOn = !musicOn;
      const from = tonearm.rotation.y;
      const to = musicOn ? .45 : 0;
      animate(500, t => { tonearm.rotation.y = lerp(from, to, ease(t)); });
      if (musicOn) keepTicking();
      return musicOn;
    },
  };
  const effects = {
    figure() {
      const base = groups.figure.position.y;
      animate(700, t => {
        groups.figure.position.y = base + Math.sin(Math.PI * t) * .45;
        groups.figure.rotation.y = Math.PI * 2 * ease(t);
      });
    },
    poster() {
      animate(1100, t => { groups.posterSwing.rotation.z = Math.sin(t * 16) * .14 * (1 - t); });
    },
    pad() {
      animate(500, t => {
        groups.pad.rotation.y = Math.sin(t * 60) * .12 * (1 - t);
        groups.pad.position.x = 2.1 + Math.sin(t * 80) * .02 * (1 - t);
      });
    },
    bonsai() {
      animate(900, t => {
        groups.bonsaiLeaves.rotation.z = Math.sin(t * 22) * .1 * (1 - t);
        groups.bonsaiLeaves.rotation.x = Math.sin(t * 17) * .06 * (1 - t);
      });
    },
    vinyls() {
      animate(1000, t => { pulledRecord.position.y = .32 + Math.sin(Math.PI * t) * .45; });
    },
    clock() {
      const { hour, minute } = clockAngles();
      animate(1200, t => {
        const k = ease(t);
        minuteHand.rotation.z = minute - Math.PI * 2 * (1 - k);
        hourHand.rotation.z = hour - Math.PI / 6 * (1 - k);
      });
    },
  };
  setInterval(() => {
    if (!tweens.length) {
      setClock();
      redraw();
    }
  }, 30000);

  // HTML wiring: the nav entries are the source of labels (so translations come from the page).
  const keys = new Map([...room.querySelectorAll('[data-room-object]')].map(el => [el.dataset.roomObject, el]));
  const panels = new Map([...room.querySelectorAll('[data-room-panel]')].map(el => [el.dataset.roomPanel, el]));
  const tip = room.querySelector('[data-room-tip]');
  const hint = room.querySelector('[data-room-hint]');
  let openPanel;
  let returnFocus;

  for (const [key, el] of keys) {
    if (el.tagName === 'BUTTON') {
      el.hidden = false;
      if (toggles[key]) el.setAttribute('aria-pressed', String(key === 'shutters' ? shuttersOpen : Boolean(state[key])));
    }
  }
  room.querySelector('[data-room-copy]')?.removeAttribute('hidden');

  function label(key) {
    return keys.get(key)?.textContent.trim() ?? '';
  }
  function closePanel() {
    if (!openPanel) return;
    openPanel.hidden = true;
    openPanel = undefined;
    room.classList.remove('is-focused');
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    returnFocus?.focus();
    returnFocus = undefined;
  }
  function activate(key, fromKeyboard) {
    hint?.classList.add('is-done');
    const panel = panels.get(key);
    if (panel) {
      if (openPanel && openPanel !== panel) openPanel.hidden = true;
      openPanel = panel;
      panel.hidden = false;
      room.classList.add('is-focused');
      returnFocus = fromKeyboard ? keys.get(key) : undefined;
      panel.focus();
      return;
    }
    closePanel();
    if (toggles[key]) keys.get(key)?.setAttribute('aria-pressed', String(toggles[key]()));
    else effects[key]?.();
  }

  room.addEventListener('click', event => {
    const key = event.target.closest('[data-room-object]');
    if (key) {
      event.preventDefault();
      activate(key.dataset.roomObject, event.detail === 0 || key.matches(':focus-visible'));
      return;
    }
    if (event.target.closest('[data-room-close]')) closePanel();
    const copy = event.target.closest('[data-room-copy]');
    if (copy) {
      navigator.clipboard?.writeText(copy.dataset.roomCopy)
        .then(() => { copy.textContent = copy.dataset.copied; })
        .catch(error => console.warn('Clipboard unavailable', error));
    }
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') closePanel();
  });

  // Pointer: drag rotates the room, a tap or click on an object activates it.
  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const canvas = renderer.domElement;
  let drag;
  let tipTimer;
  function hit(event) {
    const bounds = canvas.getBoundingClientRect();
    pointer.set((event.clientX - bounds.left) / bounds.width * 2 - 1, 1 - (event.clientY - bounds.top) / bounds.height * 2);
    ray.setFromCamera(pointer, camera);
    return ray.intersectObjects(picks, false)[0]?.object.userData.key;
  }
  function showTip(key, event) {
    if (!tip) return;
    if (!key) {
      tip.hidden = true;
      return;
    }
    const bounds = stage.getBoundingClientRect();
    tip.textContent = label(key);
    tip.style.left = event.clientX - bounds.left + 'px';
    tip.style.top = event.clientY - bounds.top + 'px';
    tip.hidden = false;
  }
  canvas.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !event.isPrimary) return;
    drag = { x: event.clientX, y: event.clientY, angle, elevation, moved: false };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', event => {
    if (!event.isPrimary) return;
    if (!drag) {
      if (event.pointerType === 'mouse') {
        const key = hit(event);
        canvas.classList.toggle('is-pointing', Boolean(key));
        showTip(key, event);
      }
      return;
    }
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 6) return;
    drag.moved = true;
    showTip(undefined);
    canvas.classList.add('is-dragging');
    angle = THREE.MathUtils.clamp(drag.angle - dx * .006, .14, 1.14);
    elevation = THREE.MathUtils.clamp(drag.elevation + dy * .0035, .47, .79);
    hint?.classList.add('is-done');
    redraw();
  });
  canvas.addEventListener('pointerup', event => {
    if (!event.isPrimary) return;
    if (drag && !drag.moved) {
      const key = hit(event);
      if (key) {
        activate(key, false);
        if (event.pointerType !== 'mouse' && !panels.has(key)) {
          showTip(key, event);
          clearTimeout(tipTimer);
          tipTimer = setTimeout(() => showTip(undefined), 1400);
        }
      } else {
        closePanel();
      }
    }
    drag = undefined;
    canvas.classList.remove('is-dragging');
  });
  canvas.addEventListener('pointerleave', () => showTip(undefined));
  canvas.addEventListener('lostpointercapture', () => {
    drag = undefined;
    canvas.classList.remove('is-dragging');
  });

  new ResizeObserver(redraw).observe(stage);
  room.classList.add('is-ready');
  render();

  // Without JS the console link opens its panel through :target; keep that working on arrival.
  const initial = [...panels.values()].find(panel => '#' + panel.id === location.hash);
  if (initial) activate(initial.dataset.roomPanel, false);
}
