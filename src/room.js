// Chambre interactive de l'accueil : scène Three.js isométrique, construite en code (aucun modèle à charger).
// Le HTML reste la source des liens et des libellés : sans WebGL, la page garde une liste de liens classique.
import {
  WebGLRenderer, Scene, OrthographicCamera, Vector2, Vector3, Raycaster, Group, Mesh, Points, Color,
  BoxGeometry, CylinderGeometry, SphereGeometry, PlaneGeometry, ConeGeometry, IcosahedronGeometry, TorusGeometry, BufferGeometry, Float32BufferAttribute,
  MeshStandardMaterial, MeshBasicMaterial, PointsMaterial, CanvasTexture, SRGBColorSpace, RepeatWrapping,
  HemisphereLight, DirectionalLight, PointLight, SpotLight, ACESFilmicToneMapping, PCFSoftShadowMap, DoubleSide, MathUtils,
} from 'three';

const root = document.querySelector('[data-room]');
if (root && supportsWebGL()) {
  try { init(root); } catch (error) { console.error(error); root.classList.remove('is-ready'); }
}

function supportsWebGL() {
  try {
    const canvas = document.createElement('canvas');
    return !!(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch { return false; }
}

function init(root) {
  const stage = root.querySelector('[data-room-stage]');
  const tip = root.querySelector('[data-room-tip]');
  const hint = root.querySelector('[data-room-hint]');
  const keys = new Map([...root.querySelectorAll('[data-room-object]')].map(el => [el.dataset.roomObject, el]));
  const panels = new Map([...root.querySelectorAll('[data-room-panel]')].map(el => [el.dataset.roomPanel, el]));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const coarse = matchMedia('(pointer: coarse)').matches;
  const label = id => keys.get(id)?.textContent.trim() ?? '';

  // ---------- Rendu ----------
  const renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, coarse ? 1.75 : 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.domElement.setAttribute('aria-hidden', 'true');
  stage.prepend(renderer.domElement);

  const scene = new Scene();
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 80);
  // fx / fy : position du point visé à l'écran (0 = centre, 0.3 = 65 % vers la droite / le bas).
  const HOME = { target: new Vector3(0, 1.05, 0), zoom: 1, fx: 0, fy: 0 };
  const view = { target: HOME.target.clone(), zoom: 1, fx: 0, fy: 0 };
  const goal = { target: HOME.target.clone(), zoom: 1, fx: 0, fy: 0 };
  let frustum = { w: 1, h: 1 }, wide = true;
  const parallax = new Vector2();

  // ---------- Matériaux & helpers ----------
  const mat = (color, extra = {}) => new MeshStandardMaterial({ color, roughness: 0.82, metalness: 0, ...extra });
  const M = {
    wall: mat('#f3efe8'), skirting: mat('#d9d2c6'), oak: mat('#cfae85', { roughness: 0.7 }), walnut: mat('#6b4a33', { roughness: 0.6 }),
    black: mat('#1d1d1f', { roughness: 0.5 }), white: mat('#f7f6f3'), alu: mat('#c9ccd0', { roughness: 0.32, metalness: 0.65 }),
    linen: mat('#f2efe9'), indigo: mat('#46557a'), cork: mat('#c79a68'), green: mat('#6f8f5a', { flatShading: true }),
    pot: mat('#3d4655'), glass: new MeshStandardMaterial({ color: '#dfeefa', transparent: true, opacity: 0.12, roughness: 0.05 }),
  };

  function add(mesh, parent = scene, { cast = true, receive = true } = {}) {
    mesh.castShadow = cast; mesh.receiveShadow = receive; parent.add(mesh); return mesh;
  }
  function box(w, h, d, material, x, y, z, parent, opts) {
    const mesh = new Mesh(new BoxGeometry(w, h, d), material); mesh.position.set(x, y, z); return add(mesh, parent, opts);
  }
  function cyl(rTop, rBottom, h, material, x, y, z, parent, segments = 28, opts) {
    const mesh = new Mesh(new CylinderGeometry(rTop, rBottom, h, segments), material); mesh.position.set(x, y, z); return add(mesh, parent, opts);
  }
  function group(x = 0, y = 0, z = 0, parent = scene) { const g = new Group(); g.position.set(x, y, z); parent.add(g); return g; }
  function canvasTexture(width, height, draw) {
    const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
    const ctx = canvas.getContext('2d');
    const texture = new CanvasTexture(canvas); texture.colorSpace = SRGBColorSpace; texture.anisotropy = 4;
    const redraw = (...args) => { draw(ctx, width, height, ...args); texture.needsUpdate = true; };
    redraw();
    return { texture, redraw };
  }
  const FONT = '"Manrope", Arial, sans-serif';

  // ---------- Coque de la pièce ----------
  const floorTex = canvasTexture(512, 512, (c, w, h) => {
    c.fillStyle = '#e6d6bd'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 8; i++) {
      c.fillStyle = i % 2 ? '#e1cfb3' : '#e9dbc4'; c.fillRect(0, i * 64, w, 64);
      c.fillStyle = '#cdb898'; c.fillRect(0, i * 64, w, 2);
      c.fillRect(((i * 197) % 400) + 40, i * 64, 2, 64);
    }
  }).texture;
  floorTex.wrapS = floorTex.wrapT = RepeatWrapping; floorTex.repeat.set(2, 2);
  box(6.4, 0.2, 6.4, mat('#ffffff', { map: floorTex, roughness: 0.65 }), 0, -0.1, 0);
  box(6.4, 3.2, 0.2, M.wall, 0, 1.6, -3.1);
  // Mur gauche découpé autour de la fenêtre (z ∈ [-0.9, 0.5], y ∈ [1.1, 2.3]).
  box(0.2, 1.1, 6.4, M.wall, -3.1, 0.55, 0);
  box(0.2, 0.9, 6.4, M.wall, -3.1, 2.75, 0);
  box(0.2, 1.2, 2.3, M.wall, -3.1, 1.7, -2.05);
  box(0.2, 1.2, 2.7, M.wall, -3.1, 1.7, 1.85);
  box(6.2, 0.08, 0.02, M.skirting, 0.1, 0.04, -2.99);
  box(0.02, 0.08, 6.2, M.skirting, -2.99, 0.04, 0.1);

  // Ciel visible par la fenêtre : dégradé, soleil et silhouette du mont Fuji.
  const sky = canvasTexture(512, 384, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#9fc8ec'); g.addColorStop(1, '#f3e6d6');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.fillStyle = '#ffe9c7'; c.beginPath(); c.arc(w * 0.7, h * 0.32, 26, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#8fa2c0'; c.beginPath(); c.moveTo(w * 0.05, h); c.lineTo(w * 0.42, h * 0.5); c.lineTo(w * 0.58, h * 0.5); c.lineTo(w * 0.95, h); c.fill();
    c.fillStyle = '#f6f7fb'; c.beginPath(); c.moveTo(w * 0.36, h * 0.58); c.lineTo(w * 0.42, h * 0.5); c.lineTo(w * 0.58, h * 0.5); c.lineTo(w * 0.64, h * 0.58);
    c.lineTo(w * 0.57, h * 0.62); c.lineTo(w * 0.5, h * 0.57); c.lineTo(w * 0.44, h * 0.62); c.fill();
  }).texture;
  const skyPlane = new Mesh(new PlaneGeometry(2.6, 1.9), new MeshBasicMaterial({ map: sky, toneMapped: false }));
  skyPlane.position.set(-3.45, 1.75, -0.2); skyPlane.rotation.y = Math.PI / 2; scene.add(skyPlane);

  // ---------- Lumières ----------
  const hemi = new HemisphereLight('#ffffff', '#d9cdbd', 0.5); scene.add(hemi);
  // Plafond invisible : il ne fait qu'empêcher le soleil de passer par-dessus les murs.
  const ceiling = new Mesh(new BoxGeometry(6.6, 0.1, 10), new MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  ceiling.position.set(0, 3.25, 1.6); ceiling.castShadow = true; scene.add(ceiling);
  const wallShade = new Mesh(new BoxGeometry(0.2, 3.2, 4), ceiling.material);
  wallShade.position.set(-3.1, 1.6, 5.2); wallShade.castShadow = true; scene.add(wallShade);
  const fill = new DirectionalLight('#fff6ec', 0.55); fill.position.set(8, 9, 10); scene.add(fill);
  const sun = new DirectionalLight('#fff1dc', 0);
  sun.position.set(-9, 6.5, 1.2); sun.target.position.set(0, 0, -0.6);
  sun.castShadow = true; sun.shadow.mapSize.set(coarse ? 1024 : 2048, coarse ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 25 });
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);

  // ---------- Objets interactifs ----------
  const objects = new Map();
  const pickables = [];
  function interactive(id, g, focus) {
    const materials = new Set();
    g.traverse(o => {
      if (!o.isMesh) return;
      // Matériau propre à l'objet : le survol ne doit pas éclairer le reste de la pièce.
      o.material = o.material.clone(); o.userData.room = id; pickables.push(o);
      if (o.material.emissive) { o.material.userData.base = o.material.emissive.clone(); materials.add(o.material); }
    });
    objects.set(id, { group: g, materials, hover: 0, focus });
  }
  const setGlow = (material, color) => { material.userData.base.set(color); };

  // Fenêtre : cadre, vitre et volets battants intérieurs.
  const windowGroup = group(-2.95, 0, -0.2);
  box(0.3, 0.05, 1.56, M.white, 0.06, 1.085, 0, windowGroup);
  box(0.08, 0.06, 1.5, M.white, 0, 2.31, 0, windowGroup);
  box(0.08, 1.26, 0.06, M.white, 0, 1.7, -0.73, windowGroup);
  box(0.08, 1.26, 0.06, M.white, 0, 1.7, 0.73, windowGroup);
  box(0.04, 1.2, 0.03, M.white, -0.05, 1.7, 0, windowGroup, { cast: false });
  add(new Mesh(new PlaneGeometry(1.4, 1.2), M.glass), windowGroup, { cast: false, receive: false }).position.set(-0.06, 1.7, 0);
  windowGroup.children.at(-1).rotation.y = Math.PI / 2;
  const shutterMat = mat('#d9bf98', { roughness: 0.75 });
  function shutter(side) {
    const pivot = group(0.04, 1.7, side * 0.7, windowGroup);
    const dir = -side;
    box(0.035, 1.2, 0.04, shutterMat, 0, 0, dir * 0.02, pivot);
    box(0.035, 1.2, 0.04, shutterMat, 0, 0, dir * 0.68, pivot);
    box(0.035, 0.05, 0.7, shutterMat, 0, 0.575, dir * 0.35, pivot);
    box(0.035, 0.05, 0.7, shutterMat, 0, -0.575, dir * 0.35, pivot);
    for (let i = 0; i < 10; i++) {
      const slat = box(0.08, 0.012, 0.62, shutterMat, 0, -0.5 + i * 0.111, dir * 0.35, pivot);
      slat.rotation.z = 0.55;
    }
    return { pivot, sign: side < 0 ? 1 : -1 };
  }
  const shutters = [shutter(-1), shutter(1)];
  interactive('shutters', windowGroup, new Vector3(-2.7, 1.6, -0.2));

  // Bureau, chaise.
  box(2.0, 0.05, 0.75, M.oak, -1.3, 0.75, -2.6);
  box(0.05, 0.72, 0.7, M.oak, -2.27, 0.36, -2.6);
  box(0.05, 0.72, 0.7, M.oak, -0.33, 0.36, -2.6);
  box(1.9, 0.18, 0.02, M.oak, -1.3, 0.63, -2.93);
  const chair = group(-1.25, 0, -1.8); chair.rotation.y = 0.25;
  box(0.48, 0.05, 0.46, M.linen, 0, 0.47, 0, chair);
  box(0.48, 0.42, 0.04, M.linen, 0, 0.78, 0.22, chair);
  for (const [x, z] of [[-0.2, -0.19], [0.2, -0.19], [-0.2, 0.19], [0.2, 0.19]]) cyl(0.015, 0.015, 0.45, M.black, x, 0.225, z, chair, 8);

  // Ordinateur portable : l'écran fait défiler les sites réalisés.
  const laptop = group(-1.12, 0.775, -2.62); laptop.rotation.y = 0.12;
  box(0.62, 0.022, 0.42, M.alu, 0, 0.011, 0, laptop);
  box(0.54, 0.002, 0.2, M.black, 0, 0.023, -0.04, laptop, { cast: false });
  const hinge = group(0, 0.022, -0.21, laptop); hinge.rotation.x = -0.22;
  box(0.62, 0.4, 0.018, M.alu, 0, 0.2, 0, hinge);
  const shots = [...(panels.get('laptop')?.querySelectorAll('img') ?? [])].map(img => {
    const image = new Image(); image.decoding = 'async'; image.src = img.currentSrc || img.src; return image;
  });
  let shotIndex = 0;
  const laptopScreen = canvasTexture(512, 320, (c, w, h) => {
    c.fillStyle = '#101012'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#f2f2f2'; c.fillRect(10, 10, w - 20, 22);
    c.fillStyle = '#ff5f57'; c.beginPath(); c.arc(24, 21, 4, 0, 7); c.fill();
    const image = shots[shotIndex];
    if (image?.complete && image.naturalWidth) {
      const scale = Math.max((w - 20) / image.naturalWidth, (h - 42) / image.naturalHeight);
      c.save(); c.beginPath(); c.rect(10, 32, w - 20, h - 42); c.clip();
      c.drawImage(image, 10, 32, image.naturalWidth * scale, image.naturalHeight * scale); c.restore();
    } else {
      c.fillStyle = '#fff'; c.font = `600 34px ${FONT}`; c.textAlign = 'center'; c.fillText('Takuzo', w / 2, h / 2 + 12);
    }
  });
  shots.forEach(image => image.addEventListener('load', () => laptopScreen.redraw(), { once: true }));
  const screen = new Mesh(new PlaneGeometry(0.58, 0.362), new MeshBasicMaterial({ map: laptopScreen.texture, toneMapped: false }));
  screen.position.set(0, 0.2, 0.0095); hinge.add(screen);
  interactive('laptop', laptop, new Vector3(-1.12, 0.95, -2.55));

  // Téléphone.
  const phone = group(-1.72, 0.775, -2.42); phone.rotation.y = -0.35;
  box(0.1, 0.012, 0.2, M.black, 0, 0.006, 0, phone);
  const phoneScreen = add(new Mesh(new PlaneGeometry(0.088, 0.186), mat('#1b2433', { emissive: '#2b3a55', emissiveIntensity: 0.6 })), phone, { cast: false });
  phoneScreen.rotation.x = -Math.PI / 2; phoneScreen.position.y = 0.0125;
  interactive('phone', phone, new Vector3(-1.72, 0.8, -2.42));

  // Lampe de bureau.
  const lamp = group(-0.52, 0.775, -2.78);
  cyl(0.09, 0.1, 0.03, M.black, 0, 0.015, 0, lamp);
  const arm = cyl(0.012, 0.012, 0.5, M.black, 0, 0.26, 0.04, lamp, 8); arm.rotation.x = 0.18;
  const head = group(0, 0.5, 0.1, lamp); head.rotation.x = 0.9;
  const shade = add(new Mesh(new ConeGeometry(0.1, 0.14, 24, 1, true), mat('#1d1d1f', { side: DoubleSide })), head); shade.rotation.x = Math.PI;
  const lampBulb = add(new Mesh(new SphereGeometry(0.035, 16, 12), mat('#fff6e0', { emissive: '#ffd9a0', emissiveIntensity: 2 })), head, { cast: false });
  lampBulb.position.y = -0.03;
  const lampLight = new SpotLight('#ffd7a3', 0, 3.2, 0.75, 0.6, 1.6);
  lampLight.position.set(-0.52, 1.25, -2.66); lampLight.target.position.set(-0.75, 0.75, -2.35); scene.add(lampLight, lampLight.target);
  interactive('lamp', lamp, new Vector3(-0.52, 1.1, -2.7));

  // Bonsaï au bout du bureau.
  const bonsai = group(-2.08, 0.775, -2.72);
  box(0.22, 0.07, 0.15, M.pot, 0, 0.035, 0, bonsai);
  const trunk = cyl(0.012, 0.022, 0.22, M.walnut, 0.02, 0.17, 0, bonsai, 8); trunk.rotation.z = -0.35;
  for (const [x, y, z, r] of [[0.07, 0.3, 0, 0.07], [-0.03, 0.27, 0.02, 0.06], [0.03, 0.36, -0.02, 0.055]]) {
    add(new Mesh(new IcosahedronGeometry(r, 0), M.green), bonsai).position.set(x, y, z);
  }

  // Photo encadrée → page « Le studio ».
  const portraitImage = new Image(); portraitImage.decoding = 'async';
  portraitImage.src = new URL('../images/nolann-portrait.webp', import.meta.url).href;
  const photo = group(-1.85, 1.78, -2.985);
  box(0.46, 0.58, 0.03, M.black, 0, 0, 0, photo);
  const portrait = canvasTexture(256, 320, (c, w, h) => {
    c.fillStyle = '#f6f3ee'; c.fillRect(0, 0, w, h);
    const g = c.createLinearGradient(0, 40, 0, h - 40); g.addColorStop(0, '#dfe7ef'); g.addColorStop(1, '#efe4d6');
    c.fillStyle = g; c.fillRect(28, 28, w - 56, h - 56);
    c.fillStyle = '#2a2a2a'; c.beginPath(); c.arc(w / 2, h * 0.44, 36, 0, 7); c.fill();
    c.beginPath(); c.ellipse(w / 2, h * 0.78, 64, 44, 0, Math.PI, 0); c.fill();
    c.fillStyle = '#2a2a2a'; c.font = `600 16px ${FONT}`; c.textAlign = 'center'; c.fillText('N · D', w / 2, h - 38);
    if (portraitImage.complete && portraitImage.naturalWidth) c.drawImage(portraitImage, 0, 0, w, h);
  });
  portraitImage.addEventListener('load', () => portrait.redraw(), { once: true });
  const portraitMesh = add(new Mesh(new PlaneGeometry(0.4, 0.52), mat('#ffffff', { map: portrait.texture })), photo, { cast: false });
  portraitMesh.position.z = 0.016;
  interactive('photo', photo, new Vector3(-1.85, 1.7, -2.9));

  // Étagère de vinyles.
  box(0.9, 0.03, 0.22, M.oak, -0.85, 1.6, -2.89);
  ['#c8553d', '#1d1d1f', '#e2b04a', '#46557a', '#f2efe9', '#6f8f5a'].forEach((color, i) => {
    const record = box(0.02, 0.3, 0.3, mat(color), -1.2 + i * 0.05, 1.765, -2.86); record.rotation.z = i === 5 ? -0.35 : 0;
    if (i === 5) record.position.x += 0.05;
  });

  // Affiche cyberpunk au-dessus de la télé.
  const neon = canvasTexture(300, 420, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#0d0221'); g.addColorStop(0.6, '#2a0b4f'); g.addColorStop(1, '#12002a');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    const sunG = c.createLinearGradient(0, 90, 0, 220); sunG.addColorStop(0, '#ffd23f'); sunG.addColorStop(1, '#ff2a6d');
    c.fillStyle = sunG; c.beginPath(); c.arc(w / 2, 180, 78, Math.PI, 0); c.fill();
    c.fillStyle = '#2a0b4f'; for (let y = 140; y < 182; y += 10) c.fillRect(0, y, w, 3);
    for (let i = 0; i < 14; i++) {
      const bw = 14 + ((i * 37) % 22), bh = 40 + ((i * 53) % 110), x = i * 22 - 6;
      c.fillStyle = '#05010f'; c.fillRect(x, 250 - bh, bw, bh);
      c.fillStyle = i % 3 ? '#05d9e8' : '#ff2a6d';
      for (let y = 250 - bh + 6; y < 246; y += 9) if ((x + y) % 3) c.fillRect(x + 3, y, 2, 2);
    }
    c.strokeStyle = '#ff2a6d'; c.lineWidth = 1.5;
    for (let i = 0; i < 9; i++) { const y = 250 + i * i * 2.2; c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
    for (let i = -6; i <= 6; i++) { c.beginPath(); c.moveTo(w / 2 + i * 8, 250); c.lineTo(w / 2 + i * 60, h); c.stroke(); }
    c.fillStyle = '#05d9e8'; c.shadowColor = '#05d9e8'; c.shadowBlur = 12;
    c.font = `700 34px ${FONT}`; c.textAlign = 'center'; c.fillText('NEON CITY', w / 2, 60);
    c.font = `700 22px "Noto Sans JP", ${FONT}`; c.fillStyle = '#ff2a6d'; c.shadowColor = '#ff2a6d'; c.fillText('ネオ東京', w / 2, 92);
  });
  const neonMesh = add(new Mesh(new PlaneGeometry(0.58, 0.82), new MeshBasicMaterial({ map: neon.texture, toneMapped: false })), scene, { cast: false });
  neonMesh.position.set(1.5, 1.95, -2.995);

  // Figurine de manga et sa boule de cristal à étoiles, sur l'étagère.
  const figure = group(-0.6, 1.615, -2.86); figure.scale.setScalar(1.6);
  const orange = mat('#f08a24'), skin = mat('#f1c9a5'), navy = mat('#25407a');
  cyl(0.05, 0.055, 0.015, M.black, 0, 0.0075, 0, figure, 20);
  for (const x of [-0.018, 0.018]) box(0.026, 0.07, 0.03, orange, x, 0.05, 0, figure);
  box(0.06, 0.012, 0.034, navy, 0, 0.09, 0, figure);
  box(0.064, 0.06, 0.036, orange, 0, 0.125, 0, figure);
  for (const side of [-1, 1]) {
    const armPiece = box(0.018, 0.06, 0.02, skin, side * 0.042, 0.125, 0, figure); armPiece.rotation.z = side * 0.35;
    box(0.022, 0.016, 0.024, navy, side * 0.05, 0.1, 0, figure);
  }
  add(new Mesh(new SphereGeometry(0.025, 16, 12), skin), figure).position.set(0, 0.18, 0);
  [[0, 0.225, 0, 0], [-0.025, 0.215, 0, 0.7], [0.025, 0.215, 0, -0.7], [-0.012, 0.222, -0.015, 0.35], [0.012, 0.222, -0.015, -0.35], [0, 0.205, -0.025, 0]].forEach(([x, y, z, tilt]) => {
    const spike = add(new Mesh(new ConeGeometry(0.014, 0.045, 6), M.black), figure); spike.position.set(x, y, z); spike.rotation.set(z ? -0.6 : 0, 0, tilt);
  });
  const starBall = canvasTexture(128, 64, (c, w, h) => {
    c.fillStyle = '#f7a21b'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#d7261e';
    for (const [x, y] of [[22, 26], [38, 40], [22, 40], [38, 26]]) {
      c.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 3 : 7, a = -Math.PI / 2 + i * Math.PI / 5; c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } c.fill();
    }
  });
  add(new Mesh(new SphereGeometry(0.045, 20, 14), mat('#ffffff', { map: starBall.texture, roughness: 0.15, transparent: true, opacity: 0.92 })), scene).position.set(-0.45, 1.66, -2.84);

  // Affiche façon jeu vidéo.
  const poster = canvasTexture(280, 400, (c, w, h) => {
    c.fillStyle = '#f4efe6'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#c8553d'; c.beginPath(); c.arc(w / 2, h * 0.38, 86, 0, 7); c.fill();
    c.fillStyle = '#1d1d1f'; c.font = `700 120px "Noto Sans JP", ${FONT}`; c.textAlign = 'center'; c.fillText('拓', w / 2, h * 0.38 + 42);
    c.font = `700 24px ${FONT}`; c.fillText('TAKUZO', w / 2, h * 0.78);
    c.font = `400 13px "Space Mono", monospace`; c.fillText('PRESS START', w / 2, h * 0.86);
  });
  const posterMesh = add(new Mesh(new PlaneGeometry(0.62, 0.88), mat('#ffffff', { map: poster.texture })), scene, { cast: false });
  posterMesh.position.set(0.25, 1.95, -2.995);

  // Horloge à l'heure réelle du visiteur.
  const clock = group(2.55, 2.35, -2.98);
  const clockFace = cyl(0.2, 0.2, 0.03, M.white, 0, 0, 0, clock, 40); clockFace.rotation.x = Math.PI / 2;
  const ring = add(new Mesh(new TorusGeometry(0.2, 0.015, 8, 40), M.black), clock); ring.position.z = 0.015;
  const hand = (length, width) => { const pivot = group(0, 0, 0.022, clock); box(width, length, 0.006, M.black, 0, length / 2 - 0.02, 0, pivot, { cast: false }); return pivot; };
  const hourHand = hand(0.11, 0.018), minuteHand = hand(0.16, 0.012);

  // Meuble TV, télévision et console → mes jeux.
  box(1.6, 0.42, 0.48, M.oak, 1.5, 0.25, -2.74);
  for (const x of [0.78, 2.22]) box(0.04, 0.04, 0.4, M.black, x, 0.02, -2.74);
  const gaming = group(0, 0, 0);
  box(0.1, 0.03, 0.12, M.black, 1.5, 0.475, -2.8, gaming);
  box(1.05, 0.62, 0.05, M.black, 1.5, 0.82, -2.82, gaming);
  // La télé présente mes jeux à tour de rôle : vitrine, pas jeu jouable.
  const games = [
    ['images/grow-a-farm.webp', 'GROW A FARM', 'ROBLOX'],
    ['images/the-beginning-of-the-end.webp', 'THE BEGINNING OF THE END', 'EN DÉVELOPPEMENT'],
  ].map(([src, title, tag]) => {
    const image = new Image(); image.decoding = 'async'; image.src = new URL(`../${src}`, import.meta.url).href;
    return { image, title, tag };
  });
  let gameIndex = 0;
  const tv = canvasTexture(384, 216, (c, w, h) => {
    c.fillStyle = '#101423'; c.fillRect(0, 0, w, h);
    const { image, title, tag } = games[gameIndex];
    if (image.complete && image.naturalWidth) {
      const scale = Math.max(w / image.naturalWidth, h / image.naturalHeight);
      c.drawImage(image, (w - image.naturalWidth * scale) / 2, (h - image.naturalHeight * scale) / 2, image.naturalWidth * scale, image.naturalHeight * scale);
    }
    const g = c.createLinearGradient(0, h - 70, 0, h); g.addColorStop(0, '#00000000'); g.addColorStop(1, '#000000cc');
    c.fillStyle = g; c.fillRect(0, h - 70, w, 70);
    c.textAlign = 'left'; c.fillStyle = '#fff'; c.font = `700 17px ${FONT}`; c.fillText(title, 14, h - 30);
    c.fillStyle = '#ffffffb3'; c.font = `400 11px "Space Mono", monospace`; c.fillText(tag, 14, h - 13);
  });
  games.forEach(({ image }) => image.addEventListener('load', () => tv.redraw(), { once: true }));
  const tvScreen = new Mesh(new PlaneGeometry(0.97, 0.54), new MeshBasicMaterial({ map: tv.texture, toneMapped: false }));
  tvScreen.position.set(1.5, 0.82, -2.793); gaming.add(tvScreen);
  const consoleBody = group(0.98, 0.46, -2.62, gaming);
  box(0.34, 0.07, 0.24, M.white, 0, 0.035, 0, consoleBody);
  box(0.2, 0.004, 0.01, M.black, 0.02, 0.071, 0.08, consoleBody, { cast: false });
  add(new Mesh(new SphereGeometry(0.012, 8, 6), mat('#6fd08c', { emissive: '#3fbf6a', emissiveIntensity: 1.5 })), consoleBody, { cast: false }).position.set(-0.13, 0.04, 0.12);
  // Manette façon Xbox en plastique bleu transparent : on devine l'électronique à l'intérieur.
  const pad = group(2.0, 0.46, -2.56, gaming); pad.rotation.y = -0.45; pad.scale.setScalar(1.35);
  const clearBlue = mat('#3d86e8', { transparent: true, opacity: 0.62, roughness: 0.12 });
  box(0.17, 0.036, 0.085, clearBlue, 0, 0.02, 0, pad);
  for (const side of [-1, 1]) {
    const grip = box(0.05, 0.034, 0.1, clearBlue, side * 0.068, 0.018, 0.05, pad); grip.rotation.y = side * 0.45;
  }
  box(0.11, 0.012, 0.05, mat('#1f2f4a'), 0, 0.02, 0, pad, { cast: false });
  for (const [x, z] of [[-0.05, -0.012], [0.028, 0.025]]) cyl(0.013, 0.013, 0.02, M.black, x, 0.045, z, pad, 14);
  for (const [x, z, color] of [[0.062, 0.0, '#3bb54a'], [0.077, -0.014, '#d84a3a'], [0.047, -0.014, '#3a7bd8'], [0.062, -0.028, '#e7c33b']]) {
    add(new Mesh(new SphereGeometry(0.0065, 10, 8), mat(color, { roughness: 0.3 })), pad, { cast: false }).position.set(x, 0.04, z);
  }
  add(new Mesh(new SphereGeometry(0.009, 12, 8), mat('#ffffff', { emissive: '#bfe0ff', emissiveIntensity: 1 })), pad, { cast: false }).position.set(0, 0.04, -0.03);
  interactive('console', gaming, new Vector3(1.5, 0.75, -2.7));

  // Lanterne japonaise (andon).
  const andon = group(2.62, 0, -1.6);
  box(0.36, 0.05, 0.36, M.walnut, 0, 0.025, 0, andon);
  for (const [x, z] of [[-0.16, -0.16], [0.16, -0.16], [-0.16, 0.16], [0.16, 0.16]]) box(0.025, 0.72, 0.025, M.walnut, x, 0.41, z, andon);
  box(0.36, 0.025, 0.36, M.walnut, 0, 0.77, 0, andon);
  const paper = box(0.3, 0.62, 0.3, mat('#fbf4e6', { emissive: '#ffc77a', emissiveIntensity: 1, transparent: true, opacity: 0.94 }), 0, 0.42, 0, andon, { cast: false });
  const andonLight = new PointLight('#ffc77a', 0, 4.5, 1.6); andonLight.position.set(2.62, 0.5, -1.6); scene.add(andonLight);
  interactive('andon', andon, new Vector3(2.5, 0.6, -1.6));

  // Futon et tapis (décor).
  box(1.7, 0.12, 2.2, M.oak, 1.65, 0.06, 1.0);
  box(1.6, 0.16, 2.1, M.linen, 1.65, 0.2, 1.0);
  box(1.62, 0.07, 1.35, M.indigo, 1.65, 0.31, 1.33);
  box(0.62, 0.1, 0.36, M.white, 1.65, 0.33, 0.18);
  add(new Mesh(new CylinderGeometry(1.05, 1.05, 0.012, 48), mat('#e2ddd4')), scene, { cast: false }).position.set(-0.75, 0.006, 0.2);

  // Meuble bas + platine vinyle + enceintes → musique.
  box(0.45, 0.55, 1.5, M.walnut, -2.75, 0.275, 1.75);
  const hifi = group(0, 0, 0);
  const deck = group(-2.73, 0.55, 1.72, hifi);
  box(0.34, 0.06, 0.4, mat('#e9e4da'), 0, 0.03, 0, deck);
  cyl(0.15, 0.15, 0.02, M.black, 0, 0.07, -0.02, deck, 40);
  const vinyl = group(0, 0.082, -0.02, deck);
  cyl(0.145, 0.145, 0.004, mat('#111', { roughness: 0.35 }), 0, 0, 0, vinyl, 40, { cast: false });
  cyl(0.045, 0.045, 0.005, mat('#c8553d'), 0, 0.001, 0, vinyl, 24, { cast: false });
  box(0.02, 0.004, 0.04, mat('#f4efe6'), 0.02, 0.004, 0, vinyl, { cast: false }); // repère pour voir le disque tourner
  const tonearm = group(0.13, 0.1, 0.14, deck);
  box(0.012, 0.012, 0.22, M.alu, 0, 0, -0.1, tonearm);
  for (const z of [1.15, 2.3]) {
    const speaker = group(-2.76, 0.55, z, hifi);
    box(0.2, 0.32, 0.2, mat('#2a2a2c'), 0, 0.16, 0, speaker);
    for (const [y, r] of [[0.21, 0.06], [0.08, 0.035]]) {
      const cone = cyl(r, r, 0.01, mat('#4a4a4e'), 0.1, y, 0, speaker, 24, { cast: false }); cone.rotation.z = Math.PI / 2;
    }
  }
  interactive('music', hifi, new Vector3(-2.7, 0.75, 1.75));

  // Tableau en liège → services et tarifs.
  const board = group(-2.985, 1.65, 1.75); board.rotation.y = Math.PI / 2;
  box(1.0, 0.7, 0.03, M.oak, 0, 0, 0, board);
  const corkboard = canvasTexture(400, 270, (c, w, h) => {
    c.fillStyle = '#c99d6c'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) { c.fillStyle = i % 2 ? '#b98c5a55' : '#ddb48455'; c.fillRect((i * 37) % w, (i * 61) % h, 2, 2); }
    const notes = [['Shopify', '#fff3a8', 30, 26, -0.06], ['Landing', '#bfe3d0', 150, 40, 0.05], ['SaaS', '#f7c6c0', 272, 24, -0.03], ['€ Tarifs', '#ffffff', 96, 148, 0.04]];
    for (const [text, color, x, y, angle] of notes) {
      c.save(); c.translate(x + 50, y + 45); c.rotate(angle);
      c.fillStyle = '#00000022'; c.fillRect(-46, -40, 100, 92);
      c.fillStyle = color; c.fillRect(-50, -45, 100, 90);
      c.fillStyle = '#c8553d'; c.beginPath(); c.arc(0, -36, 5, 0, 7); c.fill();
      c.fillStyle = '#222'; c.font = `600 19px ${FONT}`; c.textAlign = 'center'; c.fillText(text, 0, 8);
      c.restore();
    }
  });
  const cork = add(new Mesh(new PlaneGeometry(0.92, 0.62), mat('#ffffff', { map: corkboard.texture })), board, { cast: false }); cork.position.z = 0.016;
  interactive('board', board, new Vector3(-2.9, 1.6, 1.75));

  // Poussière dans le rayon de soleil.
  const dustCount = coarse ? 70 : 140;
  const dustSeed = Array.from({ length: dustCount }, () => [Math.random(), Math.random(), Math.random(), Math.random() * Math.PI * 2]);
  const dustGeometry = new BufferGeometry(); dustGeometry.setAttribute('position', new Float32BufferAttribute(new Float32Array(dustCount * 3), 3));
  const dust = new Points(dustGeometry, new PointsMaterial({ color: '#fff4d8', size: 0.025, transparent: true, opacity: 0, depthWrite: false }));
  scene.add(dust);

  // Notes de musique qui s'envolent de la platine.
  const noteTexture = canvasTexture(64, 64, (c, w, h) => {
    c.clearRect(0, 0, w, h); c.fillStyle = '#1d1d1f'; c.font = `700 48px ${FONT}`; c.textAlign = 'center'; c.fillText('♪', w / 2, 48);
  }).texture;
  const notes = Array.from({ length: 6 }, (_, i) => {
    const note = new Mesh(new PlaneGeometry(0.16, 0.16), new MeshBasicMaterial({ map: noteTexture, transparent: true, opacity: 0, depthWrite: false }));
    note.userData.offset = i / 6; scene.add(note); return note;
  });

  // ---------- État ----------
  const state = {
    shutters: { value: reduced ? 1 : 0, target: reduced ? 1 : 0 },
    lamp: { value: 1, target: 1 },
    andon: { value: 0, target: 0 },
    music: false,
    shake: 0,
  };
  const music = createMusic();
  const music_key = keys.get('music');
  const syncKeys = () => {
    keys.get('shutters')?.setAttribute('aria-pressed', String(state.shutters.target === 1));
    keys.get('lamp')?.setAttribute('aria-pressed', String(state.lamp.target === 1));
    keys.get('andon')?.setAttribute('aria-pressed', String(state.andon.target === 1));
    music_key?.setAttribute('aria-pressed', String(state.music));
  };

  // ---------- Caméra ----------
  const baseDir = new Vector3(1, 0.85, 1).normalize();
  function resize() {
    const { width, height } = stage.getBoundingClientRect();
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    const aspect = width / height;
    // La pièce doit tenir entière, en largeur sur mobile comme en hauteur sur grand écran.
    wide = aspect > 1.15;
    const half = wide ? Math.max(3.9, 5.2 / aspect) : Math.max(4.6, 5.2 / aspect);
    frustum = { w: half * aspect, h: half };
    // Grand écran : la pièce se décale à droite du texte. Mobile : elle descend sous le titre.
    HOME.fx = wide ? 0.26 : 0; HOME.fy = wide ? 0.04 : 0.24;
    if (!activePanel) { goal.fx = HOME.fx; goal.fy = HOME.fy; }
    if (!started) { view.fx = HOME.fx; view.fy = HOME.fy; }
  }
  let activePanel = null, started = false;
  new ResizeObserver(resize).observe(stage);
  resize();
  started = true;

  // ---------- Interaction ----------
  const raycaster = new Raycaster();
  const pointer = new Vector2(10, 10);
  let hovered = null, keyboardHover = null, pointerDown = null, needsPick = false, interacted = false;

  function pick(clientX, clientY) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    return raycaster.intersectObjects(pickables, false)[0]?.object.userData.room ?? null;
  }
  function showTip(id, x, y) {
    if (!id) { tip.hidden = true; return; }
    tip.textContent = label(id); tip.hidden = false;
    tip.style.left = `${x}px`; tip.style.top = `${y}px`;
  }
  function markInteracted() { if (!interacted) { interacted = true; hint?.classList.add('is-done'); } }

  let lastMove = null;
  renderer.domElement.addEventListener('pointermove', event => {
    if (event.pointerType === 'touch') return;
    lastMove = event; needsPick = true;
    const rect = renderer.domElement.getBoundingClientRect();
    parallax.set(((event.clientX - rect.left) / rect.width) * 2 - 1, ((event.clientY - rect.top) / rect.height) * 2 - 1);
  });
  renderer.domElement.addEventListener('pointerleave', () => { hovered = null; lastMove = null; showTip(null); stage.classList.remove('is-hovering'); });
  renderer.domElement.addEventListener('pointerdown', event => { pointerDown = { x: event.clientX, y: event.clientY }; });
  renderer.domElement.addEventListener('pointerup', event => {
    if (!pointerDown || Math.hypot(event.clientX - pointerDown.x, event.clientY - pointerDown.y) > 8) return;
    pointerDown = null;
    const id = pick(event.clientX, event.clientY);
    if (id) activate(id);
    else if (activePanel) closePanel();
  });

  keys.forEach((el, id) => {
    el.hidden = false;
    el.addEventListener('click', event => { event.preventDefault(); activate(id, true); });
    el.addEventListener('focus', () => { keyboardHover = id; });
    el.addEventListener('blur', () => { if (keyboardHover === id) keyboardHover = null; });
  });
  root.querySelectorAll('[data-room-close]').forEach(button => button.addEventListener('click', closePanel));
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && activePanel) closePanel(); });

  function focusOn(id, zoom) {
    const target = objects.get(id)?.focus;
    if (!target) return;
    goal.target.copy(target); goal.zoom = zoom;
    // L'objet se place à côté du panneau : à gauche sur grand écran, en haut sur mobile.
    goal.fx = panels.has(id) ? (wide ? -0.32 : 0) : 0; goal.fy = panels.has(id) && !wide ? -0.42 : 0;
    if (reduced) Object.assign(view, { zoom: goal.zoom, fx: goal.fx, fy: goal.fy }), view.target.copy(goal.target);
  }
  let fromKeyboard = false;
  function openPanel(id, keyboard) {
    if (activePanel && activePanel !== panels.get(id)) activePanel.hidden = true;
    activePanel = panels.get(id); activePanel.hidden = false; fromKeyboard = keyboard;
    root.classList.add('has-panel');
    // Au clavier, le focus va sur « Fermer » ; à la souris, sur le panneau lui-même (pas d'anneau de focus parasite).
    (keyboard ? activePanel.querySelector('[data-room-close]') : activePanel).focus({ preventScroll: true });
  }
  function closePanel() {
    if (!activePanel) return;
    const id = activePanel.dataset.roomPanel;
    activePanel.hidden = true; activePanel = null; root.classList.remove('has-panel');
    goal.target.copy(HOME.target); goal.zoom = HOME.zoom; goal.fx = HOME.fx; goal.fy = HOME.fy;
    if (fromKeyboard) keys.get(id)?.focus({ preventScroll: true });
    else document.activeElement?.blur();
  }
  function go(id, delay) {
    const href = keys.get(id)?.getAttribute('href');
    if (href) setTimeout(() => { location.href = href; }, reduced ? 0 : delay);
  }

  function activate(id, keyboard = false) {
    markInteracted();
    switch (id) {
      case 'laptop': focusOn('laptop', coarse ? 2 : 2.2); openPanel('laptop', keyboard); break;
      case 'console': focusOn('console', coarse ? 1.9 : 2.1); openPanel('console', keyboard); break;
      case 'phone': state.shake = 1; focusOn('phone', 3); go('phone', 650); break;
      case 'photo': focusOn('photo', 2.8); go('photo', 600); break;
      case 'board': focusOn('board', 2.4); go('board', 600); break;
      case 'shutters': state.shutters.target = state.shutters.target ? 0 : 1; break;
      case 'lamp': state.lamp.target = state.lamp.target ? 0 : 1; break;
      case 'andon': state.andon.target = state.andon.target ? 0 : 1; break;
      case 'music':
        state.music = !state.music;
        state.music ? music.play() : music.stop();
        break;
    }
    syncKeys();
  }

  // ---------- Boucle ----------
  const ease = t => t * t * (3 - 2 * t);
  const tmp = new Vector3();
  const white = new Color('#ffffff');
  let last = performance.now(), elapsed = 0, running = true, frame = 0, blinkTimer = 0, shotTimer = 0;

  function tick(now) {
    if (!running) return;
    frame = requestAnimationFrame(tick);
    const dt = Math.min((now - last) / 1000, 0.05); last = now; elapsed += dt;
    const k = reduced ? 1 : 1 - Math.exp(-dt * 4);

    if (needsPick && lastMove) {
      needsPick = false;
      hovered = pick(lastMove.clientX, lastMove.clientY);
      const rect = stage.getBoundingClientRect();
      showTip(hovered, lastMove.clientX - rect.left, lastMove.clientY - rect.top);
      stage.classList.toggle('is-hovering', !!hovered);
    }
    const highlight = hovered ?? keyboardHover;
    objects.forEach((object, id) => {
      object.hover += ((id === highlight ? 1 : 0) - object.hover) * (reduced ? 1 : 1 - Math.exp(-dt * 10));
      object.materials.forEach(m => m.emissive.copy(m.userData.base).lerp(white, object.hover * 0.12));
    });

    // Volets, soleil et ambiance.
    const s = state.shutters; s.value += (s.target - s.value) * (reduced ? 1 : Math.min(1, dt * 1.6));
    const open = ease(MathUtils.clamp(s.value, 0, 1));
    shutters.forEach(({ pivot, sign }) => { pivot.rotation.y = sign * open * 1.62; });
    sun.intensity = 5.5 * open; hemi.intensity = 0.55 + 0.75 * open; fill.intensity = 0.45 + 0.75 * open;
    skyPlane.material.color.setScalar(0.35 + 0.65 * open);

    for (const [key, light, max] of [['lamp', lampLight, 9], ['andon', andonLight, 3.2]]) {
      const l = state[key]; l.value += (l.target - l.value) * (reduced ? 1 : Math.min(1, dt * 6));
      light.intensity = max * l.value;
    }
    setGlow(lampBulb.material, new Color('#ffd9a0').multiplyScalar(state.lamp.value));
    lampBulb.material.emissiveIntensity = 2;
    setGlow(paper.material, new Color('#ffc77a').multiplyScalar(0.05 + state.andon.value * 0.95));

    // Poussière visible seulement quand le soleil entre.
    const positions = dustGeometry.attributes.position.array;
    dustSeed.forEach(([a, b, c, phase], i) => {
      const t = elapsed * 0.05 + phase;
      positions[i * 3] = -2.8 + a * 2.6 + Math.sin(t * 2) * 0.05;
      positions[i * 3 + 1] = 0.2 + ((b * 2.2 + elapsed * 0.04) % 2.2);
      positions[i * 3 + 2] = -0.9 + c * 1.5 + Math.cos(t * 3) * 0.05;
    });
    dustGeometry.attributes.position.needsUpdate = true;
    dust.material.opacity = 0.55 * open * (reduced ? 0 : 1);

    // Platine et notes.
    if (state.music && !reduced) vinyl.rotation.y -= dt * 3.5;
    tonearm.rotation.y += ((state.music ? -0.45 : 0) - tonearm.rotation.y) * Math.min(1, dt * 4);
    notes.forEach(note => {
      const p = (elapsed * 0.35 + note.userData.offset) % 1;
      note.position.set(-2.6 + Math.sin(p * 6 + note.userData.offset * 9) * 0.12, 0.8 + p * 1.3, 1.72 + (note.userData.offset - 0.5) * 0.5);
      note.quaternion.copy(camera.quaternion);
      const target = state.music && !reduced ? Math.sin(p * Math.PI) * 0.8 : 0;
      note.material.opacity += (target - note.material.opacity) * Math.min(1, dt * 5);
    });

    // Écrans.
    blinkTimer += dt; if (blinkTimer > 4) { blinkTimer = 0; gameIndex = (gameIndex + 1) % games.length; tv.redraw(); }
    shotTimer += dt; if (shotTimer > 3.2 && shots.length) { shotTimer = 0; shotIndex = (shotIndex + 1) % shots.length; laptopScreen.redraw(); }

    // Horloge.
    const date = new Date();
    minuteHand.rotation.z = -((date.getMinutes() + date.getSeconds() / 60) / 60) * Math.PI * 2;
    hourHand.rotation.z = -(((date.getHours() % 12) + date.getMinutes() / 60) / 12) * Math.PI * 2;

    // Téléphone qui vibre.
    if (state.shake > 0) { state.shake = Math.max(0, state.shake - dt * 1.6); phone.rotation.y = -0.35 + Math.sin(elapsed * 60) * 0.08 * state.shake; }

    // Caméra : déplacement doux vers l'objet ciblé et léger effet de parallaxe.
    view.target.lerp(goal.target, k);
    for (const key of ['zoom', 'fx', 'fy']) view[key] += (goal[key] - view[key]) * k;
    const yaw = reduced || coarse ? 0 : parallax.x * 0.05, pitch = reduced || coarse ? 0 : parallax.y * 0.03;
    tmp.copy(baseDir).applyAxisAngle(new Vector3(0, 1, 0), yaw); tmp.y += pitch;
    camera.position.copy(view.target).addScaledVector(tmp.normalize(), 20);
    camera.lookAt(view.target);
    const dx = frustum.w / view.zoom, dy = frustum.h / view.zoom, cx = -view.fx * dx, cy = view.fy * dy;
    camera.left = cx - dx; camera.right = cx + dx; camera.top = cy + dy; camera.bottom = cy - dy;
    camera.updateProjectionMatrix();

    renderer.render(scene, camera);
  }

  // Pause hors écran pour épargner batterie et processeur.
  new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting && !running) { running = true; last = performance.now(); frame = requestAnimationFrame(tick); }
    else if (!entry.isIntersecting) { running = false; cancelAnimationFrame(frame); }
  }).observe(stage);
  renderer.domElement.addEventListener('webglcontextlost', event => {
    event.preventDefault(); running = false; cancelAnimationFrame(frame); root.classList.remove('is-ready');
  });

  root.classList.add('is-ready');
  syncKeys();
  frame = requestAnimationFrame(tick);
  // Ouverture des volets au chargement.
  if (!reduced) setTimeout(() => { state.shutters.target = 1; syncKeys(); }, 700);
}

