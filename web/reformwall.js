// The Reformation Wall (Mur des Réformateurs, Parc des Bastions, 1909-1917), drawn by hand for the "drawn" (lite) 3D
// model, like cathedral.js. The 4 m smooth ground turns the old rampart, the wall and its moat into one soft slope,
// so this file also gives back the ground there (heightAt: lawn, moat, rampart top) and sinks the city ground under
// it (sink). Measured on the 1 m swissSURFACE3D surface (web/data/3d): the wall face runs 35.5° south of east, the
// moat in front of it is 116 m long and 2.7 m wide (LiDAR returns at 377.4 m; the water is drawn higher), the lawn at 378.6 m, the rampart promenade
// on top at 385.2 m in the middle, rising 1.45 cm a metre to the east.
// Parts: the wall with its plinth, cornice and parapet, the projecting backdrop of the central group, the four 5 m
// reformers (Farel, Calvin, Bèze, Knox) on their common pedestal with the IHS, the six 3 m statues on pedestals
// standing in the moat (Frederick William, William the Silent, Coligny | Roger Williams, Cromwell, Bocskai), bas-relief
// panels between them, POST TENEBRAS ... LUX in big letters either side of the centre, the Luther and Zwingli stones
// at the ends, the moat and its kerb, and a lawn slab in front.
// Local frame: u along the wall (to the viewer's right, ESE), v out of the wall towards the park (SSW), y metres
// above the lawn. makePaint() adds a paint layer (a canvas laid flat on the wall) for the balloon game (balloons.js).
import * as THREE from "three";

export const REFORM = { x: 1968.75, z: 2389.68, lawn: 378.6, angle: 35.54 };
const CA = Math.cos(REFORM.angle * Math.PI / 180), SA = Math.sin(REFORM.angle * Math.PI / 180);
const top = u => 6.54 + 0.0145 * u;        // rampart promenade (= top of the wall face), above the lawn
const PARA = 0.9;                          // parapet on top
const UW = 62, UM = 58, VM = 3.35;         // wall half length, moat half length, moat outer edge
const WATER = -0.45;                       // moat water (the LiDAR sees ~1.2 m down, too deep for a full moat)

export const toWall = (x, z) => { const dx = x - REFORM.x, dz = z - REFORM.z; return [dx * CA + dz * SA, -dx * SA + dz * CA]; };
export const toWorld = (u, v) => [REFORM.x + u * CA - v * SA, REFORM.z + u * SA + v * CA];

const COL = {
  wall: [0.84, 0.82, 0.76],     // light grey limestone
  dark: [0.72, 0.70, 0.64],     // plinth, kerb, string courses
  relief: [0.78, 0.76, 0.70],
  statue: [0.92, 0.90, 0.85],   // the statues, a paler stone
  book: [0.80, 0.77, 0.70],
  letter: [0.16, 0.18, 0.19],   // engraved letters: in shadow
  water: [0.03, 0.17, 0.21],    // like the SITG water of the drawn model
  lawn: [0.70, 0.68, 0.64],     // the drawn model's ground
  path: [0.70, 0.68, 0.64],
};

// 5x7 pixel capitals for the inscriptions
const FONT = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"], B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"], G: ["01111", "10000", "10000", "10011", "10001", "10001", "01111"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"], I: ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"], N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"], P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"], S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"], U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  W: ["10001", "10001", "10001", "10101", "10101", "10101", "01010"], X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
};

