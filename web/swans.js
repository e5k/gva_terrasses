// "Attaque des cygnes": a side game inside the street shooter (shooter.js). A swan stands on the jetty of the
// Bains des Pâquis; walk up to it and the swans of the rade come for you, swimming, waddling up the jetty and
// dive-bombing from the sky, honking nastily. You only have pebbles: click to throw, hold to throw further.
// A pebble that skips on the water before it hits counts double (RICOCHET!). Hit swans are not hurt, they fly off
// in a cloud of feathers. Three waves, the last with LE CYGNE NOIR; win and you are ROI DES BAINS (full health and
// a bonus). If they knock you down you land in the lake (PLOUF!) and swim back to the quai with a little health.
//
// Everything here is instanced and made once; shooter.js passes its helpers in G and calls update() every frame.

const SPOT = [6.15460, 46.21028];          // lon/lat: on the jetty of the Bains, by the buvette
const QUAI = [6.15285, 46.21104];          // where you crawl out after a PLOUF (quai du Mont-Blanc, at the jetty root)
const FLEE_R = 110;                        // walk this far from the jetty and the swans keep the Bains
const WAVES = [                            // swimmers, flyers, black swan
  { swim: 5, fly: 0, boss: 0, title: "VAGUE 1", sub: "ILS ARRIVENT A LA NAGE" },
  { swim: 6, fly: 3, boss: 0, title: "VAGUE 2", sub: "ATTENTION AU CIEL!" },
  { swim: 6, fly: 3, boss: 1, title: "VAGUE 3", sub: "LE CYGNE NOIR!" },
];
const MAXS = 14, MAXP = 24, AMMO = 12, REGEN = 0.9;
const WORDS = ["BONK!", "OUSTE!", "COIN!", "SCHPLOK!", "DEGAGE!", "PLUMES!"];

