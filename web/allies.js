// Sky-signal allies, in the street shooter (shooter.js). Searchlights stand at four corners of town (Cornavin, the
// Bourg-de-Four, rue de Carouge, the Eaux-Vives). Walk into one and it throws an emblem on the clouds: a honeycomb with
// a bee and two crossed sabres, the call for the kung-fu masters. One of four of them answers at random and drops out of
// the sky beside you, ninja-movie style (a long fall with somersaults, slow motion at the end, a three-point landing,
// a title card), then fights the Nazis with you for one minute and leaps back into the clouds:
//  - GZA, "le génie du sabre": a katana, slashes everyone in front of him
//  - METHOD MAN, "le poing de fer": huge, bare fists, knocks them flying, every fourth blow a ground pound
//  - ODB, "la morsure d'acier": wild hair, steel teeth, bites
//  - GHOSTFACE, "l'ombre rapide": a ninja who dashes from one villain to the next faster than the eye
// They are original cartoon characters (fan tribute names only, no likeness). The allies leap over the rooftops in
// arcs (no path finding), so they reach the villains anywhere round you. They can't be hurt.

const SWITCHES = [                     // SITG CAD_ADRESSE points; the light is put on the nearest wall at run time
  ["CORNAVIN", 2499969.50, 1118429.78],          // place de Cornavin 3
  ["BOURG-DE-FOUR", 2500492.34, 1117400.82],     // place du Bourg-de-Four 1
  ["CAROUGE", 2500016.65, 1116685.85],           // rue de Carouge 50
  ["EAUX-VIVES", 2501053.39, 1117582.98],        // place des Eaux-Vives 1
];
const STAY = 60;                       // s an ally fights with you
const COOL = 25;                       // s before a light can call again after the ally has left
const SKY = { up: 330, out: 150, size: 200 };    // the emblem on the clouds: height, distance out from the wall, size (m)
const CINE = { look: 2.3, fall: 2.4, land: 4.7, end: 7.8 };   // s: timeline of the arrival

// colours
const C = {
  skinA: 0x5a3a24, skinB: 0x4a2e1c, skinC: 0x5c3a22, skinD: 0x4e3020, eye: 0x0c0a08, mouth: 0x2a1410, beard: 0x17120e,
  gi: 0x1c1c22, giT: 0x3a3a48, sash: 0xb0201c, hakama: 0x26262e, sandal: 0x8a6a40, straw: 0xc8a860, strawD: 0x8a6a38,
  blade: 0xe4eaf0, gold: 0xc8a030, grip: 0x2a1a10,
  tank: 0x26262a, cargo: 0x4a5040, boot: 0x1a1a1a, wrap: 0xeeeee6, red: 0xc42a20,
  purple: 0x6a2a9a, purpleD: 0x4e1e74, white: 0xf2f2ee, hair: 0x141010, silver: 0xd8dde2,
  ninja: 0x1e3a2c, ninjaD: 0x13261c, scarf: 0xe0a020,
};

// ---------------------------------------------------------------- the four masters
const leg = (pants, shoe, w = 0.09, extra = []) => [[-w, -0.82, -w - 0.01, w, 0, w + 0.01, pants], [-w - 0.01, -0.9, -w - 0.01, w + 0.01, -0.82, w + 0.08, shoe], ...extra];
const arm = (sleeve, skin, hand = skin, k = 1) => [[-0.07 * k, -0.3, -0.07 * k, 0.07 * k, 0.04, 0.07 * k, sleeve], [-0.06 * k, -0.5, -0.06 * k, 0.06 * k, -0.3, 0.06 * k, skin],
  [-0.068 * k, -0.62, -0.068 * k, 0.068 * k, -0.5, 0.068 * k, hand]];
