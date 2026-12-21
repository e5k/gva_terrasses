// A Jamaican-style sound system in the forecourt of the Collège Rousseau (avenue du Bouchet), in the street shooter.
// A sound called "RUDE BOYS" (Seb's name for it): two walls of hand-built speaker boxes,
// a control tower with two turntables and an amp rack, a selector who pulls the tune up now and then, an MC, and a crowd
// that skanks on the beat, with smoke drifting out of the crowd and puffing out of the bass bins on every kick.
// Three of the dancers are skinhead reggae fans, the antiracist kind (porkpie hat, tipped polos, gingham, sta-prest):
// nothing like the villains' look. Nobody here is a target: a shot stops on them and they tell you off.
// The music is synthesised (one-drop riddim, bass, offbeat skank with a dub echo, organ bubble, dub siren), from the
// speakers' position, louder and brighter the closer you are. Villains that come near the dance are pushed back out
// by the bass, and dancing in the crowd heals you a little.
// shooter.js passes its helpers in G and calls update() every frame.

// the north-west façade of the college (SITG outline in the lite model), LV95: the system stands with its back to it
const FACE_A = [2498368.5, 1119302.8], FACE_B = [2498419.4, 1119359.5];
const BPM = 76, STEP = 60 / BPM / 4;     // sixteenth notes
const SHOW_D = 450;                       // further than this: nothing drawn, nothing heard
const HEAR_D = 170;
const W = 0xf4f1e8, K = 0x15181a, RED = 0xc8322a, GOLD = 0xe8b830, GRN = 0x2f8a3a;
const SKIN = { dark: [0x6b4423, 0x553519], brown: [0x8d5a36, 0x744628], white: [0xf1c9a5, 0xd9a982], asian: [0xe8c08f, 0xcfa36f] };

// who is in the dance. hat: tam (crocheted, red/gold/green), pork (porkpie), cap (flat cap), wrap (head wrap), beanie
const CROWD = [
  { skin: "dark", hair: ["locks", 0x1a1410], hat: "tam", top: 0x2f7a3a, legs: 0x3a4a6a, shoes: 0x6b4a2a, style: "skank", spliff: 1 },
  { skin: "brown", f: 1, hair: ["puff", 0x1a1410], hat: "wrap", hatCol: GOLD, top: 0xc23a2a, dress: 1, legs: 0xc23a2a, shoes: 0xe8c08f, style: "wind" },
  // the skinhead reggae fans: porkpie, white polo with black tipping, grey sta-prest, white socks, loafers
  { skin: "dark", hair: ["crop", 0x1a1410], hat: "pork", hatCol: 0x2a2a2a, top: W, tip: K, legs: 0x8a8d90, socks: W, shoes: K, style: "stomp", skinhead: 1 },
  { skin: "white", hair: ["blond", 0xd9b56a], hair2: "locks", top: 0xe8892a, legs: 0x6a6a52, shoes: 0x5a4a3a, style: "rock", spliff: 1 },
  // feathercut, navy polo with gold tipping, burgundy braces, turned-up jeans, cherry boots
  { skin: "white", f: 1, hair: ["feather", 0x9a3e1c], top: 0x1f2c4a, tip: GOLD, braces: 0x6e1f2b, legs: 0x3d5a8a, cuff: 0x9ab0d0, shoes: 0xa01c28, boots: 1, style: "stomp", skinhead: 1 },
  { skin: "asian", f: 1, hair: ["bob", 0x1a1410], top: 0x3d6a9a, legs: K, shoes: W, style: "skank" },
  { skin: "dark", hair: ["crop", 0x9a9a9a], hat: "cap", hatCol: 0x6a5a3a, beard: 0x9a9a9a, top: 0x6a4a2a, jacket: 1, legs: 0x4a3a2a, shoes: K, style: "rock" },
  // gingham button-down, braces, sta-prest, oxblood boots, short crop (not shaved)
  { skin: "white", hair: ["crop", 0x4a3020], top: 0x4a7ac8, check: W, braces: K, legs: 0x3a3a3a, shoes: 0x5a1418, boots: 1, style: "stomp", skinhead: 1 },
  { skin: "brown", f: 1, hair: ["braids", 0x1a1410], top: W, dress: 1, legs: GOLD, shoes: 0x6b4a2a, style: "wind", spliff: 1 },
  { skin: "dark", hair: ["locks", 0x2a1c12], hat: "beanie", hatCol: K, top: 0x2a2a2a, legs: 0x3a4a6a, shoes: W, style: "skank" },
  { skin: "white", f: 1, hair: ["bob", 0x5a3a22], top: 0x5a8a3a, legs: 0x2a2a3a, shoes: 0x5a3a22, style: "rock" },
  { skin: "asian", hair: ["crop", 0x1a1410], top: 0xd9a93a, legs: 0x4a4a4a, shoes: K, style: "skank", spliff: 1 },
];
const TOUCH_KEEP = [0, 1, 2, 4, 5, 7, 8, 9];    // on phones: 8 dancers, the three skins included
const SELECTOR = { skin: "dark", hair: ["locks", 0x1a1410], hat: "tam", top: K, legs: 0x3a3a3a, shoes: 0x6b4a2a, phones: 1, spliff: 1 };
const MC = { skin: "dark", hair: ["crop", 0x1a1410], hat: "cap", hatCol: K, top: GOLD, legs: 0x2a2a2a, shoes: W, mic: 1 };

const MC_LINES = ["BIG UP GENEVE!", "ONE LOVE!", "RESPECT DUE!", "MASSIVE!", "FORWARD!", "BOOOH! BOOOH!", "SOUND SYSTEM CULTURE!",
  "L'HOMME EST NE LIBRE!", "RUDE BOYS IN DA PLACE!", "NO NAZI IN THE DANCE!", "BIG TUNE!", "SELECTA!", "ALL THE ROOTS PEOPLE!"];
const ANGRY = ["HEY! RESPECT!", "ON DANSE ICI!", "PAS DANS LA DANSE!", "OH! CALME-TOI!", "PEACE, FRERE!", "TU VEUX DANSER?"];
const SKIN_ANGRY = ["PAS EUX! SKINS ANTIRACISTES!", "SKINHEAD REGGAE, PAS NAZI!", "LE REGGAE EST JAMAICAIN!", "MAUVAISE CIBLE!"];

