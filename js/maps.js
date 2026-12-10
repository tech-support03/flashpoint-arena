// Original arena layouts. Each box: x,z = center, y = bottom, w/h/d = size, c = palette key.

function builder() {
  const boxes = [];
  const B = (x, y, z, w, h, d, c = 'concrete') => boxes.push({ x, y, z, w, h, d, c });
  // Solid staircase that ends at edge (ex,ez) and climbs toward direction (dx,dz).
  const stairs = (ex, ez, dx, dz, width, topH, c = 'concrete') => {
    const n = Math.round(topH / 0.5), sd = 0.7;
    for (let k = 1; k <= n; k++) {
      const off = (n - k + 0.5) * sd;
      const cx = ex - dx * off, cz = ez - dz * off;
      B(cx, 0, cz, dx !== 0 ? sd : width, k * 0.5, dz !== 0 ? sd : width, c);
    }
  };
  return { boxes, B, stairs };
}

function quarry() {
  const { boxes, B, stairs } = builder();
  const S = 48;
  B(0, -1, 0, S * 2 + 2, 1, S * 2 + 2, 'ground');
  B(0, 0, -S - 0.5, S * 2 + 2, 7, 1, 'wall'); B(0, 0, S + 0.5, S * 2 + 2, 7, 1, 'wall');
  B(-S - 0.5, 0, 0, 1, 7, S * 2, 'wall'); B(S + 0.5, 0, 0, 1, 7, S * 2, 'wall');

  // Central keep with two staircases and parapets
  B(0, 0, 0, 14, 4, 14, 'concrete');
  stairs(7, 0, -1, 0, 4, 4, 'step'); stairs(-7, 0, 1, 0, 4, 4, 'step');
  B(0, 4, 6.7, 14, 1.1, 0.6, 'wall'); B(0, 4, -6.7, 14, 1.1, 0.6, 'wall');
  for (const sx of [-1, 1]) { B(sx * 6.7, 4, -4.4, 0.6, 1.1, 4.4, 'wall'); B(sx * 6.7, 4, 4.4, 0.6, 1.1, 4.4, 'wall'); }
  B(0, 4, 0, 3, 2.4, 3, 'metal');

  // Corner platforms with stairs facing the middle
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    B(sx * 39, 0, sz * 39, 12, 2.5, 12, 'metal');
    stairs(sx * 33, sz * 36, sx, 0, 3, 2.5, 'step');
    B(sx * 39, 2.5, sz * 33.3, 12, 1.0, 0.5, 'accent');
    // L-shaped cover between corners and middle
    B(sx * 22, 0, sz * 18, 8, 2.6, 1, 'wall'); B(sx * 18, 0, sz * 22, 1, 2.6, 8, 'wall');
    B(sx * 30, 0, sz * 8, 1.2, 1.1, 5, 'crate');
    B(sx * 8, 0, sz * 30, 5, 1.1, 1.2, 'crate');
  }
  // Mid-lane walls with windows
  for (const s of [-1, 1]) {
    B(-7, 0, s * 25, 8, 3.2, 1, 'wall'); B(7, 0, s * 25, 8, 3.2, 1, 'wall'); B(0, 2.2, s * 25, 6, 1, 1, 'wall');
    B(s * 25, 0, -7, 1, 3.2, 8, 'wall'); B(s * 25, 0, 7, 1, 3.2, 8, 'wall'); B(s * 25, 2.2, 0, 1, 1, 6, 'wall');
  }
  // Scattered crates
  const crates = [[12, 12], [-12, -12], [13, -14], [-14, 13], [32, -24], [-32, 24], [24, 33], [-24, -33], [40, 0], [-40, 0], [0, 40], [0, -40]];
  for (const [x, z] of crates) { B(x, 0, z, 1.6, 1.2, 1.6, 'crate'); }
  B(12.9, 1.2, 12.3, 1.2, 1.0, 1.2, 'crate'); B(-12.9, 1.2, -12.3, 1.2, 1.0, 1.2, 'crate');

  const spawns = [
    [-42, 0, -18], [-42, 0, 18], [42, 0, -18], [42, 0, 18], [-18, 0, -43], [18, 0, -43], [-18, 0, 43], [18, 0, 43],
    [-39, 2.5, -39], [39, 2.5, 39], [-39, 2.5, 39], [39, 2.5, -39], [-30, 0, 0], [30, 0, 0], [0, 0, -32], [0, 0, 32],
  ];
  return {
    name: 'Quarry', boxes, spawns,
    sky: 0xbfd6e6, fogNear: 70, fogFar: 230, sun: 0xfff1d6,
    palette: { ground: 0xb79f7a, wall: 0xd2c0a0, concrete: 0xa9a49a, step: 0x9a958b, metal: 0x6f7a84, accent: 0xd96a35, crate: 0xb07b3c },
  };
}