const eyes = (y = 0.18, z = 0.15) => [[-0.095, y, z, -0.04, y + 0.04, z + 0.012, C.eye], [0.04, y, z, 0.095, y + 0.04, z + 0.012, C.eye]];
const DEFS = {
  gza: {
    name: "GZA", title: "LE GENIE DU SABRE", col: "#e4eaf0", scale: 1, hip: 0.12, sh: 0.32, speed: 17,
    cool: 0.42, reach: 2.5, dmg: 3, arc: 0.2, hitAt: 0.55, atkT: 0.4,
    lines: ["LA LAME EST AFFUTEE", "UN SEUL TRAIT", "LE SABRE NE MENT PAS", "TRANCHE!", "L'ACIER PENSE VITE"],
    torso: [[-0.25, 0, -0.14, 0.25, 0.58, 0.14, C.gi], [-0.12, 0.24, 0.14, -0.02, 0.56, 0.152, C.giT], [0.02, 0.24, 0.14, 0.12, 0.56, 0.152, C.giT],
      [-0.02, 0.4, 0.14, 0.02, 0.56, 0.146, C.skinA], [-0.26, 0.02, -0.15, 0.26, 0.13, 0.15, C.sash], [0.12, -0.22, 0.15, 0.2, 0.05, 0.165, C.sash],
      [-0.31, -0.06, -0.4, -0.26, 0.02, 0.42, C.gi], [-0.31, -0.065, 0.32, -0.26, 0.025, 0.36, C.gold]],                  // scabbard on the left hip
    head: [[-0.06, 0, -0.06, 0.06, 0.04, 0.06, C.skinA], [-0.15, 0.03, -0.15, 0.15, 0.33, 0.15, C.skinA], ...eyes(),
      [-0.12, 0.03, 0.12, 0.12, 0.1, 0.165, C.beard], [-0.07, 0.11, 0.15, 0.07, 0.13, 0.165, C.beard], [-0.03, 0.14, 0.15, 0.03, 0.18, 0.18, 0x3e2818],
      [-0.155, 0.3, -0.155, 0.155, 0.34, 0.155, C.strawD],                                                                 // the straw hat
      [-0.42, 0.33, -0.42, 0.42, 0.36, 0.42, C.straw], [-0.3, 0.36, -0.3, 0.3, 0.41, 0.3, C.straw], [-0.18, 0.41, -0.18, 0.18, 0.46, 0.18, C.straw],
      [-0.07, 0.46, -0.07, 0.07, 0.5, 0.07, C.strawD]],
    arm: s => arm(C.gi, C.skinA, C.skinA, 1.15),
    leg: s => leg(C.hakama, C.sandal, 0.12),
    weapon: [[-0.026, -0.03, -0.22, 0.026, 0.03, 0.04, C.grip], [-0.065, -0.065, 0.04, 0.065, 0.065, 0.065, C.gold],
      [-0.012, -0.036, 0.065, 0.012, 0.036, 1.02, C.blade], [-0.012, -0.02, 1.02, 0.012, 0.03, 1.1, C.blade]],
  },
  meth: {
    name: "METHOD MAN", title: "LE POING DE FER", col: "#ff6a3a", scale: 1.32, hip: 0.14, sh: 0.41, speed: 15,
    cool: 0.5, reach: 2.2, dmg: 3, hitAt: 0.5, atkT: 0.36,
    lines: ["LES POINGS PARLENT", "BOUM, C'EST MOI", "QUI EST LE SUIVANT?", "UN POUR TOUS", "TROP FACILE"],
    torso: [[-0.32, 0, -0.17, 0.32, 0.6, 0.17, C.tank], [-0.33, 0, -0.18, 0.33, 0.07, 0.18, C.boot], [-0.05, 0.005, 0.18, 0.05, 0.065, 0.19, C.gold],
      [-0.32, 0.46, -0.17, -0.18, 0.6, 0.17, C.skinB], [0.18, 0.46, -0.17, 0.32, 0.6, 0.17, C.skinB], [-0.08, 0.5, 0.17, 0.08, 0.6, 0.18, C.skinB]],
    head: [[-0.07, 0, -0.07, 0.07, 0.04, 0.07, C.skinB], [-0.15, 0.03, -0.15, 0.15, 0.33, 0.15, C.skinB], ...eyes(),
      [-0.12, 0.165, 0.15, -0.03, 0.18, 0.165, C.beard], [0.03, 0.165, 0.15, 0.12, 0.18, 0.165, C.beard],           // heavy brows
      [-0.05, 0.03, 0.15, 0.05, 0.08, 0.17, C.beard], [-0.06, 0.09, 0.15, 0.06, 0.105, 0.162, C.mouth],
      [-0.155, 0.22, -0.155, 0.155, 0.27, 0.155, C.red], [-0.04, 0.16, -0.22, 0.04, 0.26, -0.15, C.red]],                // red bandana, knot behind
    arm: s => [[-0.095, -0.32, -0.095, 0.095, 0.06, 0.095, C.skinB], [-0.085, -0.52, -0.085, 0.085, -0.3, 0.085, C.skinB],
      [-0.11, -0.7, -0.11, 0.11, -0.5, 0.11, C.wrap]],
    leg: s => leg(C.cargo, C.boot, 0.11, [[s * 0.11, -0.5, -0.06, s * 0.13, -0.3, 0.06, C.cargo]]),
  },
  odb: {
    name: "ODB", title: "LA MORSURE D'ACIER", col: "#c27aff", scale: 1, hip: 0.12, sh: 0.32, speed: 17,
    cool: 0.55, reach: 1.6, dmg: 3, hitAt: 0.6, atkT: 0.42,
    lines: ["CROC CROC!", "J'AI FAIM!", "DENTS EN ACIER!", "MIAM, DU FACHO", "GRRR!", "ENCORE UN!"],
    torso: [[-0.25, 0, -0.14, 0.25, 0.58, 0.14, C.purple], [-0.1, 0.04, 0.14, 0.1, 0.54, 0.152, C.white],
      [-0.12, 0.04, 0.14, -0.1, 0.56, 0.16, C.white], [0.1, 0.04, 0.14, 0.12, 0.56, 0.16, C.white]],
    head: [[-0.06, 0, -0.06, 0.06, 0.04, 0.06, C.skinC], [-0.15, 0.09, -0.15, 0.15, 0.33, 0.15, C.skinC], ...eyes(0.2),
      [-0.11, 0.25, 0.15, -0.03, 0.27, 0.165, C.hair], [0.03, 0.24, 0.15, 0.11, 0.26, 0.165, C.hair],
      [-0.09, 0.09, 0.15, 0.09, 0.12, 0.17, C.silver],                                                                     // upper steel teeth
      [-0.25, 0.28, -0.25, 0.25, 0.52, 0.1, C.hair], [-0.3, 0.06, -0.22, -0.14, 0.42, 0.08, C.hair], [0.14, 0.06, -0.22, 0.3, 0.42, 0.08, C.hair],
      [-0.17, 0.3, 0.1, 0.17, 0.4, 0.19, C.hair], [-0.12, 0.48, -0.14, 0.16, 0.62, 0.12, C.hair], [-0.2, 0.4, 0.0, -0.04, 0.56, 0.17, C.hair], [0.08, 0.42, -0.04, 0.22, 0.6, 0.16, C.hair]],
    jaw: [[-0.14, -0.07, 0, 0.14, 0, 0.255, C.skinC], [-0.09, -0.005, 0.215, 0.09, 0.025, 0.25, C.silver], [-0.13, -0.08, 0.15, 0.13, -0.04, 0.265, C.beard]],
    arm: s => [[-0.075, -0.3, -0.075, 0.075, 0.04, 0.075, C.purple], [s * 0.075 - 0.01, -0.3, -0.02, s * 0.075 + 0.01, 0.04, 0.02, C.white],
      [-0.06, -0.5, -0.06, 0.06, -0.3, 0.06, C.purple], [-0.066, -0.62, -0.066, 0.066, -0.5, 0.066, C.skinC]],
    leg: s => leg(C.purpleD, C.white, 0.1, [[s * 0.1, -0.8, -0.02, s * 0.11, 0, 0.02, C.white]]),
  },
  ghost: {
    name: "GHOSTFACE", title: "L'OMBRE RAPIDE", col: "#e0a020", scale: 1, hip: 0.11, sh: 0.31, speed: 22, dash: true,
    cool: 0.16, reach: 1.7, dmg: 2, hitAt: 0.5, atkT: 0.16,
    lines: ["TROP LENT!", "DEJA PASSE", "TU M'AS VU?", "VENT DU SUD", "PERSONNE NE ME SUIT"],
    torso: [[-0.24, 0, -0.13, 0.24, 0.56, 0.13, C.ninja], [-0.245, 0.05, -0.135, 0.245, 0.13, 0.135, C.ninjaD],
      [-0.17, 0.5, -0.16, 0.17, 0.6, 0.16, C.scarf], [-0.05, 0.12, -0.3, 0.05, 0.56, -0.15, C.scarf],
      [-0.12, 0.2, 0.13, 0.12, 0.48, 0.14, C.ninjaD]],
    head: [[-0.16, 0.0, -0.16, 0.16, 0.35, 0.16, C.ninjaD], [-0.12, 0.17, 0.16, 0.12, 0.23, 0.166, C.skinD],
      [-0.09, 0.185, 0.166, -0.04, 0.215, 0.172, C.eye], [0.04, 0.185, 0.166, 0.09, 0.215, 0.172, C.eye],
      [-0.165, 0.27, -0.165, 0.165, 0.3, 0.165, C.scarf], [-0.03, 0.2, -0.32, 0.03, 0.3, -0.16, C.scarf]],                 // headband and its tails
    arm: s => arm(C.ninja, C.ninjaD, C.ninjaD).concat([[-0.065, -0.48, -0.065, 0.065, -0.4, 0.065, C.scarf]]),
    leg: s => leg(C.ninja, C.ninjaD, 0.09, [[-0.095, -0.62, -0.095, 0.095, -0.4, 0.095, C.ninjaD]]),
  },
};
const ORDER = ["gza", "meth", "odb", "ghost"];

// ---------------------------------------------------------------- the emblem: honeycomb, bee, two crossed sabres
// `img`: an emblem image of your own (web/data/emblem.png, if it is there), drawn as a shadow in the light like the bee
function drawEmblem(g, S, light = true, img = null) {
  const c = S / 2;
  if (light) {
    const rg = g.createRadialGradient(c, c, S * 0.05, c, c, S * 0.5);
    rg.addColorStop(0, "rgba(255,240,170,0.97)"); rg.addColorStop(0.62, "rgba(255,226,120,0.92)");
    rg.addColorStop(0.8, "rgba(255,210,90,0.45)"); rg.addColorStop(1, "rgba(255,200,80,0)");
    g.fillStyle = rg; g.beginPath(); g.ellipse(c, c, S * 0.5, S * 0.42, 0, 0, 2 * Math.PI); g.fill();
  }
  const ink = light ? "rgba(14,10,6,0.93)" : "#15181a", gap = light ? "rgba(255,232,140,0.95)" : "#f2c418";
  if (img) {
    const k = (light ? 0.66 : 0.8) * S / Math.max(img.width, img.height), w = img.width * k, h = img.height * k;
    const t = document.createElement("canvas"); t.width = Math.ceil(w); t.height = Math.ceil(h); const tg = t.getContext("2d");
    tg.drawImage(img, 0, 0, w, h); tg.globalCompositeOperation = "source-in"; tg.fillStyle = ink; tg.fillRect(0, 0, w, h);
    g.drawImage(t, c - w / 2, c - h / 2);
    return;
  }
  g.fillStyle = ink; g.strokeStyle = ink; g.lineCap = "round";
  // two crossed sabres behind the comb
  for (const s of [-1, 1]) {
    g.save(); g.translate(c, c); g.rotate(s * 0.72);
    g.fillRect(-S * 0.012, -S * 0.36, S * 0.024, S * 0.56);                        // blade
    g.beginPath(); g.moveTo(-S * 0.012, -S * 0.36); g.lineTo(0, -S * 0.4); g.lineTo(S * 0.012, -S * 0.36); g.fill();
    g.fillRect(-S * 0.045, S * 0.2, S * 0.09, S * 0.022);                           // guard
    g.fillRect(-S * 0.016, S * 0.222, S * 0.032, S * 0.12);                         // grip
    g.restore();
  }
  // the honeycomb hexagon
  const hex = r => { g.beginPath(); for (let k = 0; k < 6; k++) { const a = Math.PI / 6 + k * Math.PI / 3; g[k ? "lineTo" : "moveTo"](c + r * Math.cos(a), c + r * Math.sin(a)); } g.closePath(); };
  hex(S * 0.25); g.fill();
  g.fillStyle = gap; hex(S * 0.215); g.fill();
  // the bee, flying up
  g.fillStyle = ink;
  g.beginPath(); g.ellipse(c - S * 0.085, c - S * 0.03, S * 0.085, S * 0.04, -0.5, 0, 2 * Math.PI); g.fill();       // wings
  g.beginPath(); g.ellipse(c + S * 0.085, c - S * 0.03, S * 0.085, S * 0.04, 0.5, 0, 2 * Math.PI); g.fill();
  g.fillStyle = gap;
  g.beginPath(); g.ellipse(c - S * 0.085, c - S * 0.03, S * 0.06, S * 0.022, -0.5, 0, 2 * Math.PI); g.fill();
  g.beginPath(); g.ellipse(c + S * 0.085, c - S * 0.03, S * 0.06, S * 0.022, 0.5, 0, 2 * Math.PI); g.fill();
  g.fillStyle = ink;
  g.beginPath(); g.ellipse(c, c + S * 0.04, S * 0.05, S * 0.085, 0, 0, 2 * Math.PI); g.fill();                         // abdomen
  g.beginPath(); g.arc(c, c - S * 0.075, S * 0.035, 0, 2 * Math.PI); g.fill();                                          // head
  g.beginPath(); g.moveTo(c - S * 0.018, c + S * 0.115); g.lineTo(c, c + S * 0.165); g.lineTo(c + S * 0.018, c + S * 0.115); g.fill();   // sting
  g.fillStyle = gap;
  for (const y of [0.01, 0.05, 0.09]) g.fillRect(c - S * 0.06, c + S * (y - 0.006), S * 0.12, S * 0.014);              // stripes
  g.lineWidth = S * 0.01; g.strokeStyle = ink;
  for (const s of [-1, 1]) { g.beginPath(); g.moveTo(c + s * S * 0.012, c - S * 0.105); g.quadraticCurveTo(c + s * S * 0.03, c - S * 0.15, c + s * S * 0.06, c - S * 0.15); g.stroke(); }
}

