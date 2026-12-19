// Plainpalais skatepark in the drawn ("lite") 3D model. The lite ground is a smooth 4 m grid that fills the bowls
// in, so the park comes from the 1 m LiDAR surface instead (tools/skatepark.py -> data/3dlite/skatepark.json:
// cm relative to the plaine, trees and lamp posts removed). Here it is upsampled to 0.5 m (Catmull-Rom + a light
// blur, so the transitions are rideable), drawn as concrete, and the city ground under it is sunk out of sight.
// heightAt() is the ground the shooter walks on and the skateboard rides on (skate.js).

const STEP = 0.5;                       // m, mesh and physics grid
// street furniture in park metres (x east, z south from the crop corner): grind rails and a concrete ledge
export const RAILS = [
  { a: [66.5, 30], b: [66.5, 42], y: 0.42, kind: "rail" },
  { a: [70.5, 28], b: [70.5, 44], y: 0.32, kind: "rail" },
];
export const LEDGES = [
  { a: [74, 30], b: [74, 44], w: 0.7, y: 0.45 },
];

export function buildSkatepark(THREE, data, groundAt0, opts = {}) {
  const { x0, z0, w, h } = data, src = Float32Array.from(data.cm, v => v / 100);
  const S = (i, j) => src[Math.min(h - 1, Math.max(0, j)) * w + Math.min(w - 1, Math.max(0, i))];
  const cr = (p0, p1, p2, p3, t) => p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));
  function bicubic(u, v) {               // u, v in source cells (cell centres at integers)
    const i = Math.floor(u), j = Math.floor(v), tu = u - i, tv = v - j, row = [];
    for (let k = -1; k <= 2; k++) row.push(cr(S(i - 1, j + k), S(i, j + k), S(i + 1, j + k), S(i + 2, j + k), tu));
    return cr(row[0], row[1], row[2], row[3], tv);
  }
  const NX = Math.round(w / STEP) + 1, NZ = Math.round(h / STEP) + 1;
  let F = new Float32Array(NX * NZ);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) F[j * NX + i] = bicubic(i * STEP - 0.5, j * STEP - 0.5);
  for (let pass = 0; pass < 1; pass++) {  // 1-2-1 blur: no LiDAR steps left on the walls
    const G = new Float32Array(F.length);
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
      let s = 0, n = 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= NX || jj >= NZ) continue;
        const k = (2 - Math.abs(di)) * (2 - Math.abs(dj)); s += F[jj * NX + ii] * k; n += k;
      }
      G[j * NX + i] = s / n;
    }
    F = G;
  }
  // concrete: anything shaped and 2.5 m round it (a distance field, so the outline is round), pads under the furniture
  const dist = new Float32Array(NX * NZ).fill(9);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) if (Math.abs(F[j * NX + i]) > 0.06) {
    for (let dj = -7; dj <= 7; dj++) for (let di = -7; di <= 7; di++) {
      const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= NX || jj >= NZ) continue;
      const d = Math.hypot(di, dj) * STEP; if (d < dist[jj * NX + ii]) dist[jj * NX + ii] = d;
    }
  }
  const CONC_R = 2.5;
  const pad = (ax, az, bx, bz, m) => {
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
      const x = i * STEP, z = j * STEP;
      const ox = Math.max(0, Math.min(ax, bx) - x, x - Math.max(ax, bx)), oz = Math.max(0, Math.min(az, bz) - z, z - Math.max(az, bz));
      dist[j * NX + i] = Math.min(dist[j * NX + i], Math.max(0, Math.hypot(ox, oz) - m + CONC_R));
    }
  };
  for (const r of RAILS) pad(r.a[0], r.a[1], r.b[0], r.b[1], 2.5);
  for (const l of LEDGES) pad(l.a[0], l.a[1], l.b[0], l.b[1], 2.5);
  // the ledge is a box on the ground with square sides: heightAt() takes its top inside it (a board riding into it stops)
  const LG = LEDGES.map(l => {
    const dx = l.b[0] - l.a[0], dz = l.b[1] - l.a[1], L = Math.hypot(dx, dz);
    return { ...l, ux: dx / L, uz: dz / L, L };
  });
  function ledgeAt(x, z) {               // the ledge under park point (x, z), or null
    for (const l of LG) {
      const rx = x - l.a[0], rz = z - l.a[1], t = rx * l.ux + rz * l.uz, s = Math.abs(rx * l.uz - rz * l.ux);
      if (t >= 0 && t <= l.L && s <= l.w / 2) return l;
    }
    return null;
  }
  // fade the relief to nothing over the outer 3 m, so the park meets the city ground exactly at its border
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const d = Math.min(i, j, NX - 1 - i, NZ - 1 - j) * STEP, k = Math.min(1, d / 3);
    F[j * NX + i] *= k * k * (3 - 2 * k);
  }
  const LIFT = 0.03;                     // a hair over the city ground (the overlap at the rim is also polygon-offset)
  const lift = (i, j) => { const d = Math.min(i, j, NX - 1 - i, NZ - 1 - j) * STEP; return LIFT * Math.min(1, d / 2); };

  // the plaine under the park: the lite ground already sags into the bowls, so inside the park the base is a plane
  // fitted to the ground round the border, eased back into the real ground over the outer 3 m
  let A = [0, 0, 0, 0, 0, 0, 0, 0, 0], B = [0, 0, 0];
  for (let t = 0; t < 1; t += 0.01) for (const [x, z] of [[x0 + t * w, z0], [x0 + t * w, z0 + h], [x0, z0 + t * h], [x0 + w, z0 + t * h]]) {
    const r = [1, x - x0, z - z0], y = groundAt0(x, z);
    for (let a = 0; a < 3; a++) { B[a] += r[a] * y; for (let b = 0; b < 3; b++) A[a * 3 + b] += r[a] * r[b]; }
  }
  const det3 = m => m[0] * (m[4] * m[8] - m[5] * m[7]) - m[1] * (m[3] * m[8] - m[5] * m[6]) + m[2] * (m[3] * m[7] - m[4] * m[6]);
  const D = det3(A), PL = [0, 1, 2].map(c => det3(A.map((v, k) => k % 3 === c ? B[(k / 3) | 0] : v)) / D);
  const baseAt = (x, z) => {
    const d = Math.min(x - x0, z - z0, x0 + w - x, z0 + h - z), k = Math.min(1, Math.max(0, d / 3)), e = k * k * (3 - 2 * k);
    return groundAt0(x, z) * (1 - e) + (PL[0] + PL[1] * (x - x0) + PL[2] * (z - z0)) * e;
  };
  const inside = (x, z) => x >= x0 && z >= z0 && x <= x0 + w && z <= z0 + h;
  function relAt(x, z) {                 // bilinear on the 0.5 m grid, park metres
    const fx = Math.min(NX - 1.001, Math.max(0, (x - x0) / STEP)), fz = Math.min(NZ - 1.001, Math.max(0, (z - z0) / STEP));
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * NX + i;
    return (F[k] * (1 - u) + F[k + 1] * u) * (1 - v) + (F[k + NX] * (1 - u) + F[k + NX + 1] * u) * v + LIFT * Math.min(1, Math.min(x - x0, z - z0, x0 + w - x, z0 + h - z) / 2);
  }
  const heightAt = (x, z) => {
    if (!inside(x, z)) return null;
    const l = ledgeAt(x - x0, z - z0);
    return baseAt(x, z) + (l ? l.y : relAt(x, z));
  };
  function normalAt(x, z, out) {
    const e = 0.3, gx = (heightAt(x + e, z) - heightAt(x - e, z)) / (2 * e), gz = (heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e);
    const L = Math.hypot(gx, 1, gz); out.x = -gx / L; out.y = 1 / L; out.z = -gz / L; return out;
  }
  const onLedge = (x, z) => inside(x, z) && !!ledgeAt(x - x0, z - z0);
  // city ground under the park: vertices well inside drop out of sight (the park mesh covers the slope down)
  const M = 9;
  const sink = (x, z, y) => x > x0 + M && z > z0 + M && x < x0 + w - M && z < z0 + h - M ? y - 6 : y;

  // ---------------------------------------------------------------- mesh
  const pos = new Float32Array(NX * NZ * 3), col = new Float32Array(NX * NZ * 3), c3 = new THREE.Color();
  const CONC = new THREE.Color(0xe6eaea), DEEP = new THREE.Color(0x7d98a2);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const k = j * NX + i, x = x0 + i * STEP, z = z0 + j * STEP, r = F[k];
    pos[k * 3] = x; pos[k * 3 + 1] = baseAt(x, z) + r + lift(i, j); pos[k * 3 + 2] = z;
    if (dist[k] <= CONC_R) {              // concrete, cooler and darker down in the bowls, walls shaded by their slope
      const gx = (F[j * NX + Math.min(NX - 1, i + 1)] - F[j * NX + Math.max(0, i - 1)]) / (2 * STEP);
      const gz = (F[Math.min(NZ - 1, j + 1) * NX + i] - F[Math.max(0, j - 1) * NX + i]) / (2 * STEP), ny = 1 / Math.hypot(gx, gz, 1);
      c3.copy(CONC).lerp(DEEP, Math.min(1, Math.max(0, -r / 1.8))).multiplyScalar(0.62 + 0.38 * ny * ny);
    }
    else c3.setRGB(...(opts.colourAt ? opts.colourAt(x, z) : [0.7, 0.68, 0.64]));
    col[k * 3] = c3.r; col[k * 3 + 1] = c3.g; col[k * 3 + 2] = c3.b;
  }
  const idx = new Uint32Array((NX - 1) * (NZ - 1) * 6); let n = 0;
  for (let j = 0; j < NZ - 1; j++) for (let i = 0; i < NX - 1; i++) {
    const a = j * NX + i;
    idx[n++] = a; idx[n++] = a + NX; idx[n++] = a + 1; idx[n++] = a + 1; idx[n++] = a + NX; idx[n++] = a + NX + 1;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeVertexNormals(); g.computeBoundingSphere();
  // ink lines: the lips of the bowls (just below the deck), the tops of the raised parts, and the concrete outline
  const E = [];
  function contour(val, level, yOff) {
    const P = (i, j) => [x0 + i * STEP, z0 + j * STEP];
    for (let j = 0; j < NZ - 1; j++) for (let i = 0; i < NX - 1; i++) {
      const c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], v = c.map(([a, b]) => val(a, b) - level);
      const pts = [];
      for (let e = 0; e < 4; e++) {
        const a = v[e], b = v[(e + 1) % 4];
        if ((a < 0) !== (b < 0)) {
          const t = a / (a - b), [ia, ja] = c[e], [ib, jb] = c[(e + 1) % 4];
          const [xa, za] = P(ia, ja), [xb, zb] = P(ib, jb), x = xa + (xb - xa) * t, z = za + (zb - za) * t;
          pts.push([x, z]);
        }
      }
      for (let k = 0; k + 1 < pts.length; k += 2) {
        const [[xa, za], [xb, zb]] = [pts[k], pts[k + 1]];
        E.push(xa, heightAt(xa, za) + yOff, za, xb, heightAt(xb, zb) + yOff, zb);
      }
    }
  }
  const inner = (i, j) => Math.min(i, j, NX - 1 - i, NZ - 1 - j) > 6;
  contour((i, j) => inner(i, j) ? F[j * NX + i] : 0, -0.18, 0.1);
  contour((i, j) => inner(i, j) ? F[j * NX + i] : 0, 0.2, 0.1);
  contour((i, j) => dist[j * NX + i], CONC_R, 0.08);
  const group = new THREE.Group();
  const mat = opts.material ? opts.material.clone() : new THREE.MeshLambertMaterial({ vertexColors: true });
  mat.polygonOffset = true; mat.polygonOffsetFactor = -1; mat.polygonOffsetUnits = -2;
  const mesh = new THREE.Mesh(g, mat); mesh.castShadow = mesh.receiveShadow = true; group.add(mesh);
  // rails: a steel bar on two posts
  const steel = new THREE.MeshLambertMaterial({ color: 0x8d99a3 }), postMat = new THREE.MeshLambertMaterial({ color: 0x3f4a52 });
  const rails = RAILS.map(r => {
    const ax = x0 + r.a[0], az = z0 + r.a[1], bx = x0 + r.b[0], bz = z0 + r.b[1], L = Math.hypot(bx - ax, bz - az);
    const ya = heightAt(ax, az) + r.y, yb = heightAt(bx, bz) + r.y;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, L), steel);
    bar.position.set((ax + bx) / 2, (ya + yb) / 2, (az + bz) / 2); bar.lookAt(bx, yb, bz); bar.castShadow = true; group.add(bar);
    for (const f of [0.08, 0.5, 0.92]) {
      const px = ax + (bx - ax) * f, pz = az + (bz - az) * f, top = ya + (yb - ya) * f, gy = heightAt(px, pz);
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.06, top - gy, 0.06), postMat);
      p.position.set(px, (top + gy) / 2, pz); p.castShadow = true; group.add(p);
    }
    return { ax, az, ay: ya, bx, bz, by: yb, len: L, kind: r.kind };
  });
  const ledgeMat = new THREE.MeshLambertMaterial({ color: 0xc9ccc8 });
  const ledges = LEDGES.map(l => {
    const ax = x0 + l.a[0], az = z0 + l.a[1], bx = x0 + l.b[0], bz = z0 + l.b[1], g0 = baseAt((ax + bx) / 2, (az + bz) / 2);
    const box = new THREE.Mesh(new THREE.BoxGeometry(l.w, l.y + 0.3, Math.hypot(bx - ax, bz - az)), ledgeMat);
    box.position.set((ax + bx) / 2, g0 + (l.y - 0.3) / 2, (az + bz) / 2); box.rotation.y = Math.atan2(bx - ax, bz - az);
    box.castShadow = box.receiveShadow = true; group.add(box);
    return { ax, az, ay: heightAt(ax, az), bx, bz, by: heightAt(bx, bz), len: Math.hypot(bx - ax, bz - az), kind: "ledge" };
  });
  return {
    group, edges: E, heightAt, normalAt, sink, onLedge, inside, rails, ledges,
    rect: { x0, z0, w, h },
    // where the game drops the board: on the deck at the north end, and where the rider starts
    pickup: [x0 + 40, z0 + 12], start: { x: x0 + 40, z: z0 + 16, heading: Math.PI },
    dispose() { g.dispose(); mat.dispose(); steel.dispose(); postMat.dispose(); ledgeMat.dispose(); group.traverse(o => o !== mesh && o.geometry?.dispose()); },
  };
}
