// The red horn of the RHINO squat (1988-2007), hung on 28 September 1997 on the corner of boulevard des Philosophes 24 and
// boulevard de la Tour, drawn back on the building in the "drawn" (lite) 3D model. Taken down when the squat was
// evicted in July 2007 (it turned up again in a garden in Chêne-Bougeries in 2025).
// Placement: SITG CAD_ADRESSE Bd des Philosophes 24 (E270) at LV95 2500409.6 / 1116920.5, footprint in blocks.json; the
// horn sits on the cut corner facing the crossing of the two boulevards (NW), photo on Wikimedia Commons
// "RHINO (Geneva) 01.JPG": base about 5.5 m up (top of the ground floor), it sticks out ~2.5 m and curls up ~4 m.
import * as THREE from "three";

// scene frame (x = E - 2498250, z = 1119750 - N): middle of the cut corner, its outward normal (to the NW)
export const RHINO = { x: 2147.2, z: 2831.1, nx: -0.707, nz: -0.707, h: 5.5 };

const RED = [0.95, 0.13, 0.1], DARK = [0.6, 0.06, 0.05];

export function buildRhinoHorn(groundAt) {
  const { x, z, nx, nz, h } = RHINO;
  const y0 = groundAt(x, z) + h;
  const o = new THREE.Vector3(x, y0, z), n = new THREE.Vector3(nx, 0, nz).normalize(), up = new THREE.Vector3(0, 1, 0);
  // centre line: a cubic from just inside the wall, out along the normal, curling up to the tip
  const at = (a, b) => o.clone().addScaledVector(n, a).addScaledVector(up, b);
  const curve = new THREE.CubicBezierCurve3(at(-0.3, -0.2), at(1.9, 0.0), at(2.9, 1.6), at(2.5, 4.1));
  const NL = 48, NR = 28, R0 = 0.95;
  const radius = s => R0 * Math.pow(1 - s, 0.85) * (1 + 0.08 * Math.exp(-s * 12));   // wide base, sharp tip
  const frames = curve.computeFrenetFrames(NL, false);
  const P = [], K = [], I = [], rim = [];
  for (let i = 0; i <= NL; i++) {
    const s = i / NL, c = curve.getPointAt(s), r = radius(s);
    const N = frames.normals[i], B = frames.binormals[i];
    for (let j = 0; j <= NR; j++) {
      const t = j / NR * Math.PI * 2, cs = Math.cos(t), sn = Math.sin(t);
      P.push(c.x + r * (cs * N.x + sn * B.x), c.y + r * (cs * N.y + sn * B.y), c.z + r * (cs * N.z + sn * B.z));
      // faint growth rings near the base, as on the papier-mâché horn
      const ring = s < 0.45 && Math.abs(((s * 22) % 1) - 0.5) < 0.06;
      K.push(...(ring ? DARK : RED));
      if (i === 0) rim.push(P.length - 3);
    }
  }
  for (let i = 0; i < NL; i++) for (let j = 0; j < NR; j++) {
    const a = i * (NR + 1) + j, b = a + NR + 1;
    I.push(a, a + 1, b, a + 1, b + 1, b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(K, 3));
  g.setIndex(I);
  g.computeVertexNormals(); g.computeBoundingSphere();
  // outline: the rim where the horn meets the wall
  const edges = [];
  for (let k = 0; k < rim.length - 1; k++) edges.push(P[rim[k]], P[rim[k] + 1], P[rim[k] + 2], P[rim[k + 1]], P[rim[k + 1] + 1], P[rim[k + 1] + 2]);
  return { geometry: g, edges };
}