// statues: u, v (centre of the figure), y of the feet, height, name, pose
export const STATUES = [
  { u: -5.4, v: 1.15, y: 0.6, h: 5, name: "FAREL", big: true, pose: "raise" },
  { u: -1.8, v: 1.15, y: 0.6, h: 5, name: "CALVIN", big: true, pose: "open" },
  { u: 1.8, v: 1.15, y: 0.6, h: 5, name: "BEZE", big: true, pose: "side" },
  { u: 5.4, v: 1.15, y: 0.6, h: 5, name: "KNOX", big: true, pose: "low" },
  { u: -37, v: 0.85, y: 1.2, h: 3, name: "FREDERIC-GUILLAUME", pose: "sword" },
  { u: -27, v: 0.85, y: 1.2, h: 3, name: "GUILLAUME LE TACITURNE", pose: "hat" },
  { u: -17, v: 0.85, y: 1.2, h: 3, name: "COLIGNY", pose: "sword" },
  { u: 17, v: 0.85, y: 1.2, h: 3, name: "ROGER WILLIAMS", pose: "hat" },
  { u: 27, v: 0.85, y: 1.2, h: 3, name: "CROMWELL", pose: "sword" },
  { u: 37, v: 0.85, y: 1.2, h: 3, name: "BOCSKAI", pose: "sword" },
];
// solid blocks in front of the wall (the balloons splat on them): [u0, u1, v0, v1, y1]
export const BLOCKS = [
  [-8, 8, 0, 2.4, -0.1],                      // central platform
  [-7.6, 7.6, 0.2, 2.1, 0.6],                 // common pedestal of the four
  ...[-37, -27, -17, 17, 27, 37].map(u => [u - 1, u + 1, 0.1, 1.55, 1.2]),
  [-51.6, -48.4, 0.1, 1.6, 2.4], [48.4, 51.6, 0.1, 1.6, 2.4],   // Luther and Zwingli stones
];
// the inscriptions, for the game: [u0, u1, y0, y1, word]
export const WORDS = [];

