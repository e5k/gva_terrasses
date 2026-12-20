// "A la pêche": a fishing side game in the street shooter (shooter.js), on Île Rousseau. A rod and a bucket lean on
// the Rousseau statue; walk up to them and you fish the Rhône from the south tip of the island. Three fish, in order:
// three perch on worms, then a pike on a perch as live bait, then the catfish (silure), called up with a wooden clonk
// and a ball of worms. Hold to cast (longer = further), click when the float goes under, then hold to reel and let go
// when the fish runs (the tension gauge must stay out of the red). The pike and the catfish are not kept: you kiss them
// on the mouth and drop them back in the Rhône. Lose the catfish's tug of war and you go in (PLOUF).
// Walk away with perch in the bucket and you eat them (FILETS DE PERCHE, +25 HP each). Villains stay away while you fish.
//
// shooter.js passes its helpers in G and calls update() every frame and pose(vm) after it has placed the viewmodel.

const ISLAND = [2096, 1726, 2150, 1790];      // scene box of Île Rousseau (x0, z0, x1, z1)
const LEAVE_R = 10;                            // walk this far from the railing and you put the rod down
const PERCH_N = 3;
const FISH = {
  perch: { name: "PERCHE", len: [0.16, 0.3], bite: [2, 5], win: 0.6, stam: 4, pull: [0.22, 0.42], reel: 2.6, run: null, snapT: 2.2, slackT: 3.2, pts: 1 },
  pike: { name: "BROCHET", len: [0.62, 1.0], bite: [3.5, 7], win: 1.0, swallow: 2.0, stam: 13, pull: [0.3, 0.55], reel: 2.0, run: [2.2, 4.2, 0.9, 1.8], jump: true, snapT: 1.5, slackT: 2.6, pts: 5 },
  cat: { name: "SILURE", len: [1.6, 2.4], bite: [2.5, 4.5], win: 1.5, stam: 42, pull: [0.4, 0.62], reel: 1.25, run: [3, 5.5, 1.6, 3.2], snapT: 1e9, dragT: 1.8, slackT: 3.2, pts: 30 },
};
const CLONK_BEAT = 0.72, CLONK_N = 8, CLONK_OK = 6, CLONK_TOL = 0.17;
const CSS = `.santa.shoot .sfish{position:absolute;left:0;right:0;top:64px;display:flex;flex-direction:column;align-items:center;gap:8px;font:12px/1 var(--px);color:var(--amber);text-shadow:2px 2px 0 #031f29;pointer-events:none}
.santa.shoot .sfish .row{display:flex;gap:22px}.santa.shoot .sfish i{font-style:normal;color:var(--cream)}.santa.shoot .sfish .done{color:#8fd18a}
.santa.shoot .sfish .hint{color:var(--cream);font-size:11px;min-height:12px}.santa.shoot .sfish .hint.hot{color:#ff6a3a;animation:sblink .4s steps(1) infinite}
.santa.shoot .sfgauge{position:absolute;right:28px;top:50%;width:16px;height:180px;transform:translateY(-50%);border:3px solid #031f29;background:#031f2999;pointer-events:none}
.santa.shoot .sfgauge b{position:absolute;left:0;right:0;bottom:0;background:#8fd18a}.santa.shoot .sfgauge b.mid{background:#edb957}.santa.shoot .sfgauge b.hi{background:#ff6a3a}
.santa.shoot .sfgauge::before{content:"";position:absolute;left:-3px;right:-3px;top:15%;border-top:2px dashed #ff6a3a}
.santa.shoot .sfgauge span{position:absolute;bottom:-20px;left:50%;transform:translateX(-50%);font:9px/1 var(--px);color:var(--cream);white-space:nowrap}
.santa.shoot .sfring{position:absolute;left:50%;top:58%;width:90px;height:90px;margin:-45px 0 0 -45px;pointer-events:none}
.santa.shoot .sfring i{position:absolute;inset:0;border:4px solid var(--amber);border-radius:50%}
.santa.shoot .sfring u{position:absolute;inset:30px;border-radius:50%;background:#a0703a;box-shadow:0 0 0 3px #031f29}
.santa.shoot .sfring b{position:absolute;top:104px;left:50%;transform:translateX(-50%);font:11px/1 var(--px);color:var(--cream);white-space:nowrap;text-shadow:2px 2px 0 #031f29}
.santa.shoot.touch .sfish{top:44px;font-size:10px}.santa.shoot.touch .sfgauge{right:auto;left:16px;height:130px}`;

