// The Pâquis, in the street shooter (shooter.js): a handful of cartoon sex workers wait on their corners round rue de
// Berne / rue de Neuchâtel / rue de Zurich, pace a little, smoke, and call out to you when you walk past. They are not
// targets: shoot at one (any weapon) and you get a first warning, then a last one; the third time they all come for
// you, jump you, and it's game over: "CA T'APPRENDRA A NOUS RESPECTER!". This is not a side game, the Nazis keep roaming.
// Fictional women in winter street clothes (faux-fur coats, knee boots, big hair, handbags), made of boxes like the
// villains. Each walker is a small rig of meshes built once; shooter.js passes its helpers in G and calls update().

const CENTER = [2030, 1170];            // scene metres: rue de Berne x rue de Zurich
const ROAM = 105;                        // their corners lie within this of the centre
const MAX_D = 330;                       // further than this from the centre: nothing moves, nothing is drawn
const SKIN = { dark: [0x6b4423, 0x553519], white: [0xf1c9a5, 0xd9a982], asian: [0xe8c08f, 0xcfa36f], tan: [0xc68c5a, 0xa8723f] };
const K = 0x15181a, W = 0xf4f1e8, GOLD = 0xd9a93a, LIPS = 0xc2202a;
// skin, hair (colour, style), coat (colour, long?), fur trim, skirt (short coats), boots, bag, extras
const ROSTER = [
  { skin: "white", hair: [0xf5d65a, "long"], coat: 0xf06aa8, fur: 0xfff4f8, skirt: K, boots: W, bag: GOLD, smoke: 1 },
  { skin: "dark", hair: [0x1a1410, "curls"], coat: 0xd99a3a, long: 1, leo: 1, fur: 0x3a2414, boots: K, bag: 0xc2202a, hoops: 1 },
  { skin: "asian", hair: [0x1a1410, "bob"], streak: 0xff5fa8, coat: 0x7a3fbf, fur: 0x7a3fbf, skirt: K, boots: 0xc2202a, bag: K, shades: 1 },
  { skin: "white", hair: [0xb0381a, "long"], coat: 0xc2202a, long: 1, fur: K, boots: K, bag: K, shades: 1, smoke: 1 },
  { skin: "dark", hair: [0xe8c060, "beehive"], coat: 0x2fbfb0, fur: W, skirt: W, boots: 0xc8ccd2, bag: 0xf06aa8, hoops: 1 },
  { skin: "tan", hair: [0x3a2414, "bun"], coat: 0x22201e, fur: 0x22201e, skirt: 0xc2202a, boots: K, bag: 0xc2202a, hoops: 1, smoke: 1 },
  { skin: "white", hair: [0xb59ad0, "curls"], coat: 0x6a3a7a, long: 1, fur: 0xe8d0f0, boots: 0x4a2a5a, bag: 0x8a5ac0, specs: 1 },
];
const GREET = ["TU MONTES, CHERI?", "SALUT BEAU GOSSE!", "IL CAILLE CE SOIR...", "T'AS DU FEU, MON GRAND?", "PAS DE CREDIT, MON CHOU!",
  "TU T'ES PERDU, MON LAPIN?", "CIRCULE SI T'ACHETES PAS!", "BONNE CHASSE AUX NAZIS, MON LAPIN!", "LE FUSIL, C'EST POUR COMPENSER?", "BISOU, MON CANARD!"];
const WARN1 = ["EH! TU VISES QUI, LA?", "ON BOSSE, NOUS!", "T'ES MALADE OU QUOI?", "VISE LES NAZIS, PAS NOUS!"];
const WARN2 = ["LA, TU CHERCHES!", "DERNIERE FOIS, MON COCO!", "LES FILLES, PREPAREZ LES SACS!", "TU VAS PRENDRE CHER!"];
const BLOWS = ["PAF!", "SAC A MAIN!", "COUP DE TALON!", "TIENS!", "ET PAN!", "PRENDS CA!", "BIM!", "RESPECT!", "CHIGNON!"];

