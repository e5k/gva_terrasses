// Mère Royaume's soup trap, in the street shooter (shooter.js), today and in 1840.
//
// During the Escalade (night of 11-12 December 1602) Catherine Cheynel, "la Mère Royaume", lived by the Porte de la
// Monnaie, at the bottom of the Cité above Place de Bel-Air. She threw her pot of soup from her window onto the
// Savoyards in the street below. Here: a red-and-yellow circle is painted on the ground at the top of the rue de la
// Monnaie, and she leans out of a window over it, pot in hand. Baits lie around the street (today a cardboard cutout of
// Le Chef and a gramophone with a Wagner record; in 1840 the Duke of Savoy's banner and a barrel of Savoy wine). Walk over
// one to pick it up, carry it into the circle: every villain round about drops what he is doing and walks over to it, and
// the Mère Royaume serves them soup from above (a splash kills everyone in the circle, you included if you stand in it:
// it's hot). The lure lasts a while, then the bait is soaked and gone; it comes back later.
//
// Everything is built once per era (the 1840 walk grid differs); shooter.js passes its helpers in G, calls update() every
// frame and asks steer() / face() how a lured villain walks.

const SPOT = [1797, 1979];               // scene x/z: top of the rue de la Monnaie, where it meets the Cité (old Porte de la Monnaie)
const R = 3.0;                           // the circle's radius
const LURE_S = 45, THROW_CD = 2.2, MAX_THROWS = 8, PULL_R = 180, BAIT_BACK = 25;
const MAX_D = 380;                       // further than this: nothing drawn
const FB = 180;                          // lure field: 2 m cells, 360 m box round the circle

const LINES = {
  now: ["A LA SOUPE!", "ET UNE LOUCHE!", "C'EST DU POIREAU, MON GARS!", "BIEN CHAUDE, HEIN!", "RESSERVEZ-VOUS!", "SOUPE MAISON!", "ATTENTION, CA BRULE!"],
  past: ["CE QU'E LAINO!", "RETOURNEZ EN SAVOIE!", "ET UNE LOUCHE POUR LE DUC!", "VIVE GENEVE!", "SOUPE AUX LEGUMES!", "A TABLE, LES SAVOYARDS!"],
};
const BAITS = {
  cutout: { name: "LE CHEF EN CARTON", arrive: ["LE CHEF!!", "UN AUTOGRAPHE!", "MEIN... CARTON?", "IL EST BEAU!", "QUELLE MOUSTACHE!"] },
  gramo: { name: "UN VINYLE DE WAGNER", arrive: ["WAGNER!!", "LA LA LAAAA!", "LA CHEVAUCHEE!", "QUELLE MUSIQUE!", "ENCORE!"] },
  banner: { name: "LA BANNIERE DE SAVOIE", arrive: ["POUR LE DUC!", "SAVOIE!", "LA BANNIERE!", "A MOI, SAVOIE!"] },
  barrel: { name: "UN TONNEAU DE VIN", arrive: ["DU VIN!", "A BOIRE!", "UN TONNEAU!", "SANTE!", "C'EST DU MONDEUSE!"] },
};
const KINDS = { now: ["cutout", "gramo", "cutout"], past: ["banner", "barrel", "banner"] };
const SOUP = [0xe07a24, 0xf0a030, 0x6a9a3a, 0x9ac24a, 0xc8502a, 0xf4e0a0];   // carrots, leeks, broth, a bit of potato