export function buildReformWall(groundAt0) {
  const L = REFORM.lawn;
  WORDS.length = 0;
  const P = [], K = [], Px = [], Kx = [];      // P/K: outlined parts; Px/Kx: no outlines (letters, water, lawn)
  let out = P, outK = K;
  const w = ([u, v, y]) => { const [x, z] = toWorld(u, v); return [x, L + y, z]; };
  const tri = (a, b, c, col) => { for (const p of [a, b, c]) { out.push(...w(p)); outK.push(...col); } };
  const quad = (a, b, c, d, col) => { tri(a, b, c, col); tri(a, c, d, col); };
  // a box whose bottom/top may slope along u: y0a/y1a at u0, y0b/y1b at u1
  function bar(u0, u1, v0, v1, y0a, y1a, y0b = y0a, y1b = y1a, col = COL.wall, topCol = col) {
    quad([u0, v1, y0a], [u1, v1, y0b], [u1, v1, y1b], [u0, v1, y1a], col);     // front
    quad([u1, v0, y0b], [u0, v0, y0a], [u0, v0, y1a], [u1, v0, y1b], col);     // back
    quad([u0, v0, y0a], [u0, v1, y0a], [u0, v1, y1a], [u0, v0, y1a], col);
    quad([u1, v1, y0b], [u1, v0, y0b], [u1, v0, y1b], [u1, v1, y1b], col);
    quad([u0, v1, y1a], [u1, v1, y1b], [u1, v0, y1b], [u0, v0, y1a], topCol);
  }
  const box = (u0, u1, v0, v1, y0, y1, col) => bar(u0, u1, v0, v1, y0, y1, y0, y1, col);
  const wallBar = (u0, u1, v0, v1, dy0, dy1, col, topCol) => bar(u0, u1, v0, v1, top(u0) + dy0, top(u0) + dy1, top(u1) + dy0, top(u1) + dy1, col, topCol);
  // pixel text on the wall face (plane v), left edge u0, bottom y0, pixel size px
  function text(str, u0, y0, px, v, gap = 1, col = COL.letter) {
    const was = [out, outK]; out = Px; outK = Kx;
    let u = u0;
    for (const ch of str) {
      const g = FONT[ch];
      if (g) g.forEach((row, r) => [...row].forEach((b, c) => {
        if (b !== "1") return;
        const a = u + c * px, y = y0 + (6 - r) * px;
        quad([a, v, y], [a + px, v, y], [a + px, v, y + px], [a, v, y + px], col);
      }));
      u += (5 + gap) * px;
    }
    [out, outK] = was;
    return u - gap * px;
  }
  const textW = (str, px, gap = 1) => str.length * (5 + gap) * px - gap * px;

  // ---- the wall: body (deep, so the old slope behind stays inside it), plinth, cornice, parapet
  bar(-UW, UW, -11, 0, -2.2, top(-UW), -2.2, top(UW), COL.wall, COL.path);
  box(-UW, UW, 0, 0.25, -2.2, 0.35, COL.dark);                                // plinth course in the moat
  box(-UW, UW, 0, 0.12, 4.45, 4.65, COL.dark);                                // string course
  wallBar(-UW - 0.3, UW + 0.3, -0.1, 0.35, -0.4, 0, COL.dark);                // cornice
  wallBar(-UW, UW, -0.55, 0, 0, PARA, COL.wall);                              // parapet
  for (let u = -UW + 4; u < UW; u += 8) if (Math.abs(u) > 10) box(u - 0.35, u + 0.35, 0, 0.18, 0.35, 4.45, COL.wall);   // pilasters

  // ---- central group: projecting backdrop, platform, pedestal with IHS, the four reformers
  box(-9.5, 9.5, 0, 0.45, 0.35, top(0) - 0.4, COL.wall);
  box(-10, 10, 0, 0.6, top(0) - 0.75, top(0) - 0.4, COL.dark);
  box(-8, 8, 0, 2.4, -2.2, -0.1, COL.dark);
  box(-7.6, 7.6, 0.2, 2.1, -0.1, 0.6, COL.wall);
  text("IHS", -textW("IHS", 0.07) / 2, -0.02, 0.07, 2.13);

  // ---- the six 3 m statues on pedestals in the moat, bas-reliefs between them
  for (const u of [-37, -27, -17, 17, 27, 37]) { box(u - 1, u + 1, 0.1, 1.55, -2.2, 1.2, COL.dark); box(u - 1.15, u + 1.15, 0.05, 1.7, 0.95, 1.2, COL.wall); }
  for (const s of [-1, 1]) for (const c of [12, 22, 32, 42]) {
    const u = c * s;
    box(u - 3, u + 3, 0, 0.1, 0.9, 3.7, COL.relief);
    box(u - 3.2, u + 3.2, 0, 0.18, 3.7, 3.9, COL.dark); box(u - 3.2, u + 3.2, 0, 0.18, 0.7, 0.9, COL.dark);
    // a crowd in low relief: a few robed figures, a table or a ship's hull depending on the panel
    const n = 3 + ((c / 10) % 3);
    for (let k = 0; k < n; k++) {
      const a = u - 2.4 + (k + 0.5) * 4.8 / n, hh = 1.6 + 0.3 * ((k * 7 + c) % 3) / 2;
      box(a - 0.26, a + 0.26, 0.1, 0.2, 1.1, 1.1 + hh * 0.55, COL.wall);                 // gown
      box(a - 0.2, a + 0.2, 0.1, 0.2, 1.1 + hh * 0.55, 1.1 + hh - 0.05, COL.wall);
      box(a - 0.3, a + 0.3, 0.1, 0.21, 1.1 + hh - 0.25, 1.1 + hh, COL.wall);              // shoulders
      box(a - 0.12, a + 0.12, 0.1, 0.24, 1.1 + hh, 1.1 + hh + 0.3, COL.wall);             // head
    }
    if (c === 22 || c === 42) box(u - 1.6, u + 1.6, 0.1, 0.16, 1.4, 1.75, COL.dark);
  }

  // ---- Luther and Zwingli: plain stones at the ends
  for (const [u, name] of [[-50, "LUTHER"], [50, "ZWINGLI"]]) {
    box(u - 1.6, u + 1.6, 0.1, 1.6, -2.2, 2.4, COL.wall); box(u - 1.75, u + 1.75, 0.05, 1.75, 2.4, 2.65, COL.dark);
    text(name, u - textW(name, 0.06) / 2, 1.6, 0.06, 1.63);
  }

  // ---- the statues
  for (const S of STATUES) figure(S);
  function figure({ u: cu, v: cv, y: y0, h, pose, big }) {
    const k = h / 5, b = (u0, u1, v0, v1, ya, yb, col = COL.statue) => box(cu + u0 * k, cu + u1 * k, cv + v0 * k, cv + v1 * k, y0 + ya * k, y0 + yb * k, col);
    b(-0.86, 0.86, -0.5, 0.6, 0, 0.3);                    // hem
    b(-0.8, 0.8, -0.48, 0.54, 0.3, 1.4);                  // gown, flaring to the feet
    b(-0.73, 0.73, -0.46, 0.5, 1.4, 2.5);
    for (const f of [-0.32, 0.32]) b(f - 0.07, f + 0.07, 0.54, 0.6, 0.35, 1.4, COL.relief);   // folds
    b(-0.07, 0.07, 0.5, 0.56, 1.4, 2.4, COL.relief);
    b(-0.64, 0.64, -0.44, 0.46, 2.5, 3.55);               // chest
    b(-0.84, 0.84, -0.42, 0.42, 3.5, 3.92);               // gown collar
    b(-0.17, 0.17, -0.12, 0.2, 3.95, 4.12);               // neck
    b(-0.27, 0.27, -0.25, 0.3, 4.1, 4.66);                // head
    b(-0.22, 0.22, 0.18, big ? 0.4 : 0.34, big ? 3.55 : 3.85, 4.3);   // beard
    if (pose === "hat") { b(-0.5, 0.5, -0.45, 0.5, 4.6, 4.68); b(-0.28, 0.28, -0.26, 0.31, 4.66, 5.05); }
    else if (pose === "sword") { b(-0.29, 0.29, -0.27, 0.32, 4.58, 4.72); b(0.66, 0.74, 0.0, 0.1, 0.3, 2.3, COL.book); b(0.58, 0.82, -0.05, 0.15, 2.3, 2.38, COL.book); }
    else b(-0.31, 0.31, -0.29, 0.33, 4.6, 4.88);          // flat bonnet
    // arms and the Bible
    const arm = (s, raise) => raise ? b(Math.min(s * 0.62, s * 0.9), Math.max(s * 0.62, s * 0.9), -0.2, 0.24, 3.3, 4.95) : b(Math.min(s * 0.64, s * 0.92), Math.max(s * 0.64, s * 0.92), -0.26, 0.32, 2.15, 3.75);
    if (pose === "raise") { arm(-1, true); arm(1, false); b(-1.05, -0.5, -0.05, 0.14, 4.85, 5.45, COL.book); }
    else if (pose === "open") { arm(-1); arm(1); b(-0.45, 0.45, 0.42, 0.78, 2.75, 3.0); b(-0.5, 0.5, 0.6, 0.9, 2.95, 3.55, COL.book); b(-0.02, 0.02, 0.88, 0.92, 2.95, 3.55, COL.relief); }
    else if (pose === "side") { arm(-1); arm(1); b(-0.6, -0.05, 0.42, 0.72, 2.55, 2.85); b(-0.62, -0.1, 0.45, 0.62, 2.7, 3.5, COL.book); }
    else if (pose === "low") { arm(-1); arm(1); b(-0.5, 0.5, 0.42, 0.75, 2.2, 2.5); b(-0.4, 0.4, 0.5, 0.72, 2.3, 2.9, COL.book); }
    else { arm(-1); arm(1); }
  }

  // ---- the moat: kerb and ends (outlined); water (not)
  box(-UM, UM, VM - 0.35, VM, -1.9, 0.06, COL.dark);
  for (const s of [-1, 1]) box(s > 0 ? UM : -UM - 0.35, s > 0 ? UM + 0.35 : -UM, 0, VM, -1.9, 0.06, COL.dark);

  // ---- the inscription: POST TENEBRAS on the left of the centre, LUX on the right, spaced out
  const PX = 0.15, Y = 4.74, LX = textW("POST TENEBRAS", PX);
  const lu = -10.5 - LX;
  let a = text("POST", lu, Y, PX, 0.03); WORDS.push([lu, a, Y, Y + 7 * PX, "POST"]);
  const tb = lu + 5 * 6 * PX; a = text("TENEBRAS", tb, Y, PX, 0.03); WORDS.push([tb, a, Y, Y + 7 * PX, "TENEBRAS"]);
  const lux0 = 10.5 + (LX - textW("LUX", PX, 9)) / 2; a = text("LUX", lux0, Y, PX, 0.03, 9); WORDS.push([lux0, a, Y, Y + 7 * PX, "LUX"]);

  // edges of the outlined parts only
  const g0 = new THREE.BufferGeometry(); g0.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
  const edges = Array.from(new THREE.EdgesGeometry(g0, 35).attributes.position.array); g0.dispose();

  // ---- water and lawn: drawn, not outlined
  out = Px; outK = Kx;
  quad([-UM, 0.25, WATER], [UM, 0.25, WATER], [UM, VM - 0.35, WATER], [-UM, VM - 0.35, WATER], COL.water);
  const slab = (x, z) => lawnAt(groundAt0, x, z) - L;
  for (let u = -UW; u < UW; u += 1) for (let v = 0; v < 16; v += 1) {
    if (Math.abs(u + 0.5) < UM + 0.35 && v < VM) continue;
    const pts = [[u, v], [u + 1, v], [u + 1, v + 1], [u, v + 1]].map(([pu, pv]) => [pu, pv, slab(...toWorld(pu, pv))]);
    quad(pts[0], pts[3], pts[2], pts[1], COL.lawn);
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(P.concat(Px), 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(K.concat(Kx), 3));
  g.computeVertexNormals(); g.computeBoundingSphere();
  return { geometry: g, edges };
}

// the lawn slab in front of the moat: flat near the wall (the 4 m ground there still holds the old slope), then
// following the park ground, always a hair above it
function lawnAt(groundAt0, x, z) {
  const v = toWall(x, z)[1], f = Math.min(1, Math.max(0, (v - 6) / 4)), L = REFORM.lawn;
  return L + 0.02 + f * Math.max(0, groundAt0(x, z) - L + 0.01);
}

// ground for walking. heightAt: lawn (following the park), moat water, rampart top; null outside.
export function makeReformGround(groundAt0) {
  const L = REFORM.lawn;
  const heightAt = (x, z) => {
    const [u, v] = toWall(x, z);
    if (Math.abs(u) > UW || v < -11 || v > 16) return null;
    if (v < 0) return L + top(u);
    if (Math.abs(u) <= UM + 0.35 && v < VM) return L + WATER;
    return lawnAt(groundAt0, x, z);
  };
  const rect = (u0, u1, v0, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].flatMap(([u, v]) => toWorld(u, v));
  return {
    heightAt,
    solid: [[rect(-UW, UW, -3, 0.05)]],            // shooter walk grid: the wall (a building) ...
    moat: [[rect(-UM - 0.35, UM + 0.35, 0.05, VM)]], // ... and the moat (water)
    top, PARA, UW, UM, VM, WATER,
  };
}

// the city ground (view3d's terrain tiles) is not drawn over the wall, its moat and the lawn slab: a heightfield
// can't stand a vertical wall, so its triangles would cross the face as ramps (worse on the 8 and 16 m tiles)
export function cutReformGround(mat) {
  const was = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    was?.call(mat, sh, r);
    sh.uniforms.cutO = { value: new THREE.Vector2(REFORM.x, REFORM.z) }; sh.uniforms.cutT = { value: new THREE.Vector2(CA, SA) };
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vCutP;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvCutP = (modelMatrix * vec4(transformed, 1.0)).xz;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vCutP;\nuniform vec2 cutO;\nuniform vec2 cutT;")
      .replace("void main() {", `void main() {
        { vec2 dq = vCutP - cutO; float cu = dot(dq, cutT), cv = dot(dq, vec2(-cutT.y, cutT.x));
          if (abs(cu) < ${UW.toFixed(1)} && cv > -11.0 && cv < 16.0) discard; }`);
  };
  mat.customProgramCacheKey = () => "reform-cut";
}

