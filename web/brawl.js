// "Bagarre aux Vernets": a side game inside the street shooter (shooter.js), on the forecourt of the Patinoire des
// Vernets. A gang of away supporters of a made-up club, the "HC Rostigraben" (yellow and black, beanies, a plastic
// viking helmet, beer), jumps up and down outside the rink chanting. A hockey stick leans on a crowd barrier: pick it
// up and the fight is on. Three periods like a hockey match: 4 of them, then 6 (two throw beer cans), then 6 and
// their capo with his megaphone. Click = a swing of the stick, hold and let go = a slapshot (a puck that knocks them
// down from afar). Nobody gets hurt for real: they fall on their backs, see stars, and limp home at the end of the
// period. Only two (three in the last period) come at you at once, the others circle and shout.
// Win the three periods = VICTOIRE AUX VERNETS (+ full health); knocked out = PENALITE DE MATCH (sent off with 25 HP);
// walk away more than 60 m = FORFAIT. The Nazis stay away while you fight.
//
// Each hooligan is a small rig of meshes (body, head, two arms, two legs) built once from boxes, like politicians.js;
// shooter.js passes its helpers in G and calls update() every frame.

const HOME_LV = [2499254, 1116698];      // the forecourt, SE of the big rink (CAD_BATIMENT EGID 295074673)
const DOOR_LV = [2499242, 1116711];      // its doors, rue Hans-Wilsdorf 6: new periods come out of here
const SHOW_D = 300, FLEE_R = 60, REACH = 2.6;
const PERIODS = [{ n: 4, throwers: 0, capo: 0, front: 2 }, { n: 6, throwers: 2, capo: 0, front: 2 }, { n: 5, throwers: 2, capo: 1, front: 3 }];
const PERIODS_TOUCH = [{ n: 3, throwers: 0, capo: 0, front: 2 }, { n: 4, throwers: 1, capo: 0, front: 2 }, { n: 4, throwers: 1, capo: 1, front: 2 }];
const NTH = ["1RE", "2E", "3E"];
const OUCH = ["AIE! MON BONNET!", "ARBITRE! ARBITRE!", "HORS-JEU!", "CHARGE ILLEGALE!", "JE VEUX LA VIDEO!", "MA BIERE!", "MAMIIII!",
  "C'EST PAS DU HOCKEY CA!", "MON PROTEGE-DENTS!", "GOPFERTAMMI!", "PAS LA TETE!", "TRICHEUR!", "J'AVAIS PAS FINI MA SAUCISSE!"];
const KO = ["TEMPS MORT...", "J'AI VU UNE SURFACEUSE...", "JE VAIS AU BANC...", "APPELEZ LE SOIGNEUR!", "C'EST BON, T'AS GAGNE...", "MAMAN?", "ZZZ..."];
const TAUNT = ["HE TOI! T'ES POUR QUI?", "VIENS PAR LA!", "T'AS PEUR?", "ALLEZ ROSTIGRABEN!", "ON EST CHEZ NOUS!", "TU VEUX MA PHOTO?",
  "QUI NE SAUTE PAS N'EST PAS ROSTIGRABEN!", "HOPP HOPP HOPP!"];
const PUNCH = ["MISE EN ECHEC!", "PRENDS CA!", "BODYCHECK!", "DANS LA BANDE!", "BAFFE!", "COUP DE COUDE!"];
const CAPO = ["A MOI!", "TOUS ENSEMBLE!", "PLUS FORT LES GARS!", "JE SUIS LE CAPO!", "LA TRIBUNE EST A NOUS!"];
const CHANTS = ["OH-HE! OH-HE!", "ALLEZ ROSTIGRABEN!", "HOPP HOPP HOPP!", "LALALALALA!", "ON VA GAGNER!"];

