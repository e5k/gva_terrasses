// "Crachats depuis la tour": a side game inside the street shooter (shooter.js), at the Tour du Molard, the old harbour
// tower at the lake end of the Place du Molard (moved there from the 64 m Tour de la RTS: too high, too hard, and only a
// dead-end forecourt below). A lift door at the foot of the tower's south face takes you up (a short ride up the outside).
// Up there you lean over the parapet, ~21 m above the square, and spit on the people walking up and down it.
// Aim at the ground and click: the gob is sent to land under the crosshair in still air, but it falls for ~2 s and
// the wind pushes it, so you lead your target and allow for the wind (a bright ring shows where it will really land).
// Hold before releasing to work up a bigger one (easier to hit with).
// Three hits in a row load a GLAIRE: an enormous gob that splatters everyone within ~2 m.
// People: passers-by, joggers, grannies with shopping bags, tourists photographing the tower (in the eye: x3),
// umbrellas (it bounces off), a reporter, the odd Nazi (x3) and a municipal police officer (whistles, scores like anyone).
// 60 s round, E / DESCENDRE to stop early. Villains are paused while you are up there.
//
// Everything is made once; shooter.js passes its helpers in G, calls update() every frame and tick() first (the
// lift owns the camera while it moves).
import { polParts } from "./politicians.js";

const DRAG = 0.15, VMAX = 14, FOV0 = 46, FOV1 = 22, ROUND = 60, SHOW_D = 260, MAXG = 12, MAXD = 70, GLAIRE_R = 2.1;
const TOWER = [2500393, 1117763];                 // LV95, the Tour du Molard (SITG outline ~7 x 7 m, 20.8 m; scene ~2143/1987)
const FACE_DIR = [-0.35, 0.94];                   // the face to use: the south one, looking down the Place du Molard
const GOB = 0xd6e6a6, GOB2 = 0xf4f7e2, GLAIRE = 0xb9d84a, GLAIRE2 = 0x8fb83a, SLIME = 0xc8dc8a;
const LINES = [
  "HE! LA-HAUT!", "IL PLEUT?", "BEURK!", "C'EST QUOI CE TRUC?!", "MA DOUDOUNE TOUTE NEUVE!", "UN PIGEON?", "NON MAIS CA VA PAS?!",
  "JE PORTE PLAINTE!", "C'EST TIEDE... ET C'EST VERT!", "JE VAIS ECRIRE AU COURRIER DES LECTEURS!", "C'EST CA, LE SERVICE PUBLIC?",
  "QUELLE EPOQUE!", "MAIS C'EST DEGOUTANT!", "JE VAIS LE DIRE A LA REDACTION!", "LA REDEVANCE, C'EST POUR CA?", "QUI A FAIT CA?!",
  "J'AI RENDEZ-VOUS DANS 5 MINUTES!", "ENCORE UN STAGIAIRE!", "C'EST REMBOURSE PAR L'ASSURANCE?", "LE PRESSING VA M'ADORER...",
];
const HEAD = ["EN PLEIN SUR LE CRANE!", "DANS LES CHEVEUX!", "MON BRUSHING!", "CA COULE DANS MON COL!", "SUR LA TETE, EN PLUS!"];
const BY = {
  jog: ["MON CHRONO!", "JE PERDS MON RYTHME!", "C'EST PAS DU GEL ENERGETIQUE, CA!"],
  mamie: ["DE MON TEMPS, ON CRACHAIT PAR TERRE!", "PETIT MALPOLI!", "J'APPELLE TA MERE!", "MES COMMISSIONS!"],
  tour: ["IN MY EYE!", "C'EST LA TRADITION LOCALE?", "MA PHOTO EST RATEE!", "GENEVE, VILLE PROPRE, HEIN?"],
  news: ["ON EST EN DIRECT!", "COUPEZ! COUPEZ!", "LES IMAGES SONT DANS LA BOITE!", "CA, ON LE GARDE POUR LE 19H30!"],
  nazi: ["AAARGH! DE LA BAVE ANTIFA!", "MON CRANE RASE!", "MA BELLE DOC!", "JE ME SENS... SALI!"],
  pol: ["OUTRAGE A AGENT!", "VOUS, LA-HAUT! PAPIERS!", "JE VERBALISE!", "C'EST 200 FRANCS L'AMENDE!"],
  brolly: ["HA! RATE!", "PARAPLUIE: 1, TOI: 0", "TOUJOURS PREVOIR UN PARAPLUIE!"],
};
const FLEE = ["SAUVE QUI PEUT!", "ILS SONT FOUS A LA TELE!", "TAXI!", "JE RENTRE CHEZ MOI!"];
const GLAIRES = ["GLAAAAIRE!", "GLAIRE ROYALE!", "MEGA GLAIRE!", "GLAIRE DE COMPETITION!"];
const SPLAT = ["SPLOTCH!", "FLOC!", "PTOU!", "SCHLURP!", "PLOC!"];

// who walks past: kind, weight, speed (m/s)
const KINDS = [["walk", 30, 1.15, 1.45], ["mamie", 10, 0.7, 0.85], ["jog", 12, 2.6, 3.1], ["tour", 12, 0.85, 1.05],
  ["brolly", 11, 1.0, 1.3], ["news", 6, 1.0, 1.2], ["nazi", 8, 1.2, 1.5], ["pol", 6, 1.0, 1.2]];
const SKINS = ["white", "white", "dark", "asian"], HAIRS = ["black", "brown", "blond", "grey", "auburn"], STYLES = ["short", "bob", "bun", "short", "puff"];
const COATS = [0x2f5fb0, 0xb0302a, 0x2f8a52, 0xe8a23a, 0x6e1f2b, 0x33363b, 0x8a5a9e, 0x1f5a5a, 0xc8c1ae, 0xd65a8a];
const K = 0x15181a, W = 0xf4f1e8, SHOE = 0x1c1a18, JEANS = 0x34507a;

