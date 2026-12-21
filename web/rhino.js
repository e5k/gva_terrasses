// The red horn of the RHINO squat (1988-2007), hung on 28 September 1997 on the corner of boulevard des Philosophes 24 and
// boulevard de la Tour, drawn back on the building in the "drawn" (lite) 3D model. Taken down when the squat was
// evicted in July 2007 (it turned up again in a garden in Chêne-Bougeries in 2025).
// Placement: SITG CAD_ADRESSE Bd des Philosophes 24 (E270) at LV95 2500409.6 / 1116920.5, footprint in blocks.json; the
// horn sits on the cut corner facing the crossing of the two boulevards (NW), photo on Wikimedia Commons
// "RHINO (Geneva) 01.JPG": base about 5.5 m up (top of the ground floor), it sticks out ~2.5 m and curls up ~4 m.
import * as THREE from "three";

// scene frame (x = E - 2498250, z = 1119750 - N): middle of the cut corner, its outward normal (to the NW)
export const RHINO = { x: 2147.2, z: 2831.1, nx: -0.707, nz: -0.707, h: 6, k: 2.2 };   // k: scale (the real one ~4 m, drawn ~9 m to be seen from above)

const RED = [0.95, 0.13, 0.1], DARK = [0.6, 0.06, 0.05];

export function buildRhinoHorn(groundAt) {
  const { x, z, nx, nz, h, k } = RHINO;
  const y0 = groundAt(x, z) + h;
  const o = new THREE.Vector3(x, y0, z), n = new THREE.Vector3(nx, 0, nz).normalize(), up = new THREE.Vector3(0, 1, 0);
  // centre line: a cubic from just inside the wall, out along the normal, curling up to the tip
  const at = (a, b) => o.clone().addScaledVector(n, a * k).addScaledVector(up, b * k);
  const curve = new THREE.CubicBezierCurve3(at(-0.3, -0.2), at(1.9, 0.0), at(2.9, 1.6), at(2.5, 4.1));
  const NL = 48, NR = 28, R0 = 0.95 * k;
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

// Spray-painted tag on the façade along the boulevard des Philosophes, at the height of the ground-floor windows:
// "ZAPPELLI, FILS DE ZAPPELLI" (the procureur général who had the squat evicted in 2007, Seb's text).
// Wall: the outline edge (2149.9, 2828.4) -> (2170.1, 2830.7) of blocks.json, outward normal to the north.
export const RHINO_TAG = { a: [2149.9, 2828.4], b: [2170.1, 2830.7], at: 0.5, w: 11, h: 3, y: 0.9 };

function tagCanvas() {
  const c = document.createElement("canvas"); c.width = 2048; c.height = 560;
  const g = c.getContext("2d");
  let s = 7;                                            // fixed seed: the tag looks the same every load
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  g.lineJoin = "round"; g.textBaseline = "alphabetic"; g.textAlign = "center";
  const line = (text, y, px, fill, rot) => {
    g.save(); g.translate(1024, y); g.rotate(rot);
    g.font = `italic 900 ${px}px "Arial Black", "Impact", "Helvetica Neue", sans-serif`;
    while (g.measureText(text).width > 1900 && px > 40) { px -= 6; g.font = `italic 900 ${px}px "Arial Black", "Impact", sans-serif`; }
    const wd = g.measureText(text).width;
    // overspray halo, black outline, fill
    g.shadowColor = "rgba(20,10,30,0.55)"; g.shadowBlur = 22;
    g.strokeStyle = "#111"; g.lineWidth = px * 0.11; g.strokeText(text, 0, 0);
    g.shadowBlur = 0; g.fillStyle = fill; g.fillText(text, 0, 0);
    // drips from the bottom of the letters
    g.fillStyle = fill; g.strokeStyle = "#111"; g.lineWidth = 3;
    for (let k = 0; k < 14; k++) {
      const x = -wd / 2 + rnd() * wd, len = 20 + rnd() ** 2 * 120, r = 4 + rnd() * 4;
      g.beginPath(); g.moveTo(x - r, px * 0.05); g.lineTo(x - r * 0.7, px * 0.05 + len); g.arc(x, px * 0.05 + len, r * 0.8, Math.PI, 0, true);
      g.lineTo(x + r, px * 0.05); g.closePath(); g.fill();
    }
    g.restore();
  };
  line("ZAPPELLI,", 230, 220, "#e8322a", -0.035);
  line("FILS DE ZAPPELLI", 470, 190, "#e8322a", -0.02);
  // the squatters' sign after the text: a circle crossed by a zigzag arrow
  g.strokeStyle = "#111"; g.lineWidth = 16; g.lineCap = "round"; g.beginPath(); g.arc(1930, 150, 70, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.moveTo(1870, 215); g.lineTo(1935, 150); g.lineTo(1915, 130); g.lineTo(1990, 85); g.stroke();
  g.beginPath(); g.moveTo(1960, 82); g.lineTo(1993, 83); g.lineTo(1985, 115); g.stroke();
  return c;
}

export function buildRhinoTag(groundAt, off = 0.06) {
  const THREEns = THREE;
  const { a, b, at, w, h, y } = RHINO_TAG;
  const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L;
  const nx = uz, nz = -ux;                              // outward (north)
  const cx = a[0] + dx * at + nx * off, cz = a[1] + dz * at + nz * off;
  const g0 = groundAt(cx + nx * 1.5, cz + nz * 1.5);  // pavement in front
  const tex = new THREEns.CanvasTexture(tagCanvas()); tex.colorSpace = THREEns.SRGBColorSpace; tex.anisotropy = 4;
  const geo = new THREEns.PlaneGeometry(w, h);
  const m = new THREEns.Mesh(geo, new THREEns.MeshToonMaterial({ map: tex, transparent: true, depthWrite: false,
    emissive: 0x777777, emissiveMap: tex,   // spray paint stays bright in the shade
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
  m.position.set(cx, g0 + y + h / 2, cz);
  m.rotation.y = Math.atan2(nx, nz);                    // plane faces +z by default -> turn it to the wall normal
  m.receiveShadow = true;
  return m;
}
