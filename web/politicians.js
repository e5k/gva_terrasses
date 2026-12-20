// Place des Nations, in the street shooter (shooter.js): a handful of fictional politicians stroll round the Broken
// Chair. Now and then one lets one go, turns round to sniff it and is delighted. They have diplomatic immunity:
// bullets bounce off ("IMMUNITE DIPLOMATIQUE!"), but walk right up to one and fire, and you slap them.
// No real person: generic delegates in suits, men and women, Black, white and Asian, made of boxes like the villains.
//
// Each politician is a small rig of meshes (body, head, two arms, two legs) built once from boxes; shooter.js passes
// its helpers in G and calls update() every frame.

const MAX_D = 320;                       // further than this from the chair: nothing moves, nothing is drawn
const ROAM = 38;                         // m round the chair
const SKIN = { dark: [0x6b4423, 0x553519], white: [0xf1c9a5, 0xd9a982], asian: [0xe8c08f, 0xcfa36f] };
const HAIR = { black: 0x1a1410, brown: 0x5a3a22, blond: 0xd9b56a, grey: 0xb8b8b8, auburn: 0x8a3b1f };
// who walks on the square: sex, skin, hair (colour, style), suit, tie / blouse, skirt?, glasses?, briefcase?
export const ROSTER = [
  { f: 0, skin: "white", hair: ["grey", "short"], suit: 0x1f2c4a, tie: 0xc23a22, case: 1 },
  { f: 1, skin: "dark", hair: ["black", "puff"], suit: 0xb0302a, tie: 0xf4f1e8, skirt: 1, pearls: 1 },
  { f: 0, skin: "asian", hair: ["black", "short"], suit: 0x33363b, tie: 0x2f5fb0, glasses: 1 },
  { f: 1, skin: "white", hair: ["blond", "bob"], suit: 0x1f5a5a, tie: 0xf2e6c8 },
  { f: 0, skin: "dark", hair: ["black", "bald"], suit: 0x6d737a, tie: 0xd9a93a },
  { f: 1, skin: "asian", hair: ["black", "bun"], suit: 0x6e1f2b, tie: 0xf4f1e8, skirt: 1, glasses: 1 },
  { f: 0, skin: "white", hair: ["brown", "short"], suit: 0xb7a586, tie: 0x2f8a52 },
  { f: 1, skin: "dark", hair: ["black", "bob"], suit: 0x1f2c4a, tie: 0xe8c23a, case: 1, pearls: 1 },
];
const FARTS = ["PROUT!", "PRRRT!", "POUET!", "FRRRT!", "PFFFT..."];
const DELIGHT = ["MMMH!", "QUEL BOUQUET!", "GRAND CRU!", "EXQUIS!", "DIVIN!", "MILLESIME 2026!", "QUEL CONSENSUS!", "AH... LA DIPLOMATIE!"];
const OUTRAGE = ["INCIDENT DIPLOMATIQUE!", "SCANDALE!", "J'EN APPELLE A L'ONU!", "VOUS SEREZ SANCTIONNE!", "MOTION DE CENSURE!",
  "AIE! MON BRUSHING!", "JE SAISIS LE CONSEIL DE SECURITE!", "IMMUNITE BAFOUEE!"];

