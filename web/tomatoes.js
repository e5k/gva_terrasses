// "Tomates pourries": a side game inside the street shooter (shooter.js), in front of the Hôtel de Ville, where the
// Grand Conseil (the cantonal parliament) sits. A crate of rotten tomatoes waits on the Ancien Arsenal side of the
// rue de l'Hôtel-de-Ville, the usher stands at the door in his red-and-yellow mantle. Walk up to the crate and the
// session ends: for 75 seconds fictional deputies (men and women, no real person) walk out of the door and down the
// street, and you throw tomatoes at them. Click to throw, hold to throw further. Each hit gets a line.
// Points: body 1, face 2, LA PRESIDENTE (once per round, chain of office) 5, the usher -3 ("il fait son travail"),
// five hits in a row without a miss = SAUCE BOLOGNAISE! (+10), and at the end 2 per deputy you hit.
// A deputy hit twice runs for it, briefcase or hands over the head.
//
// Everything is made once; shooter.js passes its helpers in G and calls update() every frame.
import { ROSTER, polParts } from "./politicians.js";

const ROUND = 75, FLEE_R = 45, MAXT = 24, MAXD = 90, COOL = 0.3, MAX_OUT = 9, SHOW_D = 260;
// Rue de l'Hôtel-de-Ville (SITG CAD_ADRESSE, LV95): n° 2 is the Hôtel de Ville door, the street runs NW-SE
const DOOR = [2500292.7, 1117440.53], MID = [2500299, 1117443], ENDS = [[2500288, 1117466], [2500328, 1117412]];
const CRATE = [2500302.5, 1117448];
const RED = 0xc8321e, ROT = 0x6b4a1e, STALK = 0x4a7a2a, JUICE = 0xa8241a, SEEDS = 0xe8c23a;
const SPLAT = ["SPLOTCH!", "SCHPLAF!", "FLOC!", "PLOTCH!", "SPLATCH!"];
const LINES = [
  "MOTION URGENTE!", "JE DEMANDE LE RENVOI EN COMMISSION!", "POINT D'ORDRE, MADAME LA PRESIDENTE!", "C'EST BIO AU MOINS?",
  "MON COSTUME A 3000 BALLES!", "REFERENDUM! REFERENDUM!", "ATTEINTE A LA SEPARATION DES POUVOIRS!", "SUSPENSION DE SEANCE!",
  "JE DEPOSE UN AMENDEMENT!", "CA, C'EST PAS DANS LE BUDGET!", "ET MA PRIME D'ASSURANCE MALADIE?", "C'EST LA FAUTE AUX FRONTALIERS!",
  "PAS AVANT LES ELECTIONS!", "ELLE EST DE SAISON AU MOINS?", "MANQUE UN PEU DE SEL...", "QUESTION ECRITE URGENTE!",
  "JE N'AI AUCUN SOUVENIR DE CETTE TOMATE", "SOUS CALVIN, ON NE JETAIT QUE DES PIERRES!", "TRANSMIS A LA COMMISSION DES FINANCES!",
  "ON EN REPARLE A LA BUVETTE!", "PRODUIT LOCAL? ALORS CA VA.", "CE N'EST PAS UNE TOMATE, C'EST UN SIGNAL POLITIQUE!",
  "JE VOTE CONTRE!", "ABSTENTION!", "C'EST QUEL PARTI QUI A LANCE CA?", "TOUT CA POUR UNE TRAVERSEE DE LA RADE!",
  "JE SAISIS LA COUR DES COMPTES!", "MON DISCOURS ETAIT SI BEAU...", "LE PEUPLE A PARLE. ET IL VISE BIEN.",
];
const FACE = ["EN PLEINE FIGURE!", "MON BRUSHING!", "J'EN AI DANS LE NEZ!", "CA PIQUE LES YEUX!", "LE DEBAT EST CLOS!"];
const GLASSES = ["MES LUNETTES!", "JE NE VOIS PLUS LE BUDGET!"];
const FLEE = ["SAUVE QUI PEUT!", "AU SECOURS, LE PEUPLE!", "DEMOCRATIE DIRECTE, OUI, MAIS PAS COMME CA!", "J'AI UNE SEANCE DE COMMISSION!", "TAXI!"];
const PRES = ["SILENCE DANS LES TRIBUNES!", "LA SEANCE EST... SUSPENDUE!", "HUISSIER! HUISSIER!", "JE VOUS RETIRE LA PAROLE!"];
const USHER = ["PAS L'HUISSIER! IL FAIT SON TRAVAIL!", "MON MANTEAU AUX COULEURS DU CANTON!", "C'EST UN UNIFORME OFFICIEL!"];
// extra deputies, on top of the delegates of the Place des Nations
const MORE = [
  { f: 0, skin: "white", hair: ["auburn", "short"], suit: 0x3f4a2a, tie: 0xe8c23a, glasses: 1 },
  { f: 1, skin: "white", hair: ["brown", "bun"], suit: 0x4a3f6e, tie: 0xf4f1e8, case: 1 },
  { f: 0, skin: "asian", hair: ["grey", "bald"], suit: 0x1f2c4a, tie: 0xc23a22, case: 1 },
  { f: 1, skin: "dark", hair: ["black", "short"], suit: 0x2f8a52, tie: 0xf2e6c8, glasses: 1 },
];
const PRESIDENT = { f: 1, skin: "white", hair: ["grey", "bob"], suit: 0x2a2a30, tie: 0xf4f1e8, skirt: 1, chain: 1, pearls: 1 };
const HUISSIER = { f: 0, skin: "white", hair: ["brown", "short"], suit: 0x15181a, tie: 0x15181a, cape: [0xc23a22, 0xe8c23a] };

