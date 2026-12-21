// Artamis, in the street shooter (shooter.js): the Jonction block between the rue du Stand and the cemetery des Rois as it
// was before the écoquartier. Gas works 1844-1909, roads department, then the Services industriels (SIG) until 1996;
// from 1996 to 2008 Artamis, a self-run village of workshops, a theatre, concert halls and clubs in the old sheds, every
// wall painted. Cleaned up from 2008 (cyanide, hydrocarbons), the écoquartier stands there since 2018.
// A VHS tape on the pavement ("ARTAMIS 1996-2008 << REMBOBINER"): walk into it and a glitch cinematic rewinds the
// block to 2006 ("BACK TO THE GOOD OLD DAYS"); walk into it again to come back to today.
// - Footprints: SITG CAD_BATIMENT_HISTO, every outline valid on 1 Jan 2007 (entered on or before, struck off after).
//   The long building on the north edge (A383) is still there today and is not swapped.
// - Heights, roofs and colours: my reading of SWISSIMAGE 2006 (swisstopo journey through time) and photos of the site
//   (jjkphoto.ch). Which venue was in which hall is a best guess, the names are real.
// The swap: today's buildings of the block are taken out of the drawn city (view3d hideBlocks) and of the walk grid,
// and Artamis goes in (drawn here, cells stamped with their heights). New game / quit put today back.

const O = [2499000, 1117000];                  // footprints below are LV95 minus this, 0.1 m
const FOOT = {
  1409: [388.8,625.0,386.3,624.7,381.1,624.4,380.4,632.4,392.8,633.5,393.8,625.6],
  A341: [388.2,683.0,389.8,666.1,376.9,664.9,376.2,671.8,374.3,671.6,365.0,670.7,361.6,683.5,385.0,685.7],
  A343: [379.5,632.6,373.9,632.1,372.1,639.8,380.0,640.7,378.7,655.8,377.9,664.6,389.8,666.1,392.8,633.8],
  A358: [374.5,629.4,378.4,612.5,380.5,602.7,372.1,601.5,369.4,600.9,364.1,626.2,363.5,626.9,367.2,627.8],
  A359: [374.5,629.4,367.2,627.8,360.5,656.8,367.8,658.5,368.6,654.8,372.1,639.8,373.9,632.1],
  A360: [361.6,683.5,364.7,670.7,366.5,663.9,367.8,658.5,360.5,656.8,357.1,655.9,350.9,682.5],
  A371: [364.0,580.8,345.0,576.0,343.9,580.3,341.2,595.4,359.2,598.9,361.4,590.6],
  A373: [347.0,562.2,339.6,560.3,336.4,573.1,337.6,574.1,344.6,575.9],
  A373b: [367.3,567.9,369.9,557.8,350.9,552.9,348.4,562.6,347.0,562.2,344.6,575.9,364.0,580.8],
  A378: [371.1,499.0,340.2,498.7,340.1,506.7,361.2,506.9,363.6,510.1,370.3,511.9],
  A379: [354.7,506.8,348.9,506.8,348.8,509.7,354.6,509.8],
  A384: [281.3,636.1,282.6,628.9,286.2,629.6,290.5,605.5,271.8,602.1,266.3,633.5],
  A395: [363.6,510.1,361.2,506.9,354.7,506.8,354.6,510.2],
  A752: [315.1,590.3,316.2,584.5,302.5,581.9,301.4,587.7,276.7,582.9,274.2,595.8,319.8,604.7,322.3,591.7],
  A753: [340.0,595.1,332.2,593.6,329.7,606.5,339.0,608.3,341.2,595.4],
  A753b: [359.2,598.9,341.2,595.4,339.0,608.3,359.5,612.3,362.0,599.4],
  A774: [376.9,664.9,366.5,663.9,365.0,670.7,374.3,671.6,376.6,668.2],
  A775: [378.7,655.8,368.6,654.8,366.6,663.6,377.9,664.6],
  A811: [330.2,498.6,296.8,498.4,296.7,509.8,330.3,510.1],
  A820: [323.0,671.8,318.6,670.7,318.3,672.8,318.4,674.0,319.0,674.8,322.3,675.7],
  A821: [342.0,675.0,323.3,670.8,322.3,675.7,340.9,679.9],
  A823: [335.9,626.0,326.6,624.2,324.0,637.6,333.6,639.5],
  A823b: [356.5,630.1,335.9,626.0,333.6,639.5,353.8,643.4],
  A824: [325.7,551.1,289.8,545.0,286.7,562.9,322.5,569.0],
  A825: [296.8,498.4,266.2,498.1,266.1,509.6,296.7,509.8],
  A843: [341.5,583.7,334.2,582.3,332.0,593.3,339.4,594.7],
  A875: [330.0,525.9,294.1,519.7,291.4,535.0,327.3,541.2],
  A876: [374.7,561.5,371.6,561.3,371.3,566.5,374.3,566.7],
  A877: [374.1,569.8,367.3,567.9,361.4,590.6,370.1,592.8,372.6,593.1],
  A879: [345.5,666.9,347.0,659.4,321.9,654.4,320.5,662.0,330.8,664.0,330.4,665.8,334.9,666.7,335.3,664.9],
};
// today's buildings of the block: centroid inside this box (LV95), except the long one on the north edge (A383)
const SITE = { e0: 2499266, e1: 2499405, n0: 1117495, n1: 1117690 };
const KEEP = (e, n) => n > 1117636 && e < 2499312;
const TAPE_LV = [2499318, 1117489.5];          // on the pavement of the street along the south side
const SCISSORS_LV = [2499305, 1117618];         // the big white scissors painted in the yard (SWISSIMAGE 2006)

// wall colours
const W = { render: 0xb9b1a2, concrete: 0xa3a29b, metal: 0x8b949a, wood: 0x5d3e29, brick: 0x9a5840, black: 0x2b2a2d, cream: 0xd6ccb4, ochre: 0xc09a5a };
const R = { slate: 0x6f757b, grey: 0x868b8f, tile: 0x9a5434, brown: 0x6a4a34, blue: 0x3f78b2, tar: 0x77756f, green: 0x5f7d5a };
// eave / ridge above the ground (m), roof form, wall, roof, graffiti 0-1, floors (windows)
const LOOK = {
  A384: { e: 8.2, r: 11.8, roof: "hip", w: W.brick, rc: R.tile, g: 0.55, fl: 2, chim: 1 },
  A752: { e: 5.2, r: 7.4, roof: "gable", w: W.render, rc: R.slate, g: 1, fl: 1, sky: 1 },
  A824: { e: 6, r: 8.6, roof: "gable", w: W.metal, rc: R.grey, g: 1, fl: 1 },
  A875: { e: 6.5, r: 6.5, roof: "flat", w: W.concrete, rc: R.tar, g: 1, fl: 1, rail: 1 },
  A825: { e: 6, r: 6, roof: "flat", w: W.cream, rc: R.tar, g: 0.9, fl: 2 },
  A811: { e: 6, r: 6, roof: "flat", w: W.cream, rc: R.tar, g: 0.9, fl: 2 },
  A378: { e: 7, r: 7, roof: "flat", w: W.render, rc: R.tar, g: 0.8, fl: 2 },
  A379: { e: 3, r: 3, roof: "flat", w: W.metal, rc: R.grey, g: 1 },
  A395: { e: 3.2, r: 3.2, roof: "flat", w: W.metal, rc: R.grey, g: 1 },
  A823: { e: 4.6, r: 6.6, roof: "gable", w: W.render, rc: R.slate, g: 1, fl: 1 },
  A823b: { e: 4.6, r: 6.8, roof: "gable", w: W.render, rc: R.slate, g: 1, fl: 1 },
  A753: { e: 4.8, r: 6.8, roof: "gable", w: W.ochre, rc: R.slate, g: 1, fl: 1 },
  A753b: { e: 4.8, r: 7, roof: "gable", w: W.render, rc: R.slate, g: 1, fl: 1 },
  A843: { e: 5, r: 7, roof: "gable", w: W.metal, rc: R.grey, g: 1, fl: 1 },
  A371: { e: 8.6, r: 8.6, roof: "flat", w: W.cream, rc: R.tar, g: 0.85, fl: 2 },
  A373: { e: 5.5, r: 7.5, roof: "gable", w: W.render, rc: R.blue, g: 1, fl: 1 },
  A373b: { e: 5.8, r: 8, roof: "gable", w: W.render, rc: R.blue, g: 1, fl: 1 },
  A877: { e: 6, r: 6, roof: "flat", w: W.black, rc: R.tar, g: 0.7 },
  A876: { e: 3, r: 3, roof: "flat", w: W.metal, rc: R.grey, g: 1 },
  A358: { e: 6, r: 8.4, roof: "gable", w: W.metal, rc: R.grey, g: 1, fl: 1 },
  A359: { e: 6, r: 8.2, roof: "gable", w: W.wood, rc: R.brown, g: 0.8, fl: 1 },
  A360: { e: 6.5, r: 9, roof: "gable", w: W.render, rc: R.slate, g: 1, fl: 1 },
  A343: { e: 5, r: 5, roof: "flat", w: W.render, rc: R.grey, g: 1, fl: 1 },
  A341: { e: 8, r: 10.5, roof: "hip", w: W.cream, rc: R.slate, g: 0.6, fl: 2 },
  A774: { e: 4.5, r: 4.5, roof: "flat", w: W.metal, rc: R.grey, g: 1 },
  A775: { e: 5, r: 7, roof: "gable", w: W.ochre, rc: R.green, g: 0.9, fl: 1 },
  A879: { e: 5.8, r: 9.6, roof: "gable", w: W.wood, rc: R.brown, g: 0.6, fl: 1, stone: 1 },
  A821: { e: 3.6, r: 3.6, roof: "flat", w: W.render, rc: R.grey, g: 1 },
  A820: { e: 3.6, r: 3.6, roof: "flat", w: W.render, rc: R.grey, g: 1 },
  1409: { e: 4.2, r: 4.2, roof: "flat", w: W.concrete, rc: R.grey, g: 0.5 },
};
// the venues on their buildings (text, small line, style); "roof" stands on the ridge like the Galpon's letters
const VENUES = {
  A879: { t: "GALPON", s: "THEATRE", st: "roof" },
  A824: { t: "LE PIMENT ROUGE", s: "CONCERTS", st: "piment" },
  A371: { t: "L'ETAGE", s: "SALLE DE CONCERT · 1ER", st: "etage" },
  A877: { t: "K-BAR", s: "ELECTRO · TOUTE LA NUIT", st: "neon" },
  A875: { t: "LE SHARK", s: "SALLE · TERRASSE · DRIVE-IN", st: "shark" },
  A358: { t: "KINETIK", s: "CINE-CLUB", st: "cine" },
  A775: { t: "STARGAZER", s: "GALERIE", st: "star" },
  A384: { t: "CYBER-T", s: "1ER CYBERCAFE DE GENEVE", st: "cyber" },
  A811: { t: "PULP 68", s: "SKATESHOP · MUSEE", st: "pulp" },
  A752: { t: "ATELIERS", s: "METAL · BOIS · KRICK CYCLOMESSAGERIES", st: "atelier" },
  A341: { t: "ARTAMIS", s: "1996-2008", st: "big" },
  A823b: { t: "LAFOSSE", s: "EXPOS", st: "atelier" },
};
const WORDS = ["ARTAMIS", "SQUAT", "LIBRE", "GVA", "ZAP", "KRICK", "1996", "NO SIG", "AXE", "PULP", "RESISTE", "OUAIS", "JONCTION", "K-BAR",
  "RAVE", "FUNK", "KAOS", "DUB", "TECHNO", "ANTIFA", "FREE", "ZOO", "SMILE", "LOVE", "PUNK", "GAZ", "ZONE", "1844", "LUNA", "BOOM"];
