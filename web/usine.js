// L'Usine from the inside, in the street shooter (shooter.js): the self-run arts centre at place des Volontaires 4, in the
// old gold refinery. Two doors, as in the real building:
// - place des Volontaires (stone arch): entrance hall, stairs on the right, and on the first floor the MOLOKO, called LA
//   MAKHNO from 2013 to 2023 (bar + small concert room, left at the top of the stairs) and LE ZOO (right, down the corridor);
// - river side (barrage du Seujet): the airlock and LE REZ, the big concert hall.
// Sources: floor plans on usine.ch/espaces (who sits where), the Rez's technical rider and light plot (stage 7.86 x 5.70 m,
// 0.92 m high, 3.50 m clearance), culture-accessible.ch (which side the bars, toilets, cloakrooms and stairs are on), photos
// on usine.ch and rez-usine.ch (the Makhno's gas-cylinder bar, the Zoo's glass roof). Everything else, and every size not
// listed here, is estimated from the footprint and the façade bays.
//
// Frame: u = metres inwards (west) from the façade on the place, v = metres to the south of its middle, y = metres above the
// ground floor. The rooms sit where they are in the city, so the Makhno's windows look out on the real streets: the drawn
// building is taken away while you are inside (view3d hideBlocks). Walking is done here (floors and solid boxes), not on
// the shooter's 1 m grid. Lighting is our own too (a few coloured lamps per room), the sun does not come in.

const ORIGIN = [1239.85, 1965.45], SA = 0.0825, CA = Math.sqrt(1 - SA * SA);     // scene coordinates, axis of the façade
const IN_BLOCK = [1210, 1967];                 // a point inside the building's outline
const F1 = 5.3, HV = 8.4, EYE = 1.65, R = 0.32;  // first floor, half depth of the rooms, eye height, body radius
const STAGE = { w: 7.86, d: 5.7, h: 0.92, clear: 3.5 };
const NL = 9;                                  // lamps per room

const K = 0x131317, INK = 0x1c1c22, STEEL = 0x8d949b, RED = 0x9c2a22, WOOD = 0x8a5a34, WOODD = 0x5a3a22, CREAM = 0xd8cdb4, WHITE = 0xf2eee2, CONC = 0x8f8c86;

