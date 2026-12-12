// First-person 3D station (view only). Loaded on demand from ui.js when the player
// presses "Enter the station". It never changes game state: walking up to a machine
// and pressing E calls onUse(route), and ui.js opens that machine's 2D screen.
// If anything here fails, the 2D game keeps working.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const MODELS = 'assets/models/';
const MV = '?v=1'; // bump when the Blender environment re-exports a model
const EYE = 1.65, RADIUS = 0.32, WALK = 2.6, RUN = 4.6, STEP = 0.3, REACH = 1.9;

// Which cabinet marker runs which game. The 4 cabinets nearest the entrance are
// playable (alternating); the rest are roped off for future slot games.
const PLAYABLE = ['galactic', 'deepsea', 'galactic', 'deepsea'];
const NAMES = { galactic: 'Galactic Reels', deepsea: 'Deep Sea Reels', bond: 'Station Bond', market: 'Amplified Market', beer: 'Beer Machine' };

let world = null;

export async function openStation(host, opts) {
  if (!world) world = await build(host, opts);
  world.resume();
  return world;
}

async function build(host, { onUse, onProgress }) {
  // ---------------------------------------------------------------- renderer
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x01030a);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.55; // r160 ignores this; kept for later versions

  const camera = new THREE.PerspectiveCamera(72, 1, 0.05, 2000);

  // ---------------------------------------------------------------- load models
  const manager = new THREE.LoadingManager();
  manager.onProgress = (_u, done, total) => onProgress && onProgress(done / total);
  const loader = new GLTFLoader(manager);
  const load = (f) => loader.loadAsync(MODELS + f + MV);
  const [station, cabinet, bond, market, beer] = await Promise.all(
    ['station.glb', 'slot-cabinet.glb', 'bond-terminal.glb', 'market-desk.glb', 'beer-machine.glb'].map(load));

  scene.add(station.scene);
  station.scene.updateMatrixWorld(true);
  const marker = (name) => {
    const o = station.scene.getObjectByName(name);
    if (!o) return null;
    const p = new THREE.Vector3(), q = new THREE.Quaternion();
    o.getWorldPosition(p); o.getWorldQuaternion(q);
    return { p, q };
  };

  const interact = []; // { route, label, p (front point), fwd }
  const blockers = []; // Box3 of placed machines (for collisions)

  function place(src, m) {
    const obj = src.scene.clone(true);
    obj.position.copy(m.p); obj.quaternion.copy(m.q);
    scene.add(obj);
    obj.updateMatrixWorld(true);
    blockers.push(new THREE.Box3().setFromObject(obj));
    // each copy gets its own materials so screens and lights can differ per machine
    obj.traverse((n) => { if (n.isMesh) n.material = n.material.clone(); });
    return obj;
  }
  const fwdOf = (q) => new THREE.Vector3(0, 0, 1).applyQuaternion(q).setY(0).normalize();

  // cabinets
  const spawn = marker('SPAWN_Entrance');
  const cabs = [];
  for (let i = 1; i <= 8; i++) { const m = marker(`CAB_0${i}`); if (m) cabs.push(m); }
  const centre = cabs.reduce((c, m) => c.add(m.p), new THREE.Vector3()).multiplyScalar(1 / Math.max(1, cabs.length));
  const byNear = [...cabs].sort((a, b) => a.p.distanceTo(spawn.p) - b.p.distanceTo(spawn.p));
  const playable = byNear.slice(0, PLAYABLE.length)
    .sort((a, b) => Math.atan2(a.p.x - centre.x, a.p.z - centre.z) - Math.atan2(b.p.x - centre.x, b.p.z - centre.z));
  const img = (src) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
  const art = { galactic: await img('assets/img/galactic-reels.jpg?v=1'), deepsea: await img('assets/img/deep-sea-reels.jpg?v=1') };

  for (const m of cabs) {
    const k = playable.indexOf(m);
    const game = k >= 0 ? PLAYABLE[k] : null;
    const obj = place(cabinet, m);
    const fwd = fwdOf(m.q);
    if (game) {
      paint(obj, 'SCREEN_Reels', screenArt(art[game], 1024, 768));
      paint(obj, 'SCREEN_Topper', sign(NAMES[game].toUpperCase(), game === 'galactic' ? '#ff4bd8' : '#33d6ff'));
      paint(obj, 'TOPPER_Sign', sign(NAMES[game].toUpperCase(), game === 'galactic' ? '#ff4bd8' : '#33d6ff'));
      interact.push({ route: game, label: `Play ${NAMES[game]}`, p: m.p.clone().addScaledVector(fwd, 0.7), fwd });
    } else {
      paint(obj, 'SCREEN_Reels', sign('COMING SOON', '#8fa3c8', 1024, 768, 'New slot games'));
      paint(obj, 'SCREEN_Topper', sign('COMING SOON', '#8fa3c8'));
      paint(obj, 'TOPPER_Sign', sign('COMING SOON', '#8fa3c8'));
      rope(scene, m.p, fwd, blockers);
      interact.push({ route: null, label: 'Coming soon: new slot games', p: m.p.clone().addScaledVector(fwd, 1.2), fwd });
    }
  }

  // terminals
  const terms = [['TERM_Bond', bond, 'bond', { SCREEN_Bond: sign('STATION BOND', '#5ef2ff', 1024, 576, 'Press E to open') }],
    ['TERM_Market', market, 'market', { SCREEN_Chart: sign('BTC-USD', '#5ef2a0', 1024, 576, 'Press E to trade'), SCREEN_Left: sign('10× – 100×', '#5ef2a0'), SCREEN_Right: sign('LONG · SHORT', '#5ef2a0'), SCREEN_Ticker: sign('AMPLIFIED MARKET', '#5ef2a0', 1024, 128) }],
    ['TERM_Beer', beer, 'beer', { SCREEN_Beer: sign('ZERO-G LAGER', '#ffd24a', 576, 1024, 'Press E for a beer'), SIGN_BarDeck: sign('BAR DECK', '#ffd24a', 1024, 256) }]];
  for (const [name, src, route, screens] of terms) {
    const m = marker(name);
    if (!m) continue;
    const obj = place(src, m);
    for (const k in screens) paint(obj, k, screens[k]);
    const fwd = fwdOf(m.q);
    interact.push({ route, label: `Use the ${NAMES[route]}`, p: m.p.clone().addScaledVector(fwd, route === 'market' ? 1.0 : 0.8), fwd });
  }

  // ---------------------------------------------------------------- light and sky
  scene.add(new THREE.HemisphereLight(0xbfd8ff, 0x1a1030, 0.9));
  const ring = [[0xff4bd8, 0], [0x33d6ff, Math.PI / 2], [0xffd24a, Math.PI], [0x5ef2a0, Math.PI * 1.5]];
  for (const [c, a] of ring) {
    const l = new THREE.PointLight(c, 18, 16, 1.6);
    l.position.set(centre.x + Math.sin(a) * 6, 3.6, centre.z + Math.cos(a) * 6);
    scene.add(l);
  }
  const top = new THREE.PointLight(0xfff2e0, 40, 22, 1.4);
  top.position.set(centre.x, 4.4, centre.z);
  scene.add(top);
  addSky(scene, centre);

  // ---------------------------------------------------------------- collision
  // The station mesh is split into 3 m tiles so each ray only tests nearby triangles.
  const tiles = tileMeshes(station.scene, 3);
  const ray = new THREE.Raycaster();
  const down = new THREE.Vector3(0, -1, 0);
  function floorAt(x, z, feetY) {
    ray.set(new THREE.Vector3(x, feetY + 1.2, z), down);
    ray.far = 3;
    const h = ray.intersectObjects(tiles, false).find((i) => i.point.y <= feetY + STEP + 0.01);
    return h ? h.point.y : null;
  }
  function blocked(x, z, feetY) {
    for (const b of blockers) {
      if (b.max.y < feetY + 0.25) continue;
      if (x > b.min.x - RADIUS && x < b.max.x + RADIUS && z > b.min.z - RADIUS && z < b.max.z + RADIUS) return true;
    }
    return false;
  }
  function wallBetween(a, b, feetY) {
    const d = new THREE.Vector3(b.x - a.x, 0, b.z - a.z);
    const len = d.length();
    if (!len) return false;
    d.divideScalar(len);
    for (const h of [0.35, 1.0, 1.5]) {
      ray.set(new THREE.Vector3(a.x, feetY + h, a.z), d);
      ray.far = len + RADIUS;
      if (ray.intersectObjects(tiles, false).length) return true;
    }
    return false;
  }

  // ---------------------------------------------------------------- player
  const controls = new PointerLockControls(camera, renderer.domElement);
  const feet = spawn ? spawn.p.clone() : centre.clone().add(new THREE.Vector3(0, 0, -8));
  camera.position.set(feet.x, feet.y + EYE, feet.z);
  camera.lookAt(centre.x, feet.y + EYE, centre.z);
  const keys = new Set();
  const onKey = (e, down) => {
    if (!running) return;
    const k = e.code;
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight'].includes(k)) {
      down ? keys.add(k) : keys.delete(k);
      if (controls.isLocked) e.preventDefault();
    }
    if (down && k === 'KeyE' && target && target.route) { controls.unlock(); onUse(target.route); }
  };
  addEventListener('keydown', (e) => onKey(e, true));
  addEventListener('keyup', (e) => onKey(e, false));
  addEventListener('blur', () => keys.clear());

  // ---------------------------------------------------------------- HUD
  const hud = document.createElement('div');
  hud.className = 'hud';
  hud.innerHTML = `<div class="cross"></div><div class="prompt" hidden></div>
    <div class="help"><b>Click to walk around</b><span>WASD or arrows to move · mouse to look · Shift to run · E to use a machine · Esc to free the mouse</span></div>`;
  host.appendChild(hud);
  const promptEl = hud.querySelector('.prompt'), helpEl = hud.querySelector('.help');
  renderer.domElement.addEventListener('click', () => { if (running) controls.lock(); });
  helpEl.addEventListener('click', () => { if (running) controls.lock(); });
  controls.addEventListener('lock', () => { helpEl.hidden = true; });
  controls.addEventListener('unlock', () => { helpEl.hidden = false; keys.clear(); });

  // ---------------------------------------------------------------- loop
  let running = false, raf = 0, last = 0, target = null, testFree = false;
  const fwdV = new THREE.Vector3(), sideV = new THREE.Vector3();
  function resize() {
    const w = host.clientWidth || innerWidth, h = host.clientHeight || innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize);

  function step(dt) {
    const f = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
    const s = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
    if ((f || s) && (controls.isLocked || testFree)) {
      camera.getWorldDirection(fwdV); fwdV.y = 0; fwdV.normalize();
      sideV.crossVectors(fwdV, camera.up).normalize();
      const v = (keys.has('ShiftLeft') || keys.has('ShiftRight') ? RUN : WALK) * dt;
      const move = fwdV.multiplyScalar(f).addScaledVector(sideV, s).normalize().multiplyScalar(v);
      // try the full move, then each axis alone, so the player slides along walls
      for (const [dx, dz] of [[move.x, move.z], [move.x, 0], [0, move.z]]) {
        if (!dx && !dz) continue;
        const nx = feet.x + dx, nz = feet.z + dz;
        if (blocked(nx, nz, feet.y)) continue;
        const fy = floorAt(nx, nz, feet.y);
        if (fy === null || wallBetween(feet, { x: nx, z: nz }, feet.y)) continue;
        feet.set(nx, fy, nz);
        break;
      }
      camera.position.set(feet.x, feet.y + EYE, feet.z);
    }
    // nearest machine in reach and in view
    camera.getWorldDirection(fwdV);
    target = null;
    let best = REACH;
    for (const it of interact) {
      const dx = it.p.x - feet.x, dz = it.p.z - feet.z, d = Math.hypot(dx, dz);
      if (d > best) continue;
      if ((fwdV.x * dx + fwdV.z * dz) / (d || 1) < 0.35 && d > 0.6) continue;
      if (it.fwd.x * -dx + it.fwd.z * -dz < -0.2) continue; // must be in front of it
      best = d; target = it;
    }
    promptEl.hidden = !target;
    if (target) promptEl.innerHTML = target.route ? `<kbd>E</kbd> ${target.label}` : target.label;
  }

  function frame(t) {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (t - (last || t)) / 1000);
    last = t;
    step(dt);
    renderer.render(scene, camera);
  }

  resize();
  return {
    resume() { if (running) return; running = true; host.hidden = false; resize(); last = 0; raf = requestAnimationFrame(frame); },
    pause() { running = false; cancelAnimationFrame(raf); keys.clear(); if (controls.isLocked) controls.unlock(); },
    debug: { set free(v) { testFree = v; }, keys, scene, camera, feet, interact, get target() { return target; }, renderer, teleport(x, z) { const y = floorAt(x, z, feet.y); if (y !== null) { feet.set(x, y, z); camera.position.set(x, y + EYE, z); } return y; }, look(x, z) { camera.lookAt(x, feet.y + EYE, z); } },
  };
}

