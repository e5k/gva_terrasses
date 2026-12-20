// The banking district, in the street shooter (shooter.js): rue de la Corraterie and Place de Bel-Air.
//
// 1. Bankers wander the district all the time (fictional people, men and women, made of boxes like the villains),
//    a briefcase of dirty money in hand. Shoot one and the briefcase bursts into a cloud of banknotes (+100 AMENDE),
//    and the banker shouts something about banking secrecy and runs off. A new briefcase turns up later.
// 2. "Operation Lingots": the vault of a fictional bank, the BANQUE DISCRETION & FILS, stands open on the Corraterie
//    with a pallet of gold bars stamped with a black eagle in front of it. Walk up to the pallet and the round starts:
//    carry the bars (3 at most, each one slows you down) to the RESTITUTION van at Place de Bel-Air before the clock
//    runs out. The Nazis come for "their" gold (more of them while it runs), a hit can knock a bar out of your hands,
//    and the bankers run after you to take bars back to the vault ("ON GARDE CA AU CHAUD"). Shoot a banker who carries a
//    bar and he drops it. Win = all 12 bars in the van. Knocked out = the gold goes back to the vault and you wake up at
//    Bel-Air. No real bank, no real person.
//
// Everything is built once; shooter.js passes its helpers in G and calls update() every frame.

const STREET = [1760.75, 2044];          // scene x/z: rue de la Corraterie, a quarter of the way from Confédération to Place Neuve
const ALONG = [23, 96];                  // the street's direction there (towards Place Neuve)
const VAN = [1750, 1946];                // Place de Bel-Air
const CENTRE = [1762, 2025], ROAM = 125; // where the bankers walk (Corraterie, Confédération, Bel-Air, the start of Hesse)
const MAX_D = 360;                       // further than this from the bank: nothing moves, nothing is drawn
const BARS = 12, CARRY = 3, ROUND = 240, SLOW = 0.15, CHASE_R = 42, MAX_CHASE = 3;
const BAR_PTS = 5, CASE_PTS = 1;         // x100

const SKIN = { dark: [0x6b4423, 0x553519], white: [0xf1c9a5, 0xd9a982], asian: [0xe8c08f, 0xcfa36f] };
const HAIR = { black: 0x1a1410, brown: 0x5a3a22, blond: 0xd9b56a, grey: 0xb8b8b8 };
// sex, skin, hair (colour, style), suit, tie / blouse, bowler hat?, glasses?, pearls?, case colour, a note sticking out?
const ROSTER = [
  { f: 0, skin: "white", hair: ["grey", "short"], suit: 0x1c2438, tie: 0x8e2416, hat: 1, case: 0x15181a },
  { f: 1, skin: "white", hair: ["blond", "bun"], suit: 0x2e3136, tie: 0xf4f1e8, glasses: 1, pearls: 1, case: 0x5a3a22 },
  { f: 0, skin: "dark", hair: ["black", "bald"], suit: 0x4a4f57, tie: 0xd9a93a, glasses: 1, case: 0x15181a, note: 1 },
  { f: 0, skin: "asian", hair: ["black", "short"], suit: 0x1c2438, tie: 0x2f5fb0, case: 0x5a3a22 },
  { f: 1, skin: "dark", hair: ["black", "bob"], suit: 0x1f2a44, tie: 0xe8dcc0, pearls: 1, case: 0x15181a },
  { f: 0, skin: "white", hair: ["brown", "short"], suit: 0x2e3136, tie: 0x6e1f2b, hat: 1, case: 0x5a3a22, note: 1 },
  { f: 1, skin: "asian", hair: ["black", "bun"], suit: 0x4a4f57, tie: 0xf4f1e8, glasses: 1, case: 0x15181a },
];
const HIT = ["MON SECRET BANCAIRE!", "CET ARGENT EST TOUT PROPRE!", "JE NE ME SOUVIENS DE RIEN!", "APPELEZ MON AVOCAT!",
  "C'EST DE L'OPTIMISATION!", "TOUT EST DECLARE... AUX BAHAMAS!", "JE DELOCALISE A ZOUG!", "C'ETAIT POUR UNE FONDATION!",
  "NOUS NE POSONS PAS DE QUESTIONS!", "MON BONUS!", "C'ETAIT UNE AUTRE EPOQUE!"];
const NOCASE = ["J'AI DEJA TOUT PERDU!", "PLUS RIEN A DECLARER!", "VOYEZ MON CONSEILLER!", "JE SUIS INSOLVABLE!"];
const CHAT = ["COMPTE A NUMERO, MONSIEUR?", "DISCRETION ASSUREE.", "TOUT EST DANS LE TRUST.", "DE L'OR? QUEL OR?",
  "LE FISC? CONNAIS PAS.", "ON NE PARLE PAS D'ARGENT. ON EN FAIT.", "UNE PETITE SOCIETE ECRAN?", "L'ORIGINE DES FONDS? SECRET."];
const CHASE = ["MONSIEUR! CET OR EST A NOUS!", "RENDEZ-MOI CE LINGOT!", "C'EST A NOS CLIENTS!", "IL Y A PRESCRIPTION!", "DEPOSEZ CA!"];
const GRAB = ["MERCI, ON GARDE CA AU CHAUD.", "RETOUR AU COFFRE!", "DISCRETION ASSUREE.", "AFFAIRE CLASSEE."];
const NOTES = [0x6f9a5a, 0x9fbf8a, 0x58764a, 0x8a7a52, 0xe8dcc0];   // green banknotes, a few grubby ones