export function makePaquis(G) {
  const { THREE, scene, camera, vox, toon, rnd, clamp, pl } = G;
  const [cx, cz] = CENTER;

  // ------------------------------------------------------------ models (front = +z, feet at y 0)
  function parts(R) {
    const [sk, skD] = SKIN[R.skin], hair = R.hair[0], coat = R.coat, fur = R.fur, dark = new THREE.Color(coat).multiplyScalar(0.7).getHex();
    const lo = R.long ? 0.5 : 0.88;                                                   // coat hem
    const body = [
      [-0.23, lo, -0.14, 0.23, 1.42, 0.14, coat],                                     // coat
      [-0.26, 1.34, -0.17, 0.26, 1.49, 0.17, fur],                                    // fur collar
      [-0.24, 0.98, -0.15, 0.24, 1.03, 0.15, R.long ? dark : K],                      // belt
      [-0.04, 0.97, 0.15, 0.04, 1.04, 0.158, GOLD],                                   // buckle
      [-0.06, 1.42, -0.06, 0.06, 1.5, 0.06, sk],                                      // neck
    ];
    if (R.long) body.push([-0.25, 0.5, -0.16, 0.25, 0.58, 0.16, fur]);                // fur hem
    else body.push([-0.22, 0.6, -0.13, 0.22, 0.9, 0.13, R.skirt]);                    // skirt to the knee
    if (R.leo) for (const [x, y, s] of [[-0.15, 1.25, 1], [0.08, 1.12, 1], [-0.05, 0.85, -1], [0.14, 0.7, 1], [-0.16, 0.62, -1], [0.02, 1.3, -1], [0.12, 0.92, 1], [-0.1, 1.08, -1]])
      for (const z of [0.142, -0.15]) body.push([x - 0.035, y - 0.03, z, x + 0.035, y + 0.03, z + 0.008, (s > 0) ^ (z < 0) ? 0x3a2414 : 0x6b4423]);
    const head = [
      [-0.14, 0, -0.14, 0.14, 0.3, 0.14, sk],
      [-0.09, 0.15, 0.14, -0.04, 0.19, 0.152, K], [0.04, 0.15, 0.14, 0.09, 0.19, 0.152, K],                 // eyes
      [-0.1, 0.19, 0.14, -0.03, 0.205, 0.156, K], [0.03, 0.19, 0.14, 0.1, 0.205, 0.156, K],                  // lashes
      [-0.1, 0.205, 0.14, -0.04, 0.215, 0.15, 0x6a8fd0], [0.04, 0.205, 0.14, 0.1, 0.215, 0.15, 0x6a8fd0],    // eye shadow
      [-0.02, 0.09, 0.14, 0.02, 0.14, 0.17, skD],                                     // nose
      [-0.05, 0.04, 0.14, 0.05, 0.07, 0.152, LIPS],                                   // red lips
      [-0.12, 0.08, 0.14, -0.08, 0.11, 0.146, 0xe88a8a], [0.08, 0.08, 0.14, 0.12, 0.11, 0.146, 0xe88a8a],    // blush
      [-0.152, 0.12, -0.03, -0.14, 0.17, 0.03, skD], [0.14, 0.12, -0.03, 0.152, 0.17, 0.03, skD],           // ears
    ];
    if (R.hoops) head.push([-0.17, 0.02, -0.01, -0.15, 0.12, 0.01, GOLD], [0.15, 0.02, -0.01, 0.17, 0.12, 0.01, GOLD]);
    if (R.shades) head.push([-0.12, 0.13, 0.152, -0.015, 0.2, 0.162, K], [0.015, 0.13, 0.152, 0.12, 0.2, 0.162, K], [-0.015, 0.175, 0.152, 0.015, 0.185, 0.16, GOLD]);
    if (R.specs) head.push([-0.11, 0.14, 0.152, -0.02, 0.2, 0.158, GOLD], [0.02, 0.14, 0.152, 0.11, 0.2, 0.158, GOLD],
      [-0.1, 0.15, 0.158, -0.03, 0.19, 0.16, 0x9fd0e0], [0.03, 0.15, 0.158, 0.1, 0.19, 0.16, 0x9fd0e0]);
    const st = R.hair[1];
    if (st === "long") head.push([-0.16, 0.24, -0.17, 0.16, 0.35, 0.16, hair], [-0.17, -0.3, -0.19, 0.17, 0.3, -0.1, hair],
      [-0.18, -0.12, -0.14, -0.14, 0.3, 0.1, hair], [0.14, -0.12, -0.14, 0.18, 0.3, 0.1, hair], [-0.15, 0.22, 0.12, 0.06, 0.3, 0.16, hair]);
    if (st === "curls") for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2, x = Math.sin(a) * 0.17, z = Math.cos(a) * 0.17 - 0.02, y = 0.2 + (i % 2) * 0.06;
      if (z > 0.12 && Math.abs(x) < 0.1) { head.push([-0.14, 0.26, 0.1, 0.14, 0.34, 0.17, hair]); continue; }
      head.push([x - 0.09, y - 0.1, z - 0.09, x + 0.09, y + 0.12, z + 0.09, hair]);
    }
    if (st === "curls") head.push([-0.2, 0.28, -0.2, 0.2, 0.42, 0.16, hair]);
    if (st === "bob") head.push([-0.16, 0.24, -0.16, 0.16, 0.34, 0.16, hair], [-0.16, 0.0, -0.16, 0.16, 0.3, -0.1, hair],
      [-0.17, 0.0, -0.13, -0.14, 0.3, 0.1, hair], [0.14, 0.0, -0.13, 0.17, 0.3, 0.1, hair], [-0.15, 0.21, 0.12, 0.15, 0.3, 0.165, hair],
      [0.05, 0.21, 0.165, 0.11, 0.3, 0.17, R.streak]);
    if (st === "beehive") head.push([-0.15, 0.22, -0.15, 0.15, 0.32, 0.15, hair], [-0.15, 0.08, -0.15, 0.15, 0.3, -0.11, hair],
      [-0.152, 0.14, -0.12, -0.14, 0.3, 0.06, hair], [0.14, 0.14, -0.12, 0.152, 0.3, 0.06, hair], [-0.13, 0.3, -0.13, 0.13, 0.58, 0.11, hair],
      [-0.09, 0.56, -0.09, 0.09, 0.64, 0.07, hair]);
    if (st === "bun") head.push([-0.15, 0.22, -0.15, 0.15, 0.32, 0.15, hair], [-0.15, 0.1, -0.15, 0.15, 0.3, -0.11, hair],
      [-0.152, 0.16, -0.12, -0.14, 0.3, 0.08, hair], [0.14, 0.16, -0.12, 0.152, 0.3, 0.08, hair], [-0.08, 0.3, -0.1, 0.08, 0.46, 0.06, hair],
      [-0.09, 0.44, -0.04, 0.09, 0.46, 0.0, R.bag]);
    // arms: pivot at the shoulder, hanging down -y. Right hand holds the bag, left hand a cigarette (smokers)
    const arm = side => {
      const a = [[-0.065, -0.5, -0.065, 0.065, 0.03, 0.065, coat], [-0.075, -0.56, -0.075, 0.075, -0.47, 0.075, fur], [-0.05, -0.66, -0.05, 0.05, -0.55, 0.06, sk],
        [-0.052, -0.64, 0.02, -0.03, -0.61, 0.065, LIPS]];                                                      // nails
      if (side > 0) a.push([-0.012, -0.66, -0.01, 0.012, -0.4, 0.01, R.bag], [-0.06, -0.86, -0.13, 0.06, -0.66, 0.13, R.bag],
        [-0.065, -0.78, -0.03, 0.065, -0.75, 0.03, GOLD]);
      else if (R.smoke) a.push([-0.012, -0.67, 0.05, 0.012, -0.645, 0.16, W], [-0.013, -0.672, 0.16, 0.013, -0.643, 0.175, 0xff6a2a]);
      return a;
    };
    const leg = [[-0.07, -0.5, -0.07, 0.07, 0.02, 0.07, 0x2a2228],                    // dark tights
      [-0.085, -0.88, -0.085, 0.085, -0.46, 0.09, R.boots], [-0.075, -0.88, 0.09, 0.075, -0.83, 0.18, R.boots],
      [-0.025, -0.9, -0.085, 0.025, -0.78, -0.045, K]];                               // boot, toe, heel
    return { body, head, armL: arm(-1), armR: arm(1), leg };
  }

  const mat = toon(), hitMat = toon({ emissive: 0xf06aa8 }), geos = [];
  const mk = list => { const g = vox(list); geos.push(g); return g; };
  const ws = [];
  const free = (x, z, r = 0.32) => G.free(x, z) && G.free(x + r, z) && G.free(x - r, z) && G.free(x, z + r) && G.free(x, z - r);
  const walkLine = (ax, az, bx, bz) => { const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.7); for (let k = 1; k <= n; k++) if (!free(ax + (bx - ax) * k / n, az + (bz - az) * k / n)) return false; return true; };
  const okSpot = (x, z) => free(x, z) && G.reachAt(x, z);
  // each one has her corner: spread over the quarter, at least 16 m apart, on a reachable street
  function corner(taken) {
    for (let k = 0; k < 400; k++) {
      const a = rnd(0, Math.PI * 2), d = ROAM * Math.sqrt(Math.random()), x = cx + Math.sin(a) * d, z = cz + Math.cos(a) * d;
      if (okSpot(x, z) && taken.every(([u, v]) => Math.hypot(x - u, z - v) > 16)) return [x, z];
    }
    return null;
  }
  function near(x0, z0, rad, tries = 30) {
    for (let k = 0; k < tries; k++) {
      const a = rnd(0, Math.PI * 2), d = rad * Math.sqrt(Math.random()), x = x0 + Math.sin(a) * d, z = z0 + Math.cos(a) * d;
      if (okSpot(x, z)) return [x, z];
    }
    return null;
  }
  const n = G.touch ? 5 : ROSTER.length;
  for (let i = 0; i < n; i++) {
    const R = ROSTER[i], P = parts(R), root = new THREE.Group();
    const m = (g, x, y, z) => { const o = new THREE.Mesh(g, mat); o.position.set(x, y, z); o.castShadow = true; root.add(o); return o; };
    const body = m(mk(P.body), 0, 0, 0), head = m(mk(P.head), 0, 1.5, 0);
    const armL = m(mk(P.armL), -0.3, 1.39, 0), armR = m(mk(P.armR), 0.3, 1.39, 0);
    const lg = mk(P.leg), legL = m(lg, -0.1, 0.9, 0), legR = m(lg, 0.1, 0.9, 0);
    root.scale.setScalar(0.97); root.visible = false; scene.add(root);
    ws.push({ R, root, body, head, armL, armR, legL, legR, meshes: [body, head, armL, armR, legL, legR], x: cx, z: cz, y: 0, yaw: 0, home: [cx, cz],
      state: "idle", t: 1, t0: 1, tx: cx, tz: cz, speed: rnd(0.7, 1.0), ph: rnd(0, 6), walk: 0, hitT: 0, greetT: 0, puffT: rnd(2, 6),
      voice: rnd(190, 250), slot: 0 });
  }
  function place() {                    // everyone back on her corner (new game)
    const taken = [];
    for (const w of ws) {
      const s = corner(taken) || near(cx, cz, 60) || [cx, cz];
      taken.push(s); w.home = s; w.x = w.tx = s[0]; w.z = w.tz = s[1]; w.y = G.surfaceAt(w.x, w.z);
      w.yaw = rnd(0, 6.3); w.state = "idle"; w.t = w.t0 = rnd(1, 6); w.walk = 0; w.hitT = 0; w.greetT = 0;
    }
  }
  let placed = false;

  // ------------------------------------------------------------ sound
  const fx = () => G.audioIO();
  const panOf = (x, z) => { const y = G.yaw(), rx = Math.cos(y), rz = Math.sin(y); return clamp(((x - pl.x) * rx + (z - pl.z) * rz) / Math.max(4, Math.hypot(x - pl.x, z - pl.z)), -1, 1); };
  const volOf = w => clamp(9 / Math.max(1, Math.hypot(w.x - pl.x, w.z - pl.z)), 0, 1);
  function voice(w, segs, gain = 0.3) {   // a sawtooth through two formant filters, gliding between vowels
    const A = fx(), vol = volOf(w); if (!A || vol < 0.04) return;
    const { ac, master } = A, t = ac.currentTime, dur = segs.reduce((s, q) => s + q.d, 0), pan = panOf(w.x, w.z);
    const g = ac.createGain(), pn = ac.createStereoPanner(); pn.pan.value = pan;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain * vol, t + 0.03);
    g.gain.setValueAtTime(gain * vol, t + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(pn).connect(master);
    const o = ac.createOscillator(); o.type = "sawtooth";
    const vib = ac.createOscillator(), vg = ac.createGain(); vib.frequency.value = 6; vg.gain.value = w.voice * 0.035; vib.connect(vg).connect(o.frequency);
    const f1 = ac.createBiquadFilter(), f2 = ac.createBiquadFilter(), m2 = ac.createGain(); f1.type = f2.type = "bandpass"; f1.Q.value = 5; f2.Q.value = 8; m2.gain.value = 0.5;
    o.connect(f1).connect(g); o.connect(f2).connect(m2).connect(g);
    let at = t; o.frequency.setValueAtTime(w.voice * segs[0].p, t); f1.frequency.setValueAtTime(segs[0].f1, t); f2.frequency.setValueAtTime(segs[0].f2, t);
    for (const q of segs) { at += q.d; o.frequency.linearRampToValueAtTime(w.voice * q.p, at); f1.frequency.linearRampToValueAtTime(q.f1, at); f2.frequency.linearRampToValueAtTime(q.f2, at); }
    for (const x of [o, vib]) { x.start(t); x.stop(t + dur + 0.05); }
  }
  const hey = w => voice(w, [{ d: 0.08, p: 1.1, f1: 500, f2: 1900 }, { d: 0.22, p: 1.35, f1: 600, f2: 2200 }, { d: 0.2, p: 1.0, f1: 550, f2: 2000 }]);         // "hé!"
  const coucou = w => voice(w, [{ d: 0.12, p: 1.2, f1: 350, f2: 800 }, { d: 0.12, p: 1.0, f1: 330, f2: 750 }, { d: 0.06, p: 1.0, f1: 300, f2: 700 },
    { d: 0.14, p: 1.4, f1: 350, f2: 800 }, { d: 0.2, p: 1.15, f1: 330, f2: 760 }], 0.22);                                                                  // "cou-cou"
  const ohOh = w => voice(w, [{ d: 0.1, p: 1.5, f1: 550, f2: 900 }, { d: 0.25, p: 1.9, f1: 600, f2: 950 }, { d: 0.3, p: 1.3, f1: 500, f2: 850 }], 0.4);   // "OH!"
  function whistle(w) {                  // two fingers in the mouth: up, then a long one down
    const pan = panOf(w.x, w.z), v = 0.18 * Math.max(0.35, volOf(w));
    G.tone(1600, 0.14, v, "sine", 0, pan, 2900); G.tone(2900, 0.45, v, "sine", 0.18, pan, 1500);
  }
  function thud(pan, at = 0) { G.noise(0.09, 420, 140, 1, 0.7, "lowpass", pan, at); G.tone(95, 0.1, 0.3, "sine", at, pan, 55); }

  // ------------------------------------------------------------ behaviour
  const dist = w => Math.hypot(w.x - pl.x, w.z - pl.z);
  const inView = w => { const y = G.yaw(), d = dist(w) || 1; return ((w.x - pl.x) * Math.sin(y) - (w.z - pl.z) * Math.cos(y)) / d > 0.3; };
  const say = (w, text, cls = "kwak") => { if (dist(w) < 24 && inView(w)) G.pop(text, cls); };
  const pick = a => a[(Math.random() * a.length) | 0];
  let warns = 0, offT = 0, greeted = false, sayT = 0, mob = null;
  function setState(w, s, t) { w.state = s; w.t = w.t0 = t; }
  function face(w, x, z, dt, k = 6) { let dy = Math.atan2(x - w.x, z - w.z) - w.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); w.yaw += dy * Math.min(1, dt * k); }
  function newTarget(w) {               // a few steps along the pavement round her corner
    for (let k = 0; k < 10; k++) {
      const s = near(w.home[0], w.home[1], 11, 6);
      if (s && Math.hypot(s[0] - w.x, s[1] - w.z) > 2.5 && walkLine(w.x, w.z, s[0], s[1])) { w.tx = s[0]; w.tz = s[1]; return true; }
    }
    if (Math.hypot(w.home[0] - w.x, w.home[1] - w.z) > 1 && walkLine(w.x, w.z, ...w.home)) { [w.tx, w.tz] = w.home; return true; }
    return false;
  }
  function step(w, dt) {
    w.hitT -= dt; w.t -= dt; w.greetT -= dt;
    let moving = 0;
    if (w.state === "walk") {
      const dx = w.tx - w.x, dz = w.tz - w.z, d = Math.hypot(dx, dz);
      if (d < 0.4) setState(w, "idle", rnd(4, 12));
      else {
        let mx = dx / d, mz = dz / d;
        const dp = dist(w);                                    // step round you
        if (dp < 1.3) { mx += (w.x - pl.x) / (dp || 1) * 1.2; mz += (w.z - pl.z) / (dp || 1) * 1.2; }
        const L = Math.hypot(mx, mz) || 1, nx = w.x + mx / L * w.speed * dt, nz = w.z + mz / L * w.speed * dt;
        if (free(nx, nz)) { w.x = nx; w.z = nz; moving = w.speed; } else setState(w, "idle", rnd(1, 3));
        face(w, w.x + mx, w.z + mz, dt);
      }
    } else if (w.state === "idle") {                            // waiting on her corner; looks at you when you come close
      if (dist(w) < 9) face(w, pl.x, pl.z, dt, 3);
      if (w.t <= 0) { if (newTarget(w)) w.state = "walk"; else w.t = rnd(3, 8); }
    } else if (w.state === "angry") {                           // hands on hips, glaring at you
      face(w, pl.x, pl.z, dt, 8);
      if (w.t <= 0) setState(w, "idle", rnd(3, 6));
    }
    // a cheeky word when you walk past (one at a time)
    if (G.mode() === "play" && w.state !== "angry" && w.greetT <= 0 && sayT <= 0 && dist(w) < 6 && inView(w)) {
      w.greetT = rnd(14, 24); sayT = 3.5; say(w, pick(GREET)); (Math.random() < 0.5 ? coucou : hey)(w);
    }
    // smokers: a puff now and then
    if (w.R.smoke && (w.puffT -= dt) <= 0) {
      w.puffT = rnd(3, 7); w.puff = 0.9;
    }
    if (w.puff > 0) {
      w.puff -= dt;
      if (w.puff < 0.35 && Math.random() < dt * 25) {
        const hx = Math.sin(w.yaw), hz = Math.cos(w.yaw);
        G.emit(w.x + hx * 0.2, w.y + 1.6, w.z + hz * 0.2, hx * 0.4 + rnd(-0.1, 0.1), rnd(0.2, 0.5), hz * 0.4 + rnd(-0.1, 0.1), 0xd6d6d6, rnd(0.8, 1.4), -0.3, false);
      }
    }
    w.walk = moving; w.y += (G.surfaceAt(w.x, w.z) - w.y) * Math.min(1, dt * 10);
  }

  // ------------------------------------------------------------ pose
  function pose(w, now) {
    const { root, head, armL, armR, legL, legR } = w;
    root.position.set(w.x, w.y, w.z); root.rotation.set(0, w.yaw, 0);
    const run = w.state === "rush", sw = run ? 1 : Math.min(1, w.walk / 1.0), ph = now / (run ? 95 : 170) + w.ph, s = Math.sin(ph);
    let lean = 0, hx = 0, hy = 0, hz = 0, aL = -s * 0.3 * sw, aR = s * 0.3 * sw, zL = 0.06, zR = -0.06, kL = s * 0.45 * sw, kR = -s * 0.45 * sw;
    let bob = Math.abs(Math.cos(ph)) * 0.04 * sw, hip = Math.sin(ph) * 0.05 * sw;
    if (w.state === "idle") {                                  // hand on the hip, weight on one leg, a little sway
      aL = -0.35; zL = 0.95; hip = Math.sin(now / 1300 + w.ph) * 0.05; hy = Math.sin(now / 1700 + w.ph) * 0.45; kR = 0.12;
      if (w.puff > 0) { aL = -2.2 * Math.min(1, Math.sin(Math.PI * Math.min(1, (0.9 - w.puff) / 0.6))); zL = 0.35; }   // cigarette up to the lips
      else aR = Math.sin(now / 600 + w.ph) * 0.12;            // the bag swings a little
    }
    if (w.state === "angry") { aL = aR = -0.35; zL = 0.95; zR = -0.95; lean = 0.08; hz = Math.sin(now / 70) * 0.12 * (w.t > w.t0 - 0.8 ? 1 : 0); }
    if (run) { aR = -2.6 + Math.sin(now / 70) * 0.5; zR = -0.2; lean = 0.2; }        // bag up in the air
    if (w.state === "pile") {                                  // leaning in over you, bag and fists coming down
      const k = Math.sin(now / 85 + w.ph); lean = 0.32 + 0.08 * k; aR = -2.5 + 1.4 * Math.max(0, k); aL = -1.6 - 0.9 * Math.max(0, -k);
      zL = 0.2; zR = -0.2; bob = Math.abs(Math.sin(now / 120 + w.ph)) * 0.15; hx = 0.3; kL = 0.3; kR = -0.1;
    }
    root.position.y += bob;
    w.body.rotation.set(lean, 0, hip); head.rotation.set(hx + lean * 0.5, hy, hz);
    head.position.set(0, 1.5 * Math.cos(lean), 1.5 * Math.sin(lean));
    armL.position.set(-0.3, 1.39 * Math.cos(lean), 1.39 * Math.sin(lean)); armR.position.set(0.3, 1.39 * Math.cos(lean), 1.39 * Math.sin(lean));
    armL.rotation.set(aL + lean, 0, zL); armR.rotation.set(aR + lean, 0, zR);
    legL.rotation.set(kL, 0, 0); legR.rotation.set(kR, 0, 0);
    const m = w.hitT > 0 ? hitMat : mat; for (const o of w.meshes) o.material = m;
  }

  // ------------------------------------------------------------ offences: shooting at one of them
  function offence(w) {
    if (mob || offT > 0 || G.mode() !== "play") return;
    offT = 1.6; warns++;
    w.hitT = 0.25; setState(w, "angry", 3); whistle(w);
    if (warns === 1) {
      G.banner("1ER AVERTISSEMENT", "ON NE TIRE PAS SUR LES FILLES DES PAQUIS", 2600, "boom");
      hey(w); setTimeout(() => G.pop(pick(WARN1), "kwak"), 1300);
    } else if (warns === 2) {
      G.banner("DERNIER AVERTISSEMENT", "UNE FOIS DE PLUS ET ELLES S'OCCUPENT DE TOI", 2800, "boom");
      ohOh(w); setTimeout(() => G.pop(pick(WARN2), "kwak"), 1300);
      for (const o of ws) if (o !== w && Math.hypot(o.x - pl.x, o.z - pl.z) < 70) setState(o, "angry", rnd(3, 5));
    } else startMob(w);
  }
  const close = w => w.root.visible && dist(w) < 140;
  // a shot along o + d·t: the first walker it would hit, before `max`. The shot stops there (she ducks, sequins fly)
  function shotAt(o, d, max) {
    let best = null, bt = max;
    for (const w of ws) {
      if (!close(w)) continue;
      const ex = w.x - o.x, ez = w.z - o.z, hd = Math.hypot(d.x, d.z) || 1e-6, t = (ex * d.x + ez * d.z) / (hd * hd);
      if (t < 0 || t > bt) continue;
      const px = o.x + d.x * t - w.x, pz = o.z + d.z * t - w.z, y = o.y + d.y * t - w.y;
      if (px * px + pz * pz < 0.4 * 0.4 && y > 0 && y < 1.9) { best = w; bt = t; }
    }
    if (!best) return 0;
    const hx = o.x + d.x * bt, hy = o.y + d.y * bt, hz = o.z + d.z * bt;
    for (let k = 0; k < 10; k++) G.emit(hx, hy, hz, rnd(-2, 2), rnd(0, 2.5), rnd(-2, 2), k % 2 ? 0xf06aa8 : GOLD, 0.4, 6, false);
    offence(best);
    return bt;
  }
  // an area weapon (amp cone, power chord, melee swing...): test(x, z, y) says whether it reaches a walker
  function blast(test) {
    for (const w of ws) if (close(w) && test(w.x, w.z, w.y)) { offence(w); return true; }
    return false;
  }

  // ------------------------------------------------------------ the third time: they all come for you
  const eul = new THREE.Euler(0, 0, 0, "YXZ");
  function startMob(w0) {
    const n = ws.length;
    mob = { t: 0, phase: "rush", y0: G.yaw(), eye: pl.y, blowT: 0, hp: pl.hp };
    G.banner("A L'ATTAQUE, LES FILLES!", "", 2200, "boom");
    ohOh(w0); setTimeout(() => whistle(w0), 250);
    // those far away come round the nearest corners (out of sight if possible), the rest run from where they are
    const order = [...ws].sort((a, b) => dist(a) - dist(b));
    order.forEach((w, i) => {
      const a = (i / n) * Math.PI * 2 + rnd(-0.2, 0.2);
      w.slot = a; w.state = "rush"; w.hitT = 0;
      if (dist(w) > 30) {
        for (let k = 0; k < 40; k++) {
          const b = G.yaw() + Math.PI + rnd(-1.6, 1.6), r = rnd(9, 20), x = pl.x + Math.sin(b) * r, z = pl.z - Math.cos(b) * r;
          if (free(x, z) && walkLine(x, z, pl.x, pl.z)) { w.x = x; w.z = z; w.y = G.surfaceAt(x, z); break; }
        }
      }
      w.speed = Math.max(5.5, dist(w) / 2.2);
    });
    G.startMob();
  }
  function mobTick(dt, now) {
    if (!mob) return;
    mob.t += dt;
    const all = ws.every(w => w.state === "pile");
    for (const w of ws) {
      if (w.state === "rush") {
        const tx = pl.x + Math.sin(w.slot) * 1.4, tz = pl.z + Math.cos(w.slot) * 1.4, dx = tx - w.x, dz = tz - w.z, d = Math.hypot(dx, dz);
        if (d < 0.15 || mob.t > 3) { w.x = tx; w.z = tz; w.state = "pile"; thud(panOf(w.x, w.z)); }
        else { const v = Math.min(d, w.speed * dt); w.x += dx / d * v; w.z += dz / d * v; face(w, tx, tz, dt, 10); }
      } else face(w, pl.x, pl.z, dt, 10);
      w.y += (G.surfaceAt(w.x, w.z) - w.y) * Math.min(1, dt * 10);
      pose(w, now);
    }
    // the camera: first you turn towards them, then you are on the ground with them over you
    if (mob.phase === "rush") {
      const first = ws.reduce((a, b) => (dist(a) < dist(b) ? a : b));
      let dy = Math.atan2(first.x - pl.x, -(first.z - pl.z)) - mob.y0; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      mob.y0 += dy * Math.min(1, dt * 4);
      camera.position.set(pl.x, pl.y, pl.z); camera.quaternion.setFromEuler(eul.set(0, -mob.y0, 0, "YXZ"));
      if (all) { mob.phase = "pile"; mob.tp = mob.t; G.flash(0xf06aa8, 0.45); }
    } else {
      const k = Math.min(1, (mob.t - mob.tp) / 0.45), sh = 0.06 * (1 - k * 0.5);
      const y = G.surfaceAt(pl.x, pl.z) + 0.45 + (mob.eye - G.surfaceAt(pl.x, pl.z) - 0.45) * (1 - k);
      camera.position.set(pl.x + rnd(-sh, sh), y + rnd(-sh, sh), pl.z + rnd(-sh, sh));
      mob.y0 += dt * 0.5;
      camera.quaternion.setFromEuler(eul.set(0.75 * k, -mob.y0, Math.sin(mob.t * 7) * 0.12 * k, "YXZ"));
      // a cartoon scrap: a cloud of dust, sequins, little stars and blows
      for (let j = 0; j < 6; j++) {
        const a = rnd(0, 6.3), r = rnd(1.0, 1.8);
        G.emit(pl.x + Math.sin(a) * r, G.surfaceAt(pl.x, pl.z) + rnd(0.6, 2.2), pl.z + Math.cos(a) * r, rnd(-2, 2), rnd(0.5, 3), rnd(-2, 2),
          j % 3 === 0 ? 0xf06aa8 : j % 3 === 1 ? 0xf5e9cf : GOLD, rnd(0.3, 0.7), 3, false);
      }
      if ((mob.blowT -= dt) <= 0) {
        mob.blowT = rnd(0.18, 0.35); const w = pick(ws); thud(panOf(w.x, w.z)); G.pop(pick(BLOWS), "big"); if (Math.random() < 0.4) (Math.random() < 0.5 ? hey : ohOh)(w);
        pl.hp = Math.max(0, pl.hp - mob.hp / 9); G.hud(); G.flash(0xff2a1a, 0.25);
      }
      if (mob.t - mob.tp > 2.8 && !mob.done) {
        mob.done = true; pl.hp = 0; G.hud();
        G.over("CA T'APPRENDRA A NOUS RESPECTER!");
      }
    }
    camera.updateMatrixWorld();
  }

  // ------------------------------------------------------------ per frame
  function update(dt, now) {
    offT -= dt; sayT -= dt;
    const dc = Math.hypot(pl.x - cx, pl.z - cz), show = dc < MAX_D || !!mob;
    if (show && !placed) { place(); placed = true; }
    for (const w of ws) w.root.visible = show;
    if (!show || mob) return;
    if (!greeted && dc < 80 && G.mode() === "play") { greeted = true; G.banner("LES PAQUIS", "TRAVAIL DU SEXE · ICI ON RESPECTE LES FILLES", 2800, "rocket"); }
    if (dt) for (const w of ws) step(w, dt);
    for (const w of ws) pose(w, now);
  }

  return {
    update, shotAt, blast, mobTick,
    get mobbing() { return !!mob; },
    hide() { for (const w of ws) w.root.visible = false; },
    dots(dot) { for (const w of ws) if (w.root.visible && dist(w) < 190) dot(w.x, w.z, "#f06aa8", 2.5); },
    center: CENTER,
    reset() { warns = 0; offT = 0; greeted = false; mob = null; placed = false; for (const w of ws) w.root.visible = false; },
    debug: { ws, warns: () => warns, offence: i => { offT = 0; offence(ws[i ?? 0]); }, place, center: CENTER },
    dispose() { for (const w of ws) scene.remove(w.root); for (const g of geos) g.dispose(); },
  };
}
