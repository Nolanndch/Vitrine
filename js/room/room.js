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
  renderer.toneMappingExposure = 1.12;
  stage.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 75);
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const materials = new Map();
  const picks = [];
  const groups = {};
  let target = scene;
  let activeKey;

  // Deterministic random so the room looks the same on every visit.
  let seed = 271;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const pickFrom = list => list[Math.floor(random() * list.length)];
  const spread = (min, max) => min + random() * (max - min);

  function material(color, glow) {
    const key = color + ':' + glow;
    if (!materials.has(key)) {
      materials.set(key, glow
        ? new THREE.MeshBasicMaterial({ color, toneMapped: false })
        : new THREE.MeshStandardMaterial({ color, roughness: .82 }));
    }
    return materials.get(key);
  }

  // Static boxes are gathered and drawn as two instanced meshes (thousands of voxels, two draw calls).
  // Boxes inside interactive objects stay separate meshes so they can be picked and animated.
  const batches = { solid: [], glow: [] };
  const dummy = new THREE.Object3D();
  function box(x, y, z, w, h, d, color, glow = false, rotation) {
    if (target === scene && !activeKey) {
      batches[glow ? 'glow' : 'solid'].push({ x, y, z, w, h, d, color, rotation });
      return undefined;
    }
    const mesh = new THREE.Mesh(geometry, material(color, glow));
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, d);
    if (rotation) mesh.rotation.set(...rotation);
    mesh.castShadow = Math.max(w, h, d) > .08 && !glow;
    mesh.receiveShadow = !glow;
    target.add(mesh);
    if (activeKey) {
      mesh.userData.key = activeKey;
      picks.push(mesh);
    }
    return mesh;
  }
  function flushBatches() {
    const color = new THREE.Color();
    for (const [kind, list] of Object.entries(batches)) {
      if (!list.length) continue;
      const glow = kind === 'glow';
      const mat = glow
        ? new THREE.MeshBasicMaterial({ toneMapped: false })
        : new THREE.MeshStandardMaterial({ roughness: .82 });
      const mesh = new THREE.InstancedMesh(geometry, mat, list.length);
      list.forEach((item, i) => {
        dummy.position.set(item.x, item.y, item.z);
        dummy.scale.set(item.w, item.h, item.d);
        dummy.rotation.set(...(item.rotation || [0, 0, 0]));
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        color.set(item.color);
        // A tiny lightness jitter per voxel gives surfaces a hand-made, photographic grain.
        if (!glow) color.offsetHSL(0, 0, (random() - .5) * .025);
        mesh.setColorAt(i, color);
      });
      mesh.castShadow = !glow;
      mesh.receiveShadow = !glow;
      scene.add(mesh);
    }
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
  // An octagonal voxel cylinder (mugs, pots, cups).
  function cyl(x, y, z, r, h, color, glow) {
    box(x, y, z, r * 2, h, r * 1.2, color, glow);
    box(x, y, z, r * 1.2, h, r * 2, color, glow);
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
  function book(x, y, z, h, thick, depth, color, rotation) {
    box(x, y + h / 2, z, thick, h, depth, color, false, rotation);
    box(x, y + h * .78, z + depth / 2 + .002, thick * .8, h * .06, .004, '#f2e6c8');
  }

  // Daylight: sky fill, a sun shining through the window opening, and a soft front fill.
  const hemi = new THREE.HemisphereLight('#fff8ee', '#c8ad88', 1.75);
  const sun = new THREE.DirectionalLight('#ffe9c8', 2.7);
  sun.position.set(-9, 8.2, 2.2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: .1, far: 40 });
  sun.shadow.normalBias = .03;
  sun.shadow.bias = -.0004;
  const fill = new THREE.DirectionalLight('#f3f6ff', .7);
  fill.position.set(7, 6, 9);
  const bounce = new THREE.DirectionalLight('#ffd9a8', .25);
  bounce.position.set(2, -3, 1);
  scene.add(hemi, sun, fill, bounce);

  // --- Shell: slab, oak floor with grain, walls with wainscot and plaster ---
  box(0, -.54, 0, 10.38, .32, 8.38, '#8f7155');
  box(0, -.30, 0, 10.18, .24, 8.18, '#b89470');
  box(0, -.14, 0, 10, .14, 8, '#a9865f');
  const boards = ['#dcbd93', '#d3b287', '#e2c69f', '#cfab7f', '#d8b88c', '#e6cca6'];
  for (let row = 0; row < 20; row++) {
    for (let col = -1; col < 6; col++) {
      const start = Math.max(-4.99, -5 + col * 2 + (row % 2));
      const end = Math.min(4.99, -3 + col * 2 + (row % 2));
      if (end <= start) continue;
      const z = -3.8 + row * .4;
      const tone = pickFrom(boards);
      box((start + end) / 2, -.036, z, end - start - .02, .085, .383, tone);
      for (let g = 0; g < 2; g++) {
        const len = spread(.4, end - start - .2);
        const gx = spread(start + .1 + len / 2, end - .1 - len / 2);
        box(gx, .0075, z + spread(-.13, .13), len, .004, .012, '#b9946a');
      }
      if (random() < .35) box(spread(start + .2, end - .2), .0078, z + spread(-.1, .1), .05, .004, .04, '#a9845b');
    }
  }

  // Back wall.
  box(0, 2.32, -4.10, 10.22, 4.65, .25, '#efe9e0');
  const wainscot = ['#e3d3bc', '#dccab0', '#e7d8c2'];
  for (let i = 0; i < 33; i++) box(-4.85 + i * .303, .62, -3.96, .295, 1.0, .03, pickFrom(wainscot));
  box(0, 1.15, -3.94, 10, .07, .07, '#cdb796');
  for (let i = 0; i < 30; i++) {
    for (let j = 0; j < 10; j++) box(-4.84 + i * .334, 1.36 + j * .334, -3.968, .33, .33, .012, '#f1ebe2');
  }
  // Left wall built around the window opening so the sun really comes through.
  const windowZ = .2;
  const winZ0 = windowZ - 1.0;
  const winZ1 = windowZ + 1.0;
  const winY0 = 1.95;
  const winY1 = 3.85;
  box(-5.09, winY0 / 2, 0, .25, winY0, 8.22, '#e8e1d6');
  box(-5.09, (winY1 + 4.645) / 2, 0, .25, 4.645 - winY1, 8.22, '#e8e1d6');
  box(-5.09, (winY0 + winY1) / 2, (-4.11 + winZ0) / 2, .25, winY1 - winY0, winZ0 + 4.11, '#e8e1d6');
  box(-5.09, (winY0 + winY1) / 2, (winZ1 + 4.11) / 2, .25, winY1 - winY0, 4.11 - winZ1, '#e8e1d6');
  for (let i = 0; i < 26; i++) {
    const z = -3.84 + i * .303;
    if (z > winZ0 - .2 && z < winZ1 + .2) continue;
    box(-4.95, .62, z, .03, 1.0, .295, pickFrom(wainscot));
  }
  box(-4.94, 1.15, 0, .07, .07, 8, '#cdb796');
  for (let i = 0; i < 24; i++) {
    for (let j = 0; j < 10; j++) {
      const z = -3.84 + i * .334;
      const y = 1.36 + j * .334;
      if (z > winZ0 - .25 && z < winZ1 + .25 && y > winY0 - .25 && y < winY1 + .25) continue;
      box(-4.958, y, z, .012, .33, .33, '#e9e2d7');
    }
  }
  box(0, .07, -3.93, 10, .14, .1, '#cdb796');
  box(-4.93, .07, 0, .1, .14, 8, '#cdb796');
  box(0, 4.66, -4.10, 10.25, .085, .29, '#d8c9b2');
  box(-5.09, 4.66, 0, .29, .085, 8.21, '#d8c9b2');
  box(4.98, 2.33, -4.10, .14, 4.66, .29, '#e3d8c8');
  box(-5.09, 2.33, 3.99, .29, 4.66, .14, '#e3d8c8');

  // Socket, switch and a cable.
  box(-4.72, 1.7, -3.955, .12, .18, .02, '#f7f5f0');
  box(-4.72, 1.72, -3.944, .05, .07, .01, '#e2ded6');
  box(1.62, .34, -3.955, .16, .16, .02, '#f7f5f0');
  for (const x of [1.59, 1.65]) box(x, .34, -3.943, .02, .03, .01, '#5a5650');
  box(1.62, .19, -3.93, .025, .3, .025, '#2f2f33');
  box(1.75, .03, -3.9, .26, .025, .025, '#2f2f33');

  // --- Window: view outside, frame, sill, plants, radiator ---
  const outsideX = -5.28;
  box(outsideX - .14, (winY0 + winY1) / 2, windowZ, .02, 2.2, 2.4, '#a9d6f2', true);
  box(outsideX - .13, winY1 - .25, windowZ, .02, .5, 2.4, '#8fc8ee', true);
  for (const [y, z, w] of [[3.5, -.5, .6], [3.58, -.38, .34], [3.3, .7, .7], [3.38, .82, .36], [2.95, -.05, .4]]) {
    box(outsideX - .12, y, windowZ + z, .02, .1, w, '#ffffff', true);
  }
  for (let i = 0; i < 9; i++) {
    const h = spread(.3, .75);
    box(outsideX - .1, winY0 + h / 2, windowZ - 1.1 + i * .28, .02, h, .26, ['#c9d6e2', '#b7c6d6', '#d4dee8'][i % 3], true);
    for (let k = 0; k < 3; k++) box(outsideX - .09, winY0 + .1 + k * .14, windowZ - 1.15 + i * .28 + spread(0, .14), .01, .05, .04, '#eef4f8', true);
  }
  for (const [z, y, s] of [[-.65, 2.45, .5], [.95, 2.35, .6], [.35, 2.2, .35]]) {
    box(outsideX - .05, y - s * .7, windowZ + z, .02, s * .8, .07, '#7a5a3e', true);
    box(outsideX - .04, y, windowZ + z, .02, s * .7, s, '#7fae63', true);
    box(outsideX - .035, y + s * .15, windowZ + z - s * .15, .02, s * .4, s * .6, '#94c172', true);
    box(outsideX - .045, y - s * .15, windowZ + z + s * .2, .02, s * .35, s * .5, '#6a9a52', true);
  }
  // Frame, mullions and glass reflections.
  for (const z of [-1.0, 0, 1.0]) box(-4.99, 2.9, windowZ + z, .1, 2.0, .07, '#fbfaf7');
  for (const y of [1.93, 2.9, 3.87]) box(-4.99, y, windowZ, .1, .07, 2.07, '#fbfaf7');
  for (const z of [-.75, .25]) box(-4.95, 3.35, windowZ + z, .005, .5, .06, '#ffffff', true, [.6, 0, 0]);
  box(-4.75, 1.86, windowZ, .44, .07, 2.3, '#fbfaf7');
  box(-4.86, 1.8, windowZ, .2, .06, 2.2, '#efebe3');
  cyl(-4.62, 1.97, windowZ - .55, .07, .15, '#c96f4a');
  box(-4.62, 2.1, windowZ - .55, .14, .12, .1, '#6f9c5a');
  box(-4.62, 2.16, windowZ - .52, .06, .1, .14, '#86b36a');
  cyl(-4.62, 1.96, windowZ + .5, .06, .13, '#e9e3d6');
  for (const [dy, dz] of [[.08, 0], [.13, .04], [.1, -.05]]) box(-4.62, 1.96 + dy + .04, windowZ + .5 + dz, .05, .1, .05, '#4f8a4c');
  // Radiator.
  for (let i = 0; i < 14; i++) box(-4.86, .66, windowZ - .65 + i * .1, .1, .7, .06, '#f2f0eb');
  box(-4.86, .3, windowZ, .08, .05, 1.4, '#e6e3dc');
  box(-4.86, 1.02, windowZ, .08, .05, 1.4, '#e6e3dc');
  box(-4.86, .16, windowZ + .72, .04, .3, .04, '#d8d4cc');

  // Light shaft from the window down to the floor (additive, fades with the shutters).
  const sunDir = new THREE.Vector3().copy(sun.position).negate().normalize();
  const shaftCorners = [];
  for (const [y, z] of [[winY0, winZ0], [winY0, winZ1], [winY1, winZ1], [winY1, winZ0]]) {
    const top = new THREE.Vector3(-4.97, y, z);
    const k = (y - .01) / -sunDir.y;
    shaftCorners.push(top, top.clone().addScaledVector(sunDir, k));
  }
  const shaftGeometry = new THREE.BufferGeometry();
  const shaftPositions = [];
  const shaftColors = [];
  const faces = [[0, 2, 4, 6], [1, 3, 5, 7], [0, 1, 3, 2], [2, 3, 5, 4], [4, 5, 7, 6], [6, 7, 1, 0]];
  for (const [a, b, c, d] of faces) {
    for (const index of [a, b, c, a, c, d]) {
      const v = shaftCorners[index];
      shaftPositions.push(v.x, v.y, v.z);
      const strength = index % 2 === 0 ? 1 : .25;
      shaftColors.push(strength, strength * .92, strength * .78);
    }
  }
  shaftGeometry.setAttribute('position', new THREE.Float32BufferAttribute(shaftPositions, 3));
  shaftGeometry.setAttribute('color', new THREE.Float32BufferAttribute(shaftColors, 3));
  const shaftMaterial = new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, opacity: .06, blending: THREE.AdditiveBlending,
    depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
  });
  scene.add(new THREE.Mesh(shaftGeometry, shaftMaterial));
  // Dust specks floating in the beam.
  for (let i = 0; i < 40; i++) {
    const t = random();
    const top = new THREE.Vector3(-4.9, spread(winY0, winY1), spread(winZ0, winZ1));
    const p = top.addScaledVector(sunDir, t * (top.y / -sunDir.y) * .85);
    box(p.x, p.y, p.z, .018, .018, .018, '#fff6dc', true);
  }

  // Shutters fold flat against the wall; closing them darkens the room and stripes the light.
  const shutterColor = ['#cfa678', '#c39a6c'];
  function shutterPanel(dir) {
    for (const y of [1.93, 3.87]) box(0, y, dir * .5, .06, .08, 1.0, '#b88c5e');
    for (const z of [.04, .96]) box(0, 2.9, dir * z, .06, 2.0, .08, '#b88c5e');
    box(0, 2.9, dir * .5, .06, .06, .86, '#b88c5e');
    for (let i = 0; i < 14; i++) box(.01, 2.03 + i * .132, dir * .5, .045, .07, .86, shutterColor[i % 2], [0, 0, -.35]);
    box(.05, 2.9, dir * .9, .03, .1, .03, '#8a6a45');
  }
  let shuttersOpen = true;
  let leftShutter;
  let rightShutter;
  thing('shutters', 0, 0, 0, () => {
    leftShutter = group(-4.74, 0, winZ0, () => shutterPanel(1));
    rightShutter = group(-4.74, 0, winZ1, () => shutterPanel(-1));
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
      if (i % 2 === 0) {
        box(x, y - .025, -3.905, .03, .03, .03, '#5a5246');
        bulb(garlandBulbs, x, y - .065, -3.9, .055, .07, .055, ['#ffe3a3', '#ffd08a', '#fff1c9'][i % 3], '#d9d2c4');
      }
    }
    for (let i = 0; i < 26; i++) {
      const z = -3.7 + i * .29;
      const y = 4.38 - .16 * Math.sin(i / 25 * Math.PI);
      box(-4.93, y, z, .014, .014, .3, '#8a7a66');
      if (i % 2 === 0) {
        box(-4.905, y - .025, z, .03, .03, .03, '#5a5246');
        bulb(garlandBulbs, -4.9, y - .065, z, .055, .07, .055, ['#ffd08a', '#fff1c9', '#ffe3a3'][i % 3], '#d9d2c4');
      }
    }
  });
  const garlandLight = point('#ffd9a0', 6, 9, -1.5, 4.0, -2.4);

  // Air conditioner high on the left wall.
  box(-4.82, 3.85, 3.1, .3, .42, 1.3, '#f7f6f2');
  box(-4.66, 3.72, 3.1, .03, .06, 1.2, '#e1ded7');
  for (let i = 0; i < 3; i++) box(-4.665, 3.95 - i * .05, 3.1, .02, .012, 1.18, '#e9e6df');
  box(-4.67, 3.92, 3.6, .02, .03, .03, '#4fae4a', true);

  // --- Desk corner ---
  box(-3.2, 1.18, -3.35, 2.7, .12, 1.15, '#dcbb8f');
  box(-3.2, 1.1, -2.79, 2.7, .05, .03, '#c6a173');
  for (const x of [-4.45, -1.95]) {
    for (const z of [-3.85, -2.88]) box(x, .56, z, .07, 1.1, .07, '#2f2f33');
  }
  box(-3.2, .25, -3.85, 2.5, .05, .05, '#2f2f33');
  // Drawer unit under the desk.
  box(-2.35, .5, -3.4, .55, .9, .75, '#f2efe8');
  for (const y of [.25, .55, .83]) {
    box(-2.35, y, -3.02, .5, .26, .01, '#e6e1d7');
    box(-2.35, y + .06, -3.01, .16, .025, .02, '#9a9488');
  }
  box(-3.35, 1.243, -3.12, 1.7, .006, .62, '#3a3d44');
  // Cables behind the desk and a power strip.
  box(-3.3, .7, -3.92, .025, 1.1, .025, '#2f2f33');
  box(-3.8, .03, -3.82, .55, .05, .1, '#f2f0eb');
  for (let i = 0; i < 4; i++) box(-4.0 + i * .12, .06, -3.81, .05, .01, .05, '#2f2f33');
  box(-3.56, .06, -3.81, .03, .01, .03, '#e4573d', true);
  // Chair with a cushion and a hoodie on the back.
  box(-3.0, .62, -2.25, .72, .08, .68, '#f4f1ea');
  box(-3.0, .69, -2.27, .6, .06, .56, '#c9d6c1');
  box(-3.0, 1.05, -1.93, .72, .78, .07, '#f4f1ea');
  for (const x of [-3.3, -2.7]) {
    for (const z of [-2.55, -1.95]) box(x, .3, z, .05, .6, .05, '#2f2f33');
  }
  box(-3.0, 1.38, -1.92, .66, .14, .16, '#7d8794');
  box(-3.0, 1.2, -1.86, .62, .34, .04, '#7d8794');
  box(-3.0, 1.18, -2.0, .62, .38, .04, '#727c89');
  for (const x of [-3.28, -2.72]) box(x, .92, -1.85, .12, .4, .05, '#727c89');
  box(-3.0, 1.32, -1.835, .2, .1, .01, '#efe9df');

  thing('laptop', -3.35, 1.24, -3.3, () => {
    box(0, .03, 0, .98, .05, .66, '#c9ccd2');
    for (let j = 0; j < 5; j++) {
      for (let i = 0; i < 12; i++) box(-.4 + i * .072, .062, -.22 + j * .062, .058, .012, .05, '#3a3d44');
    }
    box(0, .062, .22, .32, .01, .15, '#b9bcc3');
    box(.42, .062, .26, .03, .01, .03, '#9fe08a', true);
    group(0, .05, -.32, g => {
      g.rotation.x = -.22;
      box(0, .33, 0, .98, .66, .04, '#c9ccd2');
      box(0, .34, .022, .9, .58, .01, '#20283a', true);
      box(0, .6, .03, .9, .04, .01, '#d9d6cf', true);
      for (const x of [-.42, -.39, -.36]) box(x, .6, .034, .015, .015, .005, '#e4573d', true);
      box(0, .54, .03, .88, .06, .01, '#f6f4ef', true);
      box(-.18, .38, .03, .48, .26, .01, '#e8b48a', true);
      box(-.24, .42, .034, .16, .12, .005, '#c98b5e', true);
      box(.25, .44, .03, .28, .05, .01, '#f6f4ef', true);
      box(.25, .38, .03, .22, .03, .01, '#9fb7e8', true);
      box(.22, .29, .03, .16, .06, .01, '#e4573d', true);
      for (let i = 0; i < 3; i++) box(-.28 + i * .28, .14, .03, .22, .12, .01, ['#c7d6c1', '#f1d7b6', '#c9cfe6'][i], true);
    });
  });

  const lampBulbs = [];
  thing('lamp', -4.2, 1.24, -3.55, () => {
    box(0, .03, 0, .28, .05, .28, '#2f2f33');
    box(0, .32, 0, .04, .58, .04, '#2f2f33');
    box(0, .6, 0, .07, .07, .07, '#4a4a50');
    group(0, .6, 0, g => {
      g.rotation.z = -.5;
      box(.22, 0, 0, .46, .04, .04, '#2f2f33');
      box(.46, -.06, 0, .2, .14, .2, '#2f2f33');
      bulb(lampBulbs, .46, -.15, 0, .13, .03, .13, '#fff1cf', '#e8e2d4');
    });
  });
  const lampLight = point('#ffcf8f', 0, 4.5, -3.9, 1.6, -3.4);

  thing('phone', -2.45, 1.25, -2.98, () => {
    box(0, .02, 0, .22, .03, .42, '#1f2024');
    box(0, .038, 0, .19, .005, .37, '#7fa7e3', true);
    box(0, .04, -.1, .12, .005, .07, '#ffffff', true);
    for (let i = 0; i < 3; i++) box(-.05 + i * .05, .04, .08, .035, .005, .035, ['#4fae4a', '#e3c23a', '#d8452f'][i], true);
  });

  thing('bonsai', -2.2, 1.24, -3.65, () => {
    box(0, .07, 0, .42, .13, .28, '#3d4a5c');
    box(0, .145, 0, .36, .02, .22, '#5b4636');
    for (let i = 0; i < 4; i++) box(spread(-.12, .12), .16, spread(-.07, .07), .03, .02, .03, '#9a9488');
    box(-.02, .26, 0, .05, .22, .05, '#6b4a32');
    box(.06, .38, 0, .14, .04, .04, '#6b4a32');
    box(-.08, .33, 0, .1, .035, .035, '#6b4a32');
    groups.bonsaiLeaves = group(0, .4, 0, () => {
      box(-.1, .06, 0, .26, .12, .22, '#5d8a4e');
      box(.14, .1, .02, .2, .1, .18, '#6f9c5a');
      box(.02, .17, -.02, .18, .09, .16, '#7fae63');
      box(-.16, -.04, .03, .12, .07, .12, '#6f9c5a');
      box(.07, .22, .02, .08, .05, .08, '#8fbd70');
    });
  });

  // Desk props: mouse, mug, notebook, pencil cup, sticky notes, headphones.
  box(-2.78, 1.262, -2.98, .1, .035, .15, '#e9e7e2');
  box(-2.78, 1.282, -3.02, .02, .008, .04, '#c9c6bf');
  cyl(-4.32, 1.31, -2.98, .07, .14, '#f4f1ea');
  box(-4.32, 1.375, -2.98, .12, .005, .08, '#5a3a24');
  box(-4.32, 1.375, -2.98, .08, .005, .12, '#5a3a24');
  box(-4.22, 1.31, -2.98, .04, .08, .025, '#f4f1ea');
  box(-3.93, 1.255, -2.97, .3, .02, .22, '#2f4f7d', false, [0, .2, 0]);
  box(-3.93, 1.268, -2.97, .27, .006, .19, '#f6f1e6', false, [0, .2, 0]);
  box(-3.9, 1.275, -2.97, .2, .01, .012, '#1f2024', false, [0, -.4, 0]);
  cyl(-2.6, 1.32, -3.75, .07, .16, '#d8452f');
  for (const [dx, dz, c, h] of [[-.02, .01, '#e3c23a', .2], [.02, -.02, '#2f4f7d', .24], [.01, .03, '#4fae4a', .18]]) {
    box(-2.6 + dx, 1.32 + h / 2, -3.75 + dz, .02, h, .02, c);
  }
  for (const [x, y, c, r] of [[-4.35, 1.55, '#fff3a6', .08], [-4.1, 1.62, '#ffd0d6', -.06], [-1.95, 1.75, '#c9e8f0', .05]]) {
    box(x, y, -3.952, .2, .2, .01, c, false, [0, 0, r]);
  }
  box(-1.86, 1.12, -3.1, .04, .04, .1, '#2f2f33');
  box(-1.8, 1.02, -3.1, .04, .22, .04, '#1f2024');
  box(-1.8, .9, -3.22, .06, .14, .1, '#1f2024');
  box(-1.8, .9, -2.98, .06, .14, .1, '#1f2024');
  box(-1.8, 1.0, -3.1, .05, .04, .26, '#1f2024');

  // Shelf above the desk.
  box(-3.2, 2.85, -3.73, 2.4, .08, .45, '#dcbb8f');
  for (const x of [-4.2, -2.2]) box(x, 2.74, -3.88, .05, .16, .14, '#2f2f33');
  const spines = ['#c4553f', '#2f4f7d', '#e6c26a', '#5f7f63', '#efe9df', '#1f2024', '#a35d8a', '#d8a06a'];
  for (let i = 0; i < 7; i++) {
    const h = .3 + random() * .2;
    book(-2.8 + i * .085, 2.89, -3.75, h, .075, .3, spines[i]);
  }
  book(-2.16, 2.89, -3.75, .4, .07, .3, '#3d4a5c', [0, 0, -.25]);
  box(-4.25, 2.96, -3.72, .12, .14, .1, '#c4302b');
  box(-4.25, 2.98, -3.665, .08, .07, .01, '#f6e7cf');
  box(-4.27, 2.99, -3.66, .015, .015, .01, '#1f2024');
  box(-3.45, 2.96, -3.72, .14, .14, .12, '#f7f4ee');
  box(-3.45, 3.07, -3.72, .12, .1, .1, '#f7f4ee');
  box(-3.4, 3.15, -3.72, .03, .06, .04, '#f7f4ee');
  box(-3.45, 3.01, -3.655, .12, .02, .01, '#d8452f');
  box(-3.45, 2.99, -3.65, .025, .025, .01, '#e3c23a');
  cyl(-3.15, 2.94, -3.72, .06, .1, '#e9e3d6');
  for (const dz of [-.03, .03]) box(-3.15, 3.02, -3.72 + dz, .07, .06, .04, '#7fae63');

  thing('figure', -3.85, 2.89, -3.7, () => {
    box(0, .03, 0, .32, .05, .32, '#1f2024');
    box(-.05, .14, 0, .07, .18, .08, '#e58a2e');
    box(.05, .14, 0, .07, .18, .08, '#e58a2e');
    box(-.05, .055, .01, .08, .04, .1, '#2f55a4');
    box(.05, .055, .01, .08, .04, .1, '#2f55a4');
    box(0, .26, 0, .18, .05, .1, '#2f55a4');
    box(0, .36, 0, .2, .16, .12, '#e58a2e');
    box(0, .4, .055, .08, .08, .02, '#2f55a4');
    box(-.15, .37, 0, .08, .14, .07, '#f2c9a0');
    box(.15, .37, 0, .08, .14, .07, '#f2c9a0');
    box(-.15, .3, 0, .085, .04, .075, '#2f55a4');
    box(.15, .3, 0, .085, .04, .075, '#2f55a4');
    box(0, .5, 0, .14, .14, .13, '#f2c9a0');
    box(-.03, .51, .066, .02, .025, .01, '#1f2024');
    box(.03, .51, .066, .02, .025, .01, '#1f2024');
    box(0, .6, 0, .2, .08, .16, '#1f2024');
    box(-.08, .66, 0, .07, .1, .1, '#1f2024');
    box(.07, .68, -.02, .07, .12, .1, '#1f2024');
    box(0, .7, -.03, .06, .1, .08, '#1f2024');
    box(-.12, .6, -.02, .06, .08, .08, '#1f2024');
  });

  thing('photo', -3.3, 3.75, -3.95, () => {
    box(0, 0, 0, .62, .76, .05, '#1f2024');
    box(0, 0, .03, .52, .66, .01, '#f3eee6');
    box(0, -.03, .04, .44, .52, .01, '#a9c4d8');
    box(0, -.2, .042, .44, .18, .01, '#c9d9b8');
    box(0, .06, .05, .16, .18, .01, '#e6bf9c');
    box(0, .15, .055, .18, .06, .01, '#2a2422');
    box(-.03, .07, .055, .02, .02, .01, '#2a2422');
    box(.03, .07, .055, .02, .02, .01, '#2a2422');
    box(0, -.17, .05, .3, .2, .01, '#2f4f7d');
  });

  // Japanese "拓" poster for Takuzo, drawn as voxel strokes.
  thing('poster', -.6, 3.75, -3.94, () => {
    group(0, 0, 0, inner => {
      groups.posterSwing = inner;
      box(0, -.7, 0, 1.02, 1.42, .04, '#f7f3ea');
      box(0, -.38, .025, .62, .62, .01, '#d8452f');
      const ink = '#1d1d1f';
      for (const [x, y, w, h] of [
        [-.2, -.38, .05, .42], [-.2, -.25, .2, .05], [-.24, -.5, .14, .05],
        [.08, -.21, .3, .05], [.02, -.33, .05, .2], [.1, -.45, .22, .05], [.12, -.55, .05, .17], [.14, -.62, .2, .04],
      ]) box(x, y, .035, w, h, .012, ink);
      box(.3, -1.25, .03, .1, .1, .01, '#d8452f');
      for (let i = 0; i < 4; i++) box(-.05, -1.04 - i * .065, .025, .72 - i * .16, .02, .01, '#8a847a');
    });
    box(0, 0, .02, .05, .05, .03, '#8a847a');
  });

  const neonTubes = [];
  thing('neon', .85, 3.05, -3.95, () => {
    box(0, 0, 0, 1.12, 1.52, .03, '#d9d6cf');
    box(0, 0, .02, 1.06, 1.46, .02, '#141428');
    box(0, -.45, .035, .96, .5, .01, '#1f1640');
    for (let i = 0; i < 5; i++) bulb(neonTubes, 0, -.25 - i * .1, .042, .96, .012, .01, '#ff4fb8', '#3a2b52');
    for (let i = 0; i < 6; i++) bulb(neonTubes, -.4 + i * .16, -.45, .043, .012, .5, .01, '#40e0ff', '#2b3a52');
    bulb(neonTubes, 0, .02, .042, .4, .4, .01, '#ff8a3d', '#4a3040');
    for (const [x, h] of [[-.36, .36], [-.24, .52], [-.1, .3], [.2, .46], [.34, .26]]) {
      box(x, -.2 + h / 2, .046, .1, h, .01, '#0b0b18');
      for (let k = 0; k < 3; k++) box(x + spread(-.03, .03), -.15 + k * .1, .052, .02, .02, .005, '#ffd36b', true);
    }
    bulb(neonTubes, 0, .52, .043, .7, .1, .01, '#ff4fb8', '#3a2b52');
  });

  // Calendar and a small framed print between the posters and the clock.
  box(2.05, 3.52, -3.955, .5, .68, .02, '#f7f5f0');
  box(2.05, 3.78, -3.943, .5, .16, .01, '#d8452f');
  for (let j = 0; j < 4; j++) {
    for (let i = 0; i < 5; i++) box(1.87 + i * .09, 3.62 - j * .09, -3.942, .06, .05, .005, i === 3 && j === 1 ? '#d8452f' : '#cfc9bd');
  }
  box(3.05, 3.62, -3.955, .5, .5, .03, '#dcbb8f');
  box(3.05, 3.62, -3.937, .4, .4, .01, '#f4efe6');
  box(3.05, 3.58, -3.93, .26, .14, .01, '#7fae63');
  box(3.1, 3.72, -3.93, .08, .08, .01, '#e8b48a');

  // Clock showing the visitor's local time.
  let hourHand;
  let minuteHand;
  thing('clock', 4.15, 3.75, -3.94, () => {
    box(0, 0, 0, .72, .72, .05, '#1f2024');
    box(0, 0, .03, .62, .62, .01, '#fbfaf7');
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2;
      box(Math.sin(a) * .25, Math.cos(a) * .25, .04, i % 3 ? .025 : .045, i % 3 ? .025 : .06, .01, '#1f2024', false, [0, 0, -a]);
    }
    box(0, 0, .05, .04, .04, .01, '#1f2024');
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

  // Monstera below the posters, with split leaves.
  const leaf = ['#4f8a4c', '#5f9a55', '#6fae5f', '#47804a'];
  cyl(-1.0, .24, -3.4, .26, .46, '#f4f1ea');
  box(-1.0, .48, -3.4, .46, .03, .46, '#5b4636');
  for (const [x, y, z, w, ry] of [[0, .95, 0, .5, .2], [-.28, 1.22, .12, .44, -.5], [.28, 1.38, -.05, .46, .7], [.05, 1.68, .05, .4, .1],
    [-.22, .78, .27, .36, -1.0], [.32, .98, .22, .34, 1.1], [-.1, 1.5, -.2, .38, -.2]]) {
    box(-1.0 + x, y, -3.4 + z, w, .05, w * .8, pickFrom(leaf), false, [spread(-.25, .25), ry, spread(-.2, .2)]);
    box(-1.0 + x, y + .03, -3.4 + z, w * .9, .02, .02, '#3f6e3c', false, [0, ry, 0]);
  }
  for (const [x, z, h] of [[0, 0, .9], [-.18, .08, 1.0], [.2, -.03, 1.1], [.04, .04, 1.3]]) box(-1.0 + x, .5 + h / 2, -3.4 + z, .035, h, .035, '#4a6b3c');

  // Trash bin and backpack.
  cyl(-1.55, .2, -2.55, .17, .4, '#d9d4cb');
  box(-1.55, .38, -2.55, .2, .05, .16, '#f2efe8');
  box(-4.55, .32, -2.35, .26, .6, .46, '#2f4f7d');
  box(-4.4, .25, -2.35, .08, .3, .34, '#294572');
  box(-4.55, .64, -2.35, .2, .06, .3, '#294572');
  box(-4.4, .4, -2.35, .02, .02, .24, '#e3c23a');

  // --- TV wall ---
  box(3.15, .38, -3.45, 2.6, .62, .9, '#efe9df');
  box(3.15, .71, -3.45, 2.66, .05, .94, '#dcbb8f');
  for (const x of [2.5, 3.8]) box(x, .38, -2.995, 1.2, .5, .02, '#e6dfd3');
  for (const x of [2.5, 3.8]) box(x, .45, -2.98, .2, .03, .02, '#b8a88f');
  box(3.15, .38, -2.99, .03, .5, .02, '#d6cdbf');
  for (const x of [1.95, 4.35]) box(x, .04, -3.45, .08, .08, .8, '#2f2f33');
  box(3.05, .78, -3.28, 1.2, .08, .15, '#26272b');
  for (let i = 0; i < 16; i++) box(2.5 + i * .073, .78, -3.203, .03, .04, .005, '#3a3d44');
  for (let i = 0; i < 4; i++) box(3.85, .775 + i * .025, -3.15, .3, .022, .2, ['#107c10', '#2f4f7d', '#d8452f', '#1f2024'][i], false, [0, i * .08, 0]);
  box(1.75, .03, -3.9, .3, .02, .02, '#2f2f33');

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
      [2.2, 1.4, .06, .1, '#f6d7b0'], [2.2, 1.47, .07, .05, '#6b4a32'],
      [2.15, 2.15, .3, .04, '#ffffff'], [2.2, 2.1, .15, .03, '#e3c23a'],
    ]) box(x, y, -3.54, w, h, .01, c, true);
    box(3.05, 1.15, -3.555, .1, .02, .01, '#d9d6cf');
    box(4.3, 1.04, -3.5, .24, .6, .3, '#f4f3f0');
    box(4.3, 1.3, -3.345, .16, .03, .01, '#1f2024');
    box(4.36, .86, -3.345, .03, .03, .01, '#eaeaea', true);
    box(4.42, 1.04, -3.5, .005, .4, .2, '#dcdad5');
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
    box(-.16, .05, -.11, .1, .03, .03, '#2a62c4');
    box(.16, .05, -.11, .1, .03, .03, '#2a62c4');
  });

  // --- Left wall: cork board, cabinet with the turntable, record crate, guitar ---
  thing('board', -4.93, 2.6, 3.15, () => {
    box(0, 0, 0, .06, 1.0, 1.36, '#8a6a45');
    box(.035, 0, 0, .02, .88, 1.24, '#c99c64');
    for (let i = 0; i < 30; i++) box(.047, spread(-.42, .42), spread(-.6, .6), .004, .03, .03, '#b58a55');
    for (const [y, z, c, r] of [[.22, -.36, '#fff3a6', .1], [.2, .1, '#ffd0d6', -.08], [-.16, -.25, '#c9e8f0', .06], [-.1, .32, '#d7f0c4', -.1], [.26, .44, '#ffffff', 0]]) {
      box(.05, y, z, .01, .3, .3, c, false, [r, 0, 0]);
      box(.058, y + .03, z, .005, .02, .2, '#b9b2a4', false, [r, 0, 0]);
      box(.058, y - .03, z, .005, .02, .16, '#b9b2a4', false, [r, 0, 0]);
      box(.06, y + .12, z, .015, .035, .035, '#d8452f');
    }
    box(.05, -.32, .02, .01, .2, .36, '#2f4f7d');
    box(.056, -.32, .02, .005, .1, .26, '#e3c23a');
  });
  box(-4.55, .38, 3.1, .74, .66, 1.5, '#d6b086');
  box(-4.55, .73, 3.1, .78, .05, 1.54, '#c49a6c');
  box(-4.17, .38, 3.1, .02, .5, 1.36, '#c49a6c');
  box(-4.16, .38, 3.1, .02, .5, .02, '#a8825a');
  for (const z of [2.75, 3.45]) box(-4.155, .55, z, .02, .03, .14, '#8a6a45');
  box(-4.55, 1.08, 3.62, .5, .66, .44, '#1f2024');
  box(-4.29, 1.14, 3.62, .01, .22, .22, '#3a3d44');
  box(-4.285, 1.14, 3.62, .01, .08, .08, '#1f2024');
  box(-4.29, .88, 3.62, .01, .14, .14, '#3a3d44');
  box(-4.29, 1.36, 3.62, .01, .02, .02, '#4fae4a', true);

  let platter;
  let tonearm;
  thing('music', -4.55, .76, 2.9, () => {
    box(0, .06, 0, .64, .1, .74, '#c49a6c');
    box(.29, .06, .3, .02, .02, .04, '#d9d6cf');
    box(.29, .06, .22, .02, .02, .04, '#d9d6cf');
    platter = group(-.02, .13, -.05, () => {
      box(0, 0, 0, .5, .03, .5, '#1f2024');
      for (const s of [.42, .32]) box(0, .016, 0, s, .004, s, '#2a2b30');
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
      const sleeve = group(-.21 + i * .07, .32, 0, () => {
        box(0, 0, 0, .05, .52, .44, sleeves[i]);
        box(.026, .05, .02, .002, .18, .18, sleeves[(i + 3) % sleeves.length]);
      });
      if (i === 2) pulledRecord = sleeve;
    }
  });

  // Guitar on a stand.
  box(-3.7, .04, 3.55, .3, .04, .3, '#2f2f33');
  box(-3.7, .3, 3.45, .04, .55, .04, '#2f2f33');
  box(-3.7, .32, 3.58, .42, .44, .1, '#c98b5e', false, [-.18, 0, 0]);
  box(-3.7, .62, 3.53, .34, .3, .1, '#c98b5e', false, [-.18, 0, 0]);
  box(-3.7, .4, 3.64, .12, .12, .02, '#3a2a20', false, [-.18, 0, 0]);
  box(-3.7, .24, 3.63, .2, .03, .02, '#3a2a20', false, [-.18, 0, 0]);
  box(-3.7, 1.08, 3.44, .06, .7, .05, '#6b4a32', false, [-.18, 0, 0]);
  box(-3.7, 1.47, 3.37, .1, .16, .05, '#3a2a20', false, [-.18, 0, 0]);

  // --- Floor: rug with fringe, low table with tea, cushions ---
  for (let row = -6; row <= 6; row++) {
    const half = Math.sqrt(Math.max(0, 6.5 * 6.5 - row * row));
    const cells = Math.round(half);
    for (let col = -cells; col < cells; col++) {
      const ring = Math.hypot(row, col + .5);
      const c = ring > 5.6 ? '#bfb8ac' : ring > 4.6 ? '#ded9d0' : ring > 4.1 ? '#b8a68a' : '#d9d4cb';
      box(-.6 + (col + .5) * .25, .02, 1.1 + row * .25, .25, .04, .25, c);
    }
  }
  box(-.6, .32, 1.0, 1.25, .06, .9, '#7a5a3e');
  box(-.6, .29, 1.0, 1.15, .03, .8, '#6b4e35');
  for (const [x, z] of [[-1.15, .6], [-.05, .6], [-1.15, 1.4], [-.05, 1.4]]) box(x, .15, z, .08, .28, .08, '#6b4e35');
  // Tea set, open manga and a white controller on the table.
  cyl(-.95, .43, .85, .11, .16, '#3d4a5c');
  box(-.95, .53, .85, .08, .04, .08, '#3d4a5c');
  box(-.81, .45, .85, .1, .03, .03, '#3d4a5c', false, [0, 0, .5]);
  box(-.95, .56, .85, .24, .02, .02, '#8a6a45');
  for (const [x, z] of [[-.7, .72], [-.62, 1.05]]) {
    cyl(x, .39, z, .05, .08, '#f4f1ea');
    box(x, .43, z, .06, .005, .06, '#a8b86a');
  }
  box(-.35, .36, 1.15, .26, .02, .34, '#f6f1e6', false, [0, .3, .04]);
  box(-.2, .36, 1.2, .26, .02, .34, '#f6f1e6', false, [0, .3, -.04]);
  for (let i = 0; i < 4; i++) box(-.35 + spread(-.06, .06), .372, 1.1 + i * .06, .14, .004, .02, '#5a5650', false, [0, .3, 0]);
  box(-.2, .372, 1.22, .16, .004, .12, '#2f2f33', false, [0, .3, 0]);
  box(-.95, .37, 1.3, .3, .05, .16, '#f4f3f0', false, [0, -.4, 0]);
  box(-.95, .4, 1.3, .06, .02, .06, '#2f2f33', false, [0, -.4, 0]);
  box(-.6, .1, 2.25, .9, .12, .9, '#b5483a');
  box(-.6, .17, 2.25, .1, .03, .1, '#8f3428');
  box(-1.85, .1, .95, .8, .12, .8, '#3d4a5c', false, [0, .25, 0]);
  box(-1.85, .17, .95, .09, .03, .09, '#2f3a4a', false, [0, .25, 0]);

  // --- Futon bed on a tatami base ---
  let duvet;
  let pillowB;
  thing('bed', 2.75, 0, 2.3, () => {
    box(0, .07, 0, 2.5, .14, 3.1, '#d6c795');
    box(0, .07, 0, 2.54, .1, 3.14, '#2f4a3a');
    for (let i = 0; i < 2; i++) box(0, .142, -.78 + i * 1.55, 2.48, .01, .02, '#b8a874');
    for (let i = 0; i < 18; i++) box(spread(-1.2, 1.2), .142, spread(-1.5, 1.5), .3, .004, .01, '#c4b583');
    box(0, .26, 0, 2.24, .24, 2.86, '#f6f3ec');
    box(0, .26, 1.43, 2.2, .2, .01, '#e9e4da');
    box(-.5, .45, -1.12, .9, .16, .5, '#ebe7df');
    box(-.5, .53, -1.12, .7, .03, .36, '#f4f1ea');
    pillowB = group(.5, .45, -1.12, () => {
      box(0, 0, 0, .9, .16, .5, '#34488a');
      box(0, .08, 0, .7, .03, .36, '#3d529a');
    });
    duvet = group(0, .42, .35, () => {
      box(0, 0, 0, 2.3, .1, 2.0, '#2c3e78');
      box(0, .01, -.92, 2.32, .1, .2, '#f6f3ec');
      for (let i = 0; i < 3; i++) box(0, .055, -.4 + i * .5, 2.3, .01, .03, '#25356a');
      for (const [x, z, w, d] of [[-.6, -.2, .5, .3], [.3, .3, .6, .25], [.7, -.5, .3, .4], [-.2, .6, .4, .2]]) {
        box(x, .06, z, w, .03, d, '#34488a');
      }
      box(-1.16, -.08, 0, .04, .18, 1.9, '#2c3e78');
      box(1.16, -.08, 0, .04, .18, 1.9, '#2c3e78');
      box(0, .1, .82, 1.9, .08, .34, '#e6d6b8');
      box(0, .15, .82, 1.88, .02, .3, '#d9c8a8');
      box(.55, .14, -.1, .36, .03, .26, '#d8452f', false, [0, .5, 0]);
    });
    group(-.65, .62, -.6, () => {
      box(0, .1, 0, .24, .22, .18, '#c99c6a');
      box(0, .29, 0, .2, .18, .16, '#c99c6a');
      for (const x of [-.08, .08]) box(x, .39, 0, .07, .07, .06, '#b88a58');
      box(0, .28, .085, .08, .06, .01, '#e8c9a2');
      for (const x of [-.05, .05]) box(x, .31, .085, .025, .025, .01, '#1f2024');
      for (const x of [-.15, .15]) box(x, .12, .02, .07, .14, .08, '#c99c6a');
    });
  });
  const madeDuvet = { x: 0, z: .35, ry: 0, rz: 0 };
  const unmadeDuvet = { x: .45, z: .75, ry: .32, rz: -.06 };

  // Slippers and a laundry basket.
  for (const [x, z] of [[1.08, 3.15], [1.25, 3.3]]) {
    box(x, .04, z, .14, .06, .3, '#e6d6b8', false, [0, .25, 0]);
    box(x, .075, z - .03, .12, .02, .16, '#c9b58f', false, [0, .25, 0]);
  }
  box(4.5, .25, 3.5, .5, .5, .5, '#d8c9a8');
  for (let i = 0; i < 5; i++) {
    box(4.3 + i * .1, .25, 3.751, .03, .48, .005, '#c4b38f');
    box(4.249, .25, 3.3 + i * .1, .005, .48, .03, '#c4b38f');
  }
  box(4.5, .49, 3.5, .52, .04, .52, '#c4b38f');
  box(4.45, .54, 3.48, .36, .1, .3, '#7d8794', false, [.2, .3, 0]);
  box(4.55, .56, 3.55, .3, .08, .24, '#efe9df', false, [-.15, -.2, .1]);

  // Andon lantern next to the bed.
  const andonPaper = [];
  thing('andon', 4.45, 0, .3, () => {
    for (const [x, z] of [[-.22, -.22], [.22, -.22], [-.22, .22], [.22, .22]]) box(x, .55, z, .06, 1.1, .06, '#3b2a20');
    for (const y of [.12, 1.08]) box(0, y, 0, .5, .05, .5, '#3b2a20');
    bulb(andonPaper, 0, .62, 0, .4, .86, .4, '#ffe6b8', '#f3ead8');
    for (const y of [.4, .84]) box(0, y, 0, .48, .03, .48, '#3b2a20');
    for (const y of [.62]) box(0, y, 0, .42, .015, .42, '#3b2a20');
  });
  const andonLight = point('#ffcf8a', 0, 5, 4.2, .9, .4);

  flushBatches();

  // Soft gradients: contact shadow under the diorama and ambient occlusion along wall corners.
  function gradientTexture(stops, linear) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const context = canvas.getContext('2d');
    const gradient = linear
      ? context.createLinearGradient(0, 0, 0, 128)
      : context.createRadialGradient(64, 64, 10, 64, 64, 62);
    for (const [at, color] of stops) gradient.addColorStop(at, color);
    context.fillStyle = gradient;
    context.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(canvas);
  }
  const contactShadow = new THREE.Mesh(new THREE.PlaneGeometry(16, 13), new THREE.MeshBasicMaterial({
    map: gradientTexture([[0, '#6b5a46'], [.55, '#6b5a4680'], [1, '#6b5a4600']]), transparent: true, depthWrite: false, opacity: .45,
  }));
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = -.72;
  scene.add(contactShadow);
  const aoMaterial = new THREE.MeshBasicMaterial({
    map: gradientTexture([[0, '#3b2c1c'], [1, '#3b2c1c00']], true), transparent: true, depthWrite: false, opacity: .28,
  });
  function aoStrip(width, height, position, rotation) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), aoMaterial);
    mesh.position.set(...position);
    mesh.rotation.set(...rotation);
    scene.add(mesh);
  }
  aoStrip(10, .5, [0, .012, -3.63], [-Math.PI / 2, 0, 0]);
  aoStrip(8, .5, [-4.63, .012, 0], [-Math.PI / 2, 0, -Math.PI / 2]);
  aoStrip(10, .35, [0, .17, -3.875], [0, 0, Math.PI]);
  aoStrip(8, .35, [-4.875, .17, 0], [0, Math.PI / 2, Math.PI]);
  aoStrip(4.6, .4, [-4.76, 2.32, -3.95], [0, 0, Math.PI / 2]);

  // --- Camera, rendering and a small tween loop that only runs while something moves ---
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
      const start = { sun: sun.intensity, hemi: hemi.intensity, shaft: shaftMaterial.opacity };
      const end = shuttersOpen ? { sun: 2.7, hemi: 1.75, shaft: .06 } : { sun: 1.1, hemi: 1.05, shaft: .015 };
      animate(800, t => {
        const k = ease(t);
        leftShutter.rotation.y = lerp(from, to, k);
        rightShutter.rotation.y = -lerp(from, to, k);
        sun.intensity = lerp(start.sun, end.sun, k);
        hemi.intensity = lerp(start.hemi, end.hemi, k);
        shaftMaterial.opacity = lerp(start.shaft, end.shaft, k);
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