export function makeSwans(G) {
  const { THREE, scene, vox, toon, rnd, clamp, pl } = G;
  const C = { body: 0xf6f3ea, shade: 0xd6d0c0, beak: 0xe8752a, knob: 0x15181a, foot: 0x2b2d2f,
    black: 0x23252b, blackL: 0x3a3d45, red: 0xc23a22, tip: 0xf4f1e8, stone: 0x9aa1a3, stoneL: 0xbcc2c3,
    pot: 0x8e2416, potD: 0x5a1418, cheese: 0xf2d36b, bread: 0xd8aa6a, steel: 0xc9ced2, skin: 0xf0c49c };

  // ------------------------------------------------------------ models (front = +z, like the villains)
  function swanBody(c, b, beak) {
    return [
      [-0.25, 0.1, -0.5, 0.25, 0.42, 0.36, c], [-0.22, 0.06, -0.42, 0.22, 0.12, 0.3, b],             // body, belly
      [-0.2, 0.14, 0.36, 0.2, 0.38, 0.48, c], [-0.14, 0.18, 0.48, 0.14, 0.34, 0.54, c],               // round breast
      [-0.18, 0.18, -0.62, 0.18, 0.42, -0.5, c], [-0.1, 0.34, -0.72, 0.1, 0.5, -0.6, c],               // tail, cocked up
      [-0.055, 0.34, 0.38, 0.055, 0.6, 0.5, c],                                                        // S-shaped neck,
      [-0.05, 0.56, 0.3, 0.05, 0.84, 0.42, c], [-0.05, 0.8, 0.32, 0.05, 0.96, 0.46, c],               // drawn back to strike
      [-0.07, 0.93, 0.36, 0.07, 1.06, 0.58, c],                                                        // head
      [-0.035, 0.99, 0.56, 0.035, 1.05, 0.62, C.knob],                                                 // the black knob
      [-0.04, 0.95, 0.58, 0.04, 1.01, 0.8, beak], [-0.03, 0.94, 0.6, 0.03, 0.95, 0.74, beak],         // beak, a little open
      [-0.072, 0.99, 0.48, -0.068, 1.02, 0.52, C.knob], [0.068, 0.99, 0.48, 0.072, 1.02, 0.52, C.knob], // eyes
      [-0.073, 1.025, 0.45, -0.068, 1.04, 0.55, C.knob], [0.068, 1.025, 0.45, 0.073, 1.04, 0.55, C.knob], // angry brows
      [-0.15, 0, 0.0, -0.06, 0.1, 0.1, C.foot], [0.06, 0, 0.0, 0.15, 0.1, 0.1, C.foot],
    ];
  }
  // a wing lies along the body from its shoulder (origin), reaching back (-z) and out (+x right, -x left); turning it
  // about the body axis raises it: half up = the swan's threat pose (wings arched over the back), flapping in flight
  const wing = (s, c, tip) => {
    const x = v => s * v, box = (a, y0, z0, b, y1, z1, col) => [Math.min(x(a), x(b)), y0, z0, Math.max(x(a), x(b)), y1, z1, col];
    return [box(0, -0.03, -0.55, 0.3, 0.04, 0.22, c), box(0.28, -0.025, -0.68, 0.5, 0.035, 0.05, c), box(0.48, -0.02, -0.8, 0.66, 0.03, -0.2, tip)];
  };
  const KIND = {
    white: { body: swanBody(C.body, C.shade, C.beak), tip: C.shade, col: C.body, scale: 1, max: MAXS },
    black: { body: swanBody(C.black, C.blackL, C.red), tip: C.tip, col: C.black, scale: 1.7, max: 1 },
  };
  const mat = toon({ emissive: 0x8a8a8a });
  const geos = [];
  for (const K of Object.values(KIND)) {
    const mk = list => { const g = vox(list); geos.push(g); const m = new THREE.InstancedMesh(g, mat, K.max); m.count = 0; m.frustumCulled = false; m.castShadow = true;
      m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(K.max * 3).fill(1), 3); scene.add(m); return m; };
    K.mBody = mk(K.body); K.mL = mk(wing(-1, K.col, K.tip)); K.mR = mk(wing(1, K.col, K.tip));
  }
  // the swan waiting on the jetty, wings half up
  const idleList = [...KIND.white.body,
    [0.2, 0.36, -0.6, 0.27, 0.78, 0.2, C.body], [-0.27, 0.36, -0.6, -0.2, 0.78, 0.2, C.body],          // wings raised
    [0.2, 0.7, -0.75, 0.26, 0.9, -0.3, C.shade], [-0.26, 0.7, -0.75, -0.2, 0.9, -0.3, C.shade]];
  const idleGeo = vox(idleList); geos.push(idleGeo);
  const idle = new THREE.Mesh(idleGeo, mat); idle.scale.setScalar(1.3); idle.castShadow = true; scene.add(idle);
  const pebGeo = vox([[-0.05, -0.035, -0.06, 0.05, 0.035, 0.06, C.stone], [-0.035, 0.03, -0.04, 0.035, 0.045, 0.04, C.stoneL]]); geos.push(pebGeo);
  const pebMesh = new THREE.InstancedMesh(pebGeo, mat, MAXP); pebMesh.count = 0; pebMesh.frustumCulled = false; scene.add(pebMesh);
  const fondueGeo = vox([[-0.18, -0.3, -0.18, 0.18, 0, 0.18, C.foot], [-0.25, 0, -0.25, 0.25, 0.3, 0.25, C.pot],
    [-0.27, 0.27, -0.27, 0.27, 0.33, 0.27, C.potD], [-0.22, 0.3, -0.22, 0.22, 0.345, 0.22, C.cheese],
    [0.05, 0.3, 0.0, 0.075, 0.85, 0.025, C.steel], [-0.01, 0.8, -0.05, 0.13, 0.92, 0.08, C.bread]]); geos.push(fondueGeo);
  const fondue = new THREE.Mesh(fondueGeo, mat); fondue.scale.setScalar(2); fondue.visible = false; fondue.castShadow = true; scene.add(fondue);
  // the pebble in your hand
  const vmGeo = vox([[-0.03, -0.02, -0.12, 0.03, 0.02, -0.06, C.stone], [-0.02, 0.018, -0.11, 0.02, 0.028, -0.07, C.stoneL],
    [-0.032, -0.13, -0.08, 0.032, -0.02, -0.01, C.skin], [-0.04, -0.045, -0.115, -0.025, 0.0, -0.06, C.skin]]); geos.push(vmGeo);

  // ------------------------------------------------------------ places
  const water = (x, z) => x >= 0 && z >= 0 && x < G.SX && z < G.SZ && G.code(x, z) === 255;
  const ok = (x, z) => water(x, z) || G.free(x, z);
  const room = (x, z) => ok(x, z) && ok(x + 0.3, z) && ok(x - 0.3, z) && ok(x, z + 0.3) && ok(x, z - 0.3);
  const floorAt = (x, z) => water(x, z) ? G.groundAt(x, z) : G.surfaceAt(x, z);
  const nearFree = (x0, z0, r = 1.2) => {   // nearest spot on dry, open ground (the jetty is too thin for the street grid)
    const clear = (x, z) => { for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; if (!G.free(x + Math.cos(a) * r, z + Math.sin(a) * r)) return false; } return G.free(x, z); };
    for (let d = 0; d < 40; d++) for (let k = 0; k < Math.max(1, d * 8); k++) {
      const a = k / Math.max(1, d * 8) * Math.PI * 2, x = Math.round(x0 + Math.cos(a) * d) + 0.5, z = Math.round(z0 + Math.sin(a) * d) + 0.5;
      if (clear(x, z)) return [x, z];
    }
    return [x0, z0];
  };
  const [sx, sz] = G.toScene(SPOT), [ix, iz] = nearFree(sx, sz);
  const home = { x: ix, z: iz };
  // a flow field over water and dry ground (1 m cells, 240 m box round the jetty), so swans find their way round
  // the cabins and the pool walls instead of pressing against them
  const FB = 240, fx0 = Math.floor(home.x) - FB / 2, fz0 = Math.floor(home.z) - FB / 2;
  const fpass = new Uint8Array(FB * FB), flow = new Int16Array(FB * FB), fq = new Int32Array(FB * FB);
  for (let r = 0; r < FB; r++) for (let c = 0; c < FB; c++) fpass[r * FB + c] = ok(fx0 + c + 0.5, fz0 + r + 0.5) ? 1 : 0;
  function updateFlow() {
    flow.fill(-1);
    const pc = Math.floor(pl.x) - fx0, pr = Math.floor(pl.z) - fz0;
    if (pc < 0 || pr < 0 || pc >= FB || pr >= FB) return;
    let h = 0, t = 0; flow[pr * FB + pc] = 0; fq[t++] = pr * FB + pc;
    while (h < t) {
      const i = fq[h++], c = i % FB, r = (i / FB) | 0, d = flow[i] + 1;
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        const cc = c + dc, rr = r + dr; if (cc < 0 || rr < 0 || cc >= FB || rr >= FB) continue;
        const j = rr * FB + cc; if (flow[j] >= 0 || !fpass[j]) continue;
        if (dr && dc && (!fpass[(r + dr) * FB + c] || !fpass[r * FB + c + dc])) continue;
        flow[j] = d; fq[t++] = j;
      }
    }
  }
  function flowDir(x, z, out) {        // towards the lowest neighbour a few cells out, or null
    const c = Math.floor(x) - fx0, r = Math.floor(z) - fz0;
    if (c < 2 || r < 2 || c >= FB - 2 || r >= FB - 2) return null;
    let best = flow[r * FB + c] < 0 ? 1e9 : flow[r * FB + c], bc = 0, br = 0;
    for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) {
      const v = flow[(r + dr) * FB + c + dc]; if (v < 0) continue;
      const w = v + (flow[r * FB + c] < 0 ? Math.hypot(dr, dc) : 0);
      if (w < best) { best = w; bc = dc; br = dr; }
    }
    if (!bc && !br) return null;
    const L = Math.hypot(bc, br); out.x = bc / L; out.z = br / L; return out;
  }
  const fd = { x: 0, z: 0 };
  const flowAt = (x, z) => { const c = Math.floor(x) - fx0, r = Math.floor(z) - fz0; return c < 0 || r < 0 || c >= FB || r >= FB ? -1 : flow[r * FB + c]; };
  let flowT = 0;
  const [qx0, qz0] = G.toScene(QUAI), [qx, qz] = G.nearestReach(Math.round(qx0), Math.round(qz0));

  // ------------------------------------------------------------ sound: a nasty nasal honk, a hiss, splashes
  let shaper = null;
  function honk(vol, pan, deep = false, at = 0) {
    const A = G.audioIO(); if (!A || vol < 0.03) return;
    const { ac, master } = A, t = ac.currentTime + at, dur = deep ? 0.75 : rnd(0.32, 0.5), f0 = deep ? rnd(190, 220) : rnd(380, 470);
    if (!shaper) { shaper = ac.createWaveShaper(); const cv = new Float32Array(512); for (let i = 0; i < 512; i++) cv[i] = Math.tanh(4 * (i / 256 - 1)); shaper.curve = cv; }
    const am = ac.createGain(), lfo = ac.createOscillator(), lg = ac.createGain();
    am.gain.value = 0.6; lfo.frequency.value = deep ? 24 : rnd(34, 42); lg.gain.value = 0.45; lfo.connect(lg).connect(am.gain);
    const os = [0, 9].map((det, k) => {
      const o = ac.createOscillator(); o.type = k ? "square" : "sawtooth"; o.detune.value = det;
      o.frequency.setValueAtTime(f0 * 1.18, t); o.frequency.linearRampToValueAtTime(f0, t + 0.05); o.frequency.exponentialRampToValueAtTime(f0 * 0.7, t + dur);
      o.connect(am); return o;
    });
    const g = ac.createGain(), p = ac.createStereoPanner(); p.pan.value = pan;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.32 * vol, t + 0.02); g.gain.setValueAtTime(0.32 * vol, t + dur * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const fs = (deep ? [650, 2100] : [1150, 2700]).map((f, k) => { const b = ac.createBiquadFilter(); b.type = "bandpass"; b.frequency.value = f; b.Q.value = k ? 7 : 4; am.connect(b); b.connect(g); return b; });
    const dry = ac.createGain(); dry.gain.value = 0.12; am.connect(shaper); shaper.connect(dry).connect(g);
    g.connect(p).connect(master);
    lfo.start(t); lfo.stop(t + dur + 0.05); for (const o of os) { o.start(t); o.stop(t + dur + 0.05); }
    void fs;
  }
  const hiss = (vol, pan) => G.noise(0.55, 6000, 2600, 0.6, 0.3 * vol, "highpass", pan);
  const splash = (vol = 1) => { G.noise(0.3, 1400, 300, 0.6, 0.35 * vol, "lowpass"); G.noise(0.15, 3000, 1200, 1, 0.12 * vol); };
  const plip = () => { G.tone(1100, 0.06, 0.08, "sine", 0, 0, 1700); G.noise(0.08, 2500, 1500, 1.2, 0.12); };
  const bonk = () => { G.tone(320, 0.09, 0.2, "square", 0, 0, 140); G.noise(0.08, 900, 300, 1, 0.3, "lowpass"); };

  // ------------------------------------------------------------ state
  const swans = [], pebbles = [];
  let active = false, waveI = 0, toSwim = 0, toFly = 0, toBoss = 0, spawnT = 0, restT = 0, ammo = AMMO, regenT = 0;
  let pressed = false, charge = 0, coolT = 0, homeCool = 0, honkT = 0, fondueOn = false, score0 = 0, chased = 0;
  const fwd = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const panOf = (x, z) => { const y = G.yaw(), rx = Math.cos(y), rz = Math.sin(y); return clamp(((x - pl.x) * rx + (z - pl.z) * rz) / Math.max(5, Math.hypot(x - pl.x, z - pl.z)), -1, 1); };

  function enter() {
    active = true; waveI = 0; ammo = AMMO; charge = 0; pressed = false; coolT = 0; swans.length = 0; pebbles.length = 0; chased = 0;
    score0 = G.score(); idle.visible = false; updateFlow(); fondue.visible = false; fondueOn = false;
    G.onEnter(vmGeo);
    honk(1, 0); honk(1, 0, false, 0.45); hiss(0.8, 0);
    G.banner("ATTAQUE DES CYGNES!", G.touch ? "FEU: LANCER UN GALET · MAINTENIR = PLUS LOIN" : "CLIC: LANCER UN GALET · MAINTENIR = PLUS LOIN", 3200, "boom");
    startWave(3.4);
  }
  function startWave(delay = 2.5) {
    const W = WAVES[waveI]; toSwim = W.swim; toFly = W.fly; toBoss = W.boss; spawnT = 0.3; restT = delay;
    setTimeout(() => { if (active) { G.banner(W.title, W.sub, 2000, waveI === 2 ? "boom" : "rocket"); G.sfx.wave(); if (W.boss) honk(1, 0, true, 0.3); } }, delay * 1000 - 1200);
    if (waveI === 1) placeFondue();
    G.hud();
  }
  function placeFondue() {              // the buvette sends a fondue out on the jetty, once
    for (let k = 0; k < 40; k++) {
      const a = rnd(0, Math.PI * 2), d = rnd(6, 14), [x, z] = nearFree(pl.x + Math.sin(a) * d, pl.z - Math.cos(a) * d, 0.8);
      if (!G.free(x, z) || Math.hypot(x - pl.x, z - pl.z) < 4 || Math.hypot(x - home.x, z - home.z) > 40) continue;
      fondue.position.set(x, G.surfaceAt(x, z) + 0.7, z); fondue.visible = true; fondueOn = true; return;
    }
  }
  function leave(how) {
    active = false; homeCool = how === "win" ? 120 : 45; idle.visible = false;
    for (const s of swans) if (!s.fleeing) flyOff(s, false);
    fondue.visible = fondueOn = false; pebbles.length = 0;
    G.onExit();
    if (how === "win") {
      G.addScore(50); G.heal(100); trophy();
    } else if (how === "plouf") {
      pl.x = qx; pl.z = qz; pl.hp = 25; G.flash(0x7fd0e0, 0.6); splash(1.4); G.sfx.over();
      G.banner("PLOUF!", "LES CYGNES VOUS ONT JETE AU LAC", 2600, "boom");
    } else G.banner("LACHE!", "LES CYGNES GARDENT LES BAINS", 2200, "boom");
    G.hud();
  }

  // all three waves seen off: a flashing 8-bit swan with a crown
  function trophy() {
    G.sfx.fanfare(); setTimeout(() => G.sfx.fanfare(), 700); G.flash(0xedb957, 0.4);
    G.banner("ROI DES BAINS!", `+5000 · ${chased} CYGNES CHASSES · SANTE A FOND`, 7000, "award");
    const t = G.q(".sbanner"), cv = document.createElement("canvas"); cv.className = "strophy"; cv.width = cv.height = 96;
    t.prepend(cv);
    const g = cv.getContext("2d"), P = {
      Y: "#edb957", W: "#f6f3ea", O: "#e8752a", K: "#15181a" }, A = [
      "...Y.Y.Y........", "...YYYYY........", "...YYYYY........", "....WWWW........", "...WWKWWOO......", "...WWWWWOOO.....",
      "....WWW.........", ".....WW.........", ".....WW.........", "....WWW.....W...", "...WWWWWWWWWWW..", "..WWWWWWWWWWWWW.",
      "..WWWWWWWWWWWWW.", "...WWWWWWWWWWW..", "....WWWWWWWWW...", "................"];
    A.forEach((row, r) => [...row].forEach((ch, c) => { if (P[ch]) { g.fillStyle = P[ch]; g.fillRect(c * 6, r * 6, 6, 6); } }));
  }

  // ------------------------------------------------------------ swans
  function spawn(kind) {
    const fly = kind === "fly", boss = kind === "boss";
    for (let k = 0; k < 60; k++) {
      const a = rnd(0, Math.PI * 2), d = fly ? rnd(60, 85) : boss ? rnd(30, 45) : rnd(22, 55);
      const x = pl.x + Math.sin(a) * d, z = pl.z - Math.cos(a) * d;
      if (!fly && (!water(x, z) || !water(x + 1, z) || !water(x - 1, z) || !water(x, z + 1) || !water(x, z - 1))) continue;
      if (!fly && swans.some(o => Math.hypot(o.x - x, o.z - z) < 4)) continue;
      if (!fly && !(flowAt(x, z) >= 0)) continue;                 // water that leads to you (not a closed basin)
      const y = fly ? pl.y + rnd(9, 15) : G.groundAt(x, z);
      const K = boss ? KIND.black : KIND.white;
      const hp = boss ? 16 : fly ? 2 : 3;
      swans.push({ K, boss, x, z, y, yaw: Math.atan2(pl.x - x, pl.z - z), hp, fly, flee: 0, fleeing: false, h: Math.atan2(pl.x - x, pl.z - z),
        vy: 0, cool: rnd(0.5, 1.2), honkT: rnd(0.5, 3), ph: rnd(0, 6), hitT: 0, stun: 0, stuck: 0, side: Math.random() < 0.5 ? -1 : 1,
        speed: (boss ? 4.4 : rnd(2.8, 3.6)), swooped: false, kx: 0, kz: 0 });
      if (boss) G.banner("LE CYGNE NOIR!", "IL VIENT D'AUSTRALIE ET IL EST FACHE", 2200, "boom");
      return true;
    }
    return false;
  }
  function flyOff(s, scored = true) {
    s.flee = 3.5; s.fleeing = true; s.fly = true; s.h = Math.atan2(s.x - pl.x, s.z - pl.z) + rnd(-0.6, 0.6); s.vy = 3.5;
    feathers(s, s.boss ? 90 : 45);
    if (scored) {
      const pts = (s.boss ? 20 : 2) * (s.rico ? 2 : 1); G.addScore(pts); chased++;
      G.pop(`+${pts * 100} ${s.rico ? "RICOCHET!" : WORDS[(Math.random() * WORDS.length) | 0]}`, s.boss ? "big" : "");
      if (s.boss) G.banner("LE CYGNE NOIR S'ENVOLE!", `+${pts * 100}`, 1800, "boom");
      honk(0.9, panOf(s.x, s.z), s.boss); honk(0.6, panOf(s.x, s.z), s.boss, 0.35);
    }
  }
  function feathers(s, n) {
    const sc = s.K.scale, col = s.boss ? [C.black, C.blackL, C.tip] : [C.body, C.tip, C.shade];
    for (let k = 0; k < n; k++) {
      const [a, b, c] = G.sph();
      G.emit(s.x + a * 0.4 * sc, s.y + 0.6 * sc + b * 0.3, s.z + c * 0.4 * sc, a * 2.5, Math.abs(b) * 2 + 0.5, c * 2.5, col[k % col.length], rnd(1.2, 2.4), 0.7, true);
    }
  }
  function hitSwan(s, dmg, p) {
    s.hp -= dmg; s.hitT = 0.15; s.stun = 0.35; s.kx += p.vx * 0.12; s.kz += p.vz * 0.12; s.rico = p.bounces > 0;
    feathers(s, 10);
    if (s.hp <= 0) flyOff(s); else { honk(0.8, panOf(s.x, s.z), s.boss); if (Math.random() < 0.5) G.pop(s.boss ? "KRRROAAK!" : "KWAAAK!", "kwak"); }
  }
  function moveSwan(s, dt) {
    const sc = s.K.scale, dx = pl.x - s.x, dz = pl.z - s.z, d = Math.hypot(dx, dz) || 1e-3;
    s.ph += dt * (s.fly ? 14 : 6);
    if (s.fleeing) {                                      // chased off: up and away
      s.flee -= dt; s.x += Math.sin(s.h) * 9 * dt; s.z += Math.cos(s.h) * 9 * dt; s.y += s.vy * dt; s.yaw = s.h;
      return d;
    }
    if (s.stun > 0) s.stun -= dt;
    if (s.fly) {                                          // turn towards you at a limited rate: swoops and loops
      const want = Math.atan2(dx, dz); let dh = Math.atan2(Math.sin(want - s.h), Math.cos(want - s.h));
      s.h += clamp(dh, -2.4 * dt, 2.4 * dt);
      const v = s.boss ? 11 : 10; s.x += Math.sin(s.h) * v * dt; s.z += Math.cos(s.h) * v * dt;
      const ty = pl.y - 0.5 + clamp(d - 5, 0, 60) * 0.2;
      s.y += (ty - s.y) * Math.min(1, dt * 2.2); s.yaw = s.h;
      if (!s.swooped && d < 1.8 && Math.abs(s.y + 0.5 * sc - (pl.y - 0.5)) < 1.4) {
        s.swooped = true; G.hurt(s.boss ? 14 : 9); hiss(1, 0); honk(1, panOf(s.x, s.z), s.boss); G.pop("KAMIKAZE!", "kwak"); feathers(s, 12);
      }
      if ((s.swooped || d < 2.5) && room(s.x, s.z) && Math.abs(s.y - floorAt(s.x, s.z)) < 2.5) s.fly = false;   // touches down
      return d;
    }
    // on the water or the jetty: straight at you, sidestepping what is in the way
    const inWater = water(s.x, s.z), sp = (inWater ? s.speed : s.speed * 0.8) * (s.stun > 0 ? 0 : 1);
    let mx = dx / d, mz = dz / d;
    if (d > 2.5 && flowDir(s.x, s.z, fd)) { mx = fd.x; mz = fd.z; }
    if (s.stuck > 0.5) { const t = mx; mx = -mz * s.side; mz = t * s.side; if (s.stuck > 1.6) { s.stuck = 0; s.side = -s.side; } }
    const go = d > 1.1 * sc ? 1 : 0, ox = s.x, oz = s.z;
    const vx = mx * sp * go + s.kx, vz = mz * sp * go + s.kz; s.kx *= Math.max(0, 1 - 5 * dt); s.kz *= Math.max(0, 1 - 5 * dt);
    const nx = s.x + vx * dt, nz = s.z + vz * dt;
    if (room(nx, nz)) { s.x = nx; s.z = nz; } else if (room(nx, s.z)) s.x = nx; else if (room(s.x, nz)) s.z = nz;
    const moved = Math.hypot(s.x - ox, s.z - oz);
    if (go && moved < sp * dt * 0.3) s.stuck += dt; else s.stuck = Math.max(0, s.stuck - dt);
    for (const o of swans) {                              // keep a little apart
      if (o === s || o.fly || o.fleeing) continue; const ax = s.x - o.x, az = s.z - o.z, d2 = ax * ax + az * az, m = 0.9 * (sc + o.K.scale) / 2;
      if (d2 < m * m && d2 > 1e-6) { const L = Math.sqrt(d2), p = (m - L) * 0.5; if (room(s.x + ax / L * p, s.z + az / L * p)) { s.x += ax / L * p; s.z += az / L * p; } }
    }
    s.y += (floorAt(s.x, s.z) - s.y) * Math.min(1, dt * 8);
    let dy = Math.atan2(dx, dz) - s.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); s.yaw += dy * Math.min(1, dt * 6);
    s.walk = moved / Math.max(dt, 1e-3);
    // peck and wing-beat when close
    if ((s.cool -= dt) <= 0 && d < 1.6 * sc && Math.abs(s.y - (pl.y - G.EYE)) < 1.3 && s.stun <= 0) {
      s.cool = s.boss ? 0.8 : rnd(1.0, 1.4); s.beat = 0.4;
      G.hurt(s.boss ? 12 : 6); hiss(1, panOf(s.x, s.z));
      if (Math.random() < 0.6) honk(1, panOf(s.x, s.z), s.boss, 0.1);
      const px = dx / d * 0.6, pz = dz / d * 0.6;               // shoved back a little
      if (G.free(pl.x + px, pl.z + pz)) { pl.x += px; pl.z += pz; }
      if (Math.random() < 0.35) G.pop(s.boss ? "KRRROAAK!" : "KWAAAK!", "kwak");
    }
    if (s.beat > 0) s.beat -= dt;
    if (s.y < floorAt(s.x, s.z) - 0.6) s.beat = 0.2;          // scrambling up onto the jetty
    return d;
  }

  // ------------------------------------------------------------ pebbles
  function throwPebble(power) {
    if (ammo < 1) { G.sfx.empty(); coolT = 0.3; return; }
    ammo -= 1; coolT = 0.22; G.hud();
    G.camera.getWorldDirection(fwd); right.crossVectors(fwd, up).normalize();
    const o = G.camera.position.clone().addScaledVector(fwd, 0.5).addScaledVector(right, 0.18); o.y -= 0.12;
    const v = 12 + 20 * power;
    pebbles.push({ x: o.x, y: o.y, z: o.z, vx: fwd.x * v, vy: fwd.y * v + 1.6, vz: fwd.z * v, bounces: 0, t: 0, spin: rnd(0, 6) });
    G.noise(0.16, 700, 2200, 0.8, 0.25); G.kick(0.8);
  }
  const segSphere = (p, ox, oy, oz, cx, cy, cz, r) => {   // segment o -> p against a sphere
    const dx = p.x - ox, dy = p.y - oy, dz = p.z - oz, L2 = dx * dx + dy * dy + dz * dz || 1e-9;
    const t = clamp(((cx - ox) * dx + (cy - oy) * dy + (cz - oz) * dz) / L2, 0, 1);
    const ex = ox + dx * t - cx, ey = oy + dy * t - cy, ez = oz + dz * t - cz;
    return ex * ex + ey * ey + ez * ez < r * r;
  };
  function stepPebbles(dt) {
    for (let k = pebbles.length - 1; k >= 0; k--) {
      const p = pebbles[k], ox = p.x, oy = p.y, oz = p.z;
      p.t += dt; p.vy -= 9.8 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      let gone = p.t > 6;
      for (const s of swans) {
        if (gone || s.fleeing) continue;
        const sc = s.K.scale, hx = s.x + Math.sin(s.yaw) * 0.55 * sc, hz = s.z + Math.cos(s.yaw) * 0.55 * sc;
        if (segSphere(p, ox, oy, oz, hx, s.y + 1.0 * sc, hz, 0.24 * sc)) { bonk(); G.pop("BONK!", "small"); hitSwan(s, 2, p); gone = true; }
        else if (segSphere(p, ox, oy, oz, s.x, s.y + 0.3 * sc, s.z - Math.cos(s.yaw) * 0.05, 0.5 * sc)) { G.sfx.thud(); hitSwan(s, 1, p); gone = true; }
      }
      if (!gone && water(p.x, p.z) && p.y < G.groundAt(p.x, p.z)) {
        const hv = Math.hypot(p.vx, p.vz);
        if (p.bounces < 4 && -p.vy < 0.45 * hv && hv > 6) {          // a flat, fast throw skips
          p.bounces++; p.y = G.groundAt(p.x, p.z) + 0.01; p.vy = -p.vy * 0.55; p.vx *= 0.8; p.vz *= 0.8; plip();
          for (let q = 0; q < 8; q++) G.emit(p.x, p.y, p.z, rnd(-1, 1), rnd(1, 2.5), rnd(-1, 1), q % 2 ? 0xdff4ff : 0x7fd0e0, 0.5, 9.8, false);
          if (p.bounces === 1) G.pop("RICOCHET", "small");
        } else {
          splash(0.6); gone = true;
          for (let q = 0; q < 14; q++) G.emit(p.x, G.groundAt(p.x, p.z), p.z, rnd(-1.5, 1.5), rnd(2, 4), rnd(-1.5, 1.5), q % 2 ? 0xdff4ff : 0x7fd0e0, 0.7, 9.8, false);
        }
      } else if (!gone && !water(p.x, p.z) && G.solid(p.x, p.z, p.y)) {
        gone = true; G.noise(0.05, 2500, 1200, 2, 0.15);
        for (let q = 0; q < 5; q++) G.emit(ox, oy, oz, rnd(-1, 1), rnd(0.5, 2), rnd(-1, 1), q % 2 ? C.stone : C.stoneL, 0.5);
      }
      if (gone) pebbles.splice(k, 1);
    }
  }

  // ------------------------------------------------------------ per frame
  const M = new THREE.Matrix4(), Wm = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), cT = new THREE.Color();
  const zAx = new THREE.Vector3(0, 0, 1);
  function draw(now) {
    const cnt = new Map();
    for (const K of Object.values(KIND)) cnt.set(K, 0);
    for (const s of swans) {
      const K = s.K, i = cnt.get(K); if (i >= K.max) continue; cnt.set(K, i + 1);
      const sc = K.scale, wob = s.fly ? 0 : Math.sin(now / 260 + s.ph) * 0.04, tilt = s.fly || s.fleeing ? 1.0 : 0;
      Q.setFromAxisAngle(up, s.yaw); if (tilt) Q.multiply(new THREE.Quaternion().setFromAxisAngle(V.set(1, 0, 0), tilt));
      M.compose(V.set(s.x, s.y + wob, s.z), Q, S.setScalar(sc));
      K.mBody.setMatrixAt(i, M);
      const fl = s.hitT > 0 ? 2.2 : 1; cT.setRGB(fl, fl, fl); K.mBody.setColorAt(i, cT);
      // wings: flapping in flight, raised and shaking when angry, a beat when pecking
      const a = s.fly || s.fleeing ? 0.3 + Math.sin(s.ph) * 0.9 : s.beat > 0 ? 0.8 + Math.sin(now / 40) * 0.45 : 1.05 + Math.sin(now / 90 + s.ph) * 0.08 * Math.min(1, (s.walk || 0) / 2);
      for (const [side, mesh] of [[1, K.mR], [-1, K.mL]]) {
        Wm.makeRotationAxis(zAx, side * a); Wm.setPosition(side * 0.22, 0.38, 0.1);
        mesh.setMatrixAt(i, M.clone().multiply(Wm)); mesh.setColorAt(i, cT);
      }
    }
    for (const K of Object.values(KIND)) {
      const n = cnt.get(K); for (const m of [K.mBody, K.mL, K.mR]) { m.count = n; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    }
    let n = 0;
    for (const p of pebbles) { Q.setFromAxisAngle(up, p.spin + p.t * 12); M.compose(V.set(p.x, p.y, p.z), Q, S.setScalar(1.3)); pebMesh.setMatrixAt(n++, M); if (n >= MAXP) break; }
    pebMesh.count = n; pebMesh.instanceMatrix.needsUpdate = true;
    if (idle.visible) {
      idle.position.set(home.x, G.surfaceAt(home.x, home.z) + Math.abs(Math.sin(now / 300)) * 0.08, home.z);
      idle.rotation.y = Math.sin(now / 1400) * 1.2 + Math.atan2(pl.x - home.x, pl.z - home.z) * 0.5;
    }
    if (fondue.visible) { fondue.rotation.y = now / 600; fondue.position.y = G.surfaceAt(fondue.position.x, fondue.position.z) + 0.7 + Math.sin(now / 350) * 0.12; }
  }
  function update(dt, now) {
    const play = G.mode() === "play";
    if (!active) {
      homeCool = Math.max(0, homeCool - dt);
      const dHome = Math.hypot(home.x - pl.x, home.z - pl.z);
      if (homeCool <= 0 && dHome > 6) idle.visible = true;
      if (idle.visible && play && dt) {
        if ((honkT -= dt) <= 0) { honkT = rnd(2.5, 6); if (dHome < 70) honk(clamp(12 / dHome, 0.05, 0.7), panOf(home.x, home.z)); }
        if (dHome < 30 && Math.random() < dt * 6) G.emit(home.x + rnd(-0.8, 0.8), G.surfaceAt(home.x, home.z) + rnd(0.3, 1.6), home.z + rnd(-0.8, 0.8), 0, 1.2, 0, 0xf6f3ea, 0.8, 0, false);
        if (dHome < 2.6) enter();
      }
      for (let k = swans.length - 1; k >= 0; k--) { const s = swans[k]; moveSwan(s, dt); if (s.flee <= 0) swans.splice(k, 1); }
      stepPebbles(dt); draw(now); return;
    }
    if (dt && play) {
      if ((flowT -= dt) <= 0) { flowT = 0.4; updateFlow(); }
      if ((regenT -= dt) <= 0) { regenT = REGEN; if (ammo < AMMO) { ammo++; G.hud(); } }
      coolT -= dt;
      if (pressed) charge = Math.min(0.8, charge + dt);
      if (pressed && !G.firing()) { pressed = false; if (coolT <= 0) throwPebble(charge / 0.8); charge = 0; }
      if (restT > 0) restT -= dt;
      else if ((spawnT -= dt) <= 0 && swans.filter(s => !s.fleeing).length < 8 && toSwim + toFly + toBoss > 0) {
        const kind = toBoss && toSwim <= 3 ? "boss" : toFly && (Math.random() < 0.4 || !toSwim) ? "fly" : toSwim ? "swim" : "boss";
        if (spawn(kind)) { if (kind === "boss") toBoss--; else if (kind === "fly") toFly--; else toSwim--; }
        spawnT = rnd(1.0, 2.4);
      }
      // nasty honks from the pack
      if ((honkT -= dt) <= 0) {
        honkT = rnd(0.5, 1.4);
        const live = swans.filter(s => !s.fleeing); const s = live[(Math.random() * live.length) | 0];
        if (s) { const d = Math.hypot(s.x - pl.x, s.z - pl.z); honk(clamp(10 / d, 0.1, 1), panOf(s.x, s.z), s.boss); if (Math.random() < 0.4) honk(clamp(8 / d, 0.1, 1), panOf(s.x, s.z), s.boss, 0.4); if (d < 6) hiss(0.7, panOf(s.x, s.z)); }
      }
      if (fondueOn && Math.hypot(fondue.position.x - pl.x, fondue.position.z - pl.z) < 1.9) {
        fondueOn = false; fondue.visible = false; G.heal(40); G.sfx.gulp(); G.flash(0xf2d36b, 0.35);
        G.banner("FONDUE!", "+40 · OFFERTE PAR LA BUVETTE", 1600);
      }
      if (Math.hypot(home.x - pl.x, home.z - pl.z) > FLEE_R) { leave("fled"); draw(now); return; }
    }
    for (let k = swans.length - 1; k >= 0; k--) {
      const s = swans[k]; s.hitT -= dt;
      if (dt && play) {
        const d = moveSwan(s, dt);
        // no closer for 7 s (a corner the flow field can't see out of): it gives up and another comes
        if (!s.fly && !s.fleeing) { if (d < (s.bestD ?? 1e9) - 2) { s.bestD = d; s.bestT = 0; } else if ((s.bestT = (s.bestT || 0) + dt) > 7 && d > 4) { swans.splice(k, 1); if (s.boss) toBoss++; else toSwim++; continue; } }
      }
      if (s.fleeing && s.flee <= 0) { swans.splice(k, 1); continue; }
      if (dt && play && !s.fleeing && (s.honkT -= dt) <= 0) s.honkT = rnd(2, 5);
    }
    if (dt && play) stepPebbles(dt);
    if (dt && play && restT <= 0 && toSwim + toFly + toBoss === 0 && !swans.some(s => !s.fleeing)) {
      waveI++;
      if (waveI >= WAVES.length) leave("win"); else startWave(2.5);
    }
    draw(now);
  }

  return {
    get active() { return active; },
    get ammo() { return ammo; },
    get charge() { return charge; },
    get wave() { return waveI + 1; },
    home, vmGeo,
    update,
    press() { if (active && G.mode() === "play") pressed = true; },
    knockout() { leave("plouf"); },
    dots(dot) { for (const s of swans) if (!s.fleeing) dot(s.x, s.z, s.boss ? "#c23a22" : "#f6f3ea", s.boss ? 4 : 3); if (idle.visible) dot(home.x, home.z, "#f6f3ea", 4); if (fondueOn) dot(fondue.position.x, fondue.position.z, "#f2d36b", 3); },
    reset() { if (active) { active = false; G.onExit(); } swans.length = 0; pebbles.length = 0; homeCool = 0; idle.visible = true; fondue.visible = fondueOn = false; pressed = false; charge = 0; },
    warm(M0) { for (const K of Object.values(KIND)) for (const m of [K.mBody, K.mL, K.mR]) { m.count = 1; m.setMatrixAt(0, M0); m.instanceMatrix.needsUpdate = true; } pebMesh.count = 1; pebMesh.setMatrixAt(0, M0); },
    unwarm() { for (const K of Object.values(KIND)) for (const m of [K.mBody, K.mL, K.mR]) m.count = 0; pebMesh.count = 0; },
    debug: { swans, pebbles, spawn, enter, leave, get waveI() { return waveI; }, set waveI(v) { waveI = v; } },
    dispose() {
      for (const K of Object.values(KIND)) for (const m of [K.mBody, K.mL, K.mR]) { scene.remove(m); m.dispose(); }
      for (const o of [idle, pebMesh, fondue]) { scene.remove(o); o.dispose?.(); }
      for (const g of geos) g.dispose();
    },
  };
}