const CSS = `
.santa.shoot .kfbars{position:absolute;inset:0;pointer-events:none;z-index:3}
.santa.shoot .kfbars i{position:absolute;left:0;right:0;height:0;background:#000;transition:height .45s}
.santa.shoot .kfbars i:first-child{top:0}.santa.shoot .kfbars i:last-child{bottom:0}
.santa.shoot .kfbars.on i{height:12%}
.santa.shoot.kfcine :is(.smap,.sbtnbar,.sweap,.scross,.sbar,.shealth,.sboost,.kfhud){visibility:hidden}
.santa.shoot .kftitle{position:absolute;left:0;right:0;top:66%;display:flex;flex-direction:column;align-items:center;gap:16px;
  transform:translateY(-10%);pointer-events:none;z-index:4;opacity:0;transition:opacity .25s}
.santa.shoot .kftitle.on{opacity:1}
.santa.shoot .kftitle .sun{position:absolute;width:min(34vmin,300px);height:min(34vmin,300px);border-radius:50%;background:#c4221a;
  top:50%;left:50%;transform:translate(-50%,-50%) scale(.2);transition:transform .5s cubic-bezier(.2,1.6,.4,1);opacity:.92}
.santa.shoot .kftitle.on .sun{transform:translate(-50%,-50%) scale(1)}
.santa.shoot .kftitle b{position:relative;font:400 clamp(26px,6vw,72px)/1 var(--px);color:#fff6dc;letter-spacing:.06em;
  text-shadow:4px 4px 0 #000,-2px -2px 0 #000;transform:translateX(-40vw);transition:transform .35s cubic-bezier(.2,1.3,.4,1)}
.santa.shoot .kftitle span{position:relative;font:clamp(11px,1.6vw,16px)/1 var(--px);color:#f2c418;text-shadow:3px 3px 0 #000;
  transform:translateX(40vw);transition:transform .35s .12s cubic-bezier(.2,1.3,.4,1)}
.santa.shoot .kftitle.on b,.santa.shoot .kftitle.on span{transform:none}
.santa.shoot .kfhud{position:absolute;left:20px;bottom:112px;display:flex;align-items:baseline;gap:10px}
.santa.shoot .kfhud b{font:400 20px/1 var(--px);color:var(--cream);text-shadow:3px 3px 0 #031f29}
.santa.shoot .kfhud.low b{animation:sblink .5s steps(1) infinite}
.santa.shoot.touch .kfhud{left:auto;right:calc(150px + env(safe-area-inset-right));bottom:76px}
`;