// ---------------------------------------------------------------- helpers
// Put a canvas on a named screen plane of a placed model (UVs 0-1, glTF orientation).
function paint(obj, name, canvas) {
  const n = obj.getObjectByName(name);
  if (!n) return;
  const tex = new THREE.CanvasTexture(canvas);
  tex.flipY = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
  n.traverse((m) => { if (m.isMesh) m.material = mat; });
}

function sign(text, color, w = 1024, h = 256, sub = '') {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#0b1230'); bg.addColorStop(1, '#03050f');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.strokeStyle = color; g.lineWidth = Math.max(4, h * 0.03); g.strokeRect(g.lineWidth, g.lineWidth, w - g.lineWidth * 2, h - g.lineWidth * 2);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  let size = Math.min(h * (sub ? 0.22 : 0.42), (w * 0.86) / Math.max(4, text.length * 0.72));
  g.font = `800 ${size}px Orbitron, system-ui, sans-serif`;
  g.shadowColor = color; g.shadowBlur = size * 0.4; g.fillStyle = '#fff';
  g.fillText(text, w / 2, h * (sub ? 0.44 : 0.52));
  if (sub) { g.shadowBlur = 0; g.fillStyle = color; g.font = `700 ${size * 0.42}px Rajdhani, system-ui, sans-serif`; g.fillText(sub, w / 2, h * 0.66); }
  return c;
}

