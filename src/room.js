// Chambre interactive de l'accueil : scène Three.js isométrique, construite en code (aucun modèle à charger).
// Le HTML reste la source des liens et des libellés : sans WebGL, la page garde une liste de liens classique.
import {
  WebGLRenderer, Scene, OrthographicCamera, Vector2, Vector3, Raycaster, Group, Mesh, Points, Color,
  BoxGeometry, CylinderGeometry, TubeGeometry, CatmullRomCurve3, SphereGeometry, PlaneGeometry, ConeGeometry, IcosahedronGeometry, TorusGeometry, BufferGeometry, Float32BufferAttribute,
  MeshStandardMaterial, MeshToonMaterial, MeshBasicMaterial, PointsMaterial, CanvasTexture, SRGBColorSpace, RepeatWrapping,
  HemisphereLight, DirectionalLight, PointLight, SpotLight, ACESFilmicToneMapping, PCFShadowMap, DoubleSide, MathUtils,
  PMREMGenerator, NoColorSpace, WebGLRenderTarget, HalfFloatType,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

// Directions artistiques : ?da=night | sunset | pop (base par défaut).
const THEMES = {
  base: {
    wall: '#ebe4d9', skirting: '#d6cdbf', floor: ['#cfae84', '#c6a379', '#d6b78f', '#94724c'], rug: '#ddd5c6',
    sky: ['#9fc8ec', '#f3e6d6', '#8fa2c0'], hemi: ['#ffffff', '#d9cdbd'], fill: '#fff6ec', sun: '#fff1dc',
    sunPower: 1.35, ambient: 0.62, exposure: 1.05, bg: ['#ffffff', '#f3efe8', '#e9e3d9'],
  },
  night: {
    wall: '#2e2f52', skirting: '#1f2038', floor: ['#3b3452', '#372f4c', '#40395a', '#2a2440'], rug: '#5b3a6e',
    sky: ['#070a24', '#3b1f5c', '#1a1f45'], hemi: ['#8a8cff', '#2a1f3d'], fill: '#b39cff', sun: '#7aa0ff',
    sunPower: 0.25, ambient: 0.55, exposure: 1.05, neon: true,
    bg: ['#2a2350', '#15132b', '#0b0a18'],
  },
  sunset: {
    wall: '#f0c3a2', skirting: '#d9a382', floor: ['#c98e5e', '#c4885a', '#cf9566', '#a8714a'], rug: '#e9b98c',
    sky: ['#ff8a6b', '#ffd2a1', '#a8648c'], hemi: ['#ffd9c2', '#b07a6a'], fill: '#ffb38a', sun: '#ff9248',
    sunPower: 1.15, ambient: 0.9, exposure: 1.1,
    bg: ['#ffe3cc', '#f4b99a', '#d98f7f'],
  },
  pop: {
    wall: '#8fd0f5', skirting: '#ffffff', floor: ['#ffcf56', '#ffc93c', '#ffd66e', '#e0a92c'], rug: '#ff5d73',
    sky: ['#3fb8ff', '#d6f3ff', '#6f8dff'], hemi: ['#ffffff', '#ffe2a8'], fill: '#ffffff', sun: '#ffffff',
    sunPower: 0.9, ambient: 1.1, exposure: 1.05, toon: true,
    bg: ['#fff7e0', '#ffe9a8', '#ffd56b'],
  },
};
const DA = THEMES[new URLSearchParams(location.search).get('da')] ?? THEMES.base;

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
  const caption = root.querySelector('[data-room-caption]');
  const captionTitle = root.querySelector('[data-room-caption-title]');
  const label = id => keys.get(id)?.textContent.trim() ?? '';

  // ---------- Rendu ----------
  const renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, coarse ? 1.75 : 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.shadowMap.autoUpdate = false; // mise à jour une fois par image, pas à chaque passe
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = DA.exposure;
  renderer.domElement.setAttribute('aria-hidden', 'true');
  stage.prepend(renderer.domElement);

  const scene = new Scene();
  // Reflets doux d'une pièce studio : donne vie au métal, au vernis et au verre.
  const pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.2;
  pmrem.dispose();
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 80);
  // fx / fy : position du point visé à l'écran (0 = centre, 0.3 = 65 % vers la droite / le bas).
  // dir : direction caméra → cible (vue isométrique par défaut, vue de face pour montrer un objet).
  const HOME = { target: new Vector3(0, 1.05, 0), dir: new Vector3(1, 0.85, 1).normalize(), zoom: 1, fx: 0, fy: 0 };
  const view = { target: HOME.target.clone(), dir: HOME.dir.clone(), zoom: 1, fx: 0, fy: 0 };
  const goal = { target: HOME.target.clone(), dir: HOME.dir.clone(), zoom: 1, fx: 0, fy: 0 };
  let frustum = { w: 1, h: 1 }, wide = true;
  const parallax = new Vector2();

  // ---------- Matériaux & helpers ----------
  const TOON_KEYS = ['map', 'emissive', 'emissiveIntensity', 'transparent', 'opacity', 'side', 'flatShading'];
  const mat = (color, extra = {}) => DA.toon
    ? new MeshToonMaterial({ color, ...Object.fromEntries(Object.entries(extra).filter(([key]) => TOON_KEYS.includes(key))) })
    : new MeshStandardMaterial({ color, roughness: 0.82, metalness: 0, ...extra });
  // Textures procédurales : une carte de couleur et une carte de relief tirées du même dessin.
  function texturePair(size, draw, repeat = [1, 1]) {
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
    draw(canvas.getContext('2d'), size, seeded(size));
    const make = space => {
      const t = new CanvasTexture(canvas); t.colorSpace = space; t.wrapS = t.wrapT = RepeatWrapping; t.repeat.set(...repeat); t.anisotropy = 8; return t;
    };
    return { map: make(SRGBColorSpace), bump: make(NoColorSpace) };
  }
  function seeded(seed) { let x = seed * 9301 + 49297; return () => ((x = (x * 9301 + 49297) % 233280) / 233280); }
  const wood = (base, dark, light) => texturePair(512, (c, n, rnd) => {
    c.fillStyle = base; c.fillRect(0, 0, n, n);
    for (let i = 0; i < 90; i++) {
      const y = rnd() * n, amp = 2 + rnd() * 6, freq = 0.004 + rnd() * 0.01, phase = rnd() * 9;
      c.strokeStyle = rnd() > 0.35 ? dark : light; c.globalAlpha = 0.08 + rnd() * 0.22; c.lineWidth = 0.6 + rnd() * 2.2;
      c.beginPath(); for (let x = 0; x <= n; x += 8) c.lineTo(x, y + Math.sin(x * freq + phase) * amp); c.stroke();
    }
    c.globalAlpha = 1;
  });
  const fabric = (base, thread, step = 4) => texturePair(256, (c, n, rnd) => {
    c.fillStyle = base; c.fillRect(0, 0, n, n);
    c.fillStyle = thread;
    for (let y = 0; y < n; y += step) for (let x = (y / step) % 2 ? 0 : step / 2; x < n; x += step) { c.globalAlpha = 0.18 + rnd() * 0.2; c.fillRect(x, y, step / 2, step / 2); }
    c.globalAlpha = 1;
  }, [6, 6]);
  const plaster = texturePair(512, (c, n, rnd) => {
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, n, n);
    for (let i = 0; i < 9000; i++) { c.fillStyle = rnd() > 0.5 ? '#00000008' : '#ffffff'; const r = 1 + rnd() * 3; c.fillRect(rnd() * n, rnd() * n, r, r); }
  }, [3, 2]);
  const oakTex = wood('#d2b089', '#9b7450', '#e8cba6'), walnutTex = wood('#6b4a33', '#3d2819', '#8a6347');
  const linenTex = fabric('#f2efe9', '#d8d1c4'), indigoTex = fabric('#46557a', '#2f3b58', 3), rugTex = fabric('#ffffff', '#cfc6b8', 6);
  const textured = (color, tex, roughness, bumpScale = 1.2, extra = {}) => mat(color, { map: tex.map, bumpMap: tex.bump, bumpScale, roughness, ...extra });
  const M = {
    wall: textured(DA.wall, plaster, 0.92, 1.5), skirting: mat(DA.skirting, { roughness: 0.5 }),
    oak: textured('#ffffff', oakTex, 0.5, 0.8), walnut: textured('#ffffff', walnutTex, 0.42, 0.8),
    black: mat('#1d1d1f', { roughness: 0.42 }), white: mat('#f7f6f3', { roughness: 0.55 }), alu: mat('#c9ccd0', { roughness: 0.22, metalness: 0.85 }),
    linen: textured('#ffffff', linenTex, 0.95, 2), indigo: textured('#ffffff', indigoTex, 0.95, 2), cork: mat('#c79a68'), green: mat('#6f8f5a', { flatShading: true }),
    pot: mat('#3d4655'), glass: new MeshStandardMaterial({ color: '#dfeefa', transparent: true, opacity: 0.12, roughness: 0.05 }),
  };

  function add(mesh, parent = scene, { cast = true, receive = true } = {}) {
    mesh.castShadow = cast; mesh.receiveShadow = receive; parent.add(mesh); return mesh;
  }
  // Arêtes légèrement arrondies : elles accrochent la lumière comme un vrai meuble.
  const boxCache = new Map();
  function boxGeometry(w, h, d) {
    const r = Math.min(0.014, Math.min(w, h, d) * 0.28), key = `${w}|${h}|${d}`;
    if (r < 0.003) return new BoxGeometry(w, h, d);
    if (!boxCache.has(key)) boxCache.set(key, new RoundedBoxGeometry(w, h, d, 2, r));
    return boxCache.get(key);
  }
  function box(w, h, d, material, x, y, z, parent, opts) {
    const mesh = new Mesh(boxGeometry(w, h, d), material); mesh.position.set(x, y, z); return add(mesh, parent, opts);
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
  // Parquet : lames de teintes variées, veinage, joints creusés (relief).
  const floorTex = texturePair(1024, (c, n, rnd) => {
    const row = n / 8;
    for (let i = 0; i < 8; i++) {
      let x = -rnd() * 300;
      while (x < n) {
        const len = 260 + rnd() * 300;
        c.fillStyle = [DA.floor[0], DA.floor[1], DA.floor[2]][Math.floor(rnd() * 3)]; c.fillRect(x, i * row, len, row);
        for (let k = 0; k < 14; k++) {
          const y = i * row + rnd() * row, a = 1 + rnd() * 3, f = 0.01 + rnd() * 0.02, ph = rnd() * 9;
          c.strokeStyle = DA.floor[3]; c.globalAlpha = 0.1 + rnd() * 0.25; c.lineWidth = 0.5 + rnd() * 1.5;
          c.beginPath(); for (let px = x; px <= x + len; px += 10) c.lineTo(px, y + Math.sin(px * f + ph) * a); c.stroke();
        }
        c.globalAlpha = 1; c.fillStyle = '#00000055'; c.fillRect(x, i * row, 2, row);
        x += len;
      }
      c.fillStyle = '#00000066'; c.fillRect(0, i * row, n, 2);
    }
  }, [1.6, 1.6]);
  box(6.4, 0.2, 6.4, mat('#ffffff', { map: floorTex.map, bumpMap: floorTex.bump, bumpScale: 1.5, roughness: 0.5 }), 0, -0.1, 0);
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
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, DA.sky[0]); g.addColorStop(1, DA.sky[1]);
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.fillStyle = '#ffe9c7'; c.beginPath(); c.arc(w * 0.7, h * 0.32, 26, 0, Math.PI * 2); c.fill();
    c.fillStyle = DA.sky[2]; c.beginPath(); c.moveTo(w * 0.05, h); c.lineTo(w * 0.42, h * 0.5); c.lineTo(w * 0.58, h * 0.5); c.lineTo(w * 0.95, h); c.fill();
    c.fillStyle = '#f6f7fb'; c.beginPath(); c.moveTo(w * 0.36, h * 0.58); c.lineTo(w * 0.42, h * 0.5); c.lineTo(w * 0.58, h * 0.5); c.lineTo(w * 0.64, h * 0.58);
    c.lineTo(w * 0.57, h * 0.62); c.lineTo(w * 0.5, h * 0.57); c.lineTo(w * 0.44, h * 0.62); c.fill();
  }).texture;
  const skyPlane = new Mesh(new PlaneGeometry(2.6, 1.9), new MeshBasicMaterial({ map: sky, toneMapped: false }));
  skyPlane.position.set(-3.45, 1.75, -0.2); skyPlane.rotation.y = Math.PI / 2; scene.add(skyPlane);

  // ---------- Lumières ----------
  const hemi = new HemisphereLight(DA.hemi[0], DA.hemi[1], 0.5); scene.add(hemi);
  // Plafond invisible : il ne fait qu'empêcher le soleil de passer par-dessus les murs.
  const ceiling = new Mesh(new BoxGeometry(6.6, 0.1, 10), new MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  ceiling.position.set(0, 3.25, 1.6); ceiling.castShadow = true; scene.add(ceiling);
  const wallShade = new Mesh(new BoxGeometry(0.2, 3.2, 4), ceiling.material);
  wallShade.position.set(-3.1, 1.6, 5.2); wallShade.castShadow = true; scene.add(wallShade);
  const fill = new DirectionalLight(DA.fill, 0.55); fill.position.set(8, 9, 10); scene.add(fill);
  const sun = new DirectionalLight(DA.sun, 0);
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
  interactive('bonsai', bonsai, new Vector3(-2.06, 0.97, -2.72));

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
  const vinyls = group();
  ['#c8553d', '#1d1d1f', '#e2b04a', '#46557a', '#f2efe9', '#6f8f5a'].forEach((color, i) => {
    const record = box(0.02, 0.3, 0.3, mat(color), -1.2 + i * 0.05, 1.765, -2.86, vinyls); record.rotation.z = i === 5 ? -0.35 : 0;
    if (i === 5) record.position.x += 0.05;
  });
  interactive('vinyls', vinyls, new Vector3(-1.08, 1.76, -2.86));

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
  interactive('neon', neonMesh, new Vector3(1.5, 1.95, -2.99));

  // Figurine de manga et sa boule de cristal à étoiles, sur l'étagère.
  const figureSet = group();
  const figure = group(-0.6, 1.615, -2.86, figureSet); figure.scale.setScalar(1.6);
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
  add(new Mesh(new SphereGeometry(0.045, 20, 14), mat('#ffffff', { map: starBall.texture, roughness: 0.15, transparent: true, opacity: 0.92 })), figureSet).position.set(-0.45, 1.66, -2.84);
  interactive('figure', figureSet, new Vector3(-0.54, 1.8, -2.86));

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
  interactive('poster', posterMesh, new Vector3(0.25, 1.95, -2.99));

  // Horloge à l'heure réelle du visiteur.
  const clock = group(2.55, 2.35, -2.98);
  const clockFace = cyl(0.2, 0.2, 0.03, M.white, 0, 0, 0, clock, 40); clockFace.rotation.x = Math.PI / 2;
  const ring = add(new Mesh(new TorusGeometry(0.2, 0.015, 8, 40), M.black), clock); ring.position.z = 0.015;
  const hand = (length, width) => { const pivot = group(0, 0, 0.022, clock); box(width, length, 0.006, M.black, 0, length / 2 - 0.02, 0, pivot, { cast: false }); return pivot; };
  const hourHand = hand(0.11, 0.018), minuteHand = hand(0.16, 0.012);
  interactive('clock', clock, new Vector3(2.55, 2.35, -2.98));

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
  const pad = group(2.0, 0.46, -2.56); pad.rotation.y = -0.45; pad.scale.setScalar(1.35);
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
  interactive('pad', pad, new Vector3(2.0, 0.5, -2.56));
  interactive('console', gaming, new Vector3(1.5, 0.78, -2.72));

  // Lanterne japonaise (andon).
  const andon = group(2.62, 0, -1.6);
  box(0.36, 0.05, 0.36, M.walnut, 0, 0.025, 0, andon);
  for (const [x, z] of [[-0.16, -0.16], [0.16, -0.16], [-0.16, 0.16], [0.16, 0.16]]) box(0.025, 0.72, 0.025, M.walnut, x, 0.41, z, andon);
  box(0.36, 0.025, 0.36, M.walnut, 0, 0.77, 0, andon);
  const paper = box(0.3, 0.62, 0.3, mat('#fbf4e6', { emissive: '#ffc77a', emissiveIntensity: 1, transparent: true, opacity: 0.94 }), 0, 0.42, 0, andon, { cast: false });
  const andonLight = new PointLight('#ffc77a', 0, 4.5, 1.6); andonLight.position.set(2.62, 0.5, -1.6); scene.add(andonLight);
  interactive('andon', andon, new Vector3(2.5, 0.6, -1.6));

  // Futon : défait au départ, un clic le refait (chaque pièce passe d'une pose « en vrac » à une pose « nickel »).
  const bed = group();
  box(1.7, 0.12, 2.2, M.oak, 1.65, 0.06, 1.0, bed);
  box(1.6, 0.16, 2.1, M.linen, 1.65, 0.2, 1.0, bed);
  const unitBox = new BoxGeometry(1, 1, 1);
  const bedParts = [
    // Couette, pli du haut (tas froissé quand le lit est défait), oreiller.
    [M.indigo, [1.74, 0.315, 1.5, 0, 0.18, 0.03, 1.5, 0.07, 1.05], [1.65, 0.315, 1.33, 0, 0, 0, 1.62, 0.07, 1.35]],
    [mat('#56658c'), [1.48, 0.4, 0.84, 0.25, -0.45, 0.18, 0.95, 0.16, 0.45], [1.65, 0.36, 0.74, 0, 0, 0, 1.62, 0.03, 0.2]],
    [M.white, [1.36, 0.34, 0.32, 0.12, 0.55, 0.12, 0.62, 0.1, 0.36], [1.65, 0.33, 0.18, 0, 0, 0, 0.62, 0.1, 0.36]],
  ].map(([material, messy, tidy]) => { const mesh = add(new Mesh(unitBox, material), bed); mesh.userData.pose = { messy, tidy }; return mesh; });
  interactive('bed', bed, new Vector3(1.65, 0.4, 1.0));

  // Guirlande lumineuse le long des murs, en festons entre des crochets.
  const garland = group();
  const garlandPath = [new Vector3(-2.96, 2.74, 2.4), new Vector3(-2.96, 2.74, -2.96), new Vector3(2.85, 2.74, -2.96)];
  const garlandPoints = [];
  for (let i = 0; i < garlandPath.length - 1; i++) {
    const a = garlandPath[i], b = garlandPath[i + 1], length = a.distanceTo(b), spans = Math.round(length / 1.1);
    for (let j = 0; j < spans * 8; j++) {
      const u = j / (spans * 8);
      garlandPoints.push(a.clone().lerp(b, u).add(new Vector3(0, -0.13 * Math.sin(Math.PI * ((u * spans) % 1)), 0)));
    }
  }
  garlandPoints.push(garlandPath.at(-1).clone());
  const garlandCurve = new CatmullRomCurve3(garlandPoints);
  add(new Mesh(new TubeGeometry(garlandCurve, 320, 0.006, 4), M.black), garland, { cast: false, receive: false });
  const bulbGeometry = new SphereGeometry(0.024, 10, 8);
  const bulbs = Array.from({ length: 46 }, (_, i) => {
    const bulb = add(new Mesh(bulbGeometry, mat('#fff4d6', { emissive: '#ffcf7a', emissiveIntensity: 2.2 })), garland, { cast: false, receive: false });
    bulb.position.copy(garlandCurve.getPointAt((i + 0.5) / 46)); bulb.position.y -= 0.025;
    return bulb;
  });
  // Zone de clic plus large que le fil : invisible mais détectée par le rayon.
  const garlandHit = add(new Mesh(new TubeGeometry(garlandCurve, 120, 0.09, 6), new MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })), garland, { cast: false, receive: false });
  interactive('garland', garland, new Vector3(-1.2, 2.6, -2.9));
  const bulbMaterials = bulbs.map(bulb => bulb.material);
  const garlandLights = [[-2.6, 2.45, -0.6], [0.6, 2.45, -2.6]].map(([x, y, z]) => {
    const light = new PointLight('#ffc98a', 0, 4, 1.8); light.position.set(x, y, z); scene.add(light); return light;
  });

  add(new Mesh(new CylinderGeometry(1.05, 1.05, 0.012, 48), textured(DA.rug, rugTex, 1, 3)), scene, { cast: false }).position.set(-0.75, 0.006, 0.2);
  // Ambiance nuit : rubans LED néon en haut des murs.
  if (DA.neon) {
    for (const [color, w, d, x, z, lx, lz] of [['#ff2a6d', 6, 0.04, 0, -2.97, 0.8, -2.5], ['#05d9e8', 0.04, 6, -2.97, 0, -2.5, 0.8]]) {
      box(w, 0.03, d, new MeshBasicMaterial({ color, toneMapped: false }), x, 3.1, z, scene, { cast: false, receive: false });
      const light = new PointLight(color, 6, 7, 1.4); light.position.set(lx, 2.9, lz); scene.add(light);
    }
  }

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

  // ---------- Détails du quotidien ----------
  const ceramic = mat('#f4f1ea', { roughness: 0.25 });
  // Tasse de café.
  const mug = group(-1.92, 0.775, -2.32);
  cyl(0.042, 0.038, 0.095, ceramic, 0, 0.0475, 0, mug, 24);
  cyl(0.036, 0.036, 0.004, mat('#3b2416', { roughness: 0.15 }), 0, 0.085, 0, mug, 20, { cast: false });
  const handle = add(new Mesh(new TorusGeometry(0.026, 0.007, 8, 16, Math.PI), ceramic), mug); handle.position.set(0.042, 0.05, 0); handle.rotation.z = -Math.PI / 2;
  // Carnet, stylo, souris.
  const notebook = group(-0.82, 0.775, -2.34); notebook.rotation.y = 0.25;
  box(0.19, 0.014, 0.26, mat('#2f3b58', { roughness: 0.7 }), 0, 0.007, 0, notebook);
  box(0.18, 0.004, 0.25, mat('#f6f1e4'), 0.004, 0.012, 0, notebook, { cast: false });
  const pen = cyl(0.005, 0.005, 0.15, mat('#c8553d', { roughness: 0.3 }), 0.06, 0.02, 0, notebook, 8); pen.rotation.x = Math.PI / 2;
  const mouse = box(0.06, 0.022, 0.1, mat('#e9e7e3', { roughness: 0.35 }), -0.7, 0.786, -2.55); mouse.rotation.y = 0.2;
  // Casque audio posé sur le bureau.
  const headset = group(-1.5, 0.775, -2.78); headset.rotation.y = 0.4;
  const band = add(new Mesh(new TorusGeometry(0.085, 0.011, 8, 28, Math.PI), M.black), headset); band.position.y = 0.06;
  for (const side of [-1, 1]) { const cup = cyl(0.04, 0.04, 0.03, mat('#2a2a2c', { roughness: 0.5 }), side * 0.085, 0.045, 0, headset, 20); cup.rotation.z = Math.PI / 2; }
  // Pile de livres et coussin au sol.
  const books = group(0.45, 0, 1.95); books.rotation.y = 0.35;
  [['#c8553d', 0.24, 0.17], ['#efe6d2', 0.22, 0.16], ['#2f3b58', 0.25, 0.18], ['#6f8f5a', 0.2, 0.15]].reduce((y, [color, w, d], i) => {
    const book = box(w, 0.035, d, mat(color, { roughness: 0.75 }), (i % 2) * 0.012, y + 0.0175, 0, books); book.rotation.y = (i - 1.5) * 0.12;
    return y + 0.035;
  }, 0);
  const cushion = box(0.52, 0.09, 0.52, textured('#ffffff', fabric('#a9503b', '#7f3526', 4), 1, 2), -0.35, 0.05, 0.75); cushion.rotation.y = 0.3;
  // Grande plante dans l'angle.
  const plant = group(-2.6, 0, 2.75);
  cyl(0.17, 0.13, 0.42, mat('#d8d2c6', { roughness: 0.6 }), 0, 0.21, 0, plant, 28);
  cyl(0.155, 0.155, 0.01, mat('#3a2a1f'), 0, 0.41, 0, plant, 24, { cast: false });
  const leafMat = mat('#4f7a3a', { roughness: 0.45, side: DoubleSide });
  const plantRnd = seeded(7);
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2 + plantRnd(), h = 0.6 + plantRnd() * 0.55, lean = 0.25 + plantRnd() * 0.3;
    const stem = group(0, 0.4, 0, plant); stem.rotation.set(Math.cos(a) * lean, 0, Math.sin(a) * lean);
    cyl(0.006, 0.009, h, mat('#5d7d3e'), 0, h / 2, 0, stem, 6);
    const leaf = add(new Mesh(new SphereGeometry(1, 16, 8), leafMat), stem);
    leaf.scale.set(0.15, 0.012, 0.1); leaf.position.y = h; leaf.rotation.set(0.5 + plantRnd() * 0.4, a, 0);
  }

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
    garland: { value: 1, target: 1 },
    bed: { value: 0, target: 0 },
    music: false,
    shake: 0,
  };
  // Occlusion ambiante (ombres de contact) : grand écran uniquement, pour préserver les mobiles.
  let composer = null, gtao = null;
  if (!coarse && !DA.toon) {
    // Cible multi-échantillonnée : garde l'anticrénelage malgré le post-traitement ; fond transparent (dégradé CSS derrière).
    composer = new EffectComposer(renderer, new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4 }));
    composer.addPass(new RenderPass(scene, camera));
    gtao = new GTAOPass(scene, camera, 1, 1);
    gtao.updateGtaoMaterial({ radius: 0.55, distanceExponent: 1.6, thickness: 1.2, scale: 1.4, samples: 16 });
    gtao.blendIntensity = 1;
    // Les objets « fantômes » (plafond pour l'ombre, zones de clic, notes) ne doivent pas assombrir la scène.
    const ghosts = [ceiling, wallShade, garlandHit, ...notes];
    const override = gtao._overrideVisibility;
    gtao._overrideVisibility = function () {
      override.call(this);
      ghosts.forEach(object => { if (object.visible) { object.visible = false; this._visibilityCache.push(object); } });
    };
    composer.addPass(gtao); composer.addPass(new OutputPass());
  }
  const music = createMusic();
  const music_key = keys.get('music');
  const syncKeys = () => {
    keys.get('shutters')?.setAttribute('aria-pressed', String(state.shutters.target === 1));
    keys.get('lamp')?.setAttribute('aria-pressed', String(state.lamp.target === 1));
    for (const id of ['andon', 'garland', 'bed']) keys.get(id)?.setAttribute('aria-pressed', String(state[id].target === 1));
    music_key?.setAttribute('aria-pressed', String(state.music));
  };

  // ---------- Caméra ----------
  // Vues rapprochées : direction de regard et demi-hauteur de cadrage (en mètres) pour chaque objet.
  const FRONT = new Vector3(0.18, 0.22, 1), DESK = new Vector3(0.22, 0.6, 1), LEFT = new Vector3(1, 0.22, 0.12);
  const SHOW = {
    laptop: [DESK, 0.62], phone: [new Vector3(0.2, 1.4, 0.7), 0.5], photo: [FRONT, 0.5], board: [LEFT, 0.62], console: [FRONT, 0.78],
    figure: [new Vector3(0.3, 0.2, 1), 0.36], neon: [FRONT, 0.56], poster: [FRONT, 0.58], clock: [FRONT, 0.42],
    pad: [new Vector3(0.3, 1, 1), 0.3], bonsai: [new Vector3(0.3, 0.35, 1), 0.3], vinyls: [new Vector3(0.35, 0.2, 1), 0.32],
  };
  function resize() {
    const { width, height } = stage.getBoundingClientRect();
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    composer?.setPixelRatio(renderer.getPixelRatio()); composer?.setSize(width, height);
    const aspect = width / height;
    // La pièce doit tenir entière, en largeur sur mobile comme en hauteur sur grand écran.
    wide = aspect > 1.15;
    const half = wide ? Math.max(4.1, 5.4 / aspect) : Math.max(4.4, 4.55 / aspect);
    frustum = { w: half * aspect, h: half };
    // Léger décalage pour laisser respirer le nom en haut à gauche.
    HOME.fx = wide ? 0.1 : 0; HOME.fy = wide ? 0.02 : 0.06;
    if (focused) frameOn(focused);
    else { goal.fx = HOME.fx; goal.fy = HOME.fy; }
    if (!started) { view.fx = HOME.fx; view.fy = HOME.fy; }
  }
  let activePanel = null, focused = null, started = false;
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
    else if (focused) goHome();
  });

  keys.forEach((el, id) => {
    el.hidden = false;
    el.addEventListener('click', event => { event.preventDefault(); activate(id, true); });
    el.addEventListener('focus', () => { keyboardHover = id; });
    el.addEventListener('blur', () => { if (keyboardHover === id) keyboardHover = null; });
  });
  root.querySelectorAll('[data-room-close]').forEach(button => button.addEventListener('click', goHome));
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && focused) goHome(); });
  root.querySelectorAll('[data-room-copy]').forEach(button => {
    const text = button.textContent;
    button.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(button.dataset.roomCopy); button.textContent = button.dataset.copied; }
      catch { getSelection()?.selectAllChildren(button.previousElementSibling); }
      setTimeout(() => { button.textContent = text; }, 1800);
    });
  });

  // Cadre la caméra face à l'objet ; à côté du panneau s'il en a un (à gauche sur grand écran, en haut sur mobile).
  function frameOn(id) {
    const [dir, size] = SHOW[id];
    goal.target.copy(objects.get(id).focus); goal.dir.copy(dir).normalize();
    goal.zoom = Math.min(frustum.w, frustum.h) / size;
    goal.fx = panels.has(id) && wide ? -0.32 : 0; goal.fy = panels.has(id) && !wide ? -0.42 : 0;
    if (reduced) snap();
  }
  function snap() { Object.assign(view, { zoom: goal.zoom, fx: goal.fx, fy: goal.fy }); view.target.copy(goal.target); view.dir.copy(goal.dir); }
  let fromKeyboard = false;
  function hidePanel() {
    if (!activePanel) return;
    activePanel.hidden = true; activePanel = null; root.classList.remove('has-panel');
  }
  function show(id, keyboard) {
    hidePanel();
    focused = id; fromKeyboard = keyboard; frameOn(id);
    root.classList.add('is-focused');
    const panel = panels.get(id);
    caption.hidden = !!panel;
    if (panel) {
      activePanel = panel; panel.hidden = false; root.classList.add('has-panel');
      // Au clavier, le focus va sur « Fermer » ; à la souris, sur le panneau lui-même (pas d'anneau de focus parasite).
      (keyboard ? panel.querySelector('[data-room-close]') : panel).focus({ preventScroll: true });
    } else {
      captionTitle.textContent = label(id);
    }
  }
  function goHome() {
    const id = focused;
    hidePanel(); caption.hidden = true; focused = null; root.classList.remove('is-focused');
    goal.target.copy(HOME.target); goal.dir.copy(HOME.dir); goal.zoom = HOME.zoom; goal.fx = HOME.fx; goal.fy = HOME.fy;
    if (reduced) snap();
    if (id && fromKeyboard) keys.get(id)?.focus({ preventScroll: true });
    else if (root.contains(document.activeElement)) document.activeElement.blur();
  }
  const toggle = key => { state[key].target = state[key].target ? 0 : 1; };

  function activate(id, keyboard = false) {
    markInteracted();
    if (SHOW[id]) {
      // Recliquer sur l'objet montré ramène à la vue d'ensemble.
      if (focused === id) goHome(); else show(id, keyboard);
      if (id === 'phone') state.shake = 1;
    } else if (id === 'music') {
      state.music = !state.music;
      state.music ? music.play() : music.stop();
    } else if (state[id]) toggle(id);
    syncKeys();
  }

  // ---------- Boucle ----------
  const ease = t => t * t * (3 - 2 * t);
  const tmp = new Vector3(), UP = new Vector3(0, 1, 0);
  const white = new Color('#ffffff'), bulbGlow = new Color();
  let bedReady = false;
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
    sun.intensity = 5.5 * open * DA.sunPower; hemi.intensity = (0.55 + 0.75 * open) * DA.ambient; fill.intensity = (0.45 + 0.75 * open) * DA.ambient;
    skyPlane.material.color.setScalar(0.35 + 0.65 * open);

    for (const [key, light, max] of [['lamp', lampLight, 9], ['andon', andonLight, 3.2]]) {
      const l = state[key]; l.value += (l.target - l.value) * (reduced ? 1 : Math.min(1, dt * 6));
      light.intensity = max * l.value;
    }
    setGlow(lampBulb.material, new Color('#ffd9a0').multiplyScalar(state.lamp.value));
    lampBulb.material.emissiveIntensity = 2;
    setGlow(paper.material, new Color('#ffc77a').multiplyScalar(0.05 + state.andon.value * 0.95));

    // Guirlande : scintillement léger, coupé si l'animation est réduite.
    const g = state.garland; g.value += (g.target - g.value) * (reduced ? 1 : Math.min(1, dt * 6));
    garlandLights.forEach(light => { light.intensity = 1.4 * g.value; });
    bulbMaterials.forEach((material, i) => {
      const twinkle = reduced ? 1 : 0.78 + 0.22 * Math.sin(elapsed * 2.2 + i * 1.7);
      bulbGlow.set('#ffcf7a').multiplyScalar(0.04 + 0.96 * g.value * twinkle); setGlow(material, bulbGlow);
    });

    // Lit : chaque pièce glisse vers sa pose avec un petit rebond.
    const b = state.bed;
    if (Math.abs(b.target - b.value) > 0.0005 || !bedReady) {
      bedReady = true;
      b.value += (b.target - b.value) * (reduced ? 1 : Math.min(1, dt * 3));
      const t = ease(MathUtils.clamp(b.value, 0, 1)), hop = reduced ? 0 : Math.sin(t * Math.PI) * 0.14;
      bedParts.forEach(mesh => {
        const { messy, tidy } = mesh.userData.pose, v = messy.map((m, i) => MathUtils.lerp(m, tidy[i], t));
        mesh.position.set(v[0], v[1] + hop, v[2]); mesh.rotation.set(v[3], v[4], v[5]); mesh.scale.set(v[6], v[7], v[8]);
      });
    }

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
    view.target.lerp(goal.target, k); view.dir.lerp(goal.dir, k).normalize();
    for (const key of ['zoom', 'fx', 'fy']) view[key] += (goal[key] - view[key]) * k;
    const sway = reduced || coarse ? 0 : focused ? 0.4 : 1;
    tmp.copy(view.dir).applyAxisAngle(UP, parallax.x * 0.05 * sway); tmp.y += parallax.y * 0.03 * sway;
    camera.position.copy(view.target).addScaledVector(tmp.normalize(), 20);
    camera.lookAt(view.target);
    const dx = frustum.w / view.zoom, dy = frustum.h / view.zoom, cx = -view.fx * dx, cy = view.fy * dy;
    camera.left = cx - dx; camera.right = cx + dx; camera.top = cy + dy; camera.bottom = cy - dy;
    camera.updateProjectionMatrix();

    renderer.shadowMap.needsUpdate = true;
    if (composer) {
      // La projection change à chaque image (zoom, cadrage) : l'AO doit la suivre.
      gtao.gtaoMaterial.uniforms.cameraProjectionMatrix.value.copy(camera.projectionMatrix);
      gtao.gtaoMaterial.uniforms.cameraProjectionMatrixInverse.value.copy(camera.projectionMatrixInverse);
      gtao.pdMaterial.uniforms.cameraProjectionMatrixInverse.value.copy(camera.projectionMatrixInverse);
      composer.render();
    } else renderer.render(scene, camera);
  }

  // Pause hors écran pour épargner batterie et processeur.
  new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting && !running) { running = true; last = performance.now(); frame = requestAnimationFrame(tick); }
    else if (!entry.isIntersecting) { running = false; cancelAnimationFrame(frame); }
  }).observe(stage);
  renderer.domElement.addEventListener('webglcontextlost', event => {
    event.preventDefault(); running = false; cancelAnimationFrame(frame); root.classList.remove('is-ready');
  });

  root.style.background = `radial-gradient(120% 90% at 60% 55%,${DA.bg[0]} 0%,${DA.bg[1]} 60%,${DA.bg[2]} 100%)`;
  root.dataset.da = Object.keys(THEMES).find(key => THEMES[key] === DA);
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