// ---------------------------------------------------------------- paint layer
// A canvas laid flat on the wall (u -64..64, y -2.2..8.8 above the lawn, 16 px a metre) and projected along v onto
// every face that looks out of the wall: the wall, the reliefs, the letters and the fronts of the statues.
// Pixels stay square (nearest filter), like the rest of the game.
export function makePaint() {
  const U0 = -64, PXM = 16, CW = 2048, CH = 176, Y0 = -2.2;
  const cv = document.createElement("canvas"); cv.width = CW; cv.height = CH;
  const g = cv.getContext("2d");
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false;
  const uniforms = {
    paintMap: { value: tex }, paintO: { value: new THREE.Vector2(REFORM.x, REFORM.z) }, paintT: { value: new THREE.Vector2(CA, SA) },
    paintR: { value: new THREE.Vector4(U0, CW / PXM, REFORM.lawn + Y0, CH / PXM) },
  };
  function patch(mat) {
    mat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, uniforms);
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vRwP;\nvarying vec3 vRwN;")
        .replace("#include <project_vertex>", "#include <project_vertex>\nvRwP = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvRwN = normalize(mat3(modelMatrix) * objectNormal);");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vRwP;\nvarying vec3 vRwN;\nuniform sampler2D paintMap;\nuniform vec2 paintO;\nuniform vec2 paintT;\nuniform vec4 paintR;")
        .replace("#include <color_fragment>", `#include <color_fragment>
        {
          vec2 dq = vRwP.xz - paintO;
          vec2 puv = vec2((dot(dq, paintT) - paintR.x) / paintR.y, (vRwP.y - paintR.z) / paintR.w);
          float face = smoothstep(0.05, 0.45, dot(normalize(vRwN), vec3(-paintT.y, 0.0, paintT.x)));
          if (puv.x > 0.0 && puv.x < 1.0 && puv.y > 0.0 && puv.y < 1.0 && dot(dq, vec2(-paintT.y, paintT.x)) > -0.7 && dot(dq, vec2(-paintT.y, paintT.x)) < 3.0) {
            vec4 pc = texture2D(paintMap, puv);
            diffuseColor.rgb = mix(diffuseColor.rgb, pc.rgb, pc.a * face);
          }
        }`);
    };
    mat.customProgramCacheKey = () => "reform-paint";
  }
  const px = (u, y) => [(u - U0) * PXM, (CH / PXM - (y - Y0)) * PXM];
  const drips = [];
  // coverage: 1 m cells over the visible face (u -58..58, y -1..7)
  const CU = 116, CY = 8, cov = new Uint8Array(CU * CY);
  let painted = 0, dirty = false;
  const R = Math.random;
  function blob(cx, cy, r) {
    const n = 14; g.beginPath();
    for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2, rr = r * (0.72 + 0.45 * R()); k ? g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr) : g.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
    g.closePath(); g.fill();
  }
  function splat(u, y, col, r = 0.8) {
    const [cx, cy] = px(u, y), rp = r * PXM;
    g.fillStyle = col; g.globalAlpha = 0.95;
    blob(cx, cy, rp);
    for (let k = 0; k < 4; k++) blob(cx + (R() - 0.5) * rp, cy + (R() - 0.5) * rp, rp * (0.3 + 0.3 * R()));
    for (let k = 0; k < 10; k++) { const a = R() * Math.PI * 2, d = rp * (1.1 + R() * 1.1), s = Math.max(1, rp * (0.05 + R() * 0.12)); g.fillRect(cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.8, s, s); }
    g.globalAlpha = 1;
    const nd = 2 + ((R() * 3) | 0);
    for (let k = 0; k < nd; k++) drips.push({ x: cx + (R() - 0.5) * rp * 1.2, y: cy + rp * 0.4, len: (0.6 + R() * 2.6) * PXM, done: 0, sp: (0.5 + R() * 0.8) * PXM, w: Math.max(1, (0.06 + R() * 0.1) * PXM), col });
    for (let a = Math.floor(u - r + 58), b = Math.ceil(u + r + 58), c = Math.floor(y - r + 1); c <= Math.ceil(y + r + 1); c++) for (let i = a; i <= b; i++) {
      if (i < 0 || c < 0 || i >= CU || c >= CY || cov[c * CU + i]) continue;
      if (Math.hypot(i + 0.5 - (u + 58), c + 0.5 - (y + 1)) < r + 0.3) { cov[c * CU + i] = 1; painted++; }
    }
    dirty = true;
  }
  function step(dt) {
    for (let k = drips.length - 1; k >= 0; k--) {
      const d = drips[k], add = Math.min(d.len - d.done, d.sp * dt);
      g.fillStyle = d.col; g.fillRect(d.x - d.w / 2, d.y + d.done, d.w, add + 1);
      d.done += add; d.sp *= Math.max(0.2, 1 - dt * 0.6);
      if (d.done >= d.len || d.y + d.done > CH - 0.6 * PXM) { g.fillRect(d.x - d.w * 0.7, d.y + d.done - d.w, d.w * 1.4, d.w * 1.4); drips.splice(k, 1); }
      dirty = true;
    }
    if (dirty) { tex.needsUpdate = true; dirty = false; }
  }
  return {
    tex, patch, splat, step,
    get coverage() { return painted / (CU * CY); },
    clear() { g.clearRect(0, 0, CW, CH); cov.fill(0); painted = 0; drips.length = 0; tex.needsUpdate = true; },
    dispose() { tex.dispose(); },
  };
}
