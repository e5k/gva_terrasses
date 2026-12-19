// Place des Nations, north of the drawn (lite) model: tools/nations.py writes web/data/3dlite/nations.json, a strip
// of the 4 m ground grid at rows -rows..-1 (scene z < 0) with its buildings and trees, the Broken Chair and the
// coloured paving of the square. view3d.js draws the ground (groundMesh), the chair and the paving from here, and
// the street shooter walks the strip (politicians.js lives on the square).
import * as THREE from "three";

// The Broken Chair (Daniel Berset, 1997): 12 m of wood with the front-left leg (seen from the square) torn off
// halfway. Measured on SWISSIMAGE 2020: seat about 4.4 x 4.6 m, back towards the Palais (north), facing the square.
// Local frame: x east, z south (front), y up from the foot of the legs.
const WOOD = [0.80, 0.62, 0.40], WOODD = [0.62, 0.45, 0.28], WOODL = [0.88, 0.72, 0.50], RAW = [0.95, 0.84, 0.62];
const SX = 2.2, SZ = 2.3, L = 0.5, SEAT = 5.5;
export const CHAIR_BOXES = [
  [-SX, SEAT, -SZ, SX, SEAT + 0.5, SZ, WOODL],                                  // seat
  [-SX + 0.05, SEAT - 0.35, SZ - 0.3, SX - 0.05, SEAT, SZ - 0.05, WOOD],         // seat rails
  [-SX + 0.05, SEAT - 0.35, -SZ + 0.05, SX - 0.05, SEAT, -SZ + 0.3, WOOD],
  [SX - 0.3, SEAT - 0.35, -SZ + 0.05, SX - 0.05, SEAT, SZ - 0.05, WOOD],
  [-SX + 0.05, SEAT - 0.35, -SZ + 0.05, -SX + 0.3, SEAT, SZ - 0.05, WOOD],
  [SX - L, 0, SZ - L, SX, SEAT, SZ, WOOD],                                      // front-right leg
  [-SX, 0, -SZ, -SX + L, 12, -SZ + L, WOOD], [SX - L, 0, -SZ, SX, 12, -SZ + L, WOOD],   // back legs, up as the back posts
  [-SX, 3.2, SZ - L, -SX + L, SEAT, SZ, WOOD],                                  // the broken leg: a stump with a torn end
  [-SX + 0.05, 2.75, SZ - L + 0.05, -SX + 0.22, 3.2, SZ - 0.25, RAW], [-SX + 0.25, 2.95, SZ - 0.3, -SX + 0.45, 3.2, SZ - 0.05, RAW],
  [-SX + 0.3, 3.05, SZ - L + 0.05, -SX + 0.47, 3.2, SZ - 0.32, RAW],
  [-SX + L, 10.9, -SZ + 0.05, SX - L, 11.75, -SZ + 0.45, WOODD],                // top rail of the back
  [-SX + L, 8.2, -SZ + 0.1, SX - L, 8.7, -SZ + 0.4, WOODD],                     // lower rail
  [-0.25, SEAT + 0.5, -SZ + 0.12, 0.25, 8.2, -SZ + 0.38, WOODD],                // splat
  [SX - L + 0.08, 1.5, -SZ + L, SX - 0.08, 1.85, SZ - L, WOODD],               // stretchers: right side and back
  [-SX + L, 1.5, -SZ + 0.08, SX - L, 1.85, -SZ + L - 0.08, WOODD],
];
// footprints that block walking (scene metres relative to the chair centre): the three standing legs
export const CHAIR_LEGS = [[SX - L, SZ - L, SX, SZ], [-SX, -SZ, -SX + L, -SZ + L], [SX - L, -SZ, SX, -SZ + L]];

