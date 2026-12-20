// Bois de la Bâtie, in the street shooter (shooter.js): the animal park's residents roam the plateau round the pond:
// does, wild boars, peacocks and rabbits. They are not targets: bullets do nothing to them ("AUCUN EFFET"). Try three
// times and they have had enough of you: they all come over, knock you on your back, and fart, pee and poo on you.
// You don't lose the game, only your dignity: then you get up, smelly, with flies round your head for a while.
// Animals made of boxes like the villains. Each one is a small rig of meshes built once; shooter.js passes its helpers
// in G and calls update() every frame, dungTick() while you are on the ground.

const CENTER = [285, 2560];             // scene metres: the plateau of the Bois de la Bâtie, east of the pond
const ROAM = 80;                         // their spots lie within this of the centre
const MAX_D = 330;                       // further than this from the centre: nothing moves, nothing is drawn
const K = 0x15181a, W = 0xf4f1e8, PINK = 0xe8a0a0;
const PEE = [0xf2d43a, 0xe8c020, 0xfff07a], POO = [0x5a3a1c, 0x6b4423, 0x3e2812], GAS = [0x9ac24a, 0xb8d468, 0x7fa83a];
const STINK_S = 40;                      // seconds of flies and smell after the attack

const KINDS = {
  doe: { r: 0.55, h: 1.5, slot: 2.6, speed: [1.0, 1.4], rear: [0.55, 0.85] },
  boar: { r: 0.5, h: 1.05, slot: 2.1, speed: [1.0, 1.5], rear: [0.55, 0.55] },
  peacock: { r: 0.4, h: 1.2, slot: 2.4, speed: [0.6, 0.9], rear: [0.25, 0.5] },
  rabbit: { r: 0.32, h: 0.5, slot: 1.3, speed: [0.5, 0.5], rear: [0.18, 0.12] },
};
// who lives here, and what each one does to you
const ROSTER = [
  { kind: "doe", col: 0xa8683a, acts: ["pee"] }, { kind: "doe", col: 0x9a5e34, acts: ["fart"] }, { kind: "doe", col: 0xb47744, acts: ["pee"] },
  { kind: "boar", col: 0x4a3a30, acts: ["fart", "poo"] }, { kind: "boar", col: 0x3a2e26, acts: ["pee"] },
  { kind: "peacock", acts: ["poo"] }, { kind: "peacock", acts: ["fart"] },
  { kind: "rabbit", col: 0x9a948a, acts: ["poo"] }, { kind: "rabbit", col: 0x8a6a4a, acts: ["pee"] }, { kind: "rabbit", col: 0xf0ece4, spots: 1, acts: ["poo"] },
];
const TOUCH_N = 7;                       // on phones: the first 7 (two does, two boars, a peacock... see the order above)
const MISS1 = ["AUCUN EFFET", "RIEN", "MEME PAS MAL", "PLOC.", "ET ALORS?"];
const ACT_POP = { fart: ["PROUT!", "PFRRRT!", "BRAAAP!", "POUET!"], pee: ["PSSSSHHH...", "PSCHHH!", "FLOTCH!"], poo: ["PLOF!", "SPLATCH!", "FLOP!", "CROTTE!"] };
const CALLS = { doe: "", boar: "GROIN!", peacock: "LEEEON!", rabbit: "" };