export function makeSpit(G) {
  const { THREE, scene, camera, vox, toon, rnd, clamp, pl } = G;
  const pick = a => a[(Math.random() * a.length) | 0];
  const stub = { active: false, top: false, update() {}, tick: () => false, show() {}, dots() {}, reset() {}, warm() {}, unwarm() {}, dispose() {}, press() {}, leave() {}, zoom() {}, hudName: "", hudAmmo: "", fov: 70, debug: {} };

  // ------------------------------------------------------------ the tower, its face, the lanes below
  const [tcx, tcz] = G.lv(...TOWER);
  const inside = (r, x, z) => { let c = false; for (let i = 0, n = r.length / 2, j = n - 1; i < n; j = i++) { const x1 = r[2 * i], z1 = r[2 * i + 1], x2 = r[2 * j], z2 = r[2 * j + 1]; if ((z1 > z) !== (z2 > z) && x < (x2 - x1) * (z - z1) / (z2 - z1) + x1) c = !c; } return c; };
  const blk = G.blocks.find(b => b[1] - b[0] > 12 && inside(b[2][0], tcx, tcz));
  if (!blk) return stub;
  const ring = blk[2][0], top = blk[1];
  let face = null;
  { const n = ring.length / 2; let cx = 0, cz = 0; for (let i = 0; i < n; i++) { cx += ring[2 * i]; cz += ring[2 * i + 1]; } cx /= n; cz /= n;
    for (let i = 0; i < n; i++) {
      const ax = ring[2 * i], az = ring[2 * i + 1], bx = ring[2 * ((i + 1) % n)], bz = ring[2 * ((i + 1) % n) + 1], L = Math.hypot(bx - ax, bz - az);
      if (L < 4) continue;
      const dx = (bx - ax) / L, dz = (bz - az) / L, mx = (ax + bx) / 2, mz = (az + bz) / 2;
      let nx = -dz, nz = dx; if (nx * (mx - cx) + nz * (mz - cz) < 0) { nx = -nx; nz = -nz; }
      const s = nx * FACE_DIR[0] + nz * FACE_DIR[1];
      if (!face || s > face.s) face = { s, mx, mz, dx, dz, nx, nz, L };
    } }
  const { mx, mz, dx: DX, dz: DZ, nx: NX, nz: NZ } = face;
  const free = (x, z, r = 0.3) => G.free(x, z) && G.free(x + r, z) && G.free(x - r, z) && G.free(x, z + r) && G.free(x, z - r);
  // the lift door: on the façade, the player steps onto the first free spot in front of it
  const door = (() => { for (let d = 0.6; d < 10; d += 0.25) { const x = mx + NX * d, z = mz + NZ * d; if (free(x, z, 0.45)) return [x, z]; } return G.standSpot(mx + NX * 2, mz + NZ * 2); })();
  const [hx, hz] = door, home = { x: hx, z: hz };
  // lanes: lines parallel to the face, 3-22 m out, as long as the ground is open (longest free run on each)
  // lanes: straight lines on open ground, the longest free run of each. "along" lanes run away from the tower down the
  // square (people walk towards you or away), "cross" lanes run parallel to the face across it
  const lanes = [];
  const run = (px, pz, ux, uz, s0, s1) => {
    let best = null, cur = null;
    for (let s = s0; s <= s1; s += 0.5) {
      if (free(px + ux * s, pz + uz * s, 0.35)) { if (!cur) cur = [s, s]; cur[1] = s; if (!best || cur[1] - cur[0] > best[1] - best[0]) best = [...cur]; } else cur = null;
    }
    return best && { a: [px + ux * best[0], pz + uz * best[0]], b: [px + ux * best[1], pz + uz * best[1]], len: best[1] - best[0], s0: best[0] };
  };
  for (let j = -9; j <= 9; j += 2.25) {
    const r = run(mx + DX * j, mz + DZ * j, NX, NZ, 1.5, 70);
    if (r && r.len >= 15 && r.s0 < 10 && !lanes.some(l => l.along && Math.abs(l.j - j) < 2)) lanes.push({ ...r, along: true, j });
  }
  for (let o = 3; o <= 26; o += 1) {
    if (lanes.some(l => !l.along && Math.abs(l.o - o) < 3)) continue;
    const r = run(mx + NX * o, mz + NZ * o, DX, DZ, -25, 25);
    if (r && r.len >= 9) lanes.push({ ...r, o });
  }
  if (!lanes.length) return stub;
  // where you stand up there: leaning over the parapet in the middle of the face
  const EYE = { x: mx + NX * 0.35, z: mz + NZ * 0.35, y: top + 1.25 };
  const yaw0 = Math.atan2(NX, -NZ);

  // ------------------------------------------------------------ models
  const geos = [], mk = list => { const g = vox(list); geos.push(g); return g; };
  const STEEL = 0x5e3b22, STEEL2 = 0x4a2e1a, FRAME = 0xcfc2a6, AMBER = 0xe8a23a;   // an oak double door in a stone frame (old tower)
  // the door: oak double door in a stone frame, a lit bell push and an arrow plate pointing up
  const doorList = [[-1.2, 0, -0.05, 1.2, 2.6, 0.12, FRAME], [-1.0, 0, 0.1, -0.02, 2.35, 0.16, STEEL], [0.02, 0, 0.1, 1.0, 2.35, 0.16, STEEL2],
    [1.35, 1.1, 0.05, 1.6, 1.5, 0.14, FRAME], [1.42, 1.22, 0.14, 1.53, 1.36, 0.17, AMBER],
    [-0.6, 2.75, 0.05, 0.6, 3.15, 0.12, K], [-0.1, 2.82, 0.12, 0.1, 3.08, 0.14, AMBER], [-0.2, 2.92, 0.12, 0.2, 2.96, 0.14, AMBER]];
  const doorMesh = new THREE.Mesh(mk(doorList), toon({ emissive: 0x8a8a8a })); scene.add(doorMesh);
  doorMesh.position.set(mx + NX * 0.02, G.groundAt(hx, hz), mz + NZ * 0.02); doorMesh.rotation.y = Math.atan2(NX, NZ);
  // the parapet you lean over (the drawn tower has a flat roof)
  const PAR = 0xbfb8a6, parList = [];
  const hw = Math.min(7, face.L / 2);
  for (let s = -hw, k = 0; s < hw - 0.01; s += 1, k++) parList.push([s, 0, -0.35, Math.min(hw, s + 1), 1.0, -0.05, k % 2 ? PAR : 0xb2ab98]);
  parList.push([-hw, 1.0, -0.4, hw, 1.08, 0.0, 0xd8d2c2]);
  const parMesh = new THREE.Mesh(mk(parList), toon({ emissive: 0x6a6a6a })); scene.add(parMesh);
  parMesh.position.set(mx, top, mz); parMesh.rotation.y = Math.atan2(NX, NZ);
  // gobs: a frothy blob, and the great GLAIRE
  const gobList = [[-0.05, -0.05, -0.05, 0.05, 0.05, 0.05, GOB], [-0.035, -0.07, -0.035, 0.035, 0.07, 0.035, GOB], [0.01, 0.02, 0.03, 0.04, 0.05, 0.06, GOB2], [-0.04, -0.03, -0.06, -0.01, 0.0, -0.03, GOB2]];
  const gobMat = toon({ emissive: 0xd0d0d0 });
  const gobMesh = new THREE.InstancedMesh(mk(gobList), gobMat, MAXG); gobMesh.count = 0; gobMesh.frustumCulled = false; scene.add(gobMesh);
  const glaireMesh = new THREE.Mesh(mk([[-0.22, -0.2, -0.22, 0.22, 0.2, 0.22, GLAIRE], [-0.16, -0.28, -0.16, 0.16, 0.28, 0.16, GLAIRE], [-0.26, -0.1, -0.12, 0.26, 0.12, 0.12, GLAIRE2],
    [0.06, 0.08, 0.14, 0.16, 0.18, 0.24, GOB2], [-0.18, -0.05, -0.25, -0.08, 0.05, -0.18, GOB2], [-0.04, 0.2, -0.04, 0.04, 0.6, 0.04, GLAIRE2]]), toon({ emissive: 0xd0d0d0 }));
  glaireMesh.visible = false; scene.add(glaireMesh);
  // splats on the ground
  const decGeo = mk([[-0.25, 0, -0.18, 0.25, 0.02, 0.18, SLIME], [-0.16, 0, -0.26, 0.16, 0.02, 0.26, SLIME], [-0.08, 0, -0.08, 0.08, 0.04, 0.08, GOB2], [0.28, 0, 0.04, 0.36, 0.015, 0.1, SLIME]]);
  const decMat = toon({ emissive: 0x9a9a9a, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const decMesh = new THREE.InstancedMesh(decGeo, decMat, MAXD); decMesh.count = 0; decMesh.frustumCulled = false; decMesh.receiveShadow = true; scene.add(decMesh);
  const stainGeo = mk([[-0.07, -0.05, -0.04, 0.07, 0.05, 0.05, SLIME], [-0.04, -0.12, -0.03, 0.04, 0.0, 0.05, SLIME], [-0.02, -0.03, 0.04, 0.03, 0.02, 0.06, GOB2]]);
  const stainMat = toon({ emissive: 0xb0b0b0 });
  // where it will land: a thin green ring on the ground
  // drawn over everything (no depth test: view3d puts it on the overlay layer, after the ink) with a dark rim, so it
  // stays readable on sunlit paving, in building shadows and at night
  const aimRing = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.85, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xb9e85a, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false }));
  const aimRim = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.97, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x0a1a12, transparent: true, opacity: 0.7, depthTest: false, depthWrite: false }));
  const aimDot = new THREE.Mesh(new THREE.CircleGeometry(0.12, 12).rotateX(-Math.PI / 2), aimRing.material);
  aimRim.renderOrder = 20; aimRing.renderOrder = 21; aimDot.renderOrder = 21; aimRing.add(aimRim, aimDot);
  for (const o of [aimRing, aimRim, aimDot]) o.layers.set(1);
  aimRing.visible = false; scene.add(aimRing); G.dirty?.();
  const emptyGeo = mk([[0, -0.6, 0, 0.001, -0.599, 0.001, 0x000000]]);   // nothing in your hands

  // ------------------------------------------------------------ people
  const pmat = toon({ emissive: 0x5a5a5a }), hitMat = toon({ emissive: 0x9ac83a });   // lit a little: they are tiny from up there, and it is often dark
  function outfit(kind) {
    const f = Math.random() < 0.5 ? 1 : 0, skin = kind === "nazi" ? "white" : pick(SKINS);
    const R = { f, skin, hair: [kind === "mamie" ? "grey" : pick(HAIRS), kind === "nazi" ? "bald" : kind === "mamie" ? (Math.random() < 0.6 ? "bun" : "bob") : f ? pick(STYLES) : pick(["short", "short", "bald"])],
      suit: pick(COATS), tie: W, glasses: kind === "mamie" || kind === "news" ? 1 : Math.random() < 0.15 ? 1 : 0, kind };
    if (kind === "pol") { R.f = 0; R.hair = ["brown", "short"]; R.suit = 0x1f2c4a; }
    if (kind === "nazi") { R.f = 0; R.suit = 0x2f3a24; }
    if (kind === "jog") R.suit = pick([0xd8f03a, 0xff6a3a, 0x3ad8f0, 0xf03ab0]);
    if (kind === "news") R.suit = pick([0x33363b, 0x6e1f2b, 0x1f2c4a]);
    return R;
  }
  function parts(R) {
    const P = polParts(THREE, R), sk = { dark: 0x6b4423, white: 0xf1c9a5, asian: 0xe8c08f }[R.skin], c = R.suit, kind = R.kind;
    const dark = new THREE.Color(c).multiplyScalar(0.7).getHex();
    const head = P.head.slice();
    const body = [[-0.24, 0.88, -0.13, 0.24, 1.44, 0.13, c], [-0.06, 1.42, -0.06, 0.06, 1.49, 0.06, sk], [-0.22, 0.84, -0.12, 0.22, 0.9, 0.12, kind === "jog" ? K : JEANS]];
    let legC = kind === "pol" ? 0x1f2c4a : kind === "nazi" ? 0x2a2e33 : kind === "mamie" ? 0x5a4a3a : JEANS, shoe = kind === "jog" ? W : kind === "nazi" ? 0x3a1f10 : SHOE;
    const armR = [[-0.065, -0.5, -0.065, 0.065, 0.03, 0.065, c], [-0.05, -0.63, -0.05, 0.05, -0.5, 0.06, sk]], armL = armR.map(b => b.slice());
    if (kind === "jog") { body.push([-0.25, 1.3, -0.1, 0.25, 1.32, 0.1, W]); head.push([-0.152, 0.24, -0.152, 0.152, 0.29, 0.152, W]); armR[0][6] = armL[0][6] = sk; armR[0][1] = armL[0][1] = -0.15; armR.push([-0.066, -0.15, -0.066, 0.066, 0.03, 0.066, c]); armL.push([-0.066, -0.15, -0.066, 0.066, 0.03, 0.066, c]); }
    if (kind === "mamie") { body.push([-0.26, 0.5, -0.15, 0.26, 0.9, 0.15, c], [-0.12, 1.38, 0.12, 0.12, 1.46, 0.15, 0xc23a22]); armR.push([-0.012, -0.7, -0.02, 0.012, -0.6, 0.02, K], [-0.1, -1.0, -0.12, 0.1, -0.7, 0.12, 0x6a8a3a], [-0.06, -0.72, -0.1, 0.06, -0.62, 0.0, 0xe85a3a]); }
    if (kind === "walk" && Math.random() < 0.5) head.push([-0.165, 0.22, -0.165, 0.165, 0.38, 0.165, pick(COATS)], [-0.05, 0.38, -0.05, 0.05, 0.45, 0.05, W]);   // a beanie with a pompom
    if (kind === "walk" && Math.random() < 0.5) body.push([-0.16, 1.36, -0.15, 0.16, 1.48, 0.15, pick(COATS)]);                                                  // a scarf
    if (kind === "tour") { head.push([-0.16, 0.24, -0.16, 0.16, 0.34, 0.16, 0xe8a23a], [-0.12, 0.24, 0.14, 0.12, 0.27, 0.32, 0xe8a23a]);
      body.push([-0.18, 0.95, -0.3, 0.18, 1.4, -0.13, 0x2f5f3a], [-0.08, 1.06, 0.13, 0.08, 1.16, 0.2, K], [-0.03, 1.09, 0.2, 0.03, 1.13, 0.24, 0x5a6a7a]); }
    if (kind === "news") { armR.push([-0.03, -0.75, -0.03, 0.03, -0.55, 0.1, K], [-0.05, -0.8, 0.05, 0.05, -0.68, 0.16, 0x8a8f94], [-0.06, -0.66, 0.0, 0.06, -0.6, 0.1, 0xc23a22]); }
    if (kind === "pol") { head.push([-0.16, 0.22, -0.16, 0.16, 0.36, 0.16, 0x1f2c4a], [-0.165, 0.22, -0.165, 0.165, 0.26, 0.165, 0xe8c23a], [-0.14, 0.22, 0.14, 0.14, 0.25, 0.3, K]);
      body.push([-0.25, 1.1, -0.14, 0.25, 1.16, 0.14, 0xd8f03a], [-0.25, 0.95, -0.14, 0.25, 1.0, 0.14, 0xd8f03a], [-0.24, 0.86, -0.13, 0.24, 0.9, 0.13, K]); }
    if (kind === "nazi") { body.push([-0.25, 1.38, -0.14, 0.25, 1.45, 0.14, 0xe8a23a], [-0.1, 0.9, 0.13, -0.06, 1.42, 0.14, 0xc23a22], [0.06, 0.9, 0.13, 0.1, 1.42, 0.14, 0xc23a22]); legC = 0x2a2e33; }
    const short = kind === "jog";
    const leg = short ? [[-0.095, -0.35, -0.095, 0.095, 0.02, 0.095, K], [-0.08, -0.82, -0.08, 0.08, -0.35, 0.08, sk], [-0.1, -0.9, -0.1, 0.1, -0.82, 0.18, shoe]]
      : [[-0.095, -0.82, -0.095, 0.095, 0.02, 0.095, legC], [-0.1, -0.9, -0.1, 0.1, -0.82, 0.18, shoe]];
    if (kind === "nazi") leg.push([-0.105, -0.9, -0.105, 0.105, -0.55, 0.19, 0x3a1f10]);
    return { body, head, armL, armR, leg };
  }
  const brollyList = (() => {
    const col = pick([0x1f2c4a, 0xc23a22, 0x2f8a52, 0xe8c23a, K]), a = [[-0.015, 0, -0.015, 0.015, 1.05, 0.015, K]];
    for (const [r, y] of [[0.62, 1.0], [0.45, 1.1], [0.25, 1.18]]) a.push([-r, y, -r * 0.4, r, y + 0.1, r * 0.4, col], [-r * 0.4, y, -r, r * 0.4, y + 0.1, r, col], [-r * 0.75, y, -r * 0.75, r * 0.75, y + 0.1, r * 0.75, col]);
    return a;
  });
  function rig(kind) {
    const R = outfit(kind), P = parts(R), root = new THREE.Group(), s = (R.f ? 0.95 : 1) * 1.1;   // a touch larger than life, to be seen from up there
    const m = (g, x, y, z, par = root) => { const o = new THREE.Mesh(g, pmat); o.position.set(x, y, z); o.castShadow = true; par.add(o); return o; };
    const body = m(mk(P.body), 0, 0, 0), head = m(mk(P.head), 0, 1.47, 0);
    const armL = m(mk(P.armL), -0.31, 1.41, 0), armR = m(mk(P.armR), 0.31, 1.41, 0);
    const lg = mk(P.leg), legL = m(lg, -0.11, 0.9, 0), legR = m(lg, 0.11, 0.9, 0);
    const meshes = [body, head, armL, armR, legL, legR];
    let brolly = null;
    if (kind === "brolly") { brolly = m(mk(brollyList()), 0.3, 1.05, 0.15); meshes.push(brolly); }
    root.scale.setScalar(s); root.visible = false; scene.add(root);
    return { kind, R, s, root, body, head, armL, armR, legL, legR, brolly, meshes, stains: [], x: 0, z: 0, y: 0, yaw: 0, state: "in", t: 0, t0: 1,
      walk: 0, ph: rnd(0, 6), hits: 0, hitT: 0, voice: R.f ? rnd(200, 240) : rnd(105, 135) };
  }
  // a pool: several of each kind, made once (mix by weight when they come out)
  const pool = [];
  for (const [kind, w] of KINDS) for (let k = 0; k < Math.max(1, Math.round(w / (G.touch ? 8 : 5))); k++) pool.push(rig(kind));
  const MAX_OUT = G.touch ? 6 : 9, IDLE_OUT = 3;

  // ------------------------------------------------------------ sound
  const fx = () => G.audioIO();
  const near = p => Math.hypot(p.x - pl.x, p.z - pl.z, p.y - pl.y);
  function voice(p, segs, gain = 0.4) {
    const A = fx(); if (!A) return;
    const vol = clamp(18 / Math.max(1, near(p)), 0, 1); if (vol < 0.04) return;
    const { ac, master } = A, t = ac.currentTime, dur = segs.reduce((s, q) => s + q.d, 0);
    const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain * vol, t + 0.03);
    g.gain.setValueAtTime(gain * vol, t + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); g.connect(master);
    const o = ac.createOscillator(); o.type = "sawtooth";
    const f1 = ac.createBiquadFilter(), f2 = ac.createBiquadFilter(), m2 = ac.createGain(); f1.type = f2.type = "bandpass"; f1.Q.value = 5; f2.Q.value = 8; m2.gain.value = 0.5;
    o.connect(f1).connect(g); o.connect(f2).connect(m2).connect(g);
    let at = t; o.frequency.setValueAtTime(p.voice * segs[0].p, t); f1.frequency.setValueAtTime(segs[0].f1, t); f2.frequency.setValueAtTime(segs[0].f2, t);
    for (const q of segs) { at += q.d; o.frequency.linearRampToValueAtTime(p.voice * q.p, at); f1.frequency.linearRampToValueAtTime(q.f1, at); f2.frequency.linearRampToValueAtTime(q.f2, at); }
    o.start(t); o.stop(t + dur + 0.05);
  }
  const shout = p => voice(p, [{ d: 0.06, p: 1.3, f1: 400, f2: 800 }, { d: 0.18, p: 2.2, f1: p.R.f ? 850 : 700, f2: 1150 }, { d: 0.3, p: 1.5, f1: 500, f2: 900 }]);
  const hawk = () => { G.noise(0.75, 160, 420, 1.4, 0.35, "bandpass"); G.tone(62, 0.75, 0.07, "sawtooth", 0, 0, 95); G.noise(0.3, 900, 500, 3, 0.12, "bandpass", 0, 0.45); };
  const ptou = big => { G.tone(big ? 300 : 520, 0.07, 0.16, "square", 0, 0, big ? 120 : 220); G.noise(big ? 0.25 : 0.1, 3200, 900, 1.2, big ? 0.4 : 0.25); };
  const splat = (vol = 1, big = false) => { G.noise(big ? 0.5 : 0.2, 1200, 160, 0.8, 0.5 * vol, "lowpass"); G.noise(0.07, 2600, 900, 1.2, 0.18 * vol); if (big) G.tone(140, 0.3, 0.12 * vol, "sine", 0, 0, 50); };
  const whistle = () => { G.tone(2850, 0.14, 0.12, "sine"); G.tone(2850, 0.32, 0.12, "sine", 0.2, 0, 2700); };
  const ding = () => { G.tone(988, 0.35, 0.09, "sine"); G.tone(784, 0.5, 0.08, "sine", 0.18); };

  // ------------------------------------------------------------ walkers
  // a shout from below; lines that come at the same moment are queued so they don't print on top of each other
  let sayAt = 0;
  const say = (text, cls = "kwak") => { const now = performance.now(), at = Math.max(now, sayAt); sayAt = at + 700; setTimeout(() => G.pop(text, cls), at - now); };
  function clearStains(p) { for (const s of p.stains) s.parent.remove(s); p.stains.length = 0; }
  function comeOut() {
    const out = pool.filter(p => p.state !== "in");
    let c = pool.filter(p => p.state === "in" && !(p.kind === "pol" && out.some(o => o.kind === "pol")));
    if (!c.length) return;
    const tot = c.reduce((s, p) => s + KINDS.find(k => k[0] === p.kind)[1], 0); let r = Math.random() * tot, p = c[0];
    for (const q of c) { r -= KINDS.find(k => k[0] === q.kind)[1]; if (r <= 0) { p = q; break; } }
    const al = lanes.filter(l => l.along), L = al.length && Math.random() < 0.65 ? pick(al) : pick(lanes), fw = Math.random() < 0.5, [a, b] = fw ? [L.a, L.b] : [L.b, L.a], j = rnd(-0.6, 0.6);
    clearStains(p); p.hits = 0; p.root.visible = true; p.lane = L;
    p.x = a[0] + NX * j; p.z = a[1] + NZ * j; p.end = [b[0] + NX * j, b[1] + NZ * j]; p.y = G.surfaceAt(p.x, p.z);
    const k = KINDS.find(q => q[0] === p.kind); p.speed = rnd(k[2], k[3]);
    p.state = "walk"; p.t = 0; p.photoT = p.kind === "tour" && Math.random() < 0.8 ? rnd(2, 7) : 1e9; p.yaw = Math.atan2(b[0] - a[0], b[1] - a[1]);
  }
  function setState(p, s, t) { p.state = s; p.t = t; p.t0 = t; }
  function step(p, dt) {
    p.t -= dt; p.hitT -= dt; let moving = 0;
    if (p.state === "walk" || p.state === "flee") {
      const v = p.state === "flee" ? 3.8 : p.speed, ex = p.end[0] - p.x, ez = p.end[1] - p.z, d = Math.hypot(ex, ez);
      if (d < 0.5) { p.state = "in"; p.root.visible = false; clearStains(p); return; }
      p.x += ex / d * v * dt; p.z += ez / d * v * dt; moving = v;
      let dy = Math.atan2(ex, ez) - p.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); p.yaw += dy * Math.min(1, dt * 6);
      if (p.state === "walk" && (p.photoT -= dt) <= 0) { p.photoT = 1e9; setState(p, "photo", rnd(2.5, 4)); }
    } else if (p.state === "hit" || p.state === "photo") {
      if (p.t <= 0) {
        if (p.state === "hit" && p.hits >= 2) { p.state = "flee"; if (near(p) < 90) say(pick(FLEE), "small"); }
        else { p.state = "walk"; if (p.hits) p.speed = Math.min(2.2, p.speed * 1.4); }
      }
    }
    p.walk = moving; p.y += (G.surfaceAt(p.x, p.z) - p.y) * Math.min(1, dt * 10);
  }
  function pose(p, now) {
    const { root, body, head, armL, armR, legL, legR } = p;
    root.position.set(p.x, p.y, p.z); root.rotation.set(0, p.yaw, 0);
    const run = p.state === "flee" || p.kind === "jog" && p.state === "walk", sw = Math.min(1, p.walk / 1.2), ph = now / (run ? 95 : 190) + p.ph, s = Math.sin(ph);
    let lean = run ? 0.2 : p.kind === "mamie" ? 0.12 : 0, hx = 0, hz = 0, aL = -s * 0.35 * sw, aR = s * 0.35 * sw, zL = 0.06, zR = -0.06;
    const kL = s * (run ? 0.9 : 0.5) * sw, kR = -s * (run ? 0.9 : 0.5) * sw, bob = Math.abs(Math.cos(ph)) * (run ? 0.08 : 0.04) * sw;
    if (p.kind === "brolly") { aR = -0.5; zR = 0.1; }
    if (p.kind === "news" && p.state === "walk") { aR = -1.3; }
    if (p.state === "photo") { hx = -0.75; aL = aR = -1.9; zL = 0.45; zR = -0.45; }   // camera up at the tower
    if (p.state === "hit") {                                  // looks up, shakes a fist at you, wipes the head
      const k = 1 - p.t / p.t0;
      hx = -0.9 + 0.3 * k; aR = -2.7 + Math.sin(now / 60) * 0.35; zR = 0.2; aL = k > 0.5 ? -2.4 : -0.3; zL = k > 0.5 ? -0.5 : 0.1; hz = Math.sin(now / 90) * 0.12;
    }
    if (p.state === "flee") { aL = aR = -2.9; zL = -0.25; zR = 0.25; hx = 0.15; }
    root.position.y += bob;
    body.rotation.x = lean; head.rotation.set(hx + lean, 0, hz);
    head.position.set(0, 1.47 * Math.cos(lean), 1.47 * Math.sin(lean));
    armL.position.set(-0.31, 1.41 * Math.cos(lean), 1.41 * Math.sin(lean)); armR.position.set(0.31, 1.41 * Math.cos(lean), 1.41 * Math.sin(lean));
    armL.rotation.set(aL + lean, 0, zL); armR.rotation.set(aR + lean, 0, zR);
    legL.rotation.set(kL, 0, 0); legR.rotation.set(kR, 0, 0);
    if (p.brolly) p.brolly.position.set(0.3, 1.05 * Math.cos(lean), 0.15 + Math.sin(lean));
    const m = p.hitT > 0 ? hitMat : pmat; for (const o of p.meshes) o.material = m;
  }
  const V = new THREE.Vector3();
  function stain(p, part, x, y, z) {
    if (p.stains.length >= 6) { const o = p.stains.shift(); o.parent.remove(o); }
    p.root.updateMatrixWorld(true); part.worldToLocal(V.set(x, y, z));
    const isHead = part === p.head;
    V.x = clamp(V.x, isHead ? -0.15 : -0.25, isHead ? 0.15 : 0.25); V.z = clamp(V.z, -0.15, 0.15); V.y = isHead ? 0.32 : 1.45;
    const o = new THREE.Mesh(stainGeo, stainMat); o.position.copy(V); o.rotation.set(-Math.PI / 2, 0, rnd(0, 6)); o.scale.setScalar(isHead ? 1.2 : 1.5); part.add(o); p.stains.push(o);
  }

  // ------------------------------------------------------------ state
  const gobs = [], decals = [];
  let active = false, onTop = false, lift = null, timeLeft = 0, combo = 0, glaire = false, coolT = 0, pressed = false, charge = 0;
  let score0 = 0, away = true, greeted = false, spawnT = 0, hits = 0, glaires = 0, fov = FOV0, wind = [0, 0], hawked = false, homeCool = 0;
  const fwd = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);

  function enter() {                         // into the lift: a ride up the façade (lift owns the camera)
    active = true; onTop = false; timeLeft = ROUND; combo = 0; glaire = false; pressed = false; charge = 0; gobs.length = 0; hits = 0; glaires = 0;
    score0 = G.score(); away = false; spawnT = 0.5; fov = FOV0;
    const a = rnd(0, Math.PI * 2), w = rnd(0.4, 2.2); wind = [Math.cos(a) * w, Math.sin(a) * w];
    G.onEnter(emptyGeo);
    camera.getWorldDirection(fwd);
    lift = { dir: "up", t: 0, dur: 2.8, from: camera.position.clone(), yawS: Math.atan2(fwd.x, -fwd.z), y0: camera.position.y };
    G.setMode("lift"); ding();
    G.noise(3.2, 200, 700, 0.6, 0.12, "bandpass");
    G.banner("TOUR DU MOLARD", "ON MONTE EN HAUT DE LA TOUR...", 2000, "rocket");
  }
  function arriveTop() {
    lift = null; onTop = true;
    G.place(EYE.x, EYE.y, EYE.z, yaw0, -1.15);
    G.setMode("play"); G.perched(true);
    const kmh = Math.round(Math.hypot(...wind) * 3.6), dir = ["E", "SE", "S", "SO", "O", "NO", "N", "NE"][((Math.round(Math.atan2(wind[1], wind[0]) / (Math.PI / 4)) % 8) + 8) % 8];
    G.banner("CRACHE SUR LES PASSANTS!", (G.touch ? "VISE LE SOL · FEU: CRACHER · MAINTENIR = PLUS GROS" : "VISE LE SOL · CLIC: CRACHER · MAINTENIR = PLUS GROS · Z: ZOOM") + ` · 3 DE SUITE = GLAIRE · VENT ${kmh} KM/H VERS ${dir === "E" || dir === "O" ? "L'" : "LE "}${dir}`, 4200, "rocket");
    G.hud();
  }
  function leave(how = "stop") {             // the lift back down
    if (!active || lift) return;
    const n = hits;
    onTop = false; pressed = false; charge = 0; aimRing.visible = false; G.perched(false); fov = FOV0;
    lift = { dir: "down", t: 0, dur: 1.8, from: camera.position.clone(), yaw: yaw0 };
    G.setMode("lift"); ding();
    if (how === "done") {
      G.addScore(n); G.heal(100); G.sfx.fanfare(); setTimeout(() => G.sfx.fanfare(), 700); G.flash(0xb9d84a, 0.3);
      const title = n >= 14 ? "LAMA D'OR!" : n >= 7 ? "LAMA D'ARGENT!" : "LAMA DE BRONZE!";
      G.banner(title, `+${(G.score() - score0) * 100} · ${n} PASSANT${n === 1 ? "" : "S"} ARROSE${n === 1 ? "" : "S"}${glaires ? ` · ${glaires} GLAIRE${glaires === 1 ? "" : "S"}` : ""}`, 7000, "award");
      const t = G.q(".sbanner"), cv = document.createElement("canvas"); cv.className = "strophy"; cv.width = cv.height = 96; t.prepend(cv);
      const g = cv.getContext("2d"), gold = n >= 14 ? "#e8c23a" : n >= 7 ? "#c9ced2" : "#b87333";
      // a little pixel llama on a plinth (llamas spit too)
      for (const [x, y, w, h, c] of [[30, 40, 40, 22, gold], [60, 14, 10, 30, gold], [58, 10, 16, 10, gold], [72, 14, 6, 4, gold], [62, 6, 4, 6, gold], [68, 6, 4, 6, gold],
        [32, 62, 6, 14, gold], [44, 62, 6, 14, gold], [54, 62, 6, 14, gold], [64, 62, 6, 14, gold], [24, 40, 8, 8, gold], [66, 12, 3, 3, "#15181a"],
        [80, 16, 6, 4, "#b9d84a"], [88, 18, 4, 4, "#b9d84a"], [20, 78, 64, 6, "#5e3b1c"], [16, 84, 72, 8, "#8a5a2e"]]) { g.fillStyle = c; g.fillRect(x, y, w, h); }
    } else G.banner("ON REDESCEND", n ? `${n} PASSANT${n === 1 ? "" : "S"} ARROSE${n === 1 ? "" : "S"}` : "LES PASSANTS L'ONT ECHAPPE BELLE", 2200, "boom");
  }
  function arriveDown() {
    lift = null; active = false; homeCool = 5; away = false;
    const [x, z] = G.standSpot(hx + NX * 2.5, hz + NZ * 2.5);
    G.place(x, G.surfaceAt(x, z) + G.EYE, z, yaw0, 0);
    G.onExit(); G.setMode("play"); G.hud();
  }
  // the lift ride: up the outside of the façade, facing the wall, then a turn round to lean over; down is the reverse
  const E3 = new THREE.Vector3(), Eul = new THREE.Euler(0, 0, 0, "YXZ");
  function liftTick(dt) {
    lift.t += dt;
    const k = Math.min(1, lift.t / lift.dur), sm = k * k * (3 - 2 * k);
    let yaw, pitch;
    if (lift.dir === "up") {
      // a glass lift on the outside of the façade: you rise with your back to the wall, the city opening up in front
      const f = Math.min(1, k * 4), fs = f * f * (3 - 2 * f), ex = mx + NX * 1.2, ez = mz + NZ * 1.2;
      E3.set(lift.from.x + (ex - lift.from.x) * fs, lift.y0 + (EYE.y - lift.y0) * sm, lift.from.z + (ez - lift.from.z) * fs);
      if (k > 0.85) { const g = (k - 0.85) / 0.15; E3.x += (EYE.x - ex) * g; E3.z += (EYE.z - ez) * g; }
      let dy = yaw0 - lift.yawS; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      const down = clamp((k - 0.7) / 0.3, 0, 1), dd = down * down * (3 - 2 * down);
      yaw = lift.yawS + dy * fs; pitch = -0.12 * Math.sin(Math.min(1, k / 0.7) * Math.PI / 2) * (1 - dd) - 1.15 * dd;
      if (k >= 1) { arriveTop(); return false; }
    } else {
      const ex = hx + NX * 2.5, ez = hz + NZ * 2.5, gy = G.surfaceAt(ex, ez) + G.EYE, f = clamp(k * 1.4, 0, 1);
      E3.set(lift.from.x + (ex - lift.from.x) * f, lift.from.y + (gy - lift.from.y) * (k * k), lift.from.z + (ez - lift.from.z) * f);
      yaw = yaw0; pitch = -1.15 * (1 - sm);
      if (k >= 1) { arriveDown(); return false; }
    }
    // the scene's yaw convention: forward = (sin yaw, -cos yaw); camera Euler y = -yaw
    camera.position.copy(E3); camera.quaternion.setFromEuler(Eul.set(pitch, -yaw, 0, "YXZ")); camera.updateMatrixWorld();
    G.target(E3.x + Math.sin(yaw) * 60, E3.z - Math.cos(yaw) * 60);
    if (camera.fov !== 70) { camera.fov = 70; camera.updateProjectionMatrix(); }
    G.frame(dt);
    return true;
  }

  // ------------------------------------------------------------ spitting
  const mouth = new THREE.Vector3();
  function launch(power, out) {
    camera.getWorldDirection(fwd);
    mouth.copy(camera.position).addScaledVector(fwd, 0.3); mouth.y -= 0.12;
    // where the crosshair meets the ground (or a wall): the spit is sent to land there in still air
    let t = 0.5, px = 0, py = 0, pz = 0;
    for (; t < 160; t += 0.5) { px = mouth.x + fwd.x * t; py = mouth.y + fwd.y * t; pz = mouth.z + fwd.z * t; if (py < G.groundAt(px, pz) || wallAt(px, pz, py)) break; }
    const dx = px - mouth.x, dz = pz - mouth.z, d = Math.hypot(dx, dz) || 1e-6, fall = Math.max(1, mouth.y - py), vy = 0.6;
    const tf = (vy + Math.sqrt(vy * vy + 2 * 9.8 * fall)) / 9.8, v = Math.min(VMAX, d * DRAG / (1 - Math.exp(-DRAG * tf)));
    return Object.assign(out, { x: mouth.x, y: mouth.y, z: mouth.z, vx: dx / d * v, vy, vz: dz / d * v, t: 0, r: 0.04 + 0.14 * power });
  }
  function advance(b, h) {
    b.vy -= 9.8 * h; b.vx += (wind[0] - b.vx) * DRAG * h; b.vz += (wind[1] - b.vz) * DRAG * h;
    b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h; b.t += h;
  }
  function spit(power) {
    coolT = 0.35;
    const big = glaire; glaire = false;
    gobs.push({ ...launch(power, {}), big, spin: rnd(0, 6), s: big ? 1 : 1.2 + power * 1.6 });
    ptou(big); G.kick(big ? 0.6 : 0.3);
    if (big) G.pop("GLAAAAAIRE...", "big");
    G.hud();
  }
  function personAt(x, y, z, r = 0) {
    for (const p of pool) {
      if (!p.root.visible || p.state === "in") continue;
      const d = Math.hypot(x - p.x, z - p.z), s = p.s;
      if (p.brolly && d < 0.62 + r && y > p.y + 2.0 * s && y < p.y + 2.35 * s) return { p, brolly: true };
      if (d > 0.48 + r || y < p.y || y > p.y + 1.85 * s + r) continue;
      return { p, head: d < 0.25 + r * 0.3 && y > p.y + 1.45 * s };
    }
    return null;
  }
  // a wall in the way? Not the tower's own face: the 1 m walk grid sticks out of the drawn façade by up to a metre
  const wallAt = (x, z, y) => (x - mx) * NX + (z - mz) * NZ > 1.4 && G.solid(x, z, y);
  function probe(b) {
    const h = personAt(b.x, b.y, b.z, b.big ? 0.3 : b.r); if (h) return { kind: "person", ...h };
    if (b.y < G.groundAt(b.x, b.z)) return { kind: "ground" };
    if (b.t > 0.3 && wallAt(b.x, b.z, b.y)) return { kind: "solid" };
    return null;
  }
  function goo(x, y, z, n, sp = 2.5, col = SLIME) {
    for (let k = 0; k < n; k++) { const [a, c, e] = G.sph(); G.emit(x, y, z, a * sp, Math.abs(c) * sp * 0.6 + 0.3, e * sp, k % 3 ? col : GOB2, rnd(0.4, 0.9)); }
  }
  function decal(x, z, s) { decals.push({ x, y: G.groundAt(x, z) + 0.02, z, s, r: rnd(0, 6) }); if (decals.length > MAXD) decals.shift(); drawDecals(); }
  function react(p, head, x, y, z, big) {
    p.hitT = 0.25; p.hits++; stain(p, head ? p.head : p.body, x, y, z);
    setTimeout(() => shout(p), 150);
    if (p.state !== "flee") setState(p, "hit", big ? 2 : 1.5);
    if (big) p.hits = Math.max(p.hits, 2);
  }
  function scoreHit(p, head) {
    const eye = p.kind === "tour" && p.state === "photo" && head;
    let pts = (head ? 2 : 1) * (p.kind === "nazi" || eye ? 3 : 1) * (p.kind === "news" ? 2 : 1);
    return { pts, word: eye ? "EN PLEIN DANS L'OEIL!" : head ? pick(HEAD) : pick(BY[p.kind] && Math.random() < 0.6 ? BY[p.kind] : LINES) };
  }
  function land(b, hit) {
    const big = b.big;
    if (big) {                                 // the GLAIRE: everyone within reach gets some
      splat(1, true); goo(b.x, b.y, b.z, 60, 5, GLAIRE); decal(b.x, b.z, 3.2);
      let n = 0, pts = 0;
      for (const p of pool) {
        if (!p.root.visible || p.state === "in") continue;
        if (Math.hypot(p.x - b.x, p.z - b.z) > GLAIRE_R) continue;
        if (p.kind === "pol") whistle();
        n++; pts += 5 + (p.kind === "nazi" ? 10 : 0); react(p, true, p.x, p.y + 1.8, p.z, true);
        if (n === 1) setTimeout(() => say(pick(BY[p.kind] || LINES)), 300);
      }
      if (n) { hits += n; glaires++; pts += 10; G.banner(pick(GLAIRES), `+${pts * 100} · ${n} VICTIME${n > 1 ? "S" : ""}`, 1800, "boom"); G.flash(0xb9d84a, 0.25); G.sfx.fanfare(); }
      else G.banner("GLAIRE PERDUE...", "ELLE S'ETALE SUR LE BITUME", 1500);
      if (pts) G.addScore(pts);
      combo = 0; G.hud(); return;
    }
    if (hit?.kind === "person" && hit.brolly) {
      splat(0.6); goo(b.x, b.y, b.z, 10, 2); combo = 0;
      G.pop("PARAPLUIE!", ""); setTimeout(() => say(pick(BY.brolly)), 250); G.hud(); return;
    }
    if (hit?.kind === "person") {
      const p = hit.p; splat(1); goo(b.x, b.y, b.z, 18);
      if (p.kind === "pol") whistle();                      // the officer counts like anyone else (Seb), he just blows his whistle
      react(p, hit.head, b.x, b.y, b.z, false);
      const { pts, word } = scoreHit(p, hit.head);
      hits++; combo++; G.addScore(pts);
      G.pop(`+${pts * 100} ${p.kind === "nazi" ? "UN NAZI! x3" : p.kind === "pol" ? "UN AGENT!" : hit.head ? "SUR LA TETE" : pick(SPLAT)}`, hit.head || p.kind === "nazi" ? "big" : "");
      setTimeout(() => say(word), 300);
      if (combo >= 3) { combo = 0; glaire = true; G.banner("GLAIRE CHARGEE!", "TROIS DE SUITE · LA PROCHAINE VA FAIRE MAL", 1800, "rocket"); G.sfx.wave(); }
      G.hud(); return;
    }
    // a miss
    combo = 0; splat(0.35); goo(b.x, b.y + 0.05, b.z, 6, 1.5);
    if (hit?.kind === "ground") decal(b.x, b.z, rnd(0.8, 1.2));
    G.hud();
  }
  function stepGobs(dt) {
    for (let k = gobs.length - 1; k >= 0; k--) {
      const b = gobs[k], n = Math.max(1, Math.ceil(Math.hypot(b.vx, b.vy, b.vz) * dt / 0.12));
      let hit = null;
      for (let s = 0; s < n && !hit; s++) { advance(b, dt / n); hit = probe(b); }
      if (b.big && Math.random() < 0.6) G.emit(b.x, b.y + 0.3, b.z, rnd(-0.2, 0.2), 0.5, rnd(-0.2, 0.2), GLAIRE2, 0.5, 2, false);
      if (hit || b.t > 9) { land(b, hit); gobs.splice(k, 1); }
    }
  }
  // the landing ring: run the same flight from where you look now
  const sim = {};
  function predict(pw) {
    launch(pw ?? (pressed ? charge / 0.8 : 0), sim);
    for (let i = 0; i < 400; i++) {
      advance(sim, 0.025);
      if (sim.t > 0.3 && (sim.y < G.groundAt(sim.x, sim.z) || wallAt(sim.x, sim.z, sim.y))) break;
    }
    aimRing.position.set(sim.x, Math.max(G.groundAt(sim.x, sim.z), G.surfaceAt(sim.x, sim.z)) + 0.06, sim.z);
    aimRing.scale.setScalar(glaire ? GLAIRE_R / 0.8 : 1);
    aimRing.material.opacity = pressed ? 1 : 0.8 + 0.2 * Math.sin(performance.now() / 120);
    aimRing.material.color.setHex(glaire ? 0xffe83a : 0xc8ff5a);
  }

  // ------------------------------------------------------------ per frame
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P3 = new THREE.Vector3(), S3 = new THREE.Vector3(), X1 = new THREE.Vector3(1, 0, 0);
  function drawDecals() {
    decals.forEach((d, i) => { Q.setFromAxisAngle(up, d.r); M.compose(P3.set(d.x, d.y, d.z), Q, S3.set(d.s, 1, d.s)); decMesh.setMatrixAt(i, M); });
    decMesh.count = decals.length; decMesh.instanceMatrix.needsUpdate = true;
  }
  function draw() {
    let n = 0; glaireMesh.visible = false;
    for (const b of gobs) {
      Q.setFromAxisAngle(X1, b.spin + b.t * 6);
      if (b.big) { glaireMesh.visible = true; glaireMesh.position.set(b.x, b.y, b.z); glaireMesh.quaternion.copy(Q); glaireMesh.scale.set(1, 1 + Math.min(1.5, -b.vy * 0.06), 1); continue; }
      if (n >= MAXG) continue;
      M.compose(P3.set(b.x, b.y, b.z), Q, S3.set(b.s, b.s * (1 + Math.min(1.2, -b.vy * 0.06)), b.s)); gobMesh.setMatrixAt(n++, M);
    }
    gobMesh.count = n; gobMesh.instanceMatrix.needsUpdate = true;
  }
  function tick(dt) { return lift ? liftTick(dt) : false; }
  function update(dt, now) {
    const dHome = Math.hypot(home.x - pl.x, home.z - pl.z), show = active || dHome < SHOW_D, play = G.mode() === "play";
    doorMesh.visible = parMesh.visible = show;
    if (!show) { for (const p of pool) if (p.state !== "in") { p.state = "in"; p.root.visible = false; } return; }
    // people come and go: a few at all times, more while you are up there
    if (dt && (spawnT -= dt) <= 0) {
      spawnT = onTop ? rnd(0.6, 1.8) : rnd(2, 5);
      if (pool.filter(p => p.state !== "in").length < (onTop ? MAX_OUT : IDLE_OUT)) comeOut();
    }
    if (dt) for (const p of pool) if (p.state !== "in") step(p, dt);
    for (const p of pool) if (p.root.visible) pose(p, now);
    if (!active) {
      homeCool = Math.max(0, homeCool - dt);
      if (dHome > 5) away = true;
      if (play && !greeted && dHome < 50) { greeted = true; G.banner("TOUR DU MOLARD", "LA PORTE DE LA TOUR EST OUVERTE... ON MONTE CRACHER?", 3000, "rocket"); }
      if (play && dt && dHome < 30 && Math.random() < dt * 6) G.emit(hx + rnd(-0.8, 0.8), G.groundAt(hx, hz) + rnd(0.2, 2.2), hz + rnd(-0.8, 0.8), 0, 0.8, 0, 0xe8a23a, 0.8, 0, false);
      if (play && dt && away && homeCool <= 0 && dHome < 2.2 && !G.busy()) enter();
      if (dt) stepGobs(dt);
      draw(); return;
    }
    if (dt && play && onTop) {
      coolT -= dt;
      if (pressed) { charge = Math.min(0.8, charge + dt); if (!hawked && charge > 0.12) { hawked = true; hawk(); } }
      if (pressed && !G.firing()) { pressed = false; hawked = false; if (coolT <= 0) spit(charge / 0.8); charge = 0; }
      const t0 = Math.ceil(timeLeft); timeLeft -= dt;
      if (Math.ceil(timeLeft) !== t0) { G.hud(); if (timeLeft <= 5.5 && timeLeft > 0) G.tone(880, 0.06, 0.1); }
      stepGobs(dt); predict(); aimRing.visible = true;
      if (timeLeft <= 0 && !gobs.length) { leave("done"); draw(); return; }
    } else if (dt && !lift) stepGobs(dt);
    if (lift) aimRing.visible = false;
    draw();
  }

  return {
    get active() { return active; },
    get top() { return onTop; },
    get charge() { return charge; },
    get fov() { return fov; },
    get hudName() { return `CRACHATS · ${Math.max(0, Math.ceil(timeLeft))} S`; },
    get hudAmmo() { return glaire ? "GLAIRE!" : `${combo}/3`; },
    yaw0, home, update, tick, leave,
    show(on) { doorMesh.visible = parMesh.visible = on; if (!on) for (const p of pool) { p.state = "in"; p.root.visible = false; } },   // hidden in 1840
    press() { if (onTop && G.mode() === "play" && timeLeft > 0 && coolT <= 0) pressed = true; },
    zoom() { if (onTop) { fov = fov === FOV0 ? FOV1 : FOV0; G.tone(fov < FOV0 ? 1100 : 660, 0.05, 0.08, "square"); } },
    dots(dot) {
      if (Math.hypot(home.x - pl.x, home.z - pl.z) > 200 && !active) return;
      dot(home.x, home.z, "#b9d84a", 4);
      for (const p of pool) if (p.root.visible) dot(p.x, p.z, p.kind === "pol" ? "#2f5fb0" : p.kind === "nazi" ? "#c23a22" : "#f2e6c8", 2.5);
    },
    reset() {
      if (active) { active = false; onTop = false; lift = null; G.perched(false); G.onExit(); }
      gobs.length = 0; pressed = false; charge = 0; homeCool = 0; away = true; greeted = false; glaire = false; combo = 0; aimRing.visible = false; fov = FOV0;
      for (const p of pool) { p.state = "in"; p.root.visible = false; clearStains(p); }
    },
    warm(M0) { gobMesh.count = 1; gobMesh.setMatrixAt(0, M0); gobMesh.instanceMatrix.needsUpdate = true; decMesh.count = 1; decMesh.setMatrixAt(0, M0); decMesh.instanceMatrix.needsUpdate = true; },
    unwarm() { gobMesh.count = 0; drawDecals(); },
    debug: { decals, landing: pw => (predict(pw), [sim.x, sim.y, sim.z]),
      landingFor(yaw, pitch, pw) { camera.position.set(EYE.x, EYE.y, EYE.z); camera.quaternion.setFromEuler(Eul.set(pitch, -yaw, 0, "YXZ")); camera.updateMatrixWorld(); predict(pw); return [sim.x, sim.y, sim.z]; }, enter, leave, spit: p => spit(p), probe, pool, lanes, door, EYE, face, comeOut, gobs, wind: v => (v ? (wind = v) : wind),
      get timeLeft() { return timeLeft; }, set timeLeft(v) { timeLeft = v; }, get hits() { return hits; }, get combo() { return combo; }, get glaire() { return glaire; }, set glaire(v) { glaire = v; } },
    dispose() {
      for (const o of [doorMesh, parMesh, gobMesh, decMesh, glaireMesh, aimRing]) { scene.remove(o); o.dispose?.(); }
      for (const o of [aimRing, aimRim, aimDot]) o.geometry.dispose(); aimRing.material.dispose(); aimRim.material.dispose();
      for (const p of pool) scene.remove(p.root);
      for (const g of geos) g.dispose();
    },
  };
}