// The middle of the slot's reference picture (its reels and title) as screen art until
// the screens go live in 3D stage B.
function screenArt(image, w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
  if (image) {
    const sw = image.width * 0.82, sh = sw * (h / w);
    g.drawImage(image, (image.width - sw) / 2, Math.max(0, (image.height - sh) / 2), sw, Math.min(sh, image.height), 0, 0, w, h);
  }
  return c;
}

// Brass posts and a red rope in front of a cabinet that isn't open yet.
function rope(scene, p, fwd, blockers) {
  const side = new THREE.Vector3(fwd.z, 0, -fwd.x);
  const brass = new THREE.MeshStandardMaterial({ color: 0xd6a740, metalness: 1, roughness: 0.3 });
  const red = new THREE.MeshStandardMaterial({ color: 0x9a0f1e, roughness: 0.7 });
  const front = p.clone().addScaledVector(fwd, 0.75);
  const ends = [-0.6, 0.6].map((s) => front.clone().addScaledVector(side, s));
  for (const e of ends) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.95, 12), brass);
    post.position.set(e.x, p.y + 0.475, e.z);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.04, 20), brass);
    base.position.set(e.x, p.y + 0.02, e.z);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), brass);
    knob.position.set(e.x, p.y + 0.97, e.z);
    scene.add(post, base, knob);
  }
  const mid = front.clone(); mid.y = p.y + 0.72;
  const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(ends[0].x, p.y + 0.9, ends[0].z), mid, new THREE.Vector3(ends[1].x, p.y + 0.9, ends[1].z)]);
  scene.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 20, 0.022, 8), red));
  blockers.push(new THREE.Box3().setFromPoints([...ends.map((e) => e.clone().setY(p.y)), ...ends.map((e) => e.clone().setY(p.y + 1)), p.clone()]));
}

