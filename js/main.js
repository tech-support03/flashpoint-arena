import * as THREE from 'three';
import { MAPS } from './maps.js';
import { WEAPONS, PRIMARIES, PISTOL, ARSENAL_ORDER, ARSENAL_KILLS, falloff, buildGunModel } from './weapons.js';
import * as audio from './audio.js';

const $ = id => document.getElementById(id);
const now = () => performance.now();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const angLerp = (a, b, t) => { let d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; return a + d * t; };

const PEER_PREFIX = 'flashpoint-arena-v1-';
const PEER_OPTS = { debug: 0, config: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }, { urls: 'stun:global.stun.twilio.com:3478' }] } };
const TEAM_COLORS = [0xe8692c, 0x2ca8e8], FFA_COLOR = 0xd8434b, TEAM_NAMES = ['Ember', 'Tide'];
const MAX_PLAYERS = 12, RESPAWN_MS = 3500, SPAWN_PROT_MS = 1200;

// ---------------------------------------------------------------- settings
const settings = Object.assign({ name: 'Player' + Math.floor(Math.random() * 900 + 100), primary: 0, sens: 1.0, fov: 85, vol: 0.6 },
  JSON.parse(localStorage.getItem('fp_settings') || '{}'));
const saveSettings = () => localStorage.setItem('fp_settings', JSON.stringify(settings));
audio.setVolume(settings.vol);

// ---------------------------------------------------------------- renderer
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.autoClear = false;
$('game').appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(settings.fov, innerWidth / innerHeight, 0.05, 500);
camera.rotation.order = 'YXZ';
scene.add(camera);
const hemi = new THREE.HemisphereLight(0xdfefff, 0x6b5a45, 1.5); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff1d6, 2.4);
sun.position.set(40, 70, 25); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 1, far: 200 });
sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.03;
scene.add(sun);

const vmScene = new THREE.Scene();
const vmCamera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.01, 10);
vmScene.add(new THREE.HemisphereLight(0xffffff, 0x555555, 1.8));
const vmLight = new THREE.DirectionalLight(0xffffff, 2); vmLight.position.set(1, 2, 1.5); vmScene.add(vmLight);
const vmRoot = new THREE.Group(); vmScene.add(vmRoot);
let vmGun = null;
const VM_SCALE = 0.6;

addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = vmCamera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix(); vmCamera.updateProjectionMatrix();
});

function makeGridTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 900; i++) { const v = 225 + Math.random() * 30 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(Math.random() * 128, Math.random() * 128, 2, 2); }
  g.strokeStyle = 'rgba(0,0,0,0.16)'; g.lineWidth = 3; g.strokeRect(0, 0, 128, 128);
  g.strokeStyle = 'rgba(0,0,0,0.06)'; g.lineWidth = 1; g.beginPath(); g.moveTo(64, 0); g.lineTo(64, 128); g.moveTo(0, 64); g.lineTo(128, 64); g.stroke();
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
const gridTex = makeGridTex();

function boxGeo(w, h, d) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) { const i = f * 4 + v; uv.setXY(i, uv.getX(i) * dims[f][0] / 2, uv.getY(i) * dims[f][1] / 2); }
  return g;
}

// ---------------------------------------------------------------- map
let mapGroup = null, boxes = [], curMap = null;
function loadMap(key) {
  if (mapGroup) { scene.remove(mapGroup); mapGroup.traverse(o => o.geometry && o.geometry.dispose()); }
  curMap = MAPS[key] || MAPS.quarry;
  mapGroup = new THREE.Group(); boxes = [];
  const mats = {};
  for (const b of curMap.boxes) {
    const mat = mats[b.c] || (mats[b.c] = new THREE.MeshStandardMaterial({ color: curMap.palette[b.c] ?? 0x888888, map: gridTex, roughness: 0.92, metalness: 0.02 }));
    const mesh = new THREE.Mesh(boxGeo(b.w, b.h, b.d), mat);
    mesh.position.set(b.x, b.y + b.h / 2, b.z);
    mesh.castShadow = b.c !== 'ground'; mesh.receiveShadow = true;
    mapGroup.add(mesh);
    boxes.push({ min: new THREE.Vector3(b.x - b.w / 2, b.y, b.z - b.d / 2), max: new THREE.Vector3(b.x + b.w / 2, b.y + b.h, b.z + b.d / 2) });
  }
  scene.add(mapGroup);
  scene.background = new THREE.Color(curMap.sky);
  scene.fog = new THREE.Fog(curMap.sky, curMap.fogNear, curMap.fogFar);
  hemi.color.set(curMap.sky); sun.color.set(curMap.sun);
}

// ---------------------------------------------------------------- physics
const PR = 0.35, STEP = 0.55, GRAV = 20;
function overlaps(px, py, pz, h, b) {
  return px + PR > b.min.x && px - PR < b.max.x && pz + PR > b.min.z && pz - PR < b.max.z && py + h > b.min.y && py < b.max.y;
}
function freeAt(px, py, pz, h) { for (const b of boxes) if (overlaps(px, py, pz, h, b)) return false; return true; }
function moveAxis(e, ax, d, canStep) {
  if (d === 0) return;
  const p = e.pos; p[ax] += d;
  for (const b of boxes) {
    if (!overlaps(p.x, p.y, p.z, e.h, b)) continue;
    if (ax === 'y') {
      if (d < 0) { p.y = b.max.y; e.grounded = true; } else p.y = b.min.y - e.h;
      e.vel.y = 0;
    } else {
      const up = b.max.y - p.y;
      if (canStep && up > 0 && up <= STEP && freeAt(p.x, b.max.y + 0.001, p.z, e.h)) { p.y = b.max.y + 0.001; continue; }
      p[ax] = d > 0 ? b.min[ax] - PR - 0.001 : b.max[ax] + PR + 0.001;
      e.vel[ax] = 0;
    }
  }
}
function moveEntity(e, dt) {
  const maxV = Math.max(Math.abs(e.vel.x), Math.abs(e.vel.y), Math.abs(e.vel.z));
  const steps = Math.max(1, Math.ceil(maxV * dt / 0.25)), sdt = dt / steps;
  const canStep = e.grounded;
  e.grounded = false;
  for (let s = 0; s < steps; s++) {
    moveAxis(e, 'x', e.vel.x * sdt, canStep);
    moveAxis(e, 'z', e.vel.z * sdt, canStep);
    moveAxis(e, 'y', e.vel.y * sdt, canStep);
  }
}

function rayAABB(o, d, min, max, maxT) {
  let t0 = 0, t1 = maxT;
  for (const a of ['x', 'y', 'z']) {
    const inv = 1 / d[a];
    let tn = (min[a] - o[a]) * inv, tf = (max[a] - o[a]) * inv;
    if (tn > tf) { const t = tn; tn = tf; tf = t; }
    if (tn > t0) t0 = tn; if (tf < t1) t1 = tf;
    if (t0 > t1) return Infinity;
  }
  return t0;
}
function fixDir(d) { if (d.x === 0) d.x = 1e-9; if (d.y === 0) d.y = 1e-9; if (d.z === 0) d.z = 1e-9; return d; }
function rayMap(o, d, maxT) { let best = maxT; for (const b of boxes) { const t = rayAABB(o, d, b.min, b.max, best); if (t < best) best = t; } return best; }
function los(a, b) {
  const d = new THREE.Vector3().subVectors(b, a); const dist = d.length(); d.divideScalar(dist); fixDir(d);
  return rayMap(a, d, dist) >= dist - 0.05;
}
function hitboxes(pos, crouch) {
  const bodyTop = crouch ? 0.85 : 1.38, headTop = bodyTop + 0.47;
  return [
    { head: true, min: new THREE.Vector3(pos.x - 0.25, pos.y + bodyTop, pos.z - 0.25), max: new THREE.Vector3(pos.x + 0.25, pos.y + headTop, pos.z + 0.25) },
    { head: false, min: new THREE.Vector3(pos.x - 0.4, pos.y, pos.z - 0.4), max: new THREE.Vector3(pos.x + 0.4, pos.y + bodyTop, pos.z + 0.4) },
  ];
}