export function makeSoup(G) {
  const { THREE, scene, camera, vox, toon, rnd, clamp, pl } = G;
  const pick = a => a[(Math.random() * a.length) | 0];
  const geos = [], texs = [], mats = [];
  const mk = list => { const g = vox(list); geos.push(g); return g; };
  const C = { stone: 0xd8ccb4, stoneD: 0xa89a80, dark: 0x1a1612, shut: 0x2f6a4a, shutD: 0x22503a, shawl: 0x34405e, apron: 0xf0ead8,
    dress: 0x6a3a2a, skin: 0xf0c49c, cheek: 0xe08a7a, white: 0xf8f6ee, hair: 0xb8b2a8, iron: 0x2a2826, ironL: 0x4a4744, soup: 0xe07a24,
    wood: 0x8a5a32, woodD: 0x5a3a1e, brass: 0xd8b040, red: 0xc23a22, yellow: 0xf0c030, card: 0xb89466, cardD: 0x8a6a44, K: 0x15181a,
    savoy: 0xb8202a, hoop: 0x55595c, wine: 0x6a1a2a };

  // ------------------------------------------------------------ models
  // Mère Royaume at her window (front = +z = towards the street, y 0 = the sill)
  const winList = [
    [-0.62, -0.02, -0.4, 0.62, 1.5, 0.01, C.dark],                                   // the opening
    [-0.8, -0.18, -0.02, 0.8, 0.0, 0.3, C.stone], [-0.85, -0.24, -0.02, 0.85, -0.18, 0.34, C.stoneD],   // sill
    [-0.8, 0, -0.02, -0.62, 1.5, 0.1, C.stone], [0.62, 0, -0.02, 0.8, 1.5, 0.1, C.stone],              // jambs
    [-0.85, 1.5, -0.02, 0.85, 1.7, 0.14, C.stone], [-0.12, 1.52, 0.14, 0.12, 1.68, 0.16, C.stoneD],     // lintel, keystone
  ];
  for (const s of [-1, 1]) {                                                         // green shutters, open flat on the wall
    const x0 = s < 0 ? -1.42 : 0.82, x1 = s < 0 ? -0.82 : 1.42;
    winList.push([x0, 0.0, 0.0, x1, 1.5, 0.06, C.shut]);
    for (let y = 0.12; y < 1.45; y += 0.16) winList.push([x0 + 0.05, y, 0.06, x1 - 0.05, y + 0.05, 0.075, C.shutD]);
  }
  const plaqueY = -1.9;
  const her = [
    [-0.32, -0.35, -0.3, 0.32, 0.55, 0.12, C.dress],                                // body behind the sill
    [-0.34, 0.15, -0.28, 0.34, 0.62, 0.2, C.shawl], [-0.2, -0.0, 0.1, 0.2, 0.45, 0.22, C.apron],   // shawl, apron bib
    [-0.15, 0.62, -0.16, 0.15, 0.95, 0.16, C.skin],                                  // head
    [-0.09, 0.8, 0.16, -0.045, 0.84, 0.17, C.K], [0.045, 0.8, 0.16, 0.09, 0.84, 0.17, C.K],         // eyes
    [-0.13, 0.7, 0.16, -0.07, 0.75, 0.165, C.cheek], [0.07, 0.7, 0.16, 0.13, 0.75, 0.165, C.cheek],   // rosy cheeks
    [-0.025, 0.74, 0.16, 0.025, 0.8, 0.2, C.skin], [-0.06, 0.67, 0.16, 0.06, 0.69, 0.17, 0x8a3a2a],  // nose, mouth
    [-0.17, 0.78, -0.17, 0.17, 0.86, 0.12, C.hair],                                  // grey hair under the bonnet
    [-0.19, 0.86, -0.2, 0.19, 1.04, 0.16, C.white], [-0.22, 0.84, 0.13, 0.22, 0.9, 0.2, C.white],   // white bonnet + frill
    [-0.23, 0.6, 0.0, -0.17, 0.86, 0.12, C.white], [0.17, 0.6, 0.0, 0.23, 0.86, 0.12, C.white],     // bonnet flaps
  ];
  // her arms and the pot: pivot at the shoulders, tipped forward to throw
  const pot = [
    [-0.36, 0.2, 0.0, -0.26, 0.34, 0.42, C.shawl], [0.26, 0.2, 0.0, 0.36, 0.34, 0.42, C.shawl],     // forearms
    [-0.37, 0.18, 0.4, -0.27, 0.3, 0.5, C.skin], [0.27, 0.18, 0.4, 0.37, 0.3, 0.5, C.skin],         // hands
    [-0.27, -0.12, 0.36, 0.27, 0.3, 0.86, C.iron], [-0.29, 0.26, 0.34, 0.29, 0.32, 0.88, C.ironL],   // the pot, its rim
    [-0.24, 0.27, 0.39, 0.24, 0.31, 0.83, C.soup], [-0.06, 0.31, 0.5, 0.04, 0.33, 0.6, 0x6a9a3a], [0.08, 0.31, 0.66, 0.16, 0.33, 0.74, 0xf0a030],
    [-0.33, 0.14, 0.56, -0.27, 0.2, 0.66, C.ironL], [0.27, 0.14, 0.56, 0.33, 0.2, 0.66, C.ironL],   // lugs
  ];
  const winGeo = mk(winList), herGeo = mk(her), potGeo = mk(pot);
  // the plaque under the window (pixel-font canvas)
  function plate(lines, w, h, bg, fg, edge) {
    const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.NearestFilter; texs.push(tex);
    const draw = () => {
      const g = cv.getContext("2d"); g.clearRect(0, 0, w, h);
      if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); }
      if (edge) { g.strokeStyle = edge; g.lineWidth = 6; g.strokeRect(5, 5, w - 10, h - 10); }
      g.fillStyle = fg; g.textAlign = "center"; g.textBaseline = "middle";
      lines.forEach(([t, s, y]) => {
        g.font = `${s}px "Press Start 2P", monospace`;
        if (!bg) { g.strokeStyle = "#3a1a0a"; g.lineWidth = s / 3; g.lineJoin = "round"; g.strokeText(t, w / 2, y * h); }
        g.fillText(t, w / 2, y * h);
      });
      tex.needsUpdate = true;
    };
    draw(); document.fonts?.load?.('16px "Press Start 2P"').then(draw).catch(() => {});
    const m = new THREE.MeshBasicMaterial({ map: tex, fog: true, transparent: !bg }); mats.push(m); return m;
  }
  const plaqueGeo = new THREE.PlaneGeometry(1.7, 0.6); geos.push(plaqueGeo);
  const plaqueMat = plate([["ICI LA MERE ROYAUME", 15, 0.3], ["VERSA SA SOUPE SUR LES", 11, 0.56], ["SAVOYARDS · 12.12.1602", 11, 0.78]], 340, 120, "#2a2620", "#e8dcc0", "#8a7a52");
  const labelGeo = new THREE.PlaneGeometry(3.4, 0.85); geos.push(labelGeo);
  const labelMat = plate([["POSEZ L'APPAT ICI", 36, 0.5]], 700, 175, null, "#f0c030");
  labelMat.polygonOffset = true; labelMat.polygonOffsetFactor = -2; labelMat.depthWrite = false;

  // baits (front = +z, standing on y 0)
  function cutout() {                    // Le Chef, flat on cardboard: the villain's own boxes squashed thin
    const M = G.models.chef, list = [];
    for (const b of M.body) list.push([b[0], b[1], b[2] * 0.12 + 0.03, b[3], b[4], b[5] * 0.12 + 0.03, b[6]]);
    for (const s of [-1, 1]) for (const b of M.leg) list.push([b[0] + s * 0.12, b[1] + 0.9, b[2] * 0.12 + 0.03, b[3] + s * 0.12, b[4] + 0.9, b[5] * 0.12 + 0.03, b[6]]);
    list.push([-0.42, 0, -0.01, 0.42, 1.98, 0.02, C.card], [-0.45, -0.02, -0.03, 0.45, 0.06, 0.04, C.cardD],   // the board, its foot
      [-0.06, 0, -0.5, 0.06, 1.2, -0.01, C.cardD]);                                                         // strut behind
    return list;
  }
  function gramo() {
    const list = [[-0.26, 0, -0.26, 0.26, 0.28, 0.26, C.wood], [-0.27, 0.0, -0.27, 0.27, 0.04, 0.27, C.woodD],
      [-0.22, 0.28, -0.22, 0.22, 0.3, 0.22, C.K], [-0.05, 0.3, -0.05, 0.05, 0.31, 0.05, C.red],         // the record, its label
      [0.18, 0.28, -0.2, 0.22, 0.4, -0.16, C.brass], [0.0, 0.36, -0.2, 0.22, 0.38, -0.17, C.brass],       // tonearm
      [0.27, 0.1, -0.04, 0.33, 0.14, 0.04, C.brass]];                                                      // crank
    for (let k = 0; k < 7; k++) {                                                    // the horn, widening up and forward
      const w = 0.05 + k * k * 0.012, y = 0.4 + k * 0.1, z = -0.15 + k * 0.08;
      list.push([-w, y, z, w, y + 0.1, z + 0.08, k === 6 ? 0xf0c850 : C.brass]);
    }
    return list;
  }
  function banner() {                    // the Duke's colours: red with the white cross, on a pole stuck in the ground
    const list = [[-0.04, 0, -0.04, 0.04, 2.6, 0.04, C.woodD], [-0.07, 2.6, -0.07, 0.07, 2.72, 0.07, C.brass],
      [0.04, 1.6, -0.02, 1.0, 2.5, 0.02, C.savoy], [0.45, 1.6, -0.025, 0.59, 2.5, 0.025, C.white], [0.04, 1.98, -0.025, 1.0, 2.12, 0.025, C.white],
      [-0.3, 0, -0.3, 0.3, 0.06, 0.3, C.woodD]];
    return list;
  }
  function barrel() {
    const list = [];
    for (let k = 0; k < 6; k++) { const y = k * 0.15, w = 0.3 + Math.sin((k + 0.5) / 6 * Math.PI) * 0.07; list.push([-w, y, -w, w, y + 0.15, w, k % 2 ? C.wood : 0x7a4e2a]); }
    for (const y of [0.1, 0.42, 0.78]) { const w = 0.3 + Math.sin(y / 0.9 * Math.PI) * 0.07 + 0.01; list.push([-w, y, -w, w, y + 0.05, w, C.hoop]); }
    list.push([-0.27, 0.9, -0.27, 0.27, 0.92, 0.27, 0x7a4e2a], [-0.05, 0.3, 0.37, 0.05, 0.4, 0.45, C.woodD], [-0.08, 0.0, 0.3, 0.08, 0.04, 0.5, C.wine]);   // tap, a puddle of wine
    return list;
  }
  const baitGeo = { cutout: mk(cutout()), gramo: mk(gramo()), banner: mk(banner()), barrel: mk(barrel()) };
  const baitMat = toon({ emissive: 0x3a3a3a });
  // the soup in flight: a lump of broth with bits in it
  const globGeo = mk([[-0.22, -0.16, -0.22, 0.22, 0.16, 0.22, C.soup], [-0.12, 0.1, -0.1, 0.06, 0.24, 0.08, 0xf0a030], [0.05, -0.05, 0.12, 0.2, 0.1, 0.27, 0x6a9a3a],
    [-0.28, -0.08, -0.04, -0.16, 0.06, 0.12, 0xc8502a], [0.0, -0.24, -0.12, 0.14, -0.12, 0.04, 0xf4e0a0]]);
  const glob = new THREE.Mesh(globGeo, toon({ emissive: 0x6a4020 })); glob.visible = false; scene.add(glob);
  // the bait you carry: a small copy, bottom left of the view
  const hand = new THREE.Mesh(baitGeo.cutout, baitMat); hand.visible = false; hand.renderOrder = 5; scene.add(hand);
  const handOff = new THREE.Vector3();

  // ------------------------------------------------------------ the site (built once per era, on first visit)
  const isWall = (x, z) => { const c = G.code(x, z); return c >= 1 && c <= 180; };
  const sites = {};
  function build(era) {
    const free = G.free, reach = G.reachAt;
    // the circle: the open spot nearest SPOT with the whole circle on walkable ground
    const roomy = (x, z, r) => { if (!reach(x, z)) return false; for (let rr = 0.5; rr <= r; rr += 0.75) for (let k = 0; k < 12; k++) { const a = k / 12 * 6.283; if (!free(x + Math.cos(a) * rr, z + Math.sin(a) * rr)) return false; } return free(x, z); };
    let c = null;
    for (const r of [R + 0.5, R, R - 0.8]) {
      for (let d = 0; d <= 18 && !c; d += 0.5) for (let k = 0, n = Math.max(1, Math.round(d * 6)); k < n; k++) {
        const t = k / n * 6.283, x = SPOT[0] + Math.cos(t) * d, z = SPOT[1] + Math.sin(t) * d;
        if (roomy(x, z, r)) { c = [x, z]; break; }
      }
      if (c) break;
    }
    if (!c) c = G.standSpot(...SPOT);
    const [cx, cz] = c, cy = G.groundAt(cx, cz);
    // her window: the nearest façade seen from the circle, a little beyond it
    let best = null;
    for (let k = 0; k < 48; k++) {
      const a = k / 48 * 6.283, dx = Math.cos(a), dz = Math.sin(a);
      for (let d = 1; d < 17; d += 0.25) {
        const x = cx + dx * d, z = cz + dz * d;
        if (!free(x, z)) { if (isWall(x, z) && d > R + 1.2 && G.code(x, z) >= 7 && (!best || d < best.d)) best = { x, z, d }; break; }
      }
    }
    let win = null;
    if (best) {
      let nx = 0, nz = 0;                // façade normal: towards the open metres round the hit
      for (let u = -2.5; u <= 2.5; u += 0.5) for (let v = -2.5; v <= 2.5; v += 0.5) if (free(best.x + u, best.z + v)) { nx += u; nz += v; }
      const L = Math.hypot(nx, nz) || 1; nx /= L; nz /= L;
      // snap to the face: step back along the normal to the first free metre
      let fx = best.x, fz = best.z;
      for (let s = 0; s < 3 && !free(fx, fz); s += 0.1) { fx = best.x + nx * s; fz = best.z + nz * s; }
      const gy = G.groundAt(fx, fz), h = G.code(best.x, best.z);
      win = { x: fx + nx * 0.22, z: fz + nz * 0.22, nx, nz, y: gy + clamp(h - 3, 3.2, 5.6), d: best.d };
    }
    const root = new THREE.Group(); scene.add(root);
    // the circle: red and yellow tiles (Geneva's colours) laid on the ground round the circle
    const tileGeo = mk([[-0.26, 0, -0.14, 0.26, 0.06, 0.14, 0xffffff]]), N = 36;
    const tiles = new THREE.InstancedMesh(tileGeo, toon({ emissive: 0x666666 }), N);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), Y = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
    for (let k = 0; k < N; k++) {
      const a = k / N * 6.283, x = cx + Math.cos(a) * R, z = cz + Math.sin(a) * R;
      Q.setFromAxisAngle(Y, Math.PI / 2 - a); M.compose(V.set(x, G.groundAt(x, z) + 0.01, z), Q, S); tiles.setMatrixAt(k, M);
      tiles.setColorAt(k, col.set(k % 2 ? C.yellow : C.red));
    }
    tiles.receiveShadow = true; root.add(tiles);
    const label = new THREE.Mesh(labelGeo, labelMat);
    const sx = (G.groundAt(cx + 1.3, cz) - G.groundAt(cx - 1.3, cz)) / 2.6, sz = (G.groundAt(cx, cz + 1.3) - G.groundAt(cx, cz - 1.3)) / 2.6;
    label.position.set(cx, G.groundAt(cx, cz + 1.2) + 0.12 + Math.abs(sx) * 1.7, cz + 1.2); label.rotation.x = -Math.PI / 2 - Math.atan(sz);
    root.add(label);   // reads from the south
    // her window, her, the plaque
    let mere = null, arms = null, plaque = null;
    if (win) {
      const w = new THREE.Group(); w.position.set(win.x, win.y, win.z); w.rotation.y = Math.atan2(win.nx, win.nz); w.scale.setScalar(1.35); root.add(w);
      w.add(new THREE.Mesh(winGeo, toon()));
      mere = new THREE.Group(); mere.position.set(0, 0.22, 0.12); w.add(mere);
      mere.add(new THREE.Mesh(herGeo, toon({ emissive: 0x505050 })));
      arms = new THREE.Group(); arms.position.set(0, 0.25, 0.05); mere.add(arms);
      arms.add(new THREE.Mesh(potGeo, toon({ emissive: 0x404040 })));
      plaque = new THREE.Mesh(plaqueGeo, plaqueMat); plaque.position.set(0, plaqueY + (win.y - G.groundAt(win.x, win.z) > 4.2 ? 0 : 0.9), 0.03); w.add(plaque);
      win.g = w;
    }
    // bait spots: open reachable ground 10-45 m from the circle, not too close to each other
    const spots = [];
    for (let k = 0; k < 600 && spots.length < 3; k++) {
      const a = rnd(0, 6.283), d = rnd(10, 45), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
      if (!roomy(x, z, 1.2) || spots.some(s => Math.hypot(s[0] - x, s[1] - z) < 9)) continue;
      spots.push([x, z]);
    }
    const kinds = KINDS[era];
    const baits = spots.map(([x, z], i) => {
      const kind = kinds[i % kinds.length], m = new THREE.Mesh(baitGeo[kind], baitMat);
      m.position.set(x, G.groundAt(x, z), z); m.rotation.y = Math.atan2(cx - x, cz - z); m.castShadow = true; root.add(m);
      return { kind, home: [x, z], m, state: "home", back: 0 };
    });
    root.visible = false;
    return { era, c: [cx, cz], cy, win, mere, arms, root, baits, tiles };
  }

  // ------------------------------------------------------------ the lure field: walk to the circle (BFS on 2 m cells)
  const field = new Int16Array(FB * FB), fq = new Int32Array(FB * FB);
  let f0c = 0, f0r = 0;
  function makeField(cx, cz) {
    const { CW, CH, NZ } = G;
    f0c = (cx >> 1) - FB / 2; f0r = ((cz + NZ) >> 1) - FB / 2; field.fill(-1);
    const pc = (cx >> 1) - f0c, pr = ((cz + NZ) >> 1) - f0r; let h = 0, t = 0;
    field[pr * FB + pc] = 0; fq[t++] = pr * FB + pc;
    while (h < t) {
      const i = fq[h++], c = i % FB, r = (i / FB) | 0, d = field[i] + 1;
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        const cc = c + dc, rr = r + dr; if (cc < 0 || rr < 0 || cc >= FB || rr >= FB) continue;
        const j = rr * FB + cc, gc = cc + f0c, gr = rr + f0r;
        if (field[j] >= 0 || gc < 0 || gr < 0 || gc >= CW || gr >= CH || !G.passAt(gc, gr)) continue;
        if (dr && dc && (!G.passAt(gc - dc, gr) || !G.passAt(gc, gr - dr))) continue;
        field[j] = d; fq[t++] = j;
      }
    }
  }
  const cellOf = (x, z) => [(x >> 1) - f0c, ((z + G.NZ) >> 1) - f0r];
  const fAt = (c, r) => c < 0 || r < 0 || c >= FB || r >= FB ? -1 : field[r * FB + c];
  const cellXZ = (c, r) => [(c + f0c) * 2 + 1, (r + f0r) * 2 + 1 - G.NZ];
  function nextCell(c, r) {
    const own = fAt(c, r), k = own < 0 ? 3 : 1;
    let best = own < 0 ? 1e9 : own, bc = null;
    for (let dr = -k; dr <= k; dr++) for (let dc = -k; dc <= k; dc++) {
      const v = fAt(c + dc, r + dr); if (v < 0) continue;
      const s = v + (k > 1 ? Math.hypot(dr, dc) : 0); if (s < best) { best = s; bc = [c + dc, r + dr]; }
    }
    return bc;
  }
  function waypoint(e) {                 // furthest cell down the field that can be walked to in a straight line
    let [c, r] = cellOf(e.x, e.z), pick = null;
    for (let step = 0; step < 10; step++) {
      const n = nextCell(c, r); if (!n) break;
      [c, r] = n; const [x, z] = cellXZ(c, r);
      if (step === 0 || G.walkLine(e.x, e.z, x, z)) pick = [x, z]; else break;
    }
    return pick;
  }

  // ------------------------------------------------------------ state
  const lure = { on: false, t: 0, throws: 0, kills: 0, cd: 0, bait: null, site: null, mesh: null, spawnT: 0, spawned: 0 };
  let carry = null, site = null, shown = false, greeted = false;
  const throwing = { t: -1, flying: -1, from: new THREE.Vector3(), to: new THREE.Vector3() };
  const hudEl = document.createElement("div"); hudEl.className = "ssoup"; hudEl.hidden = true; G.el.appendChild(hudEl);
  if (!document.getElementById("soup-css")) {
    const st = document.createElement("style"); st.id = "soup-css";
    st.textContent = `.santa.shoot .ssoup{position:absolute;left:0;right:0;top:64px;display:flex;justify-content:center;gap:22px;font:12px/1 var(--px);color:#f0a030;text-shadow:2px 2px 0 #031f29}
.santa.shoot .ssoup i{font-style:normal;color:var(--cream)}.santa.shoot .ssoup .low{animation:sblink .5s steps(1) infinite;color:#ff6a3a}
.santa.shoot.touch .ssoup{top:44px;font-size:10px;gap:14px}`;
    document.head.appendChild(st);
  }
  function soupHud() {
    const s = Math.max(0, Math.ceil(lure.t));
    hudEl.innerHTML = `<span>SOUPE <i>${MAX_THROWS - lure.throws}</i> LOUCHES</span><span>EBOUILLANTES <i>${lure.kills}</i></span><span class="${s <= 8 ? "low" : ""}">0:${String(s).padStart(2, "0")}</span>`;
  }
  const say = t => G.pop(t, "kwak");
  const splashSnd = () => { G.noise(0.5, 1400, 160, 0.7, 0.55, "lowpass"); G.noise(0.9, 3000, 900, 0.5, 0.18, "highpass", 0, 0.12); };
  const whoosh = () => G.noise(0.35, 500, 1800, 0.8, 0.25, "bandpass");

  function startLure(b) {
    const s = site; lure.on = true; lure.t = LURE_S; lure.throws = 0; lure.kills = 0; lure.cd = 1.6; lure.bait = b; lure.site = s; lure.spawnT = 0.5; lure.spawned = 0;
    b.state = "circle"; b.m.visible = true; b.m.position.set(s.c[0], s.cy, s.c[1]); b.m.rotation.y = rnd(0, 6.283);
    makeField(s.c[0], s.c[1]);
    for (const e of G.enemies) if (Math.hypot(e.x - s.c[0], e.z - s.c[1]) < PULL_R) enlist(e);
    hudEl.hidden = false; soupHud(); G.sfx.wave();
    const past = s.era === "past";
    G.banner(past ? "A LA SOUPE, SAVOYARDS!" : "L'APPAT EST POSE!", past ? "LA MERE ROYAUME FAIT CHAUFFER LA MARMITE" : `${BAITS[b.kind].name} · ILS ARRIVENT TOUS · ECARTEZ-VOUS DU CERCLE!`, 3200, "rocket");
  }
  function enlist(e) {
    if (e.lure) return;
    const a = rnd(0, 6.283), r = rnd(0.9, R - 0.5);
    e.lure = true; e.patrol = 0; e.wp = null; e.trance = false; e.lwT = 0; e.lwp = null;
    e.lureAt = [lure.site.c[0] + Math.cos(a) * r, lure.site.c[1] + Math.sin(a) * r];
  }
  function endLure(why) {
    if (!lure.on) return;
    lure.on = false; hudEl.hidden = true;
    for (const e of G.enemies) if (e.lure) { e.lure = false; e.trance = false; e.wp = null; }
    const b = lure.bait; if (b) { b.state = "gone"; b.m.visible = false; b.back = BAIT_BACK; }
    const past = lure.site?.era === "past";
    if (why === "done") {
      const n = lure.kills; G.addScore(n * 2);
      G.banner(n ? "LA SOUPE EST SERVIE!" : "PERSONNE A TABLE...", n ? `${n} ${past ? "SAVOYARD" : "NAZI"}${n > 1 ? "S" : ""} EBOUILLANTE${n > 1 ? "S" : ""} · +${n * 200}` : "L'APPAT EST TREMPE DE SOUPE", 2800, n ? "boom" : "");
    }
    lure.bait = null;
  }

  function throwSoup() {
    const s = lure.site; if (!s.arms) return;
    throwing.t = 0; lure.cd = THROW_CD; lure.throws++; soupHud();
    if (Math.random() < 0.6) say(pick(LINES[s.era]));
  }
  function splash() {
    const s = lure.site, [cx, cz] = s.c;
    splashSnd(); G.flash(0xe07a24, 0.12);
    for (let k = 0; k < 110; k++) { const a = rnd(0, 6.283), v = rnd(1, 6); G.emit(cx + rnd(-1, 1), s.cy + 0.3, cz + rnd(-1, 1), Math.cos(a) * v, rnd(2, 6), Math.sin(a) * v, pick(SOUP), rnd(0.6, 1.4)); }
    for (let k = 0; k < 40; k++) G.emit(cx + rnd(-R, R), s.cy + rnd(0.2, 1.4), cz + rnd(-R, R), rnd(-0.3, 0.3), rnd(0.6, 1.4), rnd(-0.3, 0.3), 0xf4f1e8, rnd(1, 2.2), -0.4, false);   // steam
    let n = 0;
    for (const e of [...G.enemies]) if (Math.hypot(e.x - cx, e.z - cz) < R + 0.5) {
      const dx = e.x - cx, dz = e.z - cz, L = Math.hypot(dx, dz) || 1;
      G.damage(e, 999, dx / L * 3, dz / L * 3, 0); n++;
    }
    lure.kills += n;
    if (n >= 3) { G.banner("SOUPE POUR TOUT LE MONDE!", `${n} D'UN COUP · +${n * 300}`, 1800, "boom"); G.addScore(n * 3); }
    else if (n === 2) { G.pop("DOUBLE LOUCHE! +400", "big"); G.addScore(4); }
    if (Math.hypot(pl.x - cx, pl.z - cz) < R + 0.3) { G.hurt(10); say(pick(["AIE! C'EST BOUILLANT!", "PAS TOI, PETIT!", "POUSSE-TOI DE LA!"])); }
    soupHud();
  }

  // ------------------------------------------------------------ villains: how a lured one walks (called by shooter.js)
  // returns true and sets out to a unit direction, or false when it stands at its place round the bait
  function steer(e, dt, out) {
    if (!lure.on) { e.lure = false; return false; }
    const [tx, tz] = e.lureAt, dx = tx - e.x, dz = tz - e.z, d = Math.hypot(dx, dz);
    const inside = Math.hypot(e.x - lure.site.c[0], e.z - lure.site.c[1]) < R - 0.2;
    if (d < 0.5 || (inside && d < 1.5)) {
      if (!e.trance) { e.trance = true; if (Math.random() < 0.5) G.pop(pick(BAITS[lure.bait.kind].arrive), "small"); }
      return false;
    }
    e.trance = false;
    if ((e.lwT -= dt) <= 0) {
      e.lwT = 0.4;
      e.lwp = d < 24 && G.walkLine(e.x, e.z, tx, tz) ? [tx, tz] : waypoint(e);
    }
    if (e.stuck > 0.8 && !e.see) {       // blocked and nobody looking: hop to the next cell down the field
      const [c, r] = cellOf(e.x, e.z), n = nextCell(c, r);
      if (n) { const [x, z] = cellXZ(...n); if (G.free(x, z)) { e.x = x; e.z = z; e.stuck = 0; e.lwT = 0; } }
    }
    const w = e.lwp || [tx, tz], wx = w[0] - e.x, wz = w[1] - e.z, L = Math.hypot(wx, wz) || 1;
    out.x = wx / L; out.z = wz / L; return true;
  }
  const face = (e, moved, ox, oz) => moved > 1e-3 ? Math.atan2(e.x - ox, e.z - oz) : Math.atan2(lure.site.c[0] - e.x, lure.site.c[1] - e.z);

  // extra villains turn up from round the corner while the lure is on (placed on the field, 35-80 m off)
  function reinforce() {
    const want = G.touch ? 3 : 5;
    if (lure.spawned >= want) return;
    const e = G.spawn(); if (!e) return;
    const s = lure.site;
    for (let k = 0; k < 60; k++) {
      const a = rnd(0, 6.283), d = rnd(35, 80), x = s.c[0] + Math.cos(a) * d, z = s.c[1] + Math.sin(a) * d, [c, r] = cellOf(x, z);
      if (fAt(c, r) < 0 || !G.free(x, z) || !G.reachAt(x, z) || Math.hypot(x - pl.x, z - pl.z) < 30) continue;
      e.x = x; e.z = z; e.y = G.surfaceAt(x, z); break;
    }
    enlist(e); lure.spawned++;
  }

  // ------------------------------------------------------------ per frame
  const siteD = () => site ? Math.hypot(pl.x - site.c[0], pl.z - site.c[1]) : 1e9;
  function update(dt, now) {
    const era = G.past() ? "past" : "now";
    if (!site || site.era !== era) {
      if (lure.on) endLure("era");
      if (carry) { carry.state = "home"; carry.m.visible = true; carry = null; }
      if (site) site.root.visible = false;
      site = sites[era] ??= build(era);
      shown = false; greeted = false;
    }
    const show = siteD() < MAX_D;
    if (show !== shown) { shown = show; site.root.visible = show; }
    hand.visible = false;
    if (!show) { glob.visible = false; return; }
    const play = G.mode() === "play", [cx, cz] = site.c;
    if (!greeted && siteD() < 45 && play) {
      greeted = true;
      G.banner("LA MERE ROYAUME", site.era === "past" ? "PORTE DE LA MONNAIE · POSEZ UN APPAT DANS LE CERCLE" : "RUE DE LA MONNAIE · POSEZ UN APPAT DANS LE CERCLE", 3000, "rocket");
    }
    if (dt) {
      for (const b of site.baits) {
        if (b.state === "gone" && (b.back -= dt) <= 0 && Math.hypot(pl.x - b.home[0], pl.z - b.home[1]) > 14) {
          b.state = "home"; b.m.visible = true; b.m.position.set(b.home[0], G.groundAt(...b.home), b.home[1]);
        }
        if (b.state === "home" && !carry && play && Math.hypot(pl.x - b.home[0], pl.z - b.home[1]) < 1.4) {
          carry = b; b.state = "carried"; b.m.visible = false; hand.geometry = baitGeo[b.kind];
          G.tone(660, 0.07, 0.12, "square"); G.tone(880, 0.09, 0.12, "square", 0.07);
          G.banner(BAITS[b.kind].name, "AU CERCLE ROUGE ET JAUNE, SOUS LA FENETRE DE LA MERE ROYAUME", 2400);
        }
      }
      if (carry && play && siteD() < R) {
        if (lure.on) { if (Math.random() < dt) G.pop("ATTENDEZ, LA SOUPE CHAUFFE!", "small"); }
        else { const b = carry; carry = null; startLure(b); }
      }
      if (lure.on) {
        lure.t -= dt; lure.cd -= dt;
        if ((lure.spawnT -= dt) <= 0) { lure.spawnT = rnd(1.5, 3.5); reinforce(); }
        // newcomers within reach are drawn in too
        for (const e of G.enemies) if (!e.lure && Math.hypot(e.x - cx, e.z - cz) < PULL_R) enlist(e);
        const inside = G.enemies.filter(e => e.lure && Math.hypot(e.x - cx, e.z - cz) < R + 0.3).length;
        if (throwing.t < 0 && throwing.flying < 0 && lure.cd <= 0 && inside > 0 && lure.throws < MAX_THROWS) throwSoup();
        soupHud();
        if (throwing.t < 0 && throwing.flying < 0 && (lure.t <= 0 || lure.throws >= MAX_THROWS)) endLure("done");
      }
    }
    // her: a little sway; the throw tips the pot forward, the soup flies at the top of the swing
    if (site.mere) {
      site.mere.rotation.x = Math.sin(now / 700) * 0.04 + (throwing.t >= 0 ? 0.25 : 0);
      if (throwing.t >= 0) {
        throwing.t += dt || 0;
        const k = throwing.t / 0.55;
        site.arms.rotation.x = k < 1 ? -0.5 * Math.sin(k * Math.PI / 2) + 1.4 * Math.max(0, k - 0.6) / 0.4 : 0.9 * Math.max(0, 1 - (k - 1) * 2);
        if (k >= 0.8 && throwing.flying < 0) {
          site.arms.updateMatrixWorld(true);
          throwing.from.set(0, 0.35, 0.8).applyMatrix4(site.arms.matrixWorld);
          throwing.to.set(cx + rnd(-0.6, 0.6), site.cy + 0.2, cz + rnd(-0.6, 0.6)); throwing.flying = 0; whoosh();
        }
        if (k > 1.6) { throwing.t = -1; site.arms.rotation.x = 0; }
      } else site.arms.rotation.x = Math.sin(now / 500) * 0.05;
    }
    if (throwing.flying >= 0) {
      throwing.flying += dt || 0;
      const T = 0.85, k = Math.min(1, throwing.flying / T);
      glob.visible = true; glob.position.lerpVectors(throwing.from, throwing.to, k); glob.position.y += Math.sin(k * Math.PI) * 1.2;
      glob.rotation.set(k * 5, k * 3, 0); glob.scale.setScalar(0.8 + k * 0.7);
      if (Math.random() < 0.6) G.emit(glob.position.x, glob.position.y, glob.position.z, rnd(-0.5, 0.5), 0, rnd(-0.5, 0.5), pick(SOUP), 0.5);
      if (k >= 1) { glob.visible = false; throwing.flying = -1; if (lure.on) splash(); }
    }
    // the bait in the circle twitches, the circle sparkles while you carry one
    if (lure.on && lure.bait) lure.bait.m.rotation.y += (dt || 0) * (lure.bait.kind === "gramo" ? 2.5 : 0.3);
    if (lure.on && lure.bait?.kind === "gramo" && Math.random() < (dt || 0) * 3) G.emit(cx, site.cy + 1.1, cz, rnd(-0.4, 0.4), 1.2, rnd(-0.4, 0.4), 0x15181a, 1.2, -0.2, false);   // little notes
    if (carry && Math.random() < (dt || 0) * 10) { const a = rnd(0, 6.283); G.emit(cx + Math.cos(a) * R, site.cy + 0.1, cz + Math.sin(a) * R, 0, rnd(0.8, 1.8), 0, Math.random() < 0.5 ? C.red : C.yellow, 0.9, -0.5, false); }
    for (const b of site.baits) if (b.state === "home" && Math.random() < (dt || 0) * 1.5) G.emit(b.home[0] + rnd(-0.4, 0.4), b.m.position.y + rnd(0.3, 1.4), b.home[1] + rnd(-0.4, 0.4), 0, 0.7, 0, 0xfff2b0, 0.5, 0, false);
    hand.visible = !!carry && play;
    if (hand.visible) {
      const sc = carry.kind === "cutout" || carry.kind === "banner" ? 0.08 : 0.13;
      hand.scale.setScalar(sc);
      handOff.set(-0.26, -0.24 + Math.sin(now / 160) * 0.004 * (pl.moving || 0), -0.45).applyQuaternion(camera.quaternion).add(camera.position);
      hand.position.copy(handOff); hand.quaternion.copy(camera.quaternion); hand.rotateY(Math.PI + 0.5);
    }
  }

  return {
    update, steer, face,
    get active() { return lure.on; },
    lured: e => lure.on && e.lure,
    place: () => site ? { x: site.c[0], z: site.c[1] } : null,
    dots(dot) {
      if (!site) return;
      const d = siteD(), k = d > 180 ? 180 / d : 1;
      if (d < 600) dot(pl.x + (site.c[0] - pl.x) * k, pl.z + (site.c[1] - pl.z) * k, "#f0a030", d > 180 ? 4 : 5);
      if (d < 190) for (const b of site.baits) if (b.state === "home") dot(b.home[0], b.home[1], "#f0c030", 3);
    },
    reset() {
      endLure("reset"); carry = null; greeted = false; throwing.t = throwing.flying = -1; glob.visible = false;
      for (const s of Object.values(sites)) for (const b of s.baits) { b.state = "home"; b.m.visible = true; b.m.position.set(b.home[0], G.groundAt(...b.home), b.home[1]); }
    },
    debug: { lure, sites, site: () => site, carry: () => carry, startLure, endLure, throwSoup, field: () => field, waypoint,
      grab: (i = 0) => { const b = site.baits[i]; if (b) { carry = b; b.state = "carried"; b.m.visible = false; hand.geometry = baitGeo[b.kind]; } return !!b; },
      teleport: (where = "circle") => { const [x, z] = where === "circle" ? [site.c[0], site.c[1] + R + 4] : site.baits[where]?.home || site.c; G.place(x, z, 0); } },
    dispose() {
      for (const s of Object.values(sites)) scene.remove(s.root);
      scene.remove(glob); scene.remove(hand);
      for (const g of geos) g.dispose(); for (const t of texs) t.dispose(); for (const m of mats) m.dispose();
      hudEl.remove();
    },
  };
}