export function makeFishing(G) {
  const { THREE, scene, vox, toon, rnd, clamp, pl } = G;
  const pick = a => a[(Math.random() * a.length) | 0];
  const C = { rod: 0x2a2f36, rodL: 0x4a535e, cork: 0xc8a06a, reel: 0x9aa1a3, reelD: 0x5b6266, skin: 0xf0c49c, red: 0xd8402a,
    white: 0xf4f1e8, bucket: 0x3f7fb0, bucketD: 0x2c5a80, wood: 0x8a5a32, woodL: 0xa8743e, worm: 0xd77a7a, pink: 0xf08aa8 };

  // ------------------------------------------------------------ models (fish: length 1 along z, mouth at +z, belly at y 0)
  const geos = [], mat = toon({ emissive: 0x7a7a7a });
  const mk = list => { const g = vox(list); geos.push(g); return g; };
  function perchModel() {
    const B = 0x6f8a3a, D = 0x2e3a1c, Bl = 0xe6e0b0, F = 0xe0582a;
    const L = [
      [-0.09, 0.02, -0.3, 0.09, 0.26, 0.32, B], [-0.08, 0.0, -0.25, 0.08, 0.06, 0.28, Bl],       // body, pale belly
      [-0.06, 0.05, 0.3, 0.06, 0.2, 0.46, B], [-0.04, 0.07, 0.46, 0.04, 0.15, 0.5, 0xc0503a],     // head, mouth
      [-0.065, 0.15, 0.38, 0.065, 0.19, 0.42, 0x15181a],                                         // eyes
      [-0.05, 0.06, -0.48, 0.05, 0.22, -0.3, B], [-0.015, -0.02, -0.62, 0.015, 0.32, -0.46, F],   // tail
      [-0.015, 0.26, -0.15, 0.015, 0.42, 0.2, D], [-0.015, 0.26, -0.28, 0.015, 0.34, -0.15, B],  // spiny dorsal
      [-0.11, -0.06, 0.12, -0.06, 0.04, 0.22, F], [0.06, -0.06, 0.12, 0.11, 0.04, 0.22, F],       // red-orange fins
      [-0.015, -0.08, -0.22, 0.015, 0.02, -0.08, F],
    ];
    for (const z of [-0.2, -0.04, 0.12, 0.26]) L.push([-0.095, 0.08, z, 0.095, 0.27, z + 0.06, D]);   // dark bars
    return L;
  }
  function pikeModel() {
    const B = 0x5e7034, D = 0x3c4a22, Bl = 0xe8e2c0, S = 0xd8d49a, F = 0x8a6a2a;
    const L = [
      [-0.06, 0.0, -0.3, 0.06, 0.13, 0.3, B], [-0.05, 0.0, -0.28, 0.05, 0.03, 0.28, Bl],
      [-0.05, 0.02, 0.3, 0.05, 0.11, 0.38, B], [-0.04, 0.02, 0.38, 0.04, 0.07, 0.5, B],            // duck-bill snout
      [-0.035, 0.07, 0.38, 0.035, 0.09, 0.48, D], [-0.052, 0.08, 0.31, 0.052, 0.11, 0.35, 0x15181a],
      [-0.03, 0.03, 0.42, 0.03, 0.04, 0.5, 0xf4f1e8],                                               // teeth
      [-0.04, 0.02, -0.42, 0.04, 0.12, -0.3, B], [-0.012, -0.04, -0.56, 0.012, 0.18, -0.42, F],
      [-0.012, 0.12, -0.36, 0.012, 0.2, -0.24, F], [-0.012, -0.05, -0.34, 0.012, 0.0, -0.22, F],    // dorsal + anal far back
      [-0.08, -0.02, 0.18, -0.05, 0.03, 0.26, F], [0.05, -0.02, 0.18, 0.08, 0.03, 0.26, F],
    ];
    for (let k = 0; k < 9; k++) { const z = -0.26 + k * 0.065, y = 0.04 + (k % 3) * 0.025; L.push([-0.062, y, z, 0.062, y + 0.018, z + 0.03, S]); }
    return L;
  }
  function catModel() {
    const B = 0x3a3832, D = 0x24231f, Bl = 0xcfc6b0, F = 0x2a2924;
    return [
      [-0.11, 0.0, -0.1, 0.11, 0.16, 0.3, B], [-0.1, 0.0, -0.08, 0.1, 0.03, 0.3, Bl],               // fat front body
      [-0.08, 0.01, -0.42, 0.08, 0.13, -0.1, B], [-0.05, 0.02, -0.56, 0.05, 0.1, -0.42, B],         // tapering tail
      [-0.13, 0.0, 0.3, 0.13, 0.12, 0.46, B], [-0.12, 0.0, 0.46, 0.12, 0.07, 0.5, 0xb0a890],         // huge flat head, wide mouth
      [-0.11, 0.07, 0.4, -0.08, 0.1, 0.43, 0x15181a], [0.08, 0.07, 0.4, 0.11, 0.1, 0.43, 0x15181a],   // tiny eyes
      [-0.012, -0.03, -0.42, 0.012, 0.0, 0.0, F],                                                     // long anal fin
      [-0.012, 0.16, 0.05, 0.012, 0.22, 0.12, F], [-0.015, -0.02, -0.66, 0.015, 0.14, -0.55, F],
      [-0.12, 0.02, 0.48, -0.105, 0.035, 0.78, D], [0.105, 0.02, 0.48, 0.12, 0.035, 0.78, D],        // the two long barbels
      [-0.14, 0.015, 0.7, -0.12, 0.03, 0.82, D], [0.12, 0.015, 0.7, 0.14, 0.03, 0.82, D],
      [-0.08, -0.01, 0.48, -0.07, 0.0, 0.58, D], [0.07, -0.01, 0.48, 0.08, 0.0, 0.58, D],            // chin barbels
      [-0.04, -0.01, 0.48, -0.03, 0.0, 0.56, D], [0.03, -0.01, 0.48, 0.04, 0.0, 0.56, D],
      [-0.15, 0.0, 0.18, -0.11, 0.04, 0.26, F], [0.11, 0.0, 0.18, 0.15, 0.04, 0.26, F],
    ];
  }
  const FISHGEO = { perch: mk(perchModel()), pike: mk(pikeModel()), cat: mk(catModel()) };
  const blushGeo = mk([[-0.135, 0.04, 0.33, -0.125, 0.09, 0.4, C.pink], [0.125, 0.04, 0.33, 0.135, 0.09, 0.4, C.pink]]);
  // the fish you are playing, and the one in your hands; models are offset so that the mouth is at the group's origin
  function fishRig() {
    const g = new THREE.Group(), m = new THREE.Mesh(FISHGEO.perch, mat), b = new THREE.Mesh(blushGeo, toon({ emissive: 0xd06080 }));
    m.position.z = -0.5; m.add(b); b.visible = false;
    g.add(m); g.visible = false; scene.add(g); m.castShadow = true;
    return { g, m, b, set(kind, len) { m.geometry = FISHGEO[kind]; g.scale.setScalar(len); b.visible = false; } };
  }
  const water1 = fishRig(), hand = fishRig();
  // the rod in your hands (viewmodel): straight along -z, the shooter tilts it up
  const ROD = 1.45;
  const rodGeo = mk([
    [-0.022, -0.022, 0.08, 0.022, 0.022, 0.22, C.cork], [-0.018, -0.018, -0.1, 0.018, 0.018, 0.08, C.cork],
    [-0.03, -0.075, -0.02, 0.03, -0.02, 0.06, C.reel], [-0.045, -0.085, 0.0, -0.03, -0.035, 0.04, C.reelD],  // reel
    [-0.012, -0.012, -0.55, 0.012, 0.012, -0.1, C.rod], [-0.009, -0.009, -1.0, 0.009, 0.009, -0.55, C.rodL],
    [-0.006, -0.006, -ROD, 0.006, 0.006, -1.0, C.rod], [-0.01, -0.03, -0.5, 0.01, -0.012, -0.47, C.reel],   // a guide ring
    [-0.03, -0.12, 0.02, 0.03, -0.02, 0.16, C.skin], [-0.045, -0.06, 0.07, -0.025, -0.01, 0.13, C.skin],    // hand
  ]);
  const clonkGeo = mk([[-0.02, -0.02, -0.1, 0.02, 0.02, 0.12, C.wood], [-0.035, -0.03, -0.28, 0.035, 0.03, -0.1, C.woodL],
    [-0.05, -0.012, -0.3, 0.05, 0.012, -0.24, C.woodL], [-0.03, -0.12, 0.02, 0.03, -0.02, 0.14, C.skin]]);
  // float: red top, white bottom, antenna (drawn big enough to see at 30 m)
  const floatGeo = mk([[-0.06, -0.08, -0.06, 0.06, 0.0, 0.06, C.white], [-0.07, 0.0, -0.07, 0.07, 0.1, 0.07, C.red],
    [-0.015, 0.1, -0.015, 0.015, 0.32, 0.015, C.red], [-0.02, 0.28, -0.02, 0.02, 0.34, 0.02, C.white]]);
  const float = new THREE.Mesh(floatGeo, mat); float.scale.setScalar(1.6); float.visible = false; scene.add(float);
  // the rod leaning on the statue's plinth + the bucket
  const propGeo = mk([
    [-0.22, 0, -0.22, 0.22, 0.45, 0.22, C.bucket], [-0.24, 0.4, -0.24, 0.24, 0.47, 0.24, C.bucketD], [-0.18, 0.44, -0.18, 0.18, 0.46, 0.18, 0x2b4a5a],
    [0.32, 0, 0.1, 0.38, 0.1, 0.16, C.cork], [0.33, 0.1, 0.11, 0.37, 2.2, 0.15, C.rod], [0.335, 2.2, 0.115, 0.365, 2.9, 0.145, C.rodL],
    [0.28, 0.25, 0.08, 0.32, 0.35, 0.18, C.reel],
    [-0.12, 0.47, -0.05, 0.05, 0.5, 0.03, C.worm], [-0.02, 0.47, 0.02, 0.12, 0.5, 0.07, C.worm],
  ]);
  const prop = new THREE.Mesh(propGeo, mat); prop.castShadow = true; scene.add(prop);
  // a dark shape under the water before a big one bites
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.5, 20), new THREE.MeshBasicMaterial({ color: 0x0a1418, transparent: true, opacity: 0, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.visible = false; scene.add(shadow); geos.push(shadow.geometry);
  // the line: a sagging curve from the rod tip
  const NL = 24, linePos = new Float32Array(NL * 3), lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute("position", new THREE.BufferAttribute(linePos, 3)); geos.push(lineGeo);
  const line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: 0xf4f1e8, transparent: true, opacity: 0.85, depthWrite: false }));
  line.frustumCulled = false; line.visible = false; scene.add(line);

  // ------------------------------------------------------------ places
  const water = (x, z) => G.code(x, z) === 255;
  const bridge = (x, z) => { const c = G.code(x, z); return c > 180 && c < 255; };
  const onIsland = (x, z) => x >= ISLAND[0] && x <= ISLAND[2] && z >= ISLAND[1] && z <= ISLAND[3];
  // the statue: the solid cells on the island
  let sx = 0, sz = 0, sn = 0;
  for (let z = ISLAND[1]; z < ISLAND[3]; z++) for (let x = ISLAND[0]; x < ISLAND[2]; x++) { const c = G.code(x + 0.5, z + 0.5); if (c >= 1 && c <= 180) { sx += x + 0.5; sz += z + 0.5; sn++; } }
  const statue = sn ? { x: sx / sn, z: sz / sn } : { x: 2116, z: 1769 };
  const [hx, hz] = G.standSpot(statue.x, statue.z + 2.4);
  const home = { x: hx, z: hz };
  // the railing: the most southern standable spot of the island, facing the longest stretch of open Rhône
  let best = null;
  for (let x = ISLAND[0] + 2; x < ISLAND[2] - 2; x += 1) for (let z = ISLAND[3]; z > ISLAND[1]; z -= 0.5) {
    if (G.reachAt(x, z) && G.free(x, z)) { if (!best || z > best.z) best = { x, z }; break; }
  }
  const [px0, pz0] = best ? G.standSpot(best.x, best.z - 0.6) : [home.x, home.z + 6];
  const spot = { x: px0, z: pz0 };
  const fwdOf = a => [Math.sin(a), -Math.cos(a)];
  let yaw0 = Math.PI, run0 = -1;
  for (let a = Math.PI - 1; a <= Math.PI + 1.001; a += 0.05) {
    const [fx, fz] = fwdOf(a); let n = 0, seen = false;
    for (let d = 1; d < 45; d++) { if (water(spot.x + fx * d, spot.z + fz * d)) { n++; seen = true; } else if (seen) break; else if (d > 4) break; }
    if (n > run0) { run0 = n; yaw0 = a; }
  }
  // which side the Pont des Bergues is on (+1 = turning right / growing yaw)
  let pierSide = 1;
  for (const s of [1, -1]) { const [fx, fz] = fwdOf(yaw0 + s * 1.0); for (let d = 4; d < 70; d++) if (bridge(spot.x + fx * d, spot.z + fz * d)) { pierSide = s; d = 99; } }

  // ------------------------------------------------------------ sound
  const plop = () => { G.tone(620, 0.12, 0.16, "sine", 0, 0, 200); G.noise(0.12, 1400, 500, 1, 0.12, "lowpass"); };
  const bloup = (v = 1) => G.tone(170, 0.2, 0.14 * v, "sine", 0, 0, 80);
  const whoosh = () => G.noise(0.3, 900, 2600, 0.7, 0.22);
  const tick = () => G.tone(2300, 0.012, 0.035, "square");
  const scream = () => G.noise(0.1, 4200, 2600, 3, 0.06);
  const snapS = () => { G.noise(0.07, 7000, 9000, 1, 0.35, "highpass"); G.tone(1700, 0.12, 0.12, "square", 0, 0, 300); };
  const splash = (v = 1) => { G.noise(0.32, 1400, 300, 0.6, 0.35 * v, "lowpass"); G.noise(0.15, 3000, 1200, 1, 0.12 * v); };
  const clonkS = () => { G.tone(96, 0.4, 0.55, "sine", 0, 0, 52); G.noise(0.09, 500, 180, 1, 0.3, "lowpass"); G.tone(400, 0.05, 0.08, "triangle", 0, 0, 180); };
  const kissS = (long) => { G.tone(700, 0.09, 0.14, "sine", 0, 0, 1500); G.tone(1500, long ? 0.4 : 0.18, 0.12, "triangle", 0.1, 0, 420); G.noise(0.06, 3000, 5000, 1, 0.1, "highpass", 0, 0.11); };
  const ripple = (x, z, n = 10, big = 1) => { const y = G.groundAt(x, z); for (let q = 0; q < n; q++) G.emit(x, y, z, rnd(-1, 1) * big, rnd(1, 2.6) * big, rnd(-1, 1) * big, q % 2 ? 0xdff4ff : 0x7fd0e0, 0.6, 9.8, false); };

  // ------------------------------------------------------------ HUD
  const hudEl = document.createElement("div"); hudEl.className = "sfish"; hudEl.hidden = true; G.el.appendChild(hudEl);
  const gauge = document.createElement("div"); gauge.className = "sfgauge"; gauge.hidden = true; gauge.innerHTML = "<b></b><span>TENSION</span>"; G.el.appendChild(gauge);
  const ring = document.createElement("div"); ring.className = "sfring"; ring.hidden = true; ring.innerHTML = "<i></i><u></u><b></b>"; G.el.appendChild(ring);
  if (!document.getElementById("fishing-css")) { const st = document.createElement("style"); st.id = "fishing-css"; st.textContent = CSS; document.head.appendChild(st); }
  let hint = "", hot = false;
  function say(t, h = false) { if (t === hint && h === hot) return; hint = t; hot = h; drawHud(); }
  function drawHud() {
    const p = Math.min(PERCH_N, perch), dots = (n, of) => "●".repeat(n) + "○".repeat(Math.max(0, of - n));
    hudEl.innerHTML = `<div class="row"><span class="${got3 ? "done" : ""}">PERCHES <i>${got3 ? "✓" : dots(p, PERCH_N)}</i></span>`
      + `<span class="${pikeDone ? "done" : ""}">BROCHET <i>${pikeDone ? "✓" : "○"}</i></span><span>SILURE <i>○</i></span></div>`
      + `<div class="hint ${hot ? "hot" : ""}">${hint}</div>`;
  }

  // ------------------------------------------------------------ state
  let active = false, homeCool = 0, perch = 0, got3 = false, pikeDone = false, held = false, forceHeld = null, prevHeld = false;
  let st = "ready", t = 0, charge = 0, fish = null, cast = null, clonk = null, landT = 0, kindNow = "perch";
  let T = 0, redT = 0, slackT = 0, tickT = 0, screamT = 0;
  const fl = { x: 0, y: 0, z: 0, bx: 0, bz: 0 };          // float position, and where it settled
  const stage = () => pikeDone ? "cat" : got3 && perch > 0 ? "pike" : "perch";
  const bait = () => ({ perch: "VERS", pike: `VIF x${perch}`, cat: "PELOTE DE VERS" })[stage()];
  const ext = () => G.touch ? 0.2 : 0;
  const CLICK = () => G.touch ? "FEU" : "CLIC";

  function enter() {
    active = true; st = "ready"; charge = 0; fish = null; cast = null; clonk = null; held = prevHeld = G.firing();
    pl.x = spot.x; pl.z = spot.z; G.place(spot.x, spot.z, yaw0);
    G.onEnter(rodGeo); prop.visible = false; hudEl.hidden = false; kindNow = stage();
    G.banner("A LA PECHE!", `${G.touch ? "MAINTIENS FEU" : "MAINTIENS LE CLIC"} POUR LANCER · 3 PERCHES, 1 BROCHET, LE SILURE`, 3400, "rocket");
    readyHint(); G.hud();
  }
  function readyHint() { say(stage() === "cat" ? `${CLICK()} MAINTENU: LANCER LA PELOTE` : `${CLICK()} MAINTENU: LANCER (${bait()})`); }
  function leave(how) {
    active = false; homeCool = how === "win" ? 90 : 8; st = "ready"; fish = null; cast = null; clonk = null;
    float.visible = line.visible = shadow.visible = water1.g.visible = hand.g.visible = false; prop.visible = true;
    hudEl.hidden = true; gauge.hidden = true; ring.hidden = true;
    G.onExit();
    if (how === "win") {
      const left = perch; G.addScore(FISH.cat.pts + left); G.heal(100); trophy(left);
      perch = 0; got3 = false; pikeDone = false;
    } else if (perch > 0 && how === "posee") {
      const n = perch; perch = 0; got3 = false; G.heal(25 * n); G.sfx.gulp();
      G.banner("FILETS DE PERCHE!", `+${25 * n} SANTE · ${n} PERCHE${n > 1 ? "S" : ""} MANGEE${n > 1 ? "S" : ""} · LE SEAU EST VIDE`, 2600);
    } else if (how === "posee") G.banner("CANNE POSEE", pikeDone ? "LE SILURE T'ATTEND" : "REVIENS QUAND TU VEUX", 1800);
    G.hud();
  }
  function trophy(left) {
    G.sfx.fanfare(); setTimeout(() => G.sfx.fanfare(), 700); G.flash(0xedb957, 0.4);
    G.banner("ROI DU RHONE!", `+${(FISH.cat.pts + left) * 100}${left ? ` · ${left} FILET${left > 1 ? "S" : ""} DE PERCHE EN PRIME` : ""} · SANTE A FOND`, 7000, "award");
    const tb = G.q(".sbanner"), cv = document.createElement("canvas"); cv.className = "strophy"; cv.width = 112; cv.height = 64; tb.prepend(cv);
    const g = cv.getContext("2d"), P = { Y: "#edb957", K: "#3a3832", B: "#cfc6b0", E: "#15181a", R: "#f08aa8" }, A = [
      "...Y.Y.Y.............", "...YYYYY.............", "..KKKKKKKK...........", ".KKEKKKKKKKKKK....K..", "KKKKKKKKKKKKKKKKKKK..",
      "RRKKKKKKKKKKKKKKKKKKK", "BBBBBBBBBBBBBBBBBBK..", ".K.K..............K..", "K...K................", "..........R.R........"];
    A.forEach((row, r) => [...row].forEach((ch, c) => { if (P[ch]) { g.fillStyle = P[ch]; g.fillRect(c * 5, r * 6 + 2, 5, 6); } }));
  }

  // ------------------------------------------------------------ cast, bite, strike
  const tipV = new THREE.Vector3(), tmp = new THREE.Vector3(), fwd = new THREE.Vector3();
  let vmRef = null;
  function rodTip(out) {
    if (vmRef) { vmRef.updateMatrixWorld(); return vmRef.localToWorld(out.set(0, 0, -ROD)); }
    return out.set(pl.x, pl.y + 0.6, pl.z);
  }
  function doCast(power) {
    const k = stage(); kindNow = k;
    const d = 5 + 25 * power, y = G.yaw(), [fx, fz] = fwdOf(y);
    rodTip(tipV);
    cast = { x0: tipV.x, y0: tipV.y, z0: tipV.z, x1: pl.x + fx * d, z1: pl.z + fz * d, t: 0, dur: 0.5 + d / 45 };
    st = "cast"; whoosh(); say("...");
  }
  function landed() {
    const { x1: x, z1: z } = cast; cast = null;
    if (!water(x, z)) { G.pop(bridge(x, z) ? "SUR LE PONT!" : "PAS DANS L'EAU!", "small"); G.noise(0.05, 2500, 1200, 2, 0.15); toReady(); return; }
    fl.x = fl.bx = x; fl.z = fl.bz = z; plop(); ripple(x, z, 8);
    if (kindNow === "cat") { st = "clonk"; clonk = { t: -0.6, beat: 0, good: 0, hitBeat: -1 }; ring.hidden = false; ring.querySelector("b").textContent = `${CLICK()} EN RYTHME: CLONK!`; say("APPELLE LE SILURE AVEC LE CLONK"); G.setVM(clonkGeo); return; }
    st = "wait"; t = rnd(...FISH[kindNow].bite); fish = { k: kindNow, nib: kindNow === "perch" ? 1 + ((Math.random() * 3) | 0) : 0, nibT: 0, dip: 0 };
    say(kindNow === "pike" ? "LE VIF NAGE... ATTENDS" : "ATTENDS QUE CA MORDE...");
  }
  function toReady(msg) { st = "ready"; fish = null; float.visible = false; shadow.visible = false; gauge.hidden = true; ring.hidden = true; G.setVM(rodGeo); if (msg) G.pop(msg, "big"); readyHint(); }
  function lostBait() { if (kindNow === "pike" && perch > 0) { perch--; drawHud(); if (perch === 0) G.banner("PLUS DE VIF", "REPECHE UNE PERCHE AUX VERS", 1800); } }
  function strike() {                  // a click while the float is out
    const F = FISH[kindNow];
    if (st === "bite") {
      G.flash(0xedb957, 0.15); G.kick(0.6); G.pop("FERRE!", "big"); splash(0.7); ripple(fl.x, fl.z, 14, 1.3);
      startFight(); return;
    }
    if (st === "nibble" || st === "swallow") {
      lostBait(); G.pop(st === "swallow" ? "TROP TOT! IL RECRACHE" : "TROP TOT!", "big"); bloup(); toReady(); return;
    }
    if (st === "wait") { G.pop("RAMENE", "small"); toReady(); }
    void F;
  }
  function startFight() {
    const F = FISH[kindNow], [fx, fz] = fwdOf(yaw0), dx = fl.x - spot.x, dz = fl.z - spot.z;
    const L = Math.max(4, Math.hypot(dx, dz)), a = Math.atan2(dx, -dz);
    let phi = Math.atan2(Math.sin(a - yaw0), Math.cos(a - yaw0)); void fx; void fz;
    fish = { k: kindNow, len: rnd(...F.len), L, phi, stam: F.stam, stam0: F.stam, p: rnd(...F.pull), pT: 0, run: 0, runT: F.run ? rnd(F.run[0] * 0.5, F.run[1] * 0.6) : 1e9, runDir: 1,
      jumped: false, jump: 0, drag: 0, x: fl.x, z: fl.z, y: G.groundAt(fl.x, fl.z) };
    st = "fight"; T = 0.4; redT = 0; slackT = 0; gauge.hidden = false; float.visible = false; shadow.visible = false;
    water1.set(kindNow, fish.len);
    say(`${CLICK()} MAINTENU: MOULINER · LACHE QUAND IL TIRE`);
  }

  // ------------------------------------------------------------ the fight
  function fight(dt) {
    const F = FISH[fish.k], f = fish, sf = Math.max(0, f.stam / f.stam0);
    // the fish: wobbles, runs, a jump for the pike
    if ((f.pT -= dt) <= 0) { f.pT = rnd(0.6, 1.4); f.pBase = rnd(...F.pull); }
    let p = (f.pBase ?? f.p) * (0.4 + 0.6 * sf);
    if (F.run) {
      if (f.run > 0) { f.run -= dt; p = 0.95; if ((screamT -= dt) <= 0) { screamT = 0.09; if (!held) scream(); } }
      else if ((f.runT -= dt) <= 0 && sf > 0.08) {
        f.run = rnd(F.run[2], F.run[3]) * (0.5 + 0.5 * sf); f.runT = rnd(F.run[0], F.run[1]);
        f.runDir = f.k === "cat" ? (Math.random() < 0.6 ? pierSide : -pierSide) : (Math.random() < 0.5 ? 1 : -1);
        G.pop(f.k === "cat" ? pick(["IL FONCE!", "QUELLE BETE!", "IL TIRE VERS LE FOND!"]) : pick(["IL PART!", "IL FILE!"]), "big");
        splash(0.8); ripple(f.x, f.z, 16, 1.4); G.kick(0.4);
      }
    }
    if (F.jump && !f.jumped && sf < 0.6 && f.run <= 0) { f.jumped = true; f.jump = 1.0; G.pop("SAUT!", "big"); splash(1); ripple(f.x, f.z, 20, 1.6); }
    if (f.jump > 0) { f.jump -= dt; p = Math.max(p, 0.7); }
    // you: hold = reel in (tension up), let go = give line (the fish takes some back)
    const big = f.k === "cat" ? 0.14 : 0;
    const target = held ? 0.3 + big + 0.62 * p + (f.jump > 0 ? 0.3 : 0) : 0.08 + 0.35 * p;
    T += (target - T) * Math.min(1, dt * (held ? 5 : 7));
    if (held) {
      f.L += (f.run > 0 && f.k !== "perch" ? 0.7 : -F.reel * (1 - 0.8 * p)) * dt; f.stam -= dt * 1.5; slackT = 0;
      if ((tickT -= dt) <= 0) { tickT = 0.06; tick(); }
    } else {
      f.L += (f.run > 0 ? 3.2 : 0.6) * p * dt; f.stam -= dt * 0.6;
      if (f.run <= 0) slackT += dt;
    }
    f.L = Math.min(f.L, 45);
    // left / right: the catfish heads for the piers or the weed; pulling the rod the other way brings it back
    const want = Math.atan2(Math.sin(G.yaw() - (yaw0 + f.phi)), Math.cos(G.yaw() - (yaw0 + f.phi)));
    let dphi = (f.run > 0 ? f.runDir * (f.k === "cat" ? 0.22 : 0.1) : Math.sin(performance.now() / 900 + f.len) * 0.05) * dt;
    if (held) dphi += clamp(want, -0.6, 0.6) * (f.k === "cat" ? 0.5 : 0.8) * dt;
    const nphi = clamp(f.phi + dphi, -1.2, 1.2), [nx, nz] = fwdOf(yaw0 + nphi);
    if (water(spot.x + nx * f.L, spot.z + nz * f.L) || f.L < 4) f.phi = nphi;
    const [ux, uz] = fwdOf(yaw0 + f.phi);
    f.x = spot.x + ux * f.L; f.z = spot.z + uz * f.L; f.y = G.groundAt(f.x, f.z);
    if (f.k === "cat") {
      const side = Math.sign(f.phi) || 1;
      if (Math.abs(f.phi) > 0.55 && f.run > 0) say(side > 0 ? "TIRE A GAUCHE!" : "TIRE A DROITE!", true);
      else if (T > 0.85) say("LACHE DU FIL!", true);
      else say(`${CLICK()} MAINTENU: MOULINER · TOURNE POUR LE GUIDER`);
      if (Math.abs(f.phi) > 0.95) {
        snapS(); return lose(side === pierSide ? "LES PILES DU PONT ONT COUPE LE FIL!" : "IL S'EST PRIS DANS LES ALGUES!");
      }
    } else say(T > 0.85 ? "LACHE DU FIL!" : `${CLICK()} MAINTENU: MOULINER · LACHE QUAND IL TIRE`, T > 0.85);
    // red line: snaps (perch, pike) or drags you in (catfish); slack: it shakes free
    if (T > 0.85) { redT += dt; f.drag += dt; pl.shake = Math.max(pl.shake || 0, 0.03); } else { redT = Math.max(0, redT - dt * 2); f.drag = Math.max(0, f.drag - dt); }
    if (f.k === "cat" && f.drag > FISH.cat.dragT) return plouf();
    if (redT > F.snapT) { snapS(); return lose(f.k === "pike" ? "SES DENTS ONT COUPE LE FIL!" : "LE FIL A CASSE!"); }
    if (slackT > F.slackT) { bloup(); return lose("TROP DE MOU: DECROCHE!"); }
    if (f.L < 2.2) return land();
    gauge.firstElementChild.style.height = `${Math.round(clamp(T, 0, 1) * 100)}%`;
    gauge.firstElementChild.className = T > 0.85 ? "hi" : T > 0.6 ? "mid" : "";
  }
  function lose(msg) {
    const k = fish.k; lostBait();
    G.banner(k === "cat" ? "LE SILURE S'EST ECHAPPE" : `${FISH[k].name} PERDU${k === "perch" ? "E" : ""}`, msg, 2200, "boom");
    toReady();
  }
  function plouf() {
    G.flash(0x7fd0e0, 0.6); splash(1.6); G.sfx.over(); ripple(spot.x, spot.z, 30, 2);
    G.setHp(25); G.place(spot.x, spot.z, yaw0);
    G.banner("PLOUF!", "LE SILURE T'A TIRE DANS LE RHONE", 2800, "boom");
    toReady();
  }
  function land() {
    const k = fish.k, len = fish.len; st = "land"; landT = 0; gauge.hidden = true; water1.g.visible = false;
    hand.set(k, len); hand.g.visible = true; splash(0.8);
    const cm = Math.round(len * 100);
    if (k === "perch") {
      perch++; if (perch >= PERCH_N) got3 = true; G.addScore(FISH.perch.pts); drawHud();
      G.banner(`PERCHE! ${cm} CM`, got3 && perch === PERCH_N ? "TROIS PERCHES: MAINTENANT LE BROCHET, AU VIF" : `DANS LE SEAU · ${perch}/${PERCH_N}`, 2200);
    } else if (k === "pike") {
      perch = Math.max(0, perch - 1); pikeDone = true; G.addScore(FISH.pike.pts); drawHud();
      G.banner(`BROCHET! ${cm} CM`, "UN BISOU ET A L'EAU · MAINTENANT LE SILURE", 2600, "rocket");
    } else G.banner(`SILURE! ${(len).toFixed(2).replace(".", ",")} M`, "LE MONSTRE DU RHONE", 2600, "boom");
    say(k === "perch" ? "" : "MWAH...");
    fish = { k, len, kiss: false };
  }
  // the fish in your hands: held up (perch), or brought to your lips, kissed and thrown back (pike, catfish)
  function holdFish(dt) {
    landT += dt;
    const k = fish.k, kiss = k !== "perch", T0 = 0.5, T1 = kiss ? (k === "cat" ? 2.6 : 1.7) : 1.3, T2 = T1 + 0.7;
    G.camera.getWorldDirection(fwd);
    const cam = G.camera.position;
    let d = kiss ? (k === "cat" ? 0.85 : 0.45) : 0.55;
    if (landT < T0) d += (1 - landT / T0) * 0.8;
    const g = hand.g;
    if (landT < T1) {
      g.position.copy(cam).addScaledVector(fwd, d); g.position.y -= kiss ? 0.05 : 0.12;
      g.lookAt(cam); g.rotateY(kiss ? 0.8 : Math.PI / 2); if (kiss) g.rotateX(-0.12);
      g.rotateZ(Math.sin(landT * 18) * 0.06 * (k === "perch" ? 2 : 1));
      if (kiss && !fish.kiss && landT > T0 + 0.15) {
        fish.kiss = true; kissS(k === "cat"); G.pop(k === "cat" ? "MWAAAAH!" : "MWAH!", "kwak");
        if (k === "cat") hand.b.visible = true;
        const hx = cam.x + fwd.x * 1.6, hy = cam.y + 0.25, hz = cam.z + fwd.z * 1.6;
        for (let q = 0; q < (k === "cat" ? 18 : 10); q++) G.emit(hx + rnd(-0.4, 0.4), hy + rnd(0, 0.3), hz + rnd(-0.4, 0.4), rnd(-0.6, 0.6), rnd(0.6, 1.6), rnd(-0.6, 0.6), q % 3 ? 0xf08aa8 : 0xd8402a, rnd(0.8, 1.4), -0.5, false);
      }
    } else {                                                // thrown back / dropped in the bucket
      const u = (landT - T1) / 0.7;
      if (kiss) { const [ux, uz] = fwdOf(yaw0); g.position.set(spot.x + ux * (1 + u * 4), pl.y - 0.3 + Math.sin(u * Math.PI) * 1.2 - u * 1.6, spot.z + uz * (1 + u * 4)); g.rotateX(0.15); }
      else g.position.y -= 0.03;
    }
    if (landT >= T2) {
      hand.g.visible = false; hand.b.visible = false;
      if (kiss) { const [ux, uz] = fwdOf(yaw0); splash(1); ripple(spot.x + ux * 5, spot.z + uz * 5, 18, 1.4); }
      if (k === "cat") { leave("win"); return; }
      if (k === "pike") G.pop("RELACHE!", "small"); else bloup(0.5);
      toReady();
    }
  }

  // ------------------------------------------------------------ the clonk: 8 beats, hit 6 on time
  function clonkStep(dt, pressedNow) {
    clonk.t += dt;
    const ph = clonk.t / CLONK_BEAT, beat = Math.round(ph), off = (ph - beat) * CLONK_BEAT;
    const k = 1 - Math.min(1, Math.abs(off) / 0.3);
    ring.firstElementChild.style.transform = `scale(${(1 + 0.8 * (1 - ((ph % 1) + 1) % 1)).toFixed(3)})`;
    ring.firstElementChild.style.borderColor = k > 0.4 ? "#8fd18a" : "";
    if (pressedNow && beat >= 1 && beat <= CLONK_N && clonk.hitBeat !== beat) {
      clonk.hitBeat = beat; G.setVM(clonkGeo); G.kick(0.9);
      clonkS(); ripple(spot.x + Math.sin(yaw0) * 1.5, spot.z - Math.cos(yaw0) * 1.5, 6, 0.6);
      if (Math.abs(off) <= CLONK_TOL) { clonk.good++; G.pop("CLONK!", "small"); } else G.pop("CLONK?", "small");
    }
    ring.querySelector("b").textContent = `CLONK EN RYTHME · ${clonk.good}/${CLONK_OK} · ${Math.max(0, CLONK_N - Math.max(0, Math.floor(ph)))} TEMPS`;
    if (ph > CLONK_N + 0.5) {
      ring.hidden = true; G.setVM(rodGeo);
      if (clonk.good >= CLONK_OK) { st = "wait"; t = rnd(...FISH.cat.bite); fish = { k: "cat", nib: 0, nibT: 0, dip: 0 }; say("QUELQUE CHOSE D'ENORME APPROCHE..."); G.pop("IL A ENTENDU!", "big"); }
      else { G.pop(`${clonk.good}/${CLONK_OK}: RIEN NE VIENT`, "big"); clonk = { t: -0.8, beat: 0, good: 0, hitBeat: -1 }; ring.hidden = false; G.setVM(clonkGeo); }
    }
  }

  // ------------------------------------------------------------ per frame
  function update(dt, now) {
    const play = G.mode() === "play";
    if (!active) {
      homeCool = Math.max(0, homeCool - dt);
      prop.position.set(home.x, G.surfaceAt(home.x, home.z), home.z); prop.rotation.y = Math.atan2(statue.x - home.x, statue.z - home.z);
      const dH = Math.hypot(home.x - pl.x, home.z - pl.z);
      if (play && dt && dH < 30 && Math.random() < dt * 3) G.emit(home.x + rnd(-0.4, 0.4), G.surfaceAt(home.x, home.z) + rnd(0.5, 2.2), home.z + rnd(-0.4, 0.4), 0, 1, 0, 0xedb957, 0.7, 0, false);
      if (play && dt && homeCool <= 0 && dH < 2.4 && !G.busy()) enter();
      return;
    }
    if (!dt || !play) return;
    held = forceHeld ?? G.firing();
    const pressedNow = held && !prevHeld, released = !held && prevHeld; prevHeld = held;
    const pinned = st === "fight" || st === "land" || st === "clonk" || st === "bite" || st === "swallow" || st === "nibble";
    if (pinned) { pl.x = spot.x; pl.z = spot.z; }
    else if (Math.hypot(pl.x - spot.x, pl.z - spot.z) > LEAVE_R) { leave("posee"); return; }
    switch (st) {
      case "ready":
        if (held) { charge = Math.min(1, charge + dt); say(`PUISSANCE ${Math.round(charge * 100)}%`); }
        if (released) { doCast(charge); charge = 0; }
        break;
      case "cast": {
        cast.t += dt; const u = Math.min(1, cast.t / cast.dur), gy = G.groundAt(cast.x1, cast.z1);
        fl.x = cast.x0 + (cast.x1 - cast.x0) * u; fl.z = cast.z0 + (cast.z1 - cast.z0) * u;
        fl.y = cast.y0 + (gy - cast.y0) * u + Math.sin(u * Math.PI) * (2 + Math.hypot(cast.x1 - cast.x0, cast.z1 - cast.z0) * 0.12);
        float.visible = true; if (u >= 1) landed(); break;
      }
      case "clonk": clonkStep(dt, pressedNow); break;
      case "wait": case "nibble": case "swallow": case "bite": {
        const F = FISH[kindNow], fsh = fish;
        if (pressedNow) { strike(); break; }
        t -= dt;
        // a big one shows its shape first
        if (st === "wait" && kindNow !== "perch" && t < 1.6) {
          const a = 1 - t / 1.6, s = kindNow === "cat" ? 4.5 : 1.8;
          shadow.visible = true; shadow.material.opacity = 0.45 * a; shadow.scale.set(s * 0.4, s, 1);
          shadow.position.set(fl.bx + Math.sin(yaw0) * (1 - a) * 4, G.groundAt(fl.bx, fl.bz) + 0.03, fl.bz - Math.cos(yaw0) * (1 - a) * 4);
          shadow.rotation.z = -yaw0;
        }
        if (st === "wait" && t <= 0) {
          if (kindNow === "perch" && fsh.nib > 0) { st = "nibble"; t = rnd(0.45, 0.85); fsh.dip = 0.25; bloup(0.6); say("CA TOUCHE... PAS ENCORE"); }
          else if (kindNow === "pike") { st = "swallow"; t = F.swallow; say("IL L'A PRIS... LAISSE-LE AVALER", true); bloup(); }
          else { st = "bite"; t = F.win + ext(); fsh.dip = 9; bloup(1.2); ripple(fl.x, fl.z, 12); say(`${CLICK()}! FERRE!`, true); G.pop("!", "big"); }
        } else if (st === "nibble") {
          fsh.dip = Math.max(0, fsh.dip - dt);
          if (t <= 0) { fsh.nib--; st = "wait"; t = fsh.nib > 0 ? rnd(0.4, 0.9) : rnd(0.3, 0.7); }
        } else if (st === "swallow") {
          fl.bx += Math.cos(yaw0) * 0.9 * dt; fl.bz += Math.sin(yaw0) * 0.9 * dt;
          if (t <= 0) { st = "bite"; t = F.win + ext(); fsh.dip = 9; bloup(1.2); say(`${CLICK()}! FERRE!`, true); G.pop("!", "big"); }
        } else if (st === "bite" && t <= 0) {
          lostBait(); G.pop("TROP TARD!", "big"); bloup(0.6); shadow.visible = false;
          if (kindNow === "cat") { toReady("IL EST REPARTI"); break; }
          if (kindNow === "pike") { toReady(); break; }
          st = "wait"; t = rnd(...F.bite); fsh.nib = (Math.random() * 3) | 0; fsh.dip = 0; say("ATTENDS QUE CA MORDE...");
        }
        if (st !== "wait" || kindNow === "perch") { if (st === "bite" || st === "swallow") shadow.visible = false; }
        const gy = G.groundAt(fl.bx, fl.bz), bob = Math.sin(now / 420) * 0.03;
        const sink = st === "bite" ? (kindNow === "cat" ? Math.min(0.5, (F.win + ext() - t) * 0.8) : 0.5) : st === "nibble" ? fsh.dip * 0.5 : st === "swallow" ? 0.18 : 0;
        fl.x = fl.bx; fl.z = fl.bz; fl.y = gy + bob - sink; float.visible = true;
        break;
      }
      case "fight": fight(dt); break;
      case "land": holdFish(dt); break;
    }
    if (st === "fight" && fish) {               // the fish under the surface, visible when close or jumping
      const f = fish, near = f.L < 7, jumpY = f.jump > 0 ? Math.sin((1 - f.jump) * Math.PI) * 1.4 : 0;
      water1.g.visible = near || f.jump > 0;
      water1.g.position.set(f.x, f.y - (near ? 0.15 : 0.1) + jumpY, f.z);
      water1.g.lookAt(pl.x, f.y - 0.1 + jumpY, pl.z);             // mouth toward the player, tail thrashing
      water1.g.rotateY(Math.sin(now / 130) * 0.25); if (f.jump > 0) water1.g.rotateX(-0.6 + (1 - f.jump) * 1.2);
      if (Math.random() < dt * (f.run > 0 ? 14 : 4)) ripple(f.x, f.z, 3, f.k === "cat" ? 1.4 : 0.8);
    }
    float.position.set(fl.x, fl.y, fl.z);
  }
  // after the shooter has placed the viewmodel: tilt the rod up, bend it on a fish, and draw the line from its tip
  function pose(vm) {
    vmRef = vm;
    if (st === "clonk") { vm.rotateX(0.6 - Math.max(0, Math.sin((clonk?.t || 0) / CLONK_BEAT * Math.PI * 2)) * 0.9); line.visible = false; return; }
    const bend = st === "fight" ? T : 0;
    vm.rotateX(0.55 - charge * 0.9 + bend * 0.25 + (st === "cast" ? Math.max(0, 0.6 - cast.t * 3) : 0));
    vm.rotateZ(st === "fight" && fish ? clamp(Math.atan2(Math.sin(yaw0 + fish.phi - G.yaw()), Math.cos(yaw0 + fish.phi - G.yaw())), -0.5, 0.5) * -0.5 : 0);
    if (st === "fight") vm.position.y += Math.sin(performance.now() / 45) * 0.004 * T;
    rodTip(tipV);
    let end = null;
    if (st === "cast" || st === "wait" || st === "nibble" || st === "swallow" || st === "bite") end = tmp.set(fl.x, fl.y + 0.15, fl.z);
    else if (st === "fight" && fish) end = tmp.set(fish.x, fish.y - 0.1, fish.z);
    else if (st === "land") end = hand.g.visible ? tmp.copy(hand.g.position) : null;
    line.visible = !!end;
    if (!end) return;
    const sag = st === "fight" ? 0.3 * (1 - T) : st === "cast" ? 0.1 : 0.9;
    for (let k = 0; k < NL; k++) {
      const u = k / (NL - 1);
      linePos[k * 3] = tipV.x + (end.x - tipV.x) * u;
      linePos[k * 3 + 1] = tipV.y + (end.y - tipV.y) * u - Math.sin(u * Math.PI) * sag * Math.hypot(end.x - tipV.x, end.z - tipV.z) * 0.08;
      linePos[k * 3 + 2] = tipV.z + (end.z - tipV.z) * u;
    }
    lineGeo.attributes.position.needsUpdate = true; lineGeo.computeBoundingSphere();
  }

  return {
    get active() { return active; },
    get hudName() { return `PECHE · ${({ perch: "PERCHES", pike: "BROCHET", cat: "SILURE" })[stage()]}`; },
    get hudAmmo() { return bait(); },
    home, spot, rodGeo, update, pose,
    dots(dot) { dot(home.x, home.z, "#3f7fb0", 4); if (active && fish && st === "fight") dot(fish.x, fish.z, "#edb957", 3); },
    show(on) { prop.visible = on && !active; },
    reset() {
      if (active) { active = false; G.onExit(); }
      perch = 0; got3 = false; pikeDone = false; st = "ready"; fish = null; cast = null; clonk = null; homeCool = 0;
      float.visible = line.visible = shadow.visible = water1.g.visible = hand.g.visible = false; prop.visible = true;
      hudEl.hidden = gauge.hidden = ring.hidden = true;
    },
    debug: {
      enter, leave, get st() { return st; }, get fish() { return fish; }, get T() { return T; }, get clonk() { return clonk; },
      hold(v) { forceHeld = v; }, statue, home, spot, get yaw0() { return yaw0; }, pierSide,
      set(o) { if ("perch" in o) perch = o.perch; if ("got3" in o) got3 = o.got3; if ("pike" in o) pikeDone = o.pike; drawHud(); },
      bite() { if (st === "wait") t = 0; }, castNow(p) { doCast(p); },
    },
    dispose() {
      for (const o of [prop, float, shadow, line, water1.g, hand.g]) scene.remove(o);
      line.material.dispose(); shadow.material.dispose(); hand.b.material.dispose(); water1.b.material.dispose();
      for (const g of geos) g.dispose();
      hudEl.remove(); gauge.remove(); ring.remove();
    },
  };
}
