// Spray paint, marker tags, stickers, gig posters and bar menus drawn on 2D canvases, for the walls of L'Usine (usine.js).
// Everything is written with one hand: letters are pen strokes (GLYPH), not a font, so a tag, a dripping throw-up and a
// chalk menu are the same strokes with another tool. After photos on usine.ch: the black entrance with white, green and red
// tags and stickers in clusters on the door frame, and the painted drinks board of the Makhno. The tags themselves are made
// up: no real writer's name is copied, and no club's name is written on the walls.
//
// GLYPH: strokes separated by "/", points as two digits (x, y) on a 0-9 grid, y down.
const O = "40 13 06 29 59 86 83 50 40";
const GLYPH = { A: "09 40 99/26 76", B: "00 09/00 60 83 44 04/44 96 87 69 09", C: "82 60 20 03 06 29 69 87", D: "00 09/00 50 83 86 59 09", E: "80 00 09 89/04 64", F: "80 00 09/04 64",
  G: "82 60 20 03 06 29 69 86 85 55", H: "00 09/80 89/04 84", I: "40 49", J: "80 87 59 29 07", K: "00 09/80 04/25 89", L: "00 09 89", M: "09 00 45 90 99", N: "09 00 89 80", O, P: "09 00 60 83 65 05", Q: O + "/56 99",
  R: "09 00 60 83 65 05/45 89", S: "82 60 20 02 24 65 87 69 29 07", T: "00 90/40 49", U: "00 06 29 59 86 80", V: "00 49 90", W: "00 29 44 69 90", X: "00 89/80 09", Y: "00 45 90/45 49", Z: "00 90/90 09/09 99",
  0: O, 1: "12 40 49", 2: "02 20 60 82 09 89", 3: "01 40 72 44 76 59 08", 4: "69 60 06 86", 5: "80 10 04 54 86 59 08", 6: "70 13 06 39 78 65 15", 7: "00 80 39", 8: "44 12 40 72 44 07 49 87 44", 9: "84 34 02 30 70 83 69 19",
  "-": "05 65", ".": "48 49", "'": "40 42", "/": "80 09", "+": "05 85/42 48", "?": "02 30 72 45 46/48 49", "!": "40 46/48 49", "&": "89 12 30 52 06 29 85" };
const PTS = {}; for (const k in GLYPH) PTS[k] = GLYPH[k].split("/").map(s => s.split(" ").map(p => [p[0] / 9, p[1] / 9]));
const NARROW = { I: 0.45, 1: 0.6, ".": 0.4, "'": 0.4, "!": 0.45, " ": 0.55 };