export function makeUsine(G) {
  const { THREE, scene, camera, vox, rnd, clamp, pl } = G;
  const pick = a => a[(Math.random() * a.length) | 0];
  const block = G.blocks.find(b => inRing(b[2][0], ...IN_BLOCK));
  const none = { active: false, inside: false, places: [], update() {}, reset() {}, hide() {}, dots() {}, dispose() {}, debug: {} };
  if (!block || !G.hideBlocks) return none;
  function inRing(r, x, z) {
    let s = false;
    for (let a = 0, b = r.length - 2; a < r.length; b = a, a += 2) if ((r[a + 1] > z) !== (r[b + 1] > z) && x < (r[b] - r[a]) * (z - r[a + 1]) / (r[b + 1] - r[a + 1]) + r[a]) s = !s;
    return s;
  }
  const W2 = (u, v) => [ORIGIN[0] - u * CA + v * SA, ORIGIN[1] + u * SA + v * CA];
  const UV = (x, z) => { const dx = x - ORIGIN[0], dz = z - ORIGIN[1]; return [-(dx * CA - dz * SA), dx * SA + dz * CA]; };
  let F0 = -Infinity;                          // the ground floor clears the drawn terrain everywhere under the building
  for (let u = 0; u <= 46; u += 2) for (let v = -9; v <= 9; v += 2) F0 = Math.max(F0, G.groundAt(...W2(u, v)));
  F0 += 0.06;

  const geos = [], mats = [], texs = [];
  const root = new THREE.Group(); root.position.set(ORIGIN[0], F0, ORIGIN[1]); root.rotation.y = Math.asin(SA); root.visible = false; scene.add(root);
  root.updateMatrixWorld(true);

  // ------------------------------------------------------------ lit materials: vertex colour x (ambient + coloured lamps), in soft steps
  const rooms = {};
  function room(name, amb) {
    const uL = [], uC = [];
    for (let k = 0; k < NL; k++) { uL.push(new THREE.Vector4(0, -99, 0, 1)); uC.push(new THREE.Vector3()); }
    const r = rooms[name] = { name, group: new THREE.Group(), list: [], P: [], N: [], C: [], U: { uL: { value: uL }, uC: { value: uC }, uA: { value: new THREE.Vector3(...amb) } }, lamps: [] };
    root.add(r.group); r.mat = lit(r); return r;
  }
  function lit(r, extra = {}) {
    const m = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, ...extra });
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, r.U);
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWp, vWn;")
        .replace("#include <begin_vertex>", `#include <begin_vertex>
          vec4 wq = vec4(transformed, 1.0); vec3 wn = normal;
          #ifdef USE_INSTANCING
            wq = instanceMatrix * wq; wn = mat3(instanceMatrix) * wn;
          #endif
          vWp = (modelMatrix * wq).xyz; vWn = mat3(modelMatrix) * wn;`);
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
          varying vec3 vWp, vWn; uniform vec4 uL[${NL}]; uniform vec3 uC[${NL}]; uniform vec3 uA;`)
        .replace("#include <opaque_fragment>", `vec3 sn = normalize(vWn) * (gl_FrontFacing ? 1.0 : -1.0), sum = uA * (0.8 + 0.2 * sn.y);
          for (int i = 0; i < ${NL}; i++) {
            vec3 d = uL[i].xyz - vWp; float l = length(d), a = clamp(1.0 - l / uL[i].w, 0.0, 1.0);
            a = a * a * (0.35 + 0.65 * max(0.0, dot(sn, d / max(l, 0.01)))); a = mix(a, floor(a * 7.0 + 0.5) / 7.0, 0.6);
            sum += uC[i] * a;
          }
          outgoingLight *= sum;
          #include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => "usine-lit"; mats.push(m); return m;
  }
  // a lamp: position in u, y, v; reach in metres; colour; strength
  const tC = new THREE.Color(), tV = new THREE.Vector3();
  function lamp(r, u, y, v, reach, col, s = 1) {
    const i = r.lamps.length, L = { i, u, y, v, reach, col, s, set(k = L.s, c = L.col) { tC.set(c); r.U.uC.value[i].set(tC.r * k, tC.g * k, tC.b * k); return L; },
      at(uu, yy, vv) { tV.set(-uu, yy, vv).applyMatrix4(root.matrixWorld); r.U.uL.value[i].set(tV.x, tV.y, tV.z, L.reach); return L; } };
    if (i >= NL) throw new Error("usine: too many lamps in " + r.name);
    r.lamps.push(L); L.at(u, y, v).set(); return L;
  }

  // ------------------------------------------------------------ builders (u, y, v)
  const solids = [], floors = [];
  const solid = (u0, v0, u1, v1, y0, y1) => solids.push([Math.min(u0, u1), Math.min(v0, v1), Math.max(u0, u1), Math.max(v0, v1), y0, y1]);
  const floor = (u0, v0, u1, v1, y) => floors.push([u0, v0, u1, v1, typeof y === "number" ? () => y : y]);
  const box = (r, u0, y0, v0, u1, y1, v1, col, hard = false) => {
    r.list.push([-Math.max(u0, u1), Math.min(y0, y1), Math.min(v0, v1), -Math.min(u0, u1), Math.max(y0, y1), Math.max(v0, v1), col]);
    if (hard) solid(u0, v0, u1, v1, y0, y1);
  };
  function tri(r, a, b, c, col) {               // any orientation, drawn from both sides
    const A = [-a[0], a[1], a[2]], B = [-b[0], b[1], b[2]], Q = [-c[0], c[1], c[2]];
    const n = new THREE.Vector3(B[0] - A[0], B[1] - A[1], B[2] - A[2]).cross(new THREE.Vector3(Q[0] - A[0], Q[1] - A[1], Q[2] - A[2])).normalize();
    tC.set(col);
    for (const [p, q, s, m] of [[A, B, Q, 1], [A, Q, B, -1]]) for (const w of [p, q, s]) { r.P.push(...w); r.N.push(n.x * m, n.y * m, n.z * m); r.C.push(tC.r, tC.g, tC.b); }
  }
  const quad = (r, a, b, c, d, col) => { tri(r, a, b, c, col); tri(r, a, c, d, col); };
  function tube(r, p, q, rad, col, n = 8, caps = true) {   // a cylinder from p to q
    const a = new THREE.Vector3(...p), b = new THREE.Vector3(...q), d = b.clone().sub(a).normalize();
    const s = new THREE.Vector3(Math.abs(d.y) > 0.9 ? 1 : 0, Math.abs(d.y) > 0.9 ? 0 : 1, 0).cross(d).normalize(), t = d.clone().cross(s);
    const pt = (o, k) => { const w = k / n * Math.PI * 2; return o.clone().addScaledVector(s, Math.cos(w) * rad).addScaledVector(t, Math.sin(w) * rad).toArray(); };
    for (let k = 0; k < n; k++) { quad(r, pt(a, k), pt(b, k), pt(b, k + 1), pt(a, k + 1), col); if (caps) { tri(r, a.toArray(), pt(a, k), pt(a, k + 1), col); tri(r, b.toArray(), pt(b, k), pt(b, k + 1), col); } }
  }
  // a wall with holes: along "v" at a constant u, or along "u" at a constant v. holes: [from, to, bottom, top]
  function wall(r, along, at, from, to, y0, y1, col, holes = [], th = 0.12) {
    const put = (a, b, lo, hi, hard) => { if (b - a < 0.01 || hi - lo < 0.01) return; along === "v" ? box(r, at, lo, a, at + th, hi, b, col, hard) : box(r, a, lo, at, b, hi, at + th, col, hard); };
    let p = from;
    for (const [a, b, lo, hi] of [...holes].sort((x, y) => x[0] - y[0])) {
      put(p, a, y0, y1, true); put(a, b, y0, lo, true); put(a, b, hi, y1, true);
      if (lo > y0 + 0.4) along === "v" ? solid(at, a, at + th, b, y0, y1) : solid(a, at, b, at + th, y0, y1);      // a window: nobody climbs through
      p = b;
    }
    put(p, to, y0, y1, true);
  }
  // a flat picture (canvas) facing `face`: "E" / "W" / "N" / "S" = the way it looks
  function canvas(w, h, draw) {
    const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d"); draw(g, w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; texs.push(t); return t;
  }
  function picture(r, tex, u, y, v, w, h, face, opts = {}) {
    const g = new THREE.PlaneGeometry(w, h); geos.push(g);
    g.setAttribute("color", new THREE.Float32BufferAttribute(new Float32Array(12).fill(1), 3));
    const own = opts.glow ? new THREE.MeshBasicMaterial({ map: tex, fog: false, transparent: !!opts.clear, alphaTest: opts.clear ? 0.4 : 0 }) : lit(r, { map: tex, transparent: !!opts.clear, alphaTest: opts.clear ? 0.4 : 0 });
    if (opts.glow) mats.push(own); if (opts.clear) own.depthWrite = false;
    const m = new THREE.Mesh(g, own); m.position.set(-u, y, v);
    m.rotation.set(0, { S: 0, N: Math.PI, E: Math.PI / 2, W: -Math.PI / 2 }[face], 0); m.rotateZ(opts.tilt || 0); m.rotateX(opts.lean || 0);
    r.group.add(m); return m;
  }
  const font = (px, f = "Impact, 'Arial Black', sans-serif") => `${px}px ${f}`;
  const text = (s, fg, bg, w = 512, h = 128, px = 90, f) => canvas(w, h, g => { if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); } g.fillStyle = fg; g.font = font(px, f); g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(s, w / 2, h / 2 + px * 0.04, w * 0.94); });
  const LOUD = ["#e8432e", "#f2c418", "#3fb0a0", "#f4f1e8", "#e87ab0", "#58a04a", "#4a78c8", "#1a1a1e"];
  const stickers = (w, h, n, bg) => canvas(w, h, g => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    const words = ["PUNK", "ZOO", "PTR", "REZ", "DUB", "1312", "SQUAT", "NOISE", "SKA", "KAB", "LOVE", "OI!", "USINE", "RAVE"];
    for (let k = 0; k < n; k++) {
      g.save(); g.translate(rnd(0, w), rnd(0, h)); g.rotate(rnd(-0.5, 0.5)); const a = rnd(16, 44), b = a * rnd(0.5, 1); g.fillStyle = pick(LOUD);
      if (k % 3) g.fillRect(-a / 2, -b / 2, a, b); else { g.beginPath(); g.arc(0, 0, a / 2, 0, 7); g.fill(); }
      g.fillStyle = "#101014"; g.font = font(a * 0.34); g.textAlign = "center"; g.fillText(pick(words), 0, a * 0.12); g.restore();
    }
  });
  const tags = (w, h, n) => canvas(w, h, g => {    // on a clear ground: only the paint is drawn on the wall
    const words = ["USINE", "VIVE L'USINE", "RHINO", "ARTAMIS", "GE", "PAS DE NAZIS", "BRUIT", "LIBRE", "ZOO", "MOLOKO", "NUIT", "RESISTE", "KAB", "ETAT D'URGENCES"];
    g.textAlign = "center"; g.lineJoin = "round";
    for (let k = 0; k < n; k++) {
      g.save(); g.translate(rnd(0.04, 0.96) * w, rnd(0.12, 0.92) * h); g.rotate(rnd(-0.2, 0.2)); const s = rnd(0.1, k < n / 5 ? 0.38 : 0.18) * h, t = words[k % words.length];
      g.font = `italic ${font(s)}`; g.strokeStyle = "#141418"; g.lineWidth = s * 0.16; if (s > h * 0.18) g.strokeText(t, 0, 0); g.fillStyle = pick(LOUD); g.fillText(t, 0, 0); g.restore();
    }
  });
  const poster = (a, b, bg, fg) => canvas(160, 226, g => {
    g.fillStyle = bg; g.fillRect(0, 0, 160, 226); g.fillStyle = fg; g.textAlign = "center";
    for (let k = 0; k < 9; k++) { g.globalAlpha = 0.35; g.beginPath(); g.arc(rnd(20, 140), rnd(80, 170), rnd(8, 34), 0, 7); g.fill(); } g.globalAlpha = 1;
    g.font = font(38); g.fillText(a, 80, 48, 148); g.font = font(20); g.fillText(b, 80, 200, 148); g.fillText("L'USINE", 80, 220);
  });
  const POSTERS = [["PUNK", "SAMEDI 22H", "#e8432e", "#f4f1e8"], ["DUB", "SOUND SYSTEM", "#f2c418", "#141418"], ["NOISE", "PRIX LIBRE", "#f4f1e8", "#141418"], ["TECHNO", "ZOO 23H-5H", "#2a2a6a", "#7af0d0"], ["SKA", "1ER ETAGE", "#141418", "#f4f1e8"], ["HIP-HOP", "REZ", "#58a04a", "#141418"]].map(p => poster(...p));
  // projections: moving patterns that need no lamp (the Zoo's VJs). attribute color = the tint
  const vjU = { t: { value: 0 }, beat: { value: 0 }, look: { value: 0 } };
  function projection(r, geo, scale = 1, opacity = 1) {
    const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexColors: true, uniforms: vjU, transparent: opacity < 1, depthWrite: opacity === 1,
      vertexShader: "varying vec3 vC, vW; void main(){ vC = color; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }",
      fragmentShader: `varying vec3 vC, vW; uniform float t, beat, look;
        void main(){ vec3 p = vW * ${scale.toFixed(2)};
          float a = sin(p.x * 2.1 + sin(p.y * 3.0 + t) * 1.6 + t * 1.3), b = sin(p.z * 2.7 - t * 1.1 + sin(p.y * 2.0 - t * 0.7) * 2.0), c = sin((p.x + p.z + p.y * 2.0) * 1.7 - t * 2.0);
          float s = look < 0.5 ? a * b + c * 0.5 : look < 1.5 ? step(0.0, sin(p.y * 9.0 + a * 2.0 - t * 4.0)) * 1.4 - 0.4 : step(0.2, a * c) + b * 0.4;
          vec3 col = vC * (0.35 + 0.75 * smoothstep(-0.3, 0.9, s)) + vC.brg * 0.55 * smoothstep(0.35, 0.5, b * c);
          col += vC * pow(max(0.0, 1.0 - abs(fract(s * 1.5) - 0.5) * 9.0), 2.0) * 0.9;
          gl_FragColor = vec4(col * (0.7 + 0.55 * beat), ${opacity.toFixed(2)}); }` });
    mats.push(m); geos.push(geo); const o = new THREE.Mesh(geo, m); r.group.add(o); return o;
  }
  function tintGeo(quads) {                    // [[a, b, c, d, colour], ...] in u, y, v
    const P = [], C = [];
    for (const [a, b, c, d, col] of quads) { tC.set(col); for (const p of [a, b, c, a, c, d]) { P.push(-p[0], p[1], p[2]); C.push(tC.r, tC.g, tC.b); } }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3)); g.computeBoundingSphere(); return g;
  }
  // light beams: additive cones, dim, that swing about
  const beams = [];
  function beam(r, u, y, v, len, wide, col, o = {}) {
    const g = new THREE.ConeGeometry(wide, len, 14, 1, true); g.translate(0, -len / 2, 0); geos.push(g);
    const c = new Float32Array(g.attributes.position.count * 3), p = g.attributes.position;
    for (let k = 0; k < p.count; k++) { const f = 1 + p.getY(k) / len; c.fill(Math.max(0, f) ** 1.5, 3 * k, 3 * k + 3); }
    g.setAttribute("color", new THREE.BufferAttribute(c, 3));
    const m = new THREE.MeshBasicMaterial({ color: col, vertexColors: true, transparent: true, opacity: 0.24, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }); mats.push(m);
    const b = new THREE.Mesh(g, m); b.position.set(-u, y, v); r.group.add(b); beams.push({ m: b, r, ph: rnd(0, 6), op: 0.24, swing: 0.4, tilt: 0, ...o }); return b;
  }

  // ------------------------------------------------------------ people
  const SKINS = [0xe8b48e, 0xc98a5e, 0x8a5636, 0xf0c8a4, 0x5e3a26], HAIRS = [0x2a1c14, 0x5a3a1e, 0xc9a050, 0x16161a, 0xb8322a, 0x3fa05a, 0xd84a9a];
  function person(k, o = {}) {
    const sk = SKINS[k % 5], hair = HAIRS[(k * 3 + 1) % 7], top = o.top ?? [0x1c1c22, 0x7a2a2a, 0x2a4a6a, 0x4a4a50, 0xc9b88a, 0x1c1c22, 0x5a3a6a, 0x3a5a3a][k % 8], leg = [0x26324a, 0x1a1a1e, 0x4a4238][k % 3];
    const L = [[-0.2, 0.86, -0.12, 0.2, 1.44, 0.13, top], [-0.18, 0.08, -0.09, -0.02, 0.88, 0.1, leg], [0.02, 0.08, -0.09, 0.18, 0.88, 0.1, leg], [-0.19, 0, -0.1, -0.01, 0.1, 0.18, K], [0.01, 0, -0.1, 0.19, 0.1, 0.18, K],
      [-0.06, 1.42, -0.06, 0.06, 1.5, 0.06, sk], [-0.13, 1.48, -0.13, 0.13, 1.78, 0.13, sk], [-0.09, 1.63, 0.13, -0.04, 1.67, 0.14, K], [0.04, 1.63, 0.13, 0.09, 1.67, 0.14, K], [-0.04, 1.54, 0.13, 0.04, 1.555, 0.138, 0x8a3a32]];
    const st = o.hair ?? k % 6;
    if (st === 0) for (let q = 0; q < 5; q++) L.push([-0.025, 1.76, -0.14 + q * 0.055, 0.025, 1.98 - Math.abs(q - 2) * 0.02, -0.1 + q * 0.055, hair]);        // mohawk
    else if (st === 1) L.push([-0.15, 1.7, -0.15, 0.15, 1.83, 0.15, top], [-0.15, 1.5, -0.15, 0.15, 1.72, -0.1, top]);                                          // hood / beanie
    else if (st === 2) L.push([-0.145, 1.72, -0.145, 0.145, 1.83, 0.14, hair], [-0.15, 1.34, -0.16, 0.15, 1.76, -0.09, hair]);                                    // long hair
    else if (st === 3) L.push([-0.145, 1.74, -0.145, 0.145, 1.82, 0.14, hair], [-0.145, 1.6, -0.145, 0.145, 1.76, -0.1, hair]);
    else if (st === 4) L.push([-0.14, 1.75, -0.14, 0.14, 1.83, 0.14, 0xc23a22], [-0.12, 1.74, 0.13, 0.12, 1.77, 0.26, 0xc23a22]);                                 // cap
    else L.push([-0.18, 1.68, -0.18, 0.18, 1.92, 0.14, hair]);
    const arm = o.arms ?? k % 4;                 // 0 down, 1 one up, 2 both up, 3 a beer
    for (const s of [-1, 1]) {
      const up = arm === 2 || (arm === 1 && s > 0), x0 = s > 0 ? 0.2 : -0.3, x1 = x0 + 0.1;
      if (up) L.push([x0, 1.34, -0.05, x1, 1.66, 0.06, top], [x0, 1.66, -0.05, x1, 1.95, 0.05, sk]);
      else if (o.play || (arm === 3 && s > 0)) L.push([x0, 1.06, -0.05, x1, 1.42, 0.06, top], [x0, 1.04, 0, x1, 1.14, 0.3, sk]);
      else L.push([x0, 0.92, -0.05, x1, 1.42, 0.06, top], [x0, 0.8, -0.04, x1, 0.93, 0.05, sk]);
    }
    if (arm === 3 && !o.play) L.push([0.2, 1.06, 0.28, 0.3, 1.24, 0.38, 0xe8b030], [0.195, 1.22, 0.275, 0.305, 1.27, 0.385, WHITE]);
    if (o.play === "guitar" || o.play === "bass") {
      const c = o.play === "bass" ? 0xd8cdb4 : [0x9c2a22, 0x2a6a8a][k % 2];
      L.push([-0.32, 0.92, 0.14, 0.08, 1.2, 0.2, c], [0.06, 1.05, 0.15, o.play === "bass" ? 0.8 : 0.64, 1.11, 0.19, 0x6a4428], [-0.2, 0.98, 0.2, -0.1, 1.14, 0.215, K], [-0.12, 1.2, -0.13, -0.06, 1.46, 0.14, K]);
    }
    return L;
  }
  const crowds = [];
  // spots: [u, v, y]; everyone looks towards (tu, tv)
  function crowd(r, n, area, look, o = {}) {
    const kinds = Array.from({ length: 8 }, () => []), list = [];
    for (let k = 0, tries = 0; k < n && tries < n * 40; tries++) {
      const u = rnd(area[0], area[2]), v = rnd(area[1], area[3]);
      if (n > 12 && Math.abs(v - (o.aisle ?? 99)) < 0.7 && u < area[2] - 2.5) continue;       // a gap to see the stage through
      if (list.some(p => Math.hypot(p.u - u, p.v - v) < 0.62) || hits(u, v, area[4], 0.3)) continue;
      const p = { hu: u, hv: v, u, v, y: area[4], ph: rnd(0, 6.28), a: Math.atan2(-(look[0] - u), look[1] - v) + rnd(-0.3, 0.3), s: rnd(0.92, 1.06), kind: k % 8, pu: 0, pv: 0 };
      kinds[k % 8].push(p); list.push(p); k++;
    }
    kinds.forEach((ps, k) => {
      if (!ps.length) return;
      const g = vox(person(k, o)); geos.push(g);
      const m = new THREE.InstancedMesh(g, r.mat, ps.length); m.frustumCulled = false; r.group.add(m); crowds.push({ m, ps, r, bpm: o.bpm || 120, jump: o.jump ?? 0.1 });
    });
    return list;
  }
  const actors = [];
  function actor(r, u, y, v, tu, tv, k, o = {}) {
    const g = vox(person(k, o)); geos.push(g); const m = new THREE.Mesh(g, r.mat);
    m.position.set(-u, y, v); m.rotation.y = Math.atan2(-(tu - u), tv - v); r.group.add(m); actors.push({ m, r, y, a: m.rotation.y, ph: rnd(0, 6), ...o }); return m;
  }
  function hits(u, v, y, rad) {
    for (const s of solids) if (u + rad > s[0] && u - rad < s[2] && v + rad > s[1] && v - rad < s[3] && s[5] > y + 0.42 && s[4] < y + 1.75) return true;
    return false;
  }

  // ============================================================ the hall, the stairs and the corridor upstairs
  const hall = room("hall", [0.3, 0.28, 0.27]);
  {
    const r = hall, H = 4.95, wl = 0xb8ab95, S0 = 6.0, S1 = 8.3, S2 = 8.5, S3 = 10.8, V0 = -2.6, V1 = -6.6;
    floor(0.4, -2.6, 13.2, 2.6, 0);
    box(r, 0.3, -0.1, -2.7, 13.3, 0, 2.7, 0x6a5a50);
    for (let u = 0.4; u < 13; u += 1.6) box(r, u, 0, -2.6, u + 0.03, 0.006, 2.6, 0x4a4038);
    wall(r, "v", 0.28, -2.7, 2.7, 0, H, wl, [[-0.95, 0.95, 0, 2.7]]);                  // façade with the arched door
    box(r, 0.26, 0, -0.95, 0.36, 2.7, 0.95, 0x3a4a3e); box(r, 0.36, 0, -0.02, 0.39, 2.7, 0.02, K); for (const v of [-0.5, 0.5]) box(r, 0.36, 1.2, v - 0.3, 0.38, 2.4, v + 0.3, 0xe8d890);
    wall(r, "u", 2.6, 0.3, 13.3, 0, H, wl);
    wall(r, "u", -2.72, 0.3, S0, 0, H, wl, [[1.5, 3.1, 1.05, 2.15]]);                  // ticket window, right of the door
    box(r, 1.3, 0.9, -4.2, 3.3, 2.4, -3.9, 0x5a3a2a); box(r, 1.4, 0.98, -2.95, 3.2, 1.05, -2.5, WOOD); actor(r, 2.3, 0, -3.4, 2.3, 0, 2, { arms: 0 });
    picture(r, text("CAISSE", "#f4f1e8", "#9c2a22", 256, 64, 48), 2.3, 2.42, -2.59, 1.3, 0.32, "S");
    wall(r, "u", -2.72, S2 - 0.1, 13.3, 0, H, wl); wall(r, "v", 13.2, -2.7, 2.7, 0, H, wl);
    box(r, 0.3, H, -2.72, 13.3, F1 - 0.02, 2.72, 0x8d8478);                            // slab over the hall
    picture(r, tags(1536, 400, 46), 6.6, 2.2, 2.58, 12.2, 3.2, "N", { clear: 1 }); picture(r, stickers(256, 512, 80, "#5a5048"), 4.7, 1.5, -2.58, 1.6, 2.2, "S");
    picture(r, tags(512, 400, 18), 13.18, 2.2, 0, 4.6, 3.2, "E", { clear: 1 });
    // Urgence Disk's door (record shop, closed) and the lift
    box(r, 3.0, 0, 2.5, 4.4, 2.3, 2.62, 0x2a2a30); picture(r, text("URGENCE DISK", "#f2c418", "#141418", 512, 96, 66), 3.7, 2.55, 2.48, 1.8, 0.36, "N");
    for (const [y, v] of [[0, -2.58], [F1, -2.58]]) { box(r, 11.3, y, v - 0.06, 12.6, y + 2.15, v, STEEL); box(r, 11.94, y, v - 0.02, 11.96, y + 2.15, v + 0.02, K); box(r, 11.05, y + 1.05, v - 0.03, 11.18, y + 1.25, v + 0.01, 0xe8d890); }
    // signs for the way up
    picture(r, canvas(384, 256, g => { g.fillStyle = "#141418"; g.fillRect(0, 0, 384, 256); g.fillStyle = "#f4f1e8"; g.font = font(44); g.fillText("1ER ETAGE", 20, 56); g.fillStyle = "#e8432e"; g.fillText("< MOLOKO / MAKHNO", 20, 122, 344); g.fillStyle = "#7af0d0"; g.fillText("LE ZOO >", 20, 178); g.fillStyle = "#f2c418"; g.font = font(28); g.fillText("LE REZ: ENTREE COTE RHONE", 20, 230, 344); }), 9.6, 2.2, -2.58, 1.8, 1.2, "S");
    tube(r, [0.5, 4.6, 2.2], [13, 4.6, 2.2], 0.14, STEEL); tube(r, [0.5, 4.7, 1.8], [13, 4.7, 1.8], 0.05, RED, 6);
    // stairs: up to the north, turn, back to the south (15 + 15 steps)
    const rise = F1 / 30, run = (V0 - V1) / 15;
    for (let k = 0; k < 15; k++) {
      const c = k % 2 ? 0x8a857c : 0x949087;
      box(r, S0, 0, V0 - (k + 1) * run, S1, (k + 1) * rise, V0 - k * run, c);
      box(r, S2, F1 / 2 + k * rise - 0.25, V1 + k * run, S3, F1 / 2 + (k + 1) * rise, V1 + (k + 1) * run, c);
      box(r, S1, k * rise, V0 - (k + 1) * run, S2, (k + 1) * rise + 0.95, V0 - k * run, 0x3a2a28);
      if (k % 2 === 0) for (const q of [0, 1]) box(r, S1 + 0.02, F1 / 2 + k * rise, V1 + k * run + q * 0.2, S2 - 0.02, F1 / 2 + k * rise + 1, V1 + k * run + q * 0.2 + 0.04, RED);
    }
    floor(S0, V1, S1, V0, (u, v) => clamp((V0 - v) / (V0 - V1), 0, 1) * F1 / 2); floor(S0, -HV, S3, V1, F1 / 2); floor(S2, V1, S3, V0, (u, v) => F1 / 2 + clamp((v - V1) / (V0 - V1), 0, 1) * F1 / 2);
    box(r, S0, F1 / 2 - 0.3, -HV, S3, F1 / 2, V1, 0x8a857c); solid(S1, V1, S2, V0, 0, F1 + 1);
    const T = F1 + 3.3;
    wall(r, "v", S0 - 0.12, -HV, V0, 0, T, wl); wall(r, "v", S3, -HV, V0, 0, T, wl); wall(r, "u", -HV - 0.12, S0, S3, 0, T, wl);
    picture(r, tags(1024, 512, 30), 8.4, 5.2, -HV + 0.02, 4.7, 4.6, "S", { clear: 1 }); picture(r, tags(1024, 700, 34), S3 - 0.02, 4.2, -5.5, 5.6, 4.6, "E", { clear: 1 }); picture(r, tags(1024, 700, 34), S0 + 0.02, 4.2, -5.5, 5.6, 4.6, "W", { clear: 1 });
    box(r, 5.7, T, -HV - 0.1, 18.5, T + 0.1, 0.95, 0x9a9184);
    // the corridor upstairs
    floor(5.9, -2.6, 18.5, 0.8, F1);
    box(r, 5.8, F1 - 0.02, -2.6, 18.5, F1, 0.8, 0x5e4a44);
    box(r, S0, F1, V0 - 0.05, S1, F1 + 1, V0 + 0.03, RED, true);                       // railing over the first flight
    wall(r, "u", -2.72, S3, 18.5, F1, T, wl); wall(r, "u", 0.8, 5.8, 18.5, F1, T, wl); wall(r, "v", 5.82, -2.7, 0.9, F1, T, wl, [[-2.3, -0.7, F1, F1 + 2.25]], 0.1);
    wall(r, "v", 18.4, -2.7, 0.9, F1, T, wl, [[-2.1, -0.4, F1, F1 + 2.3]], 0.1);
    for (const u of [14.2, 15.8]) { box(r, u, F1, 0.72, u + 0.95, F1 + 2.05, 0.8, 0x4a5a6a); picture(r, text("WC", "#141418", "#f4f1e8", 128, 128, 80), u + 0.47, F1 + 1.6, 0.7, 0.3, 0.3, "N"); }
    picture(r, tags(1024, 256, 30), 9.8, F1 + 1.5, 0.78, 7.4, 2.4, "N", { clear: 1 }); picture(r, stickers(512, 256, 120, "#6a5f54"), 15.6, F1 + 1.4, -2.58, 4.4, 2.0, "S");
    picture(r, text("LE ZOO", "#141418", "#7af0d0", 256, 96, 74), 18.38, F1 + 2.62, -1.25, 1.5, 0.55, "E", { glow: 1 });
    picture(r, text("MOLOKO", "#f4f1e8", "#5a1a1a", 256, 80, 60), 5.96, F1 + 2.6, -1.5, 1.4, 0.44, "W");
    POSTERS.forEach((p, k) => { picture(r, p, 1.4 + k * 1.9, 3.9, 2.56, 0.7, 1.0, "N", { tilt: rnd(-0.06, 0.06) }); });
    lamp(r, 3, 4.4, 0, 9, 0xffdca8, 1.1); lamp(r, 9.5, 4.4, 0, 9, 0xffdca8, 0.9); lamp(r, 8.4, 7.9, -6.5, 9, 0xffe8c8, 1.0); lamp(r, 8.5, 7.9, -1, 7, 0xffdca8, 0.8); lamp(r, 14.5, 7.9, -1, 7, 0xffc890, 0.8);
    lamp(r, 18, 7.2, -1.2, 5, 0x7a5aff, 1.4); lamp(r, 6.4, 7.2, -1.5, 3.5, 0xff5a3a, 1.0);
    for (const [u, y, v] of [[3, 4.9, 0], [9.5, 4.9, 0], [8.5, 8.55, -1], [14.5, 8.55, -1], [8.4, 8.55, -6.5]]) box(r, u - 0.6, y - 0.1, v - 0.08, u + 0.6, y, v + 0.08, 0xffffff);
  }

  // ============================================================ MOLOKO / LA MAKHNO: the bar strip on the façade, the concert room at its south end
  const mk = room("makhno", [0.36, 0.33, 0.31]), fans = [];
  {
    const r = mk, y = F1, T = F1 + 3.3, W = 5.7, CV = 3.9, wl = 0xcfc5b0, dk = 0x2c2e36, y1 = y + 0.95, y2 = y + 2.95;
    floor(0.4, -HV, W + 0.15, CV + 0.1, y); floor(0.4, CV, 13.2, HV, y);
    box(r, 0.3, y - 0.02, -HV, W + 0.1, y, HV, 0x7a2420); box(r, W, y - 0.02, CV, 13.2, y, HV, 0x3a2a28);       // red painted floor
    // façade on the place: two bays of factory windows; one bay on the river side
    const bays = [[-7.9, -3.3], [-2.5, 2.1]], north = [0.9, 5.3];
    wall(r, "v", 0.25, -HV, CV, y, T, dk, bays.map(([a, b]) => [a, b, y1, y2]), 0.15); wall(r, "u", -HV - 0.15, 0.25, W + 0.1, y, T, dk, [[...north, y1, y2]], 0.15);
    const frame = (put, a, b) => { for (let k = 0; k <= 4; k++) { const p = a + (b - a) * k / 4; put(p - 0.04, p + 0.04, y1, y2); } for (const h of [0, 0.32, 0.7, 1]) { const q = y1 + (y2 - y1) * h; put(a, b, q - 0.04, q + 0.04); } };
    for (const [a, b] of bays) frame((p, q, lo, hi) => box(r, 0.27, lo, p, 0.37, hi, q, K), a, b);
    frame((p, q, lo, hi) => box(r, p, lo, -HV - 0.13, q, hi, -HV - 0.03, K), ...north);
    wall(r, "v", W, -HV, CV, y, T, wl, [[-2.3, -0.7, y, y + 2.25]], 0.1);
    box(r, 0.3, T, -HV - 0.1, W + 0.1, T + 0.1, CV, 0xb3a68e);
    // the bar: a wooden top on old red gas cylinders, along the inner wall from the door to the concert room
    const b0 = -0.35, b1 = 3.5;
    box(r, 3.75, y + 1.08, b0, 4.6, y + 1.16, b1, WOOD, false); solid(3.75, b0, 4.6, b1, y, y + 1.2); solid(4.6, b0, W, b1, y, y + 2);
    box(r, 4.1, y, b0 + 0.1, 4.45, y + 1.08, b1 - 0.1, K);
    for (let k = 0; k < 13; k++) { const v = b0 + 0.2 + k * 0.29, c = [0x9c2a22, 0x7a201c, 0xb03a2c, 0x8f969a][k % 7 === 5 ? 3 : k % 3]; tube(r, [3.95, y + 0.06, v], [3.95, y + 0.88, v], 0.13, c, 9); tube(r, [3.95, y + 0.88, v], [3.95, y + 1.0, v], 0.05, STEEL, 6); }
    tube(r, [3.72, y + 0.3, b0], [3.72, y + 0.3, b1], 0.025, STEEL, 6);
    for (const v of [0.4, 1.5]) { box(r, 4.15, y + 1.16, v, 4.3, y + 1.5, v + 0.4, STEEL); for (let q = 0; q < 3; q++) box(r, 4.06, y + 1.36, v + 0.05 + q * 0.12, 4.15, y + 1.52, v + 0.09 + q * 0.12, K); }
    for (let k = 0; k < 6; k++) { box(r, 3.9, y + 1.16, 2.3 + k * 0.13, 3.98, y + 1.28, 2.38 + k * 0.13, 0xe8f0f0); }
    for (const h of [1.35, 1.75]) { box(r, W - 0.3, y + h, b0 + 0.2, W, y + h + 0.04, b1 - 0.1, K); for (let k = 0; k < 22; k++) { const v = b0 + 0.3 + k * 0.155, c = [0x3a6a3a, 0x8a4a1e, 0xd8c890, 0x7a2a2a, 0xc8d8d8, 0x2a3a2a][(k * 5 + h * 20 | 0) % 6]; box(r, W - 0.2, y + h + 0.04, v, W - 0.12, y + h + 0.24, v + 0.08, c); box(r, W - 0.175, y + h + 0.24, v + 0.025, W - 0.145, y + h + 0.32, v + 0.055, c); } }
    box(r, W - 0.35, y + 0.0, b0, W, y + 0.95, b1, 0x2a2a30);
    picture(r, canvas(1024, 384, g => {
      g.fillStyle = "#17191a"; g.fillRect(0, 0, 1024, 384); g.strokeStyle = "#5a3a22"; g.lineWidth = 14; g.strokeRect(7, 7, 1010, 370); g.fillStyle = "#f4f1e8"; g.textAlign = "center"; g.font = font(88); g.fillText("LA MAKHNO", 512, 98);
      const c = [["VINS", ["ROUGE 4.-", "BLANC 4.-", "CHAUD 5.-"]], ["BIERES", ["PRESSION 4.-", "DOPPEL 6.-", "SANS ALCOOL 4.-"]], ["ALCOOLS FORTS", ["ABSINTHE 6.-", "GENTIANE 5.-", "VODKA 6.-"]], ["SANS ALCOOL", ["SIROP 1.-", "MATE 4.-", "CAFE 2.-"]]];
      c.forEach(([t, l], k) => { const x = 134 + k * 252; g.font = font(34); g.fillStyle = k % 2 ? "#e8432e" : "#f2c418"; g.fillText(t, x, 168, 232); g.fillStyle = "#e8e4d8"; g.font = "26px 'Comic Sans MS', 'Chalkboard SE', cursive"; l.forEach((s, q) => g.fillText(s, x, 220 + q * 44, 236)); });
    }), W - 0.32, y + 2.6, 1.6, 3.6, 1.15, "E", { lean: 0.22 });
    tube(r, [W - 0.35, T - 0.25, CV], [W - 0.35, T - 0.25, -0.2], 0.2, 0xa82a20, 10); tube(r, [W - 0.35, T - 0.25, -0.2], [W - 0.35, T - 0.25, -HV], 0.2, STEEL, 10);
    actor(r, 5.05, y, 0.6, 3, 0.6, 5, { top: K, arms: 0 }); actor(r, 5.1, y, 2.5, 3, 2.3, 1, { top: 0x7a2a2a, hair: 2, arms: 3 });
    // red and black, stencilled on the white wall
    picture(r, canvas(256, 384, g => { g.fillStyle = "#cfc5b0"; g.fillRect(0, 0, 256, 384); g.fillStyle = "#b8261c"; g.beginPath(); g.moveTo(14, 20); g.lineTo(242, 20); g.lineTo(14, 350); g.fill(); g.fillStyle = "#141418"; g.beginPath(); g.moveTo(242, 20); g.lineTo(242, 350); g.lineTo(14, 350); g.fill(); g.fillStyle = "#f4f1e8"; g.font = font(62); g.textAlign = "center"; ["MA", "KH", "NO"].forEach((s, k) => g.fillText(s, 128, 118 + k * 88)); }), W - 0.02, y + 1.75, -4.1, 1.3, 1.95, "E");
    picture(r, canvas(512, 128, g => { g.clearRect(0, 0, 512, 128); g.fillStyle = "#8a2a24"; g.font = font(104); g.textAlign = "center"; g.fillText("MOLOKO", 256, 104, 490); g.globalCompositeOperation = "destination-out"; for (let k = 0; k < 160; k++) g.fillRect(rnd(0, 512), rnd(0, 128), rnd(2, 14), rnd(1, 4)); }), W - 0.02, y + 2.1, -6.5, 2.4, 0.6, "E", { clear: 1 });   // the old name, half rubbed off
    // stools, ledge along the windows, tables and the sticker bench at the end
    const stool = (u, v, h = 0.76) => { tube(r, [u, y + h - 0.05, v], [u, y + h, v], 0.18, WOOD, 10); tube(r, [u, y, v], [u, y + h - 0.05, v], 0.035, K, 6); box(r, u - 0.17, y, v - 0.17, u + 0.17, y + 0.015, v + 0.17, STEEL); solid(u - 0.12, v - 0.12, u + 0.12, v + 0.12, y, y + 0.7); };
    for (let k = 0; k < 5; k++) stool(3.35, 0.05 + k * 0.78); for (let k = 0; k < 4; k++) stool(1.05, -2.1 + k * 1.15);
    box(r, 0.4, y + 1.02, -2.6, 0.78, y + 1.08, 2.2, K, true);
    box(r, 0.4, y, -HV, 0.9, y + 0.46, -3.4, WOODD, true); box(r, 0.4, y, -HV, W, y + 0.46, -HV + 0.5, WOODD, true);
    const st = stickers(1024, 96, 150, "#6a2420"); picture(r, st, 3.05, y + 0.7, -HV + 0.03, 5.1, 0.46, "S"); picture(r, st, 0.43, y + 0.7, -5.9, 4.9, 0.46, "W");
    const table = (u, v) => { box(r, u - 0.4, y + 0.72, v - 0.4, u + 0.4, y + 0.77, v + 0.4, WOOD, true); box(r, u - 0.05, y, v - 0.05, u + 0.05, y + 0.72, v + 0.05, K); box(r, u - 0.28, y, v - 0.28, u + 0.28, y + 0.03, v + 0.28, K); };
    const chair = (u, v, su, sv) => { box(r, u - 0.2, y + 0.42, v - 0.2, u + 0.2, y + 0.47, v + 0.2, WOODD, true); for (const a of [-0.17, 0.17]) for (const b of [-0.17, 0.17]) box(r, u + a - 0.02, y, v + b - 0.02, u + a + 0.02, y + 0.42, v + b + 0.02, K); if (su) box(r, u + su * 0.2 - 0.02, y + 0.47, v - 0.2, u + su * 0.2 + 0.02, y + 0.92, v + 0.2, WOODD); else box(r, u - 0.2, y + 0.47, v + sv * 0.2 - 0.02, u + 0.2, y + 0.92, v + sv * 0.2 + 0.02, WOODD); };
    table(1.45, -6.6); table(1.45, -4.5); table(3.6, -7.2); chair(2.2, -6.6, 1, 0); chair(2.2, -4.5, 1, 0); chair(3.6, -6.4, 0, 1); chair(4.4, -7.2, 1, 0);
    // plants: the palm by the bar, pots on the sill, hanging ivy
    const palm = (u, v, h) => { tube(r, [u, y, v], [u, y + 0.45, v], 0.24, 0xa8603a, 10); tube(r, [u, y + 0.45, v], [u, y + h, v], 0.07, 0x6a4a2a, 7); for (let k = 0; k < 11; k++) { const a = k / 11 * 6.28, c = Math.cos(a), s = Math.sin(a), L = rnd(0.7, 1.0); let p = [u, y + h, v]; for (let q = 1; q <= 4; q++) { const f = q / 4 * L, n = [u + c * f, y + h + 0.42 * Math.sin(q / 4 * 2.6) - 0.1 * q * L, v + s * f], w = 0.13 * (1.15 - q / 4); quad(r, [p[0] - s * 0.1, p[1], p[2] + c * 0.1], [p[0] + s * 0.1, p[1], p[2] - c * 0.1], [n[0] + s * w, n[1], n[2] - c * w], [n[0] - s * w, n[1], n[2] + c * w], k % 2 ? 0x3f7a3a : 0x55944a); p = n; } } solid(u - 0.25, v - 0.25, u + 0.25, v + 0.25, y, y + 0.6); };
    palm(5.1, -2.85, 1.9);
    for (const u of [1.8, 2.6, 4.2]) { tube(r, [u, y1, -HV + 0.12], [u, y1 + 0.18, -HV + 0.12], 0.1, 0xa8603a, 8); for (let k = 0; k < 7; k++) { const a = k * 0.9; quad(r, [u, y1 + 0.16, -HV + 0.12], [u + 0.05, y1 + 0.3, -HV + 0.14], [u + Math.cos(a) * 0.26, y1 + 0.4 + 0.12 * (k % 3), -HV + 0.16 + Math.abs(Math.sin(a)) * 0.12], [u - 0.04, y1 + 0.3, -HV + 0.12], 0x4a8a42); } }
    for (const v of [-3.0, 2.6]) for (let k = 0; k < 16; k++) { const a = rnd(0, 6.3), d = rnd(0.05, 0.3), h = T - 0.55 - rnd(0, 0.9); box(r, 0.75 + Math.cos(a) * d - 0.05, h, v + Math.sin(a) * d - 0.05, 0.75 + Math.cos(a) * d + 0.05, h + 0.12, v + Math.sin(a) * d + 0.05, k % 2 ? 0x4a8a42 : 0x35682f); }
    // ceiling: track lights, red pipes, projector, two fans
    tube(r, [2.4, T - 0.3, 3.4], [2.9, T - 0.3, -1.6], 0.04, K, 6); for (let k = 0; k < 6; k++) { const v = 3 - k * 0.85, u = 2.44 + k * 0.085; tube(r, [u, T - 0.34, v], [u + 0.12, T - 0.55, v], 0.07, K, 7); box(r, u + 0.06, T - 0.6, v - 0.05, u + 0.18, T - 0.55, v + 0.05, 0xfff2c8); }
    tube(r, [1.2, T - 0.12, CV], [1.2, T - 0.12, -HV], 0.035, 0x7a2420, 6); tube(r, [0.4, T - 0.2, -2.9], [W, T - 0.2, -2.9], 0.045, 0x7a2420, 6);
    box(r, 1.7, T - 0.45, 1.7, 2.1, T - 0.25, 2.1, K); tube(r, [1.9, T - 0.25, 1.9], [1.9, T, 1.9], 0.05, K, 6);
    for (const v of [-4.1, -6.6]) { tube(r, [2.9, T - 0.4, v], [2.9, T, v], 0.03, WOODD, 6); const g = vox([[-0.7, 0, -0.07, 0.7, 0.02, 0.07, WOODD], [-0.07, 0, -0.7, 0.07, 0.02, 0.7, WOODD], [-0.1, -0.1, -0.1, 0.1, 0.03, 0.1, WOODD], [-0.08, -0.2, -0.08, 0.08, -0.1, 0.08, 0xfff2c8]]); geos.push(g); const f = new THREE.Mesh(g, r.mat); f.position.set(-2.9, T - 0.42, v); r.group.add(f); fans.push(f); }
    // ---- the concert room
    const dark = 0x3c3a40, S = 10.1;
    wall(r, "u", CV, 0.3, 13.3, y, T, dark, [[1.1, 3.1, y, y + 2.3]], 0.12); wall(r, "v", 0.25, CV, HV + 0.1, y, T, dark, [], 0.15); wall(r, "u", HV, 0.3, 13.3, y, T, dark); wall(r, "v", 13.2, CV, HV + 0.1, y, T, 0x5a5650);
    box(r, 0.3, T, CV, 13.3, T + 0.1, HV + 0.1, 0x26242a);
    box(r, S, y, CV + 0.1, 13.2, y + 0.5, HV, 0x2a262a, true); box(r, S, y + 0.5, CV + 0.1, 13.2, y + 0.52, HV, 0x4a4038); floor(S, CV, 13.2, HV, y + 0.52);
    for (const h of [2.75, 2.2]) tube(r, [1, y + h, HV - 0.35], [S + 0.4, y + h, HV - 0.35], h > 2.5 ? 0.17 : 0.27, STEEL, 10);
    for (let u = 1.6; u < S; u += 0.9) tube(r, [u, y + 2.2, HV - 0.35], [u + 0.05, y + 2.2, HV - 0.35], 0.285, 0x6a7076, 10, false);
    for (const v of [4.6, 7.4]) { box(r, S - 0.35, y + 1.9, v - 0.25, S + 0.1, y + 2.75, v + 0.3, K); box(r, S - 0.37, y + 2.0, v - 0.15, S - 0.35, y + 2.6, v + 0.2, 0x3a3a40); }
    tube(r, [S + 0.5, T - 0.35, CV + 0.2], [S + 0.5, T - 0.35, HV - 0.1], 0.04, STEEL, 6); for (const v of [4.8, 5.7, 6.6, 7.5]) { tube(r, [S + 0.5, T - 0.4, v], [S + 0.75, T - 0.62, v], 0.1, K, 8); }
    picture(r, canvas(384, 256, g => { g.fillStyle = "#e8e2d2"; g.fillRect(0, 0, 384, 256); g.save(); g.translate(192, 128); for (let k = 0; k < 20; k++) { g.rotate(Math.PI / 10); g.fillStyle = "#c8c0ac"; g.fillRect(70, -4, 200, 8); } g.restore(); g.fillStyle = "#141418"; g.beginPath(); g.arc(192, 128, 92, 0, 7); g.fill(); g.fillStyle = "#e8e2d2"; g.beginPath(); g.arc(192, 128, 72, 0, 7); g.fill(); g.fillStyle = "#c23a22"; g.beginPath(); g.moveTo(140, 92); g.lineTo(232, 82); g.lineTo(226, 128); g.lineTo(150, 136); g.fill(); g.fillStyle = "#141418"; g.beginPath(); g.moveTo(158, 118); g.lineTo(246, 110); g.lineTo(238, 156); g.lineTo(166, 162); g.fill(); g.font = font(17); g.textAlign = "center"; g.fillText("PAS DE NAZIS", 192, 53); g.fillStyle = "#e8e2d2"; g.fillText("ANTIFA", 192, 51); g.fillText("GENEVE", 192, 218); }), 13.18, y + 1.95, 6.15, 1.9, 1.27, "E");
    picture(r, stickers(256, 384, 120, "#26262c"), 8.9, y + 1.1, CV + 0.14, 1.3, 2.1, "S"); picture(r, tags(1024, 256, 26), 5.8, y + 1.7, CV + 0.14, 4.6, 1.9, "S", { clear: 1 }); picture(r, POSTERS[0], 3.6, y + 1.5, CV + 0.14, 0.6, 0.85, "S");
    picture(r, text("CONCERTS", "#f4f1e8", "#9c2a22", 256, 64, 46), 2.1, y + 2.6, CV - 0.02, 1.5, 0.38, "N");
    actor(r, 11.2, y + 0.52, 6.1, 5, 6.1, 4, { hair: 4, arms: 1, bpm: 92, jump: 0.05 }); actor(r, 12.2, y + 0.52, 7.4, 5, 6.5, 3, { play: "guitar", bpm: 92, jump: 0.04 }); actor(r, 12.2, y + 0.52, 4.9, 5, 5.6, 0, { play: "bass", bpm: 92, jump: 0.04 });
    drums(r, 12.45, y + 0.52, 6.15, 0.8); actor(r, 12.9, y + 0.52, 6.15, 5, 6.15, 1, { play: "drums", hair: 5, bpm: 92, jump: 0.03 });
    crowd(r, G.touch ? 9 : 16, [5.6, 4.5, 9.7, 7.5, y], [12, 6.1], { bpm: 92, jump: 0.07, aisle: 6.2 });
    crowd(r, 6, [1.2, -3.6, 3.4, 3.4, y], [5, 1.4], { arms: 3, bpm: 40, jump: 0.012 });
    lamp(r, 3.0, y + 2.6, 2.4, 6, 0xffc070, 1.25); lamp(r, 4.6, y + 2.2, 1.4, 3.6, 0xff9a50, 1.1); lamp(r, 2.9, y + 2.6, -4.2, 5.5, 0xffd8a0, 0.8); lamp(r, 2.9, y + 2.6, -6.8, 5, 0xffd8a0, 0.75);
    mk.stage = [lamp(r, 10.4, y + 2.6, 4.9, 7, 0xff3a2a, 2.8), lamp(r, 10.4, y + 2.6, 7.4, 7, 0xffb040, 2.6)]; lamp(r, 5.5, y + 2.7, 6, 7, 0xd07a9a, 1.5);
    mk.sun = lamp(r, -1.5, y + 2.6, -5, 9, 0xbcd4e8, 0.9); mk.sun2 = lamp(r, 3, y + 2.6, -HV - 1.5, 7, 0xbcd4e8, 0.8);          // daylight through the windows
    beam(r, 10.6, y + 2.7, 5, 2.6, 0.6, 0xff4a2a, { tilt: 0.5, swing: 0.2 }); beam(r, 10.6, y + 2.7, 7.2, 2.6, 0.6, 0xffb040, { tilt: 0.5, swing: 0.2 });
  }
  function drums(r, u, y, v, s = 1) {
    const D = (du, dv, h0, h1, rad, c) => tube(r, [u + du * s, y + h0 * s, v + dv * s], [u + du * s, y + h1 * s, v + dv * s], rad * s, c, 12);
    tube(r, [u - 0.45 * s, y + 0.32 * s, v], [u - 0.05 * s, y + 0.32 * s, v], 0.32 * s, 0x9c2a22, 14); tube(r, [u - 0.47 * s, y + 0.32 * s, v], [u - 0.45 * s, y + 0.32 * s, v], 0.29 * s, WHITE, 14);
    D(-0.2, -0.28, 0.72, 0.95, 0.18, 0x9c2a22); D(-0.2, 0.22, 0.72, 0.95, 0.19, 0x9c2a22); D(0.15, -0.6, 0.3, 0.72, 0.24, 0x9c2a22); D(0.15, 0.55, 0.55, 0.7, 0.2, STEEL);
    for (const [a, b, h] of [[-0.3, -0.85, 1.25], [-0.3, 0.75, 1.3], [0.1, 0.95, 0.95]]) { D(a, b, h, h + 0.015, 0.26, 0xd8b050); D(a, b, 0, h, 0.015, STEEL); }
  }
  function amp(r, u, y, v) {                   // a full stack, facing the room (east)
    box(r, u, y, v - 0.38, u + 0.35, y + 1.45, v + 0.38, K, true); box(r, u - 0.012, y + 0.05, v - 0.34, u, y + 0.7, v + 0.34, 0x3a3a42); box(r, u - 0.012, y + 0.76, v - 0.34, u, y + 1.4, v + 0.34, 0x3a3a42);
    box(r, u + 0.02, y + 1.45, v - 0.36, u + 0.3, y + 1.7, v + 0.36, 0x26262c); box(r, u, y + 1.5, v - 0.3, u + 0.02, y + 1.58, v + 0.3, 0xc9a050); box(r, u - 0.01, y + 1.52, v + 0.24, u, y + 1.56, v + 0.28, 0xff4030);
  }

  // ============================================================ LE ZOO: one big room under a glass roof, bar on the river side, the stage at the far end
  const zoo = room("zoo", [0.27, 0.22, 0.38]);
  {
    const r = zoo, y = F1, U0 = 18.5, U1 = 44, C = 4.3, T = y + 3.7, dk = 0x3a3844, rows = [23.4, 28.3, 33.2, 38.1];
    floor(U0 - 0.1, -HV, U1, HV, y);
    box(r, U0, y - 0.02, -HV, U1, y, HV, 0x4a4650); for (let u = U0 + 2; u < U1; u += 2.5) box(r, u, y, -HV, u + 0.03, y + 0.004, HV, 0x35323a);
    wall(r, "v", U0, -HV, HV, y, y + 7.6, dk, [[-2.1, -0.4, y, y + 2.3]]); wall(r, "v", U1, -HV, HV, y, y + 7.6, dk); wall(r, "u", -HV - 0.12, U0, U1, y, T + 0.2, dk); wall(r, "u", HV, U0, U1, y, T + 0.2, dk);
    for (const s of [-1, 1]) {
      box(r, U0, T, s * C, U1, T + 0.15, s * HV, 0x26242e); box(r, U0, T - 0.45, s * (C - 0.18), U1, T + 0.75, s * (C + 0.18), 0x1e1c26);
      for (const u of rows) { box(r, u - 0.22, y, s * C - 0.22, u + 0.22, T - 0.4, s * C + 0.22, INK, true); picture(r, POSTERS[(u + s + 9 | 0) % 6], u - 0.24, y + 1.7, s * C, 0.4, 0.56, "E"); }
      for (let u = U0 + 1.2; u < U1; u += 2.45) box(r, u, T - 0.22, s * C, u + 0.16, T, s * HV, 0x1a1822);
      tube(r, [U0 + 0.5, T - 0.45, s * 7.6], [U1 - 5, T - 0.45, s * 7.6], 0.24, 0x6a6f78, 10);
      // the glass roof: two slopes, steel bars, panes that catch the lights
      const e = T + 0.75, h = y + 7.4, N = 16;
      for (let k = 0; k < N; k++) for (let q = 0; q < 3; q++) {
        const a = U0 + (U1 - U0) * k / N, b = U0 + (U1 - U0) * (k + 1) / N, p = q / 3, w = (q + 1) / 3, Y = f => e + (h - e) * f, V = f => s * C * (1 - f);
        quad(r, [a, Y(p), V(p)], [b, Y(p), V(p)], [b, Y(w), V(w)], [a, Y(w), V(w)], [0x4a5a8a, 0x3a4a7a, 0x5a5a92, 0x40406a, 0x6a4a8a][(k * 7 + q * 3 + s + 1) % 5]);
      }
      for (let k = 0; k <= N; k++) { const a = U0 + (U1 - U0) * k / N; tube(r, [a, e - 0.02, s * C], [a, h - 0.05, 0], 0.05, 0x15141c, 4, false); }
      for (const f of [1 / 3, 2 / 3]) tube(r, [U0, e + (h - e) * f - 0.04, s * C * (1 - f)], [U1, e + (h - e) * f - 0.04, s * C * (1 - f)], 0.04, 0x15141c, 4, false);
    }
    // right of the door: toilets, then the bar all the way to the stage. Left: the cloakroom
    wall(r, "v", 21.4, -HV, -4.7, y, y + 2.8, 0x4a4458); wall(r, "u", -4.8, U0 + 0.1, 21.5, y, y + 2.8, 0x4a4458); box(r, U0, y + 2.8, -HV, 21.5, y + 2.9, -4.68, INK);
    for (const u of [18.9, 20.2]) { box(r, u, y, -4.7, u + 0.9, y + 2.05, -4.64, 0x7a4a9a); picture(r, text("WC", "#141418", "#7af0d0", 128, 128, 80), u + 0.45, y + 1.6, -4.62, 0.3, 0.3, "S"); }
    box(r, U0 + 0.1, y, 3.4, 21.6, y + 1.05, 3.9, WOODD, true); box(r, 21.2, y, 3.9, 21.6, y + 1.05, HV, WOODD, true); picture(r, text("VESTIAIRE", "#141418", "#f2c418", 384, 80, 62), 20.0, y + 2.5, 3.5, 2.2, 0.46, "N", { glow: 1 });
    actor(r, 20.2, y, 4.6, 20.2, 0, 6, { arms: 0 }); for (let k = 0; k < 14; k++) box(r, 18.9 + k * 0.17, y + 0.75, 7.0, 19.0 + k * 0.17, y + 1.6, 7.5, [0x2a2a30, 0x7a2a2a, 0x3a4a5a, 0x8a7a5a, 0x4a3a5a][k % 5]); tube(r, [18.8, y + 1.65, 7.25], [21.3, y + 1.65, 7.25], 0.03, STEEL, 6);
    const B0 = 22.2, B1 = 37.2;
    box(r, B0, y, -6.5, B1, y + 1.08, -6.0, INK); solid(B0, -HV, B1, -5.9, y, y + 1.2); box(r, B0 - 0.05, y + 1.08, -6.6, B1 + 0.05, y + 1.15, -5.85, 0x8a7ab0);
    for (let u = B0; u < B1 - 0.2; u += 1.5) box(r, u + 0.08, y + 0.15, -5.99, u + 1.4, y + 0.95, -5.96, 0x3a3058);
    for (const h of [1.2, 1.65, 2.1]) { box(r, B0 + 0.3, y + h, -HV + 0.02, B1 - 0.3, y + h + 0.04, -HV + 0.32, K); for (let k = 0; k < 60; k++) box(r, B0 + 0.4 + k * 0.236, y + h + 0.04, -HV + 0.12, B0 + 0.49 + k * 0.236, y + h + 0.3, -HV + 0.21, [0x5ac8a0, 0xc87ad0, 0xe8b050, 0x5a8ad8, 0xd8e0e8][(k * 3 + h * 10 | 0) % 5]); }
    for (const [u, k] of [[24.5, 2], [28.5, 7], [32.5, 3], [35.5, 4]]) actor(r, u, y, -7.2, u + rnd(-1, 1), 0, k, { arms: k % 2 ? 3 : 0, bpm: 128, jump: 0.03 });
    picture(r, text("BAR", "#ff5ac0", null, 256, 128, 110), 29.5, y + 2.85, -HV + 0.05, 1.8, 0.9, "S", { clear: 1, glow: 1 });
    // the stage: DJ behind a honeycomb of lit triangles, projections all round (scenography changes every month; this is after a photo)
    const S = 39.3, sh = 0.75;
    box(r, S, y, -C, U1, y + sh, C, INK, true); box(r, S, y + sh, -C, U1, y + sh + 0.02, C, 0x4a4060);
    const Q = [], wh = 0xbcd8ff;
    for (let row = 0; row < 2; row++) for (let k = -4; k < 4; k++) for (const up of [0, 1]) {      // triangles
      const w = 0.72, h = 0.62, x = (k + 0.5) * w + (up ? w / 2 : 0), lo = y + sh + 0.1 + row * h, hi = lo + h; if (Math.abs(x) > 2.4 - row * 0.3) continue;
      const g = 0.04, a = up !== row ? [S + 0.35, hi - g, x - w / 2 + g] : [S + 0.35, lo + g, x - w / 2 + g], b = up !== row ? [S + 0.35, hi - g, x + w / 2 - g] : [S + 0.35, lo + g, x + w / 2 - g], c = [S + 0.35, up !== row ? lo + g : hi - g, x];
      Q.push([a, b, c, c, Math.abs(x) < 0.8 ? 0xffe8c0 : wh]);
    }
    projection(r, tintGeo(Q), 1.4); box(r, S + 0.38, y + sh, -2.6, S + 0.5, y + sh + 1.25, 2.6, INK); box(r, S + 0.5, y + sh + 0.95, -1.4, S + 1.3, y + sh + 1.02, 1.4, 0x3a3848);
    for (const v of [-0.75, 0.35]) { box(r, S + 0.6, y + sh + 1.02, v, S + 1.05, y + sh + 1.1, v + 0.4, 0x9aa0aa); tube(r, [S + 0.82, y + sh + 1.1, v + 0.2], [S + 0.82, y + sh + 1.12, v + 0.2], 0.15, K, 12); }
    actor(r, S + 1.7, y + sh, 0, 20, 0, 3, { hair: 4, play: "dj", bpm: 128, jump: 0.05 });
    projection(r, tintGeo([
      [[43.8, y + 0.8, -HV], [43.8, y + 0.8, HV], [43.8, y + 3.5, HV], [43.8, y + 3.5, -HV], 0xff6a2a], [[43.8, y + 3.5, -C], [43.8, y + 3.5, C], [43.8, y + 6, C * 0.45], [43.8, y + 6, -C * 0.45], 0x5a3aff],
      [[S - 0.02, y + 0.02, -C], [S - 0.02, y + 0.02, C], [S - 0.02, y + sh, C], [S - 0.02, y + sh, -C], 0xff8a2a],
    ]), 0.7);
    projection(r, tintGeo([
      [[42.6, y + 3.4, -8.2], [36.6, y + 3.3, -7.9], [40.2, y + 1.2, -5.0], [42.6, y + 0.9, -4.6], 0x5aff5a], [[42.6, y + 3.4, 8.2], [35.4, y + 3.3, 8.0], [38.6, y + 1.0, 5.6], [42.6, y + 0.9, 4.8], 0x5aff5a],
      [[S, y + 5.2, -0.8], [35.8, y + 3.6, -C], [36.4, y + 3.0, -C], [S, y + 3.5, -1.8], 0x6a6aff], [[S, y + 5.2, 0.8], [35.4, y + 3.6, C], [36.2, y + 3.0, C], [S, y + 3.5, 1.8], 0x6a6aff],
    ]), 1.6);
    // big hanging buds
    const buds = new THREE.BufferGeometry(), bp = [], bc = [];
    for (const [u, h, v, ru, rh, rv, c] of [[36.6, 5.0, 0, 1.0, 0.75, 1.9, 0x5a5aff], [35.6, 5.7, -0.9, 0.7, 0.55, 1.3, 0xff5a4a], [35.4, 5.3, 1.2, 0.6, 0.95, 0.6, 0x8a4aff], [31.8, 5.1, -1.6, 0.45, 0.9, 0.45, 0x4ac8ff], [32.6, 5.3, 1.9, 0.45, 0.85, 0.45, 0x4ac8ff], [27.6, 5.5, 0.3, 0.5, 0.8, 0.5, 0xc84aff]]) {
      const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position; tC.set(c);
      for (let k = 0; k < p.count; k++) { const f = 1 - 0.35 * Math.max(0, -p.getY(k)); bp.push(-u + p.getX(k) * ru * f, y + h + p.getY(k) * rh, v + p.getZ(k) * rv * f); bc.push(tC.r, tC.g, tC.b); }
      g.dispose(); tube(r, [u, y + h, v], [u, y + 7.3 - Math.abs(v) * 0.55, v], 0.02, K, 4, false);
    }
    buds.setAttribute("position", new THREE.Float32BufferAttribute(bp, 3)); buds.setAttribute("color", new THREE.Float32BufferAttribute(bc, 3)); buds.computeBoundingSphere(); projection(r, buds, 2.2);
    for (const v of [-5.3, 5.3]) { box(r, S - 1.2, y, v - 0.6, S - 0.4, y + 1.2, v + 0.6, K, true); box(r, S - 1.1, y + 1.2, v - 0.5, S - 0.4, y + 2.4, v + 0.5, INK, true); for (const [h, w] of [[0.6, 0.42], [1.55, 0.3], [2.05, 0.2]]) tube(r, [S - (h < 1 ? 1.23 : 1.13), y + h, v], [S - (h < 1 ? 1.2 : 1.1), y + h, v], w, 0x4a4a55, 12); }
    crowd(r, G.touch ? 26 : 58, [24.2, -4.6, 38.3, 7.4, y], [42, 0], { bpm: 128, jump: 0.14, aisle: -1.2 }); crowd(r, 7, [23, -5.4, 36, -4.9, y], [30, -9], { arms: 3, bpm: 64, jump: 0.02 });
    zoo.move = [lamp(r, 38, y + 3.6, 0, 10, 0x6a4aff, 1.7), lamp(r, 33, y + 4.2, -3, 9, 0xff3a9a, 1.4), lamp(r, 29, y + 4.2, 3, 9, 0x3ac8ff, 1.3), lamp(r, 24, y + 4, 0, 8, 0x8a4aff, 1.1)];
    lamp(r, 26, y + 2.6, -7.4, 6, 0xff7ac8, 1.1); lamp(r, 33, y + 2.6, -7.4, 6, 0x7ad0ff, 1.1); lamp(r, 20, y + 2.6, 5, 5, 0xffc060, 1.0); lamp(r, 42, y + 2.4, 6.5, 6, 0x5aff7a, 0.8); lamp(r, 42, y + 2.4, -6.5, 6, 0x5aff7a, 0.8);
    for (const [u, v, c] of [[37.5, -2.6, 0x7a5aff], [37.5, 2.6, 0xff4aa8], [31, -3.4, 0x3ac8ff], [31, 3.4, 0x6aff9a], [25.5, 0, 0xc84aff]]) beam(r, u, y + 4.0, v, 5, 0.75, c, { swing: 0.6 });
  }

  // ============================================================ LE REZ: airlock on the river side, the black hall, stage from the technical rider
  const rez = room("rez", [0.62, 0.54, 0.54]), bulbs = [];
  {
    const r = rez, U0 = 18.5, U1 = 44, T = 4.95, dk = 0x3a383c, C = 4.3, S = U1 - STAGE.d, h = STAGE.h, hw = STAGE.w / 2;
    // the airlock: ticket hatch, the cloakroom one step up, the ramp into the hall
    floor(14.6, -HV, 18.6, -2.9, 0); box(r, 14.5, -0.06, -HV, 18.6, 0, -2.8, 0x5a504a);
    wall(r, "u", -HV - 0.12, 14.5, 18.6, 0, 3.4, 0x8a3028, [[15.6, 17.4, 0, 2.5]]); box(r, 15.6, 0, -HV - 0.14, 17.4, 2.5, -HV - 0.06, 0x2a2a30); box(r, 16.48, 0, -HV - 0.06, 16.52, 2.5, -HV - 0.03, STEEL); picture(r, text("SORTIE", "#ffffff", "#1a8a4a", 256, 64, 48), 16.5, 2.75, -HV + 0.02, 1.0, 0.25, "S", { glow: 1 });
    wall(r, "v", 14.48, -HV, -2.8, 0, 3.4, 0x8a3028, [[-7.2, -5.8, 1.05, 2.1]]); box(r, 13.2, 0.9, -7.4, 13.5, 2.4, -5.6, 0x5a3a2a); box(r, 14.3, 0.98, -7.3, 14.95, 1.05, -5.7, WOOD); actor(r, 13.9, 0, -6.5, 17, -6.5, 7, { arms: 0 }); picture(r, text("BILLETTERIE", "#141418", "#f2c418", 384, 80, 60), 14.62, 2.4, -6.5, 1.5, 0.32, "W");
    wall(r, "u", -2.9, 14.5, 18.6, 0, 3.4, 0x8a3028, [[14.9, 17.9, 1.0, 2.3]]); box(r, 14.8, 0, -3.3, 18.0, 0.16, -2.9, CONC); box(r, 14.8, 0.94, -3.1, 18.0, 1.0, -2.6, WOOD); actor(r, 16.4, 0.16, -2.2, 16.4, -6, 0, { arms: 0 }); box(r, 14.6, 0.9, -1.2, 18.4, 2.5, -1.1, 0x3a2a2a); for (let k = 0; k < 16; k++) box(r, 14.9 + k * 0.19, 1.0, -1.6, 15.03 + k * 0.19, 1.9, -1.2, [0x2a2a30, 0x7a2a2a, 0x3a4a5a, 0x8a7a5a][k % 4]); picture(r, text("VESTIAIRE", "#141418", "#f2c418", 384, 80, 62), 16.4, 2.55, -2.92, 1.8, 0.36, "N");
    box(r, 14.5, 3.4, -HV - 0.1, 18.6, 3.5, -1, 0x4a2420);
    // the hall
    floor(U0 - 0.1, -HV, U1, HV, 0); box(r, U0, -0.06, -HV, U1, 0, HV, 0x55504e);
    wall(r, "v", U0, -HV, HV, 0, T, dk, [[-6.6, -4.4, 0, 2.5]]); wall(r, "u", -HV - 0.12, U0, U1, 0, T, dk); wall(r, "u", HV, U0, U1, 0, T, dk); wall(r, "v", U1, -HV, HV, 0, T, INK);
    for (let u = U0 + 0.9; u < S; u += 1.25) for (const v of [-HV + 0.03, HV - 0.03]) box(r, u, 0, v - 0.03, u + 0.06, T, v + 0.03, 0x26242a);              // black panels with battens
    box(r, U0, T, -HV, U1, T + 0.12, HV, 0x26242a);
    const rows = [23.4, 28.3, 33.2];
    for (let u = U0 + 1; u < U1; u += 2.45) box(r, u, T - 0.3, -HV, u + 0.2, T, HV, 0x1c1a20);
    for (const s of [-1, 1]) {
      box(r, U0, T - 0.55, s * C - 0.15, U1, T - 0.3, s * C + 0.15, 0x1c1a20);
      for (const u of rows) { box(r, u - 0.2, 0, s * C - 0.2, u + 0.2, T, s * C + 0.2, 0x4a464a, true); picture(r, POSTERS[(u * 3 + s + 2 | 0) % 6], u - 0.22, 1.75, s * C, 0.38, 0.54, "E"); }
      tube(r, [U0 + 0.4, T - 0.55, s * 7.3], [S - 1, T - 0.55, s * 7.3], 0.26, 0x7a7f84, 10);
    }
    // the bar, left of the entrance, half way to the stage; the toilets past its end
    const B0 = 20.2, B1 = 31;
    box(r, B0, 0, 6.0, B1, 1.08, 6.5, WOODD); solid(B0, 5.9, B1, HV, 0, 1.2); box(r, B0 - 0.05, 1.08, 5.85, B1 + 0.05, 1.15, 6.6, WOOD); picture(r, stickers(1536, 128, 260, "#3a2a22"), (B0 + B1) / 2, 0.58, 5.98, B1 - B0, 0.95, "N");
    for (const q of [1.25, 1.7, 2.15]) { box(r, B0 + 0.3, q, HV - 0.32, B1 - 0.3, q + 0.04, HV - 0.02, K); for (let k = 0; k < 44; k++) box(r, B0 + 0.4 + k * 0.23, q + 0.04, HV - 0.21, B0 + 0.49 + k * 0.23, q + 0.3, HV - 0.12, [0x3a7a4a, 0x9a5a26, 0xe0d098, 0x8a2a2a, 0xd0e0e0][(k * 3 + q * 10 | 0) % 5]); }
    for (let u = B0 + 1.5; u < B1; u += 2.6) { box(r, u, 1.15, 6.2, u + 0.5, 1.5, 6.35, STEEL); for (let q = 0; q < 4; q++) box(r, u + 0.05 + q * 0.12, 1.36, 6.1, u + 0.09 + q * 0.12, 1.54, 6.2, K); }
    for (const [u, k] of [[21.8, 5], [25, 2], [29, 3]]) actor(r, u, 0, 7.2, u + 0.3, 0, k, { arms: k % 2 ? 3 : 0 });
    picture(r, canvas(768, 160, g => { g.fillStyle = "#17191a"; g.fillRect(0, 0, 768, 160); g.fillStyle = "#f4f1e8"; g.font = font(42); g.fillText("BIERE 4.-   VIN 4.-   SIROP 1.-   EAU GRATUITE", 20, 66, 728); g.fillStyle = "#f2c418"; g.fillText("BOUCHONS D'OREILLES AU BAR", 20, 128, 728); }), 25.6, 3.0, HV - 0.05, 6, 1.25, "N");
    for (const u of [32.3, 33.7]) { box(r, u, 0, HV - 0.08, u + 0.95, 2.05, HV - 0.02, 0x9c2a22); picture(r, text("WC", "#141418", "#f4f1e8", 128, 128, 80), u + 0.47, 1.6, HV - 0.1, 0.3, 0.3, "N"); }
    for (const u of [21.5, 26, 30.5]) { tube(r, [u, 1.02, 4.9], [u, 1.07, 4.9], 0.32, WOOD, 12); tube(r, [u, 0, 4.9], [u, 1.02, 4.9], 0.05, K, 6); solid(u - 0.22, 4.68, u + 0.22, 5.12, 0, 1.1); }
    // sound desk at the back
    box(r, 21.6, 0, -1.5, 22.6, 0.95, 1.5, K, true); box(r, 21.55, 0.95, -1.6, 22.7, 1.02, 1.6, 0x4a4a52); for (let k = 0; k < 22; k++) { box(r, 22.1 + (k % 2) * 0.12, 1.02, -1.35 + k * 0.12, 22.14 + (k % 2) * 0.12, 1.06, -1.3 + k * 0.12, [0xff5a3a, 0x5aff8a, 0xf2c418][k % 3]); } box(r, 22.45, 1.02, -0.5, 22.5, 1.4, 0.5, 0x6ad0e8); actor(r, 21.1, 0, 0, 40, 0, 1, { top: K, arms: 0 });
    // the stage: 7.86 x 5.70 x 0.92 m, 3.50 m clear under the grid; wings at the side walls, the lip in front of them
    box(r, S, 0, -hw, U1, h - 0.03, hw, 0x1e1c20, true); box(r, S, h - 0.03, -hw, U1, h, hw, 0x5a5048); floor(S, -hw, U1, hw, h);
    for (const s of [-1, 1]) wall(r, "u", s * (hw + 0.12) - (s < 0 ? 0.12 : 0), S + 1.2, U1, 0, T, INK);
    for (const s of [-1, 1]) wall(r, "v", S + 1.2, s < 0 ? -HV : hw + 0.12, s < 0 ? -hw - 0.12 : HV, 0, T, INK);
    for (let k = 0; k < 5; k++) box(r, S + 0.1, 0, -hw - 1.5 + k * 0.3, S + 1.1, (k + 1) * h / 5, -hw - 1.2 + k * 0.3, STEEL); floor(S + 0.1, -hw - 1.5, S + 1.1, -hw, (u, v) => clamp((v + hw + 1.5) / 1.4, 0, 1) * h);   // steps up, house right
    const top = h + STAGE.clear;
    picture(r, canvas(512, 384, g => { g.fillStyle = "#e8e4da"; g.fillRect(0, 0, 512, 384); g.fillStyle = "#141418"; g.font = font(190); g.textAlign = "center"; g.fillText("LE REZ", 256, 230, 470); g.font = font(44); g.fillText("USINE · GENEVE", 256, 310); }), U1 - 0.25, h + 1.9, 0, 4, 3, "E");      // the 4 x 3 m roller screen
    for (const d of [0.9, 1.5, 2.9, 3.55, 5.0, 6.6]) {      // the grid, at the depths of the light plot
      const u = U1 - d; for (const [a, b] of [[0, 0], [0.24, 0], [0, 0.24], [0.24, 0.24]]) tube(r, [u + a, top + b, -3.6], [u + a, top + b, 3.6], 0.025, 0x9aa0a6, 5, false);
      for (let v = -3.6; v < 3.6; v += 0.5) tube(r, [u, top, v], [u + 0.24, top + 0.24, v + 0.25], 0.014, 0x9aa0a6, 4, false);
      for (let k = 0; k < 5; k++) { const v = -2.8 + k * 1.4; tube(r, [u + 0.1, top - 0.32, v], [u, top - 0.05, v], 0.12, K, 8); }
    }
    // PA: three tops a side, flown; four subs under the lip; wedges; crowd barrier
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) box(r, S - 0.55 - k * 0.04, 3.95 - k * 0.45, s * 4.75 - 0.38, S - 0.05, 4.35 - k * 0.45, s * 4.75 + 0.38, 0x26262c);
    for (const v of [-2.7, -0.95, 0.95, 2.7]) { box(r, S - 0.75, 0, v - 0.7, S - 0.02, 0.58, v + 0.7, K); box(r, S - 0.77, 0.06, v - 0.62, S - 0.75, 0.52, v + 0.62, 0x3a3a42); } solid(S - 0.8, -3.5, S, 3.5, 0, 1);
    for (const v of [-2.6, -0.5, 0.5, 2.6]) { quad(r, [S + 0.15, h, v - 0.32], [S + 0.15, h, v + 0.32], [S + 0.3, h + 0.38, v + 0.32], [S + 0.3, h + 0.38, v - 0.32], INK); quad(r, [S + 0.3, h + 0.38, v - 0.32], [S + 0.3, h + 0.38, v + 0.32], [S + 0.75, h, v + 0.32], [S + 0.75, h, v - 0.32], 0x4a4a52); for (const q of [-0.32, 0.32]) tri(r, [S + 0.15, h, v + q], [S + 0.3, h + 0.38, v + q], [S + 0.75, h, v + q], INK); }
    const BU = S - 1.5; for (const q of [0.45, 0.8, 1.12]) tube(r, [BU, q, -4], [BU, q, 4], q > 1 ? 0.04 : 0.02, STEEL, 6); for (let v = -4; v <= 4.01; v += 1) box(r, BU - 0.02, 0, v - 0.025, BU + 0.03, 1.12, v + 0.025, STEEL); solid(BU - 0.06, -4, BU + 0.06, 4, 0, 1.12);
    // the band
    box(r, U1 - 2.4, h, -1.2, U1 - 0.5, h + 0.3, 1.2, 0x2a282c, true); drums(r, U1 - 1.6, h + 0.3, 0); actor(r, U1 - 1.0, h + 0.3, 0, 20, 0, 0, { play: "drums", bpm: 172, jump: 0.05 });
    amp(r, U1 - 2.2, h, -2.6); amp(r, U1 - 2.2, h, 2.6); amp(r, U1 - 2.2, h, 1.75);
    actor(r, S + 1.7, h, -2.4, 25, -2, 4, { play: "guitar", hair: 2, bpm: 172, jump: 0.1 }); actor(r, S + 1.5, h, 0, 25, 0, 5, { play: "bass", hair: 0, bpm: 172, jump: 0.12 }); actor(r, S + 1.8, h, 2.4, 25, 2, 7, { play: "guitar", hair: 3, bpm: 172, jump: 0.1 });
    for (const v of [-2.4, 0, 2.4]) { tube(r, [S + 1.05, h, v], [S + 1.05, h + 1.5, v], 0.015, STEEL, 5); tube(r, [S + 1.05, h + 1.5, v], [S + 1.2, h + 1.56, v], 0.035, K, 6); tube(r, [S + 1.05, h, v], [S + 1.05, h + 0.02, v], 0.16, K, 10); }
    // bulbs on their wires in front of the stage, a shelf of spare speakers at the back
    for (let k = 0; k < 14; k++) { const u = rnd(33.5, 36), v = rnd(-3.2, 3.2), q = rnd(2.7, 3.6); tube(r, [u, q + 0.1, v], [u, T, v], 0.008, K, 4, false); bulbs.push([u, q, v]); }
    const bg = vox(bulbs.map(([u, q, v]) => [-u - 0.05, q - 0.07, v - 0.05, -u + 0.05, q + 0.07, v + 0.05, 0xffe0a0])); geos.push(bg); const bm = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }); mats.push(bm); r.group.add(new THREE.Mesh(bg, bm));
    box(r, U0 + 0.15, 0, 1.6, U0 + 0.9, 2.3, 5.0, 0x1c1a20, true); for (let k = 0; k < 3; k++) { const v = 2.2 + k * 1.1; box(r, U0 + 0.2, 2.3, v - 0.4, U0 + 0.85, 3.3, v + 0.4, INK); tube(r, [U0 + 0.85, 2.72, v], [U0 + 0.88, 2.72, v], 0.3, 0x8a9a5a, 12); tube(r, [U0 + 0.85, 3.12, v], [U0 + 0.88, 3.12, v], 0.12, 0x8a9a5a, 10); }
    picture(r, tags(1024, 300, 28), 27, 1.9, -HV + 0.07, 10, 2.9, "S", { clear: 1 });
    crowd(r, G.touch ? 28 : 64, [27, -5.6, BU - 0.4, 5.2, 0], [42, 0], { bpm: 172, jump: 0.2, aisle: 1.6 }); crowd(r, 9, [20.6, 5.2, 30.8, 5.6, 0], [26, 9], { arms: 3, bpm: 50, jump: 0.02 });
    rez.stage = [lamp(r, S + 0.6, 4.3, -3.4, 8.5, 0xffb040, 5), lamp(r, S + 0.6, 4.3, 3.4, 8.5, 0xff5a2a, 5), lamp(r, U1 - 1.2, 4.2, 0, 7, 0x4a8aff, 3.4)]; rez.wash = lamp(r, 33.5, 4.4, 0, 9.5, 0xff7a3a, 2.4);
    lamp(r, 23, 2.8, 7.2, 6.5, 0xffc070, 2.2); lamp(r, 28.5, 2.8, 7.2, 6.5, 0xffc070, 2.2); lamp(r, 23, 4.5, -2, 9, 0xa87a8a, 1.5); lamp(r, 16.5, 3.1, -5.8, 5, 0xffd8a0, 1.2); lamp(r, 28.5, 4.5, -4, 9, 0xb06070, 1.4);
    for (const [d, v, c] of [[1.2, -2.8, 0xffb040], [1.2, 2.8, 0xffb040], [2.9, -1.4, 0xff5a2a], [2.9, 1.4, 0xff5a2a], [5, -2.8, 0x4a8aff], [5, 2.8, 0x4a8aff], [6.6, 0, 0xfff0c8]]) beam(r, U1 - d, top - 0.3, v, 4.6, 0.8, c, { swing: 0.45, tilt: 0.55 });
  }

  // ------------------------------------------------------------ meshes
  for (const r of Object.values(rooms)) {
    const g = vox(r.list), n = g.attributes.position.count, P = new Float32Array(n * 3 + r.P.length), N = new Float32Array(P.length), C = new Float32Array(P.length);
    P.set(g.attributes.position.array); P.set(r.P, n * 3); N.set(g.attributes.normal.array); N.set(r.N, n * 3); C.set(g.attributes.color.array); C.set(r.C, n * 3); g.dispose();
    const o = new THREE.BufferGeometry(); o.setAttribute("position", new THREE.BufferAttribute(P, 3)); o.setAttribute("normal", new THREE.BufferAttribute(N, 3)); o.setAttribute("color", new THREE.BufferAttribute(C, 3)); o.computeBoundingSphere(); geos.push(o);
    r.tris = P.length / 9; r.group.add(new THREE.Mesh(o, r.mat)); r.list = r.P = r.N = r.C = null;
  }

  // ------------------------------------------------------------ outside: the stone arch on the place, the red door on the river side
  const front = new THREE.Group(); scene.add(front);
  const DOORS = [
    { id: "place", n: [1, 0], uv: [0, 0], in: [1.7, 0], face: Math.PI / 2, title: "L'USINE", sub: "PLACE DES VOLONTAIRES 4 · ARMES AU VESTIAIRE" },
    { id: "rez", n: [0, -1], uv: [16.5, -HV], in: [16.5, -7.1], face: Math.PI, title: "LE REZ", sub: "SALLE DE CONCERT · ARMES AU VESTIAIRE" },
  ];
  for (const D of DOORS) {
    // walk out along the façade's normal: the drawn wall, then the first spot you can stand on
    const [bx, bz] = W2(D.uv[0], D.uv[1]), [qx, qz] = W2(D.uv[0] - D.n[0], D.uv[1] + D.n[1]); let nx = qx - bx, nz = qz - bz; { const l = Math.hypot(nx, nz); nx /= l; nz /= l; }
    let w = -3; for (let t = -3; t < 3; t += 0.02) if (inRing(block[2][0], bx + nx * t, bz + nz * t)) w = t;
    let s = w; while (s < w + 6 && !(G.free(bx + nx * s, bz + nz * s) && G.free(bx + nx * (s + 0.45), bz + nz * (s + 0.45)))) s += 0.1;
    Object.assign(D, { wx: bx + nx * w, wz: bz + nz * w, nx, nz, x: bx + nx * (s + 0.35), z: bz + nz * (s + 0.35), away: true });
    [D.ox, D.oz] = G.standSpot(bx + nx * (s + 1.9), bz + nz * (s + 1.9));
    const g = new THREE.Group(), gy = Math.min(G.groundAt(D.wx, D.wz), G.groundAt(D.wx + nx * 0.5, D.wz + nz * 0.5)); g.position.set(D.wx, gy, D.wz); g.rotation.y = Math.atan2(nx, nz); front.add(g);
    const L = [], ST = 0xc9bfa8;
    if (D.id === "place") {
      L.push([-1.75, -0.5, 0, -1.05, 2.5, 0.28, ST], [1.05, -0.5, 0, 1.75, 2.5, 0.28, ST], [-1.05, -0.5, 0, 1.05, 2.5, 0.1, 0x26382e], [-0.03, 0, 0.1, 0.03, 2.5, 0.13, K], [-2.0, 4.0, 0, 2.0, 4.25, 0.45, ST]);
      for (let k = 0; k < 9; k++) { const a = (k + 0.5) / 9 * Math.PI, c = Math.cos(a) * 1.4, q = 2.5 + Math.sin(a) * 1.15; L.push([c - 0.34, q - 0.3, 0, c + 0.34, q + 0.3, k === 4 ? 0.4 : 0.3, k % 2 ? ST : 0xb8ad95]); }
      for (let k = 0; k < 6; k++) L.push([-0.92 + k * 0.33, 0.9, 0.1, -0.8 + k * 0.33, 3.2, 0.12, 0xe8c870]);
    } else L.push([-1.3, -0.5, 0, 1.3, 2.7, 0.12, 0x3a3a40], [-1.0, -0.5, 0.12, -0.03, 2.5, 0.16, RED], [0.03, -0.5, 0.12, 1.0, 2.5, 0.16, RED], [-0.2, 0.9, 0.16, -0.12, 1.5, 0.22, STEEL], [0.12, 0.9, 0.16, 0.2, 1.5, 0.22, STEEL], [-1.5, 2.7, 0, 1.5, 2.85, 0.9, 0x3a3a40]);
    const geo = vox(L); geos.push(geo); const m = new THREE.Mesh(geo, G.toon()); m.castShadow = m.receiveShadow = true; g.add(m);
    const sg = new THREE.PlaneGeometry(D.id === "place" ? 3 : 2.4, 0.75), sm = new THREE.MeshBasicMaterial({ map: text(D.title, D.id === "place" ? "#f4f1e8" : "#f2c418", "#141418", 512, 128, 104) }); geos.push(sg); mats.push(sm);
    const sign = new THREE.Mesh(sg, sm); sign.position.set(0, D.id === "place" ? 4.7 : 3.35, 0.35); g.add(sign);
  }

  // ------------------------------------------------------------ music: the Rez's punk trio, the Zoo's techno, a skank in the Makhno. In the hall you hear it through the walls
  let ac = null, bus = null, low = null, gain = null, fuzz = null, nBuf = null, step = 0, nextT = 0, style = "";
  const TEMPO = { rez: 172, zoo: 128, makhno: 92, hall: 128 }, VOL = { rez: 0.5, zoo: 0.55, makhno: 0.4, hall: 0.4 }, CUT = { rez: 14000, zoo: 14000, makhno: 9000, hall: 260 };
  function wire() {
    const io = G.audioIO(); if (!io || !io.ac) return false;
    if (bus) return true;
    ac = io.ac; bus = ac.createGain(); low = ac.createBiquadFilter(); low.type = "lowpass"; gain = ac.createGain(); gain.gain.value = 0; bus.connect(low).connect(gain).connect(io.master);
    fuzz = ac.createWaveShaper(); const c = new Float32Array(1024); for (let i = 0; i < 1024; i++) c[i] = Math.tanh(7 * (i / 512 - 1)); fuzz.curve = c; const fl = ac.createBiquadFilter(); fl.type = "lowpass"; fl.frequency.value = 3400; const fg = ac.createGain(); fg.gain.value = 0.16; fuzz.connect(fl).connect(fg).connect(bus);
    nBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = nBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return true;
  }
  function note(t, f, dur, v, type = "square", f1 = f, out = bus) { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f1 !== f) o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.6); g.gain.setValueAtTime(v, t); g.gain.setTargetAtTime(0.0001, t + dur * 0.6, dur * 0.18); o.connect(g).connect(out); o.start(t); o.stop(t + dur * 1.3); }
  function hiss(t, dur, v, f, type = "highpass") { const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = nBuf; b.type = type; b.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0005, t + dur); s.connect(b).connect(g).connect(bus); s.start(t, Math.random() * 0.5); s.stop(t + dur); }
  const kick = (t, v = 0.9) => note(t, 150, 0.22, v, "sine", 42), snare = (t, v = 0.45) => { hiss(t, 0.16, v, 1600); note(t, 210, 0.1, v * 0.5, "triangle", 120); };
  const N = n => 55 * 2 ** (n / 12);
  function play(s, k, t, q) {                    // one sixteenth
    const b = k % 16, bar = (k / 16) | 0;
    if (s === "rez") {
      if (b % 8 === 0 || b === 6 || b === 10) kick(t); if (b % 8 === 4) snare(t, 0.55); if (b % 2 === 0) hiss(t, 0.06, 0.16, 7000);
      if (b % 2 === 0) { const n = [0, 0, 8, 3, 0, 0, 10, 8][bar % 8] + (b > 11 && bar % 4 === 3 ? 2 : 0); for (const i of [12, 19, 24]) note(t, N(n + i), q * 1.9, 0.28, "sawtooth", N(n + i), fuzz); note(t, N(n), q * 1.7, 0.3, "sawtooth"); }
    } else if (s === "makhno") {
      if (b === 8) { kick(t, 0.8); snare(t, 0.3); } if (b % 4 === 2) hiss(t, 0.05, 0.1, 8000);
      const n = [0, 0, 5, 7][bar % 4]; if (b === 4 || b === 12) for (const i of [24, 27 + (n ? 1 : 0), 31]) note(t, N(n + i), 0.1, 0.09, "square");
      const w = { 0: 0, 3: 0, 6: 7, 10: 3, 13: 5 }[b]; if (w !== undefined) note(t, N(n + w), 0.26, 0.42, "triangle");
    } else {
      if (b % 4 === 0) kick(t, 1); if (b % 4 === 2) hiss(t, 0.09, 0.2, 8000); if (b % 8 === 4) hiss(t, 0.12, 0.2, 1800, "bandpass");
      if (b % 4 !== 0) note(t, N([0, 0, 3, -2][(bar / 4 | 0) % 4]), q * 0.8, 0.3, "sawtooth"); const a = [0, 7, 12, 3, 10, 7, 15, 12][(k * 3) % 8]; if ((k * 5) % 7 < 3) note(t, N(24 + a), 0.09, 0.07, "square");
    }
  }
  const clock = () => ac ? ac.currentTime : performance.now() / 1000;
  function music(room) {
    if (!wire()) return;
    if (room !== style) { style = room; step = 0; nextT = ac.currentTime + 0.08; gain.gain.cancelScheduledValues(ac.currentTime); gain.gain.setTargetAtTime(room ? VOL[room] : 0, ac.currentTime, 0.15); if (room) low.frequency.setTargetAtTime(CUT[room], ac.currentTime, 0.1); }
    if (!room) return;
    const q = 60 / TEMPO[room] / 4; if (nextT < ac.currentTime - 0.3) nextT = ac.currentTime + 0.05;
    while (nextT < ac.currentTime + 0.2) { play(room === "hall" ? "zoo" : room, step++, nextT, q); nextT += q; }
  }

  // ------------------------------------------------------------ in, out, walking
  const BARS = [{ r: "makhno", box: [2.7, -0.6, 3.75, 3.7] }, { r: "zoo", box: [22, -5.95, 37.3, -4.9] }, { r: "rez", box: [20, 4.9, 31.2, 5.9] }];
  let inside = null, y = 0, at = "", hidden = false, beerT = 0, seen = new Set(), greet = 0, lookT = 0;
  function feet(u, v, from) { let best = null; for (const f of floors) if (u >= f[0] && u <= f[2] && v >= f[1] && v <= f[3]) { const h = f[4](u, v); if (h <= from + 0.42 && (best === null || h > best)) best = h; } return best; }
  function ok(x, z) { const [u, v] = UV(x, z), h = feet(u, v, y); return h !== null && h > y - 1.3 && !hits(u, v, h, R); }
  function roomAt(u, v, h) { if (inside === "rez") return "rez"; if (h > F1 - 0.3) { if (u >= 18.5) return "zoo"; if (u < 5.85 || v > 3.9) return "makhno"; } return "hall"; }
  function shell(on) { G.hideBlocks(on ? b => b === block : null); }
  function enter(D) {
    inside = D.id; root.visible = true; front.visible = false; shell(true); hall.group.visible = mk.group.visible = zoo.group.visible = inside === "place"; rez.group.visible = inside === "rez";
    [pl.x, pl.z] = W2(...D.in); y = 0; pl.y = F0 + EYE; at = ""; seen = new Set(); G.onEnter(D.id === "place" ? Math.atan2(-CA, -SA) : Math.atan2(SA, -CA)); G.flash(0x000000, 1);
    G.noise(0.3, 300, 90, 1, 0.5, "lowpass"); G.banner(D.title, D.sub, 3000, "rocket"); greet = 3.2; tickLights(performance.now()); G.dirty();
  }
  function leave(quiet) {
    if (!inside) return; const D = DOORS.find(d => d.id === inside);
    inside = null; root.visible = false; front.visible = true; shell(false); music(""); pl.x = D.ox; pl.z = D.oz; D.away = false; G.onExit(Math.atan2(D.nx, -D.nz));
    if (!quiet) { G.flash(0x000000, 1); G.noise(0.3, 300, 90, 1, 0.5, "lowpass"); } G.dirty();
  }
  const M = new THREE.Matrix4(), Qn = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), Sv = new THREE.Vector3(), Pv = new THREE.Vector3();
  const hue = (h, l = 0.6) => tC.setHSL(((h % 1) + 1) % 1, 0.95, l).getHex();
  function tickLights(now) {
    const t = now / 1000, bp = clock() * TEMPO.zoo / 60, pulse = Math.max(0, 1 - (bp % 1) * 2.2);
    vjU.t.value = t; vjU.beat.value = pulse; vjU.look.value = Math.floor(t / 9) % 3;
    zoo.move.forEach((L, k) => { L.at(L.u + Math.sin(t * 0.9 + k * 2) * 3, L.y, L.v + Math.cos(t * 0.7 + k) * 3).set(L.s * (0.7 + 0.6 * pulse), hue(0.62 + 0.25 * Math.sin(t * 0.35 + k * 1.3))); });
    const rb = clock() * TEMPO.rez / 60, hit = Math.max(0, 1 - (rb % 2) * 1.1);
    rez.stage.forEach((L, k) => L.set(L.s * (0.75 + 0.45 * hit), [[0xffb040, 0xff5a2a, 0x4a8aff], [0xff3a2a, 0xff3a6a, 0xffc040], [0x5a9aff, 0x6affc0, 0xff5a9a]][Math.floor(t / 7) % 3][k])); rez.wash.set(2 + 0.9 * hit);
    mk.stage.forEach((L, k) => L.set(L.s * (0.8 + 0.25 * Math.sin(t * 3 + k * 2))));
    const day = clamp((G.sunHeight() + 4) / 12, 0.06, 1); mk.sun.set(1.1 * day); mk.sun2.set(day);
    for (const b of beams) { if (!b.r.group.visible) continue; b.m.rotation.set(Math.sin(t * 0.9 + b.ph) * b.swing, 0, b.tilt + Math.sin(t * 0.7 + b.ph * 2) * b.swing * 0.6); b.m.material.opacity = b.op * (0.55 + 0.45 * (b.r === zoo ? pulse : b.r === rez ? hit : 0.6)); }
  }
  function people(now, pu, pv) {
    const T = clock();
    for (const c of crowds) {
      if (!c.r.group.visible) continue;
      c.ps.forEach((p, k) => {
        const du = p.hu - pu, dv = p.hv - pv, d = Math.hypot(du, dv), want = d < 1.25 && Math.abs(p.y - y) < 1.5 ? (1.25 - d) / Math.max(d, 0.05) : 0;     // they let you through
        p.pu += (du * want - p.pu) * 0.2; p.pv += (dv * want - p.pv) * 0.2;
        const w = T * c.bpm / 60 * Math.PI + (p.ph > 4.5 ? Math.PI / 2 : 0) + p.ph * 0.06, hop = Math.abs(Math.sin(w)) * c.jump * (0.5 + 0.5 * Math.sin(p.ph * 7) ** 2);
        Pv.set(-(p.hu + p.pu), p.y + hop, p.hv + p.pv); Qn.setFromAxisAngle(UP, p.a + Math.sin(w * 0.5 + p.ph) * 0.12); Sv.setScalar(p.s); c.m.setMatrixAt(k, M.compose(Pv, Qn, Sv));
      });
      c.m.instanceMatrix.needsUpdate = true;
    }
    for (const a of actors) { if (!a.r.group.visible) continue; const w = T * (a.bpm || 40) / 60 * Math.PI + a.ph; a.m.position.y = a.y + Math.abs(Math.sin(w)) * (a.jump ?? 0.012); a.m.rotation.y = a.a + Math.sin(w * 0.25) * 0.15; }
  }
  const NAMES = { zoo: ["LE ZOO", "CLUB · MUSIQUES ELECTRONIQUES ET VJING"], makhno: ["MOLOKO / LA MAKHNO", "BAR ET CONCERTS · 1ER ETAGE"], hall: null, rez: null };
  function update(dt, now) {
    if (G.past()) { hide(); return; }
    if (hidden) { hidden = false; front.visible = !inside; }
    const live = G.mode() === "play" && dt > 0;
    if (!inside) {
      for (const D of DOORS) {
        const d = Math.hypot(D.x - pl.x, D.z - pl.z); if (d > 1.7) D.away = true;
        if (live && D.away && d < 0.9 && !G.busy()) { enter(D); return; }
        if (live && d < 12 && !D.said) { D.said = true; G.pop(D.id === "place" ? "L'USINE: POUSSEZ LA PORTE" : "LE REZ: POUSSEZ LA PORTE", "small"); } if (d > 40) D.said = false;
      }
      return;
    }
    const [u, v] = UV(pl.x, pl.z), h = feet(u, v, y); if (h !== null) y = h;
    if (live) pl.y += (F0 + y + EYE - pl.y) * Math.min(1, dt * 14);
    const r = roomAt(u, v, y); greet -= dt; beerT -= dt;
    if (r !== at) { at = r; if (NAMES[r] && !seen.has(r) && greet < 2) { seen.add(r); G.banner(...NAMES[r], 2600, "rocket"); } }
    music(G.mode() === "play" ? r : "");
    tickLights(now); people(now, u, v); for (const f of fans) f.rotation.y = now / 700;
    if (!live) return;
    for (const b of BARS) if (b.r === r && u > b.box[0] && u < b.box[2] && v > b.box[1] && v < b.box[3] && beerT <= 0) { beerT = 20; G.beer(); }
    if (inside === "place" ? (u < 0.78 && Math.abs(v) < 0.95 && y < 1) : v < -HV + 0.42 && Math.abs(u - 16.5) < 0.9) leave();
  }
  function hide() { if (hidden) return; if (inside) leave(true); hidden = true; root.visible = front.visible = false; }

  return {
    update, ok, hide, get inside() { return !!inside; }, get active() { return !!inside; },
    reset() { leave(true); DOORS.forEach(d => { d.said = false; }); beerT = 0; },
    places: [["L'USINE", DOORS[0].x, DOORS[0].z, "#e8432e"]],
    dots(dot) { for (const D of DOORS) if (Math.hypot(D.x - pl.x, D.z - pl.z) < 200) dot(D.x, D.z, "#e8432e", 3); },
    debug: { DOORS, UV, W2, F0, rooms, solids, floors, crowds, enter: id => enter(DOORS.find(d => d.id === id)), leave, at: () => ({ inside, room: at, y, uv: UV(pl.x, pl.z) }), feet, hits,
      put(u, v, h) { y = h; [pl.x, pl.z] = W2(u, v); const f = feet(u, v, h); if (f !== null) y = f; pl.y = F0 + y + EYE; }, step(du, dv) { const [u, v] = UV(pl.x, pl.z), [x, z] = W2(u + du, v + dv); if (!ok(x, z)) return false; pl.x = x; pl.z = z; y = feet(u + du, v + dv, y); return true; } },
    dispose() { if (inside) { shell(false); inside = null; } music(""); try { bus?.disconnect(); gain?.disconnect(); } catch { /* gone */ } scene.remove(root, front); for (const c of crowds) c.m.dispose(); for (const a of [geos, mats, texs]) for (const o of a) o.dispose(); },
  };
}