const W = 0xf4f1e8, K = 0x15181a, GOLD = 0xd9a93a, SHOE = 0x1c1a18, LEATHER = 0x5a3a22;
// a politician's boxes (shared with tomatoes.js). Extra options: sash (two colours, over the right shoulder),
// chain (a gold chain of office), cape (two colours, the usher's mantle)
// models (front = +z, feet at y 0)
export function polParts(THREE, R) {
  const [sk, skD] = SKIN[R.skin], hair = HAIR[R.hair[0]], suit = R.suit, dark = new THREE.Color(suit).multiplyScalar(0.7).getHex();
  const trousers = R.f && R.skirt ? suit : dark;
  const body = [
    [-0.24, 0.88, -0.13, 0.24, 1.44, 0.13, suit],                                  // jacket
    [-0.07, 1.2, 0.13, 0.07, 1.44, 0.136, R.f ? R.tie : W],                        // shirt / blouse in the V
    [-0.11, 1.17, 0.13, -0.07, 1.43, 0.142, dark], [0.07, 1.17, 0.13, 0.11, 1.43, 0.142, dark],   // lapels
    [-0.015, 1.02, 0.13, 0.015, 1.05, 0.142, K], [-0.015, 0.93, 0.13, 0.015, 0.96, 0.142, K],     // buttons
    [-0.18, 1.33, 0.13, -0.14, 1.37, 0.145, GOLD],                                  // lapel pin
    [-0.06, 1.42, -0.06, 0.06, 1.49, 0.06, sk],                                    // neck
    [-0.22, 0.84, -0.12, 0.22, 0.9, 0.12, trousers],
  ];
  if (!R.f) body.push([-0.028, 0.98, 0.136, 0.028, 1.42, 0.15, R.tie], [-0.04, 1.36, 0.136, 0.04, 1.42, 0.152, R.tie],
    [0.12, 1.3, 0.13, 0.18, 1.33, 0.142, W]);                                       // tie, knot, pocket square
  if (R.pearls) for (let k = 0; k < 5; k++) body.push([-0.07 + k * 0.03, 1.375 - Math.abs(k - 2) * 0.012, 0.136, -0.055 + k * 0.03, 1.39 - Math.abs(k - 2) * 0.012, 0.15, W]);
  if (R.skirt) body.push([-0.23, 0.52, -0.13, 0.23, 0.9, 0.13, suit]);
  if (R.sash) for (let k = 0; k < 9; k++) {            // a diagonal sash, right shoulder to left hip, front and back
    const y = 1.4 - k * 0.06, x = 0.2 - k * 0.05, c = R.sash[k % 2 ? 1 : 0];
    body.push([x - 0.05, y - 0.06, 0.13, x + 0.05, y, 0.148, c], [x - 0.05, y - 0.06, -0.148, x + 0.05, y, -0.13, c]);
  }
  if (R.chain) for (let k = 0; k < 7; k++) {           // chain of office with a medal
    const x = -0.15 + k * 0.05, y = 1.4 - (3 - Math.abs(k - 3)) * 0.045;
    body.push([x - 0.02, y - 0.02, 0.13, x + 0.02, y + 0.02, 0.152, GOLD]);
    if (k === 3) body.push([-0.04, y - 0.1, 0.13, 0.04, y - 0.02, 0.156, GOLD], [-0.025, y - 0.085, 0.156, 0.025, y - 0.035, 0.16, 0xc23a22]);
  }
  if (R.cape) body.push([-0.27, 0.62, -0.17, 0.27, 1.46, -0.13, R.cape[0]], [-0.28, 1.3, -0.16, 0.28, 1.47, 0.15, R.cape[0]],
    [-0.272, 0.615, -0.178, 0, 1.465, -0.165, R.cape[1]], [-0.285, 1.295, -0.165, 0, 1.475, 0.155, R.cape[1]]);   // red-and-yellow mantle
  const y0 = 0;                                                                    // head: pivot at the neck (y 1.47)
  const head = [
    [-0.14, y0, -0.14, 0.14, 0.3, 0.14, sk],
    [-0.09, 0.15, 0.14, -0.04, 0.19, 0.152, K], [0.04, 0.15, 0.14, 0.09, 0.19, 0.152, K],        // eyes
    [-0.1, 0.205, 0.14, -0.03, 0.22, 0.15, R.hair[1] === "bald" ? skD : hair], [0.03, 0.205, 0.14, 0.1, 0.22, 0.15, R.hair[1] === "bald" ? skD : hair],
    [-0.022, 0.09, 0.14, 0.022, 0.15, 0.175, skD],                                  // nose
    [-0.05, 0.045, 0.14, 0.05, 0.065, 0.15, R.f ? 0xa8323a : skD],                   // mouth
    [-0.152, 0.12, -0.03, -0.14, 0.17, 0.03, skD], [0.14, 0.12, -0.03, 0.152, 0.17, 0.03, skD],   // ears
  ];
  if (R.glasses) head.push([-0.11, 0.14, 0.152, -0.02, 0.2, 0.158, K], [0.02, 0.14, 0.152, 0.11, 0.2, 0.158, K], [-0.02, 0.17, 0.152, 0.02, 0.18, 0.158, K],
    [-0.1, 0.15, 0.158, -0.03, 0.19, 0.16, 0x9fd0e0], [0.03, 0.15, 0.158, 0.1, 0.19, 0.16, 0x9fd0e0]);
  const st = R.hair[1];
  if (st === "short") head.push([-0.148, 0.24, -0.148, 0.148, 0.32, 0.148, hair], [-0.148, 0.1, -0.148, 0.148, 0.3, -0.11, hair],
    [-0.152, 0.14, -0.12, -0.14, 0.3, 0.06, hair], [0.14, 0.14, -0.12, 0.152, 0.3, 0.06, hair], [-0.148, 0.26, 0.11, 0.05, 0.31, 0.155, hair]);
  if (st === "bald") head.push([-0.15, 0.08, -0.152, 0.15, 0.2, -0.11, hair], [-0.152, 0.1, -0.12, -0.14, 0.2, 0.0, hair], [0.14, 0.1, -0.12, 0.152, 0.2, 0.0, hair]);
  if (st === "bob") head.push([-0.16, 0.24, -0.16, 0.16, 0.33, 0.16, hair], [-0.16, 0.0, -0.16, 0.16, 0.3, -0.1, hair],
    [-0.17, 0.0, -0.13, -0.14, 0.3, 0.1, hair], [0.14, 0.0, -0.13, 0.17, 0.3, 0.1, hair], [-0.15, 0.22, 0.12, 0.15, 0.3, 0.16, hair]);
  if (st === "bun") head.push([-0.15, 0.22, -0.15, 0.15, 0.32, 0.15, hair], [-0.15, 0.1, -0.15, 0.15, 0.3, -0.11, hair],
    [-0.152, 0.16, -0.12, -0.14, 0.3, 0.08, hair], [0.14, 0.16, -0.12, 0.152, 0.3, 0.08, hair], [-0.07, 0.22, -0.25, 0.07, 0.36, -0.14, hair]);
  if (st === "puff") head.push([-0.19, 0.18, -0.2, 0.19, 0.44, 0.15, hair], [-0.2, 0.08, -0.2, -0.14, 0.3, 0.06, hair], [0.14, 0.08, -0.2, 0.2, 0.3, 0.06, hair]);
  // arms: pivot at the shoulder, hanging down -y
  const arm = side => {
    const a = [[-0.065, -0.5, -0.065, 0.065, 0.03, 0.065, suit], [-0.06, -0.53, -0.06, 0.06, -0.49, 0.06, W], [-0.05, -0.63, -0.05, 0.05, -0.52, 0.06, sk]];
    if (side > 0 && R.case) a.push([-0.012, -0.68, -0.05, 0.012, -0.62, 0.05, K], [-0.05, -0.96, -0.2, 0.05, -0.68, 0.2, LEATHER], [-0.052, -0.73, -0.04, 0.052, -0.7, 0.04, GOLD]);
    return a;
  };
  const leg = R.skirt
    ? [[-0.07, -0.88, -0.07, 0.07, -0.3, 0.07, sk], [-0.08, -0.9, -0.08, 0.08, -0.82, 0.16, SHOE], [-0.03, -0.9, -0.07, 0.03, -0.84, -0.03, SHOE]]
    : [[-0.095, -0.82, -0.095, 0.095, 0.02, 0.095, trousers], [-0.1, -0.9, -0.1, 0.1, -0.82, 0.18, SHOE]];
  return { body, head, armL: arm(-1), armR: arm(1), leg };
}