// ---------------------------------------------------------------- game state
const G = { inGame: false, isHost: false, offline: false, myId: null, cfg: null, code: null, timeLeft: 0, ended: false };
const players = new Map(); // id -> view of every player (self included)
const me = {
  pos: new THREE.Vector3(), vel: new THREE.Vector3(), h: 1.8, eye: 1.62, grounded: false, crouch: false, yaw: 0, pitch: 0,
  alive: false, hp: 100, loadout: [0, PISTOL], slot: 0, ammo: {}, reloadEnd: 0, nextFire: 0, ads: 0, slideT: 0, sprint: false,
  swapEnd: 0, clickQueued: false, level: 0, nextStep: 0, deathAt: 0, killerName: '', fellOut: false, kick: 0, bob: 0, landT: 0, airborneVy: 0,
};
const myTeam = () => players.get(G.myId)?.team ?? 0;
const isFriend = p => G.cfg?.mode === 'tdm' && p.team === myTeam();

// ---------------------------------------------------------------- input
const keys = {};
let mouseL = false, mouseR = false;
const locked = () => document.pointerLockElement === renderer.domElement;
function requestLock() {
  audio.init();
  try {
    const p = renderer.domElement.requestPointerLock({ unadjustedMovement: true });
    if (p && p.catch) p.catch(() => { try { renderer.domElement.requestPointerLock(); } catch (e) { } });
  } catch (e) { renderer.domElement.requestPointerLock(); }
}
document.addEventListener('pointerlockchange', () => {
  if (locked()) { $('pause').classList.add('hidden'); }
  else if (G.inGame) { showPause(); mouseL = mouseR = false; for (const k in keys) keys[k] = false; }
});
renderer.domElement.addEventListener('click', () => { if (G.inGame && !locked()) requestLock(); });
addEventListener('keydown', e => {
  if (!G.inGame) return;
  if (e.code === 'Tab') { e.preventDefault(); $('scoreboard').classList.remove('hidden'); renderBoard(); return; }
  if (!locked()) return;
  if (e.code === 'Space') e.preventDefault();
  if (keys[e.code]) return;
  keys[e.code] = true;
  if (e.code === 'KeyR') startReload();
  if (e.code === 'Digit1') swapTo(0);
  if (e.code === 'Digit2') swapTo(1);
  if (e.code === 'KeyQ') swapTo(me.slot ? 0 : 1);
  if (e.code === 'KeyC') tryStartSlide();
});
addEventListener('keyup', e => { keys[e.code] = false; if (e.code === 'Tab') $('scoreboard').classList.add('hidden'); });
addEventListener('mousedown', e => {
  if (!locked()) return;
  if (e.button === 0) { mouseL = true; me.clickQueued = true; }
  if (e.button === 2) mouseR = true;
});
addEventListener('mouseup', e => { if (e.button === 0) mouseL = false; if (e.button === 2) mouseR = false; });
addEventListener('contextmenu', e => e.preventDefault());
addEventListener('mousemove', e => {
  if (!locked() || !me.alive) return;
  const fovScale = camera.fov / settings.fov;
  const s = 0.0021 * settings.sens * fovScale;
  me.yaw -= e.movementX * s;
  me.pitch = clamp(me.pitch - e.movementY * s, -1.54, 1.54);
});
addEventListener('blur', () => { for (const k in keys) keys[k] = false; mouseL = mouseR = false; });

// ---------------------------------------------------------------- weapons (local)
const curW = () => me.loadout[me.slot] ?? me.loadout[0];
const wdef = () => WEAPONS[curW()];
function refillAll() { me.ammo = {}; for (const w of me.loadout) me.ammo[w] = WEAPONS[w].mag; me.reloadEnd = 0; }
function applyLoadout() {
  me.loadout = G.cfg.mode === 'arsenal' ? [ARSENAL_ORDER[Math.min(me.level, ARSENAL_ORDER.length - 1)]] : [settings.primary, PISTOL];
  me.slot = 0; refillAll(); me.swapEnd = now() + 300; buildViewmodel();
}
function swapTo(s) {
  if (s >= me.loadout.length || s === me.slot || !me.alive) return;
  me.slot = s; me.reloadEnd = 0; me.swapEnd = now() + 320; audio.swap(); buildViewmodel();
}
function startReload() {
  const w = wdef();
  if (me.reloadEnd || me.ammo[curW()] >= w.mag || !me.alive) return;
  me.reloadEnd = now() + w.reload * 1000; audio.reload(w.reload);
}
function tryStartSlide() {
  if (me.sprint && me.grounded && me.slideT <= 0) {
    const hs = Math.hypot(me.vel.x, me.vel.z) || 1;
    const sp = Math.max(hs, 12.5);
    me.vel.x = me.vel.x / hs * sp; me.vel.z = me.vel.z / hs * sp;
    me.slideT = 0.85; me.crouch = true; audio.step(0.3);
  }
}

// Viewmodel
const flashTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,230,1)'); gr.addColorStop(0.3, 'rgba(255,200,80,0.9)'); gr.addColorStop(1, 'rgba(255,120,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
})();
const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
flash.visible = false; flash.renderOrder = 20;
let flashUntil = 0;
function buildViewmodel() {
  if (vmGun) vmRoot.remove(vmGun.group);
  vmGun = buildGunModel(wdef());
  vmGun.group.scale.setScalar(VM_SCALE);
  vmRoot.add(vmGun.group);
  vmGun.muzzle.add(flash);
}

// ---------------------------------------------------------------- effects
const tracers = [], impacts = [];
const tracerMat = new THREE.LineBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0.9 });
function addTracer(a, b) {
  const geo = new THREE.BufferGeometry().setFromPoints([a, b]);
  const line = new THREE.Line(geo, tracerMat.clone());
  scene.add(line); tracers.push({ obj: line, until: now() + 70 });
}
const impactGeo = new THREE.BoxGeometry(0.08, 0.08, 0.08);
function addImpact(p, blood) {
  const m = new THREE.Mesh(impactGeo, new THREE.MeshBasicMaterial({ color: blood ? 0xd62828 : 0x2a2a2a, transparent: true }));
  m.position.copy(p); scene.add(m);
  impacts.push({ obj: m, born: now(), life: blood ? 350 : 4000, grow: blood ? 5 : 0 });
  if (impacts.length > 80) { const o = impacts.shift(); scene.remove(o.obj); o.obj.material.dispose(); }
}
function updateFx() {
  const t = now();
  for (let i = tracers.length - 1; i >= 0; i--) {
    const tr = tracers[i];
    if (t > tr.until) { scene.remove(tr.obj); tr.obj.geometry.dispose(); tr.obj.material.dispose(); tracers.splice(i, 1); }
  }
  for (let i = impacts.length - 1; i >= 0; i--) {
    const im = impacts[i], age = (t - im.born) / im.life;
    if (age >= 1) { scene.remove(im.obj); im.obj.material.dispose(); impacts.splice(i, 1); continue; }
    im.obj.material.opacity = 1 - age * age;
    if (im.grow) im.obj.scale.setScalar(1 + age * im.grow);
  }
}