export function makeGraffiti(canvas, rnd, small) {
  const cv = small ? (w, h, d) => canvas(w >> 1, h >> 1, g => { g.scale(0.5, 0.5); d(g); }) : canvas;      // phones: half the pixels
  const pick = a => a[(Math.random() * a.length) | 0], TAU = Math.PI * 2;
  const SPRAY = ["#f4f1e8", "#f4f1e8", "#f4f1e8", "#c9ced2", "#2fa65a", "#e23a26", "#e23a26", "#3a86d8", "#f2c418", "#e56aa8", "#8a5ad0"];
  const NAMES = ["NOZE", "SKORB", "ZEFIR", "KRAM", "ORSO", "FAUNE", "RATZ", "SEKO", "DURO", "BISE", "MOKA", "JONX", "TOXI", "GVA", "1205", "PLUME", "VRAK", "ELMO", "OUPS", "TRAM", "NIXE", "FOIN", "ZBEUL"];
  const SAY = ["VIVE LE BRUIT", "PAS DE NAZIS", "LA VILLE EST A NOUS", "NI DIEU NI METEO", "ON DORT QUAND?", "MOINS DE BANQUES", "PLUS FORT!", "REVE GENERALE", "LIBERTE POUR LES CYGNES", "TOUT LE MONDE DETESTE LA BISE", "J'AI PERDU MON BONNET"];

  // one glyph's path; smooth = round corners (a hand that doesn't stop)
  function trace(g, strokes, at, smooth) {
    g.beginPath();
    for (const s of strokes) {
      const p = s.map(q => at(q[0], q[1])); g.moveTo(...p[0]);
      if (!smooth || p.length < 3) { for (let k = 1; k < p.length; k++) g.lineTo(...p[k]); continue; }
      for (let k = 1; k < p.length - 1; k++) { const e = k === p.length - 2 ? p[k + 1] : [(p[k][0] + p[k + 1][0]) / 2, (p[k][1] + p[k + 1][1]) / 2]; g.quadraticCurveTo(...p[k], ...e); }
    }
  }
  const adv = (c, o) => ((NARROW[c] ?? 1) * (o.wide ?? 0.62) + (o.gap ?? 0.16));
  const width = (s, h, o = {}) => [...s].reduce((a, c) => a + adv(c, o) * h, 0) - (o.gap ?? 0.16) * h;
  // calls draw(path) letter by letter; x, y = top left
  function write(g, s, x, y, h, o, draw) {
    [...s].forEach((c, i) => {
      const st = PTS[c], w = (o.wide ?? 0.62) * (c === "I" || c === "." || c === "'" || c === "!" ? 0.45 : 1) * h, b = (o.bounce || 0) * h * rnd(-1, 1), k = 1 + (o.bounce || 0) * rnd(-0.6, 0.9);
      if (st) draw(sm => trace(g, st, (X, Y) => [x + X * w * k + (1 - Y) * (o.slant || 0) * h, y + b + Y * h * k], sm), i, x + w / 2, y + b);
      x += adv(c, o) * h;
    });
    return x;
  }
  const pen = (g, col, w, a = 1) => { g.strokeStyle = col; g.lineWidth = w; g.globalAlpha = a; g.lineCap = g.lineJoin = "round"; };
  const drip = (g, x, y, L, w, col) => { pen(g, col, w); g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + L); g.stroke(); g.fillStyle = col; g.beginPath(); g.arc(x, y + L, w * 0.75, 0, TAU); g.fill(); };
  const mist = (g, x, y, r, col, n = 14) => { g.fillStyle = col; for (let k = 0; k < n; k++) { const a = rnd(0, TAU), d = r * Math.sqrt(rnd(0, 1)); g.globalAlpha = rnd(0.3, 0.9); g.beginPath(); g.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, rnd(0.6, 2), 0, TAU); g.fill(); } g.globalAlpha = 1; };

  // small signs people add to a tag
  const SIGN = {
    crown: g => { g.moveTo(-1, 0.6); g.lineTo(-1.1, -0.5); g.lineTo(-0.5, 0.1); g.lineTo(0, -0.8); g.lineTo(0.5, 0.1); g.lineTo(1.1, -0.5); g.lineTo(1, 0.6); g.closePath(); },
    anar: g => { g.arc(0, 0, 0.9, 0.3, TAU + 0.5); g.moveTo(-0.75, 1.1); g.lineTo(0.05, -1.2); g.lineTo(0.8, 1.15); g.moveTo(-1.15, 0.3); g.lineTo(1.2, 0.15); },
    squat: g => { g.arc(0, 0, 0.95, 0, TAU); g.moveTo(-1.2, 0.8); g.lineTo(-0.1, -0.55); g.lineTo(0.05, 0.45); g.lineTo(1.35, -1.05); g.moveTo(0.85, -1.0); g.lineTo(1.35, -1.05); g.lineTo(1.3, -0.5); },
    skull: g => { g.arc(0, -0.25, 0.8, 0.75 * Math.PI, 2.25 * Math.PI); g.lineTo(0.5, 0.85); g.lineTo(-0.5, 0.85); g.closePath(); for (const s of [-1, 1]) { g.moveTo(s * 0.32 + 0.2, -0.15); g.arc(s * 0.32, -0.15, 0.2, 0, TAU); } g.moveTo(0, 0.2); g.lineTo(-0.08, 0.36); g.lineTo(0.08, 0.36); g.moveTo(-0.2, 0.6); g.lineTo(-0.2, 0.85); g.moveTo(0.12, 0.6); g.lineTo(0.12, 0.85); },
    heart: g => { g.moveTo(0, 0.9); g.bezierCurveTo(-1.6, -0.2, -0.8, -1.3, 0, -0.4); g.bezierCurveTo(0.8, -1.3, 1.6, -0.2, 0, 0.9); },
    star: g => { for (let k = 0; k < 6; k++) { const a = -Math.PI / 2 + k * TAU * 0.4; k ? g.lineTo(Math.cos(a), Math.sin(a)) : g.moveTo(Math.cos(a), Math.sin(a)); } },
    arrow: g => { g.moveTo(-1.4, 0.4); g.quadraticCurveTo(0, -0.7, 1.3, 0); g.moveTo(0.8, -0.55); g.lineTo(1.35, 0.02); g.lineTo(0.65, 0.4); },
    smile: g => { g.arc(0, 0, 1, 0, TAU); for (const s of [-1, 1]) { g.moveTo(s * 0.35 - 0.15, -0.45); g.lineTo(s * 0.35 + 0.15, -0.15); g.moveTo(s * 0.35 + 0.15, -0.45); g.lineTo(s * 0.35 - 0.15, -0.15); } g.moveTo(-0.55, 0.3); g.quadraticCurveTo(0, 0.85, 0.55, 0.3); },
    eye: g => { g.moveTo(-1.2, 0); g.quadraticCurveTo(0, -1.1, 1.2, 0); g.quadraticCurveTo(0, 1.1, -1.2, 0); g.moveTo(0.35, 0); g.arc(0, 0, 0.35, 0, TAU); for (const a of [-0.8, 0, 0.8]) { g.moveTo(a, -0.75 + Math.abs(a) * 0.2); g.lineTo(a * 1.25, -1.15 + Math.abs(a) * 0.2); } },
    bolt: g => { g.moveTo(0.3, -1.2); g.lineTo(-0.5, 0.15); g.lineTo(0.05, 0.1); g.lineTo(-0.3, 1.2); g.lineTo(0.6, -0.25); g.lineTo(0.02, -0.2); g.closePath(); },
  };
  function sign(g, name, x, y, s, col, w = 0.16) { g.save(); g.translate(x, y); g.scale(s, s); pen(g, col, w); g.beginPath(); SIGN[name](g); g.stroke(); g.restore(); }

  let edge = 0;
  // a tag: marker or thin cap, joined up, leaning, with a flourish
  function tag(g, s, x, y, h, col, a = 1) {
    const o = { wide: 0.55, gap: 0.02, slant: rnd(0.05, 0.4), bounce: 0.09 }, w = h * rnd(0.055, 0.1), L = width(s, h, o);
    if (edge) x = Math.max(h * 0.2, Math.min(x, edge - L * 1.15 - h * 0.5));      // whole on the wall, not cut at the picture's edge
    g.save(); g.translate(x, y); g.rotate(rnd(-0.16, 0.08));
    write(g, s, 0, 0, h, o, p => { p(true); pen(g, col, w * 2.4, 0.13 * a); g.stroke(); pen(g, col, w, a); g.stroke(); });
    const f = Math.random(); pen(g, col, w * 0.9, a); g.beginPath();
    if (f < 0.35) { g.moveTo(L * 1.02, h * 0.98); g.quadraticCurveTo(L * 0.4, h * 1.12, -h * 0.1, h * 1.32); g.quadraticCurveTo(L * 0.5, h * 1.22, L * 1.12, h * 1.26); g.stroke(); }
    else if (f < 0.6) { g.moveTo(-h * 0.1, h * 1.24); g.lineTo(L * 1.1, h * 1.12); g.lineTo(L * 1.02, h * 1.02); g.moveTo(L * 1.1, h * 1.12); g.lineTo(L * 1.03, h * 1.26); g.stroke(); }
    else if (f < 0.8) { g.globalAlpha = 1; sign(g, pick(["crown", "star", "crown"]), L * 0.5, -h * 0.28, h * 0.2, col, 0.24); }
    if (a > 0.8 && h > 40 && Math.random() < 0.6) for (let k = 0; k < 2; k++) drip(g, rnd(0, L), h * rnd(0.8, 0.98), h * rnd(0.2, 0.7), w * 0.35, col);
    g.restore(); g.globalAlpha = 1;
  }
  // a throw-up: fat bubble letters, each over the last one; line = outline, fill = inside
  function throwUp(g, s, x, y, h, fill, line, o = {}) {
    const q = { wide: 0.72, gap: 0.12, bounce: 0.06, slant: 0.08 }, L = width(s, h, q), d = [];
    g.save(); g.translate(x, y); g.rotate(o.rot ?? rnd(-0.07, 0.05));
    if (o.cloud) { g.fillStyle = o.cloud; for (let k = 0; k < 16; k++) { g.beginPath(); g.arc(rnd(-0.1, 1.05) * L, rnd(0, 1.05) * h, h * rnd(0.25, 0.42), 0, TAU); g.fill(); } }
    if (o.deep) for (let k = 14; k > 0; k--) { const e = h * 0.013 * k; g.save(); g.translate(e, e); write(g, s, 0, 0, h, { ...q, bounce: 0 }, p => { p(true); pen(g, k === 14 ? line : o.deep, h * 0.4); g.stroke(); }); g.restore(); }
    write(g, s, 0, 0, h, o.deep ? { ...q, bounce: 0 } : q, (p, i, cx, cy) => {
      p(true); pen(g, line, h * 0.41); g.stroke(); pen(g, fill, h * 0.3); g.stroke();
      g.save(); g.translate(-h * 0.055, -h * 0.065); pen(g, o.shine || "#ffffff", h * 0.028, o.shine ? 1 : 0.8); g.setLineDash([h * 0.22, h * 0.5]); g.stroke(); g.restore();
      if (Math.random() < 0.7) d.push([cx + rnd(-0.25, 0.25) * h, cy + h * 1.16]);
    });
    for (const [a, b] of d) drip(g, a, b, h * rnd(0.12, 0.6), h * 0.022, line);
    g.restore(); mist(g, x + L / 2, y + h / 2, h * 0.9, line, 24);
  }
  const say = (g, s, x, y, h, col) => { g.save(); g.translate(x, y); g.rotate(rnd(-0.05, 0.05)); write(g, s, 0, 0, h, { wide: 0.6, gap: 0.2, bounce: 0.06 }, p => { p(false); pen(g, col, h * 0.24, 0.12); g.stroke(); pen(g, col, h * 0.12); g.stroke(); }); g.restore(); g.globalAlpha = 1; };

  // a painted wall, m metres wide: black gloss up to `black` (share of the height), layers of old and new paint on it
  function wall(w, h, o = {}) {
    return cv(w, h, g => {
      edge = w;
      const top = h * (1 - (o.black ?? 0)), D = o.density ?? 1, u = h / 3.2 * (o.k ?? 1), area = w * h / (u * u) / 3.2;       // u = pixels per metre, roughly
      if (o.black) {
        g.fillStyle = "#19181b"; g.fillRect(0, top + 10, w, h); for (let x = 0; x < w; x += 26) g.fillRect(x, top + rnd(-4, 5), 27, 60);      // roller edge
        for (let k = 0; k < area * 1.5; k++) { g.fillStyle = pick(["#232126", "#151417", "#2a272c", "#201a1c"]); g.fillRect(rnd(-0.1, 1) * w, rnd(top + 20, h), u * rnd(0.4, 1.5), u * rnd(0.3, 0.8)); }      // buffed over, again and again
      }
      for (let k = 0; k < area * 5 * D; k++) tag(g, pick(NAMES), rnd(-0.02, 0.96) * w, rnd(o.black ? top + 20 : 0, h * 0.9), u * rnd(0.1, 0.26), pick(o.black ? SPRAY : ["#6a625c", "#3a3638", "#8a4a40", "#4a6a7a", "#3a6a4a"]), rnd(0.2, 0.45));      // the faded ones
      const n = Math.max(1, Math.round(w / u / 2.6 * D)); let last = "";
      for (let k = 0; k < n; k++) {                 // the big ones, side by side
        const s = pick(NAMES.filter(q => q.length < 6 && q !== last)), H = u * rnd(0.62, 0.95), L = width(s, H, { wide: 0.72, gap: 0.12 }), x = Math.max(H * 0.25, Math.min((k + 0.5) / n * w - L / 2 + rnd(-0.2, 0.2) * u, w - L - H * 0.3)), y = Math.min(h - H * 1.45, Math.max(8, h * rnd(0.3, 0.55))); last = s;
        const f = Math.random();
        if (f < 0.45) throwUp(g, s, x, y, H, o.black ? "#1b1a1e" : "#cfc6b4", o.black ? "#efece2" : "#17171b", { shine: o.black ? "#6a686c" : "#ffffff" });       // hollow, dripping
        else if (f < 0.75) throwUp(g, s, x, y, H, pick(["#c9ced2", "#e8a6c4", "#8fd0c4", "#f2c418", "#f4f1e8"]), pick(["#17171b", "#e23a26", "#24408a"]));
        else { const [a, b, c] = pick([["#f2c418", "#e23a26", "#6a1a2a"], ["#5ac8b0", "#2a5a9a", "#1a2440"], ["#f08ab8", "#8a3ac0", "#2a1440"], ["#a8d84a", "#2a8a4a", "#123020"]]), G = g.createLinearGradient(0, 0, 0, H); G.addColorStop(0.1, a); G.addColorStop(0.9, b); throwUp(g, s, x, y, H, G, "#101014", { deep: c, cloud: o.black ? "#34323a" : "#a8b8b8" }); sign(g, "star", x + L * 1.04, y - H * 0.05, H * 0.13, "#ffffff", 0.3); }
      }
      for (let k = 0; k < area * 6 * D; k++) tag(g, pick(NAMES), rnd(-0.01, 0.94) * w, h * rnd(0.03, 0.86), u * (Math.random() < 0.2 ? rnd(0.3, 0.45) : rnd(0.09, 0.22)), o.black ? pick(SPRAY) : pick(["#17171b", "#17171b", "#e23a26", "#2a6ab8", "#1f8a4a", "#8a3ac0"]));
      for (let k = 0; k < area * 1.6 * D; k++) sign(g, pick(Object.keys(SIGN)), rnd(0.02, 0.98) * w, h * rnd(0.08, 0.92), u * rnd(0.05, 0.14), o.black ? pick(SPRAY) : pick(["#17171b", "#e23a26", "#2a6ab8"]), rnd(0.14, 0.24));
      const q = o.say ?? 1; for (let k = 0; k < q; k++) { const s = SAY[(said++) % SAY.length], H = Math.min(u * rnd(0.17, 0.24), w * 0.8 / width(s, 1, { gap: 0.2 })); say(g, s, rnd(0.02, 0.98) * Math.max(1, w - width(s, H, { gap: 0.2 }) - 10), h * (0.08 + 0.75 * ((k * 0.62 + 0.1) % 1)), H, o.black ? pick(["#f4f1e8", "#e23a26", "#f2c418"]) : "#17171b"); }
    });
  }
  let said = (Math.random() * SAY.length) | 0;

  // stickers: slapped on in clusters, white edges, some torn off
  function stickers(w, h, n, bg) {
    return cv(w, h, g => {
      if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); }
      const s0 = Math.sqrt(w * h / n), C = Array.from({ length: Math.max(3, n / 9 | 0) }, () => [rnd(0, w), rnd(0, h)]);
      for (let k = 0; k < n; k++) {
        const c = pick(C), loose = Math.random() < 0.45, a = s0 * rnd(0.75, 1.5); g.save(); g.translate(loose ? rnd(0, w) : c[0] + rnd(-2.2, 2.2) * s0, loose ? rnd(0, h) : Math.min(h, Math.max(0, c[1] + rnd(-1.8, 1.8) * s0))); g.rotate(rnd(-0.6, 0.6));
        const t = k % 8, ink = pick(["#e23a26", "#17171b", "#2a6ab8", "#1f8a4a", "#e56aa8", "#8a3ac0"]), W = a, H = a * rnd(0.55, 0.75), mid = (s, hh, col, y) => { const o = { wide: 0.6, gap: 0.16 }, q = Math.min(hh, W * 0.8 / width(s, 1, o)); write(g, s, -width(s, q, o) / 2, y - q / 2, q, o, p => { p(false); pen(g, col, q * 0.2); g.stroke(); }); };
        g.fillStyle = "#f4f1e8";
        if (t === 0) { g.fillRect(-W / 2, -H / 2, W, H); g.fillStyle = ink; g.fillRect(-W / 2, -H / 2, W, H * 0.3); g.fillRect(-W / 2, H * 0.4, W, H * 0.1); mid("HELLO", H * 0.15, "#f4f1e8", -H * 0.35); write(g, pick(NAMES), -W * 0.36, -H * 0.12, H * 0.42, { wide: 0.5, gap: 0.04, slant: 0.25, bounce: 0.1 }, p => { p(true); pen(g, "#17171b", H * 0.06); g.stroke(); }); }
        else if (t === 1 || t === 5) { g.beginPath(); g.arc(0, 0, W * 0.44, 0, TAU); g.fill(); g.fillStyle = t === 1 ? "#17171b" : ink; g.beginPath(); g.arc(0, 0, W * 0.38, 0, TAU); g.fill(); sign(g, pick(["skull", "anar", "bolt", "eye", "smile"]), 0, 0, W * 0.2, t === 1 ? pick(["#f4f1e8", "#e23a26"]) : "#f4f1e8", 0.2); }
        else if (t === 2) { g.fillRect(-W / 2, -H / 2, W, H); g.fillStyle = "#17171b"; g.fillRect(-W * 0.46, -H * 0.44, W * 0.92, H * 0.88); mid(pick(NAMES), H * 0.5, pick(SPRAY), 0); }
        else if (t === 3) { g.fillStyle = ink; g.fillRect(-W / 2, -H * 0.3, W, H * 0.6); mid(pick(["NO WAR", "PUNK", "DUB", "OUI", "NON", "1205", "BRUIT", "REFUSE", "ENCORE"]), H * 0.36, "#f4f1e8", 0); }
        else if (t === 4) { for (const [d, col] of [[0, "#17171b"], [0.1, "#e23a26"]]) { g.fillStyle = col; g.beginPath(); g.moveTo(-W * 0.35 + d * W, -H * 0.35 + d * W); g.lineTo(W * 0.35 + d * W, -H * 0.5 + d * W); g.lineTo(W * 0.28 + d * W, d * W); g.lineTo(-W * 0.3 + d * W, H * 0.12 + d * W); g.fill(); } }
        else if (t === 6) { g.fillStyle = pick(["#d8d2c4", "#c8c0ae"]); g.beginPath(); for (let q = 0; q < 9; q++) g.lineTo(Math.cos(q / 9 * TAU) * W * rnd(0.2, 0.46), Math.sin(q / 9 * TAU) * W * rnd(0.12, 0.34)); g.fill(); }         // torn off
        else { g.fillStyle = "#f2c418"; g.fillRect(-W * 0.35, -W * 0.35, W * 0.7, W * 0.7); sign(g, pick(["star", "heart", "crown", "squat"]), 0, 0, W * 0.2, "#17171b", 0.22); }
        g.restore(); g.globalAlpha = 1;
      }
    });
  }

  // silk-screened gig posters: two inks and paper, a drawing, a band that doesn't exist
  const BANDS = [
    ["BISE NOIRE", "VE 14 - 22H", "#17171b", "#e56aa8", g => { for (let k = 0; k < 26; k++) { const a = k / 26 * TAU, r = k % 2 ? 128 : 92; g.lineTo(160 + Math.cos(a) * r, 220 + Math.sin(a) * r); } g.fill(); }, "skull"],
    ["LAVE TIEDE", "SA 22 - 23H", "#e88a7a", "#17171b", g => { g.moveTo(30, 330); g.lineTo(125, 190); g.lineTo(140, 206); g.lineTo(165, 192); g.lineTo(195, 194); g.lineTo(292, 330); g.fill(); for (const [x, y, r] of [[160, 160, 26], [140, 130, 30], [184, 122, 36], [158, 98, 34], [206, 90, 24]]) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); } }, null],
    ["CHAT PERCHE", "JE 3 - PRIX LIBRE", "#f4f1e8", "#24408a", g => { g.moveTo(70, 100); g.lineTo(118, 160); g.lineTo(202, 160); g.lineTo(250, 100); g.lineTo(256, 250); g.quadraticCurveTo(160, 350, 64, 250); g.fill(); g.fillStyle = "#f2c418"; for (const x of [118, 202]) { g.beginPath(); g.ellipse(x, 220, 26, 32, 0, 0, TAU); g.fill(); } g.fillStyle = "#17171b"; for (const x of [118, 202]) g.fillRect(x - 5, 192, 10, 56); }, null],
    ["TRAM FANTOME", "DI 9 - 20H", "#2a8a72", "#f4f1e8", g => { g.fillRect(70, 120, 180, 190); g.fillStyle = "#2a8a72"; g.fillRect(88, 140, 144, 80); g.fillStyle = "#e23a26"; for (const x of [98, 206]) { g.beginPath(); g.arc(x, 270, 15, 0, TAU); g.fill(); } }, "eye"],
    ["PIEUVRE", "SA 1 - 22H", "#f2a0a0", "#5a7a2a", g => { g.arc(160, 165, 62, 0, TAU); g.fill(); g.lineWidth = 24; g.lineCap = "round"; g.strokeStyle = g.fillStyle; for (let k = 0; k < 6; k++) { const s = k < 3 ? -1 : 1, q = k % 3; g.beginPath(); g.moveTo(160 + s * 22, 200); g.bezierCurveTo(160 + s * (60 + q * 25), 220 + q * 25, 160 + s * (150 - q * 48), 250 + q * 45, 160 + s * (115 - q * 45), 195 + q * 72); g.stroke(); } g.fillStyle = "#f4f1e8"; for (const x of [138, 182]) { g.beginPath(); g.arc(x, 165, 13, 0, TAU); g.fill(); } }, null],
    ["NUIT BLANCHE", "VE 28 - 23H", "#24204a", "#f2c418", g => { g.moveTo(160, 130); for (const s of [1, -1]) { g.moveTo(160, 150); g.bezierCurveTo(160 + s * 60, 70, 160 + s * 150, 90, 160 + s * 125, 180); g.bezierCurveTo(160 + s * 130, 230, 160 + s * 60, 240, 160, 220); g.bezierCurveTo(160 + s * 80, 250, 160 + s * 70, 320, 160 + s * 40, 310); g.bezierCurveTo(160 + s * 15, 300, 160, 260, 160, 240); } g.fill(); g.fillStyle = "#24204a"; for (const x of [90, 230]) { g.beginPath(); g.arc(x, 155, 16, 0, TAU); g.fill(); } g.fillRect(155, 130, 10, 130); }, null],
  ];
  const posters = () => BANDS.map(([a, b, paper, ink, draw, extra]) => cv(320, 452, g => {
    g.fillStyle = paper; g.fillRect(0, 0, 320, 452); g.fillStyle = ink; g.save(); g.beginPath(); draw(g); g.restore(); if (extra) sign(g, extra, 160, extra === "eye" ? 180 : 222, extra === "eye" ? 34 : 56, extra === "eye" ? ink : paper, 0.17);
    const line = (s, y, H, o) => { const h = Math.min(H, 280 / width(s, 1, o)); write(g, s, 160 - width(s, h, o) / 2, y, h, o, p => { p(false); pen(g, ink, h * 0.19); g.stroke(); }); };
    line(a, 26, 52, { wide: 0.6, gap: 0.2, bounce: 0.05 }); line(b, 388, 30, { wide: 0.6, gap: 0.2, bounce: 0.03 });
  }));

  // ------------------------------------------------------------ menus: painted by hand on black boards
  function lettering(g, s, x, y, h, col, o = {}) {        // o.right / o.mid align; o.fat stroke share
    const q = { wide: o.wide ?? 0.52, gap: o.gap ?? 0.2, bounce: 0.02, slant: o.slant ?? 0.06 }, L = width(s, h, q);
    write(g, s, x - (o.right ? L : o.mid ? L / 2 : 0), y, h, q, p => { p(false); pen(g, col, h * (o.fat ?? 0.12)); g.stroke(); }); return L;
  }
  const DRINK = {                                 // drawings, in a box 2 wide and 3 high centred on 0
    bottle: g => { g.moveTo(-0.2, -1.4); g.lineTo(0.2, -1.4); g.lineTo(0.2, -0.7); g.quadraticCurveTo(0.55, -0.45, 0.55, 0); g.lineTo(0.55, 1.4); g.lineTo(-0.55, 1.4); g.lineTo(-0.55, 0); g.quadraticCurveTo(-0.55, -0.45, -0.2, -0.7); g.closePath(); g.moveTo(-0.55, 0.2); g.lineTo(0.55, 0.2); g.moveTo(-0.55, 0.95); g.lineTo(0.55, 0.95); g.moveTo(-0.3, 0.58); g.lineTo(0.3, 0.58); },
    grapes: g => { for (const [x, y] of [[-0.6, 0], [0, 0], [0.6, 0], [-0.3, 0.5], [0.3, 0.5], [0, 1]]) { g.moveTo(x + 0.3, y); g.arc(x, y, 0.3, 0, TAU); } g.moveTo(0, -0.3); g.quadraticCurveTo(0.1, -0.9, 0.5, -1); },
    pint: g => { g.moveTo(-0.7, -1); g.lineTo(-0.5, 1.3); g.lineTo(0.5, 1.3); g.lineTo(0.7, -1); g.moveTo(-0.8, -0.9); g.bezierCurveTo(-1.1, -1.6, -0.4, -1.6, -0.3, -1.35); g.bezierCurveTo(-0.1, -1.8, 0.4, -1.7, 0.35, -1.35); g.bezierCurveTo(0.9, -1.5, 1, -1, 0.7, -0.9); g.lineTo(-0.8, -0.9); for (const [x, y] of [[-0.2, 0.2], [0.2, -0.3], [0, 0.8]]) { g.moveTo(x + 0.08, y); g.arc(x, y, 0.08, 0, TAU); } },
    tumbler: g => { g.moveTo(-0.8, -0.8); g.lineTo(-0.65, 0.9); g.lineTo(0.65, 0.9); g.lineTo(0.8, -0.8); g.closePath(); g.moveTo(-0.74, -0.2); g.lineTo(0.74, -0.2); g.rect(-0.45, -0.1, 0.45, 0.42); g.rect(0.05, 0.15, 0.42, 0.42); },
    shots: g => { for (const s of [-1, 1]) { g.moveTo(s * 0.12, -0.35); g.lineTo(s * 0.4, 0.6); g.lineTo(s * 0.95, 0.42); g.lineTo(s * 0.85, -0.55); g.closePath(); } for (const a of [-0.5, 0, 0.5]) { g.moveTo(a * 0.7, -0.75); g.lineTo(a * 1.3, -1.25); } },
    cup: g => { g.moveTo(-0.8, 0); g.quadraticCurveTo(-0.7, 1, 0, 1); g.quadraticCurveTo(0.7, 1, 0.8, 0); g.closePath(); g.moveTo(0.75, 0.2); g.bezierCurveTo(1.4, 0.1, 1.2, 0.8, 0.6, 0.7); g.moveTo(-1, 1.15); g.lineTo(1, 1.15); for (const x of [-0.35, 0.05, 0.45]) { g.moveTo(x, -0.25); g.bezierCurveTo(x - 0.3, -0.6, x + 0.3, -0.8, x, -1.2); } },
    molotov: g => { g.moveTo(-0.18, -0.5); g.lineTo(0.18, -0.5); g.lineTo(0.18, -0.1); g.quadraticCurveTo(0.45, 0.05, 0.45, 0.4); g.lineTo(0.45, 1.5); g.lineTo(-0.45, 1.5); g.lineTo(-0.45, 0.4); g.quadraticCurveTo(-0.45, 0.05, -0.18, -0.1); g.closePath(); g.moveTo(-0.15, -0.55); g.bezierCurveTo(-0.7, -0.9, -0.2, -1.2, -0.1, -1.7); g.bezierCurveTo(0.3, -1.3, 0.6, -1, 0.18, -0.55); g.moveTo(-0.45, 0.7); g.lineTo(0.45, 0.7); },
    plug: g => { for (const x of [-0.5, 0.5]) { g.moveTo(x - 0.25, 0.6); g.lineTo(x - 0.18, -0.4); g.quadraticCurveTo(x, -0.8, x + 0.18, -0.4); g.lineTo(x + 0.25, 0.6); g.closePath(); } },
  };
  const draw = (g, n, x, y, s, col, w = 0.09, rot = 0) => { g.save(); g.translate(x, y); g.rotate(rot); g.scale(s, s); pen(g, col, w); g.beginPath(); DRINK[n](g); g.stroke(); g.restore(); };
  function board(g, w, h, edge) { g.fillStyle = "#17181a"; g.fillRect(0, 0, w, h); for (let k = 0; k < 40; k++) { g.fillStyle = "#ffffff"; g.globalAlpha = 0.012; g.fillRect(rnd(-0.1, 1) * w, rnd(0, h), rnd(100, 500), rnd(10, 80)); } g.globalAlpha = 1; if (edge) { pen(g, edge, 5); g.strokeRect(16, 16, w - 32, h - 32); } }
  const list = (g, rows, x0, x1, y, h, lh, col, price = col) => rows.forEach(([a, ...p], k) => { lettering(g, a, x0, y + k * lh, h, col); p.forEach((q, i) => lettering(g, q, x1 - (p.length - 1 - i) * h * 2.6, y + k * lh, h, price, { right: 1 })); });

  // the Makhno's board, laid out like the one in the photo on usine.ch: white paint, capitals, drawings between the lists.
  // (The real one is headed with the bar's name; Seb wants no club names, so it isn't here)
  const menuMakhno = () => canvas(2048, 560, g => {
    const c = "#f4f1e8"; board(g, 2048, 560, c);
    lettering(g, "BIERES", 70, 60, 54, c, { fat: 0.17 }); lettering(g, "3DL", 372, 74, 30, c, { right: 1 }); lettering(g, "5DL", 470, 74, 30, c, { right: 1 });
    list(g, [["PRESSION", "4.-", "6.-"], ["BLANCHE", "5.-", "8.-"], ["AMBREE", "5.-", "8.-"], ["IPA", "5.-", "8.-"], ["PANACHE", "4.-", "6.-"]], 70, 470, 146, 32, 58, c); draw(g, "pint", 160, 478, 36, c, 0.12); draw(g, "pint", 260, 482, 32, c, 0.12, 0.12); g.translate(0, -122);
    draw(g, "bottle", 580, 300, 66, c); draw(g, "grapes", 672, 356, 40, c, 0.13); lettering(g, "VINS", 660, 200, 50, c, { fat: 0.17 }); list(g, [["ROUGE BLANC", "3.-"], ["KIR", "4.-"]], 740, 1010, 278, 28, 50, c);
    lettering(g, "SPIRITUEUX", 640, 420, 46, c, { fat: 0.17 }); draw(g, "tumbler", 575, 540, 52, c); list(g, [["PASTIS", "5.-"], ["ABSINTHE", "5.-"], ["SUZE", "5.-"]], 660, 960, 494, 28, 48, c);
    lettering(g, "ALCOOLS FORTS", 1070, 204, 46, c, { fat: 0.17 }); draw(g, "bottle", 1110, 356, 60, c); list(g, [["GIN VODKA RHUM", "8.-"], ["+ JUS OU SODA", "9.-"], ["+ MATE", "12.-"]], 1175, 1530, 280, 26, 48, c);
    lettering(g, "SHOTS", 1190, 452, 46, c, { fat: 0.17 }); draw(g, "shots", 1080, 555, 58, c); list(g, [["AU CHOIX", "5.-"], ["RHUM ARRANGE", "5.-"]], 1180, 1500, 528, 28, 50, c);
    lettering(g, "SANS ALCOOL", 1660, 190, 46, c, { fat: 0.17 }); draw(g, "cup", 1600, 236, 40, c, 0.11); draw(g, "molotov", 1598, 500, 80, c, 0.07, 0.12);
    list(g, [["CAFE THE", "2.50"], ["CHOCOLAT", "3.-"], ["MATE", "5.-"], ["GINGEMBRE", "4.-"], ["THE FROID", "3.-"], ["JUS DE POMME", "4.-"], ["SIROP", "1.-"], ["EAU", "0.-"]], 1690, 1990, 264, 26, 46, c);
  });
  // the Rez: a long plank over the bar, paint pens
  const menuRez = () => canvas(2048, 432, g => {
    board(g, 2048, 432); g.fillStyle = "#0e0f10"; for (const y of [143, 287]) g.fillRect(0, y, 2048, 4);
    const W = "#f4f1e8", Y = "#f2c418", R = "#e8432e", B = "#7ac8c0";
    [["BIERES", Y, [["BLONDE 3DL", "4.-"], ["BLONDE 5DL", "6.-"], ["ARTISANALE", "7.-"], ["SANS ALCOOL", "4.-"]], "pint"], ["VINS", R, [["ROUGE", "4.-"], ["BLANC", "4.-"], ["LA BOUTEILLE", "25.-"], ["CIDRE", "5.-"]], "bottle"], ["FORTS", Y, [["LE VERRE", "8.-"], ["LE SHOT", "5.-"], ["AVEC MATE", "10.-"], ["DOUBLE", "NON"]], "tumbler"], ["DOUX", B, [["MATE", "5.-"], ["COLA", "4.-"], ["SIROP", "1.-"], ["EAU", "0.-"]], "cup"]]
      .forEach(([t, col, rows, d], k) => { const x = 50 + k * 500; lettering(g, t, x + 90, 36, 74, col, { fat: 0.2, slant: 0.12 }); draw(g, d, x + 35, 78, 34, W, 0.12); list(g, rows, x, x + 430, 150, 36, 58, W, col); });
    lettering(g, "BOUCHONS D'OREILLES GRATUITS", 150, 388, 30, W); draw(g, "plug", 95, 402, 26, R, 0.16); lettering(g, "GOBELET CONSIGNE 2.-", 1040, 388, 30, Y); lettering(g, "PAS DE CARTE!", 1960, 384, 34, R, { right: 1, fat: 0.17 });
  });
  // the Zoo: three boards in fluorescent pen, they glow under the black light
  const menuZoo = () => [["#ff5ac0", "BIERES", [["PRESSION", "5.-"], ["BOUTEILLE", "6.-"], ["SANS ALCOOL", "4.-"]], "pint", "bolt"], ["#6affc0", "MATE & CO", [["MATE", "5.-"], ["MATE VODKA", "11.-"], ["COLA", "4.-"], ["EAU", "0.-"]], "bottle", "eye"], ["#ffd84a", "FORTS", [["VERRE", "10.-"], ["SHOT", "5.-"], ["ABSINTHE", "8.-"]], "shots", "star"]].map(([c, t, rows, d, s]) => canvas(640, 448, g => {
    board(g, 640, 448, c); lettering(g, t, 60, 48, 76, c, { fat: 0.18, slant: 0.14 }); list(g, rows, 60, 440, 168, 38, 62, "#f0f4ff", c); draw(g, d, 535, 250, 62, c, 0.09, 0.1); sign(g, s, 560, 84, 32, "#f0f4ff", 0.16);
  }));

  return { wall, stickers, posters, menuMakhno, menuRez, menuZoo };
}
