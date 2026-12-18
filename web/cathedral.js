// Saint-Pierre cathedral, drawn by hand for the "drawn" (lite) 3D model, in place of its plain extruded outline.
// Measured on the 1 m swissSURFACE3D surface (web/data/3d) and the SITG outline: axis 25° south of east
// (choir to the ESE), crossing at scene (2187, 2308.5), ground of the Cour Saint-Pierre at 398 m.
// Parts: nave with pitched roof and lean-to aisles with buttresses and pointed windows, the 1750s portico
// (six columns, pediment, green dome with lantern), the two towers with belfry openings and low pyramid
// roofs, the green spire over the crossing, the choir with its polygonal apse, and the Maccabees chapel.
// Local frame: u along the axis towards the choir, v to the south side, y metres above the ground.
import * as THREE from "three";

export const CATHEDRAL = { x: 2187, z: 2308.5, ground: 398, angle: 25 };

// the outline block in blocks.json this model replaces: the big one that holds the crossing
export function isCathedral([, , rr]) {
  const o = rr[0], { x, z } = CATHEDRAL;
  let inside = false, area = 0;
  for (let a = 0, b = o.length - 2; a < o.length; b = a, a += 2) {
    if ((o[a + 1] > z) !== (o[b + 1] > z) && x < (o[b] - o[a]) * (z - o[a + 1]) / (o[b + 1] - o[a + 1]) + o[a]) inside = !inside;
    area += o[b] * o[a + 1] - o[a] * o[b + 1];
  }
  return inside && Math.abs(area) / 2 > 1500;
}

const COL = {
  wall: [1.00, 0.93, 0.79],     // cream, like every building of the drawn model
  stone: [0.88, 0.80, 0.66],    // columns, plinths, cornices
  roof: [0.45, 0.49, 0.54],     // slate grey
  cu: [0.38, 0.64, 0.57],       // verdigris copper: spire, dome
  win: [0.08, 0.15, 0.22],      // windows and belfry openings
};