export function makeBank(G) {
  const { THREE, scene, camera, vox, toon, rnd, clamp, pl } = G;
  const none = { update() {}, shotAt: () => 0, hurt() {}, knockout() {}, dots() {}, reset() {}, dispose() {}, speedK: 1, extra: 0, active: false, spot: STREET, debug: {} };
  const pick = a => a[(Math.random() * a.length) | 0];
  const geos = [], texs = [], mats = [];
  const mk = list => { const g = vox(list); geos.push(g); return g; };
  const C = { gold: 0xe8b830, goldL: 0xf7d968, stamp: 0x1a1410, steel: 0x87919a, steelD: 0x5a6269, dark: 0x0b0d10, wood: 0x9a6a3a,
    woodD: 0x6a4524, white: 0xf4f1e8, teal: 0x266c6a, tyre: 0x1c1d20, glass: 0x9fd0e0, red: 0xc23a22, K: 0x15181a, SHOE: 0x1c1a18 };

  // ------------------------------------------------------------ where: the façade on the west side of the Corraterie
  const L = Math.hypot(...ALONG), ax = ALONG[0] / L, az = ALONG[1] / L;
  const isWall = (x, z) => { const c = G.code(x, z); return c >= 1 && c <= 180; };
  let face = null;
  for (const side of [1, -1]) {                         // west (x down) first: the old private banks' side
    const nx = -az * side, nz = ax * side;
    for (let d = 0; d < 18; d += 0.25) { const x = STREET[0] + nx * d, z = STREET[1] + nz * d; if (isWall(x, z)) { face = { x, z, nx, nz, d }; break; } }
    if (face) break;
  }
  if (!face) return none;
  const out = [-face.nx, -face.nz];                     // from the façade towards the street
  const fx = face.x + out[0] * 0.15, fz = face.z + out[1] * 0.15, gy = G.groundAt(fx, fz);
  const vault = new THREE.Group(); vault.position.set(fx, gy, fz); vault.rotation.y = Math.atan2(out[0], out[1]); scene.add(vault);
  const toW = (u, w) => [fx + Math.cos(vault.rotation.y) * u + out[0] * w, fz - Math.sin(vault.rotation.y) * u + out[1] * w];  // local x/z -> scene
  // pallet 2.6 m out from the door (keep it on the street)
  const [px0, pz0] = toW(0, 2.6), [ppx, ppz] = G.standSpot(px0, pz0);

  // ------------------------------------------------------------ models
  const disc = (r, y0, z0, z1, col, step = 0.1) => {     // a round plate of boxes, facing +z (8-bit circle)
    const list = [];
    for (let y = -r; y < r - 1e-6; y += step) { const m = y + step / 2, w = Math.sqrt(Math.max(0, r * r - m * m)); list.push([-w, y0 + y, z0, w, y0 + y + step, z1, col]); }
    return list;
  };
  // the vault: dark round opening with a steel frame on the façade, the door swung open on its hinge
  const opening = [...disc(1.45, 1.55, 0.0, 0.12, C.steelD), ...disc(1.25, 1.55, 0.12, 0.14, C.dark)];
  for (const [x0, x1] of [[-0.9, -0.5], [0.5, 0.9]]) opening.push([x0, 0.6, 0.06, x1, 0.9, 0.15, C.gold]);   // glints of more gold inside
  const sill = [[-1.6, 0, 0, 1.6, 0.08, 0.6, C.steelD]];
  vault.add(new THREE.Mesh(mk([...opening, ...sill]), toon({ emissive: 0x444444 })));
  const doorList = [...disc(1.22, 0, -0.25, 0.2, C.steel)];
  for (const [y, w] of [[0.9, 1.0], [-0.9, 1.0]]) doorList.push([-w / 2, y - 0.05, 0.2, w / 2, y + 0.05, 0.24, C.steelD]);
  doorList.push([-0.05, -0.45, 0.2, 0.05, 0.45, 0.34, C.steelD], [-0.45, -0.05, 0.2, 0.45, 0.05, 0.34, C.steelD],   // the wheel
    [-0.32, -0.32, 0.2, -0.22, 0.32, 0.3, C.steelD], [0.22, -0.32, 0.2, 0.32, 0.32, 0.3, C.steelD], [-0.09, -0.09, 0.3, 0.09, 0.09, 0.38, C.gold]);
  for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; doorList.push([Math.cos(a) * 1.0 - 0.06, Math.sin(a) * 1.0 - 0.06, 0.2, Math.cos(a) * 1.0 + 0.06, Math.sin(a) * 1.0 + 0.06, 0.26, C.steelD]); }
  const hinge = new THREE.Group(); hinge.position.set(1.45, 1.55, 0.3); hinge.rotation.y = 1.95; vault.add(hinge);
  const door = new THREE.Mesh(mk(doorList), toon({ emissive: 0x303030 })); door.position.set(-1.35, 0, 0); hinge.add(door);
  for (const o of [door]) o.castShadow = true;

  // a brass plate over the vault, and the van's lettering: canvas textures in the pixel font
  function plate(lines, w, h, bg, fg, edge) {
    const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.NearestFilter; texs.push(tex);
    const draw = () => {
      const g = cv.getContext("2d"); g.fillStyle = bg; g.fillRect(0, 0, w, h);
      if (edge) { g.strokeStyle = edge; g.lineWidth = 6; g.strokeRect(5, 5, w - 10, h - 10); }
      g.fillStyle = fg; g.textAlign = "center"; g.textBaseline = "middle";
      lines.forEach(([t, s, y]) => { g.font = `${s}px "Press Start 2P", monospace`; g.fillText(t, w / 2, y * h); });
      tex.needsUpdate = true;
    };
    draw(); document.fonts?.load?.('16px "Press Start 2P"').then(draw).catch(() => {});
    const m = new THREE.MeshBasicMaterial({ map: tex, fog: true }); mats.push(m); return m;
  }
  const signGeo = new THREE.PlaneGeometry(4.4, 1.1); geos.push(signGeo);
  const sign = new THREE.Mesh(signGeo, plate([["BANQUE DISCRETION & FILS", 22, 0.36], ["DEPUIS 1891 · NOUS NE POSONS PAS DE QUESTIONS", 11, 0.72]], 640, 160, "#b89a52", "#2a1f10", "#6e5a2a"));
  sign.position.set(0, 3.75, 0.18); vault.add(sign);

  // gold bars: one bar, drawn instanced on the pallet, in the van and on the ground
  const barList = [[-0.25, 0, -0.12, 0.25, 0.09, 0.12, C.gold], [-0.21, 0.09, -0.09, 0.21, 0.13, 0.09, C.goldL],
    [-0.07, 0.13, -0.04, 0.07, 0.136, 0.04, C.stamp], [-0.05, 0.136, -0.025, 0.05, 0.138, 0.025, C.gold]];   // the stamp: a dark plate with an eagle in relief
  const barGeo = mk(barList), barMat = toon({ emissive: 0x9a7a2a });
  const inst = (n) => { const m = new THREE.InstancedMesh(barGeo, barMat, n); m.count = 0; m.frustumCulled = false; m.castShadow = true; scene.add(m); return m; };
  const palletBars = inst(BARS), vanBars = inst(BARS), looseBars = inst(BARS);
  const palletList = [[-0.7, 0, -0.55, 0.7, 0.05, 0.55, C.woodD]];
  for (let k = 0; k < 5; k++) palletList.push([-0.7, 0.05, -0.55 + k * 0.255, 0.7, 0.14, -0.43 + k * 0.255, C.wood]);
  const pallet = new THREE.Mesh(mk(palletList), toon()); pallet.position.set(ppx, G.groundAt(ppx, ppz), ppz); pallet.rotation.y = vault.rotation.y; pallet.receiveShadow = true; scene.add(pallet);
  // 12 bars on the pallet: 5 + 4 + 3, bottom layer first (taking from the top lowers the count)
  const palletSlots = [];
  [[5, 0], [4, 1], [3, 2]].forEach(([n, layer]) => { for (let k = 0; k < n; k++) palletSlots.push([(k - (n - 1) / 2) * 0.27, 0.14 + layer * 0.14, (layer % 2 ? 0.13 : -0.13)]); });
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), Yax = new THREE.Vector3(0, 1, 0);
  function drawPallet(n) {
    Q.setFromAxisAngle(Yax, pallet.rotation.y + Math.PI / 2);
    for (let k = 0; k < n; k++) { V.set(...palletSlots[k]).applyQuaternion(Q).add(pallet.position); M.compose(V, Q, S); palletBars.setMatrixAt(k, M); }
    palletBars.count = n; palletBars.instanceMatrix.needsUpdate = true;
  }

  // the van: white box van, teal stripe, RESTITUTION on both sides, rear doors open towards the bank
  let vanAt = null;
  {
    const room = (x, z, a) => { const s = Math.sin(a), c = Math.cos(a);
      for (let u = -1.1; u <= 1.1; u += 0.55) for (let w = -2.9; w <= 2.9; w += 0.58) if (!G.free(x + c * u + s * w, z - s * u + c * w)) return false; return true; };
    const toBank = (x, z) => Math.atan2(ppx - x, ppz - z);
    for (let d = 0; d <= 28 && !vanAt; d += 1) for (let k = 0, n = Math.max(1, d * 6); k < n && !vanAt; k++) {
      const t = k / n * Math.PI * 2, x = VAN[0] + Math.cos(t) * d, z = VAN[1] + Math.sin(t) * d;
      for (const da of [0, 0.4, -0.4, 0.8, -0.8, Math.PI / 2]) if (room(x, z, toBank(x, z) + da)) { vanAt = [x, z, toBank(x, z) + da]; break; }
    }
    if (!vanAt) { const [x, z] = G.standSpot(...VAN); vanAt = [x, z, toBank(x, z)]; }
  }
  const van = new THREE.Group(); van.position.set(vanAt[0], G.groundAt(vanAt[0], vanAt[1]), vanAt[1]); van.rotation.y = vanAt[2]; scene.add(van);
  {
    const W = C.white, T = C.teal, list = [
      [-1.05, 0.35, -2.9, -0.95, 2.6, 1.2, W], [0.95, 0.35, -2.9, 1.05, 2.6, 1.2, W],     // cargo box, open at the rear (+z)
      [-1.05, 2.5, -2.9, 1.05, 2.6, 1.2, W], [-1.05, 0.35, -2.9, 1.05, 2.6, -2.8, W], [-1.05, 0.35, -2.9, 1.05, 0.4, 1.2, W],
      [-1.0, 0.35, -2.9, 1.0, 1.95, -3.0, W], [-1.0, 0.35, -2.9, 1.0, 1.0, -3.6, W], [-1.0, 1.0, -3.0, 1.0, 1.95, -3.3, C.glass],  // cab, bonnet, windscreen
      [-1.06, 0.9, -3.6, 1.06, 1.15, 1.21, T],                    // stripe
      [-0.9, 0.5, -3.62, -0.6, 0.7, -3.58, 0xffe8a0], [0.6, 0.5, -3.62, 0.9, 0.7, -3.58, 0xffe8a0],
      [-0.95, 0.35, 1.2, -0.85, 2.55, 1.25, C.steelD], [0.85, 0.35, 1.2, 0.95, 2.55, 1.25, C.steelD],
      [-1.0, 0.33, 1.2, 1.0, 0.4, 1.5, C.steelD],                 // step
      [-0.98, 0.4, -2.8, 0.98, 0.45, 1.15, C.woodD],              // cargo floor
    ];
    for (const [x, z] of [[-1.0, -2.6], [1.0, -2.6], [-1.0, 0.4], [1.0, 0.4]]) list.push([x - 0.14, 0, z - 0.38, x + 0.14, 0.62, z + 0.38, C.tyre]);
    // rear doors swung open flat against the sides
    list.push([-1.12, 0.4, 1.2, -1.07, 2.5, 2.2, W], [1.07, 0.4, 1.2, 1.12, 2.5, 2.2, W]);
    const body = new THREE.Mesh(mk(list), toon({ emissive: 0x606060 })); body.castShadow = true; van.add(body);
    const pl0 = plate([["RESTITUTION", 30, 0.5]], 512, 96, "#f4f1e8", "#266c6a");
    const pg = new THREE.PlaneGeometry(3.2, 0.6); geos.push(pg);
    for (const s of [-1, 1]) { const p = new THREE.Mesh(pg, pl0); p.position.set(1.065 * s, 1.8, -0.8); p.rotation.y = s * Math.PI / 2; van.add(p); }
  }
  // drop zone just behind the van
  const dropAt = [vanAt[0] + Math.sin(vanAt[2]) * 2.2, vanAt[1] + Math.cos(vanAt[2]) * 2.2];
  function drawVan(n) {
    const q = new THREE.Quaternion().setFromAxisAngle(Yax, van.rotation.y);
    for (let k = 0; k < n; k++) {
      const layer = Math.floor(k / 6), i = k % 6;
      V.set((i % 3 - 1) * 0.55, 0.45 + layer * 0.14, 0.6 - Math.floor(i / 3) * 0.3).applyQuaternion(q).add(van.position);
      M.compose(V, q, S); vanBars.setMatrixAt(k, M);
    }
    vanBars.count = n; vanBars.instanceMatrix.needsUpdate = true;
  }

  // the bars in your hands: bottom left of the view
  const handGeo = mk(barList.map(b => [b[0] * 0.2, b[1] * 0.2, b[2] * 0.2, b[3] * 0.2, b[4] * 0.2, b[5] * 0.2, b[6]]));
  const hand = new THREE.Group(); scene.add(hand);
  const handBars = [0, 1, 2].map(k => { const m = new THREE.Mesh(handGeo, barMat); m.position.set((k % 2) * 0.006, k * 0.028, 0); m.rotation.y = 0.3 - k * 0.1; m.renderOrder = 9; m.visible = false; hand.add(m); return m; });
  const handOff = new THREE.Vector3();

  // ------------------------------------------------------------ bankers (rigs of boxes, front = +z, feet at y 0)
  function parts(R) {
    const [sk, skD] = SKIN[R.skin], hair = HAIR[R.hair[0]], suit = R.suit, dark = new THREE.Color(suit).multiplyScalar(0.7).getHex();
    const stripe = new THREE.Color(suit).lerp(new THREE.Color(0xffffff), 0.3).getHex(), W = C.white, K = C.K;
    const body = [
      [-0.24, 0.88, -0.13, 0.24, 1.44, 0.13, suit],
      [-0.07, 1.2, 0.13, 0.07, 1.44, 0.136, R.f ? R.tie : W],
      [-0.11, 1.17, 0.13, -0.07, 1.43, 0.142, dark], [0.07, 1.17, 0.13, 0.11, 1.43, 0.142, dark],
      [-0.06, 1.42, -0.06, 0.06, 1.49, 0.06, sk],
      [-0.22, 0.84, -0.12, 0.22, 0.9, 0.12, R.f ? suit : dark],
      [-0.17, 1.3, 0.13, -0.13, 1.34, 0.145, C.white],              // pocket square
    ];
    for (const x of [-0.2, -0.14, 0.14, 0.2]) body.push([x - 0.006, 0.9, 0.13, x + 0.006, 1.16, 0.134, stripe]);   // pinstripes
    for (const x of [-0.2, 0, 0.2]) body.push([x - 0.006, 0.9, -0.134, x + 0.006, 1.42, -0.13, stripe]);
    if (!R.f) body.push([-0.028, 0.98, 0.136, 0.028, 1.42, 0.15, R.tie], [-0.04, 1.36, 0.136, 0.04, 1.42, 0.152, R.tie]);
    if (R.pearls) for (let k = 0; k < 5; k++) body.push([-0.07 + k * 0.03, 1.375 - Math.abs(k - 2) * 0.012, 0.136, -0.055 + k * 0.03, 1.39 - Math.abs(k - 2) * 0.012, 0.15, W]);
    if (R.f) body.push([-0.23, 0.52, -0.13, 0.23, 0.9, 0.13, suit]);
    const head = [
      [-0.14, 0, -0.14, 0.14, 0.3, 0.14, sk],
      [-0.09, 0.15, 0.14, -0.04, 0.19, 0.152, K], [0.04, 0.15, 0.14, 0.09, 0.19, 0.152, K],
      [-0.022, 0.09, 0.14, 0.022, 0.15, 0.175, skD], [-0.05, 0.045, 0.14, 0.05, 0.065, 0.15, R.f ? 0xa8323a : skD],
      [-0.152, 0.12, -0.03, -0.14, 0.17, 0.03, skD], [0.14, 0.12, -0.03, 0.152, 0.17, 0.03, skD],
    ];
    if (R.glasses) head.push([-0.11, 0.14, 0.152, -0.02, 0.2, 0.158, K], [0.02, 0.14, 0.152, 0.11, 0.2, 0.158, K], [-0.02, 0.17, 0.152, 0.02, 0.18, 0.158, K],
      [-0.1, 0.15, 0.158, -0.03, 0.19, 0.16, 0x9fd0e0], [0.03, 0.15, 0.158, 0.1, 0.19, 0.16, 0x9fd0e0]);
    const st = R.hair[1];
    if (st === "short") head.push([-0.148, 0.24, -0.148, 0.148, 0.32, 0.148, hair], [-0.148, 0.1, -0.148, 0.148, 0.3, -0.11, hair],
      [-0.152, 0.14, -0.12, -0.14, 0.3, 0.06, hair], [0.14, 0.14, -0.12, 0.152, 0.3, 0.06, hair], [-0.148, 0.26, 0.11, 0.05, 0.31, 0.155, hair]);
    if (st === "bald") head.push([-0.15, 0.08, -0.152, 0.15, 0.2, -0.11, HAIR.grey], [-0.152, 0.1, -0.12, -0.14, 0.2, 0.0, HAIR.grey], [0.14, 0.1, -0.12, 0.152, 0.2, 0.0, HAIR.grey]);
    if (st === "bob") head.push([-0.16, 0.24, -0.16, 0.16, 0.33, 0.16, hair], [-0.16, 0.0, -0.16, 0.16, 0.3, -0.1, hair],
      [-0.17, 0.0, -0.13, -0.14, 0.3, 0.1, hair], [0.14, 0.0, -0.13, 0.17, 0.3, 0.1, hair], [-0.15, 0.22, 0.12, 0.15, 0.3, 0.16, hair]);
    if (st === "bun") head.push([-0.15, 0.22, -0.15, 0.15, 0.32, 0.15, hair], [-0.15, 0.1, -0.15, 0.15, 0.3, -0.11, hair],
      [-0.152, 0.16, -0.12, -0.14, 0.3, 0.08, hair], [0.14, 0.16, -0.12, 0.152, 0.3, 0.08, hair], [-0.07, 0.22, -0.25, 0.07, 0.36, -0.14, hair]);
    if (R.hat) head.push([-0.22, 0.27, -0.22, 0.22, 0.3, 0.22, K], [-0.15, 0.3, -0.15, 0.15, 0.42, 0.15, K], [-0.12, 0.42, -0.12, 0.12, 0.45, 0.12, K],
      [-0.152, 0.3, -0.152, 0.152, 0.33, 0.152, 0x6e1f2b]);       // bowler hat with a band
    const arm = [[-0.065, -0.5, -0.065, 0.065, 0.03, 0.065, suit], [-0.06, -0.53, -0.06, 0.06, -0.49, 0.06, W], [-0.05, -0.63, -0.05, 0.05, -0.52, 0.06, sk]];
    const cs = [[-0.012, -0.68, -0.05, 0.012, -0.62, 0.05, K], [-0.06, -0.98, -0.22, 0.06, -0.68, 0.22, R.case], [-0.062, -0.74, -0.05, 0.062, -0.71, 0.05, 0xd9a93a]];
    if (R.note) cs.push([-0.02, -0.72, 0.1, 0.02, -0.62, 0.22, NOTES[0]], [-0.02, -0.72, -0.18, 0.02, -0.64, -0.08, NOTES[1]]);
    const bar = barList.map(b => [b[0] * 0.8, b[1] * 0.8 - 0.75, b[2] * 0.8, b[3] * 0.8, b[4] * 0.8 - 0.75, b[5] * 0.8, b[6]]);   // a bar carried back to the vault
    const leg = R.f
      ? [[-0.07, -0.88, -0.07, 0.07, -0.3, 0.07, sk], [-0.08, -0.9, -0.08, 0.08, -0.82, 0.16, C.SHOE], [-0.03, -0.9, -0.07, 0.03, -0.84, -0.03, C.SHOE]]
      : [[-0.095, -0.82, -0.095, 0.095, 0.02, 0.095, dark], [-0.1, -0.9, -0.1, 0.1, -0.82, 0.18, C.SHOE]];
    return { body, head, arm, cs, bar, leg };
  }
  const bmat = toon(), hitMat = toon({ emissive: 0xc23a22 });
  const free = (x, z, r = 0.32) => G.free(x, z) && G.free(x + r, z) && G.free(x - r, z) && G.free(x, z + r) && G.free(x, z - r);
  const walkLine = (ax, az, bx, bz) => { const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.7); for (let k = 1; k <= n; k++) if (!free(ax + (bx - ax) * k / n, az + (bz - az) * k / n)) return false; return true; };
  function spot(x0, z0, rad, tries = 40) {
    for (let k = 0; k < tries; k++) {
      const a = rnd(0, Math.PI * 2), d = rad * Math.sqrt(Math.random()), x = x0 + Math.sin(a) * d, z = z0 + Math.cos(a) * d;
      if (Math.hypot(x - CENTRE[0], z - CENTRE[1]) < ROAM && free(x, z) && G.reachAt(x, z)) return [x, z];
    }
    return null;
  }
  const bankers = [];
  const nB = G.touch ? 5 : ROSTER.length;
  for (let i = 0; i < nB; i++) {
    const R = ROSTER[i], P = parts(R), root = new THREE.Group(), s = R.f ? 0.95 : 1;
    const m = (g, x, y, z, par = root) => { const o = new THREE.Mesh(g, bmat); o.position.set(x, y, z); o.castShadow = true; par.add(o); return o; };
    const body = m(mk(P.body), 0, 0, 0), head = m(mk(P.head), 0, 1.47, 0);
    const ag = mk(P.arm), armL = m(ag, -0.31, 1.41, 0), armR = m(ag, 0.31, 1.41, 0);
    const brief = m(mk(P.cs), 0, 0, 0, armR), bar = m(mk(P.bar), 0, 0, 0, armL); bar.visible = false;
    const lg = mk(P.leg), legL = m(lg, -0.11, 0.9, 0), legR = m(lg, 0.11, 0.9, 0);
    root.scale.setScalar(s); scene.add(root);
    const [x, z] = spot(CENTRE[0], CENTRE[1], ROAM, 200) || G.standSpot(STREET[0], STREET[1]);
    bankers.push({ R, root, body, head, armL, armR, legL, legR, brief, bar, meshes: [body, head, armL, armR, legL, legR, brief, bar], x, z, y: G.surfaceAt(x, z),
      yaw: rnd(0, 6.3), state: "walk", t: 0, tx: x, tz: z, speed: rnd(1.0, 1.4), ph: rnd(0, 6), walk: 0, hitT: 0, hasCase: true, caseT: 0, chatT: rnd(5, 20),
      carrying: false, voice: R.f ? rnd(200, 240) : rnd(100, 130) });
  }

  // ------------------------------------------------------------ sound
  const panOf = (x, z) => { const y = G.yaw(), rx = Math.cos(y), rz = Math.sin(y); return clamp(((x - pl.x) * rx + (z - pl.z) * rz) / Math.max(4, Math.hypot(x - pl.x, z - pl.z)), -1, 1); };
  const kaching = () => { G.tone(1568, 0.08, 0.14, "square"); G.tone(2093, 0.35, 0.14, "square", 0.08); G.noise(0.12, 5000, 3000, 1, 0.2, "highpass", 0, 0.06); };
  const clink = () => { G.tone(2600, 0.06, 0.1, "triangle"); G.tone(3400, 0.12, 0.06, "triangle", 0.05); };
  const burstSnd = pan => { G.noise(0.1, 900, 200, 1, 0.6, "lowpass", pan); G.noise(0.5, 4200, 2600, 0.6, 0.25, "bandpass", pan, 0.05); };
  const tick = urgent => G.tone(urgent ? 1320 : 990, 0.04, urgent ? 0.1 : 0.05, "square");

  // ------------------------------------------------------------ banker behaviour
  const near = p => Math.hypot(p.x - pl.x, p.z - pl.z);
  const inView = p => { const y = G.yaw(), d = near(p) || 1; return ((p.x - pl.x) * Math.sin(y) - (p.z - pl.z) * Math.cos(y)) / d > 0.3; };
  const say = (p, text, cls = "") => { if (near(p) < 24 && inView(p)) G.pop(text, cls); };
  function newTarget(p) {
    for (let k = 0; k < 12; k++) {
      const s = spot(Math.random() < 0.7 ? p.x : CENTRE[0], Math.random() < 0.7 ? p.z : CENTRE[1], 40, 8);
      if (s && Math.hypot(s[0] - p.x, s[1] - p.z) > 5 && walkLine(p.x, p.z, s[0], s[1])) { p.tx = s[0]; p.tz = s[1]; return true; }
    }
    p.state = "idle"; p.t = rnd(1, 3); return false;
  }
  function moveTo(p, tx, tz, v, dt) {
    const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
    if (d < 0.05) return 0;
    let mx = dx / d, mz = dz / d;
    for (const o of bankers) if (o !== p) { const ax = p.x - o.x, az = p.z - o.z, L = Math.hypot(ax, az); if (L < 0.9 && L > 1e-3) { mx += ax / L * 0.8; mz += az / L * 0.8; } }
    const L = Math.hypot(mx, mz) || 1, st = Math.min(d, v * dt), nx = p.x + mx / L * st, nz = p.z + mz / L * st;
    let moved = 0;
    if (free(nx, nz)) { p.x = nx; p.z = nz; moved = v; }
    else if (free(nx, p.z)) { p.x = nx; moved = v; } else if (free(p.x, nz)) { p.z = nz; moved = v; }
    let dy = Math.atan2(mx, mz) - p.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); p.yaw += dy * Math.min(1, dt * 7);
    return moved;
  }
  function step(p, dt) {
    p.hitT -= dt; p.t -= dt;
    if (!p.hasCase && (p.caseT -= dt) <= 0 && p.state !== "flee") { p.hasCase = true; say(p, "NOUVELLE VALISE!", "small"); }
    let moving = 0;
    if (p.state === "walk") {
      if (Math.hypot(p.tx - p.x, p.tz - p.z) < 0.4) { p.state = "idle"; p.t = rnd(1, 5); }
      else { moving = moveTo(p, p.tx, p.tz, p.speed, dt); if (!moving) newTarget(p); }
    } else if (p.state === "idle") {
      if (p.t <= 0) { p.state = "walk"; newTarget(p); }
    } else if (p.state === "flee") {                      // runs away from you after losing the briefcase
      moving = moveTo(p, p.tx, p.tz, 3.6, dt);
      if (p.t <= 0 || Math.hypot(p.tx - p.x, p.tz - p.z) < 0.5 || !moving) { p.state = "idle"; p.t = rnd(2, 4); }
    } else if (p.state === "chase") {                     // heist: after you, to take a bar back
      if (!heist.on || heist.carry === 0 || near(p) > CHASE_R + 10) { p.state = "walk"; newTarget(p); }
      else {
        moving = moveTo(p, pl.x, pl.z, 2.7, dt);
        if (!moving && (p.stuck = (p.stuck || 0) + dt) > 2.5) { p.stuck = 0; p.state = "idle"; p.t = 4; }
        if (near(p) < 1.25 && heist.carry > 0) {           // got one
          heist.carry--; p.carrying = true; p.bar.visible = true; p.state = "return"; clink(); handShow();
          G.pop(pick(GRAB), "kwak"); G.flash(0xedb957, 0.18); G.hud();
        }
      }
    } else if (p.state === "return") {                    // back to the pallet with the bar
      moving = moveTo(p, ppx, ppz, 2.2, dt);
      if (!moving && (p.stuck = (p.stuck || 0) + dt) > 3) { p.stuck = 0; p.x = ppx + rnd(-1, 1); p.z = ppz + rnd(-1, 1); }
      if (Math.hypot(ppx - p.x, ppz - p.z) < 1.4) {
        if (heist.on && p.carrying) { heist.pallet++; drawPallet(heist.pallet); clink(); }
        p.carrying = false; p.bar.visible = false;
        p.state = "walk"; newTarget(p);
      }
    } else if (p.state === "stunned") {
      if (p.t <= 0) { p.state = "flee"; p.t = 4; fleeTarget(p); }
    }
    // idle chatter when you pass by
    if ((p.chatT -= dt) <= 0) { p.chatT = rnd(10, 25); if ((p.state === "walk" || p.state === "idle") && near(p) < 14) say(p, pick(CHAT), "small"); }
    p.walk = moving; p.y += (G.surfaceAt(p.x, p.z) - p.y) * Math.min(1, dt * 10);
  }
  function fleeTarget(p) {
    const a = Math.atan2(p.x - pl.x, p.z - pl.z);
    const s = spot(p.x + Math.sin(a) * 18, p.z + Math.cos(a) * 18, 10, 20);
    if (s) { p.tx = s[0]; p.tz = s[1]; } else newTarget(p);
  }
  function pose(p, now) {
    const { root, head, armL, armR, legL, legR } = p;
    root.position.set(p.x, p.y, p.z); root.rotation.set(0, p.yaw, 0);
    const fast = p.state === "flee" || p.state === "chase", sw = Math.min(1, p.walk / 1.2), ph = now / (fast ? 110 : 190) + p.ph, s = Math.sin(ph);
    let lean = fast ? 0.15 : 0, hx = 0, hy = 0, aL = -s * 0.35 * sw * (fast ? 2 : 1), aR = s * 0.35 * sw * (fast ? 2 : 1), zL = 0.06, zR = -0.06;
    const kL = s * 0.5 * sw * (fast ? 1.6 : 1), kR = -s * 0.5 * sw * (fast ? 1.6 : 1), bob = Math.abs(Math.cos(ph)) * 0.04 * sw;
    if (p.state === "idle") hy = Math.sin(now / 900 + p.ph) * 0.5;
    if (p.state === "stunned") { const k = p.t / 0.9; hx = -0.4; aL = aR = -2.6 * k; zL = -0.3; zR = 0.3; lean = -0.15; }
    if (p.carrying) { aL = -0.5; zL = 0.1; }
    if (p.state === "chase") { aL = -1.2 + s * 0.2; zL = -0.2; }          // grabbing at you
    root.position.y += bob;
    p.body.rotation.x = lean; head.rotation.set(hx + lean, hy, 0);
    head.position.set(0, 1.47 * Math.cos(lean), 1.47 * Math.sin(lean));
    armL.position.set(-0.31, 1.41 * Math.cos(lean), 1.41 * Math.sin(lean)); armR.position.set(0.31, 1.41 * Math.cos(lean), 1.41 * Math.sin(lean));
    armL.rotation.set(aL + lean, 0, zL); armR.rotation.set(aR + lean, 0, zR);
    legL.rotation.set(kL, 0, 0); legR.rotation.set(kR, 0, 0);
    p.brief.visible = p.hasCase;
    const m = p.hitT > 0 ? hitMat : bmat; for (const o of p.meshes) o.material = m;
  }
  // a pistol shot: the first banker along the ray (before max) catches it
  function shotAt(o, d, max) {
    if (G.past() || !shown) return 0;
    let best = null, bt = max;
    for (const p of bankers) {
      const ex = p.x - o.x, ez = p.z - o.z, hd = Math.hypot(d.x, d.z) || 1e-6, t = (ex * d.x + ez * d.z) / (hd * hd);
      if (t < 0 || t > bt) continue;
      const px = o.x + d.x * t - p.x, pz = o.z + d.z * t - p.z, y = o.y + d.y * t - p.y;
      if (px * px + pz * pz < 0.42 * 0.42 && y > 0 && y < 1.9) { best = p; bt = t; }
    }
    if (!best) return 0;
    const p = best, hx = o.x + d.x * bt, hy = o.y + d.y * bt, hz = o.z + d.z * bt, pan = panOf(p.x, p.z);
    p.hitT = 0.15;
    if (p.carrying) {                                      // drops the bar he was taking back
      p.carrying = false; p.bar.visible = false; loose.push({ x: p.x, z: p.z, y: p.y, a: rnd(0, 6.3) }); drawLoose(); clink();
      G.pop("LINGOT LACHE!", "big");
    }
    if (p.hasCase) {                                       // the briefcase bursts: dirty money everywhere
      p.hasCase = false; p.caseT = rnd(25, 40); burstSnd(pan);
      const cx = p.x + Math.cos(p.yaw) * 0.31, cz = p.z - Math.sin(p.yaw) * 0.31, cy = p.y + 0.6;
      for (let k = 0; k < 70; k++) G.emit(cx, cy, cz, rnd(-3, 3), rnd(1.5, 5), rnd(-3, 3), NOTES[k % NOTES.length], rnd(1.6, 3.2), 1.6, true);
      G.addScore(CASE_PTS); cases++;
      G.pop(`+${CASE_PTS * 100} AMENDE!`, "big"); setTimeout(() => say(p, pick(HIT), "kwak"), 220);
      if (cases === 10) G.banner("BRIGADE FINANCIERE!", "10 VALISES · LE FISC VOUS DIT MERCI", 2600, "boom");
    } else {
      G.tone(300, 0.1, 0.12, "square", 0, pan, 150); say(p, pick(NOCASE), "kwak");
    }
    p.state = "stunned"; p.t = 0.9; p.t0 = 0.9;
    for (let k = 0; k < 6; k++) G.emit(hx, hy, hz, rnd(-2, 2), rnd(0, 2), rnd(-2, 2), 0xf4f1e8, 0.3, 6, false);
    return bt;
  }
  let cases = 0;

  // ------------------------------------------------------------ the heist
  const heist = { on: false, pallet: BARS, carry: 0, van: 0, t: 0, pickT: 0, cool: 0, score0: 0, lastSec: 0 };
  const loose = [];                                       // bars dropped in the street
  function drawLoose() {
    for (let k = 0; k < Math.min(BARS, loose.length); k++) {
      const b = loose[k]; Q.setFromAxisAngle(Yax, b.a); V.set(b.x, G.surfaceAt(b.x, b.z), b.z); M.compose(V, Q, S); looseBars.setMatrixAt(k, M);
    }
    looseBars.count = Math.min(BARS, loose.length); looseBars.instanceMatrix.needsUpdate = true;
  }
  function handShow() { handBars.forEach((m, k) => { m.visible = k < heist.carry; }); }
  const hudEl = document.createElement("div"); hudEl.className = "sbank"; hudEl.hidden = true; G.el.appendChild(hudEl);
  if (!document.getElementById("bank-css")) {
    const st = document.createElement("style"); st.id = "bank-css";
    st.textContent = `.santa.shoot .sbank{position:absolute;left:0;right:0;top:64px;display:flex;justify-content:center;gap:22px;font:12px/1 var(--px);color:var(--amber);text-shadow:2px 2px 0 #031f29}
.santa.shoot .sbank i{font-style:normal;color:var(--cream)}.santa.shoot .sbank .low{animation:sblink .5s steps(1) infinite;color:#ff6a3a}
.santa.shoot.touch .sbank{top:44px;font-size:10px;gap:14px}`;
    document.head.appendChild(st);
  }
  function bankHud() {
    const s = Math.max(0, Math.ceil(heist.t)), mm = Math.floor(s / 60), ss = String(s % 60).padStart(2, "0");
    hudEl.innerHTML = `<span>EN MAIN <i>${heist.carry}/${CARRY}</i></span><span>RENDUS <i>${heist.van}/${BARS}</i></span><span class="${s <= 30 ? "low" : ""}">${mm}:${ss}</span>`;
  }
  function start() {
    heist.on = true; heist.pallet = BARS; heist.carry = 0; heist.van = 0; heist.t = ROUND; heist.pickT = 0; heist.score0 = G.score(); heist.lastSec = ROUND;
    loose.length = 0; drawLoose(); drawPallet(BARS); drawVan(0); handShow();
    for (const p of bankers) if (p.carrying) { p.carrying = false; p.bar.visible = false; }
    hudEl.hidden = false; bankHud(); G.sfx.wave();
    G.banner("OPERATION LINGOTS!", `L'OR NAZI DORT AU COFFRE · ${BARS} LINGOTS AU CAMION DE BEL-AIR · 4 MINUTES`, 3600, "rocket");
    setTimeout(() => { if (heist.on) G.pop(`${CARRY} LINGOTS MAX · CHAQUE LINGOT RALENTIT`, "small"); }, 3800);
  }
  function end(how) {
    heist.on = false; heist.cool = 20; hudEl.hidden = true;
    heist.carry = 0; handShow(); loose.length = 0; drawLoose();
    for (const p of bankers) if (p.carrying) { p.carrying = false; p.bar.visible = false; }
    if (how === "win") {
      const bonus = 30 + Math.floor(heist.t / 4);
      G.addScore(bonus); G.heal(100); G.sfx.fanfare(); G.flash(0xedb957, 0.4);
      for (let k = 0; k < 90; k++) G.emit(dropAt[0], van.position.y + 2.6, dropAt[1], rnd(-4, 4), rnd(3, 8), rnd(-4, 4), k % 3 ? 0xedb957 : 0xf4f1e8, rnd(1, 2), 6, false);
      G.banner("OR RENDU!", `+${bonus * 100} · LA BANQUE PRESENTE SES EXCUSES... PAR COURRIER`, 3600, "boom");
    } else if (how === "time") {
      G.sfx.over(); G.banner("TROP TARD!", `LES AVOCATS SONT ARRIVES · ${heist.van}/${BARS} LINGOTS RENDUS`, 3200, "boom");
    } else if (how === "ko") {
      G.banner("K.O.!", "L'OR REPART AU COFFRE · VOUS VOUS REVEILLEZ A BEL-AIR", 3200, "boom");
    } else if (how === "fled") {
      G.banner("ABANDON!", `${heist.van}/${BARS} LINGOTS RENDUS · LE RESTE RETOURNE AU COFFRE`, 2600);
    }
    // the bars not delivered go back on the pallet (the vault fills up again a little later)
    heist.pallet = how === "win" ? 0 : BARS - heist.van; drawPallet(heist.pallet);
    G.hud();
  }

  // knocked out during the round: the gold goes back to the vault and you wake up behind the van
  function knockout() { end("ko"); const [x, z] = G.standSpot(dropAt[0], dropAt[1]); G.place(x, z, Math.atan2(ppx - x, -(ppz - z))); G.setHp(30); }

  // ------------------------------------------------------------ per frame
  let shown = false, greeted = false;
  const bankD = () => Math.hypot(pl.x - ppx, pl.z - ppz);
  function update(dt, now) {
    const past = G.past(), show = !past && bankD() < MAX_D;
    if (show !== shown) {
      shown = show;
      for (const o of [vault, pallet, van, palletBars, vanBars, looseBars]) o.visible = show;
      for (const p of bankers) p.root.visible = show;
    }
    if (past && heist.on) end("fled");
    if (!show) { hand.visible = false; return; }
    const play = G.mode() === "play";
    if (!greeted && bankD() < 80 && play) { greeted = true; G.banner("QUARTIER DES BANQUES", "SECRET BANCAIRE · DISCRETION ASSUREE", 3000, "rocket"); }
    if (dt) {
      heist.cool -= dt;
      if (!heist.on) {
        if (heist.cool <= 0 && heist.pallet < BARS && bankD() > 12) { heist.pallet = BARS; drawPallet(BARS); drawVan(0); }   // the vault refills behind your back
        if (play && heist.cool <= 0 && heist.pallet === BARS && bankD() < 2.4 && !G.busy()) start();
      } else {
        heist.t -= dt;
        const sec = Math.ceil(heist.t);
        if (sec !== heist.lastSec) { heist.lastSec = sec; if (sec <= 10 && sec > 0) tick(true); bankHud(); }
        // pick up: at the pallet, one bar every 0.3 s; loose bars when you walk over them
        if ((heist.pickT -= dt) <= 0 && heist.carry < CARRY) {
          if (bankD() < 2.3 && heist.pallet > 0) { heist.pallet--; heist.carry++; drawPallet(heist.pallet); heist.pickT = 0.3; clink(); G.pop("+1 LINGOT", "small"); handShow(); bankHud(); }
          else for (let k = 0; k < loose.length; k++) if (Math.hypot(loose[k].x - pl.x, loose[k].z - pl.z) < 1.4) {
            loose.splice(k, 1); drawLoose(); heist.carry++; heist.pickT = 0.3; clink(); G.pop("RECUPERE!", "small"); handShow(); bankHud(); break;
          }
        }
        // drop off at the van
        if (heist.carry > 0 && Math.hypot(pl.x - dropAt[0], pl.z - dropAt[1]) < 3.6) {
          const n = heist.carry; heist.van += n; heist.carry = 0; drawVan(heist.van); handShow(); kaching();
          G.addScore(BAR_PTS * n); G.pop(`+${BAR_PTS * 100 * n} RENDU!`, "big"); bankHud();
          if (heist.van >= BARS) { end("win"); }
        }
        if (heist.on) {
          // bankers within reach come after you while you carry gold (a few at a time)
          if (heist.carry > 0) {
            let n = bankers.filter(p => p.state === "chase" || p.state === "return").length;
            for (const p of bankers) {
              if (n >= MAX_CHASE) break;
              if ((p.state === "walk" || p.state === "idle") && near(p) < CHASE_R) { p.state = "chase"; p.stuck = 0; n++; say(p, pick(CHASE), "kwak"); }
            }
          }
          if (heist.t <= 0) end("time");
          else if (bankD() > 280 && Math.hypot(pl.x - dropAt[0], pl.z - dropAt[1]) > 280) end("fled");
        }
      }
      for (const p of bankers) step(p, dt);
    }
    for (const p of bankers) pose(p, now);
    // bars in hand: bottom left, bobbing a little with the walk
    hand.visible = heist.on && heist.carry > 0 && play;
    if (hand.visible) {
      handOff.set(-0.2, -0.2 + Math.sin(now / 160) * 0.004 * (pl.moving || 0), -0.42).applyQuaternion(camera.quaternion).add(camera.position);
      hand.position.copy(handOff); hand.quaternion.copy(camera.quaternion);
    }
    // the pallet glints while it waits for you
    if (!heist.on && heist.pallet === BARS && Math.random() < dt * 3) G.emit(ppx + rnd(-0.6, 0.6), pallet.position.y + 0.6, ppz + rnd(-0.6, 0.6), 0, 0.8, 0, 0xfff2b0, 0.5, 0, false);
  }

  return {
    update, shotAt,
    get active() { return heist.on; },
    get speedK() { return heist.on ? 1 - SLOW * heist.carry : 1; },
    get extra() { return heist.on ? 5 : 0; },
    spot: [ppx, ppz], van: dropAt,
    // a hit while you carry gold can knock a bar out of your hands (always in melee)
    hurt(dmg, from) {
      if (!heist.on || heist.carry === 0) return;
      if (from?.T?.melee || Math.random() < 0.3) {
        heist.carry--; handShow(); bankHud();
        const a = rnd(0, 6.3); loose.push({ x: pl.x + Math.sin(a) * 1.2, z: pl.z + Math.cos(a) * 1.2, a }); drawLoose(); clink();
        G.pop("UN NAZI VOUS ARRACHE UN LINGOT!", "kwak");
      }
    },
    knockout,
    dots(dot) {
      if (G.past()) return;
      const d = bankD();
      if (d < 190) {
        for (const p of bankers) if (Math.hypot(p.x - pl.x, p.z - pl.z) < 190) dot(p.x, p.z, p.state === "chase" ? "#ff9a3a" : "#8fa0b8", 2.5);
        for (const b of loose) dot(b.x, b.z, "#ffe066", 2.5);
      }
      const k = d > 180 ? 180 / d : 1;
      if (heist.on || d < 400) dot(pl.x + (ppx - pl.x) * k, pl.z + (ppz - pl.z) * k, "#edb957", d > 180 ? 4 : 5);
      if (heist.on) { const dv = Math.hypot(dropAt[0] - pl.x, dropAt[1] - pl.z), kv = dv > 180 ? 180 / dv : 1; dot(pl.x + (dropAt[0] - pl.x) * kv, pl.z + (dropAt[1] - pl.z) * kv, "#7fd0e0", 5); }
    },
    reset() {
      if (heist.on) { heist.on = false; hudEl.hidden = true; }
      heist.pallet = BARS; heist.carry = 0; heist.van = 0; heist.cool = 0; loose.length = 0; drawLoose(); drawPallet(BARS); drawVan(0); handShow();
      for (const p of bankers) { p.carrying = false; p.bar.visible = false; p.hasCase = true; if (p.state === "chase" || p.state === "return") p.state = "idle"; }
      greeted = false; cases = 0;
    },
    debug: { bankers, heist, loose, start, end, ko: knockout, pallet: [ppx, ppz], van: dropAt, face, vanAt,
      teleport: (where = "pallet") => { const [x, z] = where === "van" ? dropAt : [ppx + out[0] * 2.5, ppz + out[1] * 2.5]; G.place(x, z, where === "van" ? 0 : Math.atan2(-out[0], out[1])); } },
    dispose() {
      for (const o of [vault, pallet, van, palletBars, vanBars, looseBars, hand]) scene.remove(o);
      for (const p of bankers) scene.remove(p.root);
      for (const g of geos) g.dispose(); for (const t of texs) t.dispose(); for (const m of mats) m.dispose();
      hudEl.remove();
    },
  };
}