const TAGS = ["seb", "kroz", "zek", "miss red", "frogo", "leo", "dr. b", "joe", "oncle ben", "kat", "spray", "rio", "noz", "tik", "max"];
const CINE = 3.6, SWAP = 1.55;                 // s: the whole glitch, the moment the block changes

export function makeArtamis(G) {
  const { THREE, scene, rnd, clamp, pl } = G;
  const X = G.X;
  const geos = [], mats = [];
  const keep = (g, m) => { if (g) geos.push(g); if (m) mats.push(m); };
  const [ox, oz] = G.lv(0, 0); const toLV = (x, z) => [x - ox, oz - z];   // scene -> LV95
  const S = (e, n) => G.lv(e, n);

  // ------------------------------------------------------------ footprints in scene coordinates
  const B = Object.entries(FOOT).map(([id, f]) => {
    let p = []; for (let k = 0; k < f.length; k += 2) p.push(S(O[0] + f[k], O[1] + f[k + 1]));
    let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; }
    if (a < 0) p = p.reverse();                 // counter-clockwise in (x, z): outward normal of a->c is (dz, -dx)
    const L = LOOK[id] || { e: 5, r: 5, roof: "flat", w: W.render, rc: R.grey, g: 1 };
    const gs = p.map(([x, z]) => G.groundAt(x, z));
    return { id, p, L, y0: gs.reduce((s, v) => s + v, 0) / gs.length, venue: VENUES[id] };
  });
  const inside = (p, x, z) => {
    let s = false;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) s = !s;
    return s;
  };
  const inAny = (x, z, pad = 0) => B.some(b => inside(b.p, x, z) || (pad > 0 && [[pad, 0], [-pad, 0], [0, pad], [0, -pad]].some(([u, v]) => inside(b.p, x + u, z + v))));
  const [sx0, sz1] = S(SITE.e0, SITE.n0), [sx1, sz0] = S(SITE.e1, SITE.n1);
  const inSite = (x, z) => x > sx0 && x < sx1 && z > sz0 && z < sz1;
  // today's buildings that go: centroid in the block's box, not the long one on the north edge
  const isToday = b => {
    const o = b[2][0]; let x = 0, z = 0; for (let k = 0; k < o.length; k += 2) { x += o[k]; z += o[k + 1]; }
    x /= o.length / 2; z /= o.length / 2; const [e, n] = toLV(x, z);
    return e > SITE.e0 && e < SITE.e1 && n > SITE.n0 && n < SITE.n1 && !KEEP(e, n);
  };
  const todays = (G.blocks || []).filter(isToday);

  // ------------------------------------------------------------ graffiti: one 64 x 8 m atlas, wrapped along the walls
  const PX = 64, AW = 64 * PX, AH = 8 * PX;          // 64 x 8 m
  const atlas = (() => {
    const cv = document.createElement("canvas"); cv.width = AW; cv.height = AH; const g = cv.getContext("2d");
    const pick = a => a[(Math.random() * a.length) | 0];
    const COLS = ["#e8322a", "#f2c418", "#3fb0e0", "#58c04a", "#f06aa8", "#ff8a1a", "#8a5ad8", "#ffffff", "#1ec8b0", "#d8f040"];
    const yOf = m => AH - m * PX;                // metres above the ground -> canvas y
    // grime along the foot of the walls
    const gr = g.createLinearGradient(0, yOf(1.2), 0, AH); gr.addColorStop(0, "rgba(30,26,22,0)"); gr.addColorStop(1, "rgba(30,26,22,0.35)");
    g.fillStyle = gr; g.fillRect(0, yOf(1.2), AW, 1.2 * PX);
    function piece(word, x, yb, h, bubble) {
      g.save(); g.translate(x, yb); g.rotate(rnd(-0.07, 0.07));
      g.font = `900 ${h}px "Arial Black", "Impact", "Helvetica Neue", sans-serif`; g.lineJoin = "round"; g.textBaseline = "alphabetic";
      const c1 = pick(COLS), c2 = pick(COLS), out = Math.random() < 0.5 ? "#ffffff" : pick(["#f2c418", "#1a1a1a", "#3fb0e0"]);
      g.fillStyle = "#121212"; for (let k = 1; k <= 5; k++) g.fillText(word, k * h * 0.025, k * h * 0.025);   // 3D block
      g.strokeStyle = "#121212"; g.lineWidth = h * (bubble ? 0.4 : 0.24); g.strokeText(word, 0, 0);
      g.strokeStyle = out; g.lineWidth = h * (bubble ? 0.28 : 0.13); g.strokeText(word, 0, 0);
      if (bubble) { g.strokeStyle = c1; g.lineWidth = h * 0.16; g.strokeText(word, 0, 0); }
      const w = g.measureText(word).width, f = g.createLinearGradient(0, -h * 0.8, 0, 0); f.addColorStop(0, c1); f.addColorStop(1, c2);
      g.fillStyle = f; g.fillText(word, 0, 0);
      g.fillStyle = "rgba(255,255,255,0.85)";                                     // shines
      for (let k = 0; k < word.length; k++) { const sx = (k + 0.25) * w / word.length; g.fillRect(sx, -h * 0.6, h * 0.06, h * 0.12); }
      g.fillStyle = c2;                                                          // drips
      for (let k = 0; k < 3 + word.length; k++) { const dx = rnd(0, w), L = rnd(h * 0.1, h * 0.6); g.fillRect(dx, -h * 0.05, h * 0.03, L); g.beginPath(); g.arc(dx + h * 0.015, L - h * 0.05, h * 0.03, 0, 7); g.fill(); }
      g.restore();
      return w;
    }
    function tag(x, y, h) {
      g.save(); g.translate(x, y); g.rotate(rnd(-0.25, 0.1));
      g.font = `italic 700 ${h}px "Brush Script MT", "Segoe Script", "Comic Sans MS", cursive`;
      g.strokeStyle = pick(["#111", "#111", "#c0c4c8", "#e8322a", "#3fb0e0", "#f2c418"]); g.lineWidth = Math.max(2, h * 0.07); g.lineJoin = "round";
      g.strokeText(pick(TAGS), 0, 0);
      g.beginPath(); g.moveTo(-h * 0.2, h * 0.15); g.bezierCurveTo(h, h * 0.4, h * 2, -h * 0.2, h * 2.8, h * 0.2); g.stroke();   // the underline
      g.restore();
    }
    function face(x, y, s) {                       // a cartoon head, big eyes (like the characters on the sheds)
      const skin = pick(["#3fb0e0", "#f2c418", "#f6d0b0", "#58c04a", "#f06aa8"]);
      g.save(); g.translate(x, y); g.lineWidth = s * 0.06; g.strokeStyle = "#111";
      g.fillStyle = skin; g.beginPath(); g.ellipse(0, 0, s * 0.5, s * 0.58, 0, 0, 7); g.fill(); g.stroke();
      g.fillStyle = pick(["#e8322a", "#111", "#ffffff", "#8a5ad8"]); g.beginPath(); g.ellipse(0, -s * 0.5, s * 0.55, s * 0.22, 0, Math.PI, 0); g.fill(); g.stroke();   // cap
      for (const sx of [-1, 1]) { g.fillStyle = "#fff"; g.beginPath(); g.ellipse(sx * s * 0.18, -s * 0.08, s * 0.15, s * 0.2, 0, 0, 7); g.fill(); g.stroke(); g.fillStyle = "#111"; g.beginPath(); g.arc(sx * s * 0.15, -s * 0.04, s * 0.06, 0, 7); g.fill(); }
      g.beginPath(); g.arc(0, s * 0.16, s * 0.22, 0.2, Math.PI - 0.2); g.stroke();
      g.restore();
    }
    function poster(x, y) {
      const w = rnd(0.45, 0.7) * PX, h = w * 1.4;
      g.save(); g.translate(x, y); g.rotate(rnd(-0.06, 0.06));
      g.fillStyle = pick(["#efe8d6", "#f2c418", "#f06aa8", "#e8e8e8", "#9fd0e8"]); g.fillRect(0, 0, w, h);
      g.fillStyle = pick(["#e8322a", "#111", "#3a3a8a"]); g.font = `900 ${w * 0.22}px "Arial Black", sans-serif`;
      g.fillText(pick(["CONCERT", "SOIREE", "LIVE", "EXPO", "THEATRE", "DUB", "PUNK"]), w * 0.06, h * 0.24, w * 0.88);
      g.fillStyle = "rgba(20,20,20,0.75)"; for (let k = 0; k < 5; k++) g.fillRect(w * 0.08, h * (0.36 + k * 0.1), w * rnd(0.5, 0.84), h * 0.04);
      g.restore();
    }
    // the bottom 3 m: wall to wall pieces, throw-ups and characters
    for (let x = -60; x < AW; ) {
      const r = Math.random();
      if (r < 0.15) { face(x + 50, yOf(rnd(1.3, 1.9)), rnd(1.1, 1.6) * PX); x += 1.5 * PX; continue; }
      const h = rnd(0.75, 1.5) * PX, w = piece(pick(WORDS), x, yOf(rnd(0.35, 2.6 - h / PX * 0.2)), h, r < 0.45);
      x += w + rnd(0.1, 0.8) * PX;
    }
    for (let k = 0; k < 140; k++) tag(rnd(0, AW), yOf(rnd(0.4, 3.2)), rnd(0.25, 0.55) * PX);
    for (let k = 0; k < 50; k++) poster(rnd(0, AW), yOf(rnd(1.6, 2.4)));
    // higher up: fewer, bigger pieces (rooftop spots) and tags reached from ladders
    for (let k = 0; k < 18; k++) piece(pick(WORDS), rnd(0, AW - 300), yOf(rnd(4, 6.8)), rnd(0.9, 1.6) * PX, Math.random() < 0.5);
    for (let k = 0; k < 60; k++) tag(rnd(0, AW), yOf(rnd(3.3, 7.5)), rnd(0.25, 0.5) * PX);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = THREE.RepeatWrapping; tex.anisotropy = 4;
    mats.push(tex); return tex;
  })();

  // walls: toon with the vertex colour, the graffiti atlas laid over it by its alpha times `graf` (per building)
  const wallMat = new THREE.MeshToonMaterial({ vertexColors: true, map: atlas, gradientMap: X.ramp, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  wallMat.onBeforeCompile = sh => {
    sh.vertexShader = "attribute float graf;\nvarying float vGraf;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvGraf = graf;");
    sh.fragmentShader = "varying float vGraf;\n" + sh.fragmentShader.replace("#include <map_fragment>", "")
      .replace("#include <color_fragment>", "#include <color_fragment>\n{ vec4 grf = texture2D( map, vMapUv ); diffuseColor.rgb = mix( diffuseColor.rgb, grf.rgb, grf.a * vGraf ); }");
  };
  const plainMat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: X.ramp, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  mats.push(wallMat, plainMat);

  // ------------------------------------------------------------ the buildings
  const group = new THREE.Group(); group.visible = false; scene.add(group);
  const WP = [], WN = [], WC = [], WU = [], WG = [];          // walls (textured)
  const RP = [], RC = [];                                      // roofs, doors, windows, props (vertex colours)
  const c3 = new THREE.Color();
  const tri = (a, b, c, col) => { c3.set(col); for (const v of [a, b, c]) { RP.push(...v); RC.push(c3.r, c3.g, c3.b); } };
  const quad = (a, b, c, d, col) => { tri(a, b, c, col); tri(a, c, d, col); };
  // a flat rectangle on a wall: from (x0,z0) to (x1,z1) along it, y0..y1 high, `off` m out along the normal n
  function patch(x0, z0, x1, z1, n, y0, y1, off, col) {
    const ox = n[0] * off, oz = n[1] * off;
    quad([x0 + ox, y0, z0 + oz], [x1 + ox, y0, z1 + oz], [x1 + ox, y1, z1 + oz], [x0 + ox, y1, z0 + oz], col);
  }
  // a box in a local frame (origin x,z, axis u = (ux, uz), y up) from [a0,y0,b0] to [a1,y1,b1] (a along u, b along the normal)
  function box(x, z, ux, uz, y, a0, y0, b0, a1, y1, b1, col, top) {
    const P = (a, yy, b) => [x + ux * a - uz * b, y + yy, z + uz * a + ux * b];
    const p = [P(a0, y0, b0), P(a1, y0, b0), P(a1, y0, b1), P(a0, y0, b1), P(a0, y1, b0), P(a1, y1, b0), P(a1, y1, b1), P(a0, y1, b1)];
    quad(p[4], p[5], p[6], p[7], top ?? col); quad(p[0], p[1], p[5], p[4], col); quad(p[1], p[2], p[6], p[5], col);
    quad(p[2], p[3], p[7], p[6], col); quad(p[3], p[0], p[4], p[7], col);
  }

  // oriented bounding box (smallest area over the edge directions), u the long axis
  function obb(p) {
    let best = null;
    for (let i = 0; i < p.length; i++) {
      const q = p[(i + 1) % p.length], L = Math.hypot(q[0] - p[i][0], q[1] - p[i][1]); if (L < 0.5) continue;
      const ux = (q[0] - p[i][0]) / L, uz = (q[1] - p[i][1]) / L;
      let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
      for (const [x, z] of p) { const a = x * ux + z * uz, b = -x * uz + z * ux; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
      const ar = (a1 - a0) * (b1 - b0);
      if (!best || ar < best.ar) best = { ar, ux, uz, a0, a1, b0, b1 };
    }
    let { ux, uz, a0, a1, b0, b1 } = best;
    if (a1 - a0 < b1 - b0) { [ux, uz] = [-uz, ux]; [a0, a1, b0, b1] = [b0, b1, -a1, -a0]; }
    const ca = (a0 + a1) / 2, cb = (b0 + b1) / 2;
    return { ux, uz, cx: ca * ux - cb * uz, cz: ca * uz + cb * ux, a: (a1 - a0) / 2, b: (b1 - b0) / 2 };
  }
  // roof = eave + k * min(f_i): f_i = distance to a side of the box (linear: [A, B, C] -> A x + B z + C)
  function roofPlanes(o, form) {
    const side = (nx, nz, h) => [-nx, -nz, nx * o.cx + nz * o.cz + h];   // distance inside from the side whose outward normal is n
    const U = [o.ux, o.uz], V = [-o.uz, o.ux];
    if (form === "gable") return [side(V[0], V[1], o.b), side(-V[0], -V[1], o.b)];
    if (form === "hip") return [side(V[0], V[1], o.b), side(-V[0], -V[1], o.b), side(U[0], U[1], o.a), side(-U[0], -U[1], o.a)];
    return [];
  }
  const ev = (f, x, z) => f[0] * x + f[1] * z + f[2];
  function clipHalf(poly, g) {               // keep g(x,z) <= 0 (Sutherland-Hodgman)
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length], ga = ev(g, ...a), gb = ev(g, ...b);
      if (ga <= 0) out.push(a);
      if ((ga <= 0) !== (gb <= 0)) { const t = ga / (ga - gb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
    }
    return out;
  }
  function triPoly(poly, hy, col) {          // flat-ish polygon -> triangles (heights hy(x,z)), facing up
    const pts = poly.filter((v, i) => Math.hypot(v[0] - poly[(i + 1) % poly.length][0], v[1] - poly[(i + 1) % poly.length][1]) > 0.02);
    if (pts.length < 3) return;
    const v2 = pts.map(([x, z]) => new THREE.Vector2(x, z));
    if (THREE.ShapeUtils.isClockWise(v2)) v2.reverse();
    for (const f of THREE.ShapeUtils.triangulateShape(v2, [])) {
      const [a, b, c] = [f[0], f[2], f[1]].map(i => [v2[i].x, hy(v2[i].x, v2[i].y), v2[i].y]);
      tri(a, b, c, col);
    }
  }

  let sPerim = 0;
  const signs = [];                          // [building, edge, venue]
  const solids = [];                         // [rings (scene, flat), height] for the walk grid
  for (const bd of B) {
    const { p, L } = bd, y0 = bd.y0, o = obb(p);
    const pl_ = roofPlanes(o, L.roof), k = pl_.length ? (L.r - L.e) / o.b : 0;
    const hAt = (x, z) => { let m = Infinity; for (const f of pl_) m = Math.min(m, ev(f, x, z)); return y0 + L.e + (pl_.length ? k * Math.max(0, m) : 0); };
    // roof: one planar piece per plane, or the flat polygon (with a low parapet look: tar)
    const rc = new THREE.Color(L.rc);
    if (!pl_.length) triPoly(p, () => y0 + L.e, L.rc);
    else pl_.forEach((f, i) => {
      let poly = p.slice();
      for (let j = 0; j < pl_.length; j++) if (j !== i) poly = clipHalf(poly, [f[0] - pl_[j][0], f[1] - pl_[j][1], f[2] - pl_[j][2]]);
      triPoly(poly, (x, z) => y0 + L.e + k * Math.max(0, ev(f, x, z)), rc.clone().offsetHSL(0, 0, (i % 2 ? -0.04 : 0.03)).getHex());
    });
    // walls, split where the roof line bends; uv in metres along the perimeter
    const wc = new THREE.Color(L.w);
    let s = rnd(0, 64);
    for (let i = 0; i < p.length; i++) {
      const a = p[i], c = p[(i + 1) % p.length], len = Math.hypot(c[0] - a[0], c[1] - a[1]); if (len < 0.05) continue;
      const n = [(c[1] - a[1]) / len, -(c[0] - a[0]) / len];
      const ts = [0, 1];
      for (let q = 0; q < pl_.length; q++) for (let r = q + 1; r < pl_.length; r++) {
        const fa = ev(pl_[q], ...a) - ev(pl_[r], ...a), fc = ev(pl_[q], ...c) - ev(pl_[r], ...c);
        if ((fa > 0) !== (fc > 0)) ts.push(fa / (fa - fc));
      }
      ts.sort((u, v) => u - v);
      for (let j = 0; j + 1 < ts.length; j++) {
        const t0 = ts[j], t1 = ts[j + 1]; if (t1 - t0 < 1e-4) continue;
        const x0 = a[0] + (c[0] - a[0]) * t0, z0 = a[1] + (c[1] - a[1]) * t0, x1 = a[0] + (c[0] - a[0]) * t1, z1 = a[1] + (c[1] - a[1]) * t1;
        const h0 = hAt(x0, z0), h1 = hAt(x1, z1), b0 = y0 - 1.5, u0 = (s + len * t0) / 64, u1 = (s + len * t1) / 64;
        const V = [[x0, b0, z0, u0, -1.5], [x1, b0, z1, u1, -1.5], [x1, h1, z1, u1, h1 - y0], [x0, h0, z0, u0, h0 - y0]];
        for (const q of [0, 1, 2, 0, 2, 3]) { const v = V[q]; WP.push(v[0], v[1], v[2]); WN.push(n[0], 0, n[1]); WC.push(wc.r, wc.g, wc.b); WU.push(v[3], v[4] / 8); WG.push(L.g); }
      }
      s += len;
      edgeOpenings(bd, a, c, n, len, hAt);
    }
    sPerim += s;
    if (L.chim) {                            // a brick chimney through the roof
      const x = o.cx + o.ux * o.a * 0.4, z = o.cz + o.uz * o.a * 0.4;
      box(x, z, o.ux, o.uz, 0, -0.4, y0 + L.e, -0.4, 0.4, y0 + L.r + 1.6, 0.4, 0x8a4a34, 0x3a2a22);
    }
    if (L.sky) for (let q = -3; q <= 3; q++) {   // skylights on the hall, both slopes
      for (const sd of [-1, 1]) {
        const a0 = q * o.a / 4 - 1.2, a1 = q * o.a / 4 + 1.2, b0 = sd * o.b * 0.25, b1 = sd * o.b * 0.7;
        const P = (aa, bb) => { const x = o.cx + o.ux * aa - o.uz * bb, z = o.cz + o.uz * aa + o.ux * bb; return [x, hAt(x, z) + 0.06, z]; };
        const c0 = P(a0, b0), c1 = P(a1, b1);
        if (inside(p, c0[0], c0[2]) && inside(p, c1[0], c1[2])) quad(P(a0, b0), P(a1, b0), P(a1, b1), P(a0, b1), 0xbcd8e0);
      }
    }
    if (L.rail) for (let i = 0; i < p.length; i++) {   // the Shark's roof terrace: a railing all round
      const a = p[i], c = p[(i + 1) % p.length], len = Math.hypot(c[0] - a[0], c[1] - a[1]); if (len < 0.5) continue;
      const ux = (c[0] - a[0]) / len, uz = (c[1] - a[1]) / len, y = y0 + L.e;
      box(a[0], a[1], ux, uz, y, 0, 0.95, -0.25, len, 1.05, -0.17, 0xd8321e);
      for (let t = 0; t <= len; t += 1.6) box(a[0], a[1], ux, uz, y, t - 0.03, 0, -0.24, t + 0.03, 1, -0.18, 0x2a2a2c);
    }
    solids.push([p, Math.round(clamp((L.e + L.r) / 2, 1, 180))]);
    if (bd.venue) signs.push(bd);
  }

  // doors and windows along one wall
  function edgeOpenings(bd, a, c, n, len, hAt) {
    const L = bd.L, y0 = bd.y0; if (len < 2.6) return;
    const at = t => [a[0] + (c[0] - a[0]) * t / len, a[1] + (c[1] - a[1]) * t / len];
    const win = (t0, t1, ya, yb) => { const [x0, z0] = at(t0), [x1, z1] = at(t1); patch(x0, z0, x1, z1, n, ya, yb, 0.035, 0xd8d4c8); const [x2, z2] = at(t0 + 0.09), [x3, z3] = at(t1 - 0.09); patch(x2, z2, x3, z3, n, ya + 0.09, yb - 0.09, 0.05, 0x3d5564); };
    const floors = L.fl || 0, top = Math.min(hAt(...a), hAt(...c)) - y0;
    if (floors >= 2) {
      for (let f = 0; f < floors; f++) {
        const ya = y0 + 0.9 + f * 3.4, yb = ya + 1.6; if (yb - y0 > top - 0.4) break;
        for (let t = 1.2; t + 1.4 < len - 0.8; t += 3) win(t, t + 1.4, ya, yb);
      }
    } else if (floors === 1) {
      for (let t = 1.5; t + 2 < len - 1; t += 4.2) if (top > 4.4) win(t, t + 2, y0 + 3.1, y0 + Math.min(4.3, top - 0.3));
    }
    // a big sliding door on long walls of the halls, a man-door elsewhere
    const mid = len / 2;
    if (len > 9 && floors <= 1 && top > 4) {
      const [x0, z0] = at(mid - 1.8), [x1, z1] = at(mid + 1.8);
      patch(x0, z0, x1, z1, n, y0 - 0.2, y0 + 3.6, 0.04, 0x55606a);
      for (let q = 1; q < 6; q++) { const [xa, za] = at(mid - 1.8 + q * 0.6), [xb, zb] = at(mid - 1.8 + q * 0.6 + 0.05); patch(xa, za, xb, zb, n, y0, y0 + 3.6, 0.05, 0x3a434c); }
    } else if (len > 4) {
      const t = len > 7 ? len * 0.25 : mid, [x0, z0] = at(t - 0.5), [x1, z1] = at(t + 0.5);
      patch(x0, z0, x1, z1, n, y0 - 0.2, y0 + 2.15, 0.04, [0x6b3a24, 0x2f5a7a, 0xb8202a, 0x3a3a3c][(Math.random() * 4) | 0]);
    }
  }

  // the venues' signs: a canvas each, on the wall that faces the most open ground
  function signCanvas(v) {
    const cv = document.createElement("canvas"); cv.width = 1024; cv.height = 256; const g = cv.getContext("2d");
    const F = (w, px) => `${w} ${px}px "Arial Black", "Impact", sans-serif`;
    g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round";
    const big = (text, y, px, fill, stroke, sw, cx = 512, mw = 980) => { g.font = F(900, px); while (g.measureText(text).width > mw && px > 20) { px -= 4; g.font = F(900, px); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = sw; g.strokeText(text, cx, y); } g.fillStyle = fill; g.fillText(text, cx, y); };
    const small = (text, y, px, fill) => { g.font = F(700, px); g.fillStyle = fill; g.fillText(text, 512, y, 980); };
    const board = (bg, edge) => { g.fillStyle = edge; g.fillRect(0, 0, 1024, 256); g.fillStyle = bg; g.fillRect(12, 12, 1000, 232); };
    switch (v.st) {
      case "roof": big(v.t, 128, 200, "#d8201e", "#f4efe2", 22); break;
      case "piment": board("#c81e1e", "#f2c418"); big(v.t, 108, 110, "#f2c418", "#5a0a0a", 14, 480, 860); small(v.s, 200, 40, "#fff");
        g.fillStyle = "#2a8a2a"; g.fillRect(950, 46, 16, 24); g.fillStyle = "#ff5a2a"; g.beginPath(); g.ellipse(960, 126, 22, 56, -0.4, 0, 7); g.fill(); break;
      case "etage": board("#141414", "#d8321e"); big(v.t, 110, 140, "#ffffff"); small(v.s, 205, 38, "#d8321e"); break;
      case "neon": g.fillStyle = "rgba(10,6,16,0.92)"; g.fillRect(0, 0, 1024, 256);
        g.shadowColor = "#ff2fd0"; g.shadowBlur = 40; big(v.t, 110, 150, "#ffb8f4", "#ff2fd0", 10); g.shadowColor = "#3ff0ff"; small(v.s, 210, 36, "#9ff8ff"); g.shadowBlur = 0; break;
      case "shark": board("#1e5aa8", "#e8eef2"); big(v.t, 108, 120, "#ffffff", "#0a2a5a", 12); small(v.s, 205, 36, "#bfe0ff");
        g.fillStyle = "#cfd8e0"; g.beginPath(); g.moveTo(60, 170); g.lineTo(150, 40); g.lineTo(190, 170); g.closePath(); g.fill(); break;
      case "cine": board("#1a1a1a", "#e8e2d0"); for (let x = 24; x < 1000; x += 46) { g.fillStyle = "#e8e2d0"; g.fillRect(x, 22, 24, 18); g.fillRect(x, 216, 24, 18); }
        big(v.t, 120, 120, "#f2c418"); small(v.s, 185, 34, "#e8e2d0"); break;
      case "star": board("#20184a", "#f2c418"); big("★ " + v.t + " ★", 110, 110, "#f2c418"); small(v.s, 205, 38, "#fff"); break;
      case "cyber": board("#0a140a", "#3fe05a"); g.font = '700 120px "Courier New", monospace'; g.fillStyle = "#3fe05a"; g.fillText("@ " + v.t, 512, 108); small(v.s, 205, 36, "#a8f0b0"); break;
      case "pulp": board("#f2c418", "#141414"); big(v.t, 110, 140, "#141414"); small(v.s, 205, 36, "#b8202a"); break;
      case "big": big(v.t, 120, 190, "#f2c418", "#141414", 26); break;
      default: board("#e8e2d0", "#3a3a3c"); big(v.t, 105, 100, "#2a2a2c"); small(v.s, 200, 30, "#6a3a24");
    }
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; mats.push(tex);
    return tex;
  }
  const signMeshes = [];
  const stairs = [];
  for (const bd of signs) {
    const v = bd.venue, p = bd.p, L = bd.L;
    // the wall whose outside is most open (probe 3-12 m out), longer is better
    let best = null;
    for (let i = 0; i < p.length; i++) {
      const a = p[i], c = p[(i + 1) % p.length], len = Math.hypot(c[0] - a[0], c[1] - a[1]); if (len < 5) continue;
      const n = [(c[1] - a[1]) / len, -(c[0] - a[0]) / len], mx = (a[0] + c[0]) / 2, mz = (a[1] + c[1]) / 2;
      let open = 0; for (const d of [3, 6, 9, 12]) if (!inAny(mx + n[0] * d, mz + n[1] * d)) open++;
      const sc = open * 10 + Math.min(len, 30) + (v.st === "big" && n[1] < -0.5 ? 50 : 0);   // ARTAMIS faces the quai (north)
      if (!best || sc > best.sc) best = { sc, a, c, len, n, mx, mz };
    }
    if (!best) continue;
    const { a, c, len, n } = best, ux = (c[0] - a[0]) / len, uz = (c[1] - a[1]) / len;
    const roofSign = v.st === "roof";
    const w = roofSign ? Math.min(len * 0.8, 14) : v.st === "big" ? Math.min(len * 0.85, 18) : Math.min(len * 0.7, v.st === "neon" ? 6 : 8.5), h = w / 4;
    const tex = signCanvas(v);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.05, side: roofSign ? THREE.DoubleSide : THREE.FrontSide }));
    keep(m.geometry, m.material);
    if (roofSign) {                          // letters standing on the ridge, read from the street (along the long side)
      const o = obb(p);
      m.position.set(o.cx, bd.y0 + L.r + h / 2 - 0.1, o.cz); m.rotation.y = Math.atan2(-o.uz, o.ux) ;
    } else {
      const y = v.st === "big" ? bd.y0 + L.e - h / 2 - 0.4 : v.st === "etage" ? bd.y0 + 6.2 : bd.y0 + Math.min(L.e - h / 2 - 0.2, 3.9 + h / 2);
      const t = v.st === "etage" ? len * 0.62 : len / 2;
      m.position.set(a[0] + ux * t + n[0] * 0.09, y, a[1] + uz * t + n[1] * 0.09); m.rotation.y = Math.atan2(n[0], n[1]);
    }
    group.add(m); signMeshes.push(m);
    if (v.st === "etage") stairs.push({ a, ux, uz, n, len, y0: bd.y0 });
  }
  // L'Étage: the red outside stair up to the first floor (photo "escalier de l'étage")
  for (const s of stairs) {
    const t0 = s.len * 0.18, run = 6.4, rise = 4.2, steps = 16, w = 1.3;
    const bx = s.a[0] + s.ux * t0 + s.n[0] * 0.05, bz = s.a[1] + s.uz * t0 + s.n[1] * 0.05;
    for (let q = 0; q < steps; q++) box(bx, bz, s.ux, s.uz, s.y0, q * run / steps, (q + 1) * rise / steps - 0.06, -w, (q + 1) * run / steps + 0.05, (q + 1) * rise / steps, 0, 0xb8202a);
    box(bx, bz, s.ux, s.uz, s.y0, run, rise - 0.12, -w, run + 2.2, rise, 0, 0xb8202a);                          // landing
    for (const b of [-w, -0.05]) { box(bx, bz, s.ux, s.uz, s.y0, 0, 0, b - 0.04, 0.08, 1, b + 0.04, 0xc8282a);
      for (let q = 0; q <= 8; q++) box(bx, bz, s.ux, s.uz, s.y0, q * run / 8 - 0.03, q * rise / 8, b - 0.03, q * run / 8 + 0.03, q * rise / 8 + 1, b + 0.03, 0xc8282a); }
    box(bx, bz, s.ux, s.uz, s.y0, run + 2.25, rise, -0.05, run + 3.3, rise + 2.1, 0.03, 0x2a2a2c);   // the door upstairs
  }

  // ------------------------------------------------------------ the yard: props (solid ones go into the walk grid too)
  const propCells = [];                      // [x, z, hw, hd, ux, uz, height]
  const freeSpot = (x, z, r) => inSite(x, z) && !inAny(x, z, r) && !inAny(x + r, z + r) && !inAny(x - r, z - r);
  function planter(x, z, ang) {
    const ux = Math.cos(ang), uz = Math.sin(ang), y = G.groundAt(x, z);
    box(x, z, ux, uz, y, -0.7, 0, -0.35, 0.7, 0.62, 0.35, 0x7a4e2c, 0x4a7a32);
    for (let q = 0; q < 3; q++) box(x, z, ux, uz, y, -0.5 + q * 0.4 - 0.12, 0.62, -0.12, -0.5 + q * 0.4 + 0.12, 0.62 + rnd(0.3, 0.8), 0.12, 0x3f8a3a);
    propCells.push([x, z, 0.8, 0.45, ux, uz, 1]);
  }
  function car(x, z, ang, body, garden) {
    const ux = Math.cos(ang), uz = Math.sin(ang), y = G.groundAt(x, z);
    box(x, z, ux, uz, y, -1.8, 0.35, -0.8, 1.8, 1.0, 0.8, body);
    box(x, z, ux, uz, y, -0.9, 1.0, -0.72, 0.9, 1.5, 0.72, 0x2a3640, body);                 // cabin, glass sides
    for (const [a, b] of [[-1.2, -0.82], [1.2, -0.82], [-1.2, 0.68], [1.2, 0.68]]) box(x, z, ux, uz, y, a - 0.32, 0, b, a + 0.32, 0.62, b + 0.14, 0x141414);
    box(x, z, ux, uz, y, -1.6, 0.45, -0.815, 1.6, 0.9, -0.805, [0xf2c418, 0x3fb0e0, 0x58c04a, 0xf06aa8][(Math.random() * 4) | 0]);   // a painted stripe
    if (garden) for (let q = 0; q < 7; q++) box(x, z, ux, uz, y, rnd(-1.6, 1.4), 1.5, rnd(-0.6, 0.4), 0, 1.5 + rnd(0.3, 1.1), 0, 0x3f8a3a);
    if (garden) box(x, z, ux, uz, y, -0.9, 1.5, -0.7, 0.9, 1.62, 0.7, 0x5a3a24, 0x4a8a3a);
    propCells.push([x, z, 1.9, 0.9, ux, uz, 2]);
  }
  function barrel(x, z, lying) {
    const y = G.groundAt(x, z), cols = [0xd8321e, 0xf2c418, 0x3fb0e0, 0x58c04a, 0xe0a028];
    if (lying) box(x, z, 1, 0, y, -0.45, 0, -0.3, 0.45, 0.6, 0.3, cols[(Math.random() * 5) | 0]);
    else box(x, z, 0.7, 0.7, y, -0.3, 0, -0.3, 0.3, 0.9, 0.3, cols[(Math.random() * 5) | 0], 0x3a3a3a);
  }
  // planters and junk on the yards; cars along the alleys
  let placed = 0;
  for (let k = 0; k < 600 && placed < 16; k++) {
    const x = rnd(sx0 + 4, sx1 - 4), z = rnd(sz0 + 4, sz1 - 4);
    if (!freeSpot(x, z, 2.6)) continue;
    if (placed < 11) planter(x, z, rnd(0, 3.14));
    else car(x, z, rnd(0, 3.14), [0xc81e1e, 0xe8e8e8, 0x3a6aa8, 0xf2c418, 0x58a04a][placed % 5], placed === 12);
    placed++;
  }
  // L'Agora (photo "l'agora"): a low painted wall square with barrels, on the open ground east of the Shark
  {
    let at = null;
    for (let d = 0; d < 30 && !at; d += 1) for (let k = 0; k < 16 && !at; k++) {
      const [tx, tz] = S(2499345, 1117530), x = tx + Math.cos(k / 16 * 6.28) * d, z = tz + Math.sin(k / 16 * 6.28) * d;
      if (freeSpot(x, z, 5) && !inAny(x, z, 3.5)) at = [x, z];
    }
    if (at) {
      const [x, z] = at, y = G.groundAt(x, z);
      for (const [a0, b0, a1, b1] of [[-3.5, -3.5, 3.5, -3.1], [-3.5, 3.1, 1, 3.5], [-3.5, -3.5, -3.1, 3.5], [3.1, -3.5, 3.5, 1.5]]) {
        box(x, z, 1, 0, y, a0, 0, b0, a1, 0.9, b1, 0x6a6e72, 0x8a8e92);
      }
      for (let q = 0; q < 5; q++) barrel(x + rnd(-2.2, 2.2), z + rnd(-2.2, 2.2), q % 2 === 0);
      propCells.push([x, z, 3.5, 3.5, 1, 0, 0]);       // walkable: you step over the low wall (no cells)
      agora = { x, z };
    }
  }
  // Pulp68's mini-ramp: two quarter pipes and a flat, south-east yard
  {
    let at = null;
    for (let d = 0; d < 40 && !at; d += 1) for (let k = 0; k < 20 && !at; k++) {
      const [tx, tz] = S(2499352, 1117545), x = tx + Math.cos(k / 20 * 6.28) * d, z = tz + Math.sin(k / 20 * 6.28) * d;
      for (const ang of [0, Math.PI / 2, 0.3, 1.9]) {
        const ux = Math.cos(ang), uz = Math.sin(ang); let ok = true;
        for (let a = -7.8; a <= 7.8 && ok; a += 1.5) for (let b = -3; b <= 3 && ok; b += 1.5) { const px = x + ux * a - uz * b, pz = z + uz * a + ux * b; if (!inSite(px, pz) || inAny(px, pz, 0.8)) ok = false; }
        if (ok) { at = { x, z, ux, uz }; break; }
      }
    }
    if (at) {
      const { x, z, ux, uz } = at, y = G.groundAt(x, z), Rr = 2.6, Wd = 2.8;
      for (const sd of [-1, 1]) for (let q = 0; q < 10; q++) {
        const t0 = q / 10 * Math.PI / 2, t1 = (q + 1) / 10 * Math.PI / 2;
        const A = t => [sd * (4 + Math.sin(t) * Rr - 0.0), Rr - Math.cos(t) * Rr];
        const [a0, h0] = A(t0), [a1, h1] = A(t1);
        const P = (a, h, b) => [x + ux * a - uz * b, y + h, z + uz * a + ux * b];
        const col = q % 2 ? 0xc8a878 : 0xbf9e70;
        if (sd > 0) quad(P(a0, h0, -Wd), P(a1, h1, -Wd), P(a1, h1, Wd), P(a0, h0, Wd), col); else quad(P(a0, h0, Wd), P(a1, h1, Wd), P(a1, h1, -Wd), P(a0, h0, -Wd), col);
      }
      for (const sd of [-1, 1]) {
        box(x, z, ux, uz, y, sd > 0 ? 4 + Rr : -5.2 - Rr, 0, -Wd, sd > 0 ? 5.2 + Rr : -4 - Rr, Rr, Wd, 0x8a6a48);            // back and deck
        box(x, z, ux, uz, y, sd > 0 ? 4 + Rr : -5.2 - Rr, Rr, -Wd, sd > 0 ? 5.2 + Rr : -4 - Rr, Rr + 0.08, Wd, 0xa88a60);
        box(x, z, ux, uz, y, sd > 0 ? 3.95 + Rr : -4.05 - Rr, Rr - 0.04, -Wd, sd > 0 ? 4.05 + Rr : -3.95 - Rr, Rr + 0.06, Wd, 0xc0c4c8);   // coping
        for (const b of [-Wd, Wd - 0.06]) { const sideCol = 0x6a5038; box(x, z, ux, uz, y, sd > 0 ? 4 : -4 - Rr, 0, b, sd > 0 ? 4 + Rr : -4, Rr * 0.55, b + 0.06, sideCol); }
      }
      quad([x + ux * -4 - uz * -Wd, y + 0.02, z + uz * -4 + ux * -Wd], [x + ux * 4 - uz * -Wd, y + 0.02, z + uz * 4 + ux * -Wd], [x + ux * 4 - uz * Wd, y + 0.02, z + uz * 4 + ux * Wd], [x + ux * -4 - uz * Wd, y + 0.02, z + uz * -4 + ux * Wd], 0xc8a878);
      for (const sd of [-1, 1]) propCells.push([x + ux * sd * (4.6 + Rr), z + uz * sd * (4.6 + Rr), 1.1, Wd, ux, uz, 2]);
      ramp = at;
    }
  }
  var agora, ramp;

  // the giant white scissors painted on the yard
  {
    const cv = document.createElement("canvas"); cv.width = 512; cv.height = 256; const g = cv.getContext("2d");
    g.fillStyle = "rgba(78,80,82,0.92)"; g.beginPath(); g.roundRect(4, 4, 504, 248, 40); g.fill();      // the yard's asphalt
    g.strokeStyle = g.fillStyle = "#f4f1e8"; g.lineWidth = 24; g.lineCap = "round";
    for (const sd of [-1, 1]) {
      g.beginPath(); g.ellipse(70, 128 + sd * 48, 52, 34, sd * 0.2, 0, 7); g.stroke();          // finger rings
      g.beginPath(); g.moveTo(118, 128 + sd * 34); g.lineTo(210, 128); g.lineTo(492, 128 - sd * 56); g.lineTo(470, 128 - sd * 40); g.lineTo(210, 128 + sd * 8); g.closePath(); g.fill();
    }
    g.beginPath(); g.arc(210, 128, 10, 0, 7); g.fillStyle = "#8a8a8a"; g.fill();
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; mats.push(tex);
    const [x, z] = S(...SCISSORS_LV);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(20, 10), new THREE.MeshToonMaterial({ map: tex, transparent: true, gradientMap: X.ramp, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    m.rotation.x = -Math.PI / 2; m.rotation.z = 2.4; m.position.set(x, G.groundAt(x, z) + 0.12, z); m.receiveShadow = true;
    keep(m.geometry, m.material); group.add(m);
  }
  // a few scruffy trees in the yards
  for (let k = 0, n = 0; k < 300 && n < 7; k++) {
    const x = rnd(sx0 + 3, sx1 - 3), z = rnd(sz0 + 3, sz1 - 3); if (!freeSpot(x, z, 3.2)) continue;
    const y = G.groundAt(x, z), h = rnd(5, 9);
    box(x, z, 1, 0, y, -0.15, 0, -0.15, 0.15, h * 0.55, 0.15, 0x5a4434);
    for (let q = 0; q < 5; q++) {              // a loose crown of a few tilted clumps
      const r = h * rnd(0.12, 0.2), a = rnd(0, 6.28), d = q ? h * rnd(0.08, 0.22) : 0, yy = h * rnd(0.55, 0.85), ang = rnd(0, 1.5);
      box(x + Math.cos(a) * d, z + Math.sin(a) * d, Math.cos(ang), Math.sin(ang), y, -r, yy - r, -r, r, yy + r, r, [0x4a7a3a, 0x5a8a3a, 0x3f6a32][(n + q) % 3], [0x5a8a42, 0x6a9a42, 0x4a7a3a][(n + q) % 3]);
    }
    propCells.push([x, z, 0.3, 0.3, 1, 0, 6]); n++;
  }

  // ------------------------------------------------------------ meshes
  {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(WP, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(WN, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(WC, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(WU, 2));
    g.setAttribute("graf", new THREE.Float32BufferAttribute(WG, 1)); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, wallMat); m.castShadow = m.receiveShadow = true; group.add(m); keep(g);
    const g2 = new THREE.BufferGeometry();
    g2.setAttribute("position", new THREE.Float32BufferAttribute(RP, 3)); g2.setAttribute("color", new THREE.Float32BufferAttribute(RC, 3));
    g2.computeVertexNormals(); g2.computeBoundingSphere();
    const m2 = new THREE.Mesh(g2, plainMat); m2.castShadow = m2.receiveShadow = true; group.add(m2); keep(g2);
  }

  // ------------------------------------------------------------ the tape (the switch), on the pavement in front
  const tape = (() => {
    const [ax, az] = S(...TAPE_LV);
    // a spot free today and in 2006, with room round it
    const ok = (x, z) => G.free(x, z) && !inAny(x, z, 1.6) && !todays.some(b => insideRings(b[2], x, z));
    let at = [ax, az];
    search: for (let d = 0; d < 25; d += 0.5) for (let k = 0, n = Math.max(1, Math.round(d * 8)); k < n; k++) {
      const t = k / n * 6.2832, x = ax + Math.cos(t) * d, z = az + Math.sin(t) * d;
      if ([[0, 0], [1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2]].every(([u, v]) => ok(x + u, z + v))) { at = [x, z]; break search; }
    }
    return { x: at[0], z: at[1], y: G.groundAt(at[0], at[1]) };
  })();
  function insideRings(rings, x, z) {
    let s = false;
    for (const r of rings) for (let a = 0, b = r.length - 2; a < r.length; b = a, a += 2)
      if ((r[a + 1] > z) !== (r[b + 1] > z) && x < (r[b] - r[a]) * (z - r[a + 1]) / (r[b + 1] - r[a + 1]) + r[a]) s = !s;
    return s;
  }
  const tapeRoot = new THREE.Group();
  const tapeLabel = (() => {
    const cv = document.createElement("canvas"); cv.width = 256; cv.height = 128; const g = cv.getContext("2d");
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; mats.push(tex);
    return { cv, g, tex, draw(era) {
      g.fillStyle = "#f4f1e8"; g.fillRect(0, 0, 256, 128); g.fillStyle = era ? "#3fb0e0" : "#d8321e"; g.fillRect(0, 0, 256, 30); g.fillRect(0, 98, 256, 30);
      g.fillStyle = "#15181a"; g.textAlign = "center"; g.font = 'bold 30px "Courier New", monospace';
      g.fillText(era ? "2026" : "ARTAMIS", 128, 66); g.font = 'bold 15px "Courier New", monospace';
      g.fillText(era ? "AVANCE RAPIDE  >>" : "1996-2008  << REMBOBINER", 128, 89);
      g.fillStyle = "#fff"; g.font = 'bold 16px "Courier New", monospace'; g.fillText(era ? "RETOUR EN 2026" : "BACK TO THE GOOD OLD DAYS", 128, 21); g.fillText("VHS · PAL · E-180", 128, 119);
      tex.needsUpdate = true;
    } };
  })();
  tapeLabel.draw(false);
  {
    const vox = G.vox, T = 0x141416, Dk = 0x2a2a2e;
    const parts = [[-0.25, 0, -0.25, 0.25, 0.7, 0.25, 0x5a5f66], [-0.3, 0.7, -0.3, 0.3, 0.76, 0.3, 0x3a3f46]];      // plinth
    const body = new THREE.Mesh(vox([[-0.62, 0, -0.06, 0.62, 0.76, 0.06, T], [-0.5, 0.12, 0.06, -0.14, 0.48, 0.07, Dk], [0.14, 0.12, 0.06, 0.5, 0.48, 0.07, Dk],
      [-0.36, 0.22, 0.07, -0.26, 0.38, 0.075, 0xf4f1e8], [0.26, 0.22, 0.07, 0.36, 0.38, 0.075, 0xf4f1e8], [-0.62, 0.62, -0.065, 0.62, 0.76, 0.065, 0x222226]]), G.toon());
    body.position.y = 0.78; body.rotation.z = 0; keep(body.geometry);
    const label = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.31), new THREE.MeshBasicMaterial({ map: tapeLabel.tex }));
    label.position.set(0, 0.78 + 0.31, 0.076); keep(label.geometry, label.material);
    const back = label.clone(); back.rotation.y = Math.PI; back.position.z = -0.076;
    const base = new THREE.Mesh(vox(parts), G.toon()); keep(base.geometry);
    const spin = new THREE.Group(); spin.add(body, label, back); tapeRoot.add(base, spin); tapeRoot.userData.spin = spin;
    tapeRoot.position.set(tape.x, tape.y, tape.z); scene.add(tapeRoot);
  }

  // ------------------------------------------------------------ the swap: drawn city, walk grid, trees
  let era = false;
  const saved = new Map();                    // walk-grid cell -> today's code
  function setCell(x, z, v) {
    const k = z * 100000 + x;
    if (!saved.has(k)) saved.set(k, G.getCell(x, z));
    G.setCell(x, z, v);
  }
  function fillPoly(rings, val) {             // even-odd fill of cell centres; rings flat [x,z,...]
    let z0 = Infinity, z1 = -Infinity;
    for (const r of rings) for (let k = 1; k < r.length; k += 2) { z0 = Math.min(z0, r[k]); z1 = Math.max(z1, r[k]); }
    for (let row = Math.floor(z0); row <= Math.ceil(z1); row++) {
      const z = row + 0.5, xs = [];
      for (const r of rings) for (let a = 0, b = r.length - 2; a < r.length; b = a, a += 2) {
        const za = r[a + 1], zb = r[b + 1];
        if ((za > z) !== (zb > z)) xs.push(r[a] + (z - za) / (zb - za) * (r[b] - r[a]));
      }
      xs.sort((u, v) => u - v);
      for (let k = 0; k + 1 < xs.length; k += 2) for (let c = Math.ceil(xs[k] - 0.5); c <= Math.floor(xs[k + 1] - 0.5); c++) setCell(c, row, val);
    }
  }
  const treeTest = (x, z) => inSite(x, z) || todays.some(b => insideRings(b[2], x, z));
  function apply(on) {
    if (on === era) return;
    era = on;
    if (on) {
      X.hideBlocks?.(b => todays.includes(b));
      for (const b of todays) fillPoly(b[2], 0);                                     // today's écoquartier: gone
      for (const [p, h] of solids) fillPoly([p.flat()], h);
      for (const [x, z, hw, hd, ux, uz, h] of propCells) if (h > 0) {
        const P = (a, b) => [x + ux * a - uz * b, z + uz * a + ux * b];
        fillPoly([[...P(-hw, -hd), ...P(hw, -hd), ...P(hw, hd), ...P(-hw, hd)]], h);
      }
      G.cutTrees?.(treeTest);
      group.visible = true;
    } else {
      X.hideBlocks?.(null);
      for (const [k, v] of saved) { const z = Math.floor(k / 100000), x = k - z * 100000; G.setCell(x, z, v); }
      saved.clear();
      G.cutTrees?.(treeTest, true);
      group.visible = false;
    }
    tapeLabel.draw(on);
    if (!G.free(pl.x, pl.z)) { const [x, z] = G.standSpot(pl.x, pl.z); pl.x = x; pl.z = z; }
  }

  // ------------------------------------------------------------ the glitch cinematic
  const css = document.createElement("style");
  css.textContent = `
.ar-glitch{position:absolute;inset:0;pointer-events:none;z-index:4;overflow:hidden;display:none}
.ar-glitch .bars i{position:absolute;left:0;right:0;display:block;mix-blend-mode:difference}
.ar-glitch .scan{position:absolute;inset:0;background:repeating-linear-gradient(0deg,rgba(0,0,0,.28) 0 2px,transparent 2px 4px);mix-blend-mode:multiply}
.ar-glitch .noise{position:absolute;inset:-20%;opacity:.0;background-image:radial-gradient(#fff 1px,transparent 1.2px);background-size:5px 5px}
.ar-glitch .ttl{position:absolute;left:0;right:0;top:30%;text-align:center;font-family:"Press Start 2P",ui-monospace,monospace;color:#fff}
.ar-glitch .ttl b{display:block;font-weight:400;font-size:clamp(16px,3.6vw,44px);line-height:1.3;letter-spacing:.04em}
.ar-glitch .ttl span{display:block;margin-top:18px;font-size:clamp(28px,7vw,86px);color:#f2c418;text-shadow:5px 5px 0 #d8321e}
.ar-glitch .ttl em{display:block;margin-top:16px;font-style:normal;font-size:clamp(9px,1.3vw,14px);color:#e8eef2}
.ar-glitch .osd{position:absolute;left:4%;top:6%;font:clamp(12px,2vw,22px) "Press Start 2P",monospace;color:#fff;text-shadow:2px 2px 0 #000}
.ar-glitch .osd.r{left:auto;right:4%}`;
  document.head.appendChild(css);
  const fx = document.createElement("div"); fx.className = "ar-glitch";
  fx.innerHTML = `<div class="bars">${"<i></i>".repeat(14)}</div><div class="noise"></div><div class="scan"></div><div class="osd"></div><div class="osd r"></div><div class="ttl"><b></b><span></span><em></em></div>`;
  G.layer.appendChild(fx);
  const bars = [...fx.querySelectorAll(".bars i")], ttl = fx.querySelector(".ttl"), osd = fx.querySelectorAll(".osd"), nz = fx.querySelector(".noise");
  const BARC = ["#ff2a6a", "#2affd0", "#f2c418", "#3a6aff", "#ffffff", "#000000"];
  let cine = null;
  function start(toPast) {
    cine = { t: 0, now0: performance.now(), toPast, swapped: false, beep: 0 };
    G.startCine(); fx.style.display = "block";
    ttl.querySelector("b").textContent = toPast ? "BACK TO THE GOOD OLD DAYS" : "RETOUR EN 2026";
    ttl.querySelector("em").textContent = toPast ? "ARTAMIS · JONCTION · 1996-2008" : "ECOQUARTIER DE LA JONCTION";
    osd[0].textContent = toPast ? "◀◀ REW" : "▶▶ FF"; osd[1].textContent = "PLAY";
    // sound: tape motor whine + rewind chirps + digital glitch bleeps
    G.noise(CINE, 900, toPast ? 5200 : 300, 3, 0.18, "bandpass");
    for (let k = 0; k < 18; k++) G.tone(toPast ? 260 + k * 60 : 1400 - k * 50, 0.09, 0.05, "sawtooth", k * 0.08, rnd(-0.6, 0.6), toPast ? 1900 : 200);
    for (let k = 0; k < 10; k++) G.tone(rnd(800, 3200), 0.04, 0.04, "square", rnd(0.1, CINE - 0.4), rnd(-1, 1));
    G.tone(70, 0.25, 0.25, "square", SWAP, 0, 45);          // the tape clunk at the change
  }
  function cineTick(dt) {
    const c = cine; if (!c) return;
    if (c.look) { G.camera.position.set(...c.look[0]); G.camera.lookAt(...c.look[1]); G.camera.updateMatrixWorld(); return; }
    c.t = c.fixed ?? (performance.now() - c.now0) / 1000; const t = c.t;
    // glitch strength: ramps up to the swap, a white burst there, then fades out
    const k = t < SWAP ? clamp(t / SWAP, 0, 1) ** 1.4 : clamp(1 - (t - SWAP) / (CINE - SWAP - 0.3), 0, 1);
    for (const b of bars) {
      const on = Math.random() < 0.25 + 0.65 * k;
      b.style.display = on ? "block" : "none"; if (!on) continue;
      b.style.top = `${rnd(0, 100)}%`; b.style.height = `${rnd(0.3, 2 + 9 * k)}%`;
      b.style.background = BARC[(Math.random() * BARC.length) | 0]; b.style.opacity = `${0.25 + 0.6 * k}`;
      b.style.transform = `translateX(${rnd(-30, 30) * k}%)`;
    }
    nz.style.opacity = `${0.15 * k}`; nz.style.transform = `translate(${rnd(-10, 10)}px,${rnd(-10, 10)}px)`;
    const cv = G.canvas();
    if (cv) {
      cv.style.transform = `translate(${rnd(-14, 14) * k}px,${rnd(-3, 3) * k}px) skewX(${rnd(-4, 4) * k}deg)`;
      cv.style.filter = `hue-rotate(${rnd(-90, 90) * k}deg) saturate(${1 + 2 * k}) contrast(${1 + 0.6 * k})`;
    }
    // the year rolls back (or forward): 2026 -> 2006
    const y0 = c.toPast ? 2026 : 2006, y1 = c.toPast ? 2006 : 2026, e = clamp((t - 0.15) / (SWAP - 0.1), 0, 1);
    const yr = Math.round(y0 + (y1 - y0) * (1 - (1 - e) ** 2));
    const sp = ttl.querySelector("span"); sp.textContent = String(yr);
    const sh = 6 * (0.3 + k);
    ttl.querySelector("b").style.textShadow = `${sh}px 0 0 #ff2a6a, ${-sh}px 0 0 #2affd0`;
    ttl.style.transform = `translateX(${rnd(-6, 6) * k}px)`; ttl.style.opacity = t > CINE - 0.5 ? `${clamp((CINE - t) / 0.5, 0, 1)}` : "1";
    osd[1].textContent = Math.floor(t * 4) % 2 ? "" : (t < SWAP ? (c.toPast ? "◀◀" : "▶▶") : "PLAY ▶");
    if (!c.swapped && t >= SWAP) {
      c.swapped = true; apply(c.toPast); G.flash(0xffffff, 0.9);
      if (c.toPast) G.banner("ARTAMIS · 2006", "GALPON · PIMENT ROUGE · L'ETAGE · K-BAR · LE SHARK · KINETIK", 3200);
      else G.banner("2026", "L'ECOQUARTIER EST DE RETOUR", 2200);
    }
    if (t >= CINE) end();
  }
  function end() {
    if (!cine) return;
    if (!cine.swapped) apply(cine.toPast);
    cine = null; fx.style.display = "none";
    const cv = G.canvas(); if (cv) { cv.style.transform = ""; cv.style.filter = ""; }
    G.endCine();
  }

  // ------------------------------------------------------------ per frame
  const clubs = ["A877", "A824", "A371"].map(id => B.find(b => b.id === id)).filter(Boolean).map(b => { const o = obb(b.p); return { x: o.cx, z: o.cz }; });
  let away = true, greeted = false, beatT = 0, hidden = false;
  function update(dt, now) {
    if (G.past()) { hide(true); return; }
    hide(false);
    tapeRoot.userData.spin.rotation.y += dt * 0.8;
    const d = Math.hypot(tape.x - pl.x, tape.z - pl.z);
    if (d > 2.5) away = true;
    if (!greeted && d < 8) { greeted = true; G.pop(era ? "CASSETTE: RETOUR EN 2026" : "CASSETTE VHS: ARTAMIS 1996-2008", "small"); }
    if (d > 30) greeted = false;
    if (G.mode() === "play" && dt > 0 && away && d < 1.1 && !cine) { away = false; start(!era); return; }
    // the clubs: a muffled kick through the walls when you're close (2006 only)
    if (era && dt > 0 && G.mode() === "play" && (beatT -= dt) <= 0) {
      beatT = 0.47;
      let best = null; for (const c of clubs) { const dd = Math.hypot(c.x - pl.x, c.z - pl.z); if (!best || dd < best.d) best = { d: dd, c }; }
      if (best && best.d < 45) {
        const v = 0.16 * (1 - best.d / 45), p = G.panOf(best.c.x, best.c.z);
        G.tone(110, 0.16, v, "sine", 0, p, 42);
        if (Math.random() < 0.5) G.noise(0.05, 6000, 8000, 1, v * 0.25, "highpass", p, 0.23);
      }
    }
  }
  function hide(h) {
    if (h === hidden) return; hidden = h;
    tapeRoot.visible = !h; group.visible = !h && era;
  }
  function reset() {
    if (cine) { cine.swapped = true; end(); }
    apply(false); away = true; greeted = false;
  }

  return {
    update, cineTick, reset, hide: () => hide(true),
    get active() { return !!cine; }, get on() { return era; },
    home: { x: tape.x, z: tape.z },
    dots(dot) {
      if (Math.hypot(tape.x - pl.x, tape.z - pl.z) < 200) dot(tape.x, tape.z, era ? "#3fb0e0" : "#f2c418", 4);
    },
    debug: {
      B, tape, todays, signs: signMeshes, group, apply, start: () => start(!era), get era() { return era; },
      at(t) { if (cine) cine.fixed = t; }, end,
      // a free camera for screenshots: look([x, y, z], [tx, ty, tz]); look(null) gives the eyes back
      look(p, t) { if (!p) { if (cine?.look) { cine = null; G.endCine(); } return; } if (!cine) G.startCine(); cine = { look: [p, t] }; }, agora: () => agora, ramp: () => ramp, saved,
    },
    dispose() {
      reset();
      scene.remove(group, tapeRoot);
      for (const g of geos) g.dispose(); for (const m of mats) m.dispose();
      fx.remove(); css.remove();
    },
  };
}