// Stars on a far sphere and Earth low on one side, seen through the open windows.
function addSky(scene, centre) {
  const n = 3000, pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = 900;
    const s = Math.sqrt(1 - u * u);
    pos.set([Math.cos(a) * s * r, u * r, Math.sin(a) * s * r], i * 3);
    const b = 0.5 + Math.random() * 0.5, warm = Math.random() < 0.2;
    col.set([b, b * (warm ? 0.85 : 0.95), b * (warm ? 0.7 : 1)], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const stars = new THREE.Points(geo, new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, vertexColors: true, fog: false, toneMapped: false }));
  stars.position.copy(centre);
  scene.add(stars);

  const c = document.createElement('canvas');
  c.width = 1024; c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#0d3b7a'; g.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 260; i++) { // land and cloud blobs
    const land = i < 90;
    g.fillStyle = land ? `rgba(${60 + Math.random() * 40},${110 + Math.random() * 40},${60 + Math.random() * 30},0.8)` : `rgba(255,255,255,${0.25 + Math.random() * 0.35})`;
    g.beginPath(); g.ellipse(Math.random() * 1024, 60 + Math.random() * 392, (land ? 30 : 20) + Math.random() * 60, 8 + Math.random() * (land ? 40 : 14), Math.random() * 3, 0, Math.PI * 2); g.fill();
  }
  const earthTex = new THREE.CanvasTexture(c);
  earthTex.colorSpace = THREE.SRGBColorSpace;
  const earth = new THREE.Mesh(new THREE.SphereGeometry(320, 64, 32), new THREE.MeshBasicMaterial({ map: earthTex }));
  earth.position.set(centre.x + 120, centre.y - 360, centre.z - 420);
  earth.rotation.z = 0.4;
  scene.add(earth);
  const glow = new THREE.Mesh(new THREE.SphereGeometry(334, 64, 32), new THREE.MeshBasicMaterial({ color: 0x4aa8ff, transparent: true, opacity: 0.18, side: THREE.BackSide }));
  glow.position.copy(earth.position);
  scene.add(glow);
}