function depot() {
  const { boxes, B, stairs } = builder();
  const W = 36, D = 26;
  B(0, -1, 0, W * 2 + 2, 1, D * 2 + 2, 'ground');
  B(0, 0, -D - 0.5, W * 2 + 2, 9, 1, 'wall'); B(0, 0, D + 0.5, W * 2 + 2, 9, 1, 'wall');
  B(-W - 0.5, 0, 0, 1, 9, D * 2, 'wall'); B(W + 0.5, 0, 0, 1, 9, D * 2, 'wall');

  // Catwalk along the north wall
  B(0, 3.1, -22.5, 50, 0.4, 3, 'metal');
  B(0, 3.5, -21.1, 50, 1.0, 0.2, 'accent');
  stairs(25, -22.5, -1, 0, 3, 3.5, 'step'); stairs(-25, -22.5, 1, 0, 3, 3.5, 'step');
  for (const x of [-18, -6, 6, 18]) B(x, 0, -22.5, 0.4, 3.1, 0.4, 'metal');

  // Shipping containers
  B(-20, 0, 8, 6, 2.6, 2.6, 'cont1'); B(-20, 2.6, 8, 6, 2.6, 2.6, 'cont2');
  B(18, 0, 10, 2.6, 2.6, 6, 'cont2'); B(5, 0, 18, 6, 2.6, 2.6, 'cont1');
  B(-8, 0, -10, 2.6, 2.6, 6, 'cont3'); B(25, 0, -6, 6, 2.6, 2.6, 'cont3');
  B(-28, 0, -8, 2.6, 2.6, 6, 'cont1'); B(30, 0, 18, 2.6, 2.6, 6, 'cont1');

  // Shelving rows
  B(-4, 0, 2, 12, 2.2, 1.2, 'shelf'); B(12, 0, 0, 1.2, 2.2, 10, 'shelf');
  B(-18, 0, -2, 1.2, 2.2, 8, 'shelf'); B(6, 0, -12, 10, 2.2, 1.2, 'shelf');

  // Small office with doorway and roof
  B(-30, 0, 13, 10, 3.5, 0.4, 'wall');
  B(-33.5, 0, 22.8, 3, 3.5, 0.4, 'wall'); B(-26.5, 0, 22.8, 3, 3.5, 0.4, 'wall'); B(-30, 2.5, 22.8, 4, 1, 0.4, 'wall');
  B(-25.2, 0, 16, 0.4, 3.5, 6, 'wall');
  B(-30, 3.5, 18, 10, 0.3, 10.2, 'metal');

  // Crates and low cover
  const crates = [[0, 8], [2, 8.2], [-12, 14], [14, -18], [22, 4], [-2, -18], [-14, -18], [28, 6], [-24, 2], [10, 22]];
  for (const [x, z] of crates) B(x, 0, z, 1.4, 1.2, 1.4, 'crate');
  B(1, 1.2, 8.1, 1.2, 1.0, 1.2, 'crate');

  const spawns = [
    [-32, 0, -18], [32, 0, -18], [-32, 0, 4], [32, 0, 2], [-14, 0, 22], [16, 0, 22], [0, 3.5, -22.5],
    [-20, 0, -16], [20, 0, -14], [0, 0, -4], [24, 0, 24], [-30, 0, 18],
  ];
  return {
    name: 'Depot', boxes, spawns,
    sky: 0x9fb0bf, fogNear: 50, fogFar: 160, sun: 0xe9f2ff,
    palette: { ground: 0x6d7075, wall: 0x9aa2a8, metal: 0x4f5862, step: 0x5c656e, accent: 0xf0b429, shelf: 0x7a5b3a,
      cont1: 0x2f7d6d, cont2: 0xb5452f, cont3: 0x3a5ea8, crate: 0xb07b3c },
  };
}

function courtyard() {
  const { boxes, B, stairs } = builder();
  const S = 22;
  B(0, -1, 0, S * 2 + 2, 1, S * 2 + 2, 'ground');
  B(0, 0, -S - 0.5, S * 2 + 2, 8, 1, 'wall'); B(0, 0, S + 0.5, S * 2 + 2, 8, 1, 'wall');
  B(-S - 0.5, 0, 0, 1, 8, S * 2, 'wall'); B(S + 0.5, 0, 0, 1, 8, S * 2, 'wall');

  // Fountain
  B(0, 0, 0, 6, 0.8, 6, 'stone'); B(0, 0.8, 0, 1.6, 1.8, 1.6, 'accent');
  // Arcades on north and south
  for (const s of [-1, 1]) {
    for (let x = -12; x <= 12; x += 4) B(x, 0, s * 11, 0.9, 3.6, 0.9, 'stone');
    B(0, 3.6, s * 11, 25.8, 0.6, 1.2, 'stone');
  }
  // Raised corner balconies
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    B(sx * 17.5, 0, sz * 17.5, 9, 2.5, 9, 'brick');
    stairs(sx * 13, sz * 19.5, sx, 0, 3, 2.5, 'step');
    B(sx * 13.25, 2.5, sz * 15, 0.5, 1.0, 4, 'stone');
    // Planters
    B(sx * 8, 0, sz * 5, 3, 0.9, 1.2, 'plant');
    B(sx * 18, 0, 0, 1.2, 0.9, 5, 'plant');
  }
  B(0, 0, 17, 4, 1.1, 1.2, 'crate'); B(0, 0, -17, 4, 1.1, 1.2, 'crate');

  const spawns = [
    [-20, 0, 0], [20, 0, 0], [0, 0, -20], [0, 0, 20], [-17.5, 2.5, -17.5], [17.5, 2.5, 17.5], [-17.5, 2.5, 17.5], [17.5, 2.5, -17.5],
    [-8, 0, -15], [8, 0, 15], [-10, 0, 0], [10, 0, 0],
  ];
  return {
    name: 'Courtyard', boxes, spawns,
    sky: 0xf2c9a0, fogNear: 40, fogFar: 140, sun: 0xffd9b0,
    palette: { ground: 0xc9b79c, wall: 0xc4876a, stone: 0xd9cdb8, step: 0xbfb29b, brick: 0xa8614a, accent: 0x3d8fa8, plant: 0x5f8a4a, crate: 0xb07b3c },
  };
}

export const MAPS = { quarry: quarry(), depot: depot(), courtyard: courtyard() };
