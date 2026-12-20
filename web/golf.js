// "Golf du quai": a side game inside the street shooter (shooter.js) on the quai Gustave-Ador, the lakefront of the
// Eaux-Vives where the flats look straight at the Jet d'eau. A fictional club ("GOLF CLUB DU QUAI, MEMBRES SEULEMENT")
// has left its tee mat, a bag of clubs and a bucket of balls on the promenade. Step on the mat and the round starts:
// 90 seconds, 40 balls, and the windows of the façades across the quai to break. Hold to wind up, release to swing.
// Now and then a resident (fictional, no real person) comes to a window and shouts: hitting one is worth a lot more.
// Points: a window 1, a top-floor window 2 (PENTHOUSE), a ball through a window already broken 1 (DANS LE SALON),
// a resident 5 (BIRDIE), on the head 10 (HOLE IN ONE), five scoring balls in a row = ALBATROS (+10).
// Windows come back as new when a round starts ("LA REGIE A TOUT REPARE").
//
// The windows are laid out at run time on the lake-facing walls of the blocks along the quai (view3d blocks), so they
// sit on the drawn buildings whatever the model. Everything is made once; shooter.js calls update() every frame.
import { polParts } from "./politicians.js";

const ROUND = 90, BALLS = 40, FLEE_R = 60, SHOW_D = 320, COOL = 0.35, MAXB = 8;
// No 28 quai Gustave-Ador (SITG CAD_ADRESSE) and the way out to the lake, in scene axes (x east, z south)
const FRONT = [2501165, 1117935], LAKE = [-0.553, -0.833], TEE_D = 25;
const WIN_W = 1.25, WIN_H = 1.8, FLOOR = 3.1, GROUND_FL = 4.2;
const SHOUT = [
  "MON CHAGALL!", "J'APPELLE MON AVOCAT!", "VOUS SAVEZ COMBIEN COUTE CE VERRE?", "C'ETAIT DU VERRE DE MURANO!",
  "JE SUIS AU FORFAIT FISCAL, MOI!", "MARIE-CHANTAL, APPELLE LA REGIE!", "MA VUE SUR LE JET D'EAU!", "J'AI PAYE 12 MILLIONS POUR CETTE VUE!",
  "ON N'EST PAS AU PARC DES EAUX-VIVES ICI!", "MON MAJORDOME VA VOUS RATTRAPER!", "JE CONNAIS LE CONSEILLER D'ETAT!",
  "PAS PENDANT LE BRUNCH!", "MON CAVIAR EST PLEIN DE VERRE!", "VOUS ETES MEMBRE DU CLUB, AU MOINS?", "QUELLE VULGARITE!",
  "JE VAIS ECRIRE A LA TRIBUNE!", "MON GESTIONNAIRE DE FORTUNE VA ENTENDRE PARLER DE CA!", "LE CHAMPAGNE EST TIEDE A CAUSE DE VOUS!",
  "C'EST UN QUARTIER CALME ICI!", "MON CANICHE A FAIT UNE CRISE!", "LE PROPRIETAIRE, C'EST MOI!", "J'APPELLE LA POLICE... ET MON NOTAIRE!",
];
const HIT_BODY = ["MON PEIGNOIR EN SOIE!", "AIE! MON DOS!", "MA ROLEX!", "JE PORTE PLAINTE!", "MES PERLES!", "MON BRUSHING!", "QUEL MANQUE D'EDUCATION!"];
const HIT_HEAD = ["MON BOTOX!", "MON LIFTING!", "MON MONOCLE!", "EN PLEIN FRONT!", "JE VOIS DES ETOILES... ET DES DOLLARS!"];
const CRASH = ["CRAC!", "KLING!", "CRASH!", "BLING!", "SCHKLIRR!", "PATATRAS!"];
// residents: sex, skin, hair, gown / suit, tie, extras (monocle, flute, cigar)
const RICH = [
  { f: 0, skin: "white", hair: ["grey", "short"], suit: 0x6e1f2e, tie: 0x6e1f2e, monocle: 1, flute: 1 },             // burgundy dressing gown
  { f: 1, skin: "white", hair: ["blond", "bob"], suit: 0xe8a0b4, tie: 0xf4f1e8, pearls: 1, flute: 1 },             // pink tweed suit
  { f: 0, skin: "white", hair: ["grey", "bald"], suit: 0xeee8da, tie: 0xd9a93a, cigar: 1 },                        // white linen suit
  { f: 1, skin: "white", hair: ["grey", "bun"], suit: 0xf0e6d2, tie: 0xf4f1e8, pearls: 1, glasses: 1 },            // cream, fur collar
  { f: 0, skin: "asian", hair: ["black", "short"], suit: 0x1f2c4a, tie: 0xc23a22, flute: 1 },                      // navy blazer
  { f: 1, skin: "dark", hair: ["black", "puff"], suit: 0x1f6a4a, tie: 0xf2e6c8, pearls: 1, glasses: 1 },          // emerald
  { f: 0, skin: "dark", hair: ["grey", "short"], suit: 0x2a2a30, tie: 0xe8c23a, monocle: 1, cigar: 1 },             // smoking jacket
];