export function makeBrawl(G) {
  const { THREE, scene, vox, toon, rnd, clamp, pl } = G;
  const TOUCH = G.touch, PER = TOUCH ? PERIODS_TOUCH : PERIODS;
  const Y = 0xf2c418, K = 0x17181b, W = 0xf4f1e8, JEANS = 0x3a5478, SNEAK = 0xe9e6de, SILVER = 0xc9ced2, RED = 0xc23a22;
  const SKIN = [[0xf1c9a5, 0xd9a982], [0xe8c08f, 0xcfa36f], [0x8a5a35, 0x6b4423], [0xf3d0b0, 0xe0a88a]];
  const geos = [];
  const mk = list => { const g = vox(list); geos.push(g); return g; };
  const hex = c => "#" + c.toString(16).padStart(6, "0");

  // ------------------------------------------------------------ hooligans (front = +z, feet at y 0)
  // hat: beanie | viking | cap | bald | mohawk; belly, paint (face paint), can (holds a beer can: the throwers)
  const ROSTER = [
    { skin: 0, hat: "beanie", paint: 1 }, { skin: 1, hat: "viking", belly: 1 }, { skin: 2, hat: "cap" }, { skin: 3, hat: "mohawk", paint: 1 },
    { skin: 0, hat: "bald", belly: 1, can: 1 }, { skin: 2, hat: "beanie", can: 1 }, { skin: 1, hat: "viking", paint: 1 },
    { skin: 0, hat: "bald", capo: 1, belly: 1 },
  ];
  function parts(R) {
    const [sk, skD] = SKIN[R.skin], J = R.capo ? K : Y, S = R.capo ? Y : K;      // jersey and its stripes
    const body = [
      [-0.26, 0.86, -0.15, 0.26, 1.46, 0.15, J],
      [-0.265, 1.02, -0.155, 0.265, 1.1, 0.155, S], [-0.265, 0.9, -0.155, 0.265, 0.95, 0.155, S],     // stripes round the jersey
      [-0.26, 1.36, -0.155, 0.26, 1.46, 0.155, S],                                                       // yoke
      [-0.08, 1.2, 0.15, 0.08, 1.3, 0.16, R.capo ? Y : W],                                               // crest on the chest
      [-0.23, 0.78, -0.13, 0.23, 0.88, 0.13, JEANS],
      [-0.06, 1.44, -0.06, 0.06, 1.5, 0.06, sk],
      // the scarf: round the neck, one end down the chest
      [-0.17, 1.38, -0.17, 0.17, 1.5, 0.17, Y], [-0.172, 1.42, -0.172, 0.172, 1.46, 0.172, K],
      [0.05, 1.12, 0.15, 0.14, 1.2, 0.19, K], [0.05, 1.2, 0.15, 0.14, 1.28, 0.19, Y], [0.05, 1.28, 0.15, 0.14, 1.38, 0.19, K], [0.04, 1.06, 0.16, 0.15, 1.12, 0.2, Y],
    ];
    if (R.belly) body.push([-0.22, 0.9, 0.15, 0.22, 1.24, 0.23, J], [-0.225, 1.02, 0.15, 0.225, 1.1, 0.235, S]);
    if (R.capo) {                                                                                        // a big C on the back
      body.push([-0.1, 1.0, -0.16, 0.1, 1.04, -0.15, Y], [-0.1, 1.24, -0.16, 0.1, 1.28, -0.15, Y], [0.06, 1.0, -0.16, 0.1, 1.28, -0.15, Y]);   // (seen from behind, +x is on the left)
    } else {                                                                                             // a number on the back
      body.push([-0.09, 1.25, -0.16, 0.09, 1.29, -0.15, K], [-0.09, 1.12, -0.16, -0.05, 1.29, -0.15, K]);                                       // a 7
    }
    const head = [
      [-0.15, 0, -0.15, 0.15, 0.3, 0.15, sk],
      [-0.1, 0.15, 0.15, -0.04, 0.19, 0.162, K], [0.04, 0.15, 0.15, 0.1, 0.19, 0.162, K],                  // eyes
      [-0.11, 0.2, 0.15, -0.02, 0.225, 0.163, 0x2a1d14], [0.02, 0.2, 0.15, 0.11, 0.225, 0.163, 0x2a1d14],   // eyebrows, low: grumpy
      [-0.025, 0.09, 0.15, 0.025, 0.15, 0.185, R.belly ? 0xd06a5a : skD],                                     // nose (red for the drinkers)
      [-0.06, 0.03, 0.15, 0.06, 0.07, 0.162, 0x5a1a14],                                                        // shouting mouth
      [-0.162, 0.12, -0.03, -0.15, 0.17, 0.03, skD], [0.15, 0.12, -0.03, 0.162, 0.17, 0.03, skD],
    ];
    if (R.paint) head.push([-0.14, 0.08, 0.15, -0.11, 0.17, 0.158, Y], [-0.105, 0.08, 0.15, -0.075, 0.17, 0.158, K],
      [0.075, 0.08, 0.15, 0.105, 0.17, 0.158, K], [0.11, 0.08, 0.15, 0.14, 0.17, 0.158, Y]);
    if (R.capo) head.push([-0.15, -0.02, 0.06, 0.15, 0.08, 0.17, 0x3a2a1c], [-0.15, 0.08, 0.13, -0.08, 0.12, 0.165, 0x3a2a1c], [0.08, 0.08, 0.13, 0.15, 0.12, 0.165, 0x3a2a1c],
      [-0.06, 0.03, 0.165, 0.06, 0.07, 0.175, 0x5a1a14]);                                                      // beard
    if (R.hat === "beanie") head.push([-0.165, 0.22, -0.165, 0.165, 0.4, 0.165, Y], [-0.17, 0.22, -0.17, 0.17, 0.28, 0.17, K],
      [-0.06, 0.4, -0.06, 0.06, 0.5, 0.06, K], [-0.04, 0.48, -0.04, 0.04, 0.53, 0.04, Y]);
    if (R.hat === "viking") {
      head.push([-0.17, 0.22, -0.17, 0.17, 0.38, 0.17, SILVER], [-0.12, 0.38, -0.12, 0.12, 0.44, 0.12, SILVER], [-0.175, 0.22, -0.175, 0.175, 0.26, 0.175, 0x9a9fa3]);
      for (const s of [-1, 1]) head.push([Math.min(s * 0.17, s * 0.27), 0.3, -0.04, Math.max(s * 0.17, s * 0.27), 0.36, 0.04, W],
        [Math.min(s * 0.25, s * 0.31), 0.36, -0.035, Math.max(s * 0.25, s * 0.31), 0.46, 0.035, W], [Math.min(s * 0.28, s * 0.32), 0.46, -0.025, Math.max(s * 0.28, s * 0.32), 0.53, 0.025, W]);
    }
    if (R.hat === "cap") head.push([-0.16, 0.22, -0.16, 0.16, 0.34, 0.16, K], [-0.1, 0.22, -0.3, 0.1, 0.25, -0.16, K], [-0.03, 0.34, -0.03, 0.03, 0.36, 0.03, Y]);
    if (R.hat === "mohawk") head.push([-0.04, 0.26, -0.17, 0.04, 0.42, 0.14, Y], [-0.155, 0.22, -0.155, 0.155, 0.27, 0.155, skD]);
    if (R.hat === "bald") head.push([-0.152, 0.27, -0.152, 0.152, 0.3, 0.152, sk]);
    const arm = side => {
      const a = [[-0.075, -0.5, -0.075, 0.075, 0.03, 0.075, J], [-0.078, -0.3, -0.078, 0.078, -0.25, 0.078, S], [-0.055, -0.64, -0.055, 0.055, -0.5, 0.06, sk]];
      if (side < 0 && R.can) a.push([-0.045, -0.72, 0.02, 0.045, -0.56, 0.11, SILVER], [-0.046, -0.69, 0.02, 0.046, -0.6, 0.111, Y]);
      if (side < 0 && R.capo) a.push([-0.05, -0.66, 0.0, 0.05, -0.56, 0.12, K], [-0.07, -0.64, 0.12, 0.07, -0.5, 0.26, W], [-0.1, -0.66, 0.26, 0.1, -0.46, 0.3, RED]);   // megaphone
      return a;
    };
    const leg = [[-0.1, -0.8, -0.1, 0.1, 0.02, 0.1, JEANS], [-0.11, -0.9, -0.11, 0.11, -0.8, 0.2, SNEAK], [-0.11, -0.9, -0.11, 0.11, -0.86, 0.2, 0x9a9890]];
    return { body, head, armL: arm(-1), armR: arm(1), leg };
  }
  const mat = toon(), hitMat = toon({ emissive: 0xc23a22 });
  const rigs = ROSTER.map((R, i) => {
    const P = parts(R), root = new THREE.Group(); root.rotation.order = "YXZ";
    const m = (g, x, y, z) => { const o = new THREE.Mesh(g, mat); o.position.set(x, y, z); o.castShadow = true; root.add(o); return o; };
    const body = m(mk(P.body), 0, 0, 0), head = m(mk(P.head), 0, 1.49, 0);
    const armL = m(mk(P.armL), -0.34, 1.42, 0), armR = m(mk(P.armR), 0.34, 1.42, 0);
    const lg = mk(P.leg), legL = m(lg, -0.12, 0.88, 0), legR = m(lg, 0.12, 0.88, 0);
    const s = R.capo ? 1.2 : rnd(0.96, 1.06);
    root.scale.setScalar(s); root.visible = false; scene.add(root);
    return { R, i, s, root, body, head, armL, armR, legL, legR, meshes: [body, head, armL, armR, legL, legR], capo: !!R.capo, thrower: !!R.can,
      x: 0, z: 0, y: 0, yaw: 0, hp: 3, state: "off", t: 0, t0: 1, kx: 0, kz: 0, hitT: 0, ph: rnd(0, 6), walk: 0, atkCool: 0, throwCool: rnd(2, 4),
      sayT: rnd(2, 6), voice: R.capo ? 95 : rnd(110, 150), fall: 0, ring: rnd(0, 6.3), tx: 0, tz: 0 };
  });

  // ------------------------------------------------------------ props: a crowd barrier with the stick, stars, cans, pucks
  const C = { steel: 0xaab2b8, steelD: 0x6d767c, wood: 0xc89a5a, tape: 0x15181a, blade: 0xd8aa6a };
  const barrier = new THREE.Mesh(mk([
    [-1.25, 0, -0.05, -1.2, 1.1, 0.05, C.steelD], [1.2, 0, -0.05, 1.25, 1.1, 0.05, C.steelD],
    [-1.25, 1.05, -0.03, 1.25, 1.1, 0.03, C.steel], [-1.25, 0.18, -0.03, 1.25, 0.23, 0.03, C.steel],
    ...Array.from({ length: 11 }, (_, k) => [-1.1 + k * 0.22, 0.23, -0.012, -1.085 + k * 0.22, 1.05, 0.012, C.steel]),
    [-1.35, 0, -0.35, -1.1, 0.04, 0.35, C.steelD], [1.1, 0, -0.35, 1.35, 0.04, 0.35, C.steelD],
    [-0.9, 0.5, 0.03, 0.9, 0.85, 0.035, Y], [-0.85, 0.58, 0.035, 0.85, 0.77, 0.04, K],       // a club banner
  ]), toon({ emissive: 0x6a6a6a }));
  barrier.castShadow = true; scene.add(barrier);
  // the stick: shaft along y, blade at the bottom pointing -x (made once, used as a prop and, smaller, in your hands)
  const stickList = (s = 1) => [
    [-0.018, -0.95, -0.012, 0.018, 0.55, 0.012, C.wood], [-0.02, 0.42, -0.014, 0.02, 0.56, 0.014, C.tape],
    [-0.3, -1.03, -0.014, 0.0, -0.95, 0.014, C.blade], [-0.2, -1.04, -0.016, -0.04, -0.95, 0.016, W], [-0.03, -1.0, -0.014, 0.018, -0.9, 0.014, C.blade],
  ].map(b => [...b.slice(0, 6).map(v => v * s), b[6]]);
  const prop = new THREE.Mesh(mk(stickList(1)), toon({ emissive: 0x8a7a5a })); prop.castShadow = true; scene.add(prop);
  // in your hands: the shaft from the top hand down to the blade on the ground ahead and to the left
  const vmGeo = mk([...stickList(0.62).map(b => b[4] > 0.3 ? [b[0], b[1], b[2], b[3], 0.12, b[5], b[6]] : b).filter(b => b[1] < 0.12),
    [-0.024, 0.05, -0.024, 0.024, 0.11, 0.024, K], [-0.026, 0.045, -0.026, 0.026, 0.055, 0.026, 0x9a9890]]);      // a glove at the top of the shaft
  vmGeo.rotateZ(-0.66); vmGeo.rotateX(1.33); vmGeo.translate(0.0, -0.02, 0.0);
  const starGeo = mk([[-0.05, -0.05, -0.015, 0.05, 0.05, 0.015, Y], [-0.02, -0.08, -0.015, 0.02, 0.08, 0.015, Y], [-0.08, -0.02, -0.015, 0.08, 0.02, 0.015, Y]]);
  const fxMat = toon({ emissive: 0x9a9a9a });
  const MAXS = 24, stars = new THREE.InstancedMesh(starGeo, fxMat, MAXS); stars.count = 0; stars.frustumCulled = false; scene.add(stars);
  const canGeo = mk([[-0.035, -0.06, -0.035, 0.035, 0.06, 0.035, SILVER], [-0.036, -0.03, -0.036, 0.036, 0.03, 0.036, Y]]);
  const MAXC = 10, canMesh = new THREE.InstancedMesh(canGeo, fxMat, MAXC); canMesh.count = 0; canMesh.frustumCulled = false; canMesh.castShadow = true; scene.add(canMesh);
  const puckGeo = mk([[-0.038, -0.013, -0.038, 0.038, 0.013, 0.038, K], [-0.03, -0.0125, -0.045, 0.03, 0.0125, 0.045, K], [-0.045, -0.0125, -0.03, 0.045, 0.0125, 0.03, K]]);
  const MAXP = 8, puckMesh = new THREE.InstancedMesh(puckGeo, fxMat, MAXP); puckMesh.count = 0; puckMesh.frustumCulled = false; puckMesh.castShadow = true; scene.add(puckMesh);

  // ------------------------------------------------------------ place
  const snap = lv => { const [x0, z0] = G.toScene(lv); return G.nearestReach(Math.round(x0), Math.round(z0)); };
  const [hx, hz] = snap(HOME_LV), [dx0, dz0] = snap(DOOR_LV);
  const home = { x: hx, z: hz }, door = { x: dx0, z: dz0 };
  const fa = Math.atan2(hx - dx0, hz - dz0);                 // from the doors out onto the forecourt
  const bx = hx + Math.sin(fa + 1.5) * 3, bz = hz + Math.cos(fa + 1.5) * 3;
  barrier.position.set(bx, G.groundAt(bx, bz), bz); barrier.rotation.y = fa;
  const stickAt = { x: bx + Math.sin(fa) * 0.25, z: bz + Math.cos(fa) * 0.25 };
  prop.position.set(stickAt.x, G.groundAt(stickAt.x, stickAt.z) + 1.0, stickAt.z); prop.rotation.set(0, fa, -0.28);
  const clear = (x, z, r = 0.3) => G.free(x, z) && G.free(x + r, z) && G.free(x - r, z) && G.free(x, z + r) && G.free(x, z - r);
  const nearBarrier = (x, z) => { const ux = Math.cos(fa), uz = -Math.sin(fa), u = (x - bx) * ux + (z - bz) * uz, v = (x - bx) * Math.sin(fa) + (z - bz) * Math.cos(fa); return Math.abs(u) < 1.6 && Math.abs(v) < 0.6; };
  const ok = (x, z) => clear(x, z) && !nearBarrier(x, z), okB = ok;
  // where the gang stands and jumps before the fight: a loose circle in front of the barrier
  const idleSpots = rigs.map((r, k) => {
    for (let t = 0; t < 40; t++) {
      const a = k / rigs.length * Math.PI * 2 + rnd(-0.3, 0.3), d = rnd(2.2, 4), x = hx + Math.sin(fa) * 3 + Math.sin(a) * d, z = hz + Math.cos(fa) * 3 + Math.cos(a) * d;
      if (ok(x, z)) return [x, z];
    }
    return [hx + rnd(-2, 2), hz + rnd(-2, 2)];
  });

  // ------------------------------------------------------------ sound
  const fx = () => G.audioIO();
  const panOf = (x, z) => { const y = G.yaw(), rx = Math.cos(y), rz = Math.sin(y); return clamp(((x - pl.x) * rx + (z - pl.z) * rz) / Math.max(4, Math.hypot(x - pl.x, z - pl.z)), -1, 1); };
  const volOf = h => clamp(10 / Math.max(1, Math.hypot(h.x - pl.x, h.z - pl.z)), 0, 1);
  function voice(h, segs, gain = 0.3) {          // a sawtooth through two formant filters, gliding between vowels
    const A = fx(), vol = volOf(h); if (!A || vol < 0.05) return;
    const { ac, master } = A, t = ac.currentTime, dur = segs.reduce((s, q) => s + q.d, 0);
    const g = ac.createGain(), pn = ac.createStereoPanner(); pn.pan.value = panOf(h.x, h.z);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain * vol, t + 0.03);
    g.gain.setValueAtTime(gain * vol, t + dur * 0.75); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(pn).connect(master);
    const o = ac.createOscillator(); o.type = "sawtooth";
    const f1 = ac.createBiquadFilter(), f2 = ac.createBiquadFilter(), m2 = ac.createGain(); f1.type = f2.type = "bandpass"; f1.Q.value = 5; f2.Q.value = 8; m2.gain.value = 0.5;
    o.connect(f1).connect(g); o.connect(f2).connect(m2).connect(g);
    let at = t; o.frequency.setValueAtTime(h.voice * segs[0].p, t); f1.frequency.setValueAtTime(segs[0].f1, t); f2.frequency.setValueAtTime(segs[0].f2, t);
    for (const q of segs) { at += q.d; o.frequency.linearRampToValueAtTime(h.voice * q.p, at); f1.frequency.linearRampToValueAtTime(q.f1, at); f2.frequency.linearRampToValueAtTime(q.f2, at); }
    o.start(t); o.stop(t + dur + 0.05);
  }
  const ohHe = h => voice(h, [{ d: 0.05, p: 1.2, f1: 450, f2: 800 }, { d: 0.3, p: 1.25, f1: 480, f2: 850 }, { d: 0.06, p: 1.5, f1: 400, f2: 1900 }, { d: 0.35, p: 1.5, f1: 420, f2: 2000 }], 0.22);
  const ouch = h => voice(h, [{ d: 0.05, p: 1.5, f1: 700, f2: 1100 }, { d: 0.16, p: 2.1, f1: 650, f2: 1050 }, { d: 0.22, p: 1.5, f1: 450, f2: 900 }], 0.38);
  const groan = h => voice(h, [{ d: 0.1, p: 1.1, f1: 500, f2: 900 }, { d: 0.6, p: 0.75, f1: 380, f2: 700 }], 0.32);
  const yell = h => voice(h, [{ d: 0.06, p: 1.3, f1: 750, f2: 1200 }, { d: 0.3, p: 1.6, f1: 800, f2: 1250 }], 0.3);
  const clack = pan => { G.noise(0.05, 2600, 1800, 1, 0.7, "highpass", pan); G.tone(220, 0.07, 0.18, "square", 0, pan, 110); G.noise(0.1, 450, 120, 1, 0.5, "lowpass", pan); };
  const slapSnd = () => { G.noise(0.09, 3500, 1400, 0.7, 0.9, "highpass"); G.tone(140, 0.06, 0.2, "square", 0, 0, 70); };
  const swish = () => G.noise(0.16, 700, 2600, 0.8, 0.3);
  const ting = pan => G.tone(1900, 0.18, 0.1, "triangle", 0, pan, 1700);
  function horn() { for (const f of [185, 233, 277]) { G.tone(f, 1.6, 0.09, "sawtooth"); G.tone(f * 1.005, 1.6, 0.05, "square"); } }
  function charge() { [392, 523, 659, 784].forEach((f, k) => G.tone(f, 0.12, 0.13, "square", k * 0.14)); G.tone(659, 0.1, 0.13, "square", 0.62); G.tone(784, 0.5, 0.15, "square", 0.76); }

  // ------------------------------------------------------------ state
  let active = false, period = 0, between = 0, crew = [], cans = [], pucks = [], homeCool = 0, away = true, greeted = false, chantT = 0;
  let pressed = false, chargeT = 0, swingT = 0, swingHit = false, coolT = 0, score0 = 0, kos = 0, hits = 0, idleOn = true;
  const near = h => Math.hypot(h.x - pl.x, h.z - pl.z);
  const inView = h => { const y = G.yaw(), d = near(h) || 1; return ((h.x - pl.x) * Math.sin(y) - (h.z - pl.z) * Math.cos(y)) / d > 0.3; };
  const say = (h, text, cls = "kwak") => { if (near(h) < 24 && inView(h)) G.pop(text, cls); };
  const pick = A => A[(Math.random() * A.length) | 0];
  function setState(h, s, t = 0) { h.state = s; h.t = t; h.t0 = t || 1; }
  const up = h => h.state !== "off" && h.state !== "ko" && h.state !== "leave";

  function idle() {                 // the gang back outside the doors, chanting
    idleOn = true; crew = [];
    rigs.forEach((h, k) => {
      if (k >= PER[0].n) { h.root.visible = false; setState(h, "off"); return; }
      const [x, z] = idleSpots[k];
      Object.assign(h, { x, z, y: G.surfaceAt(x, z), yaw: Math.atan2(hx - x, hz - z) + rnd(-0.6, 0.6), hp: 3, kx: 0, kz: 0, hitT: 0, fall: 0 });
      h.root.visible = true; setState(h, "chant", rnd(0, 1)); crew.push(h);
    });
  }
  idle();
  function out(h, k) {               // a fresh hooligan out of the rink's doors
    const x = door.x + rnd(-1.5, 1.5), z = door.z + rnd(-1.5, 1.5), [ox, oz] = clear(x, z) ? [x, z] : [door.x, door.z];
    Object.assign(h, { x: ox, z: oz, y: G.surfaceAt(ox, oz), yaw: fa, hp: h.capo ? 10 : 3, kx: 0, kz: 0, hitT: 0, fall: 0, atkCool: rnd(0.5, 1.5),
      throwCool: rnd(1.5, 3.5), sayT: rnd(1, 4), ring: rnd(0, 6.3) });
    h.root.visible = true; setState(h, "run"); h.wait = k * 0.35;   // they come out one after another
  }
  function startPeriod(i) {
    period = i; between = 0; const P = PER[i];
    if (i > 0) {
      crew = [];
      const pool = rigs.filter(h => !h.capo), thr = pool.filter(h => h.thrower), oth = pool.filter(h => !h.thrower);
      const pickd = [...thr.slice(0, P.throwers), ...oth.slice(0, P.n - Math.min(P.throwers, thr.length))].slice(0, P.n);
      if (P.capo) pickd.push(rigs.find(h => h.capo));
      for (const h of rigs) if (!pickd.includes(h) && h.state === "ko") setState(h, "leave", 12);
      pickd.forEach((h, k) => { out(h, k); crew.push(h); });
    } else for (const h of crew) { setState(h, "run"); h.hp = 3; h.atkCool = rnd(0.6, 1.6); h.throwCool = 99; }
    G.banner(`${NTH[i]} PERIODE`, i === 2 ? "LE CAPO SORT DE LA PATINOIRE!" : i === 1 ? "ATTENTION AUX CANETTES!" : (TOUCH ? "FEU: CROSSE · MAINTENIR: LANCER DU PALET" : "CLIC: COUP DE CROSSE · MAINTENIR: LANCER DU PALET"), 2600, "rocket");
    charge(); G.hud();
  }
  function enter() {
    active = true; idleOn = false; pressed = false; chargeT = 0; swingT = 0; coolT = 0.3; cans.length = 0; pucks.length = 0; score0 = G.score(); kos = 0; hits = 0; away = false;
    prop.visible = false;
    G.onEnter(vmGeo);
    for (const h of crew) { yell(h); }
    say(crew[0], "T'AS PRIS LA CROSSE? T'ES MORT!");
    startPeriod(0);
  }
  function leave(how) {
    active = false; pressed = false; chargeT = 0; swingT = 0; homeCool = how === "win" ? 60 : 25; between = 0; prop.visible = true;
    for (const h of rigs) if (h.state !== "off") setState(h, "leave", 12);
    cans.length = 0; pucks.length = 0;
    G.onExit();
    if (how === "win") {
      G.addScore(30); G.heal(100); trophy();
    } else if (how === "ko") {
      // sent off: you come round a little way down the street
      for (let k = 0; k < 40; k++) {
        const a = fa + rnd(-0.8, 0.8), d = rnd(18, 26), x = hx + Math.sin(a) * d, z = hz + Math.cos(a) * d;
        if (G.reach(x, z) && clear(x, z, 0.45)) { pl.x = x; pl.z = z; break; }
      }
      pl.hp = 25; G.flash(0xc23a22, 0.6); G.sfx.over(); horn();
      G.banner("PENALITE DE MATCH!", "5 MINUTES AU FRIGO · LES ROSTIGRABEN CHANTENT VICTOIRE", 3200, "boom");
    } else G.banner("FORFAIT!", "LES ROSTIGRABEN GARDENT LE PARVIS", 2200, "boom");
    G.hud();
  }
  function trophy() {               // a flashing 8-bit trophy: two crossed sticks and a puck
    G.sfx.fanfare(); setTimeout(() => G.sfx.fanfare(), 700); horn(); G.flash(Y, 0.4);
    G.banner("VICTOIRE AUX VERNETS!", `+${(G.score() - score0) * 100} · ${kos} KO · ${hits} COUPS DE CROSSE · SANTE A FOND`, 7000, "award");
    const t = G.q(".sbanner"), cv = document.createElement("canvas"); cv.className = "strophy"; cv.width = cv.height = 96; t.prepend(cv);
    const g = cv.getContext("2d"), P = { w: "#c89a5a", t: "#15181a", y: "#edb957", k: "#15181a", s: "#f6f3ea" }, A = [
      "w..............w", ".w............w.", "..w..........w..", "...w........w...", "....w......w....", ".....w....w.....",
      "......w..w......", ".......ww.......", ".......ww.......", "......w..w......", ".....w....w.....", "...ttw....wtt...",
      "..tttt....tttt..", "......kkkk......", ".....kkkkkk.....", "......kkkk......"];
    g.fillStyle = "#edb957"; g.fillRect(0, 0, 96, 96); g.fillStyle = "#031f29"; g.fillRect(3, 3, 90, 90);
    A.forEach((row, r) => [...row].forEach((ch, c) => { if (P[ch]) { g.fillStyle = ch === "k" ? "#f6f3ea" : P[ch]; g.fillRect(c * 6, r * 6, 6, 6); } }));
  }
  function endPeriod() {
    G.addScore(10); horn(); G.heal(20);
    if (period >= 2) { leave("win"); return; }
    between = 4.5;
    G.banner(`FIN DE LA ${NTH[period]} PERIODE`, "+1000 · PAUSE THE CHAUD: +20 SANTE", 3000, "award");
    for (const h of crew) if (h.state === "ko") h.t = Math.min(h.t, -1);     // they come round and limp off in the break
  }

  // ------------------------------------------------------------ your stick
  const fwd = new THREE.Vector3(), upV = new THREE.Vector3(0, 1, 0), right = new THREE.Vector3();
  function inFront(h, reach, cosMax) {
    const hx2 = Math.sin(G.yaw()), hz2 = -Math.cos(G.yaw()), dx = h.x - pl.x, dz = h.z - pl.z, d = Math.hypot(dx, dz);
    return d < reach && (d < 0.7 || (dx * hx2 + dz * hz2) / d > cosMax) && Math.abs(h.y + 1 - (pl.y - 0.6)) < 1.8;
  }
  function swingHits() {
    const hx2 = Math.sin(G.yaw()), hz2 = -Math.cos(G.yaw());
    const list = crew.filter(h => up(h) && inFront(h, REACH, 0.5)).sort((a, b) => near(a) - near(b)).slice(0, 2);
    for (const h of list) {
      hit(h, 1, hx2 * 7, hz2 * 7, "stick");
      for (let k = 0; k < 10; k++) { const [a, b, c] = G.sph(); G.emit(h.x, h.y + 1.3 * h.s, h.z, a * 3, Math.abs(b) * 3, c * 3, k % 2 ? W : Y, 0.45, 6, false); }
    }
    if (list.length) { clack(panOf(list[0].x, list[0].z)); pl.shake = 0.08; G.kick(0.5); }
  }
  function slapshot(power) {
    coolT = 0.55; swingT = 0.22; swingHit = true; slapSnd(); G.kick(1);
    G.camera.getWorldDirection(fwd); right.crossVectors(fwd, upV).normalize();
    const o = G.camera.position.clone().addScaledVector(fwd, 0.7).addScaledVector(right, -0.1); o.y = Math.max(o.y - 1.2, G.groundAt(o.x, o.z) + 0.05);
    const v = 20 + 22 * power, hd = Math.hypot(fwd.x, fwd.z) || 1;
    pucks.push({ x: o.x, y: o.y, z: o.z, vx: fwd.x / hd * v, vy: Math.max(0, fwd.y) * v + 1.5 * power, vz: fwd.z / hd * v, t: 0, spin: 0 });
    if (pucks.length > MAXP) pucks.shift();
  }
  function stepPucks(dt) {
    for (let k = pucks.length - 1; k >= 0; k--) {
      const p = pucks[k], sp = Math.hypot(p.vx, p.vz), n = Math.max(1, Math.ceil(sp * dt / 0.25));
      let gone = false;
      for (let s = 0; s < n && !gone; s++) {
        const h = dt / n, nx = p.x + p.vx * h, nz = p.z + p.vz * h;
        p.vy -= 9.8 * h; p.y += p.vy * h;
        const gy = G.groundAt(nx, nz) + 0.013;
        if (p.y <= gy) { p.y = gy; p.vy = Math.abs(p.vy) > 2 ? -p.vy * 0.3 : 0; p.vx *= 1 - 0.6 * h; p.vz *= 1 - 0.6 * h; }      // slides like on ice, almost
        if (G.solid(nx, nz, p.y) || !G.free(nx, nz) && p.y < G.groundAt(nx, nz) + 0.6) {      // off a wall
          if (G.solid(nx, p.z, p.y) || !G.free(nx, p.z)) p.vx *= -0.5; else p.vz *= -0.5;
          if (G.solid(p.x, nz, p.y) || !G.free(p.x, nz)) p.vz *= -0.5;
          ting(panOf(p.x, p.z));
        } else { p.x = nx; p.z = nz; }
        for (const hh of crew) {
          if (!up(hh)) continue;
          const dx = hh.x - p.x, dz = hh.z - p.z;
          if (dx * dx + dz * dz < 0.45 * 0.45 && p.y > hh.y - 0.1 && p.y < hh.y + 1.9 * hh.s) {
            const s = Math.hypot(p.vx, p.vz) || 1;
            hit(hh, 2, p.vx / s * 10, p.vz / s * 10, p.y > hh.y + 1.45 * hh.s ? "head" : "puck");
            clack(panOf(hh.x, hh.z)); gone = true; break;
          }
        }
      }
      p.t += dt; p.spin += dt * 20;
      if (gone || p.t > 4 || Math.hypot(p.vx, p.vz) < 0.4 && p.vy === 0) pucks.splice(k, 1);
    }
  }
  function hit(h, dmg, kx, kz, how) {
    h.hp -= dmg; h.hitT = 0.15; hits++;
    const ko = h.hp <= 0, pts = how === "head" ? 3 : how === "puck" ? 2 : 1;
    G.addScore(pts);
    G.pop(`+${pts * 100} ${how === "head" ? "PALET EN PLEINE TETE!" : how === "puck" ? "SLAPSHOT!" : pick(["CLAC!", "CHECK!", "PAF!", "BING!", "TCHAK!"])}`, how === "stick" ? "" : "big");
    if (ko) {
      setState(h, "ko", 99); h.kx = kx * 0.6; h.kz = kz * 0.6; kos++;
      groan(h); setTimeout(() => say(h, h.capo ? "LE CAPO EST... FATIGUE..." : pick(KO), "small"), 250);
      G.addScore(h.capo ? 20 : 3);
      if (h.capo) { G.banner("LE CAPO EST AU TAPIS!", "+2000 · LE MEGAPHONE SE TAIT", 2000, "boom"); G.sfx.wave(); }
      else G.pop(`+300 KO!`, "big");
      if (!crew.some(up)) endPeriod();
    } else {
      h.kx += h.capo ? kx * 0.4 : kx; h.kz += h.capo ? kz * 0.4 : kz;
      if (h.state === "wind" || h.state === "throw") h.atkCool = rnd(0.8, 1.4);
      setState(h, "stagger", h.capo ? 0.25 : 0.45);
      ouch(h); if (Math.random() < 0.6) setTimeout(() => say(h, pick(OUCH)), 120);
    }
    G.hud();
  }

  // ------------------------------------------------------------ their side
  function throwCan(h) {
    const x0 = h.x + Math.sin(h.yaw) * 0.3, z0 = h.z + Math.cos(h.yaw) * 0.3, y0 = h.y + 1.9 * h.s;
    const tx = pl.x + rnd(-0.4, 0.4), tz = pl.z + rnd(-0.4, 0.4), ty = pl.y - 0.4, d = Math.hypot(tx - x0, tz - z0), T = clamp(d / 11, 0.5, 1.5);
    cans.push({ x: x0, y: y0, z: z0, vx: (tx - x0) / T, vy: (ty - y0 + 0.5 * 9.8 * T * T) / T, vz: (tz - z0) / T, t: 0, spin: rnd(0, 6) });
    if (cans.length > MAXC) cans.shift();
    G.noise(0.15, 500, 1500, 0.8, 0.2 * volOf(h), "bandpass", panOf(h.x, h.z));
    if (Math.random() < 0.5) say(h, pick(["SANTE!", "ATTRAPE!", "TIENS, A BOIRE!", "TOURNEE GENERALE!"]));
  }
  function stepCans(dt) {
    for (let k = cans.length - 1; k >= 0; k--) {
      const c = cans[k]; c.vy -= 9.8 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; c.t += dt; c.spin += dt * 12;
      let done = false;
      if (Math.hypot(c.x - pl.x, c.z - pl.z) < 0.5 && c.y < pl.y + 0.25 && c.y > pl.y - 1.6) {
        G.hurt(5); done = true; G.pop("BIERE DANS LA FIGURE!", "small"); G.flash(0xedb957, 0.35);
        for (let n = 0; n < 16; n++) { const [a, b, cc] = G.sph(); G.emit(c.x, c.y, c.z, a * 2.5, Math.abs(b) * 2.5, cc * 2.5, n % 3 ? 0xf2c418 : W, 0.6); }
      } else if (c.y < G.groundAt(c.x, c.z) || G.solid(c.x, c.z, c.y) || c.t > 4) {
        done = true; G.tone(1500, 0.05, 0.08 * volOf(c), "square", 0, panOf(c.x, c.z), 900);
        for (let n = 0; n < 8; n++) G.emit(c.x, Math.max(c.y, G.groundAt(c.x, c.z)) + 0.05, c.z, rnd(-1, 1), rnd(0.5, 1.8), rnd(-1, 1), n % 2 ? 0xf2c418 : W, 0.5);
      }
      if (done) cans.splice(k, 1);
    }
  }
  function move(h, mx, mz, v, dt, ok = okB) {
    const L = Math.hypot(mx, mz); if (L < 1e-3) return 0;
    mx /= L; mz /= L;
    const nx = h.x + mx * v * dt, nz = h.z + mz * v * dt;
    if (ok(nx, nz)) { h.x = nx; h.z = nz; }
    else if (ok(nx, h.z)) h.x = nx;
    else if (ok(h.x, nz)) h.z = nz;
    else return 0;
    let dy = Math.atan2(mx, mz) - h.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); h.yaw += dy * Math.min(1, dt * 8);
    return v;
  }
  const faceYou = (h, dt) => { let dy = Math.atan2(pl.x - h.x, pl.z - h.z) - h.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); h.yaw += dy * Math.min(1, dt * 10); };
  function step(h, dt, front) {
    h.hitT -= dt; h.t -= dt; h.atkCool -= dt; h.throwCool -= dt; h.sayT -= dt;
    let moving = 0;
    if (Math.abs(h.kx) + Math.abs(h.kz) > 0.05) {          // knocked back
      const nx = h.x + h.kx * dt, nz = h.z + h.kz * dt;
      if (ok(nx, nz)) { h.x = nx; h.z = nz; } else { h.kx = h.kz = 0; }
      const k = Math.max(0, 1 - 5 * dt); h.kx *= k; h.kz *= k;
    }
    const d = near(h);
    if (h.state === "chant") {
      faceYou(h, dt * 0.15);
      if (active === false && d < 9 && h.sayT <= 0) { h.sayT = rnd(3, 6); say(h, pick(TAUNT)); }
    } else if (h.state === "run") {
      if ((h.wait = (h.wait || 0) - dt) <= 0) {
        if (front.includes(h)) {
          if (d > 1.3) moving = move(h, pl.x - h.x + sep(h).x, pl.z - h.z + sep(h).z, h.capo ? 2.8 : 3.4, dt);
          else faceYou(h, dt);
          if (d < 1.6 && h.atkCool <= 0) { setState(h, "wind", h.capo ? 0.6 : 0.45); if (Math.random() < 0.4) say(h, pick(h.capo ? CAPO : PUNCH)); }
        } else {                                            // waiting their turn: circle round you at 4 m
          h.ring += dt * 0.25;
          const tx = pl.x + Math.sin(h.ring) * 4.2, tz = pl.z + Math.cos(h.ring) * 4.2, s = sep(h);
          if (Math.hypot(tx - h.x, tz - h.z) > 0.6) moving = move(h, tx - h.x + s.x, tz - h.z + s.z, 2.4, dt); else faceYou(h, dt);
          if (h.thrower && h.throwCool <= 0 && d > 3 && d < 18) setState(h, "throw", 0.7);
          if (h.sayT <= 0) { h.sayT = rnd(3, 7); say(h, pick(h.capo ? CAPO : TAUNT)); }
        }
        if (moving === 0 && d > 1.3) faceYou(h, dt);
      }
    } else if (h.state === "wind") {
      faceYou(h, dt);
      if (h.t <= 0) {
        setState(h, "punch", 0.28);
        if (d < 2.05 && inViewOf(h)) {
          G.hurt(h.capo ? 12 : 7); pl.shake = 0.2; G.sfx.punch(panOf(h.x, h.z));
          for (let k = 0; k < 6; k++) G.emit(pl.x + Math.sin(h.yaw + Math.PI) * 0.3, pl.y - 0.2, pl.z + Math.cos(h.yaw + Math.PI) * 0.3, rnd(-1.5, 1.5), rnd(0.5, 2), rnd(-1.5, 1.5), k % 2 ? 0xffffff : Y, 0.3, 5, false);
        } else G.noise(0.12, 600, 2000, 0.8, 0.2 * volOf(h), "bandpass", panOf(h.x, h.z));      // a swing at the air
      }
    } else if (h.state === "punch") {
      if (h.t <= 0) { setState(h, "run"); h.atkCool = rnd(1.1, 2.0) * (h.capo ? 0.8 : 1); }
    } else if (h.state === "throw") {
      faceYou(h, dt);
      if (!h.thrown && h.t < 0.25) { h.thrown = true; throwCan(h); }
      if (h.t <= 0) { h.thrown = false; setState(h, "run"); h.throwCool = rnd(2.5, 4.5); }
    } else if (h.state === "stagger") {
      if (h.t <= 0) { setState(h, "run"); }
    } else if (h.state === "ko") {
      h.fall = Math.min(1, h.fall + dt * 3);
      if (h.t < 0) { setState(h, "leave", 12); h.fall = 0; }                // the period is over: up and off
    } else if (h.state === "leave") {
      moving = move(h, door.x - h.x, door.z - h.z, 1.7, dt, clear);
      if (Math.hypot(door.x - h.x, door.z - h.z) < 2.5 || h.t <= 0 && (d > 30 || !inView(h))) { setState(h, "off"); h.root.visible = false; }
    }
    h.walk = moving; h.y += (G.surfaceAt(h.x, h.z) - h.y) * Math.min(1, dt * 10);
    // they don't walk through you
    if (up(h) && d < 1.05 && d > 1e-3) { const nx = pl.x + (h.x - pl.x) / d * 1.05, nz = pl.z + (h.z - pl.z) / d * 1.05; if (ok(nx, nz)) { h.x = nx; h.z = nz; } }
  }
  const inViewOf = h => { const dx = pl.x - h.x, dz = pl.z - h.z, d = Math.hypot(dx, dz) || 1; return (dx * Math.sin(h.yaw) + dz * Math.cos(h.yaw)) / d > 0.5; };
  const sepV = { x: 0, z: 0 };
  function sep(h) {
    sepV.x = sepV.z = 0;
    for (const o of crew) if (o !== h && up(o)) { const ax = h.x - o.x, az = h.z - o.z, L = Math.hypot(ax, az); if (L < 1.1 && L > 1e-3) { sepV.x += ax / L * 1.2; sepV.z += az / L * 1.2; } }
    return sepV;
  }

  // ------------------------------------------------------------ pose
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S3 = new THREE.Vector3(1, 1, 1), E = new THREE.Euler();
  function pose(h, now) {
    const { root, head, armL, armR, legL, legR } = h;
    root.position.set(h.x, h.y, h.z);
    const sw = Math.min(1, h.walk / 1.6), ph = now / (h.walk > 2 ? 110 : 170) + h.ph, s = Math.sin(ph);
    let lean = 0, hx = 0, hy = 0, hz = 0, aL = -s * 0.5 * sw, aR = s * 0.5 * sw, zL = 0.08, zR = -0.08, kL = s * 0.7 * sw, kR = -s * 0.7 * sw, bob = Math.abs(Math.cos(ph)) * 0.05 * sw, fall = 0;
    if (h.state === "chant") {                       // jumping up and down, scarf (arms) up
      const j = Math.sin(now / 260 + h.ph * 0.3);
      bob = Math.max(0, j) * 0.22; aL = -2.7 + Math.sin(now / 130 + h.ph) * 0.25; aR = -2.7 - Math.sin(now / 130 + h.ph) * 0.25; zL = -0.25; zR = 0.25; hx = -0.25; kL = kR = j > 0 ? 0 : -j * 0.4;
    }
    if (h.state === "run" && h.walk > 0) lean = 0.15;
    if (h.state === "run" && h.walk === 0) { aL = aR = -1.2; zL = 0.2; zR = -0.2; bob = Math.abs(Math.sin(now / 200 + h.ph)) * 0.03; hy = Math.sin(now / 400 + h.ph) * 0.2; }   // fists up
    if (h.state === "wind") { const k = 1 - h.t / h.t0; lean = -0.12 * k; aR = 0.9 * k; zR = -0.3 * k; aL = -1.4; hy = -0.2 * k; }
    if (h.state === "punch") { lean = 0.22; aR = -1.6; zR = 0.15; aL = -0.6; hy = 0.25; }
    if (h.state === "throw") { const k = 1 - h.t / h.t0; aL = k < 0.6 ? -2.9 + k * 0.5 : -0.9; zL = -0.1; aR = -1.0; lean = k < 0.6 ? -0.15 : 0.2; }
    if (h.state === "stagger") { const k = h.t / h.t0; lean = -0.35 * k; hx = -0.5 * k; hy = Math.sin(now / 40) * 0.3 * k; aL = aR = -0.9 * k; zL = -0.9 * k; zR = 0.9 * k; }
    if (h.state === "ko") { fall = h.fall; aL = aR = -2.6 * h.fall; zL = -0.5; zR = 0.5; kL = -0.3; kR = 0.2; hy = Math.sin(now / 300) * 0.3; }
    if (h.state === "leave") { hx = 0.35; lean = 0.1; aL = aR = s * 0.2 * sw; bob *= 0.4; kL *= 0.6; kR = -s * 0.2 * sw; }   // head down, limping
    root.rotation.set(-Math.PI / 2 * (1 - (1 - fall) ** 2), h.yaw, 0);
    root.position.y += bob + 0.16 * fall;
    h.body.rotation.x = lean; head.rotation.set(hx + lean, hy, hz);
    head.position.set(0, 1.49 * Math.cos(lean), 1.49 * Math.sin(lean));
    armL.position.set(-0.34, 1.42 * Math.cos(lean), 1.42 * Math.sin(lean)); armR.position.set(0.34, 1.42 * Math.cos(lean), 1.42 * Math.sin(lean));
    armL.rotation.set(aL + lean, 0, zL); armR.rotation.set(aR + lean, 0, zR);
    legL.rotation.set(kL, 0, 0); legR.rotation.set(kR, 0, 0);
    const m = h.hitT > 0 ? hitMat : mat; for (const o of h.meshes) o.material = m;
  }
  function draw(now) {
    let n = 0;
    for (const h of rigs) if (h.state === "ko" && h.fall > 0.9 && n + 3 <= MAXS) {      // stars round the head of the fallen
      const hdx = h.x - Math.sin(h.yaw) * 1.65 * h.s, hdz = h.z - Math.cos(h.yaw) * 1.65 * h.s, hy = h.y + 0.55;
      for (let k = 0; k < 3; k++) {
        const a = now / 300 + k * 2.09 + h.ph;
        Q.setFromEuler(E.set(0, -a, now / 200)); M.compose(V.set(hdx + Math.cos(a) * 0.28, hy + Math.sin(now / 150 + k) * 0.04, hdz + Math.sin(a) * 0.28), Q, S3.set(1, 1, 1));
        stars.setMatrixAt(n++, M);
      }
    }
    stars.count = n; stars.instanceMatrix.needsUpdate = true;
    n = 0;
    for (const c of cans) { Q.setFromEuler(E.set(c.spin, c.spin * 0.7, 0)); M.compose(V.set(c.x, c.y, c.z), Q, S3.set(1.5, 1.5, 1.5)); canMesh.setMatrixAt(n++, M); }
    canMesh.count = n; canMesh.instanceMatrix.needsUpdate = true;
    n = 0;
    for (const p of pucks) { Q.setFromAxisAngle(upV, p.spin); M.compose(V.set(p.x, p.y, p.z), Q, S3.set(1.3, 1.3, 1.3)); puckMesh.setMatrixAt(n++, M); }
    puckMesh.count = n; puckMesh.instanceMatrix.needsUpdate = true;
    prop.position.y = G.groundAt(stickAt.x, stickAt.z) + 1.0 + (active ? 0 : Math.abs(Math.sin(now / 420)) * 0.04);
  }

  // ------------------------------------------------------------ per frame
  function update(dt, now) {
    const play = G.mode() === "play", dHome = Math.hypot(home.x - pl.x, home.z - pl.z), show = dHome < SHOW_D;
    barrier.visible = prop.visible = show && !active;
    if (!show) { for (const h of rigs) h.root.visible = false; stars.count = canMesh.count = puckMesh.count = 0; return; }
    if (dt && play) {
      if (!active) {
        homeCool = Math.max(0, homeCool - dt);
        if (dHome > 6) away = true;
        if (!idleOn && homeCool <= 0 && rigs.every(h => h.state === "off" || h.state === "leave") && dHome > 30) idle();
        if (!greeted && dHome < 60) { greeted = true; G.banner("PATINOIRE DES VERNETS", "LES SUPPORTERS DU HC ROSTIGRABEN CHERCHENT LA BAGARRE · PRENEZ LA CROSSE", 3200, "rocket"); }
        if (idleOn && dHome < 40 && (chantT -= dt) <= 0) {
          chantT = rnd(2.2, 3.5); const h = crew[(Math.random() * crew.length) | 0];
          if (h) { for (const o of crew) if (Math.random() < 0.6) setTimeout(() => ohHe(o), rnd(0, 60)); if (dHome < 25 && inView(h)) G.pop(pick(CHANTS), "small"); }
        }
        if (idleOn && away && homeCool <= 0 && Math.hypot(stickAt.x - pl.x, stickAt.z - pl.z) < 2.2) enter();
        if (Math.random() < dt * 3 && idleOn && dHome < 25) G.emit(stickAt.x + rnd(-0.3, 0.3), prop.position.y + rnd(-0.6, 0.6), stickAt.z + rnd(-0.3, 0.3), 0, 0.8, 0, Y, 0.8, 0, false);
      } else {
        coolT -= dt;
        if (pressed) chargeT = Math.min(0.8, chargeT + dt);
        if (pressed && !G.firing()) {
          pressed = false;
          if (coolT <= 0) {
            if (chargeT < 0.22) { swingT = 0.3; swingHit = false; coolT = 0.36; swish(); }
            else slapshot((chargeT - 0.22) / 0.58);
          }
          chargeT = 0;
        }
        if (swingT > 0) { swingT -= dt; if (!swingHit && swingT < 0.17) { swingHit = true; swingHits(); } }
        if (between > 0 && (between -= dt) <= 0) startPeriod(period + 1);
        if (dHome > FLEE_R) { leave("fled"); }
      }
      const P = PER[period] || PER[0], front = crew.filter(h => up(h) && h.state !== "chant").sort((a, b) => near(a) - near(b)).slice(0, active && between <= 0 ? P.front : 0);
      for (const h of rigs) if (h.state !== "off") step(h, between > 0 && up(h) ? 0 : dt, front);
      stepPucks(dt); stepCans(dt);
    }
    for (const h of rigs) if (h.state !== "off") { h.root.visible = true; pose(h, now); }
    draw(now);
  }

  return {
    get active() { return active; },
    get charge() { return chargeT; },
    get swing() { return swingT > 0 ? 1 - swingT / 0.3 : 0; },
    get hudName() { return between > 0 ? "CROSSE · PAUSE" : `CROSSE · ${NTH[period]} PERIODE`; },
    get hudAmmo() { const n = crew.length; return `KO ${crew.filter(h => h.state === "ko").length}/${n}`; },
    vmGeo, home, update,
    press() { if (active && G.mode() === "play") pressed = true; },
    knockout() { leave("ko"); },
    show(on) { if (!on) { for (const h of rigs) h.root.visible = false; barrier.visible = prop.visible = false; stars.count = canMesh.count = puckMesh.count = 0; } },
    dots(dot) {
      for (const h of rigs) if (h.state !== "off" && h.root.visible && Math.hypot(h.x - pl.x, h.z - pl.z) < 190) dot(h.x, h.z, h.state === "ko" ? "#8a7a3a" : h.capo ? "#c23a22" : "#f2c418", h.capo ? 3.5 : 2.5);
      if (!active && Math.hypot(home.x - pl.x, home.z - pl.z) < 200) dot(stickAt.x, stickAt.z, "#f2c418", 4);
    },
    reset() { if (active) { active = false; G.onExit(); } pucks.length = cans.length = 0; pressed = false; chargeT = 0; swingT = 0; homeCool = 0; away = true; greeted = false; between = 0; prop.visible = true; idle(); },
    warm(M0) { for (const m of [stars, canMesh, puckMesh]) { m.count = 1; m.setMatrixAt(0, M0); m.instanceMatrix.needsUpdate = true; } },
    unwarm() { stars.count = canMesh.count = puckMesh.count = 0; },
    debug: { rigs, enter, leave, home, door, stickAt, get crew() { return crew; }, get period() { return period; }, get between() { return between; },
      swing() { swingT = 0.3; swingHit = false; }, slap: p => slapshot(p), hit, endPeriod, startPeriod, pucks, cans },
    dispose() {
      for (const h of rigs) scene.remove(h.root);
      for (const o of [barrier, prop, stars, canMesh, puckMesh]) { scene.remove(o); o.dispose?.(); }
      for (const g of geos) g.dispose();
      for (const m of [mat, hitMat, fxMat, barrier.material, prop.material]) m.dispose();
    },
  };
}