// ---------------------------------------------------------------- avatars
function makeNameTag(text, color) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d');
  g.font = 'bold 34px "Chakra Petch", sans-serif'; g.textAlign = 'center';
  g.lineWidth = 6; g.strokeStyle = 'rgba(0,0,0,0.7)'; g.strokeText(text, 128, 44);
  g.fillStyle = '#' + color.toString(16).padStart(6, '0'); g.fillText(text, 128, 44);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true }));
  s.scale.set(1.6, 0.4, 1); s.position.y = 2.25; s.renderOrder = 5;
  return s;
}
function makeAvatar(p) {
  const color = G.cfg.mode === 'tdm' ? TEAM_COLORS[p.team] : FFA_COLOR;
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.6 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x23262d, roughness: 0.8 });
  const mk = (w, h, d, m, x, y, z, parent = body) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = true; parent.add(o); return o; };
  mk(0.24, 0.8, 0.3, dark, -0.15, 0.4, 0); mk(0.24, 0.8, 0.3, dark, 0.15, 0.4, 0);
  mk(0.72, 0.62, 0.4, mat, 0, 1.1, 0);
  mk(0.2, 0.55, 0.22, mat, -0.46, 1.1, -0.08);
  const head = new THREE.Group(); head.position.y = 1.62; body.add(head);
  mk(0.44, 0.44, 0.44, mat, 0, 0, 0, head);
  mk(0.36, 0.13, 0.06, new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0x66e0ff, emissiveIntensity: 0.8 }), 0, 0.03, -0.23, head);
  const arm = new THREE.Group(); arm.position.set(0.3, 1.3, 0); body.add(arm);
  mk(0.2, 0.2, 0.5, mat, 0, -0.05, -0.2, arm);
  mk(0.09, 0.12, 0.75, dark, -0.12, 0, -0.5, arm);
  const tag = makeNameTag(p.name || '?', color); root.add(tag);
  scene.add(root);
  return { root, body, head, arm, tag };
}
function removeAvatar(p) { if (p.av) { scene.remove(p.av.root); p.av = null; } }
function updateAvatars(dt) {
  const k = 1 - Math.exp(-dt * 16);
  for (const p of players.values()) {
    if (p.id === G.myId || !p.av) continue;
    if (p.pos.distanceToSquared(p.tpos) > 25) p.pos.copy(p.tpos); else p.pos.lerp(p.tpos, k);
    p.yaw = angLerp(p.yaw, p.tyaw, k);
    const av = p.av;
    av.root.position.copy(p.pos);
    av.root.rotation.y = p.yaw;
    av.head.rotation.x = p.pitch * 0.7;
    av.arm.rotation.x = p.pitch;
    const cs = p.crouch ? 0.68 : 1;
    av.body.scale.y = lerp(av.body.scale.y, cs, k);
    av.tag.position.y = 2.25 * av.body.scale.y;
    av.tag.visible = isFriend(p);
    if (p.alive) { av.root.visible = true; av.body.rotation.x = 0; av.body.position.y = 0; }
    else {
      const a = (now() - p.deathT) / 1000;
      av.root.visible = a < 1.6;
      av.body.rotation.x = -Math.min(1, a * 2.5) * Math.PI / 2;
      av.body.position.y = -Math.max(0, a - 0.8) * 0.6;
    }
  }
}

// ---------------------------------------------------------------- local player update
function updateLocal(dt, t) {
  const w = wdef(), wi = curW();
  const input = locked();
  if (!me.alive) {
    vmRoot.visible = false;
    return;
  }
  vmRoot.visible = true;
  let fx = 0, fz = 0;
  if (input) { if (keys.KeyW) fz += 1; if (keys.KeyS) fz -= 1; if (keys.KeyD) fx += 1; if (keys.KeyA) fx -= 1; }
  const wantAds = input && mouseR && !me.reloadEnd && t > me.swapEnd;
  me.ads = clamp(me.ads + (wantAds ? 1 : -1) * dt / (w.scope ? 0.22 : 0.15), 0, 1);
  me.sprint = input && !!keys.ShiftLeft && fz > 0 && me.slideT <= 0 && !keys.KeyC && me.ads < 0.2 && !mouseL;

  const wantCrouch = (input && keys.KeyC) || me.slideT > 0;
  if (wantCrouch) me.crouch = true;
  else if (me.crouch && freeAt(me.pos.x, me.pos.y, me.pos.z, 1.8)) me.crouch = false;
  me.h = me.crouch ? 1.2 : 1.8;
  me.eye += ((me.crouch ? 1.02 : 1.62) - me.eye) * Math.min(1, dt * 14);

  const sin = Math.sin(me.yaw), cos = Math.cos(me.yaw);
  let wx = -sin * fz + cos * fx, wz = -cos * fz - sin * fx;
  const len = Math.hypot(wx, wz); if (len > 0) { wx /= len; wz /= len; }
  let speed = 6.2 * (w.moveMul || 1);
  if (me.sprint) speed *= 1.42;
  if (me.crouch) speed *= 0.5;
  speed *= 1 - 0.4 * me.ads;

  if (me.slideT > 0) {
    me.slideT -= dt;
    if (me.grounded) { const f = Math.exp(-dt * 1.5); me.vel.x *= f; me.vel.z *= f; }
    if (Math.hypot(me.vel.x, me.vel.z) < 5) me.slideT = 0;
  } else if (me.grounded || len > 0) {
    const kk = 1 - Math.exp(-(me.grounded ? 14 : 2.2) * dt);
    me.vel.x += (wx * speed - me.vel.x) * kk; me.vel.z += (wz * speed - me.vel.z) * kk;
  }
  if (input && keys.Space && me.grounded) {
    me.vel.y = 7.3; me.grounded = false; audio.jump();
    if (me.slideT > 0) { me.slideT = 0; }
  }
  me.vel.y -= GRAV * dt;
  const wasGrounded = me.grounded, vyBefore = me.vel.y;
  moveEntity(me, dt);
  if (!wasGrounded && me.grounded && vyBefore < -6) { me.landT = 1; audio.step(0.25); }

  if (me.pos.y < -30 && !me.fellOut) { me.fellOut = true; sendHost({ t: 'suicide' }); }

  // footsteps
  const hs = Math.hypot(me.vel.x, me.vel.z);
  if (me.grounded && hs > 3 && me.slideT <= 0 && !me.crouch && t > me.nextStep) { audio.step(0.08); me.nextStep = t + (me.sprint ? 280 : 380); }
  me.bob += dt * hs * (me.grounded ? 1.6 : 0);

  // weapon
  if (me.reloadEnd && t >= me.reloadEnd) { me.ammo[wi] = w.mag; me.reloadEnd = 0; }
  if (input && ((w.auto && mouseL) || me.clickQueued)) tryFire(t);
  me.clickQueued = false;
  if (me.ammo[wi] <= 0 && !me.reloadEnd && t > me.nextFire) startReload();
}

const _o = new THREE.Vector3(), _f = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3();
function tryFire(t) {
  const wi = curW(), w = WEAPONS[wi];
  if (!me.alive || t < me.nextFire || t < me.swapEnd || me.reloadEnd) return;
  if (me.ammo[wi] <= 0) { audio.empty(); me.nextFire = t + 250; startReload(); return; }
  me.nextFire = t + w.interval; me.ammo[wi]--;
  me.sprint = false;
  let spread = lerp(w.hip, w.ads, me.ads);
  const hs = Math.hypot(me.vel.x, me.vel.z);
  spread += w.moveSpread * Math.min(1, hs / 6) + (me.grounded ? 0 : 0.05);
  if (w.scope && me.ads < 0.9) spread = Math.max(spread, w.hip);
  if (me.crouch && me.slideT <= 0) spread *= 0.8;

  camera.updateMatrixWorld();
  camera.getWorldPosition(_o);
  _f.set(0, 0, -1).applyQuaternion(camera.quaternion);
  _r.set(1, 0, 0).applyQuaternion(camera.quaternion);
  _u.set(0, 1, 0).applyQuaternion(camera.quaternion);
  const muzzle = _o.clone().addScaledVector(_r, me.ads > 0.5 ? 0 : 0.2).addScaledVector(_u, -0.15).addScaledVector(_f, 0.7);
  const dmgBy = new Map(), headBy = new Set();
  let firstEnd = null;
  for (let i = 0; i < w.pellets; i++) {
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * spread;
    const dir = _f.clone().addScaledVector(_r, Math.cos(a) * r).addScaledVector(_u, Math.sin(a) * r).normalize();
    fixDir(dir);
    let best = rayMap(_o, dir, 400), bestP = null, bestHead = false;
    for (const p of players.values()) {
      if (p.id === G.myId || !p.alive || isFriend(p)) continue;
      for (const hb of hitboxes(p.pos, p.crouch)) {
        const tt = rayAABB(_o, dir, hb.min, hb.max, best);
        if (tt < best) { best = tt; bestP = p; bestHead = hb.head; }
      }
    }
    const end = _o.clone().addScaledVector(dir, best);
    if (bestP) {
      const d = w.dmg * falloff(w, best) * (bestHead ? w.head : 1);
      dmgBy.set(bestP.id, (dmgBy.get(bestP.id) || 0) + d);
      if (bestHead) headBy.add(bestP.id);
      addImpact(end, true);
    } else if (best < 400) addImpact(end.addScaledVector(dir, -0.03), false);
    if (!firstEnd) firstEnd = end;
    if (i < 3) addTracer(muzzle, end);
  }
  let anyHead = false;
  for (const [id, d] of dmgBy) {
    const head = headBy.has(id); anyHead ||= head;
    sendHost({ t: 'hit', target: id, dmg: Math.round(d), head, w: wi });
  }
  if (dmgBy.size) showHitmarker(anyHead);
  sendHost({ t: 'shot', a: v3a(muzzle), b: v3a(firstEnd), w: wi });
  audio.shot(w.id, 1);
  const rc = w.recoil * (1 - me.ads * 0.35) * (me.crouch ? 0.8 : 1);
  me.pitch = clamp(me.pitch + rc, -1.54, 1.54);
  me.yaw += (Math.random() - 0.5) * rc * 0.6;
  me.kick = 1;
  flash.visible = !(w.scope && me.ads > 0.9);
  flash.scale.setScalar(0.12 + Math.random() * 0.08 + (w.id === 'sg' || w.id === 'sr' ? 0.08 : 0));
  flashUntil = t + 45;
}
const v3a = v => [+v.x.toFixed(2), +v.y.toFixed(2), +v.z.toFixed(2)];