export function buildCathedral() {
  const { x: OX, z: OZ, ground: G, angle } = CATHEDRAL;
  const ca = Math.cos(angle * Math.PI / 180), sa = Math.sin(angle * Math.PI / 180);
  const P = [], K = [];
  const w = ([u, v, y]) => [OX + u * ca - v * sa, G + y, OZ + u * sa + v * ca];
  const tri = (a, b, c, col) => { for (const p of [a, b, c]) { P.push(...w(p)); K.push(...col); } };
  const quad = (a, b, c, d, col) => { tri(a, b, c, col); tri(a, c, d, col); };
  const B = -5;                                  // walls start under the ground (it falls away to the south and east)

  function box(u0, u1, v0, v1, y0, y1, col, top = true) {
    quad([u0, v0, y0], [u1, v0, y0], [u1, v0, y1], [u0, v0, y1], col);
    quad([u1, v0, y0], [u1, v1, y0], [u1, v1, y1], [u1, v0, y1], col);
    quad([u1, v1, y0], [u0, v1, y0], [u0, v1, y1], [u1, v1, y1], col);
    quad([u0, v1, y0], [u0, v0, y0], [u0, v0, y1], [u0, v1, y1], col);
    if (top) quad([u0, v0, y1], [u1, v0, y1], [u1, v1, y1], [u0, v1, y1], col);
  }
  // pitched roof, ridge along u, with gable walls at both ends
  function gableU(u0, u1, v0, v1, ye, yr, gableCol = COL.wall) {
    const vm = (v0 + v1) / 2;
    quad([u0, v0, ye], [u1, v0, ye], [u1, vm, yr], [u0, vm, yr], COL.roof);
    quad([u0, v1, ye], [u0, vm, yr], [u1, vm, yr], [u1, v1, ye], COL.roof);
    tri([u0, v0, ye], [u0, vm, yr], [u0, v1, ye], gableCol);
    tri([u1, v0, ye], [u1, v1, ye], [u1, vm, yr], gableCol);
  }
  // lean-to roof against a higher wall at v = vIn, down to the outer wall at v = vOut
  function leanTo(u0, u1, vIn, vOut, yIn, yOut) {
    quad([u0, vOut, yOut], [u1, vOut, yOut], [u1, vIn, yIn], [u0, vIn, yIn], COL.roof);
    tri([u0, vOut, yOut], [u0, vIn, yIn], [u0, vIn, yOut], COL.wall);
    tri([u1, vOut, yOut], [u1, vIn, yOut], [u1, vIn, yIn], COL.wall);
  }
  // n-sided prism / cone / dome around (cu, cv)
  const ring = (cu, cv, r, n, rot = 0) => Array.from({ length: n }, (_, k) => {
    const t = rot + 2 * Math.PI * k / n; return [cu + r * Math.cos(t), cv + r * Math.sin(t)];
  });
  function prism(cu, cv, r, n, y0, y1, col, rot = 0, top = false) {
    const R = ring(cu, cv, r, n, rot);
    for (let k = 0; k < n; k++) {
      const [a, b] = [R[k], R[(k + 1) % n]];
      quad([a[0], a[1], y0], [b[0], b[1], y0], [b[0], b[1], y1], [a[0], a[1], y1], col);
      if (top) tri([cu, cv, y1], [a[0], a[1], y1], [b[0], b[1], y1], col);
    }
  }
  function cone(cu, cv, r, n, y0, y1, col, rot = 0) {
    const R = ring(cu, cv, r, n, rot);
    for (let k = 0; k < n; k++) { const [a, b] = [R[k], R[(k + 1) % n]]; tri([a[0], a[1], y0], [b[0], b[1], y0], [cu, cv, y1], col); }
  }
  function dome(cu, cv, r, y0, h, col, n = 16, rings = 5) {
    for (let i = 0; i < rings; i++) {
      const t0 = (i / rings) * Math.PI / 2, t1 = ((i + 1) / rings) * Math.PI / 2;
      const A = ring(cu, cv, r * Math.cos(t0), n), Bq = ring(cu, cv, r * Math.cos(t1), n);
      const ya = y0 + h * Math.sin(t0), yb = y0 + h * Math.sin(t1);
      for (let k = 0; k < n; k++) {
        const j = (k + 1) % n;
        if (i === rings - 1) tri([A[k][0], A[k][1], ya], [A[j][0], A[j][1], ya], [cu, cv, yb], col);
        else quad([A[k][0], A[k][1], ya], [A[j][0], A[j][1], ya], [Bq[j][0], Bq[j][1], yb], [Bq[k][0], Bq[k][1], yb], col);
      }
    }
  }
  // a window on a vertical wall from a to b ([u, v], already on the wall), pushed 6 cm outward along n;
  // pointed (gothic) or round-headed top over a rectangle y0..y1
  function win(a, b, n, y0, y1, head = "point") {
    const o = 0.06, A = [a[0] + n[0] * o, a[1] + n[1] * o], Bp = [b[0] + n[0] * o, b[1] + n[1] * o];
    const M = [(A[0] + Bp[0]) / 2, (A[1] + Bp[1]) / 2], half = Math.hypot(Bp[0] - A[0], Bp[1] - A[1]) / 2;
    quad([A[0], A[1], y0], [Bp[0], Bp[1], y0], [Bp[0], Bp[1], y1], [A[0], A[1], y1], COL.win);
    if (head === "point") tri([A[0], A[1], y1], [Bp[0], Bp[1], y1], [M[0], M[1], y1 + half * 1.5], COL.win);
    else {                                         // round: a half disc in 4 slices
      const S = 4, pt = t => [M[0] + (A[0] - M[0]) * Math.cos(t), M[1] + (A[1] - M[1]) * Math.cos(t), y1 + half * Math.sin(t)];
      for (let k = 0; k < S; k++) { const p = pt(Math.PI * k / S), q = pt(Math.PI * (k + 1) / S); tri([M[0], M[1], y1], [p[0], p[1], p[2]], [q[0], q[1], q[2]], COL.win); }
    }
  }
  // windows along a wall at v = vw (facing side s = ±1), centred at us, width wd
  const winV = (vw, s, us, wd, y0, y1, head) => win([us - wd / 2, vw], [us + wd / 2, vw], [0, s], y0, y1, head);
  const winU = (uw, s, vs, wd, y0, y1, head) => win([uw, vs - wd / 2], [uw, vs + wd / 2], [s, 0], y0, y1, head);

  // ---- nave and aisles
  box(-47, -7, -6.5, 6.5, B, 22, COL.wall, false);
  gableU(-47, -7, -6.5, 6.5, 22, 30.5);
  for (const s of [-1, 1]) {
    const vo = 12 * s, vi = 6.5 * s;
    box(-47, -7, Math.min(vi, vo), Math.max(vi, vo), B, 15.5, COL.wall, false);
    leanTo(-47, -7, vi, vo, 20, 15.5);
    // buttresses between the bays, with a sloping cap
    for (const ub of [-39.5, -31.5, -22.2, -13.2]) {
      if (s > 0 && ub < -31) continue;                       // the Maccabees chapel stands there
      const u0 = ub - 0.9, u1 = ub + 0.9, v1 = vo + 2.4 * s, va = Math.min(vo, v1), vb = Math.max(vo, v1);
      box(u0, u1, va, vb, B, 10.5, COL.stone, false);
      quad([u0, v1, 10.5], [u1, v1, 10.5], [u1, vo, 13.5], [u0, vo, 13.5], COL.stone);
      tri([u0, v1, 10.5], [u0, vo, 13.5], [u0, vo, 10.5], COL.stone); tri([u1, v1, 10.5], [u1, vo, 10.5], [u1, vo, 13.5], COL.stone);
    }
    const bays = [[-47, -39.5], [-39.5, -31.5], [-31.5, -22.2], [-22.2, -13.2], [-13.2, -7]];
    for (const [a, b] of bays) if (!(s > 0 && b <= -31.5)) winV(vo, s, (a + b) / 2 + (b === -7 ? -0.6 : 0), 1.9, 4.5, 11);
    // small clerestory lights above the aisle roof
    for (const [a, b] of bays) winV(vi, s, (a + b) / 2, 1.3, 20.2, 21.2, "round");
  }

  // ---- west front: façade wall and the 1750s portico (six columns, pediment), dome with lantern
  box(-48, -47, -12, 12, B, 20, COL.wall);
  box(-53, -47, -10.2, 10.2, B, 1.2, COL.stone);                       // steps / podium
  const cols = [[-52.2, -8.4], [-52.2, -5], [-52.2, -1.7], [-52.2, 1.7], [-52.2, 5], [-52.2, 8.4], [-49.6, -8.4], [-49.6, 8.4]];
  for (const [u, v] of cols) {
    box(u - 0.95, u + 0.95, v - 0.95, v + 0.95, 1.2, 1.9, COL.stone);   // base
    prism(u, v, 0.72, 12, 1.9, 13.6, COL.stone);                       // shaft
    box(u - 1, u + 1, v - 1, v + 1, 13.6, 14.6, COL.stone);             // capital
  }
  box(-53.1, -47, -9.6, 9.6, 14.6, 17.4, COL.wall);                    // entablature
  gableU(-53.3, -47, -9.9, 9.9, 17.4, 22.6);                           // pediment
  winU(-48.06, -1, 0, 2.6, 2, 9, "round");                             // main door, behind the columns
  for (const v of [-6.6, 6.6]) winU(-48.06, -1, v, 1.5, 2, 6.5, "round");
  prism(-42.5, 0, 4, 16, 26, 29.5, COL.wall);                          // dome drum
  for (let k = 0; k < 8; k++) {                                        // its windows
    const t = (k + 0.25) * Math.PI / 4, n = [Math.cos(t), Math.sin(t)], c = [-42.5 + 3.92 * n[0], 3.92 * n[1]], d = [-n[1] * 0.45, n[0] * 0.45];
    win([c[0] - d[0], c[1] - d[1]], [c[0] + d[0], c[1] + d[1]], n, 26.8, 28.4, "round");
  }
  box(-47, -38.5, -4.3, 4.3, 22, 26, COL.wall, false);                // drum base, rising out of the nave roof
  dome(-42.5, 0, 4.2, 29.5, 3.6, COL.cu);
  prism(-42.5, 0, 0.9, 8, 33, 35, COL.wall, Math.PI / 8);              // lantern
  cone(-42.5, 0, 1.1, 8, 35, 36.6, COL.cu, Math.PI / 8);

  // ---- Maccabees chapel against the south aisle, at the west end
  box(-51.5, -31, 12, 21, B, 21, COL.wall, false);
  gableU(-51.5, -31, 12, 21, 21, 27.5);
  for (const u of [-46.5, -41, -35.5]) winV(21, 1, u, 2, 6, 15);
  winU(-51.5, -1, 16.5, 2.2, 9, 16);

  // ---- crossing, transept towers, spire
  box(-7, 7, -9, 9, B, 23, COL.wall, false);
  gableU(-7, 7, -6.5, 6.5, 23, 30.5);
  box(-7, 7, -9, -6.5, 23, 24, COL.wall); box(-7, 7, 6.5, 9, 23, 24, COL.wall);
  for (const [v0, v1] of [[-21.5, -8.5], [9, 22]]) {
    const vc = (v0 + v1) / 2, h = 6.5;
    box(-h, h, v0, v1, B, 40, COL.wall, false);
    box(-h - 0.5, h + 0.5, v0 - 0.5, v1 + 0.5, 40, 41.2, COL.stone);       // cornice
    cone(0, vc, Math.hypot(h + 0.3, (v1 - v0) / 2 + 0.3), 4, 41.2, 48.5, COL.roof, Math.PI / 4);
    box(-h - 0.3, h + 0.3, v0 - 0.3, v1 + 0.3, 29.5, 30.3, COL.stone);     // string course under the belfry
    for (const d of [-2.4, 2.4]) {                                         // belfry: two tall arched openings a side
      winU(-h, -1, vc + d, 1.7, 31.5, 37.2, "round"); winU(h, 1, vc + d, 1.7, 31.5, 37.2, "round");
      winV(v0, -1, d, 1.7, 31.5, 37.2, "round"); winV(v1, 1, d, 1.7, 31.5, 37.2, "round");
    }
    const outer = v0 < 0 ? v0 : v1, so = v0 < 0 ? -1 : 1;                  // transept front: big window + rose
    winV(outer, so, 0, 3.2, 8, 17);
    winU(-h, -1, vc, 1.4, 21, 25.5, "round"); winU(h, 1, vc, 1.4, 21, 25.5, "round");
  }
  prism(0, 0, 3.7, 8, 28, 36.5, COL.cu, Math.PI / 8);                       // spire: open lantern stage
  for (let k = 0; k < 8; k++) {
    const t = k * Math.PI / 4, n = [Math.cos(t), Math.sin(t)];
    const r = 3.7 * Math.cos(Math.PI / 8), c = [r * n[0], r * n[1]], d = [-n[1] * 0.7, n[0] * 0.7];
    win([c[0] - d[0], c[1] - d[1]], [c[0] + d[0], c[1] + d[1]], n, 30.5, 34.5);
  }
  prism(0, 0, 4.1, 8, 36.5, 37.3, COL.cu, Math.PI / 8);                     // gallery
  for (let k = 0; k < 8; k++) {                                             // pinnacles round the base of the needle
    const t = Math.PI / 8 + k * Math.PI / 4;
    cone(3.6 * Math.cos(t), 3.6 * Math.sin(t), 0.45, 4, 37.3, 41.5, COL.cu);
  }
  cone(0, 0, 3.3, 8, 37.3, 71, COL.cu, Math.PI / 8);                        // needle
  prism(0, 0, 0.12, 4, 71, 73.5, COL.cu);                                   // finial

  // ---- choir with its polygonal apse
  box(7, 15, -6.5, 6.5, B, 24, COL.wall, false);
  gableU(7, 15, -6.5, 6.5, 24, 31.5);
  const apse = [-90, -45, 0, 45, 90].map(d => [15 + 6.5 * Math.cos(d * Math.PI / 180), 6.5 * Math.sin(d * Math.PI / 180)]);
  for (let k = 0; k < 4; k++) {
    const [a, b] = [apse[k], apse[k + 1]];
    quad([a[0], a[1], B], [b[0], b[1], B], [b[0], b[1], 24], [a[0], a[1], 24], COL.wall);
    tri([a[0], a[1], 24], [b[0], b[1], 24], [15, 0, 31.5], COL.roof);
    const t = (k + 0.5) * Math.PI / 4 - Math.PI / 2, n = [Math.cos(t), Math.sin(t)];
    const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], d = [-n[1] * 0.9, n[0] * 0.9];
    win([m[0] - d[0], m[1] - d[1]], [m[0] + d[0], m[1] + d[1]], n, 9, 19);
  }
  for (const k of [1, 2, 3]) {
    const t = (k * 45 - 90) * Math.PI / 180, c = [15 + 6.5 * Math.cos(t), 6.5 * Math.sin(t)];
    prism(c[0] + 0.9 * Math.cos(t), c[1] + 0.9 * Math.sin(t), 0.9, 4, B, 18, COL.stone, t + Math.PI / 4, true);
  }
  for (const s of [-1, 1]) winV(6.5 * s, s, 11, 1.8, 15, 21);
  box(7, 13.5, -11.8, -6.5, B, 13, COL.wall, false);                         // north chapel
  leanTo(7, 13.5, -6.5, -11.8, 16.5, 13);
  winV(-11.8, -1, 10.2, 1.6, 4, 9.5);
  box(6.5, 9, 6.5, 20.3, B, 14, COL.wall);                                    // south annex by the tower

  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(K, 3));
  g.computeVertexNormals(); g.computeBoundingSphere();
  // outlines: creases over 35° (so 12-sided columns and the dome stay smooth) and the rims of windows
  const edges = Array.from(new THREE.EdgesGeometry(g, 35).attributes.position.array);
  return { geometry: g, edges };
}