export function makeTomatoes(G) {
  const { THREE, scene, vox, toon, rnd, clamp, pl } = G;
  const pick = a => a[(Math.random() * a.length) | 0];
  const geos = [], mk = list => { const g = vox(list); geos.push(g); return g; };
  const sc = ([e, n]) => G.lv(e, n);

  // ------------------------------------------------------------ the place
  const snap = ([x, z]) => G.nearestReach(Math.round(x), Math.round(z));
  const [dx0, dz0] = sc(DOOR), [mx, mz] = sc(MID);
  const nx = mx - dx0, nz = mz - dz0, nl = Math.hypot(nx, nz), N = [nx / nl, nz / nl];            // out of the door
  const door = (() => { for (let d = 0.5; d < 6; d += 0.25) { const x = dx0 + N[0] * d, z = dz0 + N[1] * d; if (free(x, z)) return [x, z]; } return snap([dx0, dz0]); })();
  const ends = ENDS.map(sc);
  // the door of the Hôtel de Ville on the façade behind that spot: oak double door in a stone frame, the Geneva flag above
  const wallD = (() => { for (let d = 0; d < 4; d += 0.1) if (!G.free(door[0] - N[0] * d, door[1] - N[1] * d)) return d; return 0.5; })();
  const OAK = 0x4a2e1a, OAK2 = 0x5e3b22, STONE = 0xcfc2a6, IRON = 0x2a2a2a, GE_R = 0xc23a22, GE_Y = 0xe8c23a;
  const doorList = [[-1.6, 0, -0.1, 1.6, 0.25, 0.5, STONE], [-1.5, 0, 0.02, -1.15, 3.9, 0.2, STONE], [1.15, 0, 0.02, 1.5, 3.9, 0.2, STONE],
    [-1.5, 3.6, 0.02, 1.5, 4.1, 0.2, STONE], [-0.35, 3.75, 0.2, 0.35, 4.15, 0.26, STONE],
    [-1.15, 0.25, 0, -0.02, 3.6, 0.08, OAK], [0.02, 0.25, 0, 1.15, 3.6, 0.08, OAK], [-0.02, 0.25, 0, 0.02, 3.6, 0.06, IRON]];
  for (const x of [-0.95, -0.4, 0.2, 0.75]) for (const y of [0.55, 1.65, 2.75]) doorList.push([x, y, 0.08, x + 0.2, y + 0.75, 0.11, OAK2]);
  doorList.push([-0.22, 1.5, 0.08, -0.1, 1.62, 0.14, 0xd9a93a], [0.1, 1.5, 0.08, 0.22, 1.62, 0.14, 0xd9a93a]);
  doorList.push([-0.03, 4.1, 0.1, 0.03, 6.3, 0.16, IRON], [0.03, 5.3, 0.12, 0.9, 6.2, 0.14, GE_Y], [0.9, 5.3, 0.12, 1.77, 6.2, 0.14, GE_R],
    [0.35, 5.6, 0.14, 0.6, 5.95, 0.15, 0x15181a], [1.2, 5.55, 0.14, 1.4, 5.65, 0.15, GE_Y], [1.25, 5.65, 0.14, 1.32, 6.0, 0.15, GE_Y]);   // eagle and key, roughly
  const doorMesh = new THREE.Mesh(mk(doorList), toon({ emissive: 0x7a7a7a })); scene.add(doorMesh);
  { const x = door[0] - N[0] * (wallD - 0.25), z = door[1] - N[1] * (wallD - 0.25); doorMesh.position.set(x, G.groundAt(door[0], door[1]), z); doorMesh.rotation.y = Math.atan2(N[0], N[1]); }
  const [hx, hz] = snap(sc(CRATE)), home = { x: hx, z: hz };
  function free(x, z, r = 0.3) { return G.free(x, z) && G.free(x + r, z) && G.free(x - r, z) && G.free(x, z + r) && G.free(x, z - r); }

  // ------------------------------------------------------------ models
  const tomato = (s = 1, rot = true) => {
    const b = [[-0.1, -0.08, -0.1, 0.1, 0.08, 0.1, RED], [-0.07, -0.1, -0.07, 0.07, 0.1, 0.07, RED], [-0.12, -0.05, -0.06, 0.12, 0.05, 0.06, RED],
      [-0.06, -0.05, -0.12, 0.06, 0.05, 0.12, RED], [-0.02, 0.1, -0.02, 0.02, 0.14, 0.02, STALK], [-0.06, 0.09, -0.015, 0.06, 0.11, 0.015, STALK],
      [-0.015, 0.09, -0.06, 0.015, 0.11, 0.06, STALK]];
    if (rot) b.push([0.06, -0.03, 0.095, 0.11, 0.04, 0.105, ROT], [-0.11, 0.0, -0.04, -0.105, 0.05, 0.02, ROT], [-0.03, -0.105, -0.03, 0.02, -0.095, 0.03, ROT]);
    return b.map(q => [...q.slice(0, 6).map(v => v * s), q[6]]);
  };
  // the crate: a wooden cagette heaped with tomatoes, on two stacked pallets of planks
  const W1 = 0xb88a52, W2 = 0x8a6234;
  const crateList = [[-0.6, 0, -0.4, 0.6, 0.12, 0.4, W2], [-0.6, 0.12, -0.4, 0.6, 0.2, 0.4, W1],
    [-0.55, 0.2, -0.38, 0.55, 0.26, 0.38, W2], [-0.55, 0.26, -0.38, -0.5, 0.62, 0.38, W1], [0.5, 0.26, -0.38, 0.55, 0.62, 0.38, W1],
    [-0.55, 0.26, -0.38, 0.55, 0.62, -0.33, W1], [-0.55, 0.26, 0.33, 0.55, 0.62, 0.38, W1], [-0.55, 0.4, 0.38, 0.55, 0.46, 0.4, W2], [-0.55, 0.4, -0.4, 0.55, 0.46, -0.38, W2]];
  for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) for (const q of tomato(1.05, (i + j) % 2 === 0)) {
    const a = -0.4 + i * 0.2, b = -0.22 + j * 0.22, y = 0.62 + ((i * 7 + j * 3) % 4) * 0.025;
    crateList.push([q[0] + a, q[1] + y, q[2] + b, q[3] + a, q[4] + y, q[5] + b, q[6]]);
  }
  const crate = new THREE.Mesh(mk(crateList), toon({ emissive: 0x6a6a6a })); crate.castShadow = true; scene.add(crate);
  crate.position.set(hx, G.groundAt(hx, hz), hz); crate.rotation.y = Math.atan2(N[0], N[1]);
  const mat = toon({ emissive: 0x8a8a8a });
  const flyMesh = new THREE.InstancedMesh(mk(tomato(1.25)), mat, MAXT); flyMesh.count = 0; flyMesh.frustumCulled = false; flyMesh.castShadow = true; scene.add(flyMesh);
  // squashed tomato on the cobbles
  const decGeo = mk([[-0.3, 0, -0.2, 0.3, 0.02, 0.2, JUICE], [-0.2, 0, -0.3, 0.2, 0.02, 0.3, JUICE], [-0.14, 0, -0.14, 0.14, 0.05, 0.14, RED],
    [0.32, 0, 0.05, 0.42, 0.015, 0.14, JUICE], [-0.45, 0, -0.18, -0.36, 0.015, -0.1, JUICE], [0.04, 0.05, 0.02, 0.08, 0.06, 0.05, SEEDS], [-0.08, 0.05, -0.06, -0.05, 0.06, -0.03, SEEDS]]);
  const decMat = toon({ emissive: 0x6a6a6a, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const decMesh = new THREE.InstancedMesh(decGeo, decMat, MAXD); decMesh.count = 0; decMesh.frustumCulled = false; decMesh.receiveShadow = true; scene.add(decMesh);
  // tomato pulp stuck on a suit or a face: a lump with runs, half out of the surface it lands on
  const stainGeo = mk([[-0.07, -0.06, -0.05, 0.07, 0.06, 0.05, JUICE], [-0.05, -0.08, -0.04, 0.05, 0.08, 0.06, RED], [-0.09, -0.03, -0.03, 0.09, 0.04, 0.045, JUICE],
    [-0.015, -0.16, -0.02, 0.025, -0.06, 0.035, JUICE], [0.03, -0.12, -0.02, 0.055, -0.05, 0.03, JUICE], [0.01, 0.0, 0.05, 0.035, 0.02, 0.07, SEEDS]]);
  const stainMat = toon({ emissive: 0xb0b0b0 });
  // the tomato in your hand
  const vmGeo = mk([...tomato(0.36).map(b => [b[0], b[1] + 0.03, b[2] - 0.09, b[3], b[4] + 0.03, b[5] - 0.09, b[6]]),
    [-0.032, -0.13, -0.08, 0.032, -0.02, -0.01, 0xf0c49c], [-0.04, -0.045, -0.115, -0.025, 0.0, -0.06, 0xf0c49c]]);

  // ------------------------------------------------------------ people
  const pmat = toon(), hitMat = toon({ emissive: 0xc23a22 });
  function rig(R) {
    const P = polParts(THREE, R), root = new THREE.Group(), s = R.f ? 0.95 : 1;
    const m = (g, x, y, z) => { const o = new THREE.Mesh(g, pmat); o.position.set(x, y, z); o.castShadow = true; root.add(o); return o; };
    const body = m(mk(P.body), 0, 0, 0), head = m(mk(P.head), 0, 1.47, 0);
    const armL = m(mk(P.armL), -0.31, 1.41, 0), armR = m(mk(P.armR), 0.31, 1.41, 0);
    const lg = mk(P.leg), legL = m(lg, -0.11, 0.9, 0), legR = m(lg, 0.11, 0.9, 0);
    root.scale.setScalar(s); root.visible = false; scene.add(root);
    return { R, s, root, body, head, armL, armR, legL, legR, meshes: [body, head, armL, armR, legL, legR], stains: [],
      x: 0, z: 0, y: 0, yaw: 0, state: "in", t: 0, t0: 1, walk: 0, ph: rnd(0, 6), hits: 0, hitT: 0, voice: R.f ? rnd(200, 240) : rnd(105, 135) };
  }
  const deps = [...ROSTER, ...MORE].map(rig).slice(0, G.touch ? 8 : 12);
  const pres = rig(PRESIDENT), usher = rig(HUISSIER);
  const all = [...deps, pres, usher];
  const [ux, uz] = (() => { const sx = -N[1], sz = N[0]; for (const k of [1.6, -1.6, 2.2, -2.2, 3]) { const x = door[0] + sx * k + N[0] * 0.3, z = door[1] + sz * k + N[1] * 0.3; if (free(x, z, 0.25)) return [x, z]; } return [door[0] + N[0] * 1.5, door[1] + N[1] * 1.5]; })();
  Object.assign(usher, { x: ux, z: uz, y: G.surfaceAt(ux, uz), yaw: Math.atan2(N[0], N[1]), state: "guard" });

  // ------------------------------------------------------------ sound
  const fx = () => G.audioIO();
  const panOf = (x, z) => { const y = G.yaw(), rx = Math.cos(y), rz = Math.sin(y); return clamp(((x - pl.x) * rx + (z - pl.z) * rz) / Math.max(4, Math.hypot(x - pl.x, z - pl.z)), -1, 1); };
  const volOf = p => clamp(10 / Math.max(1, Math.hypot(p.x - pl.x, p.z - pl.z)), 0, 1);
  // a voice: a sawtooth through two formant filters, gliding between vowels (as at the Place des Nations)
  function voice(p, segs, gain = 0.34) {
    const A = fx(), vol = volOf(p); if (!A || vol < 0.04) return;
    const { ac, master } = A, t = ac.currentTime, dur = segs.reduce((s, q) => s + q.d, 0);
    const g = ac.createGain(), pn = ac.createStereoPanner(); pn.pan.value = panOf(p.x, p.z);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain * vol, t + 0.03);
    g.gain.setValueAtTime(gain * vol, t + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); g.connect(pn).connect(master);
    const o = ac.createOscillator(); o.type = "sawtooth";
    const f1 = ac.createBiquadFilter(), f2 = ac.createBiquadFilter(), m2 = ac.createGain(); f1.type = f2.type = "bandpass"; f1.Q.value = 5; f2.Q.value = 8; m2.gain.value = 0.5;
    o.connect(f1).connect(g); o.connect(f2).connect(m2).connect(g);
    let at = t; o.frequency.setValueAtTime(p.voice * segs[0].p, t); f1.frequency.setValueAtTime(segs[0].f1, t); f2.frequency.setValueAtTime(segs[0].f2, t);
    for (const q of segs) { at += q.d; o.frequency.linearRampToValueAtTime(p.voice * q.p, at); f1.frequency.linearRampToValueAtTime(q.f1, at); f2.frequency.linearRampToValueAtTime(q.f2, at); }
    o.start(t); o.stop(t + dur + 0.05);
  }
  const outraged = p => voice(p, [{ d: 0.05, p: 1.3, f1: 400, f2: 800 }, { d: 0.16, p: 2.1, f1: p.R.f ? 850 : 700, f2: 1150 }, { d: 0.3, p: 1.4, f1: 500, f2: 900 }]);
  const blah = p => voice(p, [{ d: 0.12, p: 1, f1: 700, f2: 1200 }, { d: 0.1, p: 1.2, f1: 300, f2: 2200 }, { d: 0.14, p: 1.05, f1: 650, f2: 1000 },
    { d: 0.1, p: 1.25, f1: 350, f2: 1900 }, { d: 0.2, p: 0.9, f1: 600, f2: 950 }], 0.2);
  const whoosh = () => G.noise(0.2, 600, 1800, 0.8, 0.22);
  const squelch = (vol = 1, pan = 0) => { G.noise(0.22, 1100, 180, 0.8, 0.6 * vol, "lowpass", pan); G.noise(0.08, 2600, 900, 1.2, 0.2 * vol, "bandpass", pan); G.tone(190, 0.1, 0.12 * vol, "sine", 0, pan, 70); };
  const buzz = () => { const A = fx(); if (A && Math.hypot(home.x - pl.x, home.z - pl.z) < 6) G.tone(rnd(190, 240), 0.25, 0.025, "sawtooth", 0, panOf(home.x, home.z), rnd(200, 260)); };

  // ------------------------------------------------------------ deputies
  const near = p => Math.hypot(p.x - pl.x, p.z - pl.z);
  const say = (p, text, cls = "kwak") => { if (near(p) < 35) G.pop(text, cls); };
  function clearStains(p) { for (const s of p.stains) s.parent.remove(s); p.stains.length = 0; }
  function comeOut(p) {
    clearStains(p); p.hits = 0; p.root.visible = true;
    const e = ends[Math.random() < 0.5 ? 0 : 1], j = rnd(-1.4, 1.4);
    p.path = [[mx + rnd(-1, 1) - N[1] * j, mz + rnd(-1, 1) + N[0] * j], [e[0] + rnd(-1.5, 1.5), e[1] + rnd(-1.5, 1.5)]];
    p.x = door[0]; p.z = door[1]; p.y = G.surfaceAt(p.x, p.z); p.yaw = Math.atan2(N[0], N[1]);
    p.speed = rnd(1.0, 1.35); p.state = "walk"; p.t = 0; p.chatT = rnd(1, 5);
  }
  function setState(p, s, t) { p.state = s; p.t = t; p.t0 = t; }
  function walkTo(p, v, dt) {
    const w = p.path[0]; if (!w) return 0;
    const dx = w[0] - p.x, dz = w[1] - p.z, d = Math.hypot(dx, dz);
    if (d < 0.6) { p.path.shift(); return 0; }
    let ax = dx / d, az = dz / d;
    for (const o of all) if (o !== p && o.root.visible) { const ex = p.x - o.x, ez = p.z - o.z, L = Math.hypot(ex, ez); if (L < 0.8 && L > 1e-3) { ax += ex / L * 0.7; az += ez / L * 0.7; } }
    const dp = near(p); if (dp < 1.2) { ax += (p.x - pl.x) / (dp || 1); az += (p.z - pl.z) / (dp || 1); }
    const L = Math.hypot(ax, az) || 1, sx = ax / L * v * dt, sz = az / L * v * dt;
    if (free(p.x + sx, p.z + sz, 0.25)) { p.x += sx; p.z += sz; }
    else if (free(p.x + sx, p.z, 0.25)) p.x += sx;
    else if (free(p.x, p.z + sz, 0.25)) p.z += sz;
    else { p.x += dx / d * v * dt; p.z += dz / d * v * dt; }      // wedged: squeeze along (a few cm into a wall beats getting stuck)
    let dy = Math.atan2(ax, az) - p.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); p.yaw += dy * Math.min(1, dt * 6);
    return v;
  }
  function step(p, dt) {
    p.t -= dt; p.hitT -= dt; let moving = 0;
    if (p.state === "walk" || p.state === "flee") {
      moving = walkTo(p, p.state === "flee" ? 3.6 : p.speed, dt);
      if (!p.path.length) { p.state = "in"; p.root.visible = false; clearStains(p); return; }
      if (p.state === "walk" && (p.chatT -= dt) <= 0) { p.chatT = rnd(4, 9); blah(p); }
    } else if (p.state === "hit") {
      if (p.t <= 0) {
        if (p.hits >= 2 || p === pres) { p.state = "flee"; say(p, pick(FLEE), "small"); }
        else { p.state = "walk"; p.speed = Math.min(1.9, p.speed + 0.35); }
      }
    } else if (p.state === "guard") {
      let dy = Math.atan2(pl.x - p.x, pl.z - p.z) - p.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      if (near(p) < 12 && p.t <= 0) p.yaw += dy * Math.min(1, dt * 2);
    }
    p.walk = moving; p.y += (G.surfaceAt(p.x, p.z) - p.y) * Math.min(1, dt * 10);
  }
  function pose(p, now) {
    const { root, body, head, armL, armR, legL, legR } = p;
    root.position.set(p.x, p.y, p.z); root.rotation.set(0, p.yaw, 0);
    const run = p.state === "flee", sw = Math.min(1, p.walk / 1.2), ph = now / (run ? 95 : 190) + p.ph, s = Math.sin(ph);
    let lean = run ? 0.25 : 0, hx = 0, hy = 0, hz = 0, aL = -s * 0.35 * sw, aR = s * 0.35 * sw, zL = 0.06, zR = -0.06;
    const kL = s * (run ? 0.9 : 0.5) * sw, kR = -s * (run ? 0.9 : 0.5) * sw, bob = Math.abs(Math.cos(ph)) * (run ? 0.08 : 0.04) * sw;
    if (p.state === "walk" && p.chatT > 0 && p.chatT < 0.8) { aR = -0.9; zR = -0.3; }             // making a point
    if (p.state === "hit") {                               // reels back, then wipes the face with a hand
      const k = 1 - p.t / p.t0, b = Math.max(0, 1 - k * 4);
      lean = -0.25 * b; hx = -0.4 * b + 0.25 * (1 - b); aR = -2.2 * (1 - b); zR = 0.35 * (1 - b) + Math.sin(now / 70) * 0.15 * (1 - b);
      aL = -0.5; zL = -0.5 * b; hz = Math.sin(now / 90) * 0.15 * (1 - b);
    }
    if (run) { aL = aR = -2.9; zL = -0.25; zR = 0.25; hx = 0.15; }   // hands (and briefcase) over the head
    if (p.state === "guard") { aL = -0.15; aR = -0.15; zL = 0.15; zR = -0.15; hy = Math.sin(now / 1300) * 0.15;
      if (p.t > 0) { const k = p.t / p.t0; aR = -2.4 * k; zR = 0.4 * k; hz = Math.sin(now / 80) * 0.2 * k; lean = -0.1 * k; } }
    root.position.y += bob;
    body.rotation.x = lean; head.rotation.set(hx + lean, hy, hz);
    head.position.set(0, 1.47 * Math.cos(lean), 1.47 * Math.sin(lean));
    armL.position.set(-0.31, 1.41 * Math.cos(lean), 1.41 * Math.sin(lean)); armR.position.set(0.31, 1.41 * Math.cos(lean), 1.41 * Math.sin(lean));
    armL.rotation.set(aL + lean, 0, zL); armR.rotation.set(aR + lean, 0, zR);
    legL.rotation.set(kL, 0, 0); legR.rotation.set(kR, 0, 0);
    const m = p.hitT > 0 ? hitMat : pmat; for (const o of p.meshes) o.material = m;
  }
  // a lump of pulp stuck where it hit, snapped onto the jacket or the face
  const V = new THREE.Vector3();
  function stain(p, part, x, y, z) {
    if (p.stains.length >= 8) { const o = p.stains.shift(); o.parent.remove(o); }
    p.root.updateMatrixWorld(true); part.worldToLocal(V.set(x, y, z));
    const hw = part === p.head ? 0.15 : 0.25, hd = part === p.head ? 0.15 : 0.14;
    const y0 = part === p.head ? 0.02 : 0.9, y1 = part === p.head ? 0.3 : 1.42;
    V.y = clamp(V.y, y0, y1);
    if (Math.abs(V.x) / hw > Math.abs(V.z) / hd) { V.x = Math.sign(V.x) * hw; V.z = clamp(V.z, -hd, hd); } else { V.z = Math.sign(V.z) * hd; V.x = clamp(V.x, -hw, hw); }
    const o = new THREE.Mesh(stainGeo, stainMat); o.position.copy(V); o.rotation.set(0, Math.abs(V.x) >= hw ? Math.sign(V.x) * Math.PI / 2 : V.z < 0 ? Math.PI : 0, rnd(-0.4, 0.4));
    const k = part === p.head ? 0.95 : 1.35; o.scale.setScalar(k); part.add(o); p.stains.push(o);
  }

  // ------------------------------------------------------------ state
  const flying = [], decals = [];
  let active = false, timeLeft = 0, combo = 0, coolT = 0, homeCool = 0, pressed = false, charge = 0, score0 = 0, away = true;
  let spawnT = 0, presOut = false, sauced = new Set(), bolo = 0, greeted = false, flyT = 0;
  const fwd = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);

  function enter() {
    active = true; timeLeft = ROUND; combo = 0; coolT = 0; pressed = false; charge = 0; flying.length = 0; score0 = G.score(); away = false;
    spawnT = 1.2; presOut = false; sauced = new Set(); bolo = 0;
    for (const p of deps) { p.state = "in"; p.root.visible = false; } pres.state = "in"; pres.root.visible = false;
    G.onEnter(vmGeo); G.sfx.wave();
    G.banner("TOMATES POURRIES!", G.touch ? "LA SEANCE EST LEVEE · FEU: LANCER · MAINTENIR = PLUS LOIN" : "LA SEANCE EST LEVEE · CLIC: LANCER · MAINTENIR = PLUS LOIN", 3200, "rocket");
    say(usher, "MESDAMES ET MESSIEURS LES DEPUTES!", "small");
  }
  function leave(how) {
    active = false; pressed = false; charge = 0; homeCool = 6;
    G.onExit();
    if (how === "done") {
      const n = sauced.size; G.addScore(2 * n); G.heal(100);
      G.sfx.fanfare(); setTimeout(() => G.sfx.fanfare(), 700); G.flash(0xc8321e, 0.3);
      const title = n >= 10 ? "TOMATE D'OR!" : n >= 5 ? "TOMATE D'ARGENT!" : "TOMATE DE BRONZE!";
      G.banner(title, `+${(G.score() - score0) * 100} · ${n} DEPUTE${n === 1 ? "" : "S"} A LA SAUCE${bolo ? ` · ${bolo} BOLOGNAISE${bolo === 1 ? "" : "S"}` : ""}`, 7000, "award");
      const t = G.q(".sbanner"), cv = document.createElement("canvas"); cv.className = "strophy"; cv.width = cv.height = 96; t.prepend(cv);
      const g = cv.getContext("2d"), gold = n >= 10 ? "#e8c23a" : n >= 5 ? "#c9ced2" : "#b87333";
      for (const [x, y, w, h, c] of [[26, 30, 44, 40, gold], [20, 38, 56, 24, gold], [32, 24, 32, 52, gold], [44, 14, 8, 12, "#4a7a2a"], [34, 20, 28, 6, "#4a7a2a"],
        [30, 34, 8, 8, "#fff8"], [34, 76, 28, 6, "#5e3b1c"], [28, 82, 40, 8, "#8a5a2e"]]) { g.fillStyle = c; g.fillRect(x, y, w, h); }
    } else G.banner("ABANDON!", "LES DEPUTES RENTRENT TOUT PROPRES", 2200, "boom");
    G.hud();
  }

  // ------------------------------------------------------------ throwing
  function throwTomato(power) {
    coolT = COOL; G.camera.getWorldDirection(fwd); right.crossVectors(fwd, up).normalize();
    const o = G.camera.position.clone().addScaledVector(fwd, 0.5).addScaledVector(right, 0.18); o.y -= 0.12;
    const v = 9 + 14 * power;
    flying.push({ x: o.x, y: o.y, z: o.z, vx: fwd.x * v, vy: fwd.y * v + 1.8, vz: fwd.z * v, t: 0, spin: rnd(0, 6) });
    G.kick(0.8); whoosh(); G.hud();
  }
  function personAt(x, y, z) {
    for (const p of all) {
      if (!p.root.visible || p.state === "in") continue;
      const r = 0.34 * p.s, top = p.y + 1.8 * p.s;
      if (y < p.y || y > top || Math.hypot(x - p.x, z - p.z) > r) continue;
      return { p, face: y > p.y + 1.47 * p.s };
    }
    return null;
  }
  function probe(x, y, z) {
    const h = personAt(x, y, z); if (h) return { kind: "person", ...h };
    if (y < G.groundAt(x, z)) return { kind: "ground" };
    if (G.solid(x, z, y)) return { kind: "solid" };
    return null;
  }
  function juice(x, y, z, n, sp = 3) {
    for (let k = 0; k < n; k++) { const [a, b, c] = G.sph(); G.emit(x, y, z, a * sp, Math.abs(b) * sp * 0.7 + 0.4, c * sp, k % 5 ? (k % 2 ? JUICE : RED) : SEEDS, rnd(0.4, 0.9)); }
  }
  function hitPerson(b, h) {
    const p = h.p, pan = panOf(p.x, p.z);
    squelch(1, pan); juice(b.x, b.y, b.z, 22);
    stain(p, h.face ? p.head : p.body, b.x, b.y, b.z);
    p.hitT = 0.18; setTimeout(() => outraged(p), 120);
    if (p === usher) {
      combo = 0; G.addScore(-3); usher.t = usher.t0 = 1.4;
      G.pop("-300 L'HUISSIER!", "big"); setTimeout(() => say(p, pick(USHER)), 250); G.hud(); return;
    }
    p.hits++; sauced.add(p);
    let pts = (p === pres ? 5 : 1) * (h.face ? 2 : 1);
    const word = h.face ? (p.R.glasses && Math.random() < 0.6 ? pick(GLASSES) : pick(FACE)) : p === pres ? pick(PRES) : pick(LINES);
    if (p.state !== "flee") setState(p, "hit", 1.1);
    combo++;
    if (combo % 5 === 0) { bolo++; pts += 10; G.banner("SAUCE BOLOGNAISE!", `+1000 · 5 DANS LE MILLE`, 1500, "rocket"); G.sfx.fanfare(); }
    if (p.hits === 3) { pts += 5; G.banner("KETCHUP INTEGRAL!", "+500 · TROIS FOIS LE MEME", 1500, "boom"); }
    G.addScore(pts); G.pop(`+${pts * 100} ${h.face ? "EN PLEIN DANS LE MILLE" : SPLAT[(Math.random() * SPLAT.length) | 0]}`, h.face || p === pres ? "big" : "");
    setTimeout(() => say(p, word), 260);
    G.hud();
  }
  function stepTomatoes(dt) {
    for (let k = flying.length - 1; k >= 0; k--) {
      const b = flying[k], n = Math.max(1, Math.ceil(Math.hypot(b.vx, b.vy, b.vz) * dt / 0.15));
      let hit = null;
      for (let s = 0; s < n && !hit; s++) { const h = dt / n; b.vy -= 9.8 * h; b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h; hit = probe(b.x, b.y, b.z); }
      b.t += dt;
      if (hit?.kind === "person") hitPerson(b, hit);
      else if (hit) {
        combo = 0; squelch(0.6, panOf(b.x, b.z)); juice(b.x, b.y + 0.05, b.z, 12, 2.2);
        if (hit.kind === "ground") { decals.push({ x: b.x, y: G.groundAt(b.x, b.z) + 0.02, z: b.z, s: rnd(0.8, 1.2), r: rnd(0, 6) }); if (decals.length > MAXD) decals.shift(); drawDecals(); }
        G.hud();
      }
      if (hit || b.t > 6) flying.splice(k, 1);
    }
  }

  // ------------------------------------------------------------ per frame
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P3 = new THREE.Vector3(), S3 = new THREE.Vector3();
  function drawDecals() {
    decals.forEach((d, i) => { Q.setFromAxisAngle(up, d.r); M.compose(P3.set(d.x, d.y, d.z), Q, S3.set(d.s, 1, d.s)); decMesh.setMatrixAt(i, M); });
    decMesh.count = decals.length; decMesh.instanceMatrix.needsUpdate = true;
  }
  function draw(now) {
    let n = 0;
    for (const b of flying) { if (n >= MAXT) break; Q.setFromAxisAngle(right.set(1, 0, 0), b.spin + b.t * 9); M.compose(P3.set(b.x, b.y, b.z), Q, S3.set(1, 1, 1)); flyMesh.setMatrixAt(n++, M); }
    flyMesh.count = n; flyMesh.instanceMatrix.needsUpdate = true;
  }
  function update(dt, now) {
    const dHome = Math.hypot(home.x - pl.x, home.z - pl.z), show = dHome < SHOW_D, play = G.mode() === "play";
    crate.visible = doorMesh.visible = show; usher.root.visible = show;
    if (!show && !active) return;
    if (dt) { step(usher, dt); for (const p of deps) if (p.state !== "in") step(p, dt); if (pres.state !== "in") step(pres, dt); }
    for (const p of all) if (p.root.visible) pose(p, now);
    // flies over the crate
    if (dt && dHome < 30 && Math.random() < dt * 6) G.emit(home.x + rnd(-0.5, 0.5), crate.position.y + rnd(0.8, 1.3), home.z + rnd(-0.5, 0.5), rnd(-0.8, 0.8), rnd(-0.3, 0.4), rnd(-0.8, 0.8), 0x15181a, 0.5, 0, false);
    if (dt && (flyT -= dt) <= 0) { flyT = rnd(0.6, 1.6); buzz(); }
    if (!active) {
      homeCool = Math.max(0, homeCool - dt);
      if (dHome > 5) away = true;
      if (play && !greeted && dHome < 40) { greeted = true; G.banner("HOTEL DE VILLE", "LE GRAND CONSEIL SIEGE · UNE CAGETTE DE TOMATES TRAINE EN FACE", 3000, "rocket"); }
      if (play && dt && away && homeCool <= 0 && dHome < 2.4) enter();
      if (dt && play) stepTomatoes(dt);
      draw(now); return;
    }
    if (dt && play) {
      coolT -= dt;
      if (pressed) charge = Math.min(0.8, charge + dt);
      if (pressed && !G.firing()) { pressed = false; if (coolT <= 0) throwTomato(charge / 0.8); charge = 0; }
      const t0 = Math.ceil(timeLeft); timeLeft -= dt;
      if (Math.ceil(timeLeft) !== t0) { G.hud(); if (timeLeft <= 5.5 && timeLeft > 0) G.tone(880, 0.06, 0.1); }
      // the deputies come out one by one; the president once, half-way through
      if (timeLeft > 3 && (spawnT -= dt) <= 0) {
        spawnT = rnd(1.3, 3);
        if (!presOut && timeLeft < ROUND / 2) { presOut = true; comeOut(pres); G.banner("LA PRESIDENTE SORT!", "x5 · ELLE A LE COLLIER", 1800, "boom"); }
        else if (deps.filter(p => p.state !== "in").length < MAX_OUT) { const c = deps.filter(p => p.state === "in"); if (c.length) comeOut(pick(c)); }
      }
      stepTomatoes(dt);
      if (timeLeft <= 0 && !flying.length) { leave("done"); draw(now); return; }
      if (dHome > FLEE_R) { leave("fled"); draw(now); return; }
    }
    draw(now);
  }

  return {
    get active() { return active; },
    get charge() { return charge; },
    get hudName() { return `TOMATES · ${Math.max(0, Math.ceil(timeLeft))} S`; },
    get hudAmmo() { return String(sauced.size); },
    home, update,
    show(on) { crate.visible = doorMesh.visible = on; usher.root.visible = on; },   // hidden in 1840
    press() { if (active && G.mode() === "play" && timeLeft > 0) pressed = true; },
    dots(dot) {
      if (Math.hypot(home.x - pl.x, home.z - pl.z) > 200) return;
      dot(home.x, home.z, "#c8321e", 4);
      for (const p of all) if (p.root.visible) dot(p.x, p.z, p === usher ? "#e8c23a" : "#f2a0b8", 2.5);
    },
    reset() {
      if (active) { active = false; G.onExit(); }
      flying.length = 0; pressed = false; charge = 0; homeCool = 0; away = true; greeted = false;
      for (const p of [...deps, pres]) { p.state = "in"; p.root.visible = false; clearStains(p); }
      clearStains(usher);
    },
    warm(M0) { flyMesh.count = 1; flyMesh.setMatrixAt(0, M0); flyMesh.instanceMatrix.needsUpdate = true; decMesh.count = 1; decMesh.setMatrixAt(0, M0); decMesh.instanceMatrix.needsUpdate = true; },
    unwarm() { flyMesh.count = 0; drawDecals(); },
    debug: { enter, leave, throw: p => throwTomato(p), probe, deps, pres, usher, door, ends, comeOut, flying,
      get timeLeft() { return timeLeft; }, set timeLeft(v) { timeLeft = v; }, get sauced() { return sauced.size; } },
    dispose() {
      for (const o of [crate, doorMesh, flyMesh, decMesh]) { scene.remove(o); o.dispose?.(); }
      for (const p of all) scene.remove(p.root);
      for (const g of geos) g.dispose();
    },
  };
}