// ---------------------------------------------------------------- camera / viewmodel
function updateCamera(dt, t) {
  const w = wdef();
  if (me.alive) {
    camera.position.set(me.pos.x, me.pos.y + me.eye, me.pos.z);
    camera.rotation.set(me.pitch, me.yaw, me.slideT > 0 ? 0.05 : 0);
  } else {
    const a = Math.min(1, (t - me.deathAt) / 800);
    camera.position.set(me.pos.x, me.pos.y + lerp(me.eye, 3.2, a), me.pos.z);
    camera.rotation.set(lerp(me.pitch, -0.9, a), me.yaw, 0);
  }
  let fov = lerp(settings.fov, w.scope ? w.adsFov : lerp(settings.fov, w.adsFov, 0.9), me.alive ? me.ads : 0);
  if (me.sprint) fov += 4;
  if (me.slideT > 0) fov += 7;
  if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = lerp(camera.fov, fov, Math.min(1, dt * 18)); camera.updateProjectionMatrix(); }

  // Viewmodel
  if (!vmGun) return;
  const scoped = w.scope && me.ads > 0.85;
  vmRoot.visible = me.alive && !scoped;
  $('scope').classList.toggle('on', me.alive && scoped);
  const hip = new THREE.Vector3(0.15, -0.15, -0.36);
  const ads = new THREE.Vector3(0, -(vmGun.sightY + 0.004) * VM_SCALE, w.id === 'pi' ? -0.3 : -0.24);
  const p = hip.lerp(ads, me.ads);
  const hs = Math.hypot(me.vel.x, me.vel.z);
  const bobAmt = (me.grounded ? Math.min(1, hs / 7) : 0) * (1 - me.ads * 0.9);
  p.x += Math.sin(me.bob) * 0.012 * bobAmt;
  p.y += Math.abs(Math.cos(me.bob)) * 0.012 * bobAmt - me.landT * 0.03;
  me.kick = Math.max(0, me.kick - dt * 12);
  me.landT = Math.max(0, me.landT - dt * 5);
  p.z += me.kick * (w.id === 'sg' || w.id === 'sr' ? 0.07 : 0.03);
  const g = vmGun.group;
  g.position.copy(p);
  let rx = me.kick * 0.08, ry = 0, rz = 0;
  if (me.sprint) { rx -= 0.25; ry += 0.55; g.position.x -= 0.04; g.position.y -= 0.03; }
  if (me.reloadEnd) { const r = 1 - (me.reloadEnd - t) / (w.reload * 1000); const s = Math.sin(clamp(r, 0, 1) * Math.PI); rx -= 0.5 * s; rz += 0.4 * s; g.position.y -= 0.08 * s; }
  if (t < me.swapEnd) { const s = (me.swapEnd - t) / 320; g.position.y -= 0.25 * s; rx -= 0.6 * s; }
  g.rotation.x = lerp(g.rotation.x, rx, Math.min(1, dt * 15));
  g.rotation.y = lerp(g.rotation.y, ry, Math.min(1, dt * 12));
  g.rotation.z = lerp(g.rotation.z, rz, Math.min(1, dt * 12));
  if (t > flashUntil) flash.visible = false;
}

