import * as THREE from 'three';

// dmg is per pellet; head = headshot multiplier; interval in ms; reload in s.
export const WEAPONS = [
  { id: 'ar', name: 'Pulse AR', dmg: 24, head: 1.6, interval: 95, auto: true, mag: 30, reload: 1.9, hip: 0.035, ads: 0.004, moveSpread: 0.03,
    pellets: 1, adsFov: 58, moveMul: 0.95, recoil: 0.011, range0: 25, range1: 60, minMul: 0.7, accent: 0xe8692c },
  { id: 'smg', name: 'Hornet SMG', dmg: 17, head: 1.5, interval: 62, auto: true, mag: 32, reload: 1.6, hip: 0.04, ads: 0.012, moveSpread: 0.012,
    pellets: 1, adsFov: 66, moveMul: 1.08, recoil: 0.008, range0: 12, range1: 35, minMul: 0.55, accent: 0x7bd34f },
  { id: 'sg', name: 'Breaker SG', dmg: 13, head: 1.3, interval: 800, auto: false, mag: 6, reload: 2.3, hip: 0.085, ads: 0.06, moveSpread: 0.01,
    pellets: 9, adsFov: 68, moveMul: 1.0, recoil: 0.05, range0: 6, range1: 22, minMul: 0.25, accent: 0xd94545 },
  { id: 'sr', name: 'Longbow SR', dmg: 100, head: 1.5, interval: 1150, auto: false, mag: 5, reload: 2.6, hip: 0.11, ads: 0.0, moveSpread: 0.05,
    pellets: 1, adsFov: 22, scope: true, moveMul: 0.92, recoil: 0.06, range0: 999, range1: 1000, minMul: 1, accent: 0x3fa7e0 },
  { id: 'pi', name: 'Viper Pistol', dmg: 28, head: 1.6, interval: 170, auto: false, mag: 12, reload: 1.3, hip: 0.025, ads: 0.008, moveSpread: 0.015,
    pellets: 1, adsFov: 66, moveMul: 1.12, recoil: 0.02, range0: 15, range1: 40, minMul: 0.6, accent: 0xc9a0ff },
];
export const PRIMARIES = [0, 1, 2, 3];
export const PISTOL = 4;
// Arsenal mode: everyone climbs through this order; the final weapon needs a single kill to win.
export const ARSENAL_ORDER = [1, 0, 2, 3, 4];
export const ARSENAL_KILLS = 2;

export function falloff(w, d) {
  if (d <= w.range0) return 1;
  if (d >= w.range1) return w.minMul;
  return 1 - (d - w.range0) / (w.range1 - w.range0) * (1 - w.minMul);
}

const matCache = {};
function mat(c) { return matCache[c] || (matCache[c] = new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, metalness: 0.35 })); }

export function buildGunModel(def) {
  const g = new THREE.Group();
  const body = mat(0x2a2e35), acc = mat(def.accent), metal = mat(0x15171b), glove = mat(0x3b3f47);
  const add = (w, h, d, x, y, z, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); g.add(o); return o; };
  let mz = -0.5;
  switch (def.id) {
    case 'ar':
      add(0.07, 0.1, 0.42, 0, 0, 0, body); add(0.035, 0.035, 0.3, 0, 0.02, -0.35, metal);
      add(0.075, 0.06, 0.2, 0, 0.005, -0.26, acc); add(0.05, 0.15, 0.07, 0, -0.11, -0.06, metal);
      add(0.05, 0.11, 0.05, 0, -0.09, 0.1, body); add(0.06, 0.09, 0.16, 0, -0.01, 0.28, body);
      add(0.03, 0.045, 0.1, 0, 0.072, 0.02, metal); mz = -0.5; break;
    case 'smg':
      add(0.07, 0.11, 0.32, 0, 0, 0, body); add(0.04, 0.04, 0.12, 0, 0.02, -0.22, metal);
      add(0.05, 0.2, 0.06, 0, -0.14, -0.04, acc); add(0.05, 0.1, 0.05, 0, -0.09, 0.09, body);
      add(0.03, 0.03, 0.2, 0, 0.0, 0.24, metal); add(0.03, 0.04, 0.08, 0, 0.075, 0.0, metal); mz = -0.3; break;
    case 'sg':
      add(0.08, 0.11, 0.4, 0, 0, 0, body); add(0.055, 0.055, 0.36, 0, 0.025, -0.36, metal);
      add(0.065, 0.06, 0.2, 0, -0.045, -0.3, acc); add(0.06, 0.12, 0.06, 0, -0.1, 0.12, body);
      add(0.065, 0.1, 0.18, 0, -0.03, 0.3, acc); add(0.02, 0.03, 0.02, 0, 0.07, -0.5, metal); mz = -0.56; break;
    case 'sr':
      add(0.07, 0.1, 0.5, 0, 0, 0, body); add(0.03, 0.03, 0.5, 0, 0.02, -0.48, metal);
      add(0.05, 0.05, 0.26, 0, 0.1, -0.02, metal); add(0.06, 0.06, 0.03, 0, 0.1, -0.15, acc); add(0.06, 0.06, 0.03, 0, 0.1, 0.11, acc);
      add(0.05, 0.1, 0.05, 0, -0.09, 0.12, body); add(0.065, 0.1, 0.2, 0, -0.02, 0.34, acc); mz = -0.74; break;
    case 'pi':
    default:
      add(0.05, 0.07, 0.22, 0, 0, -0.04, body); add(0.052, 0.025, 0.22, 0, 0.045, -0.04, acc);
      add(0.045, 0.13, 0.06, 0, -0.09, 0.04, metal); add(0.01, 0.02, 0.02, 0, 0.065, -0.14, metal); mz = -0.16; break;
  }
  // Hands
  add(0.08, 0.08, 0.14, 0.0, -0.11, def.id === 'pi' ? 0.06 : 0.1, glove);
  if (def.id !== 'pi') add(0.08, 0.06, 0.12, 0, -0.07, -0.22, glove);
  g.traverse(o => { o.renderOrder = 10; });
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, 0.02, mz); g.add(muzzle);
  return { group: g, muzzle, sightY: def.id === 'sr' ? 0.1 : def.id === 'pi' ? 0.06 : 0.075 };
}