export function makePoliticians(G) {
  const { THREE, scene, vox, toon, rnd, clamp, pl, NAT } = G;
  if (!NAT) return { update() {}, trySlap: () => false, shotAt: () => false, dots() {}, reset() {}, dispose() {}, debug: {} };
  const [cx, cz] = NAT.chair;
  const parts = R => polParts(THREE, R);

  const mat = toon(), hitMat = toon({ emissive: 0xc23a22 }), geos = [];
  const mk = list => { const g = vox(list); geos.push(g); return g; };
  const pols = [];
  const free = (x, z, r = 0.32) => G.free(x, z) && G.free(x + r, z) && G.free(x - r, z) && G.free(x, z + r) && G.free(x, z - r);
  const walkLine = (ax, az, bx, bz) => { const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.7); for (let k = 1; k <= n; k++) if (!free(ax + (bx - ax) * k / n, az + (bz - az) * k / n)) return false; return true; };
  function spot(x0, z0, rad, tries = 60) {
    for (let k = 0; k < tries; k++) {
      const a = rnd(0, Math.PI * 2), d = rad * Math.sqrt(Math.random()), x = x0 + Math.sin(a) * d, z = z0 + Math.cos(a) * d;
      if (Math.hypot(x - cx, z - cz) < ROAM && Math.hypot(x - cx, z - cz) > 3.2 && free(x, z)) return [x, z];
    }
    return null;
  }
  const n = G.touch ? 6 : ROSTER.length;
  for (let i = 0; i < n; i++) {
    const R = ROSTER[i], P = parts(R), root = new THREE.Group(), s = R.f ? 0.95 : 1;
    const m = (g, x, y, z) => { const o = new THREE.Mesh(g, mat); o.position.set(x, y, z); o.castShadow = true; root.add(o); return o; };
    const body = m(mk(P.body), 0, 0, 0), head = m(mk(P.head), 0, 1.47, 0);
    const armL = m(mk(P.armL), -0.31, 1.41, 0), armR = m(mk(P.armR), 0.31, 1.41, 0);
    const lg = mk(P.leg), legL = m(lg, -0.11, 0.9, 0), legR = m(lg, 0.11, 0.9, 0);
    root.scale.setScalar(s); scene.add(root);
    const [x, z] = spot(cx, cz, ROAM) || [cx + 5, cz + 5];
    pols.push({ R, root, body, head, armL, armR, legL, legR, meshes: [body, head, armL, armR, legL, legR], x, z, y: G.surfaceAt(x, z), yaw: rnd(0, 6.3),
      state: "walk", t: 0, tx: x, tz: z, speed: rnd(0.9, 1.3), fartT: rnd(4, 16), ph: rnd(0, 6), walk: 0, kx: 0, kz: 0, hitT: 0, turn: 0, voice: R.f ? rnd(200, 240) : rnd(105, 135) });
  }

  // ------------------------------------------------------------ sound
  const fx = () => G.audioIO();
  const panOf = (x, z) => { const y = G.yaw(), rx = Math.cos(y), rz = Math.sin(y); return clamp(((x - pl.x) * rx + (z - pl.z) * rz) / Math.max(4, Math.hypot(x - pl.x, z - pl.z)), -1, 1); };
  const volOf = p => clamp(9 / Math.max(1, Math.hypot(p.x - pl.x, p.z - pl.z)), 0, 1);
  function out(ac, master, pan, at, dur, peak) {
    const g = ac.createGain(), pn = ac.createStereoPanner(); pn.pan.value = pan;
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(peak, at + 0.03);
    g.gain.setValueAtTime(peak, at + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    g.connect(pn).connect(master); return g;
  }
  function fart(p) {                      // a low buzzing reed with a fluttering pitch, plus a little air
    const A = fx(), vol = volOf(p); if (!A || vol < 0.04) return;
    const { ac, master } = A, t = ac.currentTime, dur = rnd(0.45, 1.1), f0 = rnd(65, 110), pan = panOf(p.x, p.z);
    const g = out(ac, master, pan, t, dur, 0.5 * vol), lp = ac.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = rnd(380, 650); lp.Q.value = 3; lp.connect(g);
    const o = ac.createOscillator(); o.type = "sawtooth";
    o.frequency.setValueAtTime(f0 * 1.25, t); o.frequency.exponentialRampToValueAtTime(f0, t + 0.12); o.frequency.exponentialRampToValueAtTime(f0 * rnd(0.6, 0.85), t + dur);
    const lfo = ac.createOscillator(), lg = ac.createGain(); lfo.type = "square"; lfo.frequency.value = rnd(18, 34); lg.gain.value = f0 * 0.35; lfo.connect(lg).connect(o.frequency);
    const am = ac.createGain(), alfo = ac.createOscillator(), ag = ac.createGain(); am.gain.value = 0.6; alfo.frequency.value = rnd(7, 13); ag.gain.value = 0.4; alfo.connect(ag).connect(am.gain);
    o.connect(am).connect(lp);
    for (const x of [o, lfo, alfo]) { x.start(t); x.stop(t + dur + 0.05); }
    G.noise(dur * 0.8, 500, 200, 0.7, 0.12 * vol, "lowpass", pan);
  }
  function sniff(p) {                     // three short sniffs, a little higher each time
    const A = fx(), vol = volOf(p); if (!A || vol < 0.04) return;
    for (let k = 0; k < 3; k++) G.noise(0.13, 3200 + k * 700, 5200 + k * 600, 1.2, (0.18 + 0.06 * k) * vol, "bandpass", panOf(p.x, p.z), k * 0.2);
  }
  // a voice: a sawtooth through two formant filters, gliding between vowels
  function voice(p, segs, gain = 0.32) {
    const A = fx(), vol = volOf(p); if (!A || vol < 0.04) return;
    const { ac, master } = A, t = ac.currentTime, dur = segs.reduce((s, q) => s + q.d, 0), pan = panOf(p.x, p.z);
    const g = out(ac, master, pan, t, dur, gain * vol), o = ac.createOscillator(); o.type = "sawtooth";
    const vib = ac.createOscillator(), vg = ac.createGain(); vib.frequency.value = 5.5; vg.gain.value = p.voice * 0.03; vib.connect(vg).connect(o.frequency);
    const f1 = ac.createBiquadFilter(), f2 = ac.createBiquadFilter(), m2 = ac.createGain(); f1.type = f2.type = "bandpass"; f1.Q.value = 5; f2.Q.value = 8; m2.gain.value = 0.5;
    o.connect(f1).connect(g); o.connect(f2).connect(m2).connect(g);
    let at = t; o.frequency.setValueAtTime(p.voice * segs[0].p, t); f1.frequency.setValueAtTime(segs[0].f1, t); f2.frequency.setValueAtTime(segs[0].f2, t);
    for (const q of segs) {
      at += q.d;
      o.frequency.linearRampToValueAtTime(p.voice * q.p, at);
      f1.frequency.linearRampToValueAtTime(q.f1, at); f2.frequency.linearRampToValueAtTime(q.f2, at);
    }
    for (const x of [o, vib]) { x.start(t); x.stop(t + dur + 0.05); }
  }
  const mmmAah = p => voice(p, [{ d: 0.5, p: 1, f1: 250, f2: 600 }, { d: 0.12, p: 1.15, f1: 300, f2: 900 },     // mmmmh...
    { d: 0.25, p: 1.55, f1: p.R.f ? 950 : 800, f2: p.R.f ? 1450 : 1200 }, { d: 0.45, p: 1.15, f1: p.R.f ? 900 : 760, f2: p.R.f ? 1350 : 1150 }]);   // ...AAAH
  const ouch = p => voice(p, [{ d: 0.06, p: 1.4, f1: 700, f2: 1100 }, { d: 0.18, p: 2.0, f1: 650, f2: 1050 }, { d: 0.25, p: 1.6, f1: 450, f2: 900 }], 0.4);
  function slapSound(pan) {
    G.noise(0.06, 2600, 1600, 0.8, 0.9, "highpass", pan); G.noise(0.05, 3500, 3000, 3, 0.5, "bandpass", pan);
    G.tone(170, 0.08, 0.25, "sine", 0, pan, 90);
  }

  // ------------------------------------------------------------ behaviour
  const near = p => Math.hypot(p.x - pl.x, p.z - pl.z);
  const inView = p => { const y = G.yaw(), d = near(p) || 1; return ((p.x - pl.x) * Math.sin(y) - (p.z - pl.z) * Math.cos(y)) / d > 0.3; };
  const say = (p, text, cls = "") => { if (near(p) < 22 && inView(p)) G.pop(text, cls); };
  let greeted = false, immT = 0;
  function newTarget(p) {
    for (let k = 0; k < 12; k++) {
      const s = spot(Math.random() < 0.6 ? p.x : cx, Math.random() < 0.6 ? p.z : cz, 25, 10);
      if (s && Math.hypot(s[0] - p.x, s[1] - p.z) > 4 && walkLine(p.x, p.z, s[0], s[1])) { p.tx = s[0]; p.tz = s[1]; return; }
    }
    p.state = "idle"; p.t = rnd(1, 3);
  }
  function setState(p, s, t) { p.state = s; p.t = t; p.t0 = t; }
  function step(p, dt) {
    p.hitT -= dt; p.t -= dt;
    // knock-back after a slap
    if (Math.abs(p.kx) + Math.abs(p.kz) > 0.01) {
      const nx = p.x + p.kx * dt, nz = p.z + p.kz * dt;
      if (free(nx, nz)) { p.x = nx; p.z = nz; } else { p.kx = p.kz = 0; }
      const k = Math.max(0, 1 - 4 * dt); p.kx *= k; p.kz *= k;
    }
    let moving = 0;
    if (p.state === "walk" || p.state === "huff") {
      const dx = p.tx - p.x, dz = p.tz - p.z, d = Math.hypot(dx, dz);
      if (d < 0.4) { if (p.state === "huff") p.speed = p.speed0; setState(p, "idle", rnd(0.8, 4)); }
      else {
        const v = (p.state === "huff" ? 2.6 : p.speed);
        let mx = dx / d, mz = dz / d;
        const dp = near(p);                              // step round you
        if (dp < 1.3) { const ax = (p.x - pl.x) / (dp || 1), az = (p.z - pl.z) / (dp || 1); mx += ax * 1.2; mz += az * 1.2; const L = Math.hypot(mx, mz) || 1; mx /= L; mz /= L; }
        for (const o of pols) if (o !== p) { const ax = p.x - o.x, az = p.z - o.z, L = Math.hypot(ax, az); if (L < 0.9 && L > 1e-3) { mx += ax / L * 0.8; mz += az / L * 0.8; } }
        const L = Math.hypot(mx, mz) || 1, nx = p.x + mx / L * v * dt, nz = p.z + mz / L * v * dt;
        if (free(nx, nz)) { p.x = nx; p.z = nz; moving = v; } else newTarget(p);
        let dy = Math.atan2(mx, mz) - p.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); p.yaw += dy * Math.min(1, dt * 6);
      }
    } else if (p.state === "idle") {
      if (p.t <= 0) { p.state = "walk"; newTarget(p); }
    } else if (p.state === "fart") {                      // bent forward, one knee up: here it comes
      if (p.t < p.t0 - 0.25 && !p.farted) {
        p.farted = true; fart(p); say(p, FARTS[(Math.random() * FARTS.length) | 0], "small");
        const bx = p.x - Math.sin(p.yaw) * 0.3, bz = p.z - Math.cos(p.yaw) * 0.3;
        for (let k = 0; k < 26; k++) G.emit(bx + rnd(-0.1, 0.1), p.y + 0.85, bz + rnd(-0.1, 0.1), -Math.sin(p.yaw) * rnd(0.3, 1.1) + rnd(-0.4, 0.4), rnd(0.1, 0.6), -Math.cos(p.yaw) * rnd(0.3, 1.1) + rnd(-0.4, 0.4), k % 3 ? 0x9bb24a : 0xc8c070, rnd(1.2, 2.2), -0.15, false);
        p.cloud = [bx - Math.sin(p.yaw) * 0.5, bz - Math.cos(p.yaw) * 0.5];
      }
      if (p.t <= 0) { setState(p, "sniff", 1.7); p.turn = p.yaw + Math.PI; }
    } else if (p.state === "sniff") {                     // turns round into the cloud, nose first, wafting it in
      let dy = p.turn - p.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); p.yaw += dy * Math.min(1, dt * 7);
      if (!p.sniffed && p.t < p.t0 - 0.35) { p.sniffed = true; sniff(p); }
      if (p.t <= 0) { setState(p, "delight", 1.5); mmmAah(p); say(p, DELIGHT[(Math.random() * DELIGHT.length) | 0], "kwak");
        for (let k = 0; k < 8; k++) G.emit(p.x + rnd(-0.3, 0.3), p.y + 1.9, p.z + rnd(-0.3, 0.3), rnd(-0.3, 0.3), rnd(0.4, 0.9), rnd(-0.3, 0.3), k % 2 ? 0xedb957 : 0xf2a0b8, 1.2, -0.2, false); }
    } else if (p.state === "delight") {
      if (p.t <= 0) { p.state = "walk"; newTarget(p); }
    } else if (p.state === "slapped") {
      if (p.t <= 0) {                                      // walks off in a huff, away from you
        p.state = "huff"; p.speed0 = p.speed; const a = Math.atan2(p.x - pl.x, p.z - pl.z), s = spot(p.x + Math.sin(a) * 12, p.z + Math.cos(a) * 12, 6, 20);
        if (s && walkLine(p.x, p.z, s[0], s[1])) { p.tx = s[0]; p.tz = s[1]; } else newTarget(p);
      }
    }
    if ((p.state === "walk" || p.state === "idle") && (p.fartT -= dt) <= 0) {
      p.fartT = rnd(7, 20); p.farted = p.sniffed = false; setState(p, "fart", 0.9);
    }
    p.walk = moving; p.y += (G.surfaceAt(p.x, p.z) - p.y) * Math.min(1, dt * 10);
  }

  // ------------------------------------------------------------ pose
  function pose(p, now) {
    const { root, head, armL, armR, legL, legR } = p;
    root.position.set(p.x, p.y, p.z); root.rotation.set(0, p.yaw, 0);
    const sw = Math.min(1, p.walk / 1.2), ph = now / (p.state === "huff" ? 120 : 190) + p.ph, s = Math.sin(ph);
    let lean = 0, hx = 0, hy = 0, hz = 0, aL = -s * 0.35 * sw, aR = s * 0.35 * sw, zL = 0.06, zR = -0.06, kL = s * 0.5 * sw, kR = -s * 0.5 * sw, bob = Math.abs(Math.cos(ph)) * 0.04 * sw;
    if (p.state === "idle") { hy = Math.sin(now / 900 + p.ph) * 0.5; }
    if (p.state === "fart") { const k = Math.min(1, (p.t0 - p.t) / 0.25); lean = 0.32 * k; kR = -0.55 * k; hx = -0.2 * k; aL = aR = 0.25 * k; if (p.farted) bob = Math.sin(now / 30) * 0.01; }
    if (p.state === "sniff") { lean = 0.22; hx = 0.35; aR = -1.35 + Math.sin(now / 90) * 0.25; zR = 0.5 + Math.sin(now / 90) * 0.35; hz = Math.sin(now / 160) * 0.1; }
    if (p.state === "delight") { const k = Math.min(1, (p.t0 - p.t) / 0.3); hx = -0.55 * k; aL = aR = -0.6 * k; zL = -0.35 * k; zR = 0.35 * k; lean = -0.1 * k; bob = Math.abs(Math.sin(now / 160)) * 0.05 * k; }
    if (p.state === "slapped") { const k = p.t / p.t0; hy = Math.sin((1 - k) * 18) * 0.9 * k + p.side * 0.5 * k; hz = p.side * 0.25 * k; lean = -0.15 * k; aL = aR = -0.4; zL = -0.6; zR = 0.6; }
    if (p.state === "huff") { hx = -0.25; aL = aR = s * 0.6 * sw; }
    root.position.y += bob;
    p.body.rotation.x = lean; head.rotation.set(hx + lean, hy, hz);
    head.position.set(0, 1.47 * Math.cos(lean), 1.47 * Math.sin(lean));
    armL.position.set(-0.31, 1.41 * Math.cos(lean), 1.41 * Math.sin(lean)); armR.position.set(0.31, 1.41 * Math.cos(lean), 1.41 * Math.sin(lean));
    armL.rotation.set(aL + lean, 0, zL); armR.rotation.set(aR + lean, 0, zR);
    legL.rotation.set(kL, 0, 0); legR.rotation.set(kR, 0, 0);
    const m = p.hitT > 0 ? hitMat : mat; for (const o of p.meshes) o.material = m;
  }

  // ------------------------------------------------------------ the player's side
  function trySlap() {
    const hx = Math.sin(G.yaw()), hz = -Math.cos(G.yaw());
    let best = null, bd = 1.9;
    for (const p of pols) {
      const dx = p.x - pl.x, dz = p.z - pl.z, d = Math.hypot(dx, dz);
      if (d < bd && (d < 0.5 || (dx * hx + dz * hz) / d > 0.6) && Math.abs(p.y + 1.4 - pl.y) < 1.2) { best = p; bd = d; }
    }
    if (!best) return false;
    const p = best, d = bd || 1;
    p.side = ((p.x - pl.x) * Math.cos(p.yaw) - (p.z - pl.z) * Math.sin(p.yaw)) > 0 ? 1 : -1;
    p.kx = (p.x - pl.x) / d * 5; p.kz = (p.z - pl.z) / d * 5; p.hitT = 0.25; setState(p, "slapped", 1.2);
    slapSound(panOf(p.x, p.z)); setTimeout(() => ouch(p), 90);
    for (let k = 0; k < 4; k++) G.emit(p.x + rnd(-0.2, 0.2), p.y + 1.65 * p.root.scale.y, p.z + rnd(-0.2, 0.2), rnd(-1.5, 1.5), rnd(1, 2.5), rnd(-1.5, 1.5), k % 2 ? 0xf5e9cf : 0xedb957, 0.35, 4, false);
    G.addScore(1); G.pop("+100 PAF!", "big"); setTimeout(() => G.pop(OUTRAGE[(Math.random() * OUTRAGE.length) | 0], "kwak"), 250);
    slaps++; if (slaps === 10) G.banner("ROI DE LA GIFLE!", "10 GIFLES · LA SUISSE PERD SA NEUTRALITE", 2600, "boom");
    return true;
  }
  let slaps = 0;
  // a shot that would hit one of them bounces off (and goes no further): diplomatic immunity
  function shotAt(o, d, max) {
    for (const p of pols) {
      const ex = p.x - o.x, ez = p.z - o.z, hd = Math.hypot(d.x, d.z) || 1e-6, t = (ex * d.x + ez * d.z) / (hd * hd);
      if (t < 0 || t > max) continue;
      const px = o.x + d.x * t - p.x, pz = o.z + d.z * t - p.z, y = o.y + d.y * t - p.y;
      if (px * px + pz * pz < 0.4 * 0.4 && y > 0 && y < 1.85) {
        const hx = o.x + d.x * t, hy = o.y + d.y * t, hz = o.z + d.z * t;
        for (let k = 0; k < 8; k++) G.emit(hx, hy, hz, rnd(-2, 2), rnd(0, 2.5), rnd(-2, 2), k % 2 ? 0xffffff : 0x9fd0e0, 0.35, 6, false);
        G.tone(2100, 0.12, 0.12, "triangle", 0, panOf(p.x, p.z), 3200);
        if (immT <= 0) { immT = 1.2; G.pop("IMMUNITE DIPLOMATIQUE!", "kwak"); }
        return t;
      }
    }
    return 0;
  }

  // ------------------------------------------------------------ per frame
  function update(dt, now) {
    immT -= dt;
    const dc = Math.hypot(pl.x - cx, pl.z - cz), show = dc < MAX_D;
    for (const p of pols) p.root.visible = show;
    if (!show) return;
    if (!greeted && dc < 55 && G.mode() === "play") {
      greeted = true; G.banner("PLACE DES NATIONS", "ZONE DIPLOMATIQUE · TIRS INUTILES · GIFLES TOLEREES", 3000, "rocket");
    }
    if (dt) for (const p of pols) step(p, dt);
    for (const p of pols) pose(p, now);
  }

  return {
    update, trySlap, shotAt,
    // the chair on the minimap; further than the map shows (~200 m), it waits on the map's rim in its direction
    dots(dot) {
      for (const p of pols) if (Math.hypot(p.x - pl.x, p.z - pl.z) < 190) dot(p.x, p.z, "#c9a0dc", 2.5);
      const dx = cx - pl.x, dz = cz - pl.z, d = Math.hypot(dx, dz), k = d > 180 ? 180 / d : 1;
      dot(pl.x + dx * k, pl.z + dz * k, "#e0b0ff", d > 180 ? 4 : 5);
    },
    reset() { greeted = false; slaps = 0; },
    debug: { pols, chair: [cx, cz], fart: p => { p.fartT = 0; }, slap: trySlap },
    dispose() { for (const p of pols) scene.remove(p.root); for (const g of geos) g.dispose(); },
  };
}