// ---------------------------------------------------------------- HUD
const hudCache = {};
const setText = (id, v) => { if (hudCache[id] !== v) { hudCache[id] = v; $(id).textContent = v; } };
function fmtTime(s) { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
function showHitmarker(head) {
  const h = $('hitmarker'); h.classList.remove('show', 'head'); void h.offsetWidth; h.classList.add('show'); if (head) h.classList.add('head');
  head ? audio.headshot() : audio.hit();
}
let noticeTimer = 0;
function notice(text, cls = '') {
  const n = $('notice'); n.textContent = text; n.className = 'show ' + cls;
  clearTimeout(noticeTimer); noticeTimer = setTimeout(() => n.className = '', 1600);
}
function feed(html) {
  const el = document.createElement('div'); el.className = 'feed'; el.innerHTML = html;
  $('killfeed').prepend(el);
  setTimeout(() => el.remove(), 6000);
  while ($('killfeed').children.length > 6) $('killfeed').lastChild.remove();
}
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function nameHtml(p) {
  if (!p) return '<b>?</b>';
  const c = G.cfg.mode === 'tdm' ? TEAM_COLORS[p.team] : (p.id === G.myId ? 0xffd166 : 0xffffff);
  return `<b style="color:#${c.toString(16).padStart(6, '0')}">${esc(p.name)}</b>`;
}
function teamScores() { const s = [0, 0]; for (const p of players.values()) s[p.team] += p.kills || 0; return s; }

function updateHUD(t) {
  const w = wdef(), wi = curW();
  setText('hpnum', String(Math.ceil(me.hp)));
  $('hpfill').style.width = clamp(me.hp, 0, 100) + '%';
  $('hpfill').style.background = me.hp > 60 ? '#e9f5ee' : me.hp > 30 ? '#ffc857' : '#ff5a5a';
  setText('mag', String(me.ammo[wi] ?? 0));
  setText('magmax', '/' + w.mag);
  setText('wname', w.name + (me.loadout.length > 1 ? `  [${me.slot + 1}]` : ''));
  const rf = $('reloadfill');
  if (me.reloadEnd) { $('reloadbar').style.opacity = 1; rf.style.width = (100 * (1 - (me.reloadEnd - t) / (w.reload * 1000))) + '%'; }
  else $('reloadbar').style.opacity = 0;
  setText('timer', fmtTime(G.timeLeft));

  const mode = G.cfg.mode, lim = G.cfg.limit;
  if (mode === 'tdm') {
    const s = teamScores(), mt = myTeam();
    setText('scoreA', `${TEAM_NAMES[mt]} ${s[mt]}`); setText('scoreB', `${s[1 - mt]} ${TEAM_NAMES[1 - mt]}`);
    $('scoreA').style.color = '#' + TEAM_COLORS[mt].toString(16); $('scoreB').style.color = '#' + TEAM_COLORS[1 - mt].toString(16);
    setText('modeinfo', `Team Deathmatch · first to ${lim}`);
  } else if (mode === 'ffa') {
    const mine = players.get(G.myId)?.kills || 0;
    let lead = 0; for (const p of players.values()) if (p.id !== G.myId) lead = Math.max(lead, p.kills || 0);
    setText('scoreA', `You ${mine}`); setText('scoreB', `${lead} Best`);
    $('scoreA').style.color = '#ffd166'; $('scoreB').style.color = '#fff';
    setText('modeinfo', `Free-for-All · first to ${lim}`);
  } else {
    let lead = 0; for (const p of players.values()) if (p.id !== G.myId) lead = Math.max(lead, p.level || 0);
    setText('scoreA', `Tier ${Math.min(me.level + 1, ARSENAL_ORDER.length)}/${ARSENAL_ORDER.length}`); setText('scoreB', `Best ${Math.min(lead + 1, ARSENAL_ORDER.length)}`);
    $('scoreA').style.color = '#ffd166'; $('scoreB').style.color = '#fff';
    const nxt = me.level < ARSENAL_ORDER.length - 1 ? `next: ${WEAPONS[ARSENAL_ORDER[me.level + 1]].name}` : 'final weapon, 1 kill to win';
    setText('modeinfo', `Arsenal · ${nxt}`);
  }

  // Crosshair spread
  let spread = lerp(w.hip, w.ads, me.ads) + w.moveSpread * Math.min(1, Math.hypot(me.vel.x, me.vel.z) / 6) + (me.grounded ? 0 : 0.05);
  const px = spread * (innerHeight / 2) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const gap = clamp(px, 3, 120);
  const ch = $('crosshair');
  ch.style.setProperty('--gap', gap + 'px');
  ch.style.opacity = me.alive && me.ads < 0.5 && !me.sprint ? 1 : 0;

  // Death screen
  if (!me.alive && me.deathAt) {
    $('death').classList.remove('hidden');
    setText('respawnin', G.ended ? '' : `Respawning in ${Math.max(0, Math.ceil((me.deathAt + RESPAWN_MS - t) / 1000))}`);
  } else $('death').classList.add('hidden');
  $('vignette').style.opacity = clamp((100 - me.hp) / 120, 0, 0.6);
}

function renderBoard() {
  const list = [...players.values()].sort((a, b) => (G.cfg.mode === 'arsenal' ? (b.level - a.level) * 1000 : 0) + (b.kills - a.kills) || a.deaths - b.deaths);
  const row = p => `<tr class="${p.id === G.myId ? 'me' : ''}"><td>${nameHtml(p)}</td>${G.cfg.mode === 'arsenal' ? `<td>${Math.min(p.level + 1, ARSENAL_ORDER.length)}</td>` : ''}<td>${p.kills}</td><td>${p.deaths}</td><td>${(p.kills / Math.max(1, p.deaths)).toFixed(2)}</td></tr>`;
  const head = `<tr><th>Player</th>${G.cfg.mode === 'arsenal' ? '<th>Tier</th>' : ''}<th>K</th><th>D</th><th>K/D</th></tr>`;
  let html = `<div class="sbtitle">${MODE_NAMES[G.cfg.mode]} · ${curMap.name}${G.code ? ` · Room <b>${G.code}</b>` : ''}</div>`;
  if (G.cfg.mode === 'tdm') {
    const s = teamScores();
    for (const tm of [0, 1]) html += `<div class="sbteam" style="color:#${TEAM_COLORS[tm].toString(16)}">${TEAM_NAMES[tm]} · ${s[tm]}</div><table>${head}${list.filter(p => p.team === tm).map(row).join('')}</table>`;
  } else html += `<table>${head}${list.map(row).join('')}</table>`;
  $('scoreboard').innerHTML = html;
  return html;
}
const MODE_NAMES = { ffa: 'Free-for-All', tdm: 'Team Deathmatch', arsenal: 'Arsenal' };

// ---------------------------------------------------------------- client message handling
function clientHandle(m) {
  switch (m.t) {
    case 'welcome': startGame(m.cfg, m.id); break;
    case 'snap': onSnap(m); break;
    case 'shot': {
      if (m.id === G.myId) break;
      const a = new THREE.Vector3(...m.a), b = new THREE.Vector3(...m.b);
      addTracer(a, b); addImpact(b, false);
      const d = a.distanceTo(camera.position);
      const rel = Math.atan2(a.x - camera.position.x, a.z - camera.position.z) - me.yaw - Math.PI;
      audio.shot(WEAPONS[m.w]?.id, 1 / (1 + d / 10), -Math.sin(rel) * 0.8);
      break;
    }
    case 'hurt': {
      const p = players.get(m.id); if (p) p.hp = m.hp;
      if (m.id === G.myId) {
        if (m.hp < me.hp) { audio.hurt(); flashDamage(m.fp); }
        me.hp = m.hp;
      }
      break;
    }
    case 'kill': {
      const k = players.get(m.k), v = players.get(m.v);
      if (v) { v.alive = false; v.deathT = now(); }
      const wname = WEAPONS[m.w]?.name || '';
      feed(m.k === m.v || !k ? `${nameHtml(v)} <span class="wpn">eliminated themselves</span>` :
        `${nameHtml(k)} <span class="wpn">[${esc(wname)}]${m.head ? ' ◎' : ''}</span> ${nameHtml(v)}`);
      if (m.v === G.myId) {
        me.alive = false; me.deathAt = now(); me.ads = 0; me.reloadEnd = 0;
        setText('killedby', m.k === m.v || !k ? 'You fell out of the arena' : `Eliminated by ${k.name}`);
      }
      if (m.k === G.myId && m.v !== G.myId) { audio.kill(); notice(m.head ? 'HEADSHOT ELIMINATION' : 'ELIMINATION', m.head ? 'head' : ''); }
      break;
    }
    case 'spawn': {
      const p = players.get(m.id);
      if (p) { p.alive = true; p.pos.set(...m.p); p.tpos.set(...m.p); }
      if (m.id === G.myId) {
        me.pos.set(...m.p); me.vel.set(0, 0, 0); me.alive = true; me.hp = 100; me.fellOut = false; me.deathAt = 0;
        me.yaw = m.yaw; me.pitch = 0; me.crouch = false; me.slideT = 0; me.ads = 0;
        if (typeof m.lv === 'number') me.level = m.lv;
        applyLoadout(); audio.spawn();
      }
      break;
    }
    case 'joined': feed(`${nameHtml(m)} <span class="wpn">joined</span>`); break;
    case 'left': feed(`<b>${esc(m.name)}</b> <span class="wpn">left</span>`); break;
    case 'end': G.ended = true; showEnd(m.text); break;
    case 'restart': G.ended = false; $('endscreen').classList.add('hidden'); me.level = 0; break;
  }
}
function flashDamage(fp) {
  const v = $('vignette'); v.classList.remove('hit'); void v.offsetWidth; v.classList.add('hit');
  if (!fp) return;
  const ang = Math.atan2(fp[0] - me.pos.x, fp[1] - me.pos.z);
  // angle of attacker relative to view direction (forward is -z at yaw 0)
  const rel = ang - (me.yaw + Math.PI);
  const ind = document.createElement('div'); ind.className = 'dmgind';
  ind.style.transform = `translate(-50%,-50%) rotate(${-rel}rad)`;
  $('dmgdir').appendChild(ind); setTimeout(() => ind.remove(), 1000);
}
function onSnap(m) {
  G.timeLeft = m.tl;
  const seen = new Set();
  for (const a of m.pl) {
    const [id, name, team, x, y, z, yaw, pitch, cr, w, hp, al, k, d, lv] = a;
    seen.add(id);
    let p = players.get(id);
    if (!p) {
      p = { id, name, team, pos: new THREE.Vector3(x, y, z), tpos: new THREE.Vector3(x, y, z), yaw, tyaw: yaw, pitch, crouch: false, alive: !!al, deathT: 0 };
      players.set(id, p);
      if (id !== G.myId) p.av = makeAvatar(p);
    }
    p.name = name; p.hp = hp; p.kills = k; p.deaths = d; p.level = lv; p.w = w;
    if (p.team !== team) { p.team = team; if (p.av) { removeAvatar(p); p.av = makeAvatar(p); } }
    if (id === G.myId) {
      if (lv !== me.level) { me.level = lv; if (G.cfg.mode === 'arsenal' && me.alive) { applyLoadout(); notice('NEW WEAPON: ' + wdef().name.toUpperCase()); } }
      if (me.alive) me.hp = hp;
      continue;
    }
    p.tpos.set(x, y, z); p.tyaw = yaw; p.pitch = pitch; p.crouch = !!cr;
    if (p.alive && !al) p.deathT = now();
    if (!p.alive && al) p.pos.set(x, y, z);
    p.alive = !!al;
  }
  for (const [id, p] of players) if (!seen.has(id)) { removeAvatar(p); players.delete(id); }
}
function showEnd(text) {
  const el = $('endscreen');
  el.innerHTML = `<div class="endtitle">${esc(text)}</div>${renderBoard()}<div class="endsub">Next match starting shortly…</div>`;
  el.classList.remove('hidden');
}

// ---------------------------------------------------------------- networking
let peer = null, hostConn = null;
function sendHost(m) {
  if (G.isHost) hostHandle('H', m);
  else if (hostConn && hostConn.open) hostConn.send(m);
}
let lastStateSent = 0;
function netTick(t) {
  if (G.isHost) {
    const r = H.players.get('H');
    if (r) { r.pos = [me.pos.x, me.pos.y, me.pos.z]; r.yaw = me.yaw; r.pitch = me.pitch; r.crouch = me.crouch; r.w = curW(); }
  } else if (t - lastStateSent > 45) {
    lastStateSent = t;
    sendHost({ t: 's', p: v3a(me.pos), y: +me.yaw.toFixed(3), pi: +me.pitch.toFixed(3), c: me.crouch ? 1 : 0, w: curW() });
  }
}

// ---- Host
const H = { players: new Map(), conns: new Map(), nextId: 1, nextBot: 1, endsAt: 0, ended: false, restartAt: 0, lastSnap: 0 };
function broadcast(m) {
  for (const c of H.conns.values()) if (c.open) try { c.send(m); } catch (e) { }
  clientHandle(m);
}
function sendTo(id, m) { if (id === 'H') clientHandle(m); else { const c = H.conns.get(id); if (c && c.open) c.send(m); } }
function newRec(id, name, team) {
  return { id, name, team, pos: [0, -100, 0], yaw: 0, pitch: 0, crouch: false, w: 0, hp: 100, alive: false, kills: 0, deaths: 0, level: 0, akills: 0, lastHit: 0, respawnAt: 0, prot: 0 };
}
function pickTeam() {
  if (G.cfg.mode !== 'tdm') return 0;
  const c = [0, 0]; for (const p of H.players.values()) c[p.team]++;
  return c[0] <= c[1] ? 0 : 1;
}
function pickSpawn(rec) {
  let best = null, bestScore = -1;
  for (const s of curMap.spawns) {
    let minD = 200;
    for (const o of H.players.values()) {
      if (o === rec || !o.alive || (G.cfg.mode === 'tdm' && o.team === rec.team)) continue;
      minD = Math.min(minD, Math.hypot(o.pos[0] - s[0], o.pos[2] - s[2]));
    }
    const score = minD + Math.random() * 10;
    if (score > bestScore) { bestScore = score; best = s; }
  }
  return best;
}
function hostSpawn(rec) {
  const s = pickSpawn(rec);
  rec.pos = [s[0], s[1] + 0.05, s[2]]; rec.hp = 100; rec.alive = true; rec.respawnAt = 0; rec.prot = now() + SPAWN_PROT_MS; rec.lastHit = 0;
  const yaw = Math.atan2(s[0], s[2]); // face toward the middle
  rec.yaw = yaw;
  if (rec.bot) { rec.bot.pos.set(...rec.pos); rec.bot.vel.set(0, 0, 0); rec.bot.target = null; rec.bot.wp = null; rec.bot.mag = 99; }
  broadcast({ t: 'spawn', id: rec.id, p: rec.pos, yaw, lv: rec.level });
}
function hostHandle(id, m) {
  const rec = H.players.get(id); if (!rec) return;
  switch (m.t) {
    case 's':
      if (Array.isArray(m.p) && m.p.length === 3) rec.pos = m.p.map(Number);
      rec.yaw = +m.y || 0; rec.pitch = +m.pi || 0; rec.crouch = !!m.c; rec.w = m.w | 0;
      break;
    case 'hit': applyDamage(String(m.target), +m.dmg || 0, id, !!m.head, m.w | 0); break;
    case 'shot': if (rec.alive) { const o = { t: 'shot', id, a: m.a, b: m.b, w: m.w | 0 }; for (const [cid, c] of H.conns) if (cid !== id && c.open) c.send(o); if (id !== 'H') clientHandle(o); } break;
    case 'suicide': applyDamage(id, 999, id, false, rec.w); break;
  }
}
function applyDamage(tid, dmg, aid, head, w) {
  const t = H.players.get(tid), a = H.players.get(aid);
  if (!t || !t.alive || H.ended) return;
  if (a && aid !== tid) {
    if (!a.alive) return;
    if (G.cfg.mode === 'tdm' && a.team === t.team) return;
    if (now() < t.prot) return;
  }
  dmg = clamp(dmg, 0, aid === tid ? 999 : 300);
  t.hp -= dmg; t.lastHit = now();
  if (t.bot && a && aid !== tid && !t.bot.target) { t.bot.target = a; t.bot.reactAt = now() + 250; }
  broadcast({ t: 'hurt', id: tid, hp: Math.max(0, Math.round(t.hp)), from: aid, fp: a && aid !== tid ? [a.pos[0], a.pos[2]] : null });
  if (t.hp > 0) return;
  t.hp = 0; t.alive = false; t.deaths++; t.respawnAt = now() + RESPAWN_MS;
  if (a && aid !== tid) {
    a.kills++;
    if (G.cfg.mode === 'arsenal') {
      a.akills++;
      const need = a.level >= ARSENAL_ORDER.length - 1 ? 1 : ARSENAL_KILLS;
      if (a.akills >= need) { a.akills = 0; a.level++; }
    }
  }
  broadcast({ t: 'kill', k: aid, v: tid, w, head });
  checkWin();
}
function checkWin() {
  const m = G.cfg.mode, lim = G.cfg.limit;
  if (m === 'ffa') { for (const p of H.players.values()) if (p.kills >= lim) return endMatch(`${p.name} wins!`); }
  else if (m === 'tdm') {
    const s = [0, 0]; for (const p of H.players.values()) s[p.team] += p.kills;
    if (s[0] >= lim) return endMatch(`Team ${TEAM_NAMES[0]} wins!`);
    if (s[1] >= lim) return endMatch(`Team ${TEAM_NAMES[1]} wins!`);
  } else { for (const p of H.players.values()) if (p.level >= ARSENAL_ORDER.length) return endMatch(`${p.name} cleared the Arsenal!`); }
}
function endByTime() {
  const m = G.cfg.mode, list = [...H.players.values()];
  if (m === 'tdm') {
    const s = [0, 0]; for (const p of list) s[p.team] += p.kills;
    return endMatch(s[0] === s[1] ? 'Draw!' : `Team ${TEAM_NAMES[s[0] > s[1] ? 0 : 1]} wins!`);
  }
  list.sort((a, b) => (m === 'arsenal' ? (b.level - a.level) * 1000 : 0) + b.kills - a.kills);
  endMatch(list.length ? `${list[0].name} wins!` : 'Time!');
}
function endMatch(text) {
  if (H.ended) return;
  H.ended = true; H.restartAt = now() + 12000;
  sendSnap();
  broadcast({ t: 'end', text });
}
function restartMatch() {
  H.ended = false; H.endsAt = now() + G.cfg.time * 1000;
  for (const p of H.players.values()) { p.kills = p.deaths = p.level = p.akills = 0; p.alive = false; }
  broadcast({ t: 'restart' });
  for (const p of H.players.values()) hostSpawn(p);
}
function sendSnap() {
  const tl = H.ended ? 0 : (H.endsAt - now()) / 1000;
  const pl = [];
  for (const p of H.players.values()) {
    pl.push([p.id, p.name, p.team, +p.pos[0].toFixed(2), +p.pos[1].toFixed(2), +p.pos[2].toFixed(2), +p.yaw.toFixed(2), +p.pitch.toFixed(2),
      p.crouch ? 1 : 0, p.w, Math.round(p.hp), p.alive ? 1 : 0, p.kills, p.deaths, p.level]);
  }
  broadcast({ t: 'snap', tl, pl });
}
function hostTick(dt, t) {
  if (!H.ended) {
    for (const p of H.players.values()) {
      if (p.alive && p.hp < 100 && t - p.lastHit > 4500) p.hp = Math.min(100, p.hp + 30 * dt);
      if (!p.alive && p.respawnAt && t >= p.respawnAt) hostSpawn(p);
      if (p.bot) updateBot(p, dt, t);
    }
    if (t >= H.endsAt) endByTime();
  } else if (t >= H.restartAt) restartMatch();
  if (t - H.lastSnap > 50) { H.lastSnap = t; sendSnap(); }
}

// ---- Host: peer handling
function onHostData(c, d) {
  if (!d || typeof d !== 'object') return;
  if (d.t === 'join') {
    if (c.pid) return;
    if (H.players.size >= MAX_PLAYERS) { c.send({ t: 'full' }); setTimeout(() => c.close(), 300); return; }
    const id = 'p' + (H.nextId++);
    c.pid = id;
    const rec = newRec(id, String(d.name || 'Player').slice(0, 14), pickTeam());
    H.players.set(id, rec); H.conns.set(id, c);
    c.send({ t: 'welcome', id, cfg: G.cfg });
    broadcast({ t: 'joined', id, name: rec.name, team: rec.team });
    sendSnap();
    if (H.ended) c.send({ t: 'end', text: 'Match ending…' });
    else hostSpawn(rec);
    return;
  }
  if (c.pid) hostHandle(c.pid, d);
}
function onHostClose(c) {
  if (!c.pid || !H.conns.has(c.pid)) return;
  const rec = H.players.get(c.pid);
  H.conns.delete(c.pid); H.players.delete(c.pid);
  if (rec) broadcast({ t: 'left', id: rec.id, name: rec.name });
}

// ---- Bots (host only)
const BOT_NAMES = ['Rook', 'Vex', 'Nomad', 'Kestrel', 'Bishop', 'Cinder', 'Gale', 'Onyx', 'Jinx', 'Talon', 'Mako', 'Quill'];
function addBot() {
  const id = 'b' + (H.nextBot++);
  const rec = newRec(id, 'BOT ' + BOT_NAMES[(H.nextBot - 2) % BOT_NAMES.length], pickTeam());
  rec.botW = [0, 0, 1, 1, 2, 3][Math.random() * 6 | 0];
  rec.bot = { pos: new THREE.Vector3(), vel: new THREE.Vector3(), h: 1.8, grounded: false, wp: null, target: null, think: 0, reactAt: 0,
    nextShot: 0, strafe: 1, strafeT: 0, stuck: 0, mag: 99, reloadEnd: 0, tdist: 0 };
  H.players.set(id, rec);
  return rec;
}
const _e = new THREE.Vector3(), _tp = new THREE.Vector3();
function updateBot(rec, dt, t) {
  const b = rec.bot;
  if (!rec.alive) return;
  const wi = G.cfg.mode === 'arsenal' ? ARSENAL_ORDER[Math.min(rec.level, ARSENAL_ORDER.length - 1)] : rec.botW;
  const w = WEAPONS[wi];
  if (rec.w !== wi || b.mag > w.mag) { rec.w = wi; b.mag = w.mag; }
  _e.set(b.pos.x, b.pos.y + 1.6, b.pos.z);
  if (t > b.think) {
    b.think = t + 200 + Math.random() * 120;
    let best = null, bd = 1e9;
    for (const o of H.players.values()) {
      if (o === rec || !o.alive) continue;
      if (G.cfg.mode === 'tdm' && o.team === rec.team) continue;
      _tp.set(o.pos[0], o.pos[1] + (o.crouch ? 0.9 : 1.4), o.pos[2]);
      const d = _e.distanceTo(_tp);
      if (d > 75 || d >= bd) continue;
      if (los(_e, _tp)) { best = o; bd = d; }
    }
    if (best && best !== b.target) b.reactAt = t + 380 + Math.random() * 450;
    if (best || (b.target && !b.target.alive)) b.target = best;
    else if (b.target && t > b.reactAt + 2000) b.target = null;
    b.tdist = bd; b.visible = !!best;
  }
  let wx = 0, wz = 0, speed = 5.4;
  const o = b.target;
  if (o && o.alive) {
    const dx = o.pos[0] - b.pos.x, dz = o.pos[2] - b.pos.z;
    const want = Math.atan2(-dx, -dz);
    rec.yaw = angLerp(rec.yaw, want, Math.min(1, dt * 7));
    rec.pitch = Math.atan2(o.pos[1] + 1.3 - (b.pos.y + 1.6), Math.hypot(dx, dz));
    if (t > b.strafeT) { b.strafe = Math.random() < 0.5 ? -1 : 1; b.strafeT = t + 500 + Math.random() * 900; }
    const fx = -Math.sin(rec.yaw), fz = -Math.cos(rec.yaw), rx = Math.cos(rec.yaw), rz = -Math.sin(rec.yaw);
    const pref = w.id === 'sg' ? 5 : w.id === 'sr' ? 30 : w.id === 'smg' ? 10 : 16;
    const appr = !b.visible ? 1 : b.tdist > pref ? 0.6 : b.tdist < pref * 0.5 ? -0.5 : 0;
    wx = rx * b.strafe * (b.visible ? 1 : 0.2) + fx * appr; wz = rz * b.strafe * (b.visible ? 1 : 0.2) + fz * appr;
    speed = 4.3;
    const facing = Math.abs(angLerp(0, want - rec.yaw, 1)) < 0.25;
    if (b.visible && facing && t > b.reactAt && t > b.nextShot && !b.reloadEnd) {
      b.nextShot = t + w.interval * (w.auto ? 1.7 : 1.5) + (w.auto ? 0 : Math.random() * 350);
      if (--b.mag <= 0) b.reloadEnd = t + w.reload * 1000;
      botShoot(rec, o, w, wi);
    }
  } else {
    if (!b.wp || Math.hypot(b.wp[0] - b.pos.x, b.wp[2] - b.pos.z) < 2.5 || b.stuck > 1.2) {
      b.wp = curMap.spawns[Math.random() * curMap.spawns.length | 0]; b.stuck = 0;
      if (Math.random() < 0.3) b.wp = [b.pos.x + (Math.random() - 0.5) * 20, 0, b.pos.z + (Math.random() - 0.5) * 20];
    }
    const dx = b.wp[0] - b.pos.x, dz = b.wp[2] - b.pos.z;
    wx = dx; wz = dz;
    rec.yaw = angLerp(rec.yaw, Math.atan2(-dx, -dz), Math.min(1, dt * 5));
    rec.pitch *= 0.9;
  }
  if (b.reloadEnd && t > b.reloadEnd) { b.reloadEnd = 0; b.mag = w.mag; }
  const l = Math.hypot(wx, wz); if (l > 0) { wx /= l; wz /= l; }
  const k = 1 - Math.exp(-(b.grounded ? 10 : 2) * dt);
  b.vel.x += (wx * speed - b.vel.x) * k; b.vel.z += (wz * speed - b.vel.z) * k; b.vel.y -= GRAV * dt;
  const bx = b.pos.x, bz = b.pos.z;
  moveEntity(b, dt);
  const moved = Math.hypot(b.pos.x - bx, b.pos.z - bz);
  if (l > 0 && moved < speed * dt * 0.3) { b.stuck += dt; if (b.grounded && b.stuck > 0.35) b.vel.y = 7.2; }
  else b.stuck = Math.max(0, b.stuck - dt);
  if (b.pos.y < -30) { applyDamage(rec.id, 999, rec.id, false, wi); return; }
  rec.pos = [b.pos.x, b.pos.y, b.pos.z]; rec.crouch = false;
}
function botShoot(rec, o, w, wi) {
  const eye = [rec.pos[0], rec.pos[1] + 1.6, rec.pos[2]];
  const ty = o.pos[1] + (o.crouch ? 0.75 : 1.2);
  const d = Math.hypot(o.pos[0] - eye[0], ty - eye[1], o.pos[2] - eye[2]);
  const acc = w.id === 'sr' ? 0.28 : w.id === 'sg' ? (d < 10 ? 0.55 : 0.15) : Math.max(0.08, 0.42 - d * 0.007);
  let dmg = 0, head = false;
  for (let i = 0; i < w.pellets; i++) if (Math.random() < acc) { const hd = Math.random() < 0.1; dmg += w.dmg * falloff(w, d) * (hd ? w.head : 1); head ||= hd; }
  const miss = dmg === 0, j = () => (Math.random() - 0.5) * (miss ? 2 : 0.3);
  broadcast({ t: 'shot', id: rec.id, a: eye.map(v => +v.toFixed(2)), b: [+(o.pos[0] + j()).toFixed(2), +(ty + j()).toFixed(2), +(o.pos[2] + j()).toFixed(2)], w: wi });
  if (dmg > 0) applyDamage(o.id, Math.round(dmg), rec.id, head, wi);
}

// ---------------------------------------------------------------- game start / lobby
function startGame(cfg, id) {
  G.cfg = cfg; G.myId = id; G.inGame = true; G.ended = false;
  loadMap(cfg.map);
  me.alive = false; me.deathAt = 0; me.level = 0;
  applyLoadout();
  $('menu').classList.add('hidden');
  $('hud').classList.remove('hidden');
  updateRoomInfo();
  requestLock();
  setTimeout(() => { if (!locked()) showPause(); }, 400);
}
function startHostMatch(opts) {
  G.isHost = true;
  const limit = opts.limit === 'auto' ? (opts.mode === 'tdm' ? 50 : 25) : +opts.limit;
  const cfg = { mode: opts.mode, map: opts.map, time: +opts.time, limit };
  H.players.clear(); H.endsAt = now() + cfg.time * 1000; H.ended = false;
  G.cfg = cfg;
  H.players.set('H', newRec('H', settings.name, 0));
  for (let i = 0; i < +opts.bots; i++) addBot();
  startGame(cfg, 'H');
  sendSnap();
  for (const p of H.players.values()) hostSpawn(p);
}
const genCode = () => Array.from({ length: 5 }, () => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[Math.random() * 31 | 0]).join('');
function hostOnline(opts, tries = 0) {
  setStatus('Creating private room…');
  if (typeof Peer === 'undefined') return setStatus('Networking library failed to load. Try offline practice.', true);
  const code = genCode();
  peer = new Peer(PEER_PREFIX + code, PEER_OPTS);
  peer.on('open', () => { G.code = code; setStatus(''); startHostMatch(opts); history.replaceState(null, '', '?room=' + code); });
  peer.on('connection', c => {
    c.on('data', d => onHostData(c, d));
    c.on('close', () => onHostClose(c));
    c.on('error', () => onHostClose(c));
  });
  peer.on('error', e => {
    if (e.type === 'unavailable-id' && tries < 4) { peer.destroy(); hostOnline(opts, tries + 1); }
    else if (!G.inGame) setStatus('Could not create room (' + e.type + '). You can still practice offline.', true);
  });
  peer.on('disconnected', () => { try { peer.reconnect(); } catch (e) { } });
}
function joinOnline(code) {
  code = code.trim().toUpperCase();
  if (!/^[A-Z0-9]{5}$/.test(code)) return setStatus('Enter a 5-character room code.', true);
  if (typeof Peer === 'undefined') return setStatus('Networking library failed to load.', true);
  setStatus('Connecting to room ' + code + '…');
  peer = new Peer(PEER_OPTS);
  const timeout = setTimeout(() => { if (!G.inGame) setStatus('Could not reach that room. Check the code, or the host\'s network may block peer connections.', true); }, 15000);
  peer.on('open', () => {
    hostConn = peer.connect(PEER_PREFIX + code, { reliable: true, serialization: 'json' });
    hostConn.on('open', () => hostConn.send({ t: 'join', name: settings.name }));
    hostConn.on('data', d => {
      if (d && d.t === 'full') { setStatus('That room is full.', true); return; }
      if (d && d.t === 'welcome') { clearTimeout(timeout); setStatus(''); G.code = code; history.replaceState(null, '', '?room=' + code); }
      clientHandle(d);
    });
    hostConn.on('close', hostGone);
  });
  peer.on('error', e => {
    if (e.type === 'peer-unavailable') { clearTimeout(timeout); setStatus('Room ' + code + ' not found. It may have closed.', true); }
    else if (!G.inGame) setStatus('Connection error: ' + e.type, true);
  });
}
function hostGone() {
  if (!G.inGame) return;
  G.inGame = false;
  if (document.pointerLockElement) document.exitPointerLock();
  $('pause').classList.add('hidden');
  $('endscreen').innerHTML = `<div class="endtitle">The host closed the room</div><button class="primary" onclick="location.href=location.pathname">Back to menu</button>`;
  $('endscreen').classList.remove('hidden');
}
function updateRoomInfo() {
  const el = $('roomInfo');
  if (G.offline) { el.innerHTML = '<div class="roomcode-label">Offline practice</div>'; return; }
  const link = location.origin + location.pathname + '?room=' + G.code;
  el.innerHTML = `<div class="roomcode-label">Private room code</div><div class="roomcode">${G.code}</div>
    <button class="ghost small" id="copyLink">Copy invite link</button>`;
  $('copyLink').onclick = () => { navigator.clipboard.writeText(link).then(() => { $('copyLink').textContent = 'Copied!'; }); };
}
function showPause() { $('pause').classList.remove('hidden'); }
function setStatus(s, err) { $('status').textContent = s; $('status').classList.toggle('err', !!err); }

// ---------------------------------------------------------------- menu UI
function buildWeaponPick(container) {
  container.innerHTML = '';
  for (const i of PRIMARIES) {
    const w = WEAPONS[i];
    const b = document.createElement('button');
    b.className = 'pick' + (settings.primary === i ? ' on' : '');
    b.innerHTML = `<span class="pn">${w.name}</span><span class="ps">${w.pellets > 1 ? w.pellets + '×' : ''}${w.dmg} dmg · ${Math.round(60000 / w.interval)} rpm</span>`;
    b.style.setProperty('--acc', '#' + w.accent.toString(16).padStart(6, '0'));
    b.onclick = () => { settings.primary = i; saveSettings(); buildWeaponPick($('weaponPick')); buildWeaponPick($('weaponPick2')); };
    container.appendChild(b);
  }
}
function initMenu() {
  $('nameInput').value = settings.name;
  $('nameInput').oninput = e => { settings.name = e.target.value.trim().slice(0, 14) || 'Player'; saveSettings(); };
  for (const [k, m] of Object.entries(MAPS)) $('mapSel').add(new Option(m.name, k));
  for (let i = 0; i <= 10; i++) $('botSel').add(new Option(i === 0 ? 'None' : String(i), i));
  $('botSel').value = 0;
  buildWeaponPick($('weaponPick')); buildWeaponPick($('weaponPick2'));
  document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => {
    document.querySelectorAll('.tabs button').forEach(x => x.classList.toggle('active', x === b));
    document.querySelectorAll('.tabpane').forEach(p => p.classList.toggle('hidden', p.id !== 'tab-' + b.dataset.tab));
    setStatus('');
  });
  const opts = () => ({ mode: $('modeSel').value, map: $('mapSel').value, bots: $('botSel').value, time: $('timeSel').value, limit: $('limitSel').value });
  $('hostBtn').onclick = () => { audio.init(); hostOnline(opts()); };
  $('offlineBtn').onclick = () => { audio.init(); G.offline = true; const o = opts(); if (+o.bots === 0) o.bots = 5; startHostMatch(o); };
  $('joinBtn').onclick = () => { audio.init(); joinOnline($('codeInput').value); };
  $('codeInput').onkeydown = e => { if (e.key === 'Enter') $('joinBtn').click(); };
  $('resumeBtn').onclick = () => requestLock();
  $('leaveBtn').onclick = () => { try { peer && peer.destroy(); } catch (e) { } location.href = location.pathname; };
  const bindRange = (id, key, fmt, apply) => {
    const r = $(id), out = $(id + 'Val'); r.value = settings[key]; out.textContent = fmt(settings[key]);
    r.oninput = () => { settings[key] = +r.value; out.textContent = fmt(settings[key]); apply && apply(); saveSettings(); };
  };
  bindRange('sensR', 'sens', v => v.toFixed(2));
  bindRange('fovR', 'fov', v => String(v));
  bindRange('volR', 'vol', v => Math.round(v * 100) + '%', () => audio.setVolume(settings.vol));
  const room = new URLSearchParams(location.search).get('room');
  if (room) { document.querySelector('.tabs button[data-tab=join]').click(); $('codeInput').value = room.toUpperCase(); }
}
initMenu();

// ---------------------------------------------------------------- main loop
let last = now();
function frame() {
  requestAnimationFrame(frame);
  const t = now(), dt = Math.min(0.05, (t - last) / 1000); last = t;
  if (G.inGame) {
    updateLocal(dt, t);
    if (G.isHost) hostTick(dt, t);
    netTick(t);
    updateAvatars(dt);
    updateCamera(dt, t);
    updateFx();
    updateHUD(t);
  } else {
    // Menu backdrop: slow orbit over the selected map
    const key = $('mapSel').value || 'quarry';
    if (!curMap || curMap !== MAPS[key]) loadMap(key);
    const a = t / 14000;
    camera.position.set(Math.sin(a) * 40, 22, Math.cos(a) * 40);
    camera.lookAt(0, 2, 0);
  }
  renderer.clear();
  renderer.render(scene, camera);
  if (G.inGame && vmRoot.visible) { renderer.clearDepth(); renderer.render(vmScene, vmCamera); }
}
frame();