export function makeSoundSystem(G) {
  const { THREE, scene, vox, toon, rnd, clamp, pl } = G;
  const pick = a => a[(Math.random() * a.length) | 0];

  // ------------------------------------------------------------ the frame: u along the façade, v out of it
  const A = G.lv(...FACE_A), B = G.lv(...FACE_B);
  const L = Math.hypot(B[0] - A[0], B[1] - A[1]), du = [(B[0] - A[0]) / L, (B[1] - A[1]) / L];
  const mid = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2];
  // outward: the side away from the college's centre (to the left of A->B in scene axes)
  const nv = [du[1], -du[0]];
  const W2 = (u, v) => [mid[0] + du[0] * u + nv[0] * v, mid[1] + du[1] * u + nv[1] * v];
  const UV = (x, z) => { const dx = x - mid[0], dz = z - mid[1]; return [dx * du[0] + dz * du[1], dx * nv[0] + dz * nv[1]]; };
  const YAW = Math.atan2(nv[0], nv[1]);     // a model's front (+z) turned to face out of the façade
  const [cx, cz] = W2(0, 10);               // the middle of the dance

  const root = new THREE.Group(); root.visible = false; scene.add(root);
  const mat = toon(), lit = toon({ emissive: 0xffffff }), hitMat = toon({ emissive: 0xf5e9cf }), geos = [], texs = [];
  const mk = list => { const g = vox(list); geos.push(g); return g; };
  const ground = (u, v) => G.surfaceAt(...W2(u, v));
  function put(obj, u, v, yOff = 0, yaw = 0) {
    const [x, z] = W2(u, v); obj.position.set(x, G.surfaceAt(x, z) + yOff, z); obj.rotation.y = YAW + yaw; root.add(obj); return obj;
  }
  const mesh = (g, m = mat) => { const o = new THREE.Mesh(g, m); o.castShadow = true; o.receiveShadow = true; return o; };

  // ------------------------------------------------------------ speaker boxes (front = +z, centred in x, feet at y 0)
  const WOOD = 0x2a1d14, WOOD2 = 0x3a2a1e;
  const cone = (out, x, y, z, r) => out.push([x - r, y - r, z - 0.03, x + r, y + r, z + 0.005, 0x101010], [x - r * 0.78, y - r * 0.78, z - 0.02, x + r * 0.78, y + r * 0.78, z + 0.02, 0x3a3a3a],
    [x - r * 0.3, y - r * 0.3, z, x + r * 0.3, y + r * 0.3, z + 0.05, 0x9a9a9a]);
  function stack(side) {
    const box = [], cones = [], ports = [];
    const stripe = (x0, x1, y0, y1, z) => { const h = (y1 - y0) / 3; [RED, GOLD, GRN].forEach((c, k) => box.push([x0, y0 + k * h, z, x1, y0 + (k + 1) * h, z + 0.012, c])); };
    for (const col of [-1.04, 0, 1.04]) {
      for (let r = 0; r < 3; r++) {                          // scoop bass bins: one big cone over a curved mouth
        const y0 = r * 1.16;
        box.push([col - 0.5, y0, -0.45, col + 0.5, y0 + 1.15, 0.45, r ? WOOD2 : WOOD], [col - 0.42, y0 + 0.08, 0.4, col + 0.42, y0 + 0.36, 0.452, 0x0c0c0c],
          [col - 0.5, y0 + 1.1, 0.45, col + 0.5, y0 + 1.15, 0.47, 0xd8d0b8]);
        cone(cones, col, y0 + 0.72, 0.45, 0.34);
        ports.push([col, y0 + 0.22]);
        stripe(col + side * 0.5 - 0.006 * side - 0.003, col + side * 0.5 + 0.006 * side + 0.003, y0 + 0.1, y0 + 1.05, -0.3);
      }
      box.push([col - 0.5, 3.5, -0.4, col + 0.5, 4.1, 0.4, WOOD]);                       // mids
      cone(cones, col - 0.22, 3.8, 0.4, 0.17); cone(cones, col + 0.22, 3.8, 0.4, 0.17);
      box.push([col - 0.5, 4.12, -0.35, col + 0.5, 4.48, 0.35, 0x1c1c1c]);               // horns: two flared mouths
      for (const hx of [-0.24, 0.24]) box.push([col + hx - 0.2, 4.18, 0.3, col + hx + 0.2, 4.42, 0.36, 0x050505], [col + hx - 0.05, 4.24, 0.36, col + hx + 0.05, 4.36, 0.4, 0x5a5a5a]);
      box.push([col - 0.08, 4.48, -0.05, col + 0.08, 4.6, 0.25, 0xb0b0b0], [col - 0.05, 4.51, 0.25, col + 0.05, 4.57, 0.33, 0x202020]);   // a bullet tweeter
    }
    // the sound's colours down the outer side
    box.push([side * 1.55 - 0.01, 0.0, -0.46, side * 1.55 + 0.01, 4.48, 0.46, WOOD]);
    for (let k = 0; k < 3; k++) box.push([side * 1.565 - 0.006, 0.4 + k * 1.35, -0.4, side * 1.565 + 0.006, 0.4 + k * 1.35 + 0.9, 0.4, [RED, GOLD, GRN][k]]);
    const g = new THREE.Group(), body = mesh(mk(box)), cm = mesh(mk(cones));
    g.add(body, cm);
    return { g, cones: cm, ports };
  }
  const stacks = [-1, 1].map(s => { const S = stack(s); S.u = s * 5.3; S.v = 3.2; put(S.g, S.u, S.v); return S; });

  // ------------------------------------------------------------ the control tower: table, turntables, amp rack, crate
  const table = [
    [-1.2, 0.9, -0.4, 1.2, 0.96, 0.4, 0x5a4a3a], [-1.15, 0, -0.35, -1.08, 0.9, -0.28, K], [1.08, 0, -0.35, 1.15, 0.9, -0.28, K],
    [-1.15, 0, 0.28, -1.08, 0.9, 0.35, K], [1.08, 0, 0.28, 1.15, 0.9, 0.35, K],
    [-1.2, 0.3, 0.38, 1.2, 0.9, 0.4, RED], [-1.2, 0.3, 0.4, -0.4, 0.9, 0.405, GOLD], [0.4, 0.3, 0.4, 1.2, 0.9, 0.405, GRN],       // cloth
    [-1.0, 0.96, -0.25, -0.3, 1.06, 0.3, 0xb8b8b0], [0.3, 0.96, -0.25, 1.0, 1.06, 0.3, 0xb8b8b0],                                  // decks
    [-0.22, 0.96, -0.22, 0.22, 1.1, 0.25, 0x2a2a2a], [-0.18, 1.1, -0.05, 0.18, 1.12, 0.2, 0x4a4a4a],                               // pre-amp
    [-0.9, 1.06, 0.18, -0.82, 1.1, 0.24, 0x9a9a9a], [0.82, 1.06, 0.18, 0.9, 1.1, 0.24, 0x9a9a9a],
  ];
  for (let k = 0; k < 4; k++) table.push([-0.15 + k * 0.09, 1.12, 0.0, -0.12 + k * 0.09, 1.15, 0.03, W]);   // knobs
  const desk = mesh(mk(table)); put(desk, 0, 4.4);
  const discs = [-0.65, 0.65].map(x => {
    const d = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.015, 24), new THREE.MeshLambertMaterial({ color: 0x111111 }));
    const lab = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.017, 16), new THREE.MeshLambertMaterial({ color: x < 0 ? RED : GOLD }));
    geos.push(d.geometry, lab.geometry); d.add(lab); d.position.set(x, 1.07, 0.02); desk.add(d); return d;
  });
  const rackL = [[-0.5, 0, -0.3, 0.5, 1.7, 0.3, 0x1c1c1c]], rackLit = [];
  for (let k = 0; k < 6; k++) {
    rackL.push([-0.46, 0.1 + k * 0.26, 0.3, 0.46, 0.32 + k * 0.26, 0.31, 0x3a3a3a], [-0.44, 0.12 + k * 0.26, 0.31, -0.4, 0.3 + k * 0.26, 0.315, 0x9a9a9a]);
    rackLit.push([0.1, 0.17 + k * 0.26, 0.31, 0.4, 0.25 + k * 0.26, 0.32, k % 2 ? 0xffb030 : 0x60ff60]);
  }
  const rack = mesh(mk(rackL)), vu = new THREE.Mesh(mk(rackLit), lit); rack.add(vu); put(rack, 0, 2.95);
  const crate = mesh(mk([[-0.25, 0, -0.2, 0.25, 0.35, 0.2, 0x8a5a2a], ...Array.from({ length: 8 }, (_, k) => [-0.22 + k * 0.055, 0.15, -0.16, -0.2 + k * 0.055, 0.5, 0.16, k % 3 ? K : 0x2a2a6a])]));
  put(crate, 1.6, 4.0, 0, 0.4);

  // ------------------------------------------------------------ the board between the stacks
  function boardTex() {
    const c = document.createElement("canvas"); c.width = 1024; c.height = 160; const g = c.getContext("2d");
    g.fillStyle = "#111"; g.fillRect(0, 0, 1024, 160);
    [["#c8322a", 0], ["#e8b830", 1], ["#2f8a3a", 2]].forEach(([col, k]) => { g.fillStyle = col; g.fillRect(0, k * 12, 1024, 12); g.fillRect(0, 124 + k * 12, 1024, 12); });
    g.fillStyle = "#e8b830"; g.font = "900 72px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
    g.font = "900 92px system-ui, sans-serif"; g.fillText("RUDE BOYS", 512, 72);
    g.fillStyle = "#f4f1e8"; g.font = "700 20px ui-monospace, monospace"; g.fillText("SOUND SYSTEM · ROOTS · DUB · GENEVE", 512, 112);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; texs.push(t); return t;
  }
  const board = new THREE.Group();
  const bm = new THREE.Mesh(new THREE.PlaneGeometry(7.0, 1.09), new THREE.MeshBasicMaterial({ map: boardTex() })); bm.position.set(0, 5.05, 0.06);
  const poles = mesh(mk([[-3.55, 0, -0.06, -3.45, 5.65, 0.04, 0x5a5a5a], [3.45, 0, -0.06, 3.55, 5.65, 0.04, 0x5a5a5a], [-3.55, 4.47, -0.02, 3.55, 5.63, 0.05, K]]));
  geos.push(bm.geometry); board.add(poles, bm); put(board, 0, 3.0);

  // ------------------------------------------------------------ people (front = +z, feet at y 0; head pivot at the neck)
  function person(R) {
    const [sk, skD] = SKIN[R.skin], top = R.top, dk = new THREE.Color(top).multiplyScalar(0.72).getHex(), hc = R.hair[1];
    const body = [[-0.23, 0.88, -0.13, 0.23, 1.44, 0.13, top], [-0.06, 1.42, -0.06, 0.06, 1.49, 0.06, sk]];
    if (R.dress) body.push([-0.25, 0.5, -0.15, 0.25, 0.92, 0.15, R.legs]);
    else body.push([-0.22, 0.84, -0.12, 0.22, 0.92, 0.12, R.legs]);
    if (R.tip) body.push([-0.12, 1.4, -0.13, 0.12, 1.44, 0.15, top], [-0.12, 1.395, 0.13, 0.12, 1.405, 0.155, R.tip],      // polo collar with tipping
      [-0.025, 1.26, 0.13, 0.025, 1.4, 0.136, dk], [-0.01, 1.3, 0.136, 0.01, 1.32, 0.14, W], [-0.23, 0.88, -0.13, 0.23, 0.92, 0.135, R.tip]);
    if (R.check) for (let i = 0; i < 6; i++) for (let j = 0; j < 7; j++) if ((i + j) % 2) body.push([-0.23 + i * 0.077, 0.88 + j * 0.08, 0.13, -0.23 + (i + 1) * 0.077, 0.88 + (j + 1) * 0.08, 0.134, R.check]);
    if (R.check) body.push([-0.1, 1.38, 0.13, 0.1, 1.44, 0.15, R.check], [-0.012, 0.9, 0.134, 0.012, 1.38, 0.138, W]);    // button-down collar, placket
    if (R.braces) for (const x of [-0.13, 0.13]) body.push([x - 0.02, 0.88, 0.13, x + 0.02, 1.44, 0.14, R.braces], [x - 0.02, 0.88, -0.14, x + 0.02, 1.44, -0.13, R.braces]);
    if (R.jacket) body.push([-0.24, 0.86, -0.14, -0.06, 1.44, 0.14, dk], [0.06, 0.86, -0.14, 0.24, 1.44, 0.14, dk], [-0.24, 0.86, -0.14, 0.24, 1.44, -0.13, dk]);
    if (R.mic) body.push([-0.12, 1.0, 0.13, 0.12, 1.25, 0.135, K]);                                                        // a print on the tee
    // head
    const head = [[-0.14, 0, -0.14, 0.14, 0.3, 0.14, sk],
      [-0.09, 0.15, 0.14, -0.04, 0.19, 0.152, K], [0.04, 0.15, 0.14, 0.09, 0.19, 0.152, K],
      [-0.022, 0.09, 0.14, 0.022, 0.15, 0.172, skD], [-0.05, 0.045, 0.14, 0.05, 0.065, 0.15, R.f ? 0xa8323a : skD],
      [-0.152, 0.12, -0.03, -0.14, 0.17, 0.03, skD], [0.14, 0.12, -0.03, 0.152, 0.17, 0.03, skD]];
    const st = R.hair[0];
    if (st === "crop") head.push([-0.146, 0.22, -0.146, 0.146, 0.305, 0.146, hc], [-0.146, 0.12, -0.146, 0.146, 0.3, -0.12, hc]);
    if (st === "blond" || st === "locks") head.push([-0.15, 0.24, -0.15, 0.15, 0.33, 0.15, hc], [-0.15, 0.08, -0.15, 0.15, 0.3, -0.11, hc]);
    if (st === "locks" || R.hair2 === "locks") for (let k = 0; k < 7; k++) {                                          // locks down the back
      const x = -0.15 + k * 0.05, len = 0.35 + (k % 3) * 0.12;
      head.push([x - 0.022, 0.2 - len, -0.17, x + 0.022, 0.3, -0.12, hc]);
      if (k === 0 || k === 6) head.push([x - 0.022, 0.25 - len * 0.7, -0.1, x + 0.022, 0.3, 0.06, hc]);
    }
    if (st === "puff") head.push([-0.19, 0.18, -0.2, 0.19, 0.44, 0.15, hc]);
    if (st === "bob") head.push([-0.16, 0.24, -0.16, 0.16, 0.33, 0.16, hc], [-0.16, 0.0, -0.16, 0.16, 0.3, -0.1, hc],
      [-0.17, 0.0, -0.13, -0.14, 0.3, 0.1, hc], [0.14, 0.0, -0.13, 0.17, 0.3, 0.1, hc], [-0.15, 0.22, 0.12, 0.15, 0.3, 0.16, hc]);
    if (st === "feather") head.push([-0.148, 0.25, -0.148, 0.148, 0.31, 0.148, hc], [-0.15, 0.22, 0.12, 0.15, 0.3, 0.165, hc],   // cropped top, fringe,
      [-0.16, 0.02, -0.1, -0.14, 0.26, 0.08, hc], [0.14, 0.02, -0.1, 0.16, 0.26, 0.08, hc], [-0.15, -0.04, -0.17, 0.15, 0.2, -0.14, hc]);   // long sides and back
    if (st === "braids") for (let k = 0; k < 6; k++) { const x = -0.13 + k * 0.052; head.push([x - 0.02, -0.25, -0.16, x + 0.02, 0.32, -0.12, hc]); }
    if (st === "braids") head.push([-0.15, 0.24, -0.15, 0.15, 0.33, 0.15, hc]);
    if (R.beard) head.push([-0.13, 0.0, 0.1, 0.13, 0.08, 0.15, R.beard], [-0.06, 0.06, 0.14, 0.06, 0.09, 0.155, R.beard]);
    const hcol = R.hatCol ?? RED;
    if (R.hat === "tam") {                                                                                                // crocheted tam, stacked bands
      [[RED, 0.25], [GOLD, 0.33], [GRN, 0.41]].forEach(([c, y]) => head.push([-0.17, y, -0.22, 0.17, y + 0.08, 0.15, c]));
      head.push([-0.15, 0.49, -0.2, 0.15, 0.53, 0.1, K]);
    }
    if (R.hat === "pork") head.push([-0.22, 0.27, -0.22, 0.22, 0.29, 0.22, hcol], [-0.15, 0.29, -0.15, 0.15, 0.39, 0.15, hcol],
      [-0.152, 0.29, -0.152, 0.152, 0.32, 0.152, 0x7a2a1a], [-0.1, 0.385, -0.1, 0.1, 0.39, 0.1, 0x3a3a3a]);               // flat crown, a band
    if (R.hat === "cap") head.push([-0.16, 0.25, -0.16, 0.16, 0.33, 0.15, hcol], [-0.15, 0.25, 0.15, 0.15, 0.29, 0.24, hcol]);
    if (R.hat === "wrap") head.push([-0.17, 0.22, -0.2, 0.17, 0.44, 0.15, hcol], [-0.05, 0.38, 0.12, 0.05, 0.5, 0.17, hcol]);
    if (R.hat === "beanie") head.push([-0.155, 0.24, -0.155, 0.155, 0.4, 0.155, hcol], [-0.16, 0.22, -0.16, 0.16, 0.27, 0.16, 0x3a3a3a]);
    if (R.phones) head.push([-0.18, 0.1, -0.05, -0.14, 0.24, 0.06, 0x2a2a2a], [-0.17, 0.24, -0.03, 0.17, 0.27, 0.03, 0x2a2a2a]);
    // arms: pivot at the shoulder, hanging down -y; the right hand may hold a spliff or the mic
    const arm = side => {
      const short = R.tip || R.dress || !R.jacket;
      const a = [[-0.065, short ? -0.2 : -0.5, -0.065, 0.065, 0.03, 0.065, R.jacket ? dk : top], [-0.05, -0.6, -0.05, 0.05, short ? -0.2 : -0.5, 0.05, sk]];
      if (R.check && short) a.push([-0.066, -0.2, -0.066, 0.066, -0.17, 0.066, R.check]);
      if (side > 0 && R.spliff) a.push([-0.008, -0.63, 0.02, 0.008, -0.61, 0.14, 0xf4f1e8]);
      if (side > 0 && R.mic) a.push([-0.025, -0.66, -0.02, 0.025, -0.56, 0.03, K], [-0.035, -0.56, -0.03, 0.035, -0.49, 0.04, 0x9a9a9a]);
      return a;
    };
    const lg = R.legs, cuff = R.cuff ?? lg;
    const leg = R.dress
      ? [[-0.07, -0.88, -0.07, 0.07, -0.4, 0.07, sk], [-0.08, -0.9, -0.08, 0.08, -0.82, 0.16, R.shoes]]
      : [[-0.095, -0.7, -0.095, 0.095, 0.02, 0.095, lg], [-0.1, -0.74, -0.1, 0.1, -0.68, 0.1, cuff]];
    if (!R.dress) leg.push(R.boots ? [-0.105, -0.9, -0.105, 0.105, -0.72, 0.105, R.shoes] : [-0.08, -0.82, -0.08, 0.08, -0.72, 0.08, R.socks ?? 0x3a3a3a],
      [-0.1, -0.9, -0.1, 0.1, -0.82, 0.18, R.shoes]);
    if (R.boots) leg.push([-0.105, -0.885, -0.105, 0.105, -0.87, 0.185, 0xe8c23a]);                                    // yellow welt stitching
    if (R.socks) leg.push([-0.1, -0.86, 0.17, 0.1, -0.84, 0.181, 0xd8a020]);                                             // loafers' saddle
    const g = new THREE.Group(), up = new THREE.Group(), meshes = [];   // up: the torso, pivoting at the hips, carries head and arms
    up.position.set(0, 0.9, 0); g.add(up);
    const m = (geo, x, y, z, par = g) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = true; par.add(o); meshes.push(o); return o; };
    const P = { up, body: m(mk(body), 0, -0.9, 0, up), head: m(mk(head), 0, 0.57, 0, up), armL: m(mk(arm(-1)), -0.3, 0.51, 0, up), armR: m(mk(arm(1)), 0.3, 0.51, 0, up) };
    const lgG = mk(leg); P.legL = m(lgG, -0.11, 0.9, 0); P.legR = m(lgG, 0.11, 0.9, 0);
    if (R.f) g.scale.setScalar(0.95);
    root.add(g);
    return { R, g, ...P, meshes, ph: rnd(0, 1), hitT: 0, look: 0, puffT: rnd(1, 4) };
  }
  const people = [];
  const keep = G.touch ? TOUCH_KEEP : CROWD.map((_, i) => i);
  const freeUV = (u, v) => { const [x, z] = W2(u, v); return G.free(x, z) && G.free(x + 0.4, z) && G.free(x - 0.4, z) && G.free(x, z + 0.4) && G.free(x, z - 0.4); };
  for (const i of keep) people.push({ ...person(CROWD[i]), kind: "dancer" });
  const sel = { ...person(SELECTOR), kind: "selector", u: 0, v: 3.65 }, mc = { ...person(MC), kind: "mc", u: 1.8, v: 5.6 };
  people.push(sel, mc);
  function placeCrowd() {
    const taken = [];
    for (const p of people) if (p.kind === "dancer") {
      let u = 0, v = 10;
      for (let k = 0; k < 80; k++) {
        const uu = rnd(-7.5, 7.5), vv = rnd(7, 17.5);
        if (!freeUV(uu, vv) || taken.some(([a, b]) => Math.hypot(a - uu, b - vv) < 1.5)) continue;
        u = uu; v = vv; break;
      }
      taken.push([u, v]); p.u = p.hu = u; p.v = p.hv = v;
      p.face = Math.PI + rnd(-0.5, 0.5) + (Math.random() < 0.2 ? Math.PI * rnd(0.6, 1) : 0);    // most face the speakers
    }
  }
  placeCrowd();

  // ------------------------------------------------------------ smoke: soft sprites drifting up and with the air
  const NS = G.touch ? 220 : 480;
  const sPos = new Float32Array(NS * 3), sCol = new Float32Array(NS * 4), sv = Array.from({ length: NS }, () => ({ t: 1, life: 1, vx: 0, vy: 0, vz: 0, a: 0 }));
  const sGeo = new THREE.BufferGeometry();
  sGeo.setAttribute("position", new THREE.BufferAttribute(sPos, 3)); sGeo.setAttribute("color", new THREE.BufferAttribute(sCol, 4));
  const puffTex = (() => {
    const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d");
    const r = g.createRadialGradient(32, 32, 2, 32, 32, 31); r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(0.5, "rgba(255,255,255,0.5)"); r.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = r; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); texs.push(t); return t;
  })();
  const sMat = new THREE.PointsMaterial({ size: 1.8, map: puffTex, vertexColors: true, transparent: true, depthWrite: false, sizeAttenuation: true });
  const smoke = new THREE.Points(sGeo, sMat); smoke.frustumCulled = false; scene.add(smoke); smoke.visible = false;
  let sNext = 0;
  function puff(x, y, z, vx, vy, vz, life, a, grey = 0.85) {
    const i = sNext; sNext = (sNext + 1) % NS;
    const s = sv[i]; s.t = 0; s.life = life; s.vx = vx; s.vy = vy; s.vz = vz; s.a = a; s.g = grey;
    sPos[i * 3] = x; sPos[i * 3 + 1] = y; sPos[i * 3 + 2] = z;
  }
  function stepSmoke(dt) {
    for (let i = 0; i < NS; i++) {
      const s = sv[i];
      if (s.t >= s.life) { sCol[i * 4 + 3] = 0; continue; }
      s.t += dt; const k = s.t / s.life;
      s.vx *= 1 - dt * 0.6; s.vz *= 1 - dt * 0.6; s.vy = s.vy * (1 - dt * 0.4) + dt * 0.12;
      sPos[i * 3] += (s.vx + Math.sin(s.t * 1.3 + i) * 0.12) * dt; sPos[i * 3 + 1] += s.vy * dt; sPos[i * 3 + 2] += (s.vz + Math.cos(s.t * 1.1 + i) * 0.12) * dt;
      sCol[i * 4] = sCol[i * 4 + 1] = s.g; sCol[i * 4 + 2] = s.g * 1.02;
      sCol[i * 4 + 3] = s.a * Math.min(1, k * 6) * (1 - k);
    }
    sGeo.attributes.position.needsUpdate = true; sGeo.attributes.color.needsUpdate = true;
    sMat.size = 1.5 + 0.6 * Math.sin(performance.now() / 4000);
  }

  // ------------------------------------------------------------ walk grid: the stacks, the tower and the rack are solid
  function stampRect(u0, u1, v0, v1, h) {
    for (let u = u0; u <= u1; u += 0.4) for (let v = v0; v <= v1; v += 0.4) {
      const [x, z] = W2(u, v), c = Math.floor(x), r = Math.floor(z);
      if (G.getCell(c, r) === 0) G.setCell(c, r, h);
    }
  }
  let stamped = false;
  function stamp() {
    if (stamped) return; stamped = true;
    for (const S of stacks) stampRect(S.u - 1.6, S.u + 1.6, S.v - 0.45, S.v + 0.45, 4);
    stampRect(-1.2, 1.2, 4.0, 4.8, 1); stampRect(-0.5, 0.5, 2.65, 3.25, 2);
  }

  // ------------------------------------------------------------ the music: a one-drop riddim, synthesised
  let bus = null, lp = null, pnr = null, echo = null, fb = null, noiseBuf = null, t0 = 0, nextK = -1, pullUntil = 0, pullT = rnd(40, 70);
  const clock = () => { const A = G.audioIO(); return A ? A.ac.currentTime : performance.now() / 1000; };
  function ensureBus(A) {
    if (bus) return true;
    const { ac, master } = A;
    bus = ac.createGain(); bus.gain.value = 0; lp = ac.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 800; lp.Q.value = 0.5;
    pnr = ac.createStereoPanner(); bus.connect(lp).connect(pnr).connect(master);
    echo = ac.createDelay(2); echo.delayTime.value = STEP * 3; fb = ac.createGain(); fb.gain.value = 0.42;
    const ef = ac.createBiquadFilter(); ef.type = "bandpass"; ef.frequency.value = 1400; ef.Q.value = 0.7;
    echo.connect(ef).connect(fb).connect(echo); ef.connect(bus);
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    t0 = ac.currentTime + 0.1;
    return true;
  }
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);
  function env(ac, t, a, d, peak, dest) { const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); g.connect(dest); return g; }
  function osc(ac, type, f, t, dur, dest) { const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.connect(dest); o.start(t); o.stop(t + dur + 0.05); return o; }
  function nz(ac, t, dur, type, f, q, peak, dest) {
    const s = ac.createBufferSource(); s.buffer = noiseBuf; const fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    s.connect(fl).connect(env(ac, t, 0.002, dur, peak, dest)); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }
  // two bars: A minor, then D minor to G. [step, midi, length in steps]
  const BASS = [[[0, 33, 3], [3, 33, 1], [6, 36, 2], [8, 40, 3], [11, 38, 1], [12, 36, 3]],
    [[0, 38, 3], [3, 38, 1], [6, 41, 2], [8, 43, 3], [11, 41, 1], [12, 38, 2], [14, 36, 2]]];
  const CHORD = [[[57, 60, 64], [57, 60, 64]], [[62, 65, 69], [55, 59, 62]]];
  function playStep(A, k, t) {
    const { ac } = A, s = k % 16, bar = Math.floor(k / 16) % 2, b8 = Math.floor(k / 16) % 8;
    if (s === 8) {                                                    // the one drop: kick and rim together on 3
      const g = env(ac, t, 0.003, 0.35, 1.0, bus), o = osc(ac, "sine", 120, t, 0.35, g); o.frequency.exponentialRampToValueAtTime(42, t + 0.15);
      nz(ac, t, 0.07, "bandpass", 1800, 4, 0.5, bus);
      const r = env(ac, t, 0.001, 0.05, 0.35, bus); osc(ac, "square", 830, t, 0.05, r);
      kick = 1;
    }
    if (s % 2 === 0 && s !== 8) nz(ac, t, s % 4 === 2 ? 0.05 : 0.025, "highpass", 7000, 1, s % 4 === 2 ? 0.16 : 0.07, bus);   // hats
    if (s === 14 && b8 === 7) nz(ac, t, 0.4, "highpass", 5000, 0.7, 0.18, bus);                                               // open hat, end of the phrase
    for (const [st, m, len] of BASS[bar]) if (st === s) {                                                                    // the bass, sub + a little growl
      const dur = len * STEP * 0.95, g = env(ac, t, 0.01, dur, 0.85, bus);
      osc(ac, "sine", hz(m), t, dur, g);
      const g2 = env(ac, t, 0.01, dur * 0.7, 0.18, bus), o2 = osc(ac, "triangle", hz(m + 12), t, dur * 0.7, g2);
      o2.detune.value = 4;
    }
    if (s === 4 || s === 12) {                                        // the skank on 2 and 4, into the dub echo
      const ch = CHORD[bar][s === 4 ? 0 : 1], g = env(ac, t, 0.004, 0.12, 0.13, bus); g.connect(echo);
      const f = ac.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 1500; f.Q.value = 0.9; f.connect(g);
      for (const m of ch) osc(ac, "square", hz(m), t, 0.14, f);
      nz(ac, t, 0.03, "bandpass", 3000, 2, 0.08, bus);
    }
    if (s % 4 === 2 || s % 4 === 3) {                                 // organ bubble on the off sixteenths
      const ch = CHORD[bar][s < 8 ? 0 : 1], g = env(ac, t, 0.005, 0.09, 0.05, bus);
      for (const m of ch) osc(ac, "triangle", hz(m - (s % 4 === 3 ? 12 : 0)), t, 0.1, g);
    }
    if (s === 0 && b8 === 4 && Math.random() < 0.6) siren(A, t);
  }
  function siren(A, t) {                                              // the dub siren: a square wave wobbling and rising
    const { ac } = A, dur = 1.6, g = env(ac, t, 0.05, dur, 0.09, bus); g.connect(echo);
    const o = osc(ac, "square", 520, t, dur, g); o.frequency.exponentialRampToValueAtTime(980, t + dur);
    const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = 7; lg.gain.value = 60; l.connect(lg).connect(o.frequency); l.start(t); l.stop(t + dur + 0.05);
  }
  function rewind(A, t) {                                             // "pull up": the record dragged back, then the crowd
    const { ac } = A, s = ac.createBufferSource(); s.buffer = noiseBuf; s.playbackRate.setValueAtTime(1.4, t); s.playbackRate.exponentialRampToValueAtTime(0.15, t + 0.9);
    const f = ac.createBiquadFilter(); f.type = "bandpass"; f.frequency.setValueAtTime(2400, t); f.frequency.exponentialRampToValueAtTime(300, t + 0.9); f.Q.value = 3;
    s.connect(f).connect(env(ac, t, 0.01, 0.9, 0.5, bus)); s.start(t); s.stop(t + 1);
    const g = env(ac, t, 0.01, 0.8, 0.25, bus), o = osc(ac, "sawtooth", 300, t, 0.8, g); o.frequency.exponentialRampToValueAtTime(60, t + 0.8);
    nz(ac, t + 0.9, 1.4, "bandpass", 1100, 0.6, 0.22, bus);          // cheers
    for (let k = 0; k < 3; k++) { const h = env(ac, t + 1.0 + k * 0.32, 0.01, 0.25, 0.12, bus); osc(ac, "sawtooth", 740, t + 1.0 + k * 0.32, 0.25, h); }   // horn blasts
  }
  let kick = 0;

  // ------------------------------------------------------------ dancing, on the music's clock
  const dist = (x, z) => Math.hypot(x - pl.x, z - pl.z);
  function pose(p, beat, dt) {
    const b = beat + p.ph * 0.25, sw = Math.sin(b * Math.PI), half = Math.sin(b * Math.PI * 2), up = Math.max(0, sw), dn = Math.max(0, -sw);
    const pulling = clock() < pullUntil;
    let y = 0, lean = 0, roll = 0, legL = 0, legR = 0, armL = 0, armR = 0, armLz = 0, armRz = 0, hx = 0, hy = 0;
    const style = p.kind === "dancer" ? p.R.style : p.kind;
    if (style === "skank") {            // knees up in turn, arms pumping, leaning in
      legL = -0.9 * up; legR = -0.9 * dn; y = 0.05 * Math.abs(sw); lean = 0.25; armL = -0.9 - 0.5 * dn; armR = -0.9 - 0.5 * up; hx = 0.2 * Math.abs(half);
    } else if (style === "stomp") {     // high knees, fists swinging low, a stomp on every beat
      legL = -1.15 * up; legR = -1.15 * dn; y = 0.07 * Math.abs(sw); lean = 0.32; armL = -0.5 * sw - 0.3; armR = 0.5 * sw - 0.3; armLz = 0.25; armRz = -0.25; hx = 0.25 * Math.abs(half);
    } else if (style === "rock") {      // step side to side, loose arms
      roll = 0.12 * sw; legL = -0.25 * up; legR = -0.25 * dn; armL = -0.3 + 0.2 * sw; armR = -0.3 - 0.2 * sw; armLz = 0.15; armRz = -0.15; hx = 0.15 * Math.abs(half); hy = 0.2 * sw;
    } else if (style === "wind") {      // hips rolling, arms up
      roll = 0.1 * Math.sin(b * Math.PI * 0.5); lean = 0.08 * Math.cos(b * Math.PI * 0.5); armL = -2.6 + 0.2 * sw; armR = -2.6 - 0.2 * sw; armLz = 0.3; armRz = -0.3; y = -0.04 * Math.abs(sw); legL = -0.15 * up; legR = -0.15 * dn;
    } else if (style === "selector") {  // one hand on the record, nodding hard
      hx = 0.3 * Math.abs(half); armR = -1.2; armL = -0.9 + 0.1 * sw; lean = 0.15;
    } else if (style === "mc") {        // mic to the mouth, the other arm waving the crowd on
      armR = -2.3; armRz = 0.5; armL = -2.4 + 0.5 * sw; armLz = 0.4; hx = 0.15 * Math.abs(half); roll = 0.06 * sw;
    }
    if (pulling && p.kind === "dancer") { armL = armR = -2.9; armLz = 0.35; armRz = -0.35; legL = legR = 0; y = 0.1 * Math.abs(Math.sin(performance.now() / 120 + p.ph * 6)); lean = -0.1; }
    if (p.spliffUp > 0) { armR = -2.2; armRz = 0.7; }                  // a puff
    p.legL.rotation.x = legL; p.legR.rotation.x = legR;
    p.armL.rotation.set(armL, 0, armLz); p.armR.rotation.set(armR, 0, armRz);
    p.head.rotation.set(hx, hy + p.look, 0);
    p.up.rotation.set(lean, 0, roll);
    const [x, z] = W2(p.u, p.v);
    p.g.position.set(x, G.surfaceAt(x, z) + y, z);
    p.g.rotation.set(0, YAW + (p.face || 0), 0);
    const m = p.hitT > 0 ? hitMat : mat; for (const o of p.meshes) o.material = m;
    p.hitT -= dt;
  }

  // ------------------------------------------------------------ shots: they stop on people and get told off
  let offT = 0;
  const AIM_R = 0.36, AIM_H = 1.85;
  function scold(p) {
    p.hitT = 0.15; p.look = 0;
    if (offT > 0) return; offT = 1.2;
    G.pop(p.R.skinhead ? pick(SKIN_ANGRY) : pick(ANGRY), "kwak");
    if (p.R.skinhead && !toldSkins) { toldSkins = true; G.banner("PAS EUX!", "SKINHEADS ANTIRACISTES · LE SKINHEAD REGGAE, C'EST LA JAMAIQUE", 3000, "boom"); }
  }
  let toldSkins = false;
  function shotAt(o, d, max) {
    if (!root.visible) return 0;
    let best = null, bt = max;
    for (const p of people) {
      const x = p.g.position.x, z = p.g.position.z, ex = x - o.x, ez = z - o.z, hd = Math.hypot(d.x, d.z) || 1e-6, t = (ex * d.x + ez * d.z) / (hd * hd);
      if (t < 0 || t > bt) continue;
      const px = o.x + d.x * t - x, pz = o.z + d.z * t - z, y = o.y + d.y * t - p.g.position.y;
      if (px * px + pz * pz < AIM_R * AIM_R && y > -0.1 && y < AIM_H) { best = p; bt = t; }
    }
    if (!best) return 0;
    scold(best);
    return bt;
  }
  function blast(test) {
    if (!root.visible) return false;
    for (const p of people) if (test(p.g.position.x, p.g.position.z, p.g.position.y)) { scold(p); return true; }
    return false;
  }

  // ------------------------------------------------------------ per frame
  let vibe = 0, greeted = false, inDance = false, mcT = rnd(4, 8), lastBeat = 0;
  function silence() { if (bus) { const A = G.audioIO(); if (A) bus.gain.setTargetAtTime(0, A.ac.currentTime, 0.15); } nextK = -1; }
  function update(dt, now) {
    const dc = dist(cx, cz), show = dc < SHOW_D && !G.past();
    root.visible = smoke.visible = show;
    if (!show) { silence(); return; }
    stamp();
    offT -= dt;
    // the music: scheduled a little ahead on the audio clock while you can hear it
    const A = G.audioIO(), T = clock();
    const audible = dt > 0 && dc < HEAR_D && G.mode() !== "over";
    if (A && audible && ensureBus(A)) {
      const v = clamp(16 / Math.max(4, dc), 0, 1) * clamp((HEAR_D - dc) / 40, 0, 1);
      bus.gain.setTargetAtTime(v * 0.9, A.ac.currentTime, 0.1);
      lp.frequency.setTargetAtTime(350 + 9000 * clamp(1 - dc / 90, 0, 1) ** 2, A.ac.currentTime, 0.1);
      pnr.pan.setTargetAtTime(G.panOf(cx, cz) * 0.6, A.ac.currentTime, 0.1);
      if (nextK < 0) nextK = Math.max(0, Math.ceil((T + 0.06 - t0) / STEP));
      while (t0 + nextK * STEP < T + 0.2) {
        const t = t0 + nextK * STEP;
        if (t >= pullUntil) playStep(A, nextK, t);
        nextK++;
      }
      // now and then the selector pulls the tune up (only when you are close enough to enjoy it)
      if (dc < 60 && (pullT -= dt) <= 0) {
        pullT = rnd(50, 95);
        const t = T + 0.05; rewind(A, t); pullUntil = t + 2.1;
        t0 = pullUntil; nextK = 0;
        if (dc < 45) { G.pop("PULL UP! SELECTA!", "big"); setTimeout(() => G.pop("WHEEL AND COME AGAIN!", "big"), 1100); }
      }
    } else silence();
    // beats for the dancers (on the same clock as the music)
    const beat = Math.max(0, (T - t0) / (STEP * 4));
    if (Math.floor(beat) !== lastBeat) { lastBeat = Math.floor(beat); }
    const k = kick; kick = Math.max(0, kick - dt * 6);
    // the speaker cones push on the kick, smoke out of the bass ports
    const push = T < pullUntil ? 0 : Math.max(0, 1 - ((beat % 4) - 2 + 4) % 4 * 2.5);
    for (const S of stacks) {
      S.cones.position.z = 0.03 * push;
      if (dt && push > 0.9 && Math.random() < 0.5) for (const [px, py] of S.ports) {
        const [u, v] = [S.u + px, S.v + 0.5], [x, z] = W2(u, v), y = ground(u, v) + py;
        puff(x, y, z, nv[0] * rnd(1.5, 3), rnd(0.1, 0.4), nv[1] * rnd(1.5, 3), rnd(2.5, 4), 0.28, 0.92);
      }
    }
    if (dc < 25 && push > 0.95 && dt && G.mode() === "play") pl.shake = Math.max(pl.shake || 0, 0.02 + 0.04 * (1 - dc / 25));
    for (const d of discs) d.rotation.y -= dt * (T < pullUntil ? -9 : 3.5);
    vu.scale.x = 0.6 + 0.4 * push;
    // the dancers, the selector and the MC
    for (const p of people) {
      if (p.kind === "mc") { p.u = 1.8 + Math.sin(now / 2600) * 1.6; p.v = 5.6 + Math.sin(now / 1900) * 0.4; }
      if (p.kind === "dancer") {                                       // a little drift round their spot
        p.u = p.hu + Math.sin(now / 3100 + p.ph * 9) * 0.35; p.v = p.hv + Math.cos(now / 2700 + p.ph * 7) * 0.3;
      }
      // people turn to look at you when you are close and in the middle of them
      const want = dist(p.g.position.x, p.g.position.z) < 3.5 && p.kind === "dancer" ? 0.6 * Math.sign(Math.sin(p.ph * 20)) : 0;
      p.look += (want - p.look) * Math.min(1, dt * 3);
      if (p.R.spliff && dt) {
        p.spliffUp = Math.max(0, (p.spliffUp || 0) - dt);
        if ((p.puffT -= dt) <= 0) { p.puffT = rnd(3, 7); p.spliffUp = 0.8; }
        if (p.spliffUp > 0 && p.spliffUp < 0.3 && Math.random() < dt * 30) {     // breathe it out, it rises over the crowd
          const h = p.g.position, f = [Math.sin(p.g.rotation.y), Math.cos(p.g.rotation.y)];
          puff(h.x + f[0] * 0.25, h.y + 1.6, h.z + f[1] * 0.25, f[0] * 0.5 + rnd(-0.2, 0.2), rnd(0.2, 0.5), f[1] * 0.5 + rnd(-0.2, 0.2), rnd(4, 7), 0.55, 0.9);
        }
        if (Math.random() < dt * 3) { const h = p.g.position; puff(h.x + rnd(-0.3, 0.3), h.y + rnd(1.0, 1.9), h.z + rnd(-0.3, 0.3), 0, rnd(0.3, 0.6), 0, rnd(3, 5), 0.18, 0.88); }
      }
      pose(p, beat, dt);
    }
    // a haze that hangs over the crowd
    if (dt && Math.random() < dt * 4) { const [x, z] = W2(rnd(-8, 8), rnd(6, 18)); puff(x, G.surfaceAt(x, z) + rnd(1.8, 3), z, rnd(-0.2, 0.2), rnd(0.05, 0.2), rnd(-0.2, 0.2), rnd(6, 10), 0.2, 0.86); }
    if (dt) stepSmoke(dt);
    if (G.mode() !== "play") return;
    // hello, and what the MC shouts
    if (!greeted && dc < 70) { greeted = true; G.banner("RUDE BOYS", "SOUND SYSTEM · COLLEGE ROUSSEAU · ONE LOVE", 3000, "rocket"); }
    if (dc < 45 && (mcT -= dt) <= 0) { mcT = rnd(7, 13); if (T >= pullUntil) G.pop(pick(MC_LINES), "small"); }
    // in the dance: good vibes heal you
    const [pu, pv] = UV(pl.x, pl.z), inside = pu > -10 && pu < 10 && pv > 5 && pv < 21;
    if (inside && !inDance) { inDance = true; G.pop("GOOD VIBES", "small"); }
    if (!inside) inDance = false;
    if (inside && dt) { vibe += dt * 3; if (vibe >= 1) { G.heal(Math.floor(vibe)); vibe -= Math.floor(vibe); } }
    smokeWall(dt, now, dc);
  }

  // ------------------------------------------------------------ the smoke wall: no Nazi gets through it. Those who try come
  // back out dazed, stagger about and bang into each other
  const WALL_U = 14, WALL_V = 12, WALL_C = 11;
  const ell = (u, v) => Math.hypot(u / WALL_U, (v - WALL_C) / WALL_V);
  const LOST = ["?!", "OU SUIS-JE?", "MAMAN?", "JE VOIS RIEN!", "QUI A ETEINT?", "*TOUSSE*", "C'EST QUOI CA?", "HUH?"];
  let wallPopT = 0, bonkPopT = 0, wallSaid = false;
  function bonk(a, b) {
    const dx = a.x - b.x, dz = a.z - b.z, l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l;
    a.bonkT = b.bonkT = rnd(1.2, 2.2);
    G.damage(a, 1, ux * 6, uz * 6, 1.2); G.damage(b, 1, -ux * 6, -uz * 6, 1.2);
    a.daze = Math.max(a.daze, 2.5); b.daze = Math.max(b.daze, 2.5);
    const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, my = (a.y || G.surfaceAt(mx, mz)) + 1.7;
    for (let k = 0; k < 10; k++) G.emit(mx, my, mz, rnd(-2.5, 2.5), rnd(1, 3), rnd(-2.5, 2.5), k % 2 ? GOLD : W, 0.7, 6, false);
    const d = dist(mx, mz);
    if (d < 70) {
      const v = clamp(10 / Math.max(3, d), 0.08, 0.7), pan = G.panOf(mx, mz);
      G.tone(210, 0.16, 0.3 * v, "square", 0, pan, 70); G.noise(0.1, 900, 300, 1.5, 0.5 * v, "bandpass", pan);
      G.tone(1300, 0.35, 0.06 * v, "sine", 0.06, pan, 1900);                  // the little birdies
      if (bonkPopT <= 0) { bonkPopT = 0.8; G.pop(pick(["BONK!", "BOING!", "CLONK!", "AIE!", "PAF!"]), "big"); }
    }
  }
  function smokeWall(dt, now, dc) {
    wallPopT -= dt; bonkPopT -= dt;
    // the wall itself: thick smoke rolling round the dance
    if (dc < 160 && dt) for (let k = 0; k < 2; k++) if (Math.random() < dt * 9) {
      const a = rnd(0, Math.PI * 2), u = Math.cos(a) * WALL_U, v = WALL_C + Math.sin(a) * WALL_V;
      if (v < 1.5) continue;
      const [x, z] = W2(u + rnd(-0.6, 0.6), v + rnd(-0.6, 0.6));
      puff(x, G.surfaceAt(x, z) + rnd(0.3, 2.4), z, rnd(-0.15, 0.15), rnd(0.02, 0.12), rnd(-0.15, 0.15), rnd(6, 9), 0.42, 0.9);
    }
    const dazed = [];
    for (const e of G.enemies()) {
      const [eu, ev] = UV(e.x, e.z), r = ell(eu, ev);
      if (r < 1.06 && ev > -1) {                    // into the smoke: thrown back out to its edge, lost
        const k = 1.08 / Math.max(r, 0.05), [x, z] = W2(eu * k, WALL_C + (ev - WALL_C) * k);
        if (G.free(x, z)) { e.x = x; e.z = z; }
        const ox = e.x - cx, oz = e.z - cz, l = Math.hypot(ox, oz) || 1;
        e.kx = ox / l * 3; e.kz = oz / l * 3;
        if (!(e.daze > 0)) {
          e.daze = rnd(5, 8); e.dazeA = rnd(0, 6.3);
          if (dc < 70 && wallPopT <= 0) { wallPopT = 1.5; G.pop(pick(LOST), "kwak"); }
          if (!wallSaid && dc < 70) { wallSaid = true; G.banner("NO NAZI IN THE DANCE!", "LA FUMEE NE LES LAISSE PAS PASSER", 2600, "boom"); }
        }
        for (let q = 0; q < 2; q++) puff(e.x + rnd(-0.4, 0.4), (e.y || 0) + rnd(0.8, 1.8), e.z + rnd(-0.4, 0.4), rnd(-0.3, 0.3), 0.3, rnd(-0.3, 0.3), 3, 0.5, 0.9);
      }
      if (e.daze > 0) dazed.push(e);
    }
    // dazed: they stagger about, homing on each other by accident; when two meet, BONK
    for (const e of dazed) {
      if (e.hp <= 0) continue;
      e.daze -= dt; e.bonkT = (e.bonkT || 0) - dt;
      e.stun = Math.max(e.stun, 0.12);
      let tx = Math.sin(e.dazeA), tz = Math.cos(e.dazeA);
      e.dazeA += rnd(-2.5, 2.5) * dt;
      let best = null, bd = 18;
      for (const o of dazed) if (o !== e) { const d = Math.hypot(o.x - e.x, o.z - e.z); if (d < bd) { bd = d; best = o; } }
      if (best && e.bonkT <= 0) { tx = (best.x - e.x) / bd * 0.8 + tx * 0.35; tz = (best.z - e.z) / bd * 0.8 + tz * 0.35; }
      const L = Math.hypot(tx, tz) || 1, sp = e.bonkT > 0 ? 0.6 : 2.6;
      // keep out of the smoke while staggering
      const [eu, ev] = UV(e.x + tx / L, e.z + tz / L);
      if (ell(eu, ev) < 1.1 && ev > -1) { const ox = e.x - cx, oz = e.z - cz, l = Math.hypot(ox, oz) || 1; tx = ox / l; tz = oz / l; e.dazeA = Math.atan2(tx, tz); }
      const L2 = Math.hypot(tx, tz) || 1;
      e.kx = tx / L2 * sp + Math.sin(now / 90 + e.dazeA) * 0.6; e.kz = tz / L2 * sp + Math.cos(now / 110) * 0.6;
      if (best && best.hp > 0 && bd < 0.85 && e.bonkT <= 0 && best.bonkT <= 0) bonk(e, best);
      // stars round the head
      if (dist(e.x, e.z) < 80 && Math.random() < dt * 14) {
        const a = now / 160 + Math.random() * 6.3;
        G.emit(e.x + Math.sin(a) * 0.35, (e.y || G.surfaceAt(e.x, e.z)) + 1.95, e.z + Math.cos(a) * 0.35, Math.cos(a) * 1.2, 0.2, -Math.sin(a) * 1.2, GOLD, 0.35, 0, false);
      }
      if (e.daze <= 0) { e.daze = 0; e.kx *= 0.2; e.kz *= 0.2; }
    }
  }

  return {
    update, shotAt, blast,
    home: { x: cx, z: cz },
    hide() { root.visible = smoke.visible = false; silence(); },
    dots(dot) { if (dist(cx, cz) < 190) dot(cx, cz, "#e8b830", 3); },
    reset() { greeted = false; toldSkins = false; wallSaid = false; offT = 0; pullT = rnd(40, 70); placeCrowd(); },
    debug: { bonk, people, stacks, home: [cx, cz], W2, UV, YAW, pull: () => { pullT = 0; }, beat: () => Math.max(0, (clock() - t0) / (STEP * 4)), smoke: () => sv.filter(s => s.t < s.life).length },
    dispose() {
      silence(); if (bus) { try { bus.disconnect(); echo.disconnect(); fb.disconnect(); } catch { /* already gone */ } }
      scene.remove(root); scene.remove(smoke); sGeo.dispose(); sMat.dispose(); for (const g of geos) g.dispose(); for (const t of texs) t.dispose();
    },
  };
}