export function makeBatie(G) {
  const { THREE, scene, camera, vox, toon, rnd, clamp, pl } = G;
  const [cx, cz] = CENTER;
  const pick = a => a[(Math.random() * a.length) | 0];

  // ------------------------------------------------------------ models (front = +z, feet at y 0)
  const dk = (c, k = 0.7) => new THREE.Color(c).multiplyScalar(k).getHex();
  function doe(c) {
    const L = new THREE.Color(c).lerp(new THREE.Color(W), 0.45).getHex(), D = dk(c, 0.55);
    return {
      body: [[-0.19, 0.78, -0.55, 0.19, 1.16, 0.48, c], [-0.16, 0.74, -0.45, 0.16, 0.8, 0.38, L], [-0.15, 0.86, -0.565, 0.15, 1.1, -0.55, W],
        [-0.05, 1.02, -0.62, 0.05, 1.14, -0.56, c], [-0.04, 1.08, -0.63, 0.04, 1.14, -0.62, D]],
      headAt: [0, 1.08, 0.42],
      head: [[-0.08, 0, -0.04, 0.08, 0.46, 0.14, c], [-0.06, 0.02, 0.1, 0.06, 0.3, 0.15, L],                           // neck, throat
        [-0.105, 0.38, 0.0, 0.105, 0.58, 0.32, c], [-0.07, 0.38, 0.32, 0.07, 0.5, 0.44, D], [-0.045, 0.45, 0.44, 0.045, 0.5, 0.45, K],
        [-0.115, 0.49, 0.2, -0.105, 0.54, 0.26, K], [0.105, 0.49, 0.2, 0.115, 0.54, 0.26, K],                       // eyes
        [-0.24, 0.56, 0.06, -0.09, 0.66, 0.13, c], [0.09, 0.56, 0.06, 0.24, 0.66, 0.13, c],                        // big ears
        [-0.22, 0.58, 0.13, -0.11, 0.64, 0.135, PINK], [0.11, 0.58, 0.13, 0.22, 0.64, 0.135, PINK]],
      legAt: [[-0.12, 0.8, 0.36], [0.12, 0.8, 0.36], [-0.12, 0.8, -0.42], [0.12, 0.8, -0.42]],
      leg: [[-0.035, -0.8, -0.035, 0.035, 0.02, 0.035, c], [-0.04, -0.8, -0.04, 0.04, -0.72, 0.045, K]],
    };
  }
  function boar(c) {
    const D = dk(c, 0.6), S = 0x6b4a42;
    return {
      body: [[-0.25, 0.34, -0.55, 0.25, 0.86, 0.42, c], [-0.08, 0.86, -0.25, 0.08, 0.96, 0.4, D], [-0.27, 0.5, 0.15, 0.27, 0.9, 0.42, D],
        [-0.02, 0.62, -0.68, 0.02, 0.8, -0.55, D], [-0.04, 0.6, -0.7, 0.04, 0.66, -0.66, K]],
      headAt: [0, 0.68, 0.42],
      head: [[-0.2, -0.24, 0, 0.2, 0.16, 0.34, c], [-0.1, -0.24, 0.34, 0.1, -0.06, 0.55, D], [-0.09, -0.23, 0.55, 0.09, -0.08, 0.57, S],
        [-0.05, -0.18, 0.57, -0.02, -0.13, 0.575, K], [0.02, -0.18, 0.57, 0.05, -0.13, 0.575, K],                   // nostrils
        [-0.13, -0.2, 0.38, -0.1, -0.02, 0.42, W], [0.1, -0.2, 0.38, 0.13, -0.02, 0.42, W],                         // tusks
        [-0.205, 0.0, 0.2, -0.195, 0.05, 0.26, 0xd84a2a], [0.195, 0.0, 0.2, 0.205, 0.05, 0.26, 0xd84a2a],          // little red eyes
        [-0.2, 0.12, 0.02, -0.09, 0.28, 0.1, D], [0.09, 0.12, 0.02, 0.2, 0.28, 0.1, D]],
      legAt: [[-0.15, 0.4, 0.3], [0.15, 0.4, 0.3], [-0.15, 0.4, -0.42], [0.15, 0.4, -0.42]],
      leg: [[-0.055, -0.4, -0.055, 0.055, 0.02, 0.055, D], [-0.06, -0.4, -0.06, 0.06, -0.33, 0.065, K]],
    };
  }
  function peacock() {
    const B = 0x1f5fd0, BL = 0x2f8ae0, GR = 0x2a8a5a;
    const head = [[-0.05, 0, -0.03, 0.05, 0.42, 0.07, B], [-0.06, 0.38, -0.04, 0.06, 0.5, 0.1, BL], [-0.02, 0.41, 0.1, 0.02, 0.45, 0.17, 0xb0a890],
      [-0.065, 0.44, 0.02, 0.065, 0.455, 0.08, W], [-0.066, 0.455, 0.04, -0.06, 0.475, 0.07, K], [0.06, 0.455, 0.04, 0.066, 0.475, 0.07, K]];
    for (let i = -2; i <= 2; i++) head.push([i * 0.018 - 0.006, 0.5, -0.02 + i * 0.004, i * 0.018 + 0.006, 0.6, -0.01 + i * 0.004, B],
      [i * 0.018 - 0.014, 0.6, -0.02 + i * 0.004, i * 0.018 + 0.014, 0.63, 0.01 + i * 0.004, BL]);
    // the train: feathers in the x-y plane fanning out from the rump, folded (scale.x small) and laid back when at rest
    const fan = [];
    for (let i = -9; i <= 9; i++) {
      const a = (i / 9) * 1.35, sx = Math.sin(a), sy = Math.cos(a);
      for (let r = 0.12; r < 1.25; r += 0.1) fan.push([sx * r - 0.05, sy * r - 0.05, -0.02, sx * r + 0.05, sy * r + 0.05, 0.02, r < 0.5 ? 0x6a7a3a : GR]);
      const ex = sx * 1.28, ey = sy * 1.28;
      fan.push([ex - 0.08, ey - 0.08, -0.025, ex + 0.08, ey + 0.08, 0.025, 0xd9a93a], [ex - 0.05, ey - 0.05, -0.03, ex + 0.05, ey + 0.05, 0.03, 0x1a7a9a],
        [ex - 0.025, ey - 0.025, -0.035, ex + 0.025, ey + 0.025, 0.035, 0x10204a]);
    }
    return {
      body: [[-0.14, 0.42, -0.25, 0.14, 0.72, 0.2, B], [-0.155, 0.46, -0.26, -0.135, 0.68, 0.08, 0x9a7a4a], [0.135, 0.46, -0.26, 0.155, 0.68, 0.08, 0x9a7a4a]],
      headAt: [0, 0.66, 0.14], head, fan, fanAt: [0, 0.6, -0.22],
      legAt: [[-0.06, 0.45, 0], [0.06, 0.45, 0]],
      leg: [[-0.015, -0.45, -0.015, 0.015, 0.02, 0.015, 0x8a8478], [-0.04, -0.45, -0.02, 0.04, -0.43, 0.08, 0x8a8478]],
    };
  }
  function rabbit(c, spots) {
    const body = [[-0.1, 0.04, -0.17, 0.1, 0.26, 0.12, c], [-0.08, 0.0, 0.02, -0.03, 0.06, 0.14, c], [0.03, 0.0, 0.02, 0.08, 0.06, 0.14, c],
      [-0.11, 0.0, -0.16, -0.04, 0.1, -0.02, c], [0.04, 0.0, -0.16, 0.11, 0.1, -0.02, c], [-0.05, 0.12, -0.22, 0.05, 0.22, -0.16, W]];
    if (spots) body.push([-0.105, 0.12, -0.1, 0.0, 0.24, 0.0, K], [0.0, 0.15, -0.16, 0.105, 0.26, -0.06, K]);
    return {
      body, headAt: [0, 0.2, 0.1],
      head: [[-0.08, 0, -0.03, 0.08, 0.15, 0.13, c], [-0.06, 0.12, -0.01, -0.02, 0.36, 0.03, c], [0.02, 0.12, -0.01, 0.06, 0.36, 0.03, c],
        [-0.055, 0.15, 0.03, -0.025, 0.33, 0.035, PINK], [0.025, 0.15, 0.03, 0.055, 0.33, 0.035, PINK],
        [-0.085, 0.07, 0.06, -0.075, 0.11, 0.1, K], [0.075, 0.07, 0.06, 0.085, 0.11, 0.1, K], [-0.02, 0.05, 0.13, 0.02, 0.08, 0.14, PINK]],
      legAt: [], leg: null,
    };
  }

  const mat = toon(), hitMat = toon({ emissive: 0xf5e9cf }), geos = [];
  const mk = list => { const g = vox(list); geos.push(g); return g; };
  const free = (x, z, r = 0.3) => G.free(x, z) && G.free(x + r, z) && G.free(x - r, z) && G.free(x, z + r) && G.free(x, z - r);
  const walkLine = (ax, az, bx, bz) => { const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.7); for (let k = 1; k <= n; k++) if (!free(ax + (bx - ax) * k / n, az + (bz - az) * k / n)) return false; return true; };
  const okSpot = (x, z) => free(x, z) && G.reachAt(x, z);
  function near(x0, z0, rad, tries = 30) {
    for (let k = 0; k < tries; k++) {
      const a = rnd(0, Math.PI * 2), d = rad * Math.sqrt(Math.random()), x = x0 + Math.sin(a) * d, z = z0 + Math.cos(a) * d;
      if (okSpot(x, z)) return [x, z];
    }
    return null;
  }
  const as = [];
  const n = G.touch ? TOUCH_N : ROSTER.length;
  for (let i = 0; i < n; i++) {
    const R = ROSTER[i], Kd = KINDS[R.kind];
    const P = R.kind === "doe" ? doe(R.col) : R.kind === "boar" ? boar(R.col) : R.kind === "peacock" ? peacock() : rabbit(R.col, R.spots);
    const root = new THREE.Group(), meshes = [];
    const m = (g, x, y, z, parent = root) => { const o = new THREE.Mesh(g, mat); o.position.set(x, y, z); o.castShadow = true; parent.add(o); meshes.push(o); return o; };
    const body = m(mk(P.body), 0, 0, 0), head = m(mk(P.head), ...P.headAt);
    const lg = P.leg && mk(P.leg), legs = P.legAt.map(p => m(lg, ...p));
    const fan = P.fan ? m(mk(P.fan), ...P.fanAt) : null;
    root.visible = false; scene.add(root);
    as.push({ R, K: Kd, kind: R.kind, root, body, head, legs, fan, meshes, x: cx, z: cz, y: 0, yaw: 0, home: [cx, cz],
      state: "idle", t: 1, t0: 1, tx: cx, tz: cz, speed: rnd(...Kd.speed), ph: rnd(0, 6), walk: 0, hitT: 0, callT: rnd(5, 20), show: 0, slot: 0, hop: 0 });
  }
  let placed = false;
  function place() {                    // everyone out on the plateau (new game)
    for (const a of as) {
      const s = near(cx, cz, ROAM, 200) || [cx, cz];
      a.home = s; a.x = a.tx = s[0]; a.z = a.tz = s[1]; a.y = G.surfaceAt(a.x, a.z);
      a.yaw = rnd(0, 6.3); a.state = "idle"; a.t = a.t0 = rnd(1, 6); a.walk = 0; a.hitT = 0; a.show = 0;
    }
  }

  // ------------------------------------------------------------ sound
  const fx = () => G.audioIO();
  const panOf = (x, z) => { const y = G.yaw(), rx = Math.cos(y), rz = Math.sin(y); return clamp(((x - pl.x) * rx + (z - pl.z) * rz) / Math.max(4, Math.hypot(x - pl.x, z - pl.z)), -1, 1); };
  const volOf = a => clamp(9 / Math.max(1, Math.hypot(a.x - pl.x, a.z - pl.z)), 0, 1);
  function fart(a, big = 1) {             // a low buzzing reed with a fluttering pitch, plus a little air
    const A = fx(), vol = volOf(a); if (!A || vol < 0.04) return;
    const { ac, master } = A, t = ac.currentTime, dur = rnd(0.6, 1.2) * big, f0 = rnd(55, 95) / Math.sqrt(big), pan = panOf(a.x, a.z);
    const g = ac.createGain(), pn = ac.createStereoPanner(); pn.pan.value = pan;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.55 * vol, t + 0.03);
    g.gain.setValueAtTime(0.55 * vol, t + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); g.connect(pn).connect(master);
    const lp = ac.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = rnd(380, 650); lp.Q.value = 3; lp.connect(g);
    const o = ac.createOscillator(); o.type = "sawtooth";
    o.frequency.setValueAtTime(f0 * 1.25, t); o.frequency.exponentialRampToValueAtTime(f0, t + 0.12); o.frequency.exponentialRampToValueAtTime(f0 * rnd(0.6, 0.85), t + dur);
    const lfo = ac.createOscillator(), lg = ac.createGain(); lfo.type = "square"; lfo.frequency.value = rnd(18, 34); lg.gain.value = f0 * 0.35; lfo.connect(lg).connect(o.frequency);
    const am = ac.createGain(), alfo = ac.createOscillator(), ag = ac.createGain(); am.gain.value = 0.6; alfo.frequency.value = rnd(7, 13); ag.gain.value = 0.4; alfo.connect(ag).connect(am.gain);
    o.connect(am).connect(lp);
    for (const x of [o, lfo, alfo]) { x.start(t); x.stop(t + dur + 0.05); }
    G.noise(dur * 0.8, 500, 200, 0.7, 0.12 * vol, "lowpass", pan);
  }
  const pee = a => G.noise(1.3, 2600, 1700, 1.4, 0.16 * Math.max(0.4, volOf(a)), "bandpass", panOf(a.x, a.z));
  const plop = (a, at = 0) => G.tone(rnd(220, 300), 0.13, 0.3 * Math.max(0.4, volOf(a)), "sine", at, panOf(a.x, a.z), 70);
  function call(a) {
    const pan = panOf(a.x, a.z), v = Math.max(0.15, volOf(a));
    if (a.kind === "peacock") { G.tone(640, 0.22, 0.12 * v, "sawtooth", 0, pan, 1150); G.tone(1100, 0.45, 0.16 * v, "sawtooth", 0.24, pan, 720); }
    else if (a.kind === "boar") { G.noise(0.25, 320, 140, 2, 0.35 * v, "lowpass", pan); G.tone(72, 0.2, 0.22 * v, "sawtooth", 0, pan, 52); G.tone(66, 0.16, 0.2 * v, "sawtooth", 0.28, pan, 50); }
    else if (a.kind === "doe") G.tone(520, 0.18, 0.08 * v, "triangle", 0, pan, 330);
    else G.noise(0.06, 3000, 2500, 2, 0.08 * v, "bandpass", pan);
  }
  function thud(pan, at = 0) { G.noise(0.12, 420, 120, 1, 0.8, "lowpass", pan, at); G.tone(85, 0.14, 0.35, "sine", at, pan, 45); }
  function buzz(gain = 0.05) {           // a fly going past your ear
    const A = fx(); if (!A) return;
    const { ac, master } = A, t = ac.currentTime, dur = rnd(0.5, 1.2);
    const o = ac.createOscillator(), g = ac.createGain(), pn = ac.createStereoPanner(), lfo = ac.createOscillator(), lg = ac.createGain();
    o.type = "sawtooth"; o.frequency.value = rnd(190, 260); lfo.frequency.value = rnd(4, 9); lg.gain.value = 30; lfo.connect(lg).connect(o.frequency);
    pn.pan.setValueAtTime(rnd(-1, 1), t); pn.pan.linearRampToValueAtTime(rnd(-1, 1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + dur * 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(pn).connect(master);
    for (const x of [o, lfo]) { x.start(t); x.stop(t + dur + 0.05); }
  }

  // ------------------------------------------------------------ the mess on your face: a low-res canvas over the view
  const cv = document.createElement("canvas"); cv.width = 240; cv.height = 136;
  cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;pointer-events:none;image-rendering:pixelated;opacity:0";
  G.layer.prepend(cv);
  const cx2 = cv.getContext("2d");
  let splats = [], tint = 0, tintCol = "154,194,74", messA = 0;
  function splat(kind) {
    const x = rnd(20, 220), y = rnd(10, 110);
    if (kind === "pee") { for (let k = 0; k < 2; k++) splats.push({ kind, x: x + rnd(-10, 10), y: y + rnd(-6, 6), r: rnd(2, 5), v: rnd(3, 9), len: 0 });
      const p = splats.filter(q => q.kind === "pee"); if (p.length > 16) splats = splats.filter(q => q !== p[0] && q !== p[1]); }
    else splats.push({ kind, x, y, r: rnd(7, 13), v: rnd(0.5, 2), len: 0, bits: Array.from({ length: 6 }, () => [rnd(-1, 1), rnd(-1, 1), rnd(0.25, 0.6)]) });
    if (splats.length > 40) splats.splice(0, splats.length - 40);
  }
  function drawMess(dt) {
    tint = Math.max(0, tint - dt * 0.5);
    cv.style.opacity = messA.toFixed(3);
    if (messA <= 0) return;
    cx2.clearRect(0, 0, cv.width, cv.height);
    if (tint > 0) { cx2.fillStyle = `rgba(${tintCol},${(tint * 0.45).toFixed(3)})`; cx2.fillRect(0, 0, cv.width, cv.height); }
    for (const s of splats) {
      s.len = Math.min(s.kind === "pee" ? 26 : 40, s.len + s.v * dt);                // runs down the screen
      if (s.kind === "pee") {
        cx2.fillStyle = "rgba(242,212,58,0.4)"; cx2.fillRect(s.x - s.r / 2, s.y, s.r, s.len + s.r);
        cx2.fillStyle = "rgba(255,240,122,0.7)"; cx2.fillRect(s.x - s.r / 2 - 1, s.y + s.len, s.r + 2, s.r * 0.8);
      } else {
        cx2.fillStyle = "#3e2812"; cx2.fillRect(s.x - s.r * 0.35, s.y, s.r * 0.7, s.len * 0.4 + s.r * 0.5);
        for (const [u, v, k] of s.bits) { const r = s.r * k; cx2.fillStyle = "#3e2812"; cx2.fillRect(s.x + u * s.r - r - 1, s.y + v * s.r - r - 1, 2 * r + 2, 2 * r + 2); }
        for (const [u, v, k] of s.bits) { const r = s.r * k; cx2.fillStyle = "#6b4423"; cx2.fillRect(s.x + u * s.r - r, s.y + v * s.r - r, 2 * r, 2 * r); }
        cx2.fillStyle = "#8a5a2e"; cx2.fillRect(s.x - s.r * 0.3, s.y - s.r * 0.4, s.r * 0.35, s.r * 0.25);
      }
    }
  }

  // ------------------------------------------------------------ behaviour
  const dist = a => Math.hypot(a.x - pl.x, a.z - pl.z);
  const inView = a => { const y = G.yaw(), d = dist(a) || 1; return ((a.x - pl.x) * Math.sin(y) - (a.z - pl.z) * Math.cos(y)) / d > 0.3; };
  let tries = 0, offT = 0, greeted = false, dung = null, stinkT = 0, buzzT = 0;
  function setState(a, s, t) { a.state = s; a.t = a.t0 = t; }
  function face(a, x, z, dt, k = 6) { let dy = Math.atan2(x - a.x, z - a.z) - a.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); a.yaw += dy * Math.min(1, dt * k); }
  function newTarget(a) {               // somewhere else on the plateau, a short stroll away
    for (let k = 0; k < 10; k++) {
      const s = near(a.x, a.z, a.kind === "rabbit" ? 6 : 14, 6);
      if (s && Math.hypot(s[0] - cx, s[1] - cz) < ROAM && Math.hypot(s[0] - a.x, s[1] - a.z) > 1.5 && walkLine(a.x, a.z, s[0], s[1])) { a.tx = s[0]; a.tz = s[1]; return true; }
    }
    return false;
  }
  function step(a, dt) {
    a.hitT -= dt; a.t -= dt;
    let moving = 0;
    if (a.state === "walk") {
      const dx = a.tx - a.x, dz = a.tz - a.z, d = Math.hypot(dx, dz);
      if (d < 0.3) setState(a, Math.random() < 0.6 ? "graze" : "idle", rnd(3, 10));
      else {
        let mx = dx / d, mz = dz / d;
        const dp = dist(a);
        if (dp < 1.4) { mx += (a.x - pl.x) / (dp || 1) * 1.2; mz += (a.z - pl.z) / (dp || 1) * 1.2; }
        const hopOn = a.kind !== "rabbit" || (a.hop % 1) < 0.55, sp = a.kind === "rabbit" ? 1.8 : a.speed;
        const L = Math.hypot(mx, mz) || 1, nx = a.x + mx / L * sp * dt * hopOn, nz = a.z + mz / L * sp * dt * hopOn;
        if (free(nx, nz)) { a.x = nx; a.z = nz; moving = sp; } else setState(a, "idle", rnd(1, 3));
        face(a, a.x + mx, a.z + mz, dt);
        if (a.kind === "rabbit") a.hop += dt * 2.6;
      }
    } else if (a.state === "idle" || a.state === "graze") {
      if (dist(a) < 7) face(a, pl.x, pl.z, dt, 2);           // they watch you, not worried
      if (a.t <= 0) { if (newTarget(a)) a.state = "walk"; else setState(a, "graze", rnd(3, 8)); }
    } else if (a.state === "stare") {                          // shot at: stops, looks at you, unimpressed
      face(a, pl.x, pl.z, dt, 8);
      if (a.t <= 0) setState(a, "graze", rnd(2, 5));
    }
    if (a.kind === "peacock") {                                // now and then the peacock opens his fan
      if (a.state === "idle" && a.showT === undefined) a.showT = rnd(6, 18);
      if (a.state === "idle" && (a.showT -= dt) <= 0) { a.showT = rnd(12, 30); a.showing = rnd(4, 8); }
      if (a.showing > 0) a.showing -= dt;
    }
    if ((a.callT -= dt) <= 0) { a.callT = rnd(8, 25); if (dist(a) < 40) { call(a); if (CALLS[a.kind] && dist(a) < 18 && inView(a)) G.pop(CALLS[a.kind], "small"); } }
    a.walk = moving; a.y += (G.surfaceAt(a.x, a.z) - a.y) * Math.min(1, dt * 10);
  }

  // ------------------------------------------------------------ pose
  function pose(a, now, dt) {
    const { root, head, legs, fan } = a;
    const run = a.state === "rush", sw = run ? 1 : Math.min(1, a.walk), ph = now / (run ? 70 : 150) + a.ph, s = Math.sin(ph);
    let hop = 0, lean = 0, hx = 0, hy = 0;
    if (a.kind === "rabbit") hop = (a.state === "walk" || run) ? Math.max(0, Math.sin((run ? now / 90 : a.hop * Math.PI * 2 / 1.1) + 0)) * 0.18 : 0;
    if (a.state === "graze") hx = a.kind === "peacock" ? 1.2 : a.kind === "rabbit" ? 0.5 : a.kind === "boar" ? 0.5 : 1.7;
    if (a.state === "graze") hx += Math.sin(now / 260 + a.ph) * 0.08;
    if (a.state === "idle" || a.state === "stare") hy = a.state === "idle" ? Math.sin(now / 1400 + a.ph) * 0.4 : 0;
    if (a.state === "act") {                                   // rear towards you; squat for pee and poo, tail up for a fart
      const k = Math.min(1, (a.t0 - a.t) / 0.3);
      if (a.act === "fart") lean = 0.12 * k; else lean = -0.18 * k;
      hy = Math.sin(now / 200) * 0.3; hx = -0.3 * k;          // looking back over the shoulder, smug
    }
    root.position.set(a.x, a.y + hop + (a.state === "act" && a.act !== "fart" ? -0.06 : 0), a.z); root.rotation.set(lean, a.yaw, 0, "YXZ");
    head.rotation.set(hx, hy, 0);
    if (legs.length === 4) { legs[0].rotation.x = legs[3].rotation.x = s * 0.5 * sw; legs[1].rotation.x = legs[2].rotation.x = -s * 0.5 * sw; }
    if (legs.length === 2) { legs[0].rotation.x = s * 0.6 * sw; legs[1].rotation.x = -s * 0.6 * sw; }
    if (fan) {
      const open = a.showing > 0 || (dung && a.state === "act") ? 1 : 0;
      a.show += (open - a.show) * Math.min(1, dt * 3);
      fan.rotation.x = -1.42 + 1.2 * a.show; fan.scale.set(0.14 + 0.86 * a.show, 1, 1);
      if (a.show > 0.9) fan.rotation.z = Math.sin(now / 45) * 0.03;          // the shiver
    }
    const m = a.hitT > 0 ? hitMat : mat; for (const o of a.meshes) o.material = m;
  }

  // ------------------------------------------------------------ attempts: shooting at one of them does nothing
  function attempt(a) {
    if (dung || G.mode() !== "play") return;
    a.hitT = 0.12; setState(a, "stare", 2.5);
    if (offT > 0) return;
    offT = 1.0; tries++;
    G.pop(pick(MISS1), "kwak");
    if (tries === 1) G.banner("AUCUN EFFET", "LES ANIMAUX DU BOIS NE CRAIGNENT PAS TES BALLES", 2400);
    else if (tries === 2) { G.banner("TOUJOURS RIEN...", "ILS TE REGARDENT BIZARREMENT", 2400, "boom"); for (const o of as) if (dist(o) < 60) setState(o, "stare", rnd(3, 5)); call(a); }
    else startDung(a);
  }
  const close = a => a.root.visible && dist(a) < 140;
  // a shot along o + d·t: the first animal it would hit, before `max`. The shot stops there, a few hairs fly, nothing else
  function shotAt(o, d, max) {
    let best = null, bt = max;
    for (const a of as) {
      if (!close(a)) continue;
      const ex = a.x - o.x, ez = a.z - o.z, hd = Math.hypot(d.x, d.z) || 1e-6, t = (ex * d.x + ez * d.z) / (hd * hd);
      if (t < 0 || t > bt) continue;
      const px = o.x + d.x * t - a.x, pz = o.z + d.z * t - a.z, y = o.y + d.y * t - a.y;
      if (px * px + pz * pz < a.K.r * a.K.r && y > -0.1 && y < a.K.h) { best = a; bt = t; }
    }
    if (!best) return 0;
    const hx = o.x + d.x * bt, hy = o.y + d.y * bt, hz = o.z + d.z * bt;
    for (let k = 0; k < 6; k++) G.emit(hx, hy, hz, rnd(-1, 1), rnd(0, 1.5), rnd(-1, 1), k % 2 ? 0xf5e9cf : 0x9a7a4a, 0.5, 4, false);
    attempt(best);
    return bt;
  }
  // an area weapon (amp cone, power chord, melee swing...): test(x, z, y) says whether it reaches an animal
  function blast(test) {
    for (const a of as) if (close(a) && test(a.x, a.z, a.y)) { attempt(a); return true; }
    return false;
  }

  // ------------------------------------------------------------ the third time: they come over and do their business
  const eul = new THREE.Euler(0, 0, 0, "YXZ"), cam = new THREE.Vector3(), tmp = new THREE.Vector3();
  function startDung(a0) {
    dung = { t: 0, phase: "rush", y0: G.yaw(), p0: G.pitch?.() || 0, eye: pl.y, ground: G.surfaceAt(pl.x, pl.z), acts: [], focus: a0, k: 0 };
    G.banner("ILS EN ONT MARRE DE TOI", "", 2000, "boom");
    call(a0);
    const order = [...as].sort((p, q) => dist(p) - dist(q)), n = as.length;
    order.forEach((a, i) => {
      a.slot = (i / n) * Math.PI * 2 + rnd(-0.15, 0.15); a.state = "rush"; a.hitT = 0; a.showing = 0;
      if (dist(a) > 25) {                                   // the far ones come out of the bushes behind you
        for (let k = 0; k < 40; k++) {
          const b = G.yaw() + Math.PI + rnd(-1.5, 1.5), r = rnd(8, 16), x = pl.x + Math.sin(b) * r, z = pl.z - Math.cos(b) * r;
          if (free(x, z) && walkLine(x, z, pl.x, pl.z)) { a.x = x; a.z = z; a.y = G.surfaceAt(x, z); break; }
        }
      }
      a.speed = Math.max(4.5, dist(a) / 2.2);
    });
    G.startDung();
  }
  const fwdOf = a => [Math.sin(a.yaw), Math.cos(a.yaw)];
  function rearOf(a) { const [fx2, fz] = fwdOf(a), [back, up] = a.K.rear; return [a.x - fx2 * back, a.y + up, a.z - fz * back]; }
  // a jet of particles from the animal's rear that lands just in front of your eyes
  function lob(a, cols, n, T, spread, life = T) {
    const [x, y, z] = rearOf(a), g = 9.8;
    for (let k = 0; k < n; k++) {
      const tx = cam.x + tmp.x * 1.1 + rnd(-spread, spread), ty = cam.y + tmp.y * 1.1 + rnd(-spread, spread), tz = cam.z + tmp.z * 1.1 + rnd(-spread, spread);
      const t = T * rnd(0.85, 1.1);
      G.emit(x, y, z, (tx - x) / t, (ty - y) / t + 0.5 * g * t, (tz - z) / t, pick(cols), life * rnd(0.95, 1), g, false);
    }
  }
  function doAct(a, dt) {
    const e = a.t0 - a.t;                                     // seconds into the act
    if (a.act === "fart") {
      if (!a.done && e > 0.35) { a.done = true; fart(a, a.kind === "boar" ? 1.4 : a.kind === "rabbit" ? 0.6 : 1); G.pop(pick(ACT_POP.fart), "big"); }
      if (a.done && e < 1.4) {
        const [x, y, z] = rearOf(a);
        for (let k = 0; k < 3; k++) G.emit(x, y, z, (cam.x - x) * 0.9 + rnd(-0.5, 0.5), (cam.y - y) * 0.9 + rnd(0, 0.5), (cam.z - z) * 0.9 + rnd(-0.5, 0.5), pick(GAS), rnd(0.9, 1.3), -0.3, false);
        tint = Math.max(tint, 0.9); tintCol = "154,194,74";
      }
    } else if (a.act === "pee") {
      if (!a.done && e > 0.35) { a.done = true; pee(a); G.pop(pick(ACT_POP.pee), "big"); }
      if (a.done && e < 1.6) {
        lob(a, PEE, a.kind === "rabbit" ? 1 : 2, 0.42, 0.08);
        if (Math.random() < dt * 2.5) splat("pee");
        tint = Math.max(tint, 0.35); tintCol = "242,212,58";
      }
    } else if (a.act === "poo") {
      const n = a.kind === "rabbit" ? 5 : 2;
      if ((a.done || 0) < n && e > 0.45 + (a.done || 0) * (a.kind === "rabbit" ? 0.16 : 0.45)) {
        a.done = (a.done || 0) + 1;
        lob(a, POO, a.kind === "rabbit" ? 3 : 8, 0.55, a.kind === "rabbit" ? 0.05 : 0.1);
        plop(a, 0.5); setTimeout(() => splat("poo"), 520);
        if (a.done === 1) G.pop(pick(ACT_POP.poo), "big");
      }
    }
  }
  function dungTick(dt, now) {
    if (!dung) return;
    dung.t += dt;
    // where your eyes are: standing, then on your back in the grass
    const gy = dung.ground;
    if (dung.phase === "rush") {
      const all = as.every(a => a.state === "slot");
      for (const a of as) {
        if (a.state === "rush") {
          const r = a.K.slot, tx = pl.x + Math.sin(a.slot) * r, tz = pl.z + Math.cos(a.slot) * r, dx = tx - a.x, dz = tz - a.z, d = Math.hypot(dx, dz);
          if (d < 0.15 || dung.t > 3.2) { a.x = tx; a.z = tz; a.state = "slot"; }
          else { const v = Math.min(d, a.speed * dt); a.x += dx / d * v; a.z += dz / d * v; face(a, tx, tz, dt, 10); if (a.kind === "rabbit") a.hop += dt * 4; }
        } else face(a, pl.x, pl.z, dt, 10);
      }
      const first = as.reduce((p, q) => (dist(p) < dist(q) ? p : q));
      let dy = Math.atan2(first.x - pl.x, -(first.z - pl.z)) - dung.y0; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      dung.y0 += dy * Math.min(1, dt * 4);
      cam.set(pl.x, dung.eye, pl.z); eul.set(dung.p0 * (1 - Math.min(1, dung.t)), -dung.y0, 0, "YXZ");
      if (all) {                                             // the boar shoves you over
        dung.phase = "down"; dung.td = dung.t; thud(0); G.flash(0x6b4423, 0.4); G.pop("BOUSCULE!", "big");
        const shover = as.find(a => a.kind === "boar") || first; call(shover);
        // then each does its business, one after the other, the furthest round the circle last
        let at = 0.9;
        for (const a of [...as].sort(() => Math.random() - 0.5)) for (const act of a.R.acts) { dung.acts.push({ a, act, at }); at += a.kind === "rabbit" ? 0.55 : 0.85; }
        dung.end = at + 1.6;
      }
    }
    if (dung.phase === "down" || dung.phase === "up") {
      const e = dung.t - dung.td, k = dung.phase === "up" ? 1 - Math.min(1, (dung.t - dung.tu) / 1.1) : Math.min(1, e / 0.45);
      dung.k = k;
      for (const q of dung.acts) if (!q.go && e >= q.at) {
        q.go = true; const a = q.a; a.act = q.act; a.done = 0; setState(a, "act", q.act === "poo" && a.kind !== "rabbit" ? 1.6 : 1.8); dung.focus = a;
      }
      for (const a of as) {
        if (a.state === "act") {                               // turn the rear to you, then let go
          a.t -= dt;
          face(a, a.x + (a.x - pl.x), a.z + (a.z - pl.z), dt, 9);
          doAct(a, dt);
          if (a.t <= 0) { a.state = "slot"; a.act = null; }
        } else if (a.state === "slot") face(a, pl.x, pl.z, dt, 6);
        else if (a.state === "walk") step(a, dt);
      }
      // the camera: on your back, turning to whoever is busy
      const f = dung.focus;
      let dy = Math.atan2(f.x - pl.x, -(f.z - pl.z)) - dung.y0; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      dung.y0 += dy * Math.min(1, dt * 3);
      const wob = Math.sin(dung.t * 1.7) * 0.04 * k;
      cam.set(pl.x, gy + 0.32 + (dung.eye - gy - 0.32) * (1 - k), pl.z);
      eul.set(0.35 * k + wob, -dung.y0, Math.sin(dung.t * 0.9) * 0.1 * k, "YXZ");
      if (dung.phase === "down" && e > dung.end) {
        dung.phase = "up"; dung.tu = dung.t;
        G.banner("DIGNITE: 0%", "TU N'AS PAS PERDU LA PARTIE. JUSTE TA DIGNITE.", 3600, "rocket");
        for (const a of as) { setState(a, "idle", rnd(0.3, 1.5)); }        // off they go, back to grazing
      }
      if (dung.phase === "up" && dung.t - dung.tu > 1.1) {
        dung = null; tries = 0; stinkT = STINK_S; buzzT = 0.3;
        for (const a of as) { a.home = near(cx, cz, ROAM, 40) || a.home; }
        G.endDung();
        return;
      }
    }
    if (dung.phase !== "rush") messA = Math.min(1, messA + dt * 3);
    camera.position.copy(cam); camera.quaternion.setFromEuler(eul); camera.updateMatrixWorld();
    camera.getWorldDirection(tmp);
    for (const a of as) { a.y += (G.surfaceAt(a.x, a.z) - a.y) * Math.min(1, dt * 10); pose(a, now, dt); }
    drawMess(dt);
  }

  // ------------------------------------------------------------ per frame
  function update(dt, now) {
    offT -= dt;
    // afterwards: the mess slowly dries off your face, the smell and the flies stay a while
    if (dt && stinkT > 0) {
      stinkT -= dt;
      if (stinkT < STINK_S - 4) messA = Math.max(0, messA - dt / 8);
      if (Math.random() < dt * 14) G.emit(pl.x + rnd(-0.5, 0.5), pl.y - rnd(0.3, 1.4), pl.z + rnd(-0.5, 0.5), rnd(-0.1, 0.1), rnd(0.3, 0.7), rnd(-0.1, 0.1), pick(GAS), rnd(0.8, 1.4), -0.2, false);
      for (let k = 0; k < 3; k++) if (Math.random() < dt * 20) {
        const ang = now / 140 + k * 2.1 + rnd(-0.3, 0.3), r = rnd(0.5, 0.9);
        G.emit(pl.x + Math.sin(ang) * r, pl.y + rnd(-0.4, 0.25), pl.z + Math.cos(ang) * r, Math.cos(ang) * 3, rnd(-0.8, 0.8), -Math.sin(ang) * 3, K, 0.12, 0, false);
      }
      if ((buzzT -= dt) <= 0) { buzzT = rnd(1.5, 4); buzz(0.04 + 0.03 * stinkT / STINK_S); }
      if (stinkT <= 0) { messA = 0; splats = []; G.banner("TU SENS UN PEU MOINS", "LES MOUCHES SONT PARTIES", 1800); }
    }
    if (dt) drawMess(dt);
    const dc = Math.hypot(pl.x - cx, pl.z - cz), show = dc < MAX_D || !!dung;
    if (show && !placed) { place(); placed = true; }
    for (const a of as) a.root.visible = show;
    if (!show || dung) return;
    if (!greeted && dc < 110 && G.mode() === "play") { greeted = true; G.banner("BOIS DE LA BATIE", "PARC ANIMALIER · PRIERE DE NE PAS TIRER", 2800, "rocket"); }
    if (dt) for (const a of as) step(a, dt);
    for (const a of as) pose(a, now, dt);
  }

  return {
    update, shotAt, blast, dungTick,
    get busy() { return !!dung; },
    get stinky() { return stinkT > 0; },
    hide() { for (const a of as) a.root.visible = false; },
    dots(dot) { for (const a of as) if (a.root.visible && dist(a) < 190) dot(a.x, a.z, "#c9a36b", 2.5); },
    center: CENTER,
    reset() { tries = 0; offT = 0; greeted = false; dung = null; placed = false; stinkT = 0; messA = 0; splats = []; tint = 0; cv.style.opacity = "0"; for (const a of as) a.root.visible = false; },
    debug: { as, tries: () => tries, attempt: i => { offT = 0; attempt(as[i ?? 0]); }, place, center: CENTER, dung: () => dung && { phase: dung.phase, t: dung.t, k: dung.k }, stink: () => stinkT, mess: () => ({ messA, tint, n: splats.length }) },
    dispose() { for (const a of as) scene.remove(a.root); for (const g of geos) g.dispose(); cv.remove(); },
  };
}