// Splits the station's meshes into world-space tiles (invisible) for fast raycasts.
function tileMeshes(root, size) {
  const buckets = new Map();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  root.updateMatrixWorld(true);
  root.traverse((m) => {
    if (!m.isMesh) return;
    const geo = m.geometry, pos = geo.attributes.position, idx = geo.index;
    const count = idx ? idx.count : pos.count;
    for (let i = 0; i < count; i += 3) {
      const ia = idx ? idx.getX(i) : i, ib = idx ? idx.getX(i + 1) : i + 1, ic = idx ? idx.getX(i + 2) : i + 2;
      a.fromBufferAttribute(pos, ia).applyMatrix4(m.matrixWorld);
      b.fromBufferAttribute(pos, ib).applyMatrix4(m.matrixWorld);
      c.fromBufferAttribute(pos, ic).applyMatrix4(m.matrixWorld);
      const x0 = Math.floor(Math.min(a.x, b.x, c.x) / size), x1 = Math.floor(Math.max(a.x, b.x, c.x) / size);
      const z0 = Math.floor(Math.min(a.z, b.z, c.z) / size), z1 = Math.floor(Math.max(a.z, b.z, c.z) / size);
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
        const key = `${x},${z}`;
        if (!buckets.has(key)) buckets.set(key, []);
        buckets.get(key).push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
      }
    }
  });
  const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  return [...buckets.values()].map((arr) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
    g.computeBoundingSphere(); g.computeBoundingBox();
    const mesh = new THREE.Mesh(g, mat);
    mesh.updateMatrixWorld(true);
    return mesh;
  });
}