export function makeGolf(G) {
  const { THREE, scene, vox, toon, rnd, clamp, pl } = G;
  const pick = a => a[(Math.random() * a.length) | 0];
  const geos = [], mk = list => { const g = vox(list); geos.push(g); return g; };
  const sc = ([e, n]) => G.lv(e, n);

  // ------------------------------------------------------------ the place: the tee on the promenade
  const [fx0, fz0] = sc(FRONT), LN = LAKE;
  const [hx, hz] = G.standSpot(...G.nearestReach(Math.round(fx0 + LN[0] * TEE_D), Math.round(fz0 + LN[1] * TEE_D)));
  const home = { x: hx, z: hz }, faceYaw = Math.atan2(-LN[0], -LN[1]);       // the mat looks at the façades

  // ------------------------------------------------------------ the façades and their windows
  const inside = (r, x, z) => {
    let c = false;
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
      const xi = r[i], zi = r[i + 1], xj = r[j], zj = r[j + 1];
      if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c;
    }
    return c;
  };
  const facades = [], wins = [];
  for (const [base, top, rings] of G.blocks) {
    const r = rings[0]; if (!r || top - base < 9) continue;
    let cx = 0, cz = 0; for (let i = 0; i < r.length; i += 2) { cx += r[i]; cz += r[i + 1]; } cx /= r.length / 2; cz /= r.length / 2;
    const ax = cx - hx, az = cz - hz, along = ax * -LN[1] + az * LN[0], depth = ax * LN[0] + az * LN[1];
    if (Math.abs(along) > 120 || depth > -15 || depth < -80) continue;
    for (let i = 0; i < r.length; i += 2) {
      const j = (i + 2) % r.length, x0 = r[i], z0 = r[i + 1], x1 = r[j], z1 = r[j + 1], L = Math.hypot(x1 - x0, z1 - z0);
      if (L < 4.5) continue;
      const tx = (x1 - x0) / L, tz = (z1 - z0) / L; let nx = tz, nz = -tx;
      const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
      if (inside(r, mx + nx * 0.4, mz + nz * 0.4)) { nx = -nx; nz = -nz; }
      if (nx * LN[0] + nz * LN[1] < 0.8 || Math.hypot(mx - hx, mz - hz) > 85) continue;   // further along the quai, the corners in between hide them
      const g = G.groundAt(mx, mz);
      let open = true; for (let d = 2; d < 22 && open; d += 1) for (const f of [0.2, 0.5, 0.8]) if (G.solid(x0 + (x1 - x0) * f + nx * d, z0 + (z1 - z0) * f + nz * d, g + 8)) { open = false; break; }
      if (!open) continue;
      const fa = { x0, z0, tx, tz, nx, nz, L, g, top, wins: [] }; facades.push(fa);
      const cols = Math.max(1, Math.floor((L - 1.4) / 2.9)), step = (L - 1.4) / cols, rows = Math.floor((top - 1.2 - (g + GROUND_FL) - WIN_H) / FLOOR) + 1;
      for (let row = 0; row < rows; row++) for (let c = 0; c < cols; c++) {
        const u = 0.7 + step * (c + 0.5), y0 = g + GROUND_FL + 0.9 + row * FLOOR;
        if (y0 + WIN_H > top - 0.8) continue;
        const w = { fa, u, y0, row, top: row === rows - 1, broken: false, i: wins.length,
          x: x0 + tx * u + nx * 0.05, z: z0 + tz * u + nz * 0.05, yaw: Math.atan2(nx, nz) };
        fa.wins.push(w); wins.push(w);
      }
    }
  }

  // ------------------------------------------------------------ models
  const FR = 0xf2efe6, GL = 0x9cc4da, GL2 = 0xd8ecf4, DARK = 0x4a3422, LAMP = 0xf2c46a, CUR = 0xb0303a, CUR2 = 0xe8dcc0;
  const hw = WIN_W / 2;
  const frame = [[-hw - 0.1, -0.12, 0, hw + 0.1, 0, 0.16, FR], [-hw - 0.1, WIN_H, 0, hw + 0.1, WIN_H + 0.1, 0.06, FR],
    [-hw - 0.1, 0, 0, -hw, WIN_H, 0.06, FR], [hw, 0, 0, hw + 0.1, WIN_H, 0.06, FR]];
  const winGeo = mk([...frame, [-hw, 0, 0, hw, WIN_H, 0.02, GL], [-0.03, 0, 0, 0.03, WIN_H, 0.05, FR], [-hw, WIN_H * 0.62, 0, hw, WIN_H * 0.62 + 0.05, 0.05, FR],
    [-hw + 0.1, WIN_H * 0.7, 0, -hw + 0.22, WIN_H - 0.1, 0.025, GL2], [-hw + 0.22, WIN_H * 0.8, 0, -hw + 0.32, WIN_H - 0.05, 0.025, GL2],
    [0.15, 0.15, 0, 0.25, 0.6, 0.025, GL2]]);
  const brokenGeo = mk([...frame, [-hw, 0, 0, hw, WIN_H, 0.01, DARK], [-0.18, WIN_H - 0.45, 0.01, 0.18, WIN_H - 0.25, 0.02, LAMP], [-0.02, WIN_H - 0.25, 0.01, 0.02, WIN_H, 0.02, 0xd9a93a], [-hw, 0.2, 0.01, -hw + 0.22, WIN_H, 0.03, CUR], [hw - 0.18, 0.3, 0.01, hw, WIN_H, 0.03, CUR2],
    [-0.03, 0, 0, 0.03, WIN_H * 0.4, 0.05, FR], [-0.03, WIN_H * 0.75, 0, 0.03, WIN_H, 0.05, FR],                    // a bent mullion
    [-hw, WIN_H - 0.3, 0.01, -hw + 0.35, WIN_H, 0.03, GL], [-hw + 0.35, WIN_H - 0.14, 0.01, -hw + 0.5, WIN_H, 0.03, GL],   // jagged shards in the corners
    [hw - 0.4, 0, 0.01, hw, 0.22, 0.03, GL], [hw - 0.22, 0.22, 0.01, hw, 0.4, 0.03, GL], [-hw, 0, 0.01, -hw + 0.25, 0.15, 0.03, GL],
    [0.05, WIN_H - 0.2, 0.01, 0.35, WIN_H, 0.03, GL]]);
  const winMat = toon({ emissive: 0x9a9a9a });
  const winMesh = new THREE.InstancedMesh(winGeo, winMat, Math.max(1, wins.length)), brkMesh = new THREE.InstancedMesh(brokenGeo, winMat, Math.max(1, wins.length));
  for (const o of [winMesh, brkMesh]) { o.frustumCulled = false; o.count = wins.length; scene.add(o); }
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P3 = new THREE.Vector3(), S3 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), ZERO = new THREE.Vector3(0, 0, 0);
  function setWin(w) {
    Q.setFromAxisAngle(UP, w.yaw); P3.set(w.x, w.y0, w.z);
    M.compose(P3, Q, w.broken ? ZERO : S3.set(1, 1, 1)); winMesh.setMatrixAt(w.i, M);
    M.compose(P3, Q, w.broken ? S3.set(1, 1, 1) : ZERO); brkMesh.setMatrixAt(w.i, M);
  }
  function repairAll() { for (const w of wins) { w.broken = false; setWin(w); } winMesh.instanceMatrix.needsUpdate = brkMesh.instanceMatrix.needsUpdate = true; }
  repairAll();

  // the tee: a square of artificial grass, a rubber tee, the bag with its clubs, a bucket of balls and the club's board
  const GRN = 0x3f8a3a, GRN2 = 0x4f9e46, BAG = 0x1f3a6a, BAG2 = 0xf2efe6, STEEL = 0xb8c0c6, BLK = 0x15181a, BALL = 0xfafaf6, WOOD = 0x6b4a2e;
  const teeList = [[-1.0, 0, -0.75, 1.0, 0.04, 0.75, GRN], [-0.95, 0.04, -0.7, 0.95, 0.05, 0.7, GRN2], [-0.03, 0.05, 0.25, 0.03, 0.1, 0.31, 0xd9442a],
    [-0.03, 0.1, 0.25, 0.03, 0.16, 0.31, BALL],
    // the bag on its stand, clubs sticking out
    [1.25, 0, -0.2, 1.55, 0.95, 0.1, BAG], [1.24, 0.85, -0.21, 1.56, 0.95, 0.11, BAG2], [1.24, 0.3, -0.21, 1.56, 0.36, 0.11, BAG2],
    [1.32, 0.95, -0.12, 1.36, 1.35, -0.08, STEEL], [1.42, 0.95, -0.1, 1.46, 1.3, -0.06, STEEL], [1.38, 0.95, 0.0, 1.42, 1.4, 0.04, STEEL],
    [1.28, 1.33, -0.16, 1.4, 1.42, -0.04, BLK], [1.4, 1.28, -0.14, 1.5, 1.36, -0.02, STEEL], [1.34, 1.38, -0.04, 1.46, 1.48, 0.08, 0xc23a22],
    // the bucket of balls
    [-1.5, 0, 0.1, -1.15, 0.32, 0.45, 0x2f8a52], [-1.52, 0.3, 0.08, -1.13, 0.34, 0.47, 0x256e42]];
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const x = -1.47 + i * 0.08, z = 0.13 + j * 0.08, y = 0.32 + ((i + j) % 2) * 0.03; teeList.push([x, y, z, x + 0.06, y + 0.06, z + 0.06, BALL]); }
  teeList.push([-0.04, 0, 1.76, 0.04, 1.6, 1.84, WOOD], [-0.9, 1.05, 1.78, 0.9, 1.75, 1.82, WOOD]);       // the board's post and plank, on the lake side behind you
  const teeMesh = new THREE.Mesh(mk(teeList), toon({ emissive: 0x6a6a6a })); teeMesh.castShadow = true; scene.add(teeMesh);
  teeMesh.position.set(hx, G.groundAt(hx, hz), hz); teeMesh.rotation.y = faceYaw + Math.PI;
  // the board's words, painted on a canvas (the pixel font has no accented capitals anyway)
  const boardTex = (() => {
    const cv = document.createElement("canvas"); cv.width = 256; cv.height = 100; const g = cv.getContext("2d");
    g.fillStyle = "#1f3a2a"; g.fillRect(0, 0, 256, 100); g.strokeStyle = "#d9a93a"; g.lineWidth = 6; g.strokeRect(5, 5, 246, 90);
    g.fillStyle = "#e8c23a"; g.textAlign = "center"; g.font = "bold 30px Georgia, serif"; g.fillText("GOLF CLUB", 128, 42);
    g.font = "bold 22px Georgia, serif"; g.fillText("DU QUAI", 128, 66); g.fillStyle = "#f2efe6"; g.font = "12px Georgia, serif"; g.fillText("MEMBRES SEULEMENT", 128, 86);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const board = new THREE.Mesh(new THREE.PlaneGeometry(1.76, 0.68), new THREE.MeshBasicMaterial({ map: boardTex })); geos.push(board.geometry);
  board.position.set(0, 1.4, 1.775); board.rotation.y = Math.PI; teeMesh.add(board);      // one side to the mat, one to the lake
  const board2 = board.clone(); board2.position.z = 1.825; board2.rotation.y = 0; teeMesh.add(board2);

  // the ball and the club in your hands
  const ballGeo = mk([[-0.045, -0.045, -0.045, 0.045, 0.045, 0.045, BALL], [-0.055, -0.03, -0.03, 0.055, 0.03, 0.03, BALL], [-0.03, -0.055, -0.03, 0.03, 0.055, 0.03, BALL], [-0.03, -0.03, -0.055, 0.03, 0.03, 0.055, BALL]]);
  const ballMat = toon({ emissive: 0xe0e0e0 });
  const ballMesh = new THREE.InstancedMesh(ballGeo, ballMat, MAXB); ballMesh.count = 0; ballMesh.frustumCulled = false; ballMesh.castShadow = true; scene.add(ballMesh);
  const clubList = [[-0.012, -0.95, -0.012, 0.012, 0.5, 0.012, STEEL], [-0.022, 0.25, -0.022, 0.022, 0.52, 0.022, BLK],
    [-0.1, -1.04, -0.04, 0.04, -0.93, 0.04, 0x2a2a30], [-0.1, -1.02, 0.04, 0.04, -0.95, 0.045, STEEL], [-0.02, -0.95, -0.015, 0.015, -0.88, 0.015, STEEL]];
  const vmGeo = mk([...clubList.map(b => [...b.slice(0, 6).map(v => v * 0.62), b[6]]).map(b => b[4] > 0.12 ? [b[0], b[1], b[2], b[3], 0.12, b[5], b[6]] : b).filter(b => b[1] < 0.12),
    [-0.024, 0.04, -0.024, 0.024, 0.11, 0.024, 0xf2efe6], [-0.026, 0.035, -0.026, 0.026, 0.045, 0.026, 0xd9a93a]]);   // a white glove
  vmGeo.rotateZ(-0.5); vmGeo.rotateX(1.25); vmGeo.translate(0.0, -0.02, 0.0);

  // ------------------------------------------------------------ residents at the windows
  const pmat = toon(), hitMat = toon({ emissive: 0xc23a22 });
  function rig(R) {
    const P = polParts(THREE, R), root = new THREE.Group(), s = R.f ? 1.15 : 1.2;      // a bit larger than life, to read from the quai
    if (R.monocle) P.head.push([0.025, 0.135, 0.152, 0.105, 0.205, 0.158, 0xd9a93a], [0.04, 0.15, 0.158, 0.09, 0.19, 0.16, 0xcfe8f0], [0.1, 0.0, 0.152, 0.105, 0.14, 0.155, 0xd9a93a]);
    if (R.cigar) P.head.push([0.02, 0.045, 0.15, 0.04, 0.065, 0.32, 0x6b4a2e], [0.02, 0.045, 0.32, 0.04, 0.065, 0.33, 0xe8642a]);
    if (R.flute) P.armL.push([-0.015, -0.78, 0.0, 0.015, -0.62, 0.03, 0xe8f2f6], [-0.04, -0.62, -0.02, 0.04, -0.5, 0.05, 0xe8f2f6], [-0.035, -0.6, -0.015, 0.035, -0.52, 0.045, 0xf2d870]);
    if (R.f && R.glasses) P.body.push([-0.26, 1.34, -0.15, 0.26, 1.46, 0.15, 0xe8dcc8]);                     // a fur collar
    const m = (g, x, y, z) => { const o = new THREE.Mesh(g, pmat); o.position.set(x, y, z); root.add(o); return o; };
    const body = m(mk(P.body), 0, 0, 0), head = m(mk(P.head), 0, 1.47, 0);
    const armL = m(mk(P.armL), -0.31, 1.41, 0), armR = m(mk(P.armR), 0.31, 1.41, 0);
    root.scale.setScalar(s); root.visible = false; scene.add(root);
    return { R, s, root, body, head, armL, armR, meshes: [body, head, armL, armR], w: null, state: "in", t: 0, t0: 1, hitT: 0, ph: rnd(0, 6),
      voice: R.f ? rnd(210, 250) : rnd(100, 130), x: 0, y: 0, z: 0, yaw: 0 };
  }
  const people = RICH.slice(0, G.touch ? 5 : 7).map(rig);

  // ------------------------------------------------------------ sound
  const fx = () => G.audioIO();
  const panOf = (x, z) => { const y = G.yaw(), rx = Math.cos(y), rz = Math.sin(y); return clamp(((x - pl.x) * rx + (z - pl.z) * rz) / Math.max(4, Math.hypot(x - pl.x, z - pl.z)), -1, 1); };
  const volOf = p => clamp(18 / Math.max(1, Math.hypot(p.x - pl.x, p.z - pl.z)), 0, 1);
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
  // an indignant tirade: up-and-down glides between vowels, a posh "oh!" at the start
  const tirade = p => voice(p, [{ d: 0.08, p: 1.6, f1: 500, f2: 850 }, { d: 0.18, p: 2.0, f1: 450, f2: 800 }, { d: 0.1, p: 1.3, f1: 700, f2: 1200 },
    { d: 0.12, p: 1.7, f1: 320, f2: 2200 }, { d: 0.1, p: 1.2, f1: 650, f2: 1050 }, { d: 0.14, p: 1.8, f1: 380, f2: 1900 }, { d: 0.25, p: 1.1, f1: 600, f2: 950 }], 0.42);
  const ouch = p => voice(p, [{ d: 0.04, p: 1.4, f1: 400, f2: 800 }, { d: 0.14, p: 2.4, f1: p.R.f ? 850 : 700, f2: 1150 }, { d: 0.3, p: 1.3, f1: 500, f2: 900 }], 0.45);
  const thwack = power => { G.noise(0.06, 3500, 1500, 1.2, 0.5 + 0.4 * power, "bandpass"); G.tone(1000, 0.05, 0.18, "square", 0, 0, 380); G.noise(0.25, 900, 400, 0.6, 0.12 * power); };
  const whoosh = () => G.noise(0.25, 500, 1600, 0.8, 0.2);
  function crash(x, z, top) {
    const pan = panOf(x, z), d = Math.hypot(x - pl.x, z - pl.z), vol = clamp(30 / Math.max(10, d), 0.3, 1);
    G.noise(0.12, 4200, 2500, 0.7, 0.7 * vol, "highpass", pan); G.noise(0.5, 7000, 3000, 0.9, 0.35 * vol, "highpass", pan, 0.06);
    for (let k = 0; k < (top ? 12 : 8); k++) G.tone(rnd(2600, 6000), rnd(0.04, 0.12), 0.05 * vol, "triangle", rnd(0.05, 0.9), pan);
  }
  const thunk = (x, z, v = 1) => G.tone(rnd(140, 190), 0.06, 0.14 * v, "sine", 0, panOf(x, z), 80);
  const tick = (x, z, v = 1) => G.tone(rnd(1600, 2200), 0.025, 0.06 * v, "square", 0, panOf(x, z));

  // ------------------------------------------------------------ state
  const balls = [];
  let active = false, timeLeft = 0, left = 0, streak = 0, coolT = 0, homeCool = 0, pressed = false, charge = 0, swing = 0, swingPow = -1;
  let score0 = 0, away = true, greeted = false, broke = 0, birdies = 0, holes = 0, albatros = 0, popT = 0;
  const fwd = new THREE.Vector3(), right = new THREE.Vector3();
  const near = p => Math.hypot(p.x - pl.x, p.z - pl.z);

  function enter() {
    active = true; timeLeft = ROUND; left = BALLS; streak = 0; coolT = 0; pressed = false; charge = 0; swing = 0; swingPow = -1; balls.length = 0;
    score0 = G.score(); away = false; broke = 0; birdies = 0; holes = 0; albatros = 0; popT = 2.5;
    repairAll(); for (const p of people) hide(p);
    G.onEnter(vmGeo); G.sfx.wave();
    G.banner("GOLF DU QUAI!", G.touch ? "LA REGIE A TOUT REPARE · FEU: MAINTENIR ET RELACHER = SWING" : "LA REGIE A TOUT REPARE · MAINTENIR LE CLIC, RELACHER = SWING", 3200, "rocket");
  }
  function leave(how) {
    active = false; pressed = false; charge = 0; swing = 0; homeCool = 6;
    G.onExit();
    if (how === "done") {
      G.addScore(broke); G.heal(100);
      G.sfx.fanfare(); setTimeout(() => G.sfx.fanfare(), 700); G.flash(0x9cc4da, 0.3);
      const title = broke >= 25 ? "CLUB D'OR!" : broke >= 12 ? "CLUB D'ARGENT!" : "CLUB DE BRONZE!";
      G.banner(title, `+${(G.score() - score0) * 100} · ${broke} FENETRE${broke === 1 ? "" : "S"}${birdies + holes ? ` · ${birdies + holes} RICHE${birdies + holes === 1 ? "" : "S"} TOUCHE${birdies + holes === 1 ? "" : "S"}` : ""}`, 7000, "award");
      const t = G.q(".sbanner"), cv = document.createElement("canvas"); cv.className = "strophy"; cv.width = cv.height = 96; t.prepend(cv);
      const g = cv.getContext("2d"), gold = broke >= 25 ? "#e8c23a" : broke >= 12 ? "#c9ced2" : "#b87333";
      // a pixel club crossed over a ball on a tee
      for (const [x, y, w, h, c] of [[20, 16, 6, 6, gold], [26, 22, 6, 6, gold], [32, 28, 6, 6, gold], [38, 34, 6, 6, gold], [44, 40, 6, 6, gold], [50, 46, 6, 6, gold],
        [56, 52, 6, 6, gold], [58, 58, 16, 8, gold], [14, 10, 10, 10, "#15181a"], [34, 60, 16, 16, "#fafaf6"], [38, 64, 4, 4, "#c9ced2"], [40, 76, 4, 8, "#d9442a"],
        [22, 84, 52, 6, "#3f8a3a"]]) { g.fillStyle = c; g.fillRect(x, y, w, h); }
    } else G.banner("ABANDON!", "LE CLUB GARDE VOTRE COTISATION", 2200, "boom");
    G.hud();
  }

  // ------------------------------------------------------------ residents
  function hide(p) { p.state = "in"; p.root.visible = false; if (p.w) p.w.who = null; p.w = null; }
  function appear(w, delay = 0) {
    if (w.who) return null;
    const p = people.filter(q => q.state === "in")[0]; if (!p) return null;
    const { fa } = w;
    p.w = w; w.who = p; p.state = "wait"; p.t = delay;
    p.x = w.x + fa.nx * 0.2; p.z = w.z + fa.nz * 0.2; p.y = w.y0 - 0.82 * p.s; p.yaw = w.yaw;
    return p;
  }
  function inView(w, cos = 0.8) {
    G.camera.getWorldDirection(fwd);
    const dx = w.x - pl.x, dz = w.z - pl.z, d = Math.hypot(dx, dz) || 1;
    return (dx * fwd.x + dz * fwd.z) / (d * Math.hypot(fwd.x, fwd.z) || 1) > cos && d < 90;
  }
  function randomCall() {
    const free = wins.filter(w => !w.who && inView(w)); if (!free.length) return;
    const brk = free.filter(w => w.broken), w = brk.length && Math.random() < 0.7 ? pick(brk) : pick(free);
    appear(w);
  }
  function stepPerson(p, dt) {
    p.t -= dt; p.hitT -= dt;
    if (p.state === "wait" && p.t <= 0) { p.state = "pop"; p.t = p.t0 = 0.3; p.root.visible = true; }
    else if (p.state === "pop" && p.t <= 0) {
      p.state = "shout"; p.t = p.t0 = rnd(2.8, 4.2); tirade(p);
      if (near(p) < 80) G.pop(pick(SHOUT), "small");
    } else if (p.state === "shout" && p.t <= 0) { p.state = "back"; p.t = p.t0 = 0.3; }
    else if (p.state === "hit" && p.t <= 0) { p.state = "back"; p.t = p.t0 = 0.4; }
    else if (p.state === "back" && p.t <= 0) hide(p);
  }
  function pose(p, now) {
    const { root, body, head, armL, armR } = p;
    let k = 1;
    if (p.state === "pop") k = 1 - p.t / p.t0; else if (p.state === "back") k = p.t / p.t0;
    k = Math.max(0, k);
    root.position.set(p.x, p.y, p.z); root.rotation.set(0, p.yaw, 0); root.scale.set(p.s, p.s * (0.35 + 0.65 * k), p.s);
    let lean = 0.2, hx = 0, hz = 0, aL = -1.2, zL = 0.25, aR = -2.6, zR = -0.2;    // leaning on the sill, flute out, fist up
    if (p.state === "shout") { aR = -2.6 + Math.sin(now / 70 + p.ph) * 0.35; hz = Math.sin(now / 110 + p.ph) * 0.12; lean = 0.25 + Math.sin(now / 140) * 0.05; }
    if (p.state === "hit") { const b = p.t / p.t0; lean = -0.5 * b; hx = -0.5 * b; aR = -2.9; zR = 0.4; aL = -2.9; zL = -0.4; hz = Math.sin(now / 50) * 0.25 * b; }
    body.rotation.x = lean; head.rotation.set(hx + lean, 0, hz);
    head.position.set(0, 1.47 * Math.cos(lean), 1.47 * Math.sin(lean));
    armL.position.set(-0.31, 1.41 * Math.cos(lean), 1.41 * Math.sin(lean)); armR.position.set(0.31, 1.41 * Math.cos(lean), 1.41 * Math.sin(lean));
    armL.rotation.set(aL + lean, 0, zL); armR.rotation.set(aR + lean, 0, zR);
    const m = p.hitT > 0 ? hitMat : pmat; for (const o of p.meshes) o.material = m;
  }
  const HV = new THREE.Vector3();
  function personAt(x, y, z) {
    for (const p of people) {
      if (p.state !== "shout" && p.state !== "pop") continue;
      p.head.getWorldPosition(HV); HV.y += 0.15 * p.s;
      if (Math.hypot(x - HV.x, y - HV.y, z - HV.z) < 0.24 * p.s) return { p, head: true };
      if (y > p.w.y0 - 0.1 && y < HV.y - 0.1 && Math.hypot(x - p.x, z - p.z) < 0.36 * p.s) return { p, head: false };
    }
    return null;
  }

  // ------------------------------------------------------------ the swing and the ball
  function hitBall(power) {
    coolT = COOL; left--; G.camera.getWorldDirection(fwd);
    const h = Math.hypot(fwd.x, fwd.z) || 1, el = Math.asin(clamp(fwd.y, -1, 1)) + 0.12, v = 12 + 36 * power;
    right.set(-fwd.z / h, 0, fwd.x / h);
    const x = pl.x + fwd.x / h * 0.45 + right.x * 0.12, z = pl.z + fwd.z / h * 0.45 + right.z * 0.12, y = G.surfaceAt(pl.x, pl.z) + 0.06;
    balls.push({ x, y, z, vx: fwd.x / h * Math.cos(el) * v, vy: Math.sin(el) * v, vz: fwd.z / h * Math.cos(el) * v, t: 0, scored: false, rest: 0,
      s: facades.map(f => (x - f.x0) * f.nx + (z - f.z0) * f.nz) });
    thwack(power); whoosh(); G.kick(0.6); G.hud();
    if (power > 0.95) G.pop("PLEINE PUISSANCE!", "small");
  }
  function score(pts, text, big) { G.addScore(pts); G.pop(`+${pts * 100} ${text}`, big ? "big" : ""); }
  function scored(b) {
    b.scored = true; streak++;
    if (streak % 5 === 0) { albatros++; G.addScore(10); G.banner("ALBATROS!", "+1000 · CINQ DE SUITE", 1500, "rocket"); G.sfx.fanfare(); }
    G.hud();
  }
  function shatter(w) {
    const { fa } = w; w.broken = true; setWin(w); winMesh.instanceMatrix.needsUpdate = brkMesh.instanceMatrix.needsUpdate = true;
    crash(w.x, w.z, w.top);
    for (let k = 0; k < 26; k++) {
      const u = rnd(-0.6, 0.6), y = w.y0 + rnd(0.1, 1.7), out = rnd(0.5, 3);
      G.emit(w.x + fa.tx * u, y, w.z + fa.tz * u, fa.nx * out + rnd(-0.6, 0.6), rnd(-0.5, 2), fa.nz * out + rnd(-0.6, 0.6), k % 3 ? 0xcfe8f4 : 0x9cc4da, rnd(1.2, 2.2));
    }
  }
  function hitWindow(b, w) {
    if (w.broken) { score(1, "DANS LE SALON"); thunk(w.x, w.z, 0.6); G.tone(rnd(300, 500), 0.08, 0.06, "triangle", 0.15, panOf(w.x, w.z)); scored(b); return; }
    shatter(w); broke++;
    score(w.top ? 2 : 1, w.top ? "PENTHOUSE!" : pick(CRASH), w.top);
    scored(b);
    if (Math.random() < 0.4) appear(w, rnd(0.7, 1.3));                 // someone comes to see what happened
    for (const o of w.fa.wins) if (!o.who && !o.broken && Math.abs(o.u - w.u) < 3.5 && Math.abs(o.row - w.row) <= 1 && Math.random() < 0.12) { appear(o, rnd(1, 1.6)); break; }
  }
  function hitPerson(b, h) {
    const p = h.p;
    p.hitT = 0.2; p.state = "hit"; p.t = p.t0 = 1.0; ouch(p);
    for (let k = 0; k < 10; k++) { const [a, c, d] = G.sph(); G.emit(b.x, b.y, b.z, a * 2, Math.abs(c) * 2 + 0.5, d * 2, k % 2 ? 0xe8c23a : 0xfafaf6, 0.6, 2, false); }
    if (h.head) { holes++; score(10, "HOLE IN ONE!", true); G.banner("HOLE IN ONE!", "+1000 · EN PLEIN SUR LE BRUSHING", 1500, "boom"); setTimeout(() => G.pop(pick(HIT_HEAD), "small"), 300); }
    else { birdies++; score(5, "BIRDIE!", true); setTimeout(() => G.pop(pick(HIT_BODY), "small"), 300); }
    G.sfx.fanfare?.(); scored(b);
    if (p.w && !p.w.broken) { shatter(p.w); broke++; }
  }
  // the walk grid rasterises the blocks in whole metres, so its wall cells stick out up to ~0.6 m in front of the drawn
  // façade: right in front of one, only the façade plane decides (window or wall), not the grid
  function nearFacade(b) {
    for (const f of facades) {
      const sd = (b.x - f.x0) * f.nx + (b.z - f.z0) * f.nz; if (sd < -0.2 || sd > 1.2) continue;
      const u = (b.x - f.x0) * f.tx + (b.z - f.z0) * f.tz; if (u > -0.5 && u < f.L + 0.5 && b.y < f.top + 0.5) return true;
    }
    return false;
  }
  function stepBalls(dt) {
    for (let k = balls.length - 1; k >= 0; k--) {
      const b = balls[k]; b.t += dt;
      if (b.rest > 0) { if ((b.rest -= dt) <= 0 || b.t > 9) balls.splice(k, 1); continue; }
      const n = Math.max(1, Math.ceil(Math.hypot(b.vx, b.vy, b.vz) * dt / 0.12));
      let done = false;
      for (let s = 0; s < n && !done; s++) {
        const h = dt / n; b.vy -= 9.8 * h; const px = b.x, py = b.y, pz = b.z;
        b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h;
        const hp = personAt(b.x, b.y, b.z);
        if (hp) { hitPerson(b, hp); done = true; break; }
        // through a façade plane from outside: a window, or the wall
        for (let i = 0; i < facades.length; i++) {
          const f = facades[i], sd = (b.x - f.x0) * f.nx + (b.z - f.z0) * f.nz, was = b.s[i]; b.s[i] = sd;
          if (!(was > 0.02 && sd <= 0.02)) continue;
          const u = (b.x - f.x0) * f.tx + (b.z - f.z0) * f.tz;
          if (u < 0 || u > f.L || b.y < f.g - 1 || b.y > f.top) continue;
          const w = f.wins.find(o => Math.abs(u - o.u) < WIN_W / 2 + 0.3 && b.y > o.y0 - 0.3 && b.y < o.y0 + WIN_H + 0.3);   // the frame and a little round it count
          if (w) { hitWindow(b, w); done = true; break; }
          // a wall: bounce back off it
          const vn = b.vx * f.nx + b.vz * f.nz; b.vx -= 1.5 * vn * f.nx; b.vz -= 1.5 * vn * f.nz; b.vx *= 0.7; b.vz *= 0.7; b.vy *= 0.7;
          b.x = px; b.y = py; b.z = pz; b.s[i] = 0.1; thunk(b.x, b.z); break;
        }
        if (done) break;
        const g = G.surfaceAt(b.x, b.z);
        if (b.y < g + 0.045) {
          b.y = g + 0.045;
          if (b.vy < -1.5) { b.vy = -b.vy * 0.42; b.vx *= 0.75; b.vz *= 0.75; tick(b.x, b.z, clamp(-b.vy / 6, 0.2, 1)); }
          else { b.vy = 0; b.vx *= Math.max(0, 1 - h * 2.5); b.vz *= Math.max(0, 1 - h * 2.5); if (Math.hypot(b.vx, b.vz) < 0.3) { b.rest = 1.5; done = true; } }
        } else if (G.solid(b.x, b.z, b.y) && !nearFacade(b)) {           // another wall, a kiosk, a tree: knock back
          b.x = px; b.y = py; b.z = pz; b.vx *= -0.4; b.vz *= -0.4; thunk(b.x, b.z, 0.7);
        }
      }
      if (done) {
        if (!b.scored) { if (streak) G.pop("RATE", "small"); streak = 0; }
        if (b.rest <= 0) balls.splice(k, 1);
        continue;
      }
      if (b.t > 9 || Math.hypot(b.x - home.x, b.z - home.z) > 250) { balls.splice(k, 1); if (!b.scored) streak = 0; }
    }
  }

  // ------------------------------------------------------------ per frame
  function draw(now) {
    let n = 0;
    for (const b of balls) { if (n >= MAXB) break; M.compose(P3.set(b.x, b.y, b.z), Q.identity(), S3.set(1, 1, 1)); ballMesh.setMatrixAt(n++, M); }
    ballMesh.count = n; ballMesh.instanceMatrix.needsUpdate = true;
  }
  function setVisible(on) { teeMesh.visible = winMesh.visible = brkMesh.visible = on; }
  function update(dt, now) {
    const dHome = Math.hypot(home.x - pl.x, home.z - pl.z), show = dHome < SHOW_D, play = G.mode() === "play";
    setVisible(show || active);
    if (!show && !active) return;
    if (dt) for (const p of people) if (p.state !== "in") stepPerson(p, dt);
    for (const p of people) if (p.root.visible) pose(p, now);
    if (swing > 0) {
      swing = Math.min(1, swing + dt / 0.32);
      if (swingPow >= 0 && swing > 0.45) { hitBall(swingPow); swingPow = -1; }
      if (swing >= 1) swing = 0;
    }
    if (!active) {
      homeCool = Math.max(0, homeCool - dt);
      if (dHome > 5) away = true;
      if (play && !greeted && dHome < 45) { greeted = true; G.banner("QUAI GUSTAVE-ADOR", "UN CLUB DE GOLF A LAISSE SON TAPIS · LES FENETRES ONT VUE SUR LE LAC", 3200, "rocket"); }
      if (play && dt && away && homeCool <= 0 && dHome < 1.6) enter();
      if (dt && play) stepBalls(dt);
      draw(now); return;
    }
    if (dt && play) {
      coolT -= dt;
      if (pressed) charge = Math.min(1.1, charge + dt);
      if (pressed && !G.firing()) {
        pressed = false;
        if (coolT <= 0 && left > 0 && swing === 0) { swing = 0.01; swingPow = Math.min(1, charge / 1.1); }
        charge = 0;
      }
      const t0 = Math.ceil(timeLeft); timeLeft -= dt;
      if (Math.ceil(timeLeft) !== t0) { G.hud(); if (timeLeft <= 5.5 && timeLeft > 0) G.tone(880, 0.06, 0.1); }
      if ((popT -= dt) <= 0 && timeLeft > 3) { popT = rnd(2.5, 5.5); randomCall(); }
      stepBalls(dt);
      if ((timeLeft <= 0 || (left <= 0 && swing === 0)) && !balls.some(b => b.rest <= 0)) { leave("done"); draw(now); return; }
      if (dHome > FLEE_R) { leave("fled"); draw(now); return; }
    }
    draw(now);
  }

  return {
    get active() { return active; },
    get charge() { return pressed ? Math.min(1, charge / 1.1) : 0; },
    get swing() { return swing; },
    get hudName() { return `GOLF · ${Math.max(0, Math.ceil(timeLeft))} S`; },
    get hudAmmo() { return `${left}`; },
    home, update, vmGeo,
    show(on) { setVisible(on); if (!on) for (const p of people) hide(p); },   // hidden in 1840
    press() { if (active && G.mode() === "play" && timeLeft > 0 && left > 0) pressed = true; },
    dots(dot) {
      if (Math.hypot(home.x - pl.x, home.z - pl.z) > 200) return;
      dot(home.x, home.z, "#3f8a3a", 4);
      for (const p of people) if (p.root.visible) dot(p.x, p.z, "#e8c23a", 2.5);
    },
    reset() {
      if (active) { active = false; G.onExit(); }
      balls.length = 0; pressed = false; charge = 0; swing = 0; homeCool = 0; away = true; greeted = false;
      for (const p of people) hide(p);
    },
    warm(M0) { ballMesh.count = 1; ballMesh.setMatrixAt(0, M0); ballMesh.instanceMatrix.needsUpdate = true; },
    unwarm() { ballMesh.count = 0; },
    debug: { enter, leave, hit: p => hitBall(p), step: stepBalls, home, wins, facades, people, appear, balls, repairAll,
      get timeLeft() { return timeLeft; }, set timeLeft(v) { timeLeft = v; }, get broke() { return broke; }, get left() { return left; } },
    dispose() {
      for (const o of [teeMesh, winMesh, brkMesh, ballMesh]) { scene.remove(o); o.dispose?.(); }
      boardTex.dispose();
      for (const p of people) scene.remove(p.root);
      for (const g of geos) g.dispose();
    },
  };
}