// Musique lo-fi générée en direct (Web Audio) : aucun fichier audio à télécharger.
function createMusic() {
  let ctx = null, master = null, timer = 0, stopTimer = 0, nextTime = 0, step = 0, noise = null;
  const eighth = 60 / 74 / 2;
  const chords = [[53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [48, 52, 55, 59]];
  const arp = [0, 2, 1, 3, 2, 1, 3, 2];
  const hz = midi => 440 * 2 ** ((midi - 69) / 12);

  function setup() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;
    ctx = new AudioCtx();
    master = ctx.createGain(); master.gain.value = 0;
    const lowpass = ctx.createBiquadFilter(); lowpass.type = 'lowpass'; lowpass.frequency.value = 2400;
    const reverb = ctx.createConvolver(); reverb.buffer = buffer(2.6, (i, n) => (Math.random() * 2 - 1) * (1 - i / n) ** 3);
    const wet = ctx.createGain(); wet.gain.value = 0.3;
    master.connect(lowpass); lowpass.connect(ctx.destination); lowpass.connect(reverb); reverb.connect(wet); wet.connect(ctx.destination);
    noise = buffer(1, () => Math.random() * 2 - 1);
    return true;
  }
  function buffer(seconds, fn) {
    const length = Math.floor(ctx.sampleRate * seconds), b = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const data = b.getChannelData(ch); for (let i = 0; i < length; i++) data[i] = fn(i, length); }
    return b;
  }
  function tone(freq, time, duration, type, gain) {
    const osc = ctx.createOscillator(), env = ctx.createGain();
    osc.type = type; osc.frequency.value = freq;
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(gain, time + Math.min(0.08, duration * 0.2));
    env.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    osc.connect(env); env.connect(master); osc.start(time); osc.stop(time + duration + 0.05);
  }
  function hit(time, duration, gain, type, frequency) {
    const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), env = ctx.createGain();
    src.buffer = noise; filter.type = type; filter.frequency.value = frequency;
    env.gain.setValueAtTime(gain, time); env.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    src.connect(filter); filter.connect(env); env.connect(master); src.start(time, Math.random() * 0.5); src.stop(time + duration + 0.02);
  }
  function kick(time) {
    const osc = ctx.createOscillator(), env = ctx.createGain();
    osc.frequency.setValueAtTime(120, time); osc.frequency.exponentialRampToValueAtTime(42, time + 0.22);
    env.gain.setValueAtTime(0.32, time); env.gain.exponentialRampToValueAtTime(0.0001, time + 0.3);
    osc.connect(env); env.connect(master); osc.start(time); osc.stop(time + 0.32);
  }
  function schedule(index, time) {
    const chord = chords[Math.floor(index / 8) % chords.length], beat = index % 8;
    if (beat === 0) chord.forEach((note, i) => {
      tone(hz(note), time, eighth * 8.4, 'triangle', 0.035);
      if (i === 0) tone(hz(note - 12), time, eighth * 8, 'sine', 0.09);
    });
    if (Math.random() > 0.3) tone(hz(chord[arp[beat]] + 12), time, 0.55, 'sine', 0.03);
    if (beat === 0 || beat === 5) kick(time);
    if (beat === 4) hit(time, 0.18, 0.08, 'bandpass', 1700);
    if (beat % 2 === 1) hit(time, 0.04, 0.025, 'highpass', 7000);
    if (Math.random() > 0.75) hit(time + Math.random() * eighth, 0.01, 0.02, 'highpass', 3000); // craquement du vinyle
  }
  function scheduler() {
    while (nextTime < ctx.currentTime + 0.25) {
      schedule(step, nextTime);
      nextTime += eighth * (step % 2 ? 0.88 : 1.12); // léger swing
      step++;
    }
  }
  return {
    play() {
      if (!ctx && !setup()) return;
      clearTimeout(stopTimer); clearInterval(timer);
      ctx.resume();
      nextTime = ctx.currentTime + 0.1;
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setValueAtTime(master.gain.value, ctx.currentTime);
      master.gain.linearRampToValueAtTime(0.9, ctx.currentTime + 1.2);
      timer = setInterval(scheduler, 60); scheduler();
    },
    stop() {
      if (!ctx) return;
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setValueAtTime(master.gain.value, ctx.currentTime);
      master.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.6);
      stopTimer = setTimeout(() => { clearInterval(timer); ctx.suspend(); }, 700);
    },
  };
}