export function makeAllies(G) {
  const { THREE, scene, camera, rnd, clamp, pl } = G;
  const TOUCH = G.touch;
  const geos = [], mats = [], texs = [];
  const mat = G.toon();
  const mk = list => { const g = G.vox(list.map(([a, b, c, d, e, f, col]) => [Math.min(a, d), Math.min(b, e), Math.min(c, f), Math.max(a, d), Math.max(b, e), Math.max(c, f), col])); geos.push(g); const m = new THREE.Mesh(g, mat); m.castShadow = true; return m; };
  const style = document.createElement("style"); style.textContent = CSS; document.head.appendChild(style);

  // emblem texture (one, shared by every sky sign) and a small one for the plates on the lights
  const embCv = document.createElement("canvas"); embCv.width = embCv.height = 512;
  const plateCv = document.createElement("canvas"); plateCv.width = 128; plateCv.height = 160;
  const iconCv = document.createElement("canvas"); iconCv.width = iconCv.height = 64;
  function paintEmblems(img) {
    const e = embCv.getContext("2d"); e.clearRect(0, 0, 512, 512); drawEmblem(e, 512, true, img);
    const g = plateCv.getContext("2d");
    g.fillStyle = "#15181a"; g.fillRect(0, 0, 128, 160); g.fillStyle = "#f2c418"; g.fillRect(5, 5, 118, 150);
    g.save(); g.translate(14, 8); drawEmblem(g, 100, false, img); g.restore();
    g.fillStyle = "#15181a"; g.font = "bold 20px monospace"; g.textAlign = "center"; g.fillText("SIGNAL", 64, 128);
    g.font = "bold 11px monospace"; g.fillText("APPEL AUX MAITRES", 64, 145);
    // the map icon: the emblem in black on a yellow disc with a dark rim
    const m = iconCv.getContext("2d"); m.clearRect(0, 0, 64, 64);
    m.fillStyle = "#15181a"; m.beginPath(); m.arc(32, 32, 31, 0, 2 * Math.PI); m.fill();
    m.fillStyle = "#f2c418"; m.beginPath(); m.arc(32, 32, 27, 0, 2 * Math.PI); m.fill();
    m.save(); m.translate(5, 5); drawEmblem(m, 54, false, img); m.restore();
  }
  paintEmblems(null);
  const embTex = new THREE.CanvasTexture(embCv), plateTex = new THREE.CanvasTexture(plateCv);
  for (const t of [embTex, plateTex]) { t.colorSpace = THREE.SRGBColorSpace; texs.push(t); }
  {                                      // your own emblem, if web/data/emblem.png exists
    const img = new Image();
    img.onload = () => { paintEmblems(img); embTex.needsUpdate = plateTex.needsUpdate = true; };
    img.src = "data/emblem.png";
  }

  // ------------------------------------------------------------ the searchlights
  function wallSpot(ax, az) {            // nearest walkable spot against a wall, and the wall's outward normal
    let best = null;
    for (let d = 0; d <= 10 && !best; d += 0.25) for (let k = 0, n = Math.max(1, Math.round(d * 12)); k < n; k++) {
      const t = k / n * 2 * Math.PI, x = ax + Math.cos(t) * d, z = az + Math.sin(t) * d;
      if (!G.free(x, z)) continue;
      let nx = 0, nz = 0;
      for (let j = 0; j < 16; j++) { const a = j / 16 * 2 * Math.PI; if (!G.free(x + Math.cos(a) * 1.2, z + Math.sin(a) * 1.2)) { nx -= Math.cos(a); nz -= Math.sin(a); } }
      if (Math.hypot(nx, nz) > 0.5) { const L = Math.hypot(nx, nz); best = { x, z, nx: nx / L, nz: nz / L }; break; }
    }
    best ??= { x: ax, z: az, nx: 0, nz: 1 };
    let t = 0; while (t < 2 && G.free(best.x - best.nx * t, best.z - best.nz * t)) t += 0.05;
    // stand the light 0.7 m out from the wall
    const x = best.x - best.nx * (t - 0.7), z = best.z - best.nz * (t - 0.7);
    return { x, z, nx: best.nx, nz: best.nz, y: G.surfaceAt(x, z) };
  }
  const beamMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  mats.push(beamMat);
  const beamGeo = (() => {                // a cone, 1 m long along +y, bright at the lamp, faint at the clouds
    const g = new THREE.CylinderGeometry(1, 0.004, 1, 28, 6, true);
    const P = g.attributes.position, col = [];
    for (let i = 0; i < P.count; i++) { const k = (0.5 - P.getY(i)); const v = 0.06 + 0.5 * k ** 2.2; col.push(v, v * 0.92, v * 0.6); }
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); geos.push(g); return g;
  })();
  const lights = SWITCHES.map(([label, e, n]) => {
    const [ax, az] = G.lv(e, n), s = wallSpot(ax, az);
    const root = new THREE.Group();
    // a theatre searchlight on a little trolley: base, yoke, drum, lens
    root.add(mk([[-0.35, 0, -0.3, 0.35, 0.12, 0.3, 0x2a2e32], [-0.3, 0.12, -0.25, 0.3, 0.2, 0.25, 0x3a4046],
      [-0.33, 0.2, -0.05, -0.27, 0.95, 0.05, 0x8a9096], [0.27, 0.2, -0.05, 0.33, 0.95, 0.05, 0x8a9096]]));
    const head = new THREE.Group(); head.position.set(0, 0.85, 0); root.add(head);
    head.add(mk([[-0.26, -0.26, -0.36, 0.26, 0.26, 0.3, 0x30363c], [-0.28, -0.28, 0.24, 0.28, 0.28, 0.32, 0x8a9096],
      [-0.08, 0.26, -0.3, 0.08, 0.34, 0.1, 0x8a9096], [-0.27, -0.27, -0.4, 0.27, 0.27, -0.36, 0x1a1e22]]));
    const lensMat = new THREE.MeshBasicMaterial({ color: 0x55504a }); mats.push(lensMat);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.24, 20), lensMat); geos.push(lens.geometry);
    lens.position.z = 0.325; head.add(lens);
    const plateM = new THREE.MeshBasicMaterial({ map: plateTex }); mats.push(plateM);
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.45), plateM); geos.push(plate.geometry);
    plate.position.set(0, 0.48, 0.255); root.add(plate);
    root.position.set(s.x, s.y, s.z);
    root.rotation.y = Math.atan2(s.nx, s.nz);           // facing out of the wall
    scene.add(root);
    // the sign on the clouds, out from the wall and up
    const sky = new THREE.Vector3(s.x + s.nx * SKY.out, s.y + SKY.up, s.z + s.nz * SKY.out);
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: embTex, transparent: true, depthWrite: false, fog: false, opacity: 0 }));
    mats.push(spr.material); spr.scale.set(SKY.size, SKY.size, 1); spr.position.copy(sky); spr.visible = false; spr.renderOrder = 2; scene.add(spr);
    const beam = new THREE.Mesh(beamGeo, beamMat.clone()); mats.push(beam.material); beam.visible = false; beam.renderOrder = 1; scene.add(beam);
    // aim the drum at the sign
    const lamp = new THREE.Vector3(s.x, s.y + 0.85, s.z), dir = sky.clone().sub(lamp), L = dir.length(); dir.normalize();
    const loc = dir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), -root.rotation.y);
    head.rotation.x = -Math.atan2(loc.y, loc.z);
    beam.position.copy(lamp).addScaledVector(dir, L / 2);
    beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    beam.scale.set(SKY.size * 0.36, L, SKY.size * 0.36);
    return { label, s, root, head, lens, lensMat, sky, spr, beam, lamp, front: { x: s.x + s.nx * 0.9, z: s.z + s.nz * 0.9 }, on: 0, want: 0, cool: 0, away: true, greeted: false };
  });

  // ------------------------------------------------------------ the masters' rigs
  function makeRig(D) {
    const root = new THREE.Group(), spin = new THREE.Group(), inner = new THREE.Group();
    spin.position.y = 0.9; inner.position.y = -0.9; root.add(spin); spin.add(inner);
    const legs = [], arms = [];
    for (const s of [-1, 1]) { const p = new THREE.Group(); p.position.set(s * D.hip, 0.9, 0); p.add(mk(D.leg(s))); inner.add(p); legs.push(p); }
    const torso = new THREE.Group(); torso.position.set(0, 0.9, 0); torso.add(mk(D.torso)); inner.add(torso);
    for (const s of [-1, 1]) { const p = new THREE.Group(); p.position.set(s * D.sh, 0.52, 0); p.add(mk(D.arm(s))); torso.add(p); arms.push(p); }
    const head = new THREE.Group(); head.position.set(0, 0.56, 0); head.add(mk(D.head)); torso.add(head);
    let jaw = null;
    if (D.jaw) { jaw = new THREE.Group(); jaw.position.set(0, 0.09, -0.1); jaw.add(mk(D.jaw)); head.add(jaw); }
    if (D.weapon) { const w = mk(D.weapon); w.position.set(0, -0.56, 0); arms[1].add(w); }
    root.scale.setScalar(D.scale); root.visible = false; scene.add(root);
    return { root, spin, inner, legs, arms, torso, head, jaw };
  }
  const rigs = Object.fromEntries(ORDER.map(k => [k, makeRig(DEFS[k])]));

  // effects: a slash arc, a ground ring (pound / landing), a crack on the ground
  const slashMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
  const slash = new THREE.Mesh(new THREE.RingGeometry(1.5, 2.5, 24, 1, -1.1, 2.2), slashMat); geos.push(slash.geometry); mats.push(slashMat);
  slash.visible = false; scene.add(slash);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xfff0c0, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 40), ringMat); ring.rotation.x = -Math.PI / 2; geos.push(ring.geometry); mats.push(ringMat);
  ring.visible = false; scene.add(ring);
  const crackMat = new THREE.MeshBasicMaterial({ color: 0x1a1410, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
  const crack = (() => {                  // a star of dark cracks, flat on the ground
    const P = [];
    for (let k = 0; k < 9; k++) {
      let a = k / 9 * 2 * Math.PI + rnd(-0.2, 0.2), r = 0.3, x = Math.cos(a) * 0.3, z = Math.sin(a) * 0.3;
      for (let j = 0; j < 4; j++) {
        const r2 = r + rnd(0.5, 0.9), a2 = a + rnd(-0.35, 0.35), x2 = Math.cos(a2) * r2, z2 = Math.sin(a2) * r2, w = 0.07 * (1 - j / 4) + 0.02;
        const nx = -(z2 - z), nz = x2 - x, L = Math.hypot(nx, nz) || 1;
        P.push(x + nx / L * w, 0, z + nz / L * w, x2, 0, z2, x - nx / L * w, 0, z - nz / L * w);
        x = x2; z = z2; r = r2; a = a2;
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); geos.push(g);
    const m = new THREE.Mesh(g, crackMat); m.visible = false; m.renderOrder = 1; scene.add(m); mats.push(crackMat); return m;
  })();
  const fx = { slashT: 0, ringT: 0, ringR: 1, crackT: 0 };

  // overlays: letterbox, title card, the countdown
  const bars = document.createElement("div"); bars.className = "kfbars"; bars.innerHTML = "<i></i><i></i>"; G.layer.appendChild(bars);
  const title = document.createElement("div"); title.className = "kftitle"; title.innerHTML = `<div class="sun"></div><b></b><span></span>`; G.layer.appendChild(title);
  const hud = document.createElement("div"); hud.className = "kfhud"; hud.hidden = true; hud.innerHTML = `<span class="slab"></span><b></b>`; G.layer.appendChild(hud);

  // ------------------------------------------------------------ sounds
  const pan = (x, z) => G.panOf(x, z);
  const S = {
    clunk() { G.tone(140, 0.12, 0.3, "square"); G.noise(0.1, 1800, 600, 1, 0.3); G.tone(55, 1.2, 0.08, "sawtooth", 0.1); },
    gong() {
      G.tone(98, 4, 0.42, "sine", 0, 0, 92); G.tone(147, 3, 0.16, "sine", 0, 0, 140); G.tone(233, 2.4, 0.1, "sine"); G.tone(370, 1.6, 0.06, "sine");
      G.noise(0.5, 3500, 900, 1, 0.12);
    },
    whoosh() { G.noise(2.2, 250, 3200, 2.5, 0.3); G.noise(2.2, 400, 5000, 4, 0.12, "bandpass", 0, 0.3); },
    impact() { G.noise(0.9, 1400, 60, 0.7, 1, "lowpass"); G.tone(60, 0.8, 0.6, "sine", 0, 0, 28); G.noise(0.4, 4000, 1200, 1, 0.25, "bandpass", 0, 0.05); },
    riff() {                             // a little pentatonic flourish on a plucked string and a flute
      const N = [329.6, 392, 440, 493.9, 587.3, 659.3];
      [0, 1, 2, 4, 3, 5].forEach((k, i) => { G.tone(N[k], 0.22, 0.12, "sawtooth", i * 0.085); G.tone(N[k] * 2, 0.12, 0.04, "square", i * 0.085); });
      G.tone(N[5] * 2, 1.1, 0.07, "triangle", 0.55, 0, N[4] * 2);
      G.noise(0.3, 6000, 2000, 2, 0.12, "highpass", 0, 0.5);
    },
    slash(x, z) { G.noise(0.2, 7000, 2500, 1.5, 0.35, "highpass", pan(x, z)); G.tone(2600, 0.3, 0.05, "sine", 0, pan(x, z), 3400); },
    punch(x, z, big) { G.noise(big ? 0.4 : 0.14, big ? 900 : 700, 80, 1, big ? 0.8 : 0.5, "lowpass", pan(x, z)); if (big) G.tone(48, 0.5, 0.4, "sine", 0, pan(x, z), 30); },
    chomp(x, z) { G.noise(0.05, 2600, 1600, 2, 0.45, "bandpass", pan(x, z)); G.noise(0.05, 2600, 1600, 2, 0.45, "bandpass", pan(x, z), 0.09); G.tone(1800, 0.12, 0.06, "square", 0.02, pan(x, z), 2600); },
    dash(x, z) { G.noise(0.16, 1200, 6000, 3, 0.22, "bandpass", pan(x, z)); },
    hop(x, z) { G.noise(0.5, 400, 2200, 2, 0.18, "bandpass", pan(x, z)); },
  };

  // ------------------------------------------------------------ state
  let A = null;                          // the ally on duty
  let cine = null;                       // the arrival
  let last = null;                       // the last master called (the next one is another)
  let calls = 0;
  const UP = new THREE.Vector3(0, 1, 0), tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpV = new THREE.Vector3();
  const eHas = e => G.enemies().includes(e);

  function pickMaster(force) {
    if (force && DEFS[force]) return force;
    const pool = ORDER.filter(k => k !== last);
    return pool[(Math.random() * pool.length) | 0];
  }
  function call(L, force) {              // walk into a light: it goes on and somebody answers
    const key = pickMaster(force); last = key; calls++;
    const D = DEFS[key], R = rigs[key];
    L.want = 1; L.cool = 0;
    S.clunk();
    // where the master lands: open ground a few metres from you, towards the light's front
    const [lx, lz] = G.standSpot(pl.x + L.s.nx * 5, pl.z + L.s.nz * 5);
    A = { key, D, R, L, x: L.sky.x, z: L.sky.z, y: L.sky.y, yaw: 0, st: "cine", t: STAY, ph: 0, runV: 0, flip: 0, crouch: 0, poseK: 0,
      cool: 0, atk: null, target: null, retT: 0, leap: null, blocked: 0, hits: 0, kills: 0, lineT: 3, side: 1, land: { x: lx, z: lz, y: G.surfaceAt(lx, lz) } };
    R.root.visible = false;
    const cam0 = { p: camera.position.clone(), q: camera.quaternion.clone(), fov: camera.fov };
    // the camera for the fall: low, a few metres off the landing spot, on your side of it
    let dx = pl.x - lx, dz = pl.z - lz, dl = Math.hypot(dx, dz);
    if (dl < 0.5) { dx = L.s.nx; dz = L.s.nz; dl = 1; }
    dx /= dl; dz /= dl;
    let cp = null;
    for (const [d, side] of [[5, 2], [5, -2], [4, 0], [3, 2.5], [3, -2.5], [2.5, 0]]) {
      const x = lx + dx * d - dz * side, z = lz + dz * d + dx * side;
      if (G.free(x, z)) { cp = new THREE.Vector3(x, G.surfaceAt(x, z) + 0.6, z); break; }
    }
    cp ??= new THREE.Vector3(pl.x, G.surfaceAt(pl.x, pl.z) + 0.6, pl.z);
    cine = { t: 0, now0: performance.now(), cam0, cp, said: {}, fixed: null };
    G.startCine();
    bars.classList.add("on"); G.layer.classList.add("kfcine");
    title.querySelector("b").textContent = D.name; title.querySelector("span").textContent = D.title;
  }

  // pose: run cycle, flips, crouch, attacks, the hero pose
  function pose(a, dt) {
    const R = a.R, D = a.D;
    if (a.runV > 0.5) a.ph += dt * (5 + a.runV * 0.7); else a.ph += dt * 2;
    const run = clamp(a.runV / 6, 0, 1), sw = Math.sin(a.ph) * 0.95 * run, idle = (1 - run) * Math.sin(a.ph) * 0.04;
    R.legs[0].rotation.set(sw - a.crouch * 1.1, 0, 0); R.legs[1].rotation.set(-sw - a.crouch * 0.4, 0, 0);
    R.arms[0].rotation.set(-sw * 0.8, 0, -0.12 - a.crouch * 0.3); R.arms[1].rotation.set(sw * 0.8, 0, 0.12 + a.crouch * 0.3);
    R.torso.rotation.set(run * 0.25 + a.crouch * 0.5, 0, 0); R.head.rotation.set(-a.crouch * 0.4, 0, 0);
    R.inner.position.y = -0.9 - a.crouch * 0.42 + idle; R.spin.position.y = 0.9 + (a.hopY || 0);
    R.spin.rotation.x = a.flip;
    if (R.jaw) R.jaw.rotation.x = 0.05;
    if (a.st === "leap" && a.leap && !D.dash) {          // tucked in the somersault
      const tuck = Math.sin(Math.PI * clamp(a.leap.t / a.leap.T, 0, 1));
      R.legs[0].rotation.x = R.legs[1].rotation.x = -1.6 * tuck; R.arms[0].rotation.x = R.arms[1].rotation.x = -1.2 * tuck;
    }
    if (a.st === "leap" && D.dash) {                     // the dash: bent forward, arms back
      R.torso.rotation.x = 0.7; R.arms[0].rotation.x = R.arms[1].rotation.x = 1.3; R.legs[0].rotation.x = 0.9; R.legs[1].rotation.x = -0.9;
    }
    if (a.poseK > 0) {                                   // the hero pose (title card)
      const k = a.poseK;
      if (a.key === "gza") { R.arms[1].rotation.x = -1.35 * k; R.arms[0].rotation.x = -1.2 * k; R.arms[0].rotation.z = 0.45 * k; R.torso.rotation.y = -0.3 * k; }
      if (a.key === "meth") { R.arms[0].rotation.z = -2.3 * k; R.arms[1].rotation.z = 2.3 * k; R.arms[0].rotation.x = R.arms[1].rotation.x = -0.3 * k; }
      if (a.key === "odb") { R.arms[0].rotation.z = -1.3 * k; R.arms[1].rotation.z = 1.3 * k; R.jaw.rotation.x = 0.55 * k; R.head.rotation.z = 0.25 * k; }
      if (a.key === "ghost") { R.arms[1].rotation.x = -1.55 * k; R.arms[0].rotation.x = -0.6 * k; R.legs[0].rotation.x = 0.5 * k; R.legs[1].rotation.x = -0.5 * k; R.inner.position.y -= 0.2 * k; }
    }
    const t = a.atk; if (!t) return;
    const k = clamp(t.k, 0, 1), s = Math.sin(Math.PI * k);
    if (a.key === "gza") {
      const up = k < 0.4 ? -2.8 * (k / 0.4) : -2.8 + 3.3 * (1 - (1 - (k - 0.4) / 0.6) ** 3);
      R.arms[1].rotation.x = up; R.arms[0].rotation.x = up * 0.9; R.arms[0].rotation.z = 0.35;
      R.torso.rotation.x = k > 0.4 ? 0.35 * s : 0; R.torso.rotation.y = (k - 0.5) * 0.6 * t.dir;
    } else if (a.key === "meth") {
      if (t.pound) {
        const up = k < 0.5 ? -3 * (k / 0.5) : -3 + 2.8 * ((k - 0.5) / 0.5);
        R.arms[0].rotation.x = R.arms[1].rotation.x = up; R.spin.position.y = 0.9 + 1.4 * Math.sin(Math.PI * Math.min(1, k / 0.75));
      } else {
        const A2 = R.arms[t.side > 0 ? 1 : 0]; A2.rotation.x = -1.6 * s; A2.rotation.z = 0;
        R.torso.rotation.y = -t.side * 0.45 * s;
      }
    } else if (a.key === "odb") {
      R.torso.rotation.x = 0.75 * s; R.arms[0].rotation.x = R.arms[1].rotation.x = -1.3 * s;
      R.arms[0].rotation.z = -0.4 * s; R.arms[1].rotation.z = 0.4 * s;
      R.jaw.rotation.x = k < 0.55 ? 0.65 * (k / 0.55) : 0.65 * Math.max(0, 1 - (k - 0.55) / 0.15);
    } else if (a.key === "ghost") {
      if (t.side > 0) { R.legs[1].rotation.x = -1.7 * s; R.torso.rotation.x = -0.25 * s; }
      else { R.arms[0].rotation.x = -2.2 * s; R.torso.rotation.y = 0.5 * s; }
    }
  }
  function place(a) {
    const R = a.R;
    R.root.position.set(a.x, a.y, a.z); R.root.rotation.y = a.yaw;
  }

  // ------------------------------------------------------------ fighting
  function pickTarget(a) {
    let best = null, bd = 1e9;
    for (const e of G.enemies()) {
      if (Math.hypot(e.x - pl.x, e.z - pl.z) > 160) continue;      // the ones that matter to you
      const d = Math.hypot(e.x - a.x, e.z - a.z) + (e === a.target ? -4 : 0);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }
  const leapT = d => 0.35 + d / 40;    // s for a leap of d m
  function startLeap(a, x, z, dash) {
    const y1 = G.surfaceAt(x, z), d = Math.hypot(x - a.x, z - a.z);
    const T = dash ? 0.08 + d / 55 : leapT(d), h = dash ? Math.min(2, 0.4 + d * 0.04) : clamp(3 + d * 0.38, 3, 36);
    a.leap = { x0: a.x, y0: a.y, z0: a.z, x1: x, y1, z1: z, T, t: 0, h };
    a.st = "leap"; a.yaw = Math.atan2(x - a.x, z - a.z);
    if (dash) S.dash(a.x, a.z); else S.hop(a.x, a.z);
  }
  function stepLeap(a, dt) {
    const L = a.leap; L.t += dt;
    const u = clamp(L.t / L.T, 0, 1);
    const px = a.x, py = a.y, pz = a.z;
    a.x = L.x0 + (L.x1 - L.x0) * u; a.z = L.z0 + (L.z1 - L.z0) * u;
    a.y = L.y0 + (L.y1 - L.y0) * u + L.h * 4 * u * (1 - u);
    a.flip = a.D.dash ? 0 : 2 * Math.PI * (u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2);
    // a trail: shadows for the ninja, light for the others
    const n = TOUCH ? 1 : 3;
    for (let k = 0; k < n; k++) {
      const f = Math.random();
      G.emit(px + (a.x - px) * f + rnd(-0.2, 0.2), py + (a.y - py) * f + rnd(0.4, 1.6) * a.D.scale, pz + (a.z - pz) * f + rnd(-0.2, 0.2), 0, 0.3, 0,
        a.D.dash ? (Math.random() < 0.6 ? C.ninjaD : C.scarf) : (Math.random() < 0.5 ? 0xfff0c0 : parseInt(a.D.col.slice(1), 16)), a.D.dash ? 0.3 : 0.45, 0, false);
    }
    if (u >= 1) {
      a.leap = null; a.flip = 0; a.st = "idle"; a.y = L.y1;
      if (!a.D.dash && L.h > 6) { a.crouch = 0.8; dust(a.x, a.y, a.z, 14, 2.5); }
    }
  }
  function dust(x, y, z, n, sp) {
    for (let k = 0; k < (TOUCH ? n / 2 : n); k++) { const t = rnd(0, 6.2832); G.emit(x + Math.cos(t) * 0.4, y + 0.1, z + Math.sin(t) * 0.4, Math.cos(t) * sp * rnd(0.5, 1), rnd(0.3, 1.2), Math.sin(t) * sp * rnd(0.5, 1), Math.random() < 0.5 ? 0xb8ad98 : 0x8a8070, rnd(0.5, 1), 1, false); }
  }
  function startAttack(a, e) {
    a.yaw = Math.atan2(e.x - a.x, e.z - a.z);
    a.hits++;
    const pound = a.key === "meth" && a.hits % 4 === 0;
    a.atk = { k: 0, T: pound ? 0.8 : a.D.atkT, e, done: false, pound, side: (a.side = -a.side), dir: a.side };
    a.cool = a.D.cool + (pound ? 0.3 : 0);
  }
  function strike(a) {                   // the blow lands
    const t = a.atk, D = a.D, fx_ = Math.sin(a.yaw), fz_ = Math.cos(a.yaw);
    const hit = (e, d, kb, stun = 0.6) => { const dx = e.x - a.x, dz = e.z - a.z, L = Math.hypot(dx, dz) || 1; G.damage(e, d, dx / L * kb, dz / L * kb, stun); if (!eHas(e)) killed(a); };
    if (a.key === "gza") {
      fx.slashT = 0.16; slash.position.set(a.x, a.y + 1.15 * D.scale, a.z); slash.rotation.set(0, a.yaw - Math.PI / 2, 0); slash.rotateX(-Math.PI / 2 + 0.25 * t.dir);
      S.slash(a.x, a.z);
      for (const e of [...G.enemies()]) {
        const dx = e.x - a.x, dz = e.z - a.z, d = Math.hypot(dx, dz);
        if (d < D.reach && (dx * fx_ + dz * fz_) / (d || 1) > D.arc - 0.2) {
          hit(e, D.dmg, 2.5);
          for (let k = 0; k < 8; k++) G.emit(e.x, e.y + 1.2, e.z, fz_ * rnd(-3, 3), rnd(1, 3), -fx_ * rnd(-3, 3), 0xeef4ff, 0.25, 0, false);
        }
      }
    } else if (a.key === "meth") {
      if (t.pound) {
        S.punch(a.x, a.z, true); fx.ringT = 0.5; fx.ringR = 7; ring.position.set(a.x, a.y + 0.08, a.z); pl.shake = Math.max(pl.shake, 0.18);
        dust(a.x, a.y, a.z, 30, 6);
        for (const e of [...G.enemies()]) if (Math.hypot(e.x - a.x, e.z - a.z) < 6.5) hit(e, 4, 14, 1.2);
        G.pop("POUND DE FER!", "small");
      } else {
        S.punch(a.x, a.z, false);
        const e = t.e;
        if (eHas(e) && Math.hypot(e.x - a.x, e.z - a.z) < D.reach + 0.9) {
          hit(e, D.dmg, 16, 1);
          for (let k = 0; k < 6; k++) G.emit(e.x, e.y + 1.3, e.z, fx_ * rnd(1, 4) + rnd(-1, 1), rnd(1, 3), fz_ * rnd(1, 4) + rnd(-1, 1), 0xfff0c0, 0.25, 0, false);
        }
      }
    } else if (a.key === "odb") {
      const e = t.e;
      S.chomp(a.x, a.z);
      if (eHas(e) && Math.hypot(e.x - a.x, e.z - a.z) < D.reach + 0.9) {
        hit(e, D.dmg, 1.5, 0.9);
        for (let k = 0; k < 6; k++) G.emit(e.x, e.y + 1.4, e.z, rnd(-2, 2), rnd(1, 3), rnd(-2, 2), Math.random() < 0.5 ? C.silver : 0xffffff, 0.3, 4, false);
        if (Math.random() < 0.4) G.pop("CHOMP!", "small");
      }
    } else {
      const e = t.e;
      if (eHas(e) && Math.hypot(e.x - a.x, e.z - a.z) < D.reach + 0.5) { hit(e, D.dmg, 6, 0.8); G.tone(900 + rnd(0, 400), 0.05, 0.08, "square", 0, pan(a.x, a.z)); }
    }
  }
  function killed(a) {
    a.kills++;
    if ((a.lineT <= 0 || a.kills === 1) && Math.random() < 0.6) { a.lineT = rnd(3, 6); G.pop(`${a.D.name}: ${a.D.lines[(Math.random() * a.D.lines.length) | 0]}`, "small"); }
  }

  function fight(a, dt) {
    a.lineT -= dt; a.cool -= dt; a.crouch = Math.max(0, a.crouch - dt * 2.5);
    if (a.atk) {                         // finishing a blow
      a.atk.k += dt / a.atk.T;
      if (!a.atk.done && a.atk.k >= (a.atk.pound ? 0.78 : a.D.hitAt)) { a.atk.done = true; strike(a); }
      if (a.atk.k >= 1) a.atk = null;
      a.runV = 0; return;
    }
    if (a.st === "leap") { stepLeap(a, dt); a.runV = 0; return; }
    if ((a.retT -= dt) <= 0 || (a.target && !eHas(a.target))) { a.retT = 0.25; a.target = pickTarget(a); }
    const e = a.target;
    let gx, gz, close = false;
    if (e) {
      const d = Math.hypot(e.x - a.x, e.z - a.z);
      if (d < a.D.reach) {
        a.yaw = Math.atan2(e.x - a.x, e.z - a.z); a.runV = 0;
        if (a.cool <= 0) startAttack(a, e);
        return;
      }
      // the spot next to it, on our side
      const ux = (a.x - e.x) / (d || 1), uz = (a.z - e.z) / (d || 1);
      // where it will be when we land: villains run at you (skins at up to ~10 m/s), so lead them
      let ex = e.x, ez = e.z;
      if (!e.patrol && (e.walk || 0) > 0.5) {
        const T = a.D.dash ? 0.08 + d / 55 : leapT(d), px = pl.x - e.x, pz = pl.z - e.z, pd = Math.hypot(px, pz) || 1;
        const lead = Math.min(e.walk * T, Math.max(0, pd - 1.5));
        if (G.free(e.x + px / pd * lead, e.z + pz / pd * lead)) { ex = e.x + px / pd * lead; ez = e.z + pz / pd * lead; }
      }
      gx = ex + ux * a.D.reach * 0.55; gz = ez + uz * a.D.reach * 0.55;
      if (!G.free(gx, gz)) [gx, gz] = G.standSpot(gx, gz);
      if (d > (a.D.dash ? 3 : 5) || a.blocked > 0.35) { a.blocked = 0; startLeap(a, gx, gz, a.D.dash); return; }
    } else {
      // nobody round: stay by you, a little ahead on the right, looking where you look
      const hx = Math.sin(G.yaw()), hz = -Math.cos(G.yaw());
      gx = pl.x + hx * 2.5 - hz * 1.8; gz = pl.z + hz * 2.5 + hx * 1.8;
      const d = Math.hypot(gx - a.x, gz - a.z);
      if (d > 22 || a.blocked > 0.5) {
        a.blocked = 0;
        if (!G.free(gx, gz)) [gx, gz] = G.standSpot(gx, gz);
        startLeap(a, gx, gz, a.D.dash); return;
      }
      close = d < 1;
      if (close) { a.runV = Math.max(0, a.runV - dt * 30); a.yaw += Math.atan2(Math.sin(Math.atan2(hx, hz) - a.yaw), Math.cos(Math.atan2(hx, hz) - a.yaw)) * Math.min(1, dt * 4); return; }
    }
    // run there
    const dx = gx - a.x, dz = gz - a.z, d = Math.hypot(dx, dz), v = Math.min(a.D.speed, d * 4);
    const nx = a.x + dx / d * v * dt, nz = a.z + dz / d * v * dt;
    if (G.free(nx, nz)) { a.x = nx; a.z = nz; a.blocked = Math.max(0, a.blocked - dt); a.runV = v; }
    else { a.blocked += dt; a.runV = 0; }
    let dy = Math.atan2(dx, dz) - a.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); a.yaw += dy * Math.min(1, dt * 12);
    a.y += (G.surfaceAt(a.x, a.z) - a.y) * Math.min(1, dt * 12);
  }

  function leave(a) {                    // time is up: one last leap, straight up into the clouds
    a.st = "leave"; a.atk = null;
    a.leap = { x0: a.x, y0: a.y, z0: a.z, x1: a.L.sky.x, y1: a.L.sky.y, z1: a.L.sky.z, T: 2.6, t: 0, h: 20 };
    S.hop(a.x, a.z); S.gong();
    G.banner(`${a.D.name} REPART`, `${a.kills} NAZI${a.kills > 1 ? "S" : ""} AU TAPIS · MERCI MAITRE!`, 2600, "rocket");
    hud.hidden = true;
  }
  function stepLeave(a, dt) {
    const L = a.leap; L.t += dt;
    const u = clamp(L.t / L.T, 0, 1), e = u * u;
    a.x = L.x0 + (L.x1 - L.x0) * e; a.z = L.z0 + (L.z1 - L.z0) * e; a.y = L.y0 + (L.y1 - L.y0) * e + L.h * Math.sin(Math.PI * u);
    a.flip += dt * 9; a.runV = 0;
    for (let k = 0; k < (TOUCH ? 1 : 3); k++) G.emit(a.x + rnd(-0.3, 0.3), a.y + rnd(0.3, 1.6), a.z + rnd(-0.3, 0.3), 0, 0, 0, Math.random() < 0.5 ? 0xfff0c0 : parseInt(a.D.col.slice(1), 16), 0.6, 0, false);
    if (u >= 1) { a.R.root.visible = false; a.L.want = 0; a.L.cool = COOL; A = null; }
  }

  // ------------------------------------------------------------ the arrival (mode "allies": this file has the camera)
  function cineTick(dt, now) {
    const c = cine; if (!c || !A) return;
    const a = A, D = a.D, L = a.L, land = a.land;
    c.t = c.fixed ?? (performance.now() - c.now0) / 1000; const t = c.t;
    frame(dt, now);
    let P, look, fov = 70;
    if (t < CINE.look) {
      // 1: the light goes on; you look up at the sign on the clouds
      if (!c.said.gong && t > 0.45) { c.said.gong = true; S.gong(); }
      const k = clamp((t - 0.2) / 1.5, 0, 1), e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
      tmpM.lookAt(c.cam0.p, L.sky, UP); tmpQ.setFromRotationMatrix(tmpM);
      camera.position.copy(c.cam0.p);
      camera.quaternion.slerpQuaternions(c.cam0.q, tmpQ, e);
      fov = 70 - 18 * e;
      look = L.sky;
    } else {
      // 2: cut to the ground; he comes out of the sign, somersaulting, slower and slower
      if (!c.said.cut) { c.said.cut = true; G.flash(0x000000, 0.7); S.whoosh(); a.R.root.visible = true; }
      const u = clamp((t - CINE.look) / CINE.fall, 0, 1), s = 1 - (1 - u) ** 2.4;
      if (t < CINE.land) {
        const px = a.x, py = a.y, pz = a.z;
        a.x = L.sky.x + (land.x - L.sky.x) * s; a.z = L.sky.z + (land.z - L.sky.z) * s; a.y = L.sky.y + (land.y - L.sky.y) * s;
        a.flip = 6 * Math.PI * s; a.crouch = 0; a.runV = 0;
        a.yaw = Math.atan2(c.cp.x - land.x, c.cp.z - land.z);
        const n = TOUCH ? 2 : 6;
        for (let k = 0; k < n; k++) {
          const f = Math.random();
          G.emit(px + (a.x - px) * f + rnd(-0.3, 0.3), py + (a.y - py) * f + rnd(0.3, 1.8), pz + (a.z - pz) * f + rnd(-0.3, 0.3), 0, 0, 0,
            Math.random() < 0.5 ? 0xfff0c0 : parseInt(D.col.slice(1), 16), 0.7, 0, false);
        }
      } else {
        if (!c.said.land) {               // 3: the landing: one knee and a fist on the ground, the street cracks
          c.said.land = true; a.x = land.x; a.z = land.z; a.y = land.y; a.flip = 0; a.crouch = 1;
          S.impact(); G.flash(0xffffff, 0.35); dust(a.x, a.y, a.z, 60, 7);
          fx.ringT = 0.6; fx.ringR = 9; ring.position.set(a.x, a.y + 0.08, a.z);
          fx.crackT = 4; crack.position.set(a.x, a.y + 0.04, a.z); crack.scale.setScalar(D.scale * 1.3); crack.rotation.y = rnd(0, 6.28);
          for (const e of [...G.enemies()]) if (Math.hypot(e.x - a.x, e.z - a.z) < 7) { const dx = e.x - a.x, dz = e.z - a.z, l = Math.hypot(dx, dz) || 1; G.damage(e, 3, dx / l * 14, dz / l * 14, 1.2); }
        }
        const r = clamp((t - CINE.land - 0.5) / 0.6, 0, 1);         // he gets up, then the pose
        a.crouch = 1 - r; a.poseK = clamp((t - CINE.land - 0.9) / 0.35, 0, 1);
        if (!c.said.title && t > CINE.land + 0.6) { c.said.title = true; title.classList.add("on"); S.riff(); }
        if (!c.said.off && t > CINE.end - 0.9) { c.said.off = true; title.classList.remove("on"); }
      }
      place(a); pose(a, dt);
      // camera: low by the landing spot, following him down; after the landing it swings round him
      const sc = D.scale;
      if (t < CINE.land + 0.3) {
        P = c.cp.clone(); look = tmpV.set(a.x, a.y + 1 * sc, a.z);
        fov = 55 - 15 * clamp((t - CINE.look) / CINE.fall, 0, 1);
        if (t > CINE.land) P.add(new THREE.Vector3(rnd(-0.12, 0.12), rnd(-0.12, 0.12), rnd(-0.12, 0.12)));
      } else {
        const k = clamp((t - CINE.land - 0.3) / (CINE.end - CINE.land - 0.8), 0, 1), e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
        const a0 = Math.atan2(c.cp.x - land.x, c.cp.z - land.z), ang = a0 + 0.9 * e, rad = (4.6 - 0.9 * e) * sc;
        let px = land.x + Math.sin(ang) * rad, pz = land.z + Math.cos(ang) * rad;
        P = new THREE.Vector3(px, land.y + (0.5 + 0.9 * e) * sc, pz);
        look = tmpV.set(land.x, land.y + (1.0 + 0.3 * e) * sc, land.z);
        fov = 55;
      }
      camera.position.copy(P);
      tmpM.lookAt(P, look, UP); camera.quaternion.setFromRotationMatrix(tmpM);
    }
    if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = fov; camera.updateProjectionMatrix(); }
    camera.updateMatrixWorld();
    G.controls.target.set(land.x, land.y, land.z);
    if (t >= CINE.end) {                // 4: back to your eyes; he fights for a minute
      cine = null; bars.classList.remove("on"); G.layer.classList.remove("kfcine"); title.classList.remove("on");
      a.st = "idle"; a.poseK = 0; a.crouch = 0; a.t = STAY;
      camera.fov = 70; camera.updateProjectionMatrix();
      G.flash(0x000000, 0.8); G.endCine();
      hud.hidden = false; hud.querySelector(".slab").textContent = D.name; hud.querySelector("b").textContent = STAY;
      G.banner(`${D.name} EST LA!`, "UNE MINUTE POUR NETTOYER LE QUARTIER", 2200, "boom");
    }
  }

  // ------------------------------------------------------------ per frame: lights, sky, effects
  function frame(dt, now) {
    const si = G.sunInfo?.(), day = si ? clamp((si.el + 4) / 14, 0, 1) : 0.5;
    for (const L of lights) {
      L.cool = Math.max(0, L.cool - dt);
      // switch on: a flicker, then steady; off: fades
      const target = L.want;
      if (target > L.on) L.on = Math.min(1, L.on + dt * 1.6); else L.on = Math.max(0, L.on - dt * 0.5);
      const flick = L.on > 0 && L.on < 0.6 ? (Math.random() < 0.35 ? 0.2 : 1) : 1, v = L.on * flick;
      L.lensMat.color.setRGB(0.33 + 0.67 * v, 0.31 + 0.66 * v, 0.29 + 0.4 * v);
      L.beam.visible = L.spr.visible = v > 0.01;
      L.beam.material.opacity = v * (0.55 + 0.45 * (1 - day));
      L.spr.material.opacity = v * (0.9 + 0.1 * (1 - day));
      L.spr.material.rotation = Math.sin(now / 2600) * 0.03;
    }
    if (fx.slashT > 0) { fx.slashT -= dt; slash.visible = true; slashMat.opacity = clamp(fx.slashT / 0.16, 0, 1) * 0.9; } else slash.visible = false;
    if (fx.ringT > 0) { fx.ringT -= dt; ring.visible = true; const k = 1 - fx.ringT / 0.5; ring.scale.setScalar(0.5 + fx.ringR * k); ringMat.opacity = 0.7 * (1 - k); } else ring.visible = false;
    if (fx.crackT > 0) { fx.crackT -= dt; crack.visible = true; crackMat.opacity = 0.8 * clamp(fx.crackT / 1.5, 0, 1); } else crack.visible = false;
  }

  // ------------------------------------------------------------ per frame (play)
  let hidden = false;
  function update(dt, now) {
    if (G.past()) { hide(true); return; }
    hide(false);
    if (!cine) frame(dt, now);
    const play = G.mode() === "play";
    for (const L of lights) {
      const d = Math.hypot(L.front.x - pl.x, L.front.z - pl.z);
      if (d > 2.5) L.away = true;
      if (!L.greeted && d < 7) { L.greeted = true; G.pop("PROJECTEUR: APPEL AUX MAITRES DU KUNG-FU", "small"); }
      if (d > 30) L.greeted = false;
      if (play && dt > 0 && L.away && d < 1.3 && !cine) {
        L.away = false;
        if (A) G.pop(`${A.D.name} EST DEJA LA`, "small");
        else if (L.cool > 0) G.pop(`LE PROJECTEUR REFROIDIT · ${Math.ceil(L.cool)} S`, "small");
        else { call(L); return; }
      }
    }
    const a = A;
    if (!a || cine) return;
    if (dt > 0) {
      if (a.st === "leave") stepLeave(a, dt);
      else {
        const was = Math.ceil(a.t); a.t -= dt;
        if (Math.ceil(a.t) !== was) { hud.querySelector("b").textContent = Math.max(0, Math.ceil(a.t)); hud.classList.toggle("low", a.t < 10); }
        if (a.t <= 0) leave(a); else fight(a, dt);
      }
    }
    if (A) { place(a); pose(a, dt); }
  }
  function hide(h) {
    if (h === hidden) return; hidden = h;
    for (const L of lights) { L.root.visible = !h; if (h) L.beam.visible = L.spr.visible = false; }
    if (h && A) { if (cine) { cine = null; bars.classList.remove("on"); G.layer.classList.remove("kfcine"); title.classList.remove("on"); G.endCine(); } finish(); }
  }
  function finish() {                    // the ally goes at once (new game, 1840, quit)
    if (A) { A.R.root.visible = false; A.L.want = 0; A = null; }
    hud.hidden = true;
  }
  function reset() {
    if (cine) { cine = null; bars.classList.remove("on"); G.layer.classList.remove("kfcine"); title.classList.remove("on"); }
    finish();
    for (const L of lights) { L.want = L.on = 0; L.cool = 0; L.away = true; L.greeted = false; L.beam.visible = L.spr.visible = false; }
    fx.slashT = fx.ringT = fx.crackT = 0; slash.visible = ring.visible = crack.visible = false;
  }

  return {
    update, cineTick, reset, hide: () => hide(true),
    get active() { return !!cine; }, get ally() { return A; },
    places: lights.map(L => [" SIGNAL", L.s.x, L.s.z, "#f2c418"]),
    big(px, pz, g, dpr) { const r = 12 * dpr; for (const L of lights) g.drawImage(iconCv, px(L.s.x) - r, pz(L.s.z) - r, 2 * r, 2 * r); },
    // minimap: icon(x, z, canvas, px) draws an upright image there; big map: big(px, pz, g, dpr) after the labels
    dots(dot, icon) {
      for (const L of lights) if (Math.hypot(L.s.x - pl.x, L.s.z - pl.z) < 260) { if (icon) icon(L.s.x, L.s.z, iconCv, 20); else dot(L.s.x, L.s.z, "#f2c418", 4); }
      if (A && A.R.root.visible) dot(A.x, A.z, A.D.col, 5);
    },
    debug: {
      lights, rigs, DEFS, get A() { return A; }, get cine() { return cine; },
      call(i = 0, key) { const L = lights[i]; if (!A && !cine) call(L, key); },
      at(t) { if (cine) cine.fixed = t; },
      skip(to) { if (cine) { cine.fixed = null; cine.now0 = performance.now() - (to ?? CINE.end - 0.01) * 1000; } },
      time(s) { if (A) A.t = s; },
      teleport(i = 0) { const L = lights[i]; G.place(L.front.x + L.s.nx * 2, L.front.z + L.s.nz * 2, Math.atan2(-L.s.nx, L.s.nz)); },
    },
    dispose() {
      reset();
      for (const L of lights) { scene.remove(L.root); scene.remove(L.beam); scene.remove(L.spr); }
      for (const R of Object.values(rigs)) scene.remove(R.root);
      for (const o of [slash, ring, crack]) scene.remove(o);
      for (const g of geos) g.dispose(); for (const m of mats) m.dispose(); for (const t of texs) t.dispose();
      bars.remove(); title.remove(); hud.remove(); style.remove();
    },
  };
}