export function buildChair([cx, cz, g]) {
  const P = [], N = [], Cc = [], E = [];
  const F = [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]];
  for (const [x0, y0, z0, x1, y1, z1, col] of CHAIR_BOXES) {
    const lo = [x0 + cx, y0 + g - 0.3, z0 + cz], hi = [x1 + cx, y1 + g, z1 + cz];
    if (y0 === 0) lo[1] = g - 0.6;                     // legs go a little into the paving
    for (const [ax, s] of F) {
      const u = (ax + 1) % 3, v = (ax + 2) % 3, q = [];
      for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const p = [0, 0, 0]; p[ax] = s > 0 ? hi[ax] : lo[ax]; p[u] = a ? hi[u] : lo[u]; p[v] = b ? hi[v] : lo[v]; q.push(p); }
      const n = [0, 0, 0]; n[ax] = s;
      for (const k of s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) { P.push(...q[k]); N.push(...n); Cc.push(...col); }
    }
    const c = [[lo[0], hi[0]], [lo[1], hi[1]], [lo[2], hi[2]]];
    for (let ax = 0; ax < 3; ax++) for (const a of c[(ax + 1) % 3]) for (const b of c[(ax + 2) % 3]) {
      const p = [0, 0, 0], q = [0, 0, 0]; p[ax] = c[ax][0]; q[ax] = c[ax][1]; p[(ax + 1) % 3] = q[(ax + 1) % 3] = a; p[(ax + 2) % 3] = q[(ax + 2) % 3] = b;
      E.push(...p, ...q);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(Cc, 3));
  geometry.computeBoundingSphere();
  return { geometry, edges: E };
}

// the strip's ground, rows -rows..0 (row 0 is the model's first row, so the seam is shared), with a skirt down the
// three outer sides so it doesn't float over the apron beyond the model
export function groundMesh(N, hAt, R, colour) {
  const nc = N.w, nr = N.rows + 1, P = [], Cc = [], I = [];
  const vtx = (c, r) => [(c + 0.5) * R, hAt(c, r), (r + 0.5) * R];
  for (let j = 0; j < nr; j++) for (let i = 0; i < nc; i++) { P.push(...vtx(N.c0 + i, j - N.rows)); Cc.push(...colour); }
  for (let j = 0; j < nr - 1; j++) for (let i = 0; i < nc - 1; i++) {
    const a = j * nc + i; I.push(a, a + nc, a + 1, a + 1, a + nc, a + nc + 1);
  }
  const skirt = idx => {                               // a 15 m curtain under one edge (indices along it, in order)
    const base = P.length / 3;
    for (const k of idx) { P.push(P[k * 3], P[k * 3 + 1] - 15, P[k * 3 + 2]); Cc.push(...colour); }
    for (let q = 0; q + 1 < idx.length; q++) I.push(idx[q], base + q, idx[q + 1], idx[q + 1], base + q, base + q + 1);
  };
  const range = (n, f) => Array.from({ length: n }, (_, k) => f(k));
  skirt(range(nc, i => i).reverse());                              // north
  skirt(range(nr, j => j * nc));                                   // west
  skirt(range(nr, j => j * nc + nc - 1).reverse());                // east
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(Cc, 3));
  g.setIndex(I); g.computeVertexNormals(); g.computeBoundingSphere();
  return g;
}

// the square's coloured paving: pastel slabs in bands across it, on the ground
const PASTEL = [[0.78, 0.66, 0.60], [0.62, 0.72, 0.74], [0.80, 0.76, 0.62], [0.70, 0.66, 0.74], [0.66, 0.76, 0.66], [0.84, 0.70, 0.66]];
export function plazaMesh(ring, groundAt) {
  const xs = [], zs = []; for (let k = 0; k < ring.length; k += 2) { xs.push(ring[k]); zs.push(ring[k + 1]); }
  const inside = (x, z) => { let s = false; for (let a = 0, b = xs.length - 1; a < xs.length; b = a++) if ((zs[a] > z) !== (zs[b] > z) && x < (xs[b] - xs[a]) * (z - zs[a]) / (zs[b] - zs[a]) + xs[a]) s = !s; return s; };
  const P = [], Cc = [], S = 2;
  const rnd = (i, j) => { const s = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453; return s - Math.floor(s); };
  for (let z = Math.min(...zs); z < Math.max(...zs); z += S) for (let x = Math.min(...xs); x < Math.max(...xs); x += S) {
    if (!inside(x + S / 2, z + S / 2)) continue;
    const i = Math.floor(x / S), j = Math.floor(z / S), band = Math.floor(j / 3), col = PASTEL[(band * 2 + Math.floor(i / 4) + (rnd(i >> 2, band) > 0.6 ? 1 : 0)) % PASTEL.length];
    const k = 0.94 + 0.08 * rnd(i, j), y = (a, b) => groundAt(a, b) + 0.08;
    for (const [a, b] of [[x, z], [x, z + S], [x + S, z], [x + S, z], [x, z + S], [x + S, z + S]]) { P.push(a, y(a, b), b); Cc.push(col[0] * k, col[1] * k, col[2] * k); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(Cc, 3));
  g.computeVertexNormals(); g.computeBoundingSphere();
  return g;
}
