// "Shoot the Nazi!" street shooter: on foot through the 3D city from Plainpalais, endless waves of blocky cartoon Nazi
// villains (le Chef, SS, skinheads). Beer on café terraces heals; two special weapons are hidden at L'Usine (place des
// Volontaires) and L'Écurie (rue de Montbrillant). An original game in the old-school shooter genre, same 8-bit look
// as the Santa mode. Plugs into view3d.js through setGame()/gameCtx(); loaded only when the game is opened.
//
// Performance (lessons from santa.js): no CSS overlays or filters over the canvas (the hit flash and scanlines are in
// the WebGL ink pass), villains/mugs are instanced, nothing in the city is rebuilt while you walk or turn.

import { toLV95 } from "./view3d.js";
import { startSkate } from "./skate.js";
import { makeSwans } from "./swans.js";
import { makeBalloons } from "./balloons.js";
import { makeTomatoes } from "./tomatoes.js";
import { makeSpit } from "./spit.js";
import { makeFishing } from "./fishing.js";
import { makeGolf } from "./golf.js";
import { makeBrawl } from "./brawl.js";
import { createStargaze } from "./stargaze.js";
import { createJetLaunch } from "./jetlaunch.js";
import { makePoliticians } from "./politicians.js";
import { makeBank } from "./bank.js";
import { makePaquis } from "./paquis.js";
import { makeBatie } from "./batie.js";
import { makeSoup } from "./soup.js";
import { makeVolcano } from "./volcano.js";
import { makeArtamis } from "./artamis.js";
import { makeAllies } from "./allies.js";
import { makeSoundSystem } from "./soundsystem.js";
import { makeGranny } from "./granny.js";
import { makeUsine } from "./usine.js";
import { CHAIR_LEGS } from "./nations.js";
import { startTimecar } from "./timecar.js";
import { loadOldGeneva, makeOldGeneva } from "./oldgeneva.js";
import { CATHEDRAL, isCathedral } from "./cathedral.js";

const START = [6.14265, 46.20935];                   // lon/lat: place de Cornavin, in front of the station
const START_YAW = 2.55;                             // looking down the rue du Mont-Blanc towards the lake
const CACHES = [                                     // LV95 address points (SITG atlas culturel)
  { id: "amp", at: [2499490, 1117785], name: "AMPLI-CANON", where: "L'USINE" },
  { id: "jet", at: [2499913, 1118648], name: "JET D'EAU", where: "L'ECURIE" },
  { id: "guitar", at: [2499712.65, 1118098.15], name: "LES PAUL", where: "LEAD MUSIC" },   // rue Albert-Richard 2 (SITG CAD_ADRESSE)
];
// four melee weapons, hidden each game in four of these spots, drawn at random
const SPOTS = [
  { where: "BONGO JOE", ll: [6.141682, 46.204748] }, { where: "LA JONQUILLE", ll: [6.134813, 46.203081] },
  { where: "LES GROTTES", ll: [6.13955, 46.21025] }, { where: "JARDIN ANGLAIS", ll: [6.15005, 46.20385] },
  { where: "BAINS DES PAQUIS", ll: [6.15395, 46.21015] }, { where: "HORACE", ll: [6.135051, 46.203097] },
  { where: "LE FIX", ll: [6.147181, 46.219344] }, { where: "L'ALHAMBRA", lv: [2500265, 1117634] },
  { where: "LES PAQUIS", ll: [6.14805, 46.21055] },
];
// a coffee floats in front of Horace and Le Fix: drink it and you run x2.5 for a minute; it comes back 2 min later
const COFFEE = [{ where: "HORACE", ll: [6.135051, 46.203097] }, { where: "LE FIX", ll: [6.147181, 46.219344] }];
const BOOST = { s: 60, k: 2.5, back: 120000, fov: 84 };
// a sniper rifle on the Cour Saint-Pierre: pick it up and you climb to the top of the cathedral's north tower, where
// you shoot with a scope (x1, x3, x9) until you come back down (E). u/v: the cathedral's frame (cathedral.js),
// u along the axis towards the choir, v to the south; the north tower stands at u 0, v -15, its pyramid tip at +48.5 m
const SNIPER = { rifle: [-61, 0], tower: [0, -15], tip: 48.5, cool: 1.25, dmg: 6, range: 600, zooms: [70, 22, 8], up: 3.4, down: 1.8 };
const MELEE = ["hammer", "bat", "saw", "katana"];
const ORDER = ["pistol", "amp", "jet", ...MELEE, "guitar"];
const EYE = 1.65, BODY_R = 0.4, WALK = 6, RUN = 11;  // m, m/s
const FOG = [260, 1400];
const BEST_KEY = "shoot-best", MUTE_KEY = "santa-mute";
const PAL = { abyss: 0x031f29, cream: 0xf5e9cf, amber: 0xedb957, orange: 0xb84e25, teal: 0x266c6a, steel: 0x406891 };

// villains: hp in hits of the pistol, speed m/s, shooting range m, seconds between shots, damage, points (x100)
const TYPES = {
  chef: { hp: 7, speed: 3.0, range: 45, rof: 0.8, dmg: 8, pts: 5, label: "LE CHEF" },
  ss:   { hp: 3, speed: 3.6, range: 40, rof: 1.3, dmg: 6, pts: 2, label: "SS" },
  skin: { hp: 2, speed: 6.0, melee: 1.7, rof: 1.0, dmg: 6, pts: 1, label: "SKIN" },
  // Geneva in 1840 (time car): the Duke's Savoyards come over the walls again, with period arms
  halb: { hp: 3, speed: 4.4, melee: 2.6, rof: 1.2, dmg: 8, pts: 2, label: "HALLEBARDIER" },
  archer: { hp: 2, speed: 3.4, range: 50, rof: 2.2, dmg: 7, pts: 2, label: "ARCHER", arrow: true },
  capt: { hp: 7, speed: 3.2, melee: 2.0, rof: 0.9, dmg: 10, pts: 5, label: "LE CAPITAINE" },
};
const PAST_TYPES = ["halb", "archer", "capt"];
const WEAPONS = {
  pistol: { name: "PETOIRE", cool: 0.28 },
  amp:    { name: "AMPLI-CANON", cool: 0.9, max: 12, regen: 6 },     // charges, +1 every regen s
  jet:    { name: "JET D'EAU", max: 100, use: 22, refill: 9 },       // tank %, %/s firing, %/s refill
  // melee: reach m, damage, seconds a swing, knockback m/s, hits several in the arc?
  hammer: { name: "MARTEAU", reach: 2.3, dmg: 2, swing: 0.32, kb: 4 },
  bat:    { name: "BATTE", reach: 2.7, dmg: 2, swing: 0.45, kb: 16 },
  saw:    { name: "TRONCONNEUSE", reach: 2.4, dps: 6, max: 100, use: 12, refill: 5 },
  katana: { name: "KATANA", reach: 3.0, dmg: 4, swing: 0.38, kb: 6, multi: true },
  // the Les Paul from Lead Music: one massive power chord, a shockwave that floors every villain within radius m
  guitar: { name: "LES PAUL", max: 100, refill: 100 / 15, radius: 55, speed: 60 },   // charge %, %/s, m, m/s
  sniper: { name: "SNIPER" },                                       // only on the tower of Saint-Pierre, not in the menu
  // 1840 only (time car): no guns before their time
  halb: { name: "HALLEBARDE", reach: 3.6, dmg: 3, swing: 0.5, kb: 10, multi: true },
  bow: { name: "ARC", cool: 0.7, speed: 62 },                                          // s between arrows, m/s
};
const ORDER_PAST = ["bow", "halb", "hammer"];
const isMelee = w => MELEE.includes(w) || w === "halb";

export function startShooter(V3, app) {
  const X = V3.gameCtx(), { THREE, scene, camera, controls, canvas } = X;
  const stage = app.stage;
  const groundAt = X.groundAt;
  // phone / tablet: thumb controls, a lighter city (chunks near you), fewer villains. ?touch forces it on a desktop
  const TOUCH = matchMedia("(pointer: coarse)").matches || /[?&]touch\b/.test(location.search);
  const rnd = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ================================================================ walkable grid (1 m), from the drawn city
  // code per cell: 0 street, 1..180 building (height above ground, m), 181+i bridge i, 255 water / outside
  const { W, H, R, cls } = X.grid, SX = Math.floor(W * R), SZ = Math.floor(H * R);
  // the Place des Nations strip (tools/nations.py) lies north of the model, at negative z: the grid starts NZ m
  // further north, so cell row = z + NZ (and coarse row = (z + NZ) >> 1)
  const NAT = X.nations, NZ = NAT ? NAT.rows * R : 0;
  const occ = new Uint8Array(SX * (SZ + NZ));
  function fill(rings, val) {        // even-odd scanline fill of cell centres
    let z0 = Infinity, z1 = -Infinity;
    for (const r of rings) for (let k = 1; k < r.length; k += 2) { z0 = Math.min(z0, r[k]); z1 = Math.max(z1, r[k]); }
    const xs = [];
    for (let row = Math.max(-NZ, Math.floor(z0)); row <= Math.min(SZ - 1, Math.ceil(z1)); row++) {
      const z = row + 0.5; xs.length = 0;
      for (const r of rings) {
        const n = r.length;
        for (let a = 0, b = n - 2; a < n; b = a, a += 2) {
          const za = r[a + 1], zb = r[b + 1];
          if ((za > z) !== (zb > z)) xs.push(r[a] + (z - za) / (zb - za) * (r[b] - r[a]));
        }
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const c0 = Math.max(0, Math.ceil(xs[k] - 0.5)), c1 = Math.min(SX - 1, Math.floor(xs[k + 1] - 0.5));
        for (let c = c0; c <= c1; c++) occ[(row + NZ) * SX + c] = val;
      }
    }
  }
  for (let r = 0; r < SZ; r++) {     // water from the 4 m class grid
    const cr = Math.min(H - 1, Math.floor(r / R)) * W;
    for (let c = 0; c < SX; c++) if (cls[cr + Math.min(W - 1, Math.floor(c / R))] === 3) occ[(r + NZ) * SX + c] = 255;
  }
  if (NAT) for (let r = 0; r < NZ; r++) for (let c = 0; c < SX; c++) {    // outside the strip: off the map
    if (c < NAT.c0 * R || c >= (NAT.c0 + NAT.w) * R) occ[r * SX + c] = 255;
  }
  // flat jetties (tools/decks.py) go in before the buildings, so the cabins on them stay solid; one bridge code per
  // deck height (there are only 74 codes for bridges and decks together)
  const BR = X.bridges.slice(0, 70), byTop = new Map();
  for (const [, top, rings] of X.decks || []) { const t = Math.round(top * 4) / 4; byTop.set(t, (byTop.get(t) || []).concat([rings])); }
  for (const [t, list] of [...byTop].sort((a, b) => b[1].length - a[1].length).slice(0, 74 - BR.length)) {
    const i = BR.length; BR.push([t - 4, t, []]); for (const rings of list) fill(rings, 181 + i);
  }
  for (const [base, top, rings] of X.blocks) fill(rings, clamp(Math.round(top - base), 1, 180));
  {  // Saint-Pierre's outline is one 42 m slab: lower it to the roofs and keep the towers and the spire, so lines of sight
     // from the north tower (the sniper) reach the streets round it (heights from cathedral.js)
    const a = CATHEDRAL.angle * Math.PI / 180, w = (u, v) => [CATHEDRAL.x + u * Math.cos(a) - v * Math.sin(a), CATHEDRAL.z + u * Math.sin(a) + v * Math.cos(a)];
    const rect = (u0, u1, v0, v1) => [[...w(u0, v0), ...w(u1, v0), ...w(u1, v1), ...w(u0, v1)]];
    const cat = X.blocks.find(b => isCathedral(b));
    if (cat) {
      fill(cat[2], 26);
      fill(rect(-6.5, 6.5, -21.5, -8.5), 41); fill(rect(-6.5, 6.5, 9, 22), 41); fill(rect(-3.5, 3.5, -3.5, 3.5), 70);
    }
  }
  if (X.reform) { for (const r of X.reform.moat) fill(r, 255); for (const r of X.reform.solid) fill(r, 9); }   // Reformation Wall and its moat
  X.bridges.slice(0, 70).forEach(([, , rings], i) => fill(rings, 181 + i));
  if (NAT) for (const [a, b, c, d] of CHAIR_LEGS) {      // the Broken Chair: you walk under the seat, not through its legs
    const [x, z] = NAT.chair; fill([[x + a, z + b, x + c, z + b, x + c, z + d, x + a, z + d]], b < 0 ? 12 : 6);
  }
  // what is drawn in 1840 too and must stay solid there: the cathedral (towers, spire) and the Reformation Wall
  function pastSolid() {
    const a = CATHEDRAL.angle * Math.PI / 180, w = (u, v) => [CATHEDRAL.x + u * Math.cos(a) - v * Math.sin(a), CATHEDRAL.z + u * Math.sin(a) + v * Math.cos(a)];
    const rect = (u0, u1, v0, v1) => [[...w(u0, v0), ...w(u1, v0), ...w(u1, v1), ...w(u0, v1)]];
    const cat = X.blocks.find(b => isCathedral(b)), out = [];
    if (cat) out.push([cat[2], 26], [rect(-6.5, 6.5, -21.5, -8.5), 41], [rect(-6.5, 6.5, 9, 22), 41], [rect(-3.5, 3.5, -3.5, 3.5), 70]);
    if (X.reform) { for (const r of X.reform.moat) out.push([r, 255]); for (const r of X.reform.solid) out.push([r, 9]); }
    return out;
  }
  // the time-travel car (timecar.js) swaps in the walk grid of Geneva in 1840 (oldgeneva.js): OCC / BRS. Today's grid
  // starts NZ rows north of the model (Place des Nations strip); the 1840 grid starts at z = 0
  let OCC = occ, BRS = BR;
  const code = (x, z) => OCC === occ ? ((x < 0 || z < -NZ || x >= SX || z >= SZ) ? 255 : occ[((z + NZ) | 0) * SX + (x | 0)])
    : (x < 0 || z < 0 || x >= SX || z >= SZ) ? 255 : OCC[(z | 0) * SX + (x | 0)];
  const walk = c => c === 0 || (c > 180 && c < 255);
  const free = (x, z) => walk(code(x, z));
  function surfaceAt(x, z) {
    const c = code(x, z), g = groundAt(x, z);
    return c > 180 && c < 255 ? Math.max(g, BRS[c - 181][1]) : g;
  }
  // blocked by a wall or the ground at height y?
  function solid(x, z, y) {
    const c = code(x, z);
    if (c >= 1 && c <= 180) return y < groundAt(x, z) + c;
    return y < surfaceAt(x, z) - 0.05 || (c === 255 && y < groundAt(x, z) - 0.5);
  }
  // first wall along a ray (distance, or max)
  function wallHit(o, d, max) {
    for (let t = 0.3; t < max; t += 0.5) if (solid(o.x + d.x * t, o.z + d.z * t, o.y + d.y * t)) return t;
    return max;
  }
  function los(a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, L = Math.hypot(dx, dy, dz), n = Math.ceil(L / 0.8);
    for (let k = 1; k < n; k++) { const f = k / n; if (solid(a.x + dx * f, a.z + dz * f, a.y + dy * f)) return false; }
    return true;
  }

  // coarse 2 m grid: passable cells, the part reachable from the start, and a flow field towards the player
  const CW = SX >> 1, CH = (SZ + NZ) >> 1, pass0 = new Uint8Array(CW * CH);
  let pass = pass0;
  for (let r = 0; r < CH; r++) for (let c = 0; c < CW; c++) {
    const i = 2 * r * SX + 2 * c;
    pass[r * CW + c] = (walk(occ[i]) + walk(occ[i + 1]) + walk(occ[i + SX]) + walk(occ[i + SX + 1])) >= 2 ? 1 : 0;
  }
  const [sx0, sz0] = X.lv95ToScene(...toLV95(...START));
  const reach0 = new Uint8Array(CW * CH);
  let reach = reach0;
  function nearestPass(x, z, max = 80) {   // nearest passable coarse cell centre (scene coords)
    const c0 = x >> 1, r0 = (z + NZ) >> 1;
    for (let d = 0; d < max; d++) for (let dr = -d; dr <= d; dr++) for (let dc = -d; dc <= d; dc++) {
      if (Math.max(Math.abs(dr), Math.abs(dc)) !== d) continue;
      const c = c0 + dc, r = r0 + dr;
      if (c >= 0 && r >= 0 && c < CW && r < CH && pass[r * CW + c]) return [c * 2 + 1, r * 2 + 1 - NZ];
    }
    return [x, z];
  }
  {
    const [x, z] = nearestPass(sx0, sz0), q = new Int32Array(CW * CH); let h = 0, t = 0;
    const s = ((z + NZ) >> 1) * CW + (x >> 1); reach[s] = 1; q[t++] = s;
    while (h < t) {
      const i = q[h++], c = i % CW, r = (i / CW) | 0;
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const cc = c + dc, rr = r + dr; if (cc < 0 || rr < 0 || cc >= CW || rr >= CH) continue;
        const j = rr * CW + cc; if (!reach[j] && pass[j]) { reach[j] = 1; q[t++] = j; }
      }
    }
  }
  const reachAt = (x, z) => { const c = x >> 1, r = (z + NZ) >> 1; return c >= 0 && r >= 0 && c < CW && r < CH && reach[r * CW + c] === 1; };
  function nearestReach(x, z, max = 120) {
    const c0 = x >> 1, r0 = (z + NZ) >> 1;
    for (let d = 0; d < max; d++) for (let dr = -d; dr <= d; dr++) for (let dc = -d; dc <= d; dc++) {
      if (Math.max(Math.abs(dr), Math.abs(dc)) !== d) continue;
      const c = c0 + dc, r = r0 + dr;
      if (c >= 0 && r >= 0 && c < CW && r < CH && reach[r * CW + c]) return [c * 2 + 1, r * 2 + 1 - NZ];
    }
    return [x, z];
  }
  const FB = 160, flow = new Int16Array(FB * FB), fq = new Int32Array(FB * FB);   // 320 m box round the player
  let fc0 = 0, fr0 = 0;
  function updateFlow(px, pz) {
    fc0 = (px >> 1) - FB / 2; fr0 = ((pz + NZ) >> 1) - FB / 2; flow.fill(-1);
    const pc = (px >> 1) - fc0, pr = ((pz + NZ) >> 1) - fr0; let h = 0, t = 0;
    flow[pr * FB + pc] = 0; fq[t++] = pr * FB + pc;
    while (h < t) {
      const i = fq[h++], c = i % FB, r = (i / FB) | 0, d = flow[i] + 1;
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        const cc = c + dc, rr = r + dr; if (cc < 0 || rr < 0 || cc >= FB || rr >= FB) continue;
        const j = rr * FB + cc, gc = cc + fc0, gr = rr + fr0;
        if (flow[j] >= 0 || gc < 0 || gr < 0 || gc >= CW || gr >= CH || !pass[gr * CW + gc]) continue;
        if (dr && dc && (!pass[(gr - dr) * CW + gc] || !pass[gr * CW + gc - dc])) continue;   // no corner cutting
        flow[j] = d; fq[t++] = j;
      }
    }
  }
  function flowDir(x, z, out) {        // unit direction down the flow field, or null outside it
    const c = (x >> 1) - fc0, r = ((z + NZ) >> 1) - fr0;
    if (c < 3 || r < 3 || c >= FB - 3 || r >= FB - 3) return null;
    // own cell off the field (a wall corner): look a little further for the way back onto it
    const own = flow[r * FB + c], k = own < 0 ? 3 : 1;
    let best = own < 0 ? 1e9 : own, bc = 0, br = 0;
    for (let dr = -k; dr <= k; dr++) for (let dc = -k; dc <= k; dc++) {
      const v = flow[(r + dr) * FB + c + dc]; if (v >= 0 && v + (k > 1 ? Math.hypot(dr, dc) : 0) < best) { best = v + (k > 1 ? Math.hypot(dr, dc) : 0); bc = dc; br = dr; }
    }
    if (!bc && !br) return null;
    const tx = (c + bc + fc0) * 2 + 1 - x, tz = (r + br + fr0) * 2 + 1 - NZ - z, L = Math.hypot(tx, tz) || 1;
    out.x = tx / L; out.z = tz / L; return out;
  }

  // ================================================================ voxel models (one merged geometry per part)
  const COL = {
    coat: 0x56604c, coatD: 0x3d4536, black: 0x15181a, blackL: 0x2a2f33, skin: 0xf0c49c, skinD: 0xcf9a72, hair: 0x14100c,
    silver: 0xc9ced2, red: 0xc23a22, redD: 0x8e2416, white: 0xf4f1e8, belt: 0x4a3220, jeans: 0x9dbbd4, cuff: 0xd2e1ee,
    oxblood: 0x5a1418, stitch: 0xe8c23a, stub: 0xb8987c, gun: 0x2b2d2f, gunL: 0x55595c, amber: PAL.amber, cream: PAL.cream,
    foam: 0xfbf3df, beer: 0xe0a028, glass: 0xc8dde0, teal: PAL.teal, steel: PAL.steel, tolex: 0x1c1c1c, orange: PAL.orange,
    coffee: 0x3b2214, crema: 0xb07a45, wood: 0x6b4426, woodL: 0x8a5a32,
    savoy: 0xb8202a, savoyD: 0x861820, hose: 0x2a3550, jerkin: 0x5a6b3a, beard: 0x5a3a1e, plume: 0xe8402a,
  };
  // the old blocky cross, as 5x5 voxels on a white square: stylised, pixel-art, never a crisp emblem
  const CROSS = ["X.XXX", "X.X..", "XXXXX", "..X.X", "XXX.X"];
  function vox(list) {               // [x0,y0,z0,x1,y1,z1,colour] -> non-indexed geometry with vertex colours
    const P = [], N = [], Cc = [], c3 = new THREE.Color();
    const F = [[0, [1, 0, 0]], [0, [-1, 0, 0]], [1, [0, 1, 0]], [1, [0, -1, 0]], [2, [0, 0, 1]], [2, [0, 0, -1]]];
    for (const [x0, y0, z0, x1, y1, z1, col] of list) {
      c3.set(col); const lo = [x0, y0, z0], hi = [x1, y1, z1];
      for (const [ax, n] of F) {
        const s = n[ax] > 0 ? hi : lo, u = (ax + 1) % 3, v = (ax + 2) % 3, q = [];
        for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const p = [0, 0, 0]; p[ax] = s[ax]; p[u] = a ? hi[u] : lo[u]; p[v] = b ? hi[v] : lo[v]; q.push(p); }
        const tri = n[ax] > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
        for (const k of tri) { P.push(...q[k]); N.push(...n); Cc.push(c3.r, c3.g, c3.b); }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(Cc, 3));
    g.computeBoundingSphere(); return g;
  }
  // a cross patch on a plane facing +z (front) or -x (left arm outer side), centred at (cx, cy, cz)
  function crossPatch(cx, cy, cz, size, face) {
    const out = [], p = size / 5, t = 0.006;
    if (face === "z") out.push([cx - size / 2 - p * 0.6, cy - size / 2 - p * 0.6, cz, cx + size / 2 + p * 0.6, cy + size / 2 + p * 0.6, cz + t, COL.white]);
    else out.push([cx - t, cy - size / 2 - p * 0.6, cz - size / 2 - p * 0.6, cx, cy + size / 2 + p * 0.6, cz + size / 2 + p * 0.6, COL.white]);
    CROSS.forEach((row, r) => [...row].forEach((ch, c) => {
      if (ch !== "X") return;
      const a = -size / 2 + c * p, b = size / 2 - (r + 1) * p;
      if (face === "z") out.push([cx + a, cy + b, cz + t, cx + a + p, cy + b + p, cz + 2 * t, COL.black]);
      else out.push([cx - 2 * t, cy + b, cz - a - p, cx - t, cy + b + p, cz - a, COL.black]);
    }));
    return out;
  }
  const armband = (y) => [[-0.405, y, -0.075, -0.235, y + 0.09, 0.075, COL.red], ...crossPatch(-0.405, y + 0.045, 0, 0.06, "x")];
  const gunArm = sleeve => [[0.25, 1.26, -0.05, 0.39, 1.42, 0.38, sleeve], [0.27, 1.27, 0.38, 0.37, 1.39, 0.46, COL.skin],
    [0.285, 1.33, 0.3, 0.355, 1.42, 0.82, COL.gun], [0.29, 1.22, 0.38, 0.35, 1.33, 0.46, COL.gun]];
  const face = (z = 0.15) => [[-0.09, 1.62, z, -0.04, 1.665, z + 0.012, COL.black], [0.04, 1.62, z, 0.09, 1.665, z + 0.012, COL.black],
    [-0.02, 1.57, z, 0.02, 1.62, z + 0.03, COL.skinD]];
  const MODELS = {
    chef: {
      body: [
        [-0.27, 0.42, -0.15, 0.27, 1.47, 0.15, COL.coat],                    // long leather coat
        [-0.275, 0.98, -0.155, 0.275, 1.05, 0.155, COL.belt],
        [-0.02, 0.45, 0.15, 0.02, 1.4, 0.16, COL.coatD],                      // coat opening
        [0.05, 1.2, 0.15, 0.09, 1.24, 0.165, COL.silver], [0.05, 1.08, 0.15, 0.09, 1.12, 0.165, COL.silver],
        [-0.39, 0.97, -0.07, -0.25, 1.45, 0.07, COL.coat], [-0.38, 0.88, -0.06, -0.26, 0.97, 0.06, COL.skin],   // left arm
        ...armband(1.24), ...gunArm(COL.coat),
        [-0.17, 1.44, -0.16, 0.17, 1.5, 0.16, COL.coatD],                     // collar
        [-0.15, 1.47, -0.15, 0.15, 1.77, 0.15, COL.skin], ...face(),
        [-0.155, 1.7, -0.155, 0.155, 1.78, 0.12, COL.hair],                   // hair, side parting
        [-0.155, 1.66, 0.12, 0.0, 1.76, 0.165, COL.hair], [-0.155, 1.62, 0.12, -0.08, 1.66, 0.165, COL.hair],
        [-0.05, 1.53, 0.15, 0.05, 1.575, 0.17, COL.hair],                     // the little square moustache
        [-0.19, 1.77, -0.2, 0.19, 1.86, 0.2, COL.coat], [-0.2, 1.86, -0.22, 0.2, 1.92, 0.21, COL.coat],   // peaked cap
        [-0.17, 1.75, 0.15, 0.17, 1.79, 0.29, COL.black], [-0.2, 1.81, 0.19, 0.2, 1.835, 0.205, COL.silver],
        [-0.04, 1.84, 0.205, 0.04, 1.9, 0.215, COL.silver],
      ],
      leg: [[-0.1, -0.9, -0.1, 0.1, 0, 0.1, COL.coatD], [-0.11, -0.9, -0.11, 0.11, -0.45, 0.11, COL.black], [-0.11, -0.9, -0.11, 0.11, -0.82, 0.2, COL.black]],
    },
    ss: {
      body: [
        [-0.25, 0.88, -0.14, 0.25, 1.46, 0.14, COL.black],
        [-0.255, 0.97, -0.145, 0.255, 1.03, 0.145, COL.blackL], [-0.04, 0.975, 0.145, 0.04, 1.025, 0.155, COL.silver],
        [-0.02, 1.05, 0.14, 0.02, 1.42, 0.15, COL.blackL],
        [-0.39, 0.97, -0.07, -0.25, 1.45, 0.07, COL.black], [-0.38, 0.88, -0.06, -0.26, 0.97, 0.06, COL.skin],
        ...armband(1.24), ...gunArm(COL.black),
        [-0.16, 1.43, -0.15, 0.16, 1.5, 0.15, COL.black],
        [-0.13, 1.44, 0.15, -0.06, 1.49, 0.16, COL.silver], [0.06, 1.44, 0.15, 0.13, 1.49, 0.16, COL.silver],   // collar tabs
        [-0.15, 1.47, -0.15, 0.15, 1.77, 0.15, COL.skin], ...face(),
        [-0.06, 1.54, 0.15, 0.06, 1.56, 0.16, COL.skinD],
        [-0.18, 1.7, -0.19, 0.18, 1.92, 0.18, COL.blackL], [-0.2, 1.68, -0.22, 0.2, 1.72, 0.19, COL.blackL],    // helmet
        [-0.205, 1.62, -0.22, -0.18, 1.72, 0.1, COL.blackL], [0.18, 1.62, -0.22, 0.205, 1.72, 0.1, COL.blackL],
      ],
      leg: [[-0.1, -0.9, -0.1, 0.1, 0, 0.1, COL.black], [-0.11, -0.9, -0.11, 0.11, -0.42, 0.11, COL.blackL], [-0.11, -0.9, -0.11, 0.11, -0.82, 0.2, COL.blackL]],
    },
    skin: {
      body: [
        [-0.25, 0.9, -0.13, 0.25, 1.45, 0.13, COL.red],                       // red shirt
        [-0.17, 0.9, 0.13, -0.12, 1.45, 0.14, COL.black], [0.12, 0.9, 0.13, 0.17, 1.45, 0.14, COL.black],   // braces
        ...crossPatch(0, 1.24, 0.14, 0.15, "z"),
        [-0.39, 1.27, -0.07, -0.25, 1.45, 0.07, COL.red], [-0.38, 0.92, -0.06, -0.26, 1.27, 0.06, COL.skin],
        [-0.395, 0.85, -0.075, -0.245, 0.95, 0.075, COL.skinD],               // fists
        [0.25, 1.27, -0.07, 0.39, 1.45, 0.07, COL.red], [0.26, 1.18, -0.06, 0.38, 1.3, 0.3, COL.skin], [0.245, 1.16, 0.28, 0.395, 1.3, 0.42, COL.skinD],
        [-0.14, 1.45, -0.14, 0.14, 1.5, 0.14, COL.skin],
        [-0.15, 1.47, -0.15, 0.15, 1.75, 0.15, COL.skin], ...face(),
        [-0.12, 1.665, 0.15, -0.03, 1.69, 0.165, COL.skinD], [0.03, 1.665, 0.15, 0.12, 1.69, 0.165, COL.skinD],   // angry brows
        [-0.06, 1.53, 0.15, 0.06, 1.55, 0.16, COL.redD],
        [-0.152, 1.72, -0.152, 0.152, 1.755, 0.152, COL.stub],                // stubble
      ],
      leg: [[-0.1, -0.9, -0.1, 0.1, 0, 0.1, COL.jeans], [-0.115, -0.6, -0.115, 0.115, -0.53, 0.115, COL.cuff],
        [-0.12, -0.9, -0.12, 0.12, -0.6, 0.12, COL.oxblood], [-0.12, -0.9, -0.12, 0.12, -0.82, 0.24, COL.oxblood],
        [-0.125, -0.885, -0.125, 0.125, -0.87, 0.245, COL.stitch]],
    },
  };
  // the Savoyards: red with the white cross of Savoy, morion helmets, period arms (1840 only)
  const savoyCross = (z, y) => [[-0.03, y - 0.2, z, 0.03, y + 0.2, z + 0.012, COL.white], [-0.15, y - 0.03, z, 0.15, y + 0.03, z + 0.012, COL.white]];
  const morion = (crest = COL.silver) => [[-0.17, 1.74, -0.17, 0.17, 1.86, 0.17, COL.silver], [-0.25, 1.72, -0.25, 0.25, 1.75, 0.25, COL.silver],
    [-0.02, 1.86, -0.16, 0.02, 1.97, 0.16, crest]];
  const savoyHead = [[-0.15, 1.47, -0.15, 0.15, 1.75, 0.15, COL.skin], ...face(), [-0.11, 1.49, 0.15, 0.11, 1.56, 0.17, COL.beard],
    [-0.08, 1.56, 0.15, 0.08, 1.585, 0.165, COL.beard]];
  const savoyLeg = [[-0.1, -0.9, -0.1, 0.1, 0, 0.1, COL.hose], [-0.11, -0.9, -0.11, 0.11, -0.5, 0.11, COL.belt], [-0.11, -0.9, -0.11, 0.11, -0.82, 0.2, COL.belt]];
  MODELS.halb = {
    body: [
      [-0.25, 0.88, -0.14, 0.25, 1.46, 0.14, COL.savoy], [-0.255, 0.97, -0.145, 0.255, 1.03, 0.145, COL.belt], ...savoyCross(0.14, 1.22),
      [-0.39, 0.97, -0.07, -0.25, 1.45, 0.07, COL.savoy], [-0.38, 0.88, -0.06, -0.26, 0.97, 0.06, COL.skin],
      [0.25, 1.2, -0.07, 0.39, 1.45, 0.2, COL.savoy], [0.26, 1.16, 0.15, 0.38, 1.27, 0.3, COL.skin],
      [0.3, 0.35, 0.2, 0.34, 2.6, 0.24, COL.wood],                                                       // the halberd
      [0.3, 2.18, 0.24, 0.34, 2.46, 0.44, COL.silver], [0.3, 2.28, 0.08, 0.34, 2.36, 0.2, COL.silver], [0.31, 2.6, 0.21, 0.33, 2.86, 0.23, COL.silver],
      ...savoyHead, ...morion(),
    ],
    leg: savoyLeg,
  };
  MODELS.archer = {
    body: [
      [-0.25, 0.88, -0.14, 0.25, 1.46, 0.14, COL.jerkin], [-0.255, 0.97, -0.145, 0.255, 1.03, 0.145, COL.belt],
      [-0.1, 1.12, 0.14, 0.1, 1.32, 0.152, COL.savoy], [-0.02, 1.14, 0.152, 0.02, 1.3, 0.16, COL.white], [-0.08, 1.2, 0.152, 0.08, 1.24, 0.16, COL.white],
      [-0.39, 1.25, -0.07, -0.25, 1.45, 0.3, COL.jerkin], [-0.38, 1.22, 0.28, -0.26, 1.34, 0.42, COL.skin],            // bow arm, out front
      [-0.34, 0.7, 0.36, -0.3, 1.9, 0.4, COL.wood], [-0.34, 0.68, 0.3, -0.3, 0.75, 0.4, COL.wood], [-0.34, 1.85, 0.3, -0.3, 1.92, 0.4, COL.wood],
      [-0.325, 0.72, 0.29, -0.315, 1.9, 0.3, COL.white],                                                              // string
      [0.25, 1.27, -0.07, 0.39, 1.45, 0.07, COL.jerkin], [0.26, 1.18, -0.06, 0.38, 1.3, 0.12, COL.skin],
      [0.04, 1.0, -0.26, 0.16, 1.55, -0.14, COL.belt], [0.05, 1.55, -0.25, 0.15, 1.65, -0.15, COL.white],             // quiver
      ...savoyHead,
      [-0.2, 1.73, -0.2, 0.2, 1.77, 0.2, COL.jerkin], [-0.15, 1.77, -0.15, 0.15, 1.88, 0.15, COL.jerkin],               // felt hat
      [0.1, 1.8, -0.05, 0.13, 2.02, 0.0, COL.plume],
    ],
    leg: savoyLeg,
  };
  MODELS.capt = {
    body: [
      [-0.27, 0.88, -0.15, 0.27, 1.47, 0.15, COL.silver], [-0.27, 0.86, -0.15, 0.27, 0.98, 0.15, COL.savoyD],          // cuirass
      [-0.24, 0.55, -0.22, 0.24, 1.45, -0.16, COL.savoy], ...savoyCross(-0.235, 1.05).map(b => [b[0], b[1], -0.235, b[3], b[4], -0.223, b[6]]),
      [-0.4, 0.97, -0.08, -0.26, 1.46, 0.08, COL.silver], [-0.39, 0.88, -0.06, -0.27, 0.97, 0.06, COL.skin],
      [0.26, 1.22, -0.08, 0.4, 1.46, 0.22, COL.silver], [0.27, 1.18, 0.16, 0.39, 1.3, 0.3, COL.skin],
      [0.31, 1.22, 0.28, 0.35, 1.28, 1.15, COL.silver], [0.27, 1.2, 0.26, 0.39, 1.3, 0.3, COL.amber],                  // sword
      ...savoyHead, ...morion(COL.plume), [-0.03, 1.9, -0.22, 0.03, 2.08, -0.1, COL.plume],
    ],
    leg: savoyLeg,
  };
  const mats = [];
  function toon(extra = {}) {         // Lambert with emissive scaled by the vertex colour, so villains read at night
    const m = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x4a4a4a, ...extra });
    m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace("vec3 totalEmissiveRadiance = emissive;", "vec3 totalEmissiveRadiance = emissive * vColor.rgb;"); };
    mats.push(m); return m;
  }
  const vMat = toon();
  const MAXE = 32, kinds = {};
  for (const [k, m] of Object.entries(MODELS)) {
    const body = new THREE.InstancedMesh(vox(m.body), vMat, MAXE), legs = new THREE.InstancedMesh(vox(m.leg), vMat, MAXE * 2);
    for (const o of [body, legs]) {
      o.count = 0; o.frustumCulled = false; o.castShadow = true;
      o.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(o.instanceMatrix.count * 3).fill(1), 3);
      scene.add(o);
    }
    kinds[k] = { body, legs };
  }

  // beer mugs on café terraces (instanced), the two hidden weapons, the weapon in your hands
  const mug = vox([[-0.12, 0, -0.12, 0.12, 0.3, 0.12, COL.beer], [-0.13, 0.28, -0.13, 0.13, 0.38, 0.13, COL.foam],
    [0.12, 0.06, -0.03, 0.2, 0.09, 0.03, COL.glass], [0.17, 0.06, -0.03, 0.2, 0.24, 0.03, COL.glass], [0.12, 0.21, -0.03, 0.2, 0.24, 0.03, COL.glass],
    [-0.125, 0, -0.125, 0.125, 0.03, 0.125, COL.glass]]);
  const MAXM = 48, mugs = new THREE.InstancedMesh(mug, toon(), MAXM);
  mugs.count = 0; mugs.frustumCulled = false; scene.add(mugs);
  const ampModel = [[-0.3, 0, -0.18, 0.3, 0.46, 0.18, COL.tolex], [-0.26, 0.05, 0.18, 0.26, 0.33, 0.19, COL.cream],
    [-0.26, 0.37, 0.18, 0.26, 0.43, 0.19, COL.amber], ...[-0.18, -0.06, 0.06, 0.18].map(x => [x - 0.02, 0.38, 0.19, x + 0.02, 0.42, 0.21, COL.black]),
    [-0.12, 0.46, -0.03, 0.12, 0.5, 0.03, COL.gunL]];
  const jetModel = [[-0.12, 0, -0.32, 0.12, 0.26, 0.2, COL.teal], [-0.125, 0.1, -0.325, 0.125, 0.14, 0.205, COL.cream],
    [-0.035, 0.09, 0.2, 0.035, 0.16, 0.6, COL.steel], [-0.05, 0.08, 0.56, 0.05, 0.17, 0.62, COL.gunL], [-0.04, 0.26, -0.1, 0.04, 0.34, 0.02, COL.gun]];
  // a single-cut sunburst Les Paul, half size, standing on its bottom edge, front facing +z
  const LP = { dark: 0x4a140c, burst: 0xb2441c, honey: 0xe8a030, neck: 0x3a2414, board: 0x1f1410, gold: 0xd8b040 };
  const lesPaul = [
    [-0.06, 0, -0.022, 0.06, 0.02, 0.022, LP.dark], [-0.085, 0.02, -0.022, 0.085, 0.12, 0.022, LP.dark],   // lower bout
    [-0.07, 0.12, -0.022, 0.07, 0.15, 0.022, LP.dark], [-0.078, 0.15, -0.022, 0.03, 0.205, 0.022, LP.dark], // waist, upper bout
    [0.03, 0.15, -0.022, 0.058, 0.185, 0.022, LP.dark], [-0.055, 0.205, -0.022, 0.01, 0.222, 0.022, LP.dark], // horn, shoulder
    [-0.07, 0.03, 0.022, 0.07, 0.11, 0.024, LP.burst], [-0.058, 0.11, 0.022, 0.055, 0.15, 0.024, LP.burst],  // the burst
    [-0.064, 0.15, 0.022, 0.02, 0.198, 0.024, LP.burst],
    [-0.05, 0.045, 0.024, 0.05, 0.1, 0.026, LP.honey], [-0.04, 0.1, 0.024, 0.035, 0.17, 0.026, LP.honey],    // honey centre
    [0.006, 0.1, 0.026, 0.05, 0.155, 0.028, COL.cream],                                                      // pickguard
    [-0.03, 0.06, 0.026, 0.03, 0.08, 0.034, COL.black], [-0.03, 0.12, 0.026, 0.03, 0.14, 0.034, COL.black],  // humbuckers
    [-0.034, 0.04, 0.026, 0.034, 0.048, 0.034, COL.silver], [-0.03, 0.09, 0.026, 0.03, 0.098, 0.034, COL.silver],
    ...[[-0.072, 0.03], [-0.072, 0.065], [-0.05, 0.02], [-0.05, 0.055]].map(([x, y]) => [x, y, 0.024, x + 0.014, y + 0.014, 0.034, LP.gold]),
    [-0.016, 0.2, -0.012, 0.016, 0.46, 0.016, LP.neck], [-0.017, 0.2, 0.016, 0.017, 0.45, 0.021, LP.board],   // neck, fretboard
    ...[0.25, 0.3, 0.34, 0.38, 0.41].map(y => [-0.004, y, 0.021, 0.004, y + 0.008, 0.023, COL.cream]),        // inlays
    [-0.03, 0.46, -0.012, 0.03, 0.535, 0.012, COL.black], [-0.016, 0.47, 0.012, 0.016, 0.5, 0.014, LP.gold], // headstock + logo
    ...[0.475, 0.5, 0.525].flatMap(y => [[-0.042, y - 0.004, -0.004, -0.03, y + 0.004, 0.004, COL.silver], [0.03, y - 0.004, -0.004, 0.042, y + 0.004, 0.004, COL.silver]]),
    ...[-0.012, 0, 0.012].map(x => [x - 0.0015, 0.04, 0.034, x + 0.0015, 0.46, 0.036, COL.silver]),           // strings
  ];
  const cacheModel = { amp: ampModel, jet: jetModel, guitar: lesPaul };
  const cacheMeshes = CACHES.map(c => {
    const [x0, z0] = X.lv95ToScene(...c.at), [x, z] = nearestReach(Math.round(x0), Math.round(z0));
    const m = new THREE.Mesh(vox(cacheModel[c.id]), toon({ emissive: 0x6a6a6a }));
    m.scale.setScalar(2); m.position.set(x, groundAt(x, z) + 0.6, z); m.castShadow = true;
    scene.add(m); return { ...c, m, x, z };
  });
  const spotList = SPOTS.map(sp => {
    const [x0, z0] = sp.lv ? X.lv95ToScene(...sp.lv) : X.lv95ToScene(...toLV95(...sp.ll)), [x, z] = nearestReach(Math.round(x0), Math.round(z0));
    const m = new THREE.Mesh(undefined, toon({ emissive: 0x6a6a6a })); m.scale.setScalar(3); m.castShadow = true; m.visible = false;
    m.position.set(x, groundAt(x, z) + 0.6, z); scene.add(m);
    const c = { id: null, where: sp.where, m, x, z, taken: true }; cacheMeshes.push(c); return c;
  });
  // coffee cups: a few metres from the café's weapon spot, so a hidden weapon and the cup don't overlap
  const cupModel = [[-0.3, 0, -0.3, 0.3, 0.04, 0.3, COL.white], [-0.16, 0.04, -0.16, 0.16, 0.3, 0.16, COL.white],
    [-0.13, 0.3, -0.13, 0.13, 0.31, 0.13, COL.coffee], [-0.05, 0.305, -0.05, 0.05, 0.315, 0.05, COL.crema],
    [0.16, 0.09, -0.03, 0.25, 0.12, 0.03, COL.white], [0.22, 0.09, -0.03, 0.25, 0.25, 0.03, COL.white], [0.16, 0.22, -0.03, 0.25, 0.25, 0.03, COL.white]];
  const cupGeo = vox(cupModel);
  const cups = COFFEE.map(cf => {
    const [x0, z0] = X.lv95ToScene(...toLV95(...cf.ll)), [wx, wz] = nearestReach(Math.round(x0), Math.round(z0));
    let x = wx, z = wz;
    find: for (const r of [4, 3, 5, 2.5, 6]) for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4, cx = wx + Math.cos(a) * r, cz = wz + Math.sin(a) * r;
      if (reachAt(cx, cz) && free(cx, cz) && free(cx + 0.6, cz) && free(cx - 0.6, cz) && free(cx, cz + 0.6) && free(cx, cz - 0.6)) { x = cx; z = cz; break find; }
    }
    const m = new THREE.Mesh(cupGeo, toon({ emissive: 0x8a8a8a })); m.scale.setScalar(3); m.castShadow = true;
    m.position.set(x, surfaceAt(x, z) + 0.3, z); scene.add(m);
    return { where: cf.where, m, x, z, back: 0 };
  });
  function hideMelee() {               // shuffle: the four melee weapons go to four of the nine spots
    const pool = spotList.slice().sort(() => Math.random() - 0.5);
    spotList.forEach(c => { c.id = null; c.taken = true; c.m.visible = false; });
    MELEE.forEach((w, k) => { const c = pool[k]; c.id = w; c.name = WEAPONS[w].name; c.taken = false; c.m.visible = true; c.m.geometry = VM[w]; });
  }
  // weapons in hand (camera space: x right, y up, -z ahead)
  const VM = {
    pistol: vox([[-0.025, -0.03, -0.24, 0.025, 0.025, 0, COL.gun], [-0.02, -0.15, -0.06, 0.02, -0.03, 0, COL.gunL],
      [-0.035, -0.2, -0.07, 0.035, -0.1, 0.03, COL.skin], [-0.008, 0.025, -0.23, 0.008, 0.04, -0.21, COL.gunL]]),
    amp: vox([[-0.11, -0.08, -0.22, 0.11, 0.08, 0, COL.tolex], [-0.09, -0.06, -0.225, 0.09, 0.045, -0.22, COL.cream],
      [-0.09, 0.05, -0.225, 0.09, 0.07, -0.22, COL.amber], [-0.04, -0.2, -0.08, 0.04, -0.08, 0.0, COL.skin]]),
    jet: vox([[-0.05, -0.06, -0.12, 0.05, 0.05, 0.12, COL.teal], [-0.052, -0.02, -0.122, 0.052, 0.0, 0.122, COL.cream],
      [-0.015, -0.02, -0.4, 0.015, 0.015, -0.12, COL.steel], [-0.02, -0.025, -0.42, 0.02, 0.02, -0.39, COL.gunL],
      [-0.035, -0.17, -0.05, 0.035, -0.06, 0.04, COL.skin]]),
    hammer: vox([[-0.018, -0.12, -0.018, 0.018, 0.2, 0.018, COL.belt], [-0.03, 0.18, -0.1, 0.03, 0.24, 0.06, COL.gunL],
      [-0.03, 0.17, -0.11, 0.03, 0.25, -0.08, COL.gun], [-0.035, -0.17, -0.035, 0.035, -0.07, 0.035, COL.skin]]),
    bat: vox([[-0.018, -0.12, -0.018, 0.018, 0.12, 0.018, COL.belt], [-0.028, 0.12, -0.028, 0.028, 0.42, 0.028, 0xc89a5a],
      [-0.034, 0.3, -0.034, 0.034, 0.5, 0.034, 0xd8aa6a], [-0.035, -0.17, -0.035, 0.035, -0.07, 0.035, COL.skin]]),
    saw: vox([[-0.06, -0.08, -0.12, 0.06, 0.05, 0.08, COL.orange], [-0.05, 0.05, -0.04, 0.05, 0.08, 0.05, COL.gun],
      [-0.012, -0.05, -0.5, 0.012, 0.02, -0.12, COL.silver], [-0.014, -0.06, -0.5, 0.014, -0.045, -0.12, COL.gun],
      [-0.014, 0.015, -0.5, 0.014, 0.03, -0.12, COL.gun], [-0.035, -0.17, -0.02, 0.035, -0.07, 0.05, COL.skin]]),
    katana: vox([[-0.016, -0.12, -0.016, 0.016, 0.06, 0.016, COL.black], [-0.04, 0.06, -0.04, 0.04, 0.075, 0.04, COL.amber],
      [-0.008, 0.075, -0.02, 0.008, 0.62, 0.016, COL.silver], [-0.008, 0.6, -0.02, 0.008, 0.66, 0.0, COL.silver],
      [-0.035, -0.17, -0.035, 0.035, -0.07, 0.035, COL.skin]]),
    // slung low across you: body bottom right, neck up to the left and away, a fretting hand on the neck
    guitar: vox([...lesPaul, [0.03, 0.06, 0.036, 0.075, 0.1, 0.07, COL.skin], [-0.025, 0.36, -0.02, 0.025, 0.4, 0.03, COL.skin]])
      .translate(0, -0.11, 0).scale(0.6, 0.6, 0.6).rotateX(-0.75).rotateZ(0.95).translate(0.01, -0.045, 0.0),
    // 1840: a long halberd held up, a bow with an arrow nocked (held across, left of centre)
    halb: vox([[-0.016, -0.3, -0.016, 0.016, 0.75, 0.016, COL.wood], [-0.01, 0.55, -0.02, 0.01, 0.7, 0.14, COL.silver],
      [-0.01, 0.6, -0.1, 0.01, 0.65, -0.02, COL.silver], [-0.006, 0.75, -0.01, 0.006, 0.88, 0.01, COL.silver],
      [-0.035, -0.17, -0.035, 0.035, -0.07, 0.035, COL.skin], [-0.035, 0.12, -0.035, 0.035, 0.2, 0.035, COL.skin]])
      .scale(0.5, 0.5, 0.5).translate(0, -0.02, 0),
    // the bow held out to the left, canted, an arrow on the string (the drawing hand sits low by your cheek)
    bow: vox([[-0.012, -0.03, -0.012, 0.012, 0.03, 0.012, COL.wood], [-0.01, 0.03, 0.0, 0.01, 0.17, 0.02, COL.wood], [-0.009, 0.17, 0.02, 0.009, 0.26, 0.05, COL.wood],
      [-0.01, -0.17, 0.0, 0.01, -0.03, 0.02, COL.wood], [-0.009, -0.26, 0.02, 0.009, -0.17, 0.05, COL.wood],
      [-0.002, -0.26, 0.05, 0.002, 0.26, 0.055, COL.white],
      [-0.005, -0.005, -0.06, 0.005, 0.005, 0.22, COL.wood], [-0.009, -0.009, -0.09, 0.009, 0.009, -0.06, COL.silver],
      [-0.025, -0.04, -0.02, 0.025, 0.04, 0.025, COL.skin]])
      .rotateZ(0.3).scale(0.55, 0.55, 0.55).translate(-0.2, 0.1, -0.1),
  };
  // an open hand, for slapping politicians at the Place des Nations
  const HAND = vox([[-0.05, -0.03, -0.3, 0.06, 0.0, -0.16, COL.skin], [-0.045, -0.025, -0.38, -0.025, -0.005, -0.3, COL.skin],
    [-0.015, -0.025, -0.4, 0.005, -0.005, -0.3, COL.skin], [0.015, -0.025, -0.39, 0.035, -0.005, -0.3, COL.skin],
    [0.042, -0.025, -0.36, 0.06, -0.005, -0.3, COL.skin], [0.06, -0.025, -0.26, 0.1, -0.005, -0.2, COL.skin],
    [-0.05, -0.04, -0.17, 0.06, 0.01, -0.02, COL.white], [-0.055, -0.05, -0.04, 0.065, 0.02, 0.12, 0x2b2d2f]]);
  let slapT = 0;
  // the sniper rifle: long barrel, a fat scope on top, wooden stock (camera space, barrel ahead along -z)
  const rifleModel = [[-0.028, -0.075, 0.02, 0.028, 0.0, 0.22, COL.wood], [-0.03, -0.045, -0.22, 0.03, 0.012, 0.03, COL.woodL],
    [-0.024, -0.03, -0.2, 0.024, 0.016, 0.02, COL.gun], [-0.009, -0.022, -0.6, 0.009, -0.004, -0.2, COL.gunL],
    [-0.016, -0.028, -0.64, 0.016, 0.002, -0.58, COL.gun], [-0.019, 0.03, -0.19, 0.019, 0.062, 0.0, COL.black],
    [-0.026, 0.024, -0.25, 0.026, 0.068, -0.19, COL.gun], [-0.024, 0.026, 0.0, 0.024, 0.066, 0.05, COL.gun],
    [-0.008, 0.016, -0.15, 0.008, 0.03, -0.12, COL.gun], [-0.008, 0.016, -0.06, 0.008, 0.03, -0.03, COL.gun],
    [-0.006, 0.062, -0.11, 0.006, 0.075, -0.08, COL.gunL], [0.024, 0.0, -0.03, 0.05, 0.014, -0.01, COL.silver],
    [-0.014, -0.09, -0.12, 0.014, -0.03, -0.07, COL.black], [-0.016, -0.13, -0.02, 0.016, -0.04, 0.02, COL.wood]];
  VM.sniper = vox([...rifleModel, [-0.035, -0.17, -0.045, 0.035, -0.09, 0.03, COL.skin], [-0.03, -0.07, -0.3, 0.03, -0.03, -0.22, COL.skin]]);
  // arrows (1840): yours fly with a little drop and stick in walls; the archers' are aimed like the gunmen's shots
  const arrowMesh = new THREE.InstancedMesh(vox([[-0.022, -0.022, -0.4, 0.022, 0.022, 0.4, COL.wood], [-0.03, -0.03, 0.4, 0.03, 0.03, 0.5, COL.silver],
    [-0.002, -0.05, -0.42, 0.002, 0.05, -0.3, COL.white], [-0.05, -0.002, -0.42, 0.05, 0.002, -0.3, COL.white]]), toon({ emissive: 0x6a6a6a }), 48);
  arrowMesh.count = 0; arrowMesh.frustumCulled = false; scene.add(arrowMesh);
  const arrows = [], aDir = new THREE.Vector3(), aQ = new THREE.Quaternion(), aZ = new THREE.Vector3(0, 0, 1), aM = new THREE.Matrix4(), aS = new THREE.Vector3(1, 1, 1);
  function stepArrows(dt) {
    for (let k = arrows.length - 1; k >= 0; k--) {
      const a = arrows[k]; a.t += dt;
      if (a.stuck) { if ((a.stuck -= dt) <= 0) arrows.splice(k, 1); continue; }
      if (a.mine) a.v.y -= 6 * dt;
      const sp = a.v.length(), step = sp * dt; aDir.copy(a.v).divideScalar(sp || 1);
      if (a.mine) {
        const h = rayEnemy(a.p, aDir, step);
        if (h) {
          damage(h.e, h.head ? 3 : 2, aDir.x * 3, aDir.z * 3, 0.3);
          if (h.head) pop("EN PLEIN CASQUE!", "small");
          for (let j = 0; j < 10; j++) { const [x, y, z] = sph(); emit(h.e.x, a.p.y, h.e.z, x * 3, Math.abs(y) * 3, z * 3, j % 2 ? PAL.cream : COL.red, 0.5); }
          arrows.splice(k, 1); continue;
        }
      } else if ((a.left -= step) <= 0) { if (a.hitIt) hurt(a.dmg, a.from); arrows.splice(k, 1); continue; }
      const w = wallHit(a.p, aDir, step + 0.3);
      if (w < step + 0.3 || a.t > 4) {
        a.p.addScaledVector(aDir, Math.min(step, w)); a.stuck = 5;
        for (let j = 0; j < 5; j++) { const [x, y, z] = sph(); emit(a.p.x, a.p.y, a.p.z, x * 2, Math.abs(y) * 2, z * 2, 0x9aa7ab, 0.4); }
        continue;
      }
      a.p.addScaledVector(aDir, step); a.q = (a.q || new THREE.Quaternion()).setFromUnitVectors(aZ, aDir);
    }
    let n = 0;
    for (const a of arrows) { if (n >= 48 || !a.q) continue; arrowMesh.setMatrixAt(n++, aM.compose(a.p, a.q, aS)); }
    arrowMesh.count = n; arrowMesh.instanceMatrix.needsUpdate = true;
  }
  const vmMat = toon({ emissive: 0x555555 });
  const vm = new THREE.Mesh(VM.pistol, vmMat); vm.renderOrder = 9; scene.add(vm);
  const flashMesh = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.07), new THREE.MeshBasicMaterial({ color: 0xffd27a }));
  flashMesh.visible = false; scene.add(flashMesh); mats.push(flashMesh.material);
  // the power chord's shockwave: a bright ring on the ground and a see-through wall of sound, growing out from you
  const waveMat = c => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const shockRing = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 96).rotateX(-Math.PI / 2), waveMat(PAL.amber));
  const shockWall = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 96, 1, true).translate(0, 0.5, 0), waveMat(PAL.cream));
  for (const o of [shockRing, shockWall]) { o.visible = false; o.frustumCulled = false; o.renderOrder = 8; scene.add(o); mats.push(o.material); }
  let shock = null;                    // { x, y, z, r, queue: villains still to reach, n: floored so far }

  // ================================================================ particles: square points = little cubes
  const NP = 2500, pPos = new Float32Array(NP * 3), pCol = new Float32Array(NP * 3), P = [];
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3)); pGeo.setAttribute("color", new THREE.BufferAttribute(pCol, 3));
  const pts = new THREE.Points(pGeo, new THREE.PointsMaterial({ size: 0.16, sizeAttenuation: true, vertexColors: true }));
  pts.frustumCulled = false; scene.add(pts); mats.push(pts.material);
  const cTmp = new THREE.Color();
  function emit(x, y, z, vx, vy, vz, col, life, grav = 9.8, bounce = true) {
    if (P.length < NP) P.push({ x, y, z, vx, vy, vz, c: cTmp.set(col).clone(), t: 0, life, grav, bounce });
  }
  const sph = () => { const a = rnd(0, Math.PI * 2), u = rnd(-1, 1), s = Math.sqrt(1 - u * u); return [Math.cos(a) * s, u, Math.sin(a) * s]; };
  function burst(x, y, z, cols, n = 60, sp = 5) {
    for (let k = 0; k < n; k++) { const [a, b, c] = sph(); emit(x, y + rnd(0, 1.7), z, a * sp * rnd(0.3, 1), Math.abs(b) * sp * rnd(0.5, 1.4), c * sp * rnd(0.3, 1), cols[(Math.random() * cols.length) | 0], rnd(0.8, 1.6)); }
  }
  function stepParticles(dt) {
    let n = 0;
    for (let k = P.length - 1; k >= 0; k--) {
      const q = P[k]; q.t += dt;
      if (q.t >= q.life) { P[k] = P[P.length - 1]; P.pop(); continue; }
      q.vy -= q.grav * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
      if (q.bounce && q.vy < 0) { const g = surfaceAt(q.x, q.z) + 0.08; if (q.y < g) { q.y = g; q.vy *= -0.3; q.vx *= 0.6; q.vz *= 0.6; } }
    }
    for (const q of P) {
      pPos[n * 3] = q.x; pPos[n * 3 + 1] = q.y; pPos[n * 3 + 2] = q.z;
      pCol[n * 3] = q.c.r; pCol[n * 3 + 1] = q.c.g; pCol[n * 3 + 2] = q.c.b; n++;
    }
    pGeo.setDrawRange(0, n);
    pGeo.attributes.position.needsUpdate = pGeo.attributes.color.needsUpdate = true;
  }
  // enemy tracers: short-lived line segments
  const NT = 24, tPos = new Float32Array(NT * 6), tracers = [];
  const tGeo = new THREE.BufferGeometry(); tGeo.setAttribute("position", new THREE.BufferAttribute(tPos, 3));
  const tLines = new THREE.LineSegments(tGeo, new THREE.LineBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.9, depthWrite: false }));
  tLines.frustumCulled = false; scene.add(tLines); mats.push(tLines.material);
  function tracer(a, b) { if (tracers.length >= NT) tracers.shift(); tracers.push({ a: a.clone(), b: b.clone(), t: 0 }); }
  function stepTracers(dt) {
    for (let k = tracers.length - 1; k >= 0; k--) if ((tracers[k].t += dt) > 0.07) tracers.splice(k, 1);
    tracers.forEach((s, k) => { tPos.set([s.a.x, s.a.y, s.a.z, s.b.x, s.b.y, s.b.z], k * 6); });
    tGeo.setDrawRange(0, tracers.length * 2); tGeo.attributes.position.needsUpdate = true;
  }
  X.dirty();

  // ================================================================ street names: pixel signs floating over the street
  // official axes (SITG, tools/streets.py). A sign every ~90 m of each street, shown within 150 m of you; each name's
  // texture is drawn once, when first needed. Billboards, so they read from any side, with a little arrow down.
  const signs = [], signMats = new Map(), signGroup = new THREE.Group();
  scene.add(signGroup);
  fetch("data/3dlite/streets.json").then(r => r.ok ? r.json() : []).then(list => {
    const byName = new Map();
    for (const [name, pts] of list) {
      const mine = byName.get(name) || []; byName.set(name, mine);
      let acc = 45;                                    // first sign 45 m into the piece, then every 90 m
      for (let k = 2; k < pts.length; k += 2) {
        const ax = pts[k - 2], az = pts[k - 1], bx = pts[k], bz = pts[k + 1], L = Math.hypot(bx - ax, bz - az);
        while (acc <= L) {
          const f = acc / L, x = ax + (bx - ax) * f, z = az + (bz - az) * f;
          acc += 90;
          if (code(x, z) >= 1 && code(x, z) <= 180) continue;              // under a building (passage)
          if (mine.some(o => Math.hypot(o.x - x, o.z - z) < 60)) continue;
          const sg = { name, x, z, a: Math.atan2(bx - ax, bz - az), s: null }; mine.push(sg); signs.push(sg);
        }
        acc -= L;
      }
      if (!mine.length) {                              // short street: one sign in the middle
        const m = Math.max(2, (pts.length >> 2) * 2), x = pts[m], z = pts[m + 1], a = Math.atan2(pts[m] - pts[m - 2], pts[m + 1] - pts[m - 1]);
        if (!(code(x, z) >= 1 && code(x, z) <= 180)) { const sg = { name, x, z, a, s: null }; mine.push(sg); signs.push(sg); }
      }
    }
    signT = 0;
  }).catch(() => {});
  function signMat(name) {
    let m = signMats.get(name); if (m) return m;
    const text = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();   // the pixel font has no accents
    const fs = 16, cv = document.createElement("canvas"), g = cv.getContext("2d");
    g.font = `${fs}px "Press Start 2P", monospace`;
    cv.width = Math.ceil(g.measureText(text).width) + 8; cv.height = fs + 8;
    g.font = `${fs}px "Press Start 2P", monospace`; g.textBaseline = "middle"; g.textAlign = "center";
    const cx = cv.width / 2, cy = cv.height / 2 + 1;
    g.fillStyle = "rgba(3,31,41,0.55)";                                      // a hairline dark edge so it reads on the sky
    for (const [ox, oy] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) g.fillText(text, cx + ox, cy + oy);
    g.fillStyle = "#edb957"; g.fillText(text, cx, cy);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.LinearMipmapLinearFilter;
    m = new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0.8, depthWrite: false, fog: true });
    m.userData.aspect = cv.width / cv.height; signMats.set(name, m); return m;
  }
  // a double-headed pixel arrow under each plate, turned every frame to the street's direction on screen
  const arrowTex = (() => {
    const cv = document.createElement("canvas"), g = cv.getContext("2d"), u = 4, A = [
      "..X..................X..", ".XX..................XX.", "XXXXXXXXXXXXXXXXXXXXXXXX", "XXXXXXXXXXXXXXXXXXXXXXXX", ".XX..................XX.", "..X..................X.."];
    cv.width = A[0].length * u + 8; cv.height = A.length * u + 8;
    g.fillStyle = "rgba(3,31,41,0.55)";
    A.forEach((row, r) => [...row].forEach((ch, c) => { if (ch === "X") for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) g.fillRect(4 + c * u + ox * 2, 4 + r * u + oy * 2, u, u); }));
    g.fillStyle = "#edb957";
    A.forEach((row, r) => [...row].forEach((ch, c) => { if (ch === "X") g.fillRect(4 + c * u, 4 + r * u, u, u); }));
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter;
    t.userData = { aspect: cv.width / cv.height }; return t;
  })();
  const pA = new THREE.Vector3(), pB = new THREE.Vector3();
  function turnArrows() {
    for (const sg of signs) {
      if (!sg.ar || !sg.ar.visible) continue;
      pA.set(sg.x - Math.sin(sg.a) * 4, sg.ar.position.y, sg.z - Math.cos(sg.a) * 4).project(camera);
      pB.set(sg.x + Math.sin(sg.a) * 4, sg.ar.position.y, sg.z + Math.cos(sg.a) * 4).project(camera);
      if (pA.z > 1 || pB.z > 1) continue;
      sg.ar.material.rotation = Math.atan2((pB.y - pA.y) / camera.aspect, pB.x - pA.x) ;
    }
  }
  let signT = 0;
  function updateSigns(dt) {
    if ((signT -= dt) > 0) return; signT = 0.5;
    let added = false;
    for (const sg of signs) {
      const near = Math.abs(sg.x - pl.x) < 150 && Math.abs(sg.z - pl.z) < 150;
      if (near && !sg.s) {
        const m = signMat(sg.name); sg.s = new THREE.Sprite(m);
        const hgt = 1.0; sg.s.scale.set(hgt * m.userData.aspect, hgt, 1); sg.s.center.set(0.5, 0);
        sg.s.position.set(sg.x, surfaceAt(sg.x, sg.z) + 4.45, sg.z); signGroup.add(sg.s); added = true;
        sg.ar = new THREE.Sprite(new THREE.SpriteMaterial({ map: arrowTex, transparent: true, opacity: 0.8, depthWrite: false, fog: true }));
        sg.ar.scale.set(0.8 * arrowTex.userData.aspect, 0.8, 1); sg.ar.position.set(sg.x, surfaceAt(sg.x, sg.z) + 4.0, sg.z); signGroup.add(sg.ar);
      }
      if (sg.s) sg.s.visible = sg.ar.visible = near;
    }
    if (added) X.dirty();
  }

  // ================================================================ sound (WebAudio, made on the fly)
  let ac = null, master = null, muted = localStorage.getItem(MUTE_KEY) === "1";
  function audio() {
    if (ac) return ac;
    try { ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createGain(); master.gain.value = muted ? 0 : 0.5; master.connect(ac.destination); } catch { ac = null; }
    return ac;
  }
  let noiseBuf = null;
  function noiseSrc() {
    if (!noiseBuf) { noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const s = ac.createBufferSource(); s.buffer = noiseBuf; return s;
  }
  function noise(dur, f0, f1, q, gain, type = "bandpass", pan = 0, at = 0) {
    if (!audio()) return;
    const t = ac.currentTime + at, s = noiseSrc(), f = ac.createBiquadFilter(), g = ac.createGain(), p = ac.createStereoPanner();
    f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); p.pan.value = pan;
    s.connect(f).connect(g).connect(p).connect(master); s.start(t); s.stop(t + dur);
  }
  function tone(freq, dur, gain, type = "square", at = 0, pan = 0, f1 = freq) {
    if (!audio()) return;
    const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain(), p = ac.createStereoPanner();
    o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    p.pan.value = pan; o.connect(g).connect(p).connect(master); o.start(t); o.stop(t + dur + 0.02);
  }
  let fuzz = null;
  function powerChord() {              // a distorted E5 through a little fuzz: the Ampli-canon
    if (!audio()) return;
    if (!fuzz) {
      fuzz = ac.createWaveShaper(); const n = 1024, cv = new Float32Array(n);
      for (let i = 0; i < n; i++) { const x = i / n * 2 - 1; cv[i] = Math.tanh(6 * x); }
      fuzz.curve = cv; const lp = ac.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 3200; fuzz.connect(lp).connect(master);
    }
    const t = ac.currentTime, g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
    g.connect(fuzz);
    for (const f of [82.4, 123.5, 164.8]) { const o = ac.createOscillator(); o.type = "sawtooth"; o.frequency.value = f; o.detune.value = rnd(-8, 8); o.connect(g); o.start(t); o.stop(t + 1.15); }
  }
  function bigChord() {                // the Les Paul: an E5 with the octave, cranked, a long ring and a little whammy dive
    if (!audio()) return;
    const t = ac.currentTime, sh = ac.createWaveShaper(), n = 2048, cv = new Float32Array(n);
    for (let i = 0; i < n; i++) { const x = i / n * 2 - 1; cv[i] = Math.tanh(14 * x) * 0.9; }
    sh.curve = cv; sh.oversample = "2x";
    const lp = ac.createBiquadFilter(), g = ac.createGain(), out = ac.createGain();
    lp.type = "lowpass"; lp.frequency.setValueAtTime(4200, t); lp.frequency.exponentialRampToValueAtTime(1400, t + 3);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35, t + 0.008);
    out.gain.setValueAtTime(0.5, t); out.gain.setValueAtTime(0.5, t + 2.2); out.gain.exponentialRampToValueAtTime(0.0001, t + 3.4);
    g.connect(sh).connect(lp).connect(out).connect(master);
    const lfo = ac.createOscillator(), lg = ac.createGain(); lfo.frequency.value = 5.5; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(14, t + 1.2); lfo.connect(lg);
    for (const f of [82.4, 123.5, 164.8, 82.4]) {
      const o = ac.createOscillator(); o.type = "sawtooth"; o.frequency.setValueAtTime(f, t);
      o.frequency.setValueAtTime(f, t + 2.3); o.frequency.exponentialRampToValueAtTime(f * 0.7, t + 3.4);
      o.detune.value = rnd(-10, 10); lg.connect(o.detune); o.connect(g); o.start(t); o.stop(t + 3.5);
    }
    lfo.start(t); lfo.stop(t + 3.5);
    tone(55, 0.5, 0.5, "sine", 0, 0, 30);              // the stage kick under it
    noise(1.8, 9000, 3000, 0.4, 0.35, "highpass");     // and a crash
  }
  let hose = null;
  function hoseOn(on) {                // looping hiss while the Jet d'eau runs
    if (!audio()) return;
    if (on && !hose) {
      const s = noiseSrc(), f = ac.createBiquadFilter(), g = ac.createGain(); s.loop = true;
      f.type = "bandpass"; f.frequency.value = 1400; f.Q.value = 0.6; g.gain.value = 0.18;
      s.connect(f).connect(g).connect(master); s.start(); hose = { s, g };
    } else if (!on && hose) { hose.g.gain.setTargetAtTime(0, ac.currentTime, 0.04); hose.s.stop(ac.currentTime + 0.2); hose = null; }
  }
  let saw = null;
  function sawOn(on) {                 // two-stroke buzz: detuned sawtooths with a fast wobble
    if (!audio()) return;
    if (on && !saw) {
      const g = ac.createGain(); g.gain.value = 0.09; g.connect(master);
      const lfo = ac.createOscillator(), lg = ac.createGain(); lfo.frequency.value = 23; lg.gain.value = 18; lfo.connect(lg);
      const os = [92, 184.5].map(f => { const o = ac.createOscillator(); o.type = "sawtooth"; o.frequency.value = f; lg.connect(o.frequency); o.connect(g); o.start(); return o; });
      lfo.start(); saw = { g, os: [...os, lfo] };
    } else if (!on && saw) { saw.g.gain.setTargetAtTime(0, ac.currentTime, 0.05); for (const o of saw.os) o.stop(ac.currentTime + 0.3); saw = null; }
  }
  const sfx = {
    pistol() { noise(0.14, 2400, 300, 0.9, 0.7); tone(180, 0.09, 0.18, "square", 0, 0, 60); },
    enemyShot(vol, pan) { noise(0.12, 1800, 500, 1.1, 0.5 * vol, "bandpass", pan); },
    hit() { tone(880, 0.05, 0.12); },
    kill() { [523, 392, 262, 131].forEach((f, k) => tone(f, 0.09, 0.14, "square", k * 0.06)); noise(0.3, 900, 120, 0.7, 0.4, "lowpass"); },
    hurt() { tone(160, 0.22, 0.2, "square", 0, 0, 55); noise(0.1, 600, 200, 1, 0.3, "lowpass"); },
    punch(pan) { noise(0.08, 500, 120, 1.2, 0.6, "lowpass", pan); },
    bow(pan = 0, vol = 1) { tone(196, 0.14, 0.12 * vol, "triangle", 0, pan, 98); noise(0.12, 3000, 800, 1, 0.3 * vol, "bandpass", pan); },
    zoom() { [262, 330, 392, 523, 659, 784, 1047].forEach((f, k) => tone(f, 0.07, 0.12, "square", 0.55 + k * 0.05)); },
    gulp() { [180, 150, 170].forEach((f, k) => tone(f, 0.1, 0.18, "sine", k * 0.14, 0, f * 0.6)); tone(95, 0.45, 0.16, "sawtooth", 0.5, 0, 70); },
    empty() { tone(1400, 0.03, 0.06); },
    rifle() {                          // a crack, the echo off the old town, then the bolt
      noise(0.3, 3800, 180, 0.7, 0.95); tone(70, 0.25, 0.25, "square", 0, 0, 40);
      noise(0.6, 900, 200, 0.6, 0.22, "lowpass", 0, 0.3); tone(1800, 0.03, 0.08, "square", 0.62); tone(1200, 0.04, 0.08, "square", 0.8);
    },
    over() { [659, 523, 392, 262].forEach((f, k) => tone(f, 0.22, 0.16, "square", k * 0.2)); },
    fanfare() {
      [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, k) => tone(f, 0.11, 0.18, "square", k * 0.075));
      for (const f of [1047, 1319, 1568]) tone(f, 0.55, 0.1, "square", 0.55);
    },
    swing() { noise(0.18, 600, 2400, 0.8, 0.35); },
    thud() { noise(0.12, 400, 90, 1, 0.7, "lowpass"); tone(110, 0.1, 0.2, "square", 0, 0, 50); },
    wave() { [392, 523, 659].forEach((f, k) => tone(f, 0.14, 0.14, "square", k * 0.12)); },
  };

  // ================================================================ overlay (small DOM pieces, nothing full screen)
  const el = document.createElement("div");
  el.id = "shooter"; el.className = `santa shoot${TOUCH ? " touch" : ""}`;
  el.innerHTML = `
    <div class="sscope"><i></i></div>
    <div class="sbar">
      <div class="scol"><span class="slab">SCORE</span><b class="sscore">000000</b></div>
      <div class="scol"><span class="slab">NIVEAU</span><b class="swave">1</b></div>
      <div class="scol"><span class="slab">HI-SCORE</span><b class="shi">000000</b></div>
    </div>
    <canvas class="smap" width="150" height="150"></canvas>
    <canvas class="sbig" hidden></canvas>
    <div class="sboost" hidden><span class="slab">CAFE TURBO</span><b>60</b></div>
    <div class="shealth"><span class="slab">SANTE</span><span class="sblocks hp">${"<i></i>".repeat(10)}</span></div>
    <div class="sweap"><span class="slab sname">PETOIRE</span><b class="sammo">∞</b><span class="sslots">${ORDER.map((w, k) => `<i data-w="${w}">${k + 1}</i>`).join("")}</span></div>
    <div class="sbtnbar"><button class="sbtn smute" type="button"></button><button class="sbtn squit" type="button">QUIT</button><i class="sbreak"></i><button class="sbtn snazi" type="button">DÉSACTIVER LES NAZIS</button></div>
    <div class="scross"></div>
    <button class="sbtn sdown" type="button">DESCENDRE${TOUCH ? "" : " (E)"}</button>
    <div class="sperf" hidden></div>
    <div class="sbanner" hidden></div>
    <div class="spops"></div>
    <div class="scard hud"></div>
    ${TOUCH ? `<div class="sstick" hidden><i></i></div>
    <button class="sbtn stouch sfire" type="button">FEU</button><button class="sbtn stouch sswap" type="button">ARME</button>
    <button class="sbtn stouch spause" type="button">II</button>` : ""}`;
  stage.appendChild(el);
  document.body.classList.add("santa-on");
  const q = s => el.querySelector(s);
  const best = () => +(localStorage.getItem(BEST_KEY) || 0);
  function muteLabel() { q(".smute").textContent = muted ? "SOUND OFF" : "SOUND ON"; }
  muteLabel();
  q(".smute").addEventListener("click", e => {
    e.stopPropagation(); muted = !muted; localStorage.setItem(MUTE_KEY, muted ? "1" : "0"); muteLabel();
    if (master) master.gain.value = muted ? 0 : 0.5;
  });
  q(".squit").addEventListener("click", e => { e.stopPropagation(); stop(); });
  q(".sdown").addEventListener("pointerdown", e => { e.preventDefault(); e.stopPropagation(); if (spit.top) spit.leave(); else descend(); });
  // "Désactiver les Nazis": no such switch. One of two answers at random, as a big arcade banner
  const NAZI_OFF = ["ILS SONT DÉJÀ LÀ\u00a0!", "POUR ÇA, RÉVEILLEZ-VOUS\u00a0!"];
  const naziOff = (cls = "") => banner(NAZI_OFF[Math.floor(Math.random() * NAZI_OFF.length)], "", 2600, `nazioff ${cls}`);
  q(".snazi").addEventListener("click", e => { e.stopPropagation(); naziOff(mode === "play" ? "" : "top"); });
  const touchWas = canvas.style.touchAction;
  if (TOUCH) canvas.style.touchAction = "none";
  if (TOUCH) {
    const fire = q(".sfire"), swap = q(".sswap"), hold = { t: 0, menu: false };
    fire.addEventListener("pointerdown", e => { e.preventDefault(); e.stopPropagation(); audio(); if (mode === "play") { firing = true; shoot(0); } });
    for (const ev of ["pointerup", "pointercancel", "pointerleave"]) fire.addEventListener(ev, () => { firing = false; });
    swap.addEventListener("pointerdown", e => { e.preventDefault(); e.stopPropagation(); hold.menu = false; clearTimeout(hold.t); hold.t = setTimeout(() => { hold.menu = true; if (mode === "play") openMenu(); }, 450); });
    swap.addEventListener("pointerup", e => {
      e.stopPropagation(); clearTimeout(hold.t); if (hold.menu || mode !== "play") return;
      if (perch) { zoomStep(0); return; }
      if (spit.top) { spit.zoom(); return; }
      const order = ORD.filter(w => have[w]); setWeapon(order[(order.indexOf(weapon) + 1) % order.length]);
    });
    q(".spause").addEventListener("click", e => { e.stopPropagation(); if (mode === "play") pause(); });
  }
  let faceT = 0;
  function card(html, buttons) {
    const c = q(".scard");
    c.innerHTML = `${html}<div class="sbtns">${buttons.map(([t, a, cls]) => `<button class="sbtn ${cls || ""}" data-a="${a}" type="button">${t}</button>`).join("")}</div>`;
    c.hidden = false;
    clearInterval(faceT);
    const fc = c.querySelector(".sface");
    if (fc) { let k = 0; drawFaces(fc, 0); faceT = setInterval(() => drawFaces(fc, ++k), 380); }
  }
  q(".scard").addEventListener("click", e => {
    const b = e.target.closest("[data-a]"); if (!b) return;
    e.stopPropagation();
    if (b.dataset.a === "play") { if (ready) newGame(); }
    else if (b.dataset.a === "resume") resume();
    else if (b.dataset.a.startsWith("w:")) pickWeapon(b.dataset.a.slice(2));
    else if (b.dataset.a === "close") closeMenu();
    else if (b.dataset.a === "mute") { muted = !muted; localStorage.setItem(MUTE_KEY, muted ? "1" : "0"); muteLabel(); if (master) master.gain.value = muted ? 0 : 0.5; b.textContent = muted ? "SOUND OFF" : "SOUND ON"; }
    else if (b.dataset.a === "quit") stop();
    else if (b.dataset.a === "nazi") naziOff("top");
    else if (b.dataset.a.startsWith("sk:")) skate?.choose(b.dataset.a.slice(3));
    else if (b.dataset.a.startsWith("tc:")) car?.choose(b.dataset.a.slice(3));
  });
  let toastT = 0;
  function banner(big, small = "", ms = 2200, cls = "") {
    const t = q(".sbanner");
    t.className = `sbanner ${cls}`; t.innerHTML = `<b>${big}</b>${small ? `<span>${small}</span>` : ""}`;
    t.hidden = false; void t.offsetWidth; t.classList.add("go");
    clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, ms);
  }
  const WORDS = ["PAF!", "BIM!", "ADIEU!", "DEHORS!", "VA-T'EN!", "KAPUTT!", "BOUM!", "ZACK!"];
  function pop(text, cls = "") {
    const d = document.createElement("div"); d.className = `spop ${cls}`; d.textContent = text;
    d.style.setProperty("--dx", `${rnd(-60, 60)}px`);
    q(".spops").appendChild(d); setTimeout(() => d.remove(), 1100);
  }

  // pixel portraits for the start screen (16x16 each, drawn in code)
  const FACES = {
    chef: ["....gggggggg....", "...gggggggggg...", "..ggggyyyygggg..", "..gggggggggggg..", ".kkkkkkkkkkkkkk.", "...hhhhhhhsss...",
      "...hhhhsssssss..", "...hhsssssssss..", "...skksssskkss..", "...ssssssssss...", "...sssssSssss....", "....ssskkkss....",
      "....ssssssss....", ".....ssssss.....", "...gggyggyggg....", "..gggggggggggg.."],
    ss: ["................", ".....kkkkkk.....", "...kkkkkkkkkk...", "..kkkkkkkkkkkk..", "..kkkkkkkkkkkk..", ".kkkkkkkkkkkkkk.",
      ".kkssssssssssKk.", "..ksssssssssk...", "...skksssskks...", "...ssssssssss...", "...sssssSssss...", "....ssssssss....",
      "....sssSSsss....", ".....ssssss.....", "...kkykkkkykk...", "..kkkkkkkkkkkk.."],
    skin: ["................", ".....tttttt.....", "....tttttttt....", "...tsssssssst...", "...ssssssssss...", "...SSSssssSSS...",
      "...skksssskks...", "...ssssssssss...", "...sssssSssss...", "....ssssssss....", "....ssRRRRss....", "....ssssssss....",
      ".....ssssss.....", "..rkrrrrrrrrkr..", ".rrkrrwwwrrkrr..", ".rrkrrwkwrrkrr.."],
  };
  const FC = { g: "#56604c", y: "#c9ced2", k: "#15181a", K: "#2a2f33", h: "#14100c", s: "#f0c49c", S: "#cf9a72", t: "#b8987c", r: "#c23a22", R: "#8e2416", w: "#f4f1e8" };
  function drawFaces(cv, k) {
    const g = cv.getContext("2d"), u = 6; g.clearRect(0, 0, cv.width, cv.height);
    Object.values(FACES).forEach((rows, i) => {
      const ox = 16 + i * 120, oy = 10 + ((k + i) % 2) * 4;
      rows.forEach((row, r) => [...row.slice(0, 16)].forEach((ch, c) => { if (FC[ch]) { g.fillStyle = FC[ch]; g.fillRect(ox + c * u, oy + r * u, u, u); } }));
    });
    g.font = "10px 'Press Start 2P', monospace"; g.fillStyle = "#edb957"; g.textAlign = "center";
    ["LE CHEF", "SS", "SKIN"].forEach((t, i) => g.fillText(t, 16 + i * 120 + 48, 124));
  }

  // minimap: the walkable grid painted once (2 m a pixel), drawn rotated round you a few times a second
  const mapBase = document.createElement("canvas"); mapBase.width = CW; mapBase.height = CH;
  let mapNow = mapBase;
  {
    const g = mapBase.getContext("2d"), img = g.createImageData(CW, CH), d = img.data;
    for (let r = 0; r < CH; r++) for (let c = 0; c < CW; c++) {
      const v = occ[2 * r * SX + 2 * c], i = (r * CW + c) * 4;
      const col = v === 255 ? [0x40, 0x68, 0x91] : v >= 1 && v <= 180 ? [0x26, 0x6c, 0x6a] : v > 180 ? [0xb8, 0x4e, 0x25] : [0x03, 0x1f, 0x29];
      d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  }
  const mapCv = q(".smap"), mapG = mapCv.getContext("2d");
  function drawMap() {
    const g = mapG, s = 150, k = 0.75;          // 0.75 px per 2 m cell: 400 m across
    g.save(); g.fillStyle = "#031f29"; g.fillRect(0, 0, s, s);
    g.translate(s / 2, s / 2); g.rotate(-yaw); g.scale(k, k);
    g.imageSmoothingEnabled = false;
    g.drawImage(mapNow, -pl.x / 2, -(pl.z + (mapNow === mapBase ? NZ : 0)) / 2);
    const dot = (x, z, col, r) => { g.fillStyle = col; g.fillRect((x - pl.x) / 2 - r, (z - pl.z) / 2 - r, 2 * r, 2 * r); };
    const icon = (x, z, img, s) => { g.save(); g.translate((x - pl.x) / 2, (z - pl.z) / 2); g.rotate(yaw); g.imageSmoothingEnabled = true; g.drawImage(img, -s / 2, -s / 2, s, s); g.restore(); };
    for (const e of enemies) dot(e.x, e.z, "#ff4a2a", 3);
    for (const m of shownMugs) dot(m.x, m.z, "#edb957", 2.5);
    for (const c of cacheMeshes) if (!c.taken && Math.hypot(c.x - pl.x, c.z - pl.z) < 60) dot(c.x, c.z, "#f5e9cf", 4);
    for (const c of cups) if (c.m.visible) dot(c.x, c.z, "#f4f1e8", 3);
    const sk = skate?.dot(); if (sk?.show && Math.hypot(sk.x - pl.x, sk.z - pl.z) < 150) dot(sk.x, sk.z, "#b84e25", 4);
    SP.dots(dot);
    if (!past) { swans.dots(dot); balloons?.dots(dot); tomatoes.dots(dot); spit.dots(dot); fishing.dots(dot); golf.dots(dot); brawl.dots(dot); pols.dots(dot); bank.dots(dot); PQ.dots(dot); BT.dots(dot); VO.dots(dot); AR.dots(dot); AL.dots(dot, icon); SS.dots(dot); US.dots(dot); MI.dots(dot); JL.mapDot(dot); }
    if (!past && SN.ok && !perch && Math.hypot(SN.x - pl.x, SN.z - pl.z) < 200) dot(SN.x, SN.z, "#f5e9cf", 4);
    SG.mapDot(dot);
    if (car) {                          // the car: always on the map, pinned to its edge when far
      const c = car.dot(), dx = c.x - pl.x, dz = c.z - pl.z, L = Math.hypot(dx, dz), k = L > 180 ? 180 / L : 1;
      dot(pl.x + dx * k, pl.z + dz * k, "#c3c8cb", 4);
    }
    g.restore();
    g.fillStyle = "#f5e9cf"; g.beginPath(); g.moveTo(s / 2, s / 2 - 7); g.lineTo(s / 2 - 5, s / 2 + 5); g.lineTo(s / 2 + 5, s / 2 + 5); g.fill();
  }

  // the big map (M, or a tap on the minimap): the city round you, north up, with the places worth knowing
  const bigCv = q(".sbig"), bigG = bigCv.getContext("2d");
  const ll2s = (lon, lat) => X.lv95ToScene(...toLV95(lon, lat));
  const PLACES = [                       // today: [label, x, z, colour]
    ["CYGNES", ...ll2s(6.15460, 46.21028), "#f6f3ea"], ["JET D'EAU", ...ll2s(6.15589, 46.20737), "#7fd0e0"],
    ["TELESCOPE", ...X.lv95ToScene(2498975, 1119395), "#8fb3c2"],
    ["RHINO", 2147.2, 2831.1, "#e8322a"],  // the squat's red horn (rhino.js)
    ...COFFEE.map(c => ["CAFE " + c.where, ...ll2s(...c.ll), "#f4f1e8"]),
  ];
  if (X.reform) PLACES.push(["BALLONS", 1968.75, 2400, "#edb957"]);
  PLACES.push(["TOMATES", ...X.lv95ToScene(2500302.5, 1117448), "#e0503a"]);
  if (NAT) PLACES.push(["POLITICIENS", NAT.chair[0], NAT.chair[1], "#b8d4a0"]);
  PLACES.push(["LINGOTS", 1755, 2044, "#edb957"]);
  PLACES.push(["PECHE", 2116, 1772, "#3f7fb0"]);
  PLACES.push(["LES PAQUIS", 2030, 1170, "#f06aa8"], ["BOIS DE LA BATIE", 285, 2560, "#c9a36b"]);
  let gates = null;                      // 1840: the three gates, from the fortification parts
  function pastPlaces() {
    if (!gates && oldData) {
      const by = new Map();
      for (const [, , rs, kind, name] of oldData.forts) if (kind === "gate") {
        const r = rs[0], g = by.get(name) || [0, 0, 0];
        for (let k = 0; k < r.length; k += 2) { g[0] += r[k]; g[1] += r[k + 1]; g[2]++; }
        by.set(name, g);
      }
      gates = [...by].map(([n, g]) => [n.toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""), g[0] / g[2], g[1] / g[2], "#edb957"]);
    }
    return [...(gates || []), ["VIEILLE VILLE", 2150, 2330, "#f5e9cf", 1]];
  }
  let bigOn = false, bigMode = "play";
  function bigMap(on) {
    if (on === bigOn) return;
    if (on && mode !== "play") return;
    bigOn = on; bigCv.hidden = !on;
    if (on) {
      bigMode = mode; mode = "bigmap"; KEYS.clear(); firing = false; hoseOn(false); sawOn(false);
      if (document.pointerLockElement === canvas) document.exitPointerLock?.();
      drawBig();
    } else { mode = bigMode; last = 0; if (!TOUCH) canvas.requestPointerLock?.(); }
  }
  function drawBig() {
    const dpr = Math.min(2, devicePixelRatio || 1), W = bigCv.clientWidth * dpr, H = bigCv.clientHeight * dpr;
    bigCv.width = W; bigCv.height = H;
    // today: 1.8 km round you; in 1840: you and the walled city (centre 2100/2150) both in view
    const OT = [2100, 2150], dOT = Math.hypot(pl.x - OT[0], pl.z - OT[1]);
    const span = past ? clamp(dOT * 2 + 500, 1500, 3200) : 1800, g = bigG, k = Math.min(W, H) / span;      // px per metre
    const half = [W / k / 2, H / k / 2], c0 = past ? [(pl.x + OT[0]) / 2, (pl.z + OT[1]) / 2] : [pl.x, pl.z];
    const cx = clamp(c0[0], half[0] - 100, SX - half[0] + 100), cz = clamp(c0[1], half[1] - 100 - (past ? 0 : NZ), SZ - half[1] + 100);
    const px = x => (x - cx) * k + W / 2, pz = z => (z - cz) * k + H / 2;
    g.fillStyle = "#031f29"; g.fillRect(0, 0, W, H);
    g.imageSmoothingEnabled = false;
    g.drawImage(mapNow, px(0), pz(mapNow === mapBase ? -NZ : 0), mapNow.width * 2 * k, mapNow.height * 2 * k);
    const fs = Math.round(9 * dpr);
    g.font = `${fs}px "Press Start 2P", monospace`; g.textBaseline = "middle";
    const label = (t, x, z, col, big) => {
      const X0 = px(x), Z0 = pz(z);
      if (!big) { g.fillStyle = "#031f29"; g.fillRect(X0 - 5 * dpr, Z0 - 5 * dpr, 10 * dpr, 10 * dpr); g.fillStyle = col; g.fillRect(X0 - 3.5 * dpr, Z0 - 3.5 * dpr, 7 * dpr, 7 * dpr); }
      g.font = `${big ? fs * 1.6 : fs}px "Press Start 2P", monospace`;
      const w = g.measureText(t).width, tx = big ? X0 - w / 2 : X0 + 9 * dpr;
      g.fillStyle = "rgba(3,31,41,0.78)"; g.fillRect(tx - 3 * dpr, Z0 - fs * (big ? 1.1 : 0.75), w + 6 * dpr, fs * (big ? 2.2 : 1.5));
      g.fillStyle = col; g.fillText(t, tx, Z0 + dpr);
    };
    for (const e of enemies) { g.fillStyle = "#ff4a2a"; g.fillRect(px(e.x) - 3 * dpr, pz(e.z) - 3 * dpr, 6 * dpr, 6 * dpr); }
    if (past) {
      if (oldData) for (const [x, z] of oldData.springs) { g.fillStyle = "#7fd0e0"; g.fillRect(px(x) - 1.5 * dpr, pz(z) - 1.5 * dpr, 3 * dpr, 3 * dpr); }
      for (const p of pastPlaces()) label(...p);
    } else {
      for (const p of PLACES) label(...p);
      for (const c of cacheMeshes) if (c.id && CACHES.some(o => o.id === c.id) && !c.taken) label(c.name, c.x, c.z, "#f5e9cf");
      const sk = skate?.dot(); if (sk) label("SKATEPARK", sk.x, sk.z, "#b84e25");
      if (SN.ok) label("SNIPER", SN.x, SN.z, "#f5e9cf");
      AL.big(px, pz, g, dpr);
    }
    { const m = SP.place(); if (m) label("MERE ROYAUME", m.x, m.z, "#f0a030"); }
    if (car) { const c = car.dot(); label(past ? "VOITURE · RETOUR EN 2026" : "VOITURE · 1840", c.x, c.z, "#c3c8cb"); }
    // you: an arrow along your heading
    g.save(); g.translate(px(pl.x), pz(pl.z)); g.rotate(yaw); g.scale(dpr, dpr);
    g.fillStyle = "#031f29"; g.beginPath(); g.moveTo(0, -14); g.lineTo(-10, 10); g.lineTo(10, 10); g.fill();
    g.fillStyle = "#f5e9cf"; g.beginPath(); g.moveTo(0, -10); g.lineTo(-7, 7); g.lineTo(7, 7); g.fill(); g.restore();
    g.font = `${fs * 1.3}px "Press Start 2P", monospace`; g.textBaseline = "top";
    g.fillStyle = "#edb957"; g.fillText(past ? `GENEVE EN 1840` : "GENEVE", 18 * dpr, 18 * dpr);
    g.font = `${fs}px "Press Start 2P", monospace`; g.fillStyle = "#f5e9cf";
    g.fillText(TOUCH ? "TOUCHER POUR FERMER" : "M OU ECHAP: FERMER", 18 * dpr, 18 * dpr + fs * 2.2);
    if (past) g.fillText("ENTREE DE LA VILLE: PAR LES PORTES", 18 * dpr, 18 * dpr + fs * 4);
  }
  bigCv.addEventListener("pointerdown", e => { e.preventDefault(); e.stopPropagation(); bigMap(false); });
  mapCv.addEventListener("pointerdown", e => { if (mode === "play") { e.preventDefault(); e.stopPropagation(); bigMap(true); } });

  // ================================================================ game state
  let mode = "intro";                  // intro | play | pause | over
  let yaw = 0, pitch = 0;              // yaw 0 = looking north (-z)
  const pl = { x: sx0, z: sz0, y: 0, hp: 100, bob: 0, shake: 0, moving: 0 };
  let playT = 0, score = 0, kills = 0, wave = 0, toSpawn = 0, spawnT = 0, restT = 0, flashA = 0, last = 0;
  let weapon = "pistol", coolT = 0, recoil = 0, firing = false;
  let ORD = ORDER;                       // the weapons of the current era (ORDER_PAST in 1840)
  const have = Object.fromEntries([...ORDER, "bow", "halb"].map(w => [w, w === "pistol"])), ammo = { amp: 0, jet: 0, saw: 0, guitar: 0 };
  let swingT = 0, swingHit = false, awarded = false, boostT = 0;
  const enemies = [];
  const mugCool = new Map(); let shownMugs = [], mugT = 0, flowT = 0, mapT = 0;
  const T3 = X.terraces.map((t, i) => ({ i, x: t.c[0], z: t.c[1] })).filter(t => reachAt(t.x, t.z));
  // start at the app's "Départ" pin (app.start = [lon, lat]) when it sits on a street in the city,
  // facing the longest open view; otherwise in front of Cornavin station, looking down the rue du Mont-Blanc
  // nearestReach gives the corner of a 2 m cell that is only half open: the metre under it can be a wall, and the
  // player would spawn inside a building and be stuck. Look round it for a spot with a whole body's room
  function standSpot(x0, z0) {
    const R = BODY_R + 0.15, roomy = (x, z) => {
      if (!reachAt(x, z) || !free(x, z)) return false;
      for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; if (!free(x + Math.cos(a) * R, z + Math.sin(a) * R)) return false; }
      return true;
    };
    for (let d = 0; d <= 30; d += 0.5) for (let k = 0, n = Math.max(1, Math.round(d * 8)); k < n; k++) {
      const t = k / n * 2 * Math.PI, x = x0 + Math.cos(t) * d, z = z0 + Math.sin(t) * d;
      if (roomy(x, z)) return [x, z];
    }
    return [x0, z0];
  }
  function startSpot() {
    if (app.start) {
      const [px, pz] = X.lv95ToScene(...toLV95(...app.start));
      if (px >= 0 && pz >= -NZ && px < SX && pz < SZ) {
        const [x, z] = standSpot(...nearestReach(Math.round(px), Math.round(pz)));
        if (Math.hypot(x - px, z - pz) < 60) {
          const y = surfaceAt(x, z) + EYE; let by = 0, bd = -1;
          for (let k = 0; k < 24; k++) {
            const a = k / 24 * 2 * Math.PI, d = wallHit({ x, y, z }, { x: Math.sin(a), y: 0, z: -Math.cos(a) }, 150);
            if (d > bd) { bd = d; by = a; }
          }
          return [x, z, by];
        }
      }
    }
    const [x, z] = standSpot(...nearestReach(Math.round(sx0), Math.round(sz0))); return [x, z, START_YAW];
  }
  function toStart() { const [x, z, a] = startSpot(); pl.x = x; pl.z = z; pl.y = surfaceAt(x, z) + EYE; yaw = a; pitch = 0; }
  toStart();
  hideMelee();
  // Plainpalais skatepark (skate.js): a skateboard on the deck; the drawn model only
  const skate = X.skatepark ? startSkate({ X, THREE, scene, camera, controls, vox, toon, COL, PAL, emit, burst, flash, TOUCH, el,
    snd: { audio, noise, tone, noiseSrc, master: () => master },
    card, banner, pop, hideCard: () => { q(".scard").hidden = true; },
    setMode: m => { mode = m; KEYS.clear(); firing = false; hoseOn(false); sawOn(false); },
    unlock: () => { menuOpening = true; if (document.pointerLockElement === canvas) document.exitPointerLock?.(); setTimeout(() => { menuOpening = false; }, 300); },
    resume: () => { q(".scard").hidden = true; mode = "play"; last = 0; hud(); if (!TOUCH) canvas.requestPointerLock?.(); },
    hands: on => { vm.visible = on; },
    sync: (x, z, y, a) => { pl.x = x; pl.z = z; yaw = a; },
    place: (x, z, a) => { const [nx, nz] = nearestReach(Math.round(x), Math.round(z)); pl.x = nx; pl.z = nz; pl.y = surfaceAt(nx, nz) + EYE; yaw = a; pitch = 0; },
  }) : null;
  const best0 = best();
  // stargazing at Parc Trembley (stargaze.js): a telescope and a blanket on the lawn
  const SG = createStargaze({ X, V3, el, TOUCH, COL, vox, toon, nearestReach, surfaceAt, banner, pop, tone, flash,
    game: {
      pl, get mode() { return mode; }, set mode(v) { mode = v; last = 0; KEYS.clear(); firing = false; hoseOn(false); sawOn(false); },
      get yaw() { return yaw; }, set yaw(v) { yaw = v; }, get pitch() { return pitch; }, set pitch(v) { pitch = v; },
      score(n) { score += n; hud(); },
      fade(dt) { if (flashA > 0) { flashA = Math.max(0, flashA - dt * 1.6); X.flash(null, flashA); } },
      hide() { for (const K of Object.values(kinds)) K.body.count = K.legs.count = 0; mugs.count = 0; vm.visible = pts.visible = tLines.visible = flashMesh.visible = false; },
      show() { vm.visible = pts.visible = tLines.visible = true; },
    } });

  // the Jet d'eau (jetlaunch.js): climb onto it, pick a street on the map and it throws you there
  const JL = createJetLaunch({ X, V3, el, TOUCH, mapBase, CW, CH, NZ, EYE, nearestReach, reachAt, free, surfaceAt, groundAt, banner, tone, noise, flash, emit,
    game: {
      pl, get mode() { return mode; }, set mode(v) { mode = v; last = 0; KEYS.clear(); firing = false; hoseOn(false); sawOn(false); },
      get yaw() { return yaw; }, set yaw(v) { yaw = v; }, get pitch() { return pitch; }, set pitch(v) { pitch = v; },
      busy: () => swans.active || balloons?.active || tomatoes.active || spit.active || golf.active || brawl.active || fishing.active || past, score(n) { score += n; hud(); },
      hands(on) { vm.visible = on; flashMesh.visible = false; },
      fade(dt) { if (flashA > 0) { flashA = Math.max(0, flashA - dt * 1.6); X.flash(null, flashA); } },
      frame(dt) { stepParticles(dt); stepTracers(dt); stepArrows(dt); if ((mapT -= dt) <= 0) { mapT = 0.1; drawMap(); } },
    } });

  // the sniper of Saint-Pierre: a rifle on the Cour Saint-Pierre lifts you to the tip of the north tower's pyramid
  const catW = (u, v) => {
    const a = CATHEDRAL.angle * Math.PI / 180;
    return [CATHEDRAL.x + u * Math.cos(a) - v * Math.sin(a), CATHEDRAL.z + u * Math.sin(a) + v * Math.cos(a)];
  };
  const SN = (() => {
    const [rx0, rz0] = catW(...SNIPER.rifle), [x, z] = nearestReach(Math.round(rx0), Math.round(rz0)), [tx, tz] = catW(...SNIPER.tower);
    const [jx, jz] = X.lv95ToScene(...toLV95(6.15589, 46.20737));   // the Jet d'eau: you arrive at the top facing the Rade
    const ok = reachAt(x, z) && Math.hypot(x - rx0, z - rz0) < 25 && tx > 0 && tz > -NZ && tx < SX && tz < SZ;
    const m = new THREE.Mesh(vox(rifleModel), toon({ emissive: 0x6a6a6a })); m.scale.setScalar(3.2); m.castShadow = true; m.visible = ok;
    m.position.set(x, surfaceAt(x, z) + 0.9, z); scene.add(m);
    return { ok, m, x, z, tx, tz, top: CATHEDRAL.ground + SNIPER.tip + EYE - 0.4, aEnd: Math.atan2(jz - tz, jx - tx), away: true, hinted: false };
  })();
  let perch = null;                      // null in the street, else { on: "up" | "top" | "down", t, zoom, ... }
  const pEye = new THREE.Vector3(), pEul = new THREE.Euler(0, 0, 0, "YXZ");
  // where the villains gather while you are up there: the reachable spot in sight of the tower nearest the rifle
  // (the Cour Saint-Pierre itself is hidden behind the nave), so they come into the open trying to get at you
  function gatherSpot() {
    if (SN.gather) return SN.gather;
    const eye = new THREE.Vector3(SN.tx, SN.top, SN.tz), at = new THREE.Vector3();
    let best = null, bd = 1e9;
    for (let z = SN.tz - 90; z <= SN.tz + 90; z += 2) for (let x = SN.tx - 90; x <= SN.tx + 90; x += 2) {
      const r = Math.hypot(x - SN.tx, z - SN.tz); if (r < 25 || r > 90 || !reachAt(x, z) || !clear(x, z, 0.5)) continue;
      const d = Math.hypot(x - SN.x, z - SN.z); if (d >= bd || !los(eye, at.set(x, surfaceAt(x, z) + 1.2, z))) continue;
      bd = d; best = [x, z];
    }
    return (SN.gather = best || [SN.x, SN.z]);
  }
  function climb() {
    const a0 = Math.atan2(pl.z - SN.tz, pl.x - SN.tx), r0 = Math.hypot(pl.x - SN.tx, pl.z - SN.tz);
    let sweep = ((SN.aEnd - a0) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI); if (sweep < Math.PI) sweep += 2 * Math.PI;
    perch = { on: "up", t: 0, zoom: 0, y0: pl.y, a0, r0, sweep };
    mode = "perch"; KEYS.clear(); firing = false; hoseOn(false); sawOn(false); swingT = 0; vm.visible = false; flashMesh.visible = false;
    SN.m.visible = false; el.classList.add("perched");
    flash(PAL.cream, 0.3); sfx.fanfare(); noise(SNIPER.up, 300, 1400, 0.5, 0.15);
    banner("SNIPER!", "ON MONTE EN HAUT DE LA TOUR NORD", 2200, "rocket");
  }
  function perchTop() {
    perch.on = "top"; perch.zoom = 0;
    pl.x = SN.tx; pl.z = SN.tz; pl.y = SN.top; pl.moving = 0;
    yaw = Math.atan2(Math.cos(SN.aEnd), -Math.sin(SN.aEnd)); pitch = -0.22;
    vm.geometry = VM.sniper; vm.visible = true; recoil = -0.6; coolT = 0.3;
    mode = "play"; last = 0; hud();
    banner("LA CATHEDRALE EST A TOI", TOUCH ? "ARME: ZOOM · DESCENDRE: BOUTON" : "CLIC DROIT / Z / MOLETTE: ZOOM · E: DESCENDRE", 3200);
  }
  function zoomStep(d) {
    if (perch?.on !== "top" || mode !== "play") return;
    const z = d === 0 ? (perch.zoom + 1) % SNIPER.zooms.length : clamp(perch.zoom + d, 0, SNIPER.zooms.length - 1);
    if (z === perch.zoom) return;
    perch.zoom = z; tone(z ? 880 + z * 220 : 660, 0.05, 0.08, "square"); hud();
  }
  function descend() {
    if (perch?.on !== "top" || mode !== "play") return;
    perch = { on: "down", t: 0, x0: pl.x, z0: pl.z, y0: pl.y, yaw: Math.atan2(SN.x - pl.x, -(SN.z - pl.z)), pitch0: pitch };
    mode = "perch"; KEYS.clear(); firing = false; vm.visible = false; flashMesh.visible = false; el.classList.remove("scoped");
    noise(SNIPER.down, 1200, 300, 0.5, 0.15);
  }
  function perchOff() {                  // back in the street (or a new game)
    if (!perch) return;
    perch = null; el.classList.remove("perched", "scoped"); vm.geometry = VM[weapon]; vm.visible = true; SN.away = false;
  }
  function perchTick(dt, now) {          // true while the climb up or down owns the camera
    if (!SN.ok) return false;
    if (!perch) {
      SN.m.visible = !past;
      if (past) return false;
      SN.m.rotation.y = now / 600; SN.m.position.y = surfaceAt(SN.x, SN.z) + 0.9 + Math.sin(now / 350) * 0.15;
      if (mode !== "play" || swans.active || balloons?.active || tomatoes.active || spit.active || golf.active || brawl.active || fishing.active) return false;
      const d = Math.hypot(pl.x - SN.x, pl.z - SN.z);
      if (d > 5) SN.away = true;
      if (d < 30 && Math.random() < dt * 8) emit(SN.x + rnd(-1, 1), SN.m.position.y + rnd(0, 1), SN.z + rnd(-1, 1), 0, 1.2, 0, PAL.amber, 0.8, 0, false);
      if (!SN.hinted && d < 60) { SN.hinted = true; banner("UN SNIPER...", "PRENDS-LE: IL TE MONTE SUR LA TOUR", 2400); }
      if (d < 2.2 && SN.away) climb();
      return false;
    }
    if (perch.on === "top") { el.classList.toggle("scoped", perch.zoom > 0); return false; }
    perch.t += dt;
    let y, p;
    if (perch.on === "up") {
      // a spiral round the tower: up fast, in slowly, so you stay clear of the roofs; you watch the tower, then turn round
      const k = Math.min(1, perch.t / SNIPER.up), up = 1 - (1 - k) ** 3, r = perch.r0 * (1 - k * k), a = perch.a0 + perch.sweep * (k * k * (3 - 2 * k));
      p = pEye.set(SN.tx + Math.cos(a) * r, perch.y0 + (SN.top - perch.y0) * up, SN.tz + Math.sin(a) * r);
      const b = clamp((k - 0.55) / 0.45, 0, 1), turn = b * b * (3 - 2 * b);
      const yIn = Math.atan2(-Math.cos(a), Math.sin(a)), aim = Math.atan2(SN.top + 4 - p.y, Math.max(2, r));
      y = yIn + Math.PI * turn; pEul.set(clamp(aim, -0.6, 0.9) * (1 - turn) - 0.22 * turn, -y, 0, "YXZ");
      if (k >= 1) { perchTop(); return false; }
    } else {
      const k = Math.min(1, perch.t / SNIPER.down), f = k * k * (3 - 2 * k), gy = surfaceAt(SN.x, SN.z) + EYE;
      p = pEye.set(perch.x0 + (SN.x - perch.x0) * f, perch.y0 + (gy - perch.y0) * k * k, perch.z0 + (SN.z - perch.z0) * f);
      y = perch.yaw; pEul.set(-0.7 * (1 - k), -y, 0, "YXZ");
      if (k >= 1) { pl.x = SN.x; pl.z = SN.z; pl.y = gy; yaw = perch.yaw; pitch = 0; perchOff(); mode = "play"; last = 0; hud(); return false; }
    }
    camera.position.copy(p); camera.quaternion.setFromEuler(pEul); camera.updateMatrixWorld();
    X.controls.target.set(p.x + Math.sin(y) * 120, groundAt(p.x + Math.sin(y) * 120, p.z - Math.cos(y) * 120), p.z - Math.cos(y) * 120);
    placeEnemies(now); stepParticles(dt); stepTracers(dt); updateSigns(dt); turnArrows();
    if (flashA > 0) { flashA = Math.max(0, flashA - dt * 1.6); X.flash(null, flashA); }
    if ((mapT -= dt) <= 0) { mapT = 0.1; drawMap(); }
    return true;
  }
  function sniperShot() {                // one heavy round, then the bolt: a body shot floors an SS or a skin, a head shot anyone
    if (coolT > 0 || !firing) return;
    coolT = SNIPER.cool; recoil = 1.2; showFlash(); sfx.rifle();
    camera.getWorldDirection(fwd); ro.copy(camera.position);
    const wt = wallHit(ro, fwd, SNIPER.range), h = rayEnemy(ro, fwd, wt);
    const p = ro.clone().addScaledVector(fwd, h ? h.t : wt - 0.2);
    tracer(muzzlePos(eTmp), p);
    if (h) {
      for (let k = 0; k < 24; k++) { const [a, b, c] = sph(); emit(p.x, p.y, p.z, a * 4, b * 4 + 1.5, c * 4, h.head ? 0xffffff : 0xff6a3a, 0.5); }
      damage(h.e, h.head ? 99 : SNIPER.dmg, fwd.x * 5, fwd.z * 5, 0.8);
      pop(h.head ? "PILE DANS LA TETE!" : "TOUCHE!", "small");
    } else if (wt < SNIPER.range) {
      for (let k = 0; k < 12; k++) { const [a, b, c] = sph(); emit(p.x, p.y, p.z, a * 3, Math.abs(b) * 4, c * 3, k % 2 ? PAL.cream : 0x9aa7ab, 0.7); }
    }
    pitch = Math.min(1.35, pitch + 0.03 * camera.fov / 70);      // the kick, smaller through the scope
    alertNear(160);
  }

  // the swans of the Bains des Pâquis (swans.js): a side game with pebbles, entered by walking up to the swan on the jetty
  const swans = makeSwans({
    THREE, scene, camera, vox, toon, rnd, clamp, pl, sph, emit, noise, tone, EYE, SX, SZ, code, free, solid, surfaceAt, groundAt, nearestReach, sfx, q,
    touch: TOUCH, toScene: ll => X.lv95ToScene(...toLV95(...ll)), audioIO: () => audio() && { ac, master },
    yaw: () => yaw, mode: () => mode, firing: () => firing, score: () => score,
    banner, pop, flash, hud, hurt: d => hurt(d), kick: k => { recoil = Math.max(recoil, k); },
    addScore: n => { score += n; hud(); }, heal: n => { pl.hp = Math.min(100, pl.hp + n); hud(); },
    onEnter(geo) {
      enemies.length = 0; firing = false; hoseOn(false); sawOn(false); swingT = 0; vm.geometry = geo; recoil = -0.6; hud();
    },
    onExit() { vm.geometry = VM[weapon]; recoil = -0.6; firing = false; hud(); },
  });
  // paint balloons at the Reformation Wall (balloons.js): a cart on the lawn of the Bastions, the drawn model only
  const balloons = X.reform ? makeBalloons({
    THREE, scene, camera, vox, toon, rnd, clamp, pl, sph, emit, noise, tone, sfx, q, groundAt, solid, nearestReach, wall: X.reform,
    touch: TOUCH, mode: () => mode, firing: () => firing, score: () => score,
    banner, pop, flash, hud, kick: k => { recoil = Math.max(recoil, k); },
    addScore: n => { score += n; hud(); }, heal: n => { pl.hp = Math.min(100, pl.hp + n); hud(); },
    onEnter(geo) { enemies.length = 0; firing = false; hoseOn(false); sawOn(false); swingT = 0; vm.geometry = geo; recoil = -0.6; hud(); },
    onExit() { vm.geometry = VM[weapon]; recoil = -0.6; firing = false; hud(); },
    setVM(geo) { vm.geometry = geo; },
  }) : null;

  // a brawl with hockey hooligans outside the Patinoire des Vernets (brawl.js): pick up the stick on the barrier
  const brawl = makeBrawl({
    THREE, scene, camera, vox, toon, rnd, clamp, pl, sph, emit, noise, tone, sfx, q, groundAt, surfaceAt, solid, free, nearestReach, reach: reachAt,
    touch: TOUCH, toScene: lv => X.lv95ToScene(...lv), audioIO: () => audio() && { ac, master },
    yaw: () => yaw, mode: () => mode, firing: () => firing, score: () => score,
    banner, pop, flash, hud, hurt: d => hurt(d), kick: k => { recoil = Math.max(recoil, k); },
    addScore: n => { score += n; hud(); }, heal: n => { pl.hp = Math.min(100, pl.hp + n); hud(); },
    onEnter(geo) { enemies.length = 0; firing = false; hoseOn(false); sawOn(false); swingT = 0; vm.geometry = geo; recoil = -0.6; hud(); },
    onExit() { vm.geometry = VM[weapon]; recoil = -0.6; firing = false; hud(); },
  });
  PLACES.push(["HOCKEY", brawl.home.x, brawl.home.z, "#f2c418"]);

  // rotten tomatoes at the Hôtel de Ville (tomatoes.js): a crate in front of the Grand Conseil's door
  const tomatoes = makeTomatoes({
    THREE, scene, camera, vox, toon, rnd, clamp, pl, sph, emit, noise, tone, sfx, q, groundAt, surfaceAt, solid, free, nearestReach,
    lv: (e, n) => X.lv95ToScene(e, n), touch: TOUCH, audioIO: () => audio() && { ac, master }, yaw: () => yaw,
    mode: () => mode, firing: () => firing, score: () => score,
    banner, pop, flash, hud, kick: k => { recoil = Math.max(recoil, k); },
    addScore: n => { score += n; hud(); }, heal: n => { pl.hp = Math.min(100, pl.hp + n); hud(); },
    onEnter(geo) { enemies.length = 0; firing = false; hoseOn(false); sawOn(false); swingT = 0; vm.geometry = geo; recoil = -0.6; hud(); },
    onExit() { vm.geometry = VM[weapon]; recoil = -0.6; firing = false; hud(); },
  });

  // golf on the quai Gustave-Ador (golf.js): a tee on the promenade, the windows of the lakefront flats to break
  const golf = makeGolf({
    THREE, scene, camera, vox, toon, rnd, clamp, pl, sph, emit, noise, tone, sfx, q, groundAt, surfaceAt, solid, free, nearestReach, standSpot,
    blocks: X.blocks, lv: (e, n) => X.lv95ToScene(e, n), touch: TOUCH, audioIO: () => audio() && { ac, master }, yaw: () => yaw,
    mode: () => mode, firing: () => firing, score: () => score,
    banner, pop, flash, hud, kick: k => { recoil = Math.max(recoil, k); },
    addScore: n => { score += n; hud(); }, heal: n => { pl.hp = Math.min(100, pl.hp + n); hud(); },
    onEnter(geo) { enemies.length = 0; firing = false; hoseOn(false); sawOn(false); swingT = 0; vm.geometry = geo; recoil = -0.6; hud(); },
    onExit() { vm.geometry = VM[weapon]; recoil = -0.6; firing = false; hud(); },
  });
  PLACES.push(["GOLF", golf.home.x, golf.home.z, "#5fb84a"]);

  // fishing at Île Rousseau (fishing.js): a rod and a bucket at the Rousseau statue; perch, pike, then the catfish
  const fishing = makeFishing({
    THREE, scene, camera, vox, toon, rnd, clamp, pl, el, emit, noise, tone, sfx, q, code, free, reachAt, standSpot, groundAt, surfaceAt,
    touch: TOUCH, yaw: () => yaw, mode: () => mode, firing: () => firing,
    busy: () => swans.active || balloons?.active || tomatoes.active || spit.active || golf.active || brawl.active || bank.active || !!perch || past,
    banner, pop, flash, hud, kick: k => { recoil = Math.max(recoil, k); },
    addScore: n => { score += n; hud(); }, heal: n => { pl.hp = Math.min(100, pl.hp + n); hud(); }, setHp: n => { pl.hp = n; hud(); },
    place: (x, z, a) => { pl.x = x; pl.z = z; pl.y = surfaceAt(x, z) + EYE; yaw = a; pitch = -0.08; },
    onEnter(geo) { enemies.length = 0; firing = false; hoseOn(false); sawOn(false); swingT = 0; vm.geometry = geo; recoil = -0.6; hud(); },
    onExit() { vm.geometry = VM[weapon]; recoil = -0.6; firing = false; hud(); },
    setVM(geo) { vm.geometry = geo; },
  });

  // spitting from the Tour du Molard (spit.js): a door at the foot of the tower takes you to the top, the Place du Molard ~21 m below
  const spit = makeSpit({
    THREE, scene, camera, vox, toon, rnd, clamp, pl, sph, emit, noise, tone, sfx, q, groundAt, surfaceAt, solid, free, standSpot, EYE,
    blocks: X.blocks, lv: (e, n) => X.lv95ToScene(e, n), touch: TOUCH, audioIO: () => audio() && { ac, master }, dirty: () => X.dirty(),
    mode: () => mode, firing: () => firing, score: () => score, busy: () => swans.active || balloons?.active || tomatoes.active || golf.active || brawl.active || fishing.active || !!perch || past,
    banner, pop, flash, hud, kick: k => { recoil = Math.max(recoil, k); },
    addScore: n => { score += n; hud(); }, heal: n => { pl.hp = Math.min(100, pl.hp + n); hud(); },
    onEnter(geo) { enemies.length = 0; firing = false; hoseOn(false); sawOn(false); swingT = 0; vm.geometry = geo; recoil = -0.6; flashMesh.visible = false; hud(); },
    onExit() { vm.geometry = VM[weapon]; recoil = -0.6; firing = false; hud(); },
    setMode(m) { mode = m; last = 0; KEYS.clear(); if (m !== "play") firing = false; },
    place(x, y, z, a, p) { pl.x = x; pl.y = y; pl.z = z; yaw = a; pitch = p; pl.moving = 0; },
    perched(on) { el.classList.toggle("perched", on); },
    target(x, z) { X.controls.target.set(x, groundAt(x, z), z); },
    frame(dt) { placeEnemies(performance.now()); stepParticles(dt); stepTracers(dt); updateSigns(dt); turnArrows(); spit.update(0, performance.now());
      if (flashA > 0) { flashA = Math.max(0, flashA - dt * 1.6); X.flash(null, flashA); } if ((mapT -= dt) <= 0) { mapT = 0.1; drawMap(); } },
  });
  if (spit.home) PLACES.push(["CRACHATS", spit.home.x, spit.home.z, "#b9d84a"]);

  // Place des Nations (politicians.js): delegates strolling round the Broken Chair, immune to bullets, not to slaps
  const pols = makePoliticians({ THREE, scene, vox, toon, rnd, clamp, pl, NAT, free, surfaceAt, emit, noise, tone, pop, banner,
    touch: TOUCH, audioIO: () => audio() && { ac, master }, yaw: () => yaw, mode: () => mode, addScore: n => { score += n; hud(); } });
  // the banking district (bank.js): bankers with briefcases of dirty money on the Corraterie, and Operation Lingots,
  // the gold of a fictional bank's vault to carry to a restitution van at Place de Bel-Air
  const bank = makeBank({ THREE, scene, camera, vox, toon, rnd, clamp, pl, el, code, free, reachAt, standSpot, groundAt, surfaceAt, emit, noise, tone, pop, banner, flash, hud, sfx,
    touch: TOUCH, yaw: () => yaw, mode: () => mode, past: () => past, score: () => score, busy: () => swans.active || balloons?.active || fishing.active || spit.active || !!perch,
    addScore: n => { score += n; hud(); }, heal: n => { pl.hp = Math.min(100, pl.hp + n); hud(); }, setHp: n => { pl.hp = n; hud(); },
    place: (x, z, a) => { pl.x = x; pl.z = z; pl.y = surfaceAt(x, z) + EYE; yaw = a; pitch = 0; } });
  // the Pâquis (paquis.js): sex workers on their corners. Shoot at them: two warnings, then they all jump you (game over)
  const PQ = makePaquis({ THREE, scene, camera, vox, toon, rnd, clamp, pl, free, reachAt, surfaceAt, emit, noise, tone, pop, banner, flash, hud,
    touch: TOUCH, audioIO: () => audio() && { ac, master }, yaw: () => yaw, mode: () => mode,
    startMob() { bigMap(false); mode = "mobbed"; KEYS.clear(); firing = false; hoseOn(false); sawOn(false); swingT = 0; shock = null; vm.visible = false; flashMesh.visible = false; },
    over: why => over(why) });
  // Bois de la Bâtie (batie.js): the animal park's residents. Bullets do nothing; the third try, they come and do their business on you
  const BT = makeBatie({ THREE, scene, camera, vox, toon, rnd, clamp, pl, free, reachAt, surfaceAt, emit, noise, tone, pop, banner, flash, hud, layer: el,
    touch: TOUCH, audioIO: () => audio() && { ac, master }, yaw: () => yaw, pitch: () => pitch, mode: () => mode,
    startDung() { bigMap(false); mode = "dung"; KEYS.clear(); firing = false; hoseOn(false); sawOn(false); swingT = 0; shock = null; vm.visible = false; flashMesh.visible = false; },
    endDung() { if (mode === "dung") mode = "play"; vm.visible = true; } });
  // Mère Royaume (soup.js): a circle under her window at the top of the rue de la Monnaie. Carry a bait into it, the villains
  // all walk over to it, and she pours her soup on them from above (today and in 1840)
  const SP = makeSoup({ THREE, scene, camera, vox, toon, rnd, clamp, pl, el, code, free, reachAt, standSpot, groundAt, surfaceAt, emit, noise, tone, pop, banner, flash, hud, sfx,
    touch: TOUCH, past: () => past, mode: () => mode, enemies, spawn: () => spawnOne(), damage, hurt: n => hurt(n, null), walkLine, models: MODELS,
    addScore: n => { score += n; hud(); }, passAt: (c, r) => pass[r * CW + c] === 1, CW, CH, NZ,
    place: (x, z, a) => { pl.x = x; pl.z = z; pl.y = surfaceAt(x, z) + EYE; yaw = a; pitch = 0; } });
  const noHarm = test => PQ.blast(test) || BT.blast(test) || SS.blast(test);   // an area blow that reaches a Pâquis walker or an animal
  // a volcano in Plainpalais (volcano.js): a switch on the wall of rue des Maraîchers 13 raises a cone in the park
  // behind it and starts an eruption (ash plume in the wind, lightning, bombs, lava flows that burn)
  function setCell(x, z, v) {          // today's walk grid, one metre, and the coarse passable cell over it
    if (x < 0 || z < -NZ || x >= SX || z >= SZ) return;
    occ[(z + NZ) * SX + x] = v;
    const c = x >> 1, r = (z + NZ) >> 1, i = 2 * r * SX + 2 * c;
    if (c < CW && r < CH) pass0[r * CW + c] = (walk(occ[i]) + walk(occ[i + 1]) + walk(occ[i + SX]) + walk(occ[i + SX + 1])) >= 2 ? 1 : 0;
  }
  const VO = makeVolcano({ THREE, scene, camera, controls, vox, toon, rnd, clamp, pl, sph, emit, noise, tone, groundAt, surfaceAt, free,
    lv: (e, n) => X.lv95ToScene(e, n), touch: TOUCH, audioIO: () => audio() && { ac, master }, panOf: (x, z) => pan({ x, z }),
    mode: () => mode, past: () => past, hurt: d => hurt(d), damage: (e, d) => damage(e, d), enemies: () => enemies,
    banner, pop, flash, layer: el, canvas: () => canvas, jet: () => V3.jet, sunInfo: X.sunInfo, cutTrees: t => X.cutTrees ? X.cutTrees(t) : 0,
    getCell: (x, z) => (x < 0 || z < -NZ || x >= SX || z >= SZ) ? 255 : occ[(z + NZ) * SX + x], setCell,
    startCine() { bigMap(false); mode = "volcano"; KEYS.clear(); firing = false; hoseOn(false); sawOn(false); swingT = 0; shock = null; vm.visible = false; flashMesh.visible = false; },
    endCine() { if (mode === "volcano") mode = "play"; vm.visible = true; } });
  PLACES.push(["VOLCAN", VO.home.x, VO.home.z, "#d8321e"]);
  // Artamis (artamis.js): a VHS tape on the pavement of the Jonction écoquartier rewinds the block to 2006, with a glitch
  const AR = makeArtamis({ THREE, scene, camera, X, blocks: X.blocks, vox, toon, rnd, clamp, pl, free, standSpot, groundAt,
    lv: (e, n) => X.lv95ToScene(e, n), panOf: (x, z) => pan({ x, z }), tone, noise, banner, pop, flash, layer: el, canvas: () => canvas,
    mode: () => mode, past: () => past, cutTrees: (t, back) => X.cutTrees ? X.cutTrees(t, back) : 0,
    getCell: (x, z) => (x < 0 || z < -NZ || x >= SX || z >= SZ) ? 255 : occ[(z + NZ) * SX + x], setCell,
    startCine() { bigMap(false); mode = "artamis"; KEYS.clear(); firing = false; hoseOn(false); sawOn(false); swingT = 0; shock = null; },
    endCine() { if (mode === "artamis") mode = "play"; } });
  PLACES.push(["ARTAMIS", AR.home.x, AR.home.z, "#f2c418"]);
  // sky-signal allies (allies.js): searchlights round town throw an emblem on the clouds; a kung-fu master drops out of
  // the sky beside you and fights the Nazis with you for a minute
  const AL = makeAllies({ THREE, scene, camera, controls, vox, toon, rnd, clamp, pl, free, standSpot, groundAt, surfaceAt, emit, noise, tone,
    lv: (e, n) => X.lv95ToScene(e, n), touch: TOUCH, panOf: (x, z) => pan({ x, z }), banner, pop, flash, layer: el, sunInfo: X.sunInfo,
    mode: () => mode, past: () => past, enemies: () => enemies, damage: (e, d, kx, kz, st) => damage(e, d, kx, kz, st), yaw: () => yaw,
    place: (x, z, a) => { pl.x = x; pl.z = z; pl.y = surfaceAt(x, z) + EYE; yaw = a; pitch = 0; },
    startCine() { bigMap(false); mode = "allies"; KEYS.clear(); firing = false; hoseOn(false); sawOn(false); swingT = 0; shock = null; vm.visible = false; flashMesh.visible = false; },
    endCine() { if (mode === "allies") mode = "play"; vm.visible = true; } });
  PLACES.push(...AL.places);
  // a sound system in front of the Collège Rousseau (soundsystem.js): speaker stacks, a selector, an MC and a skanking crowd
  // (antiracist skinhead reggae fans among them). Nobody there is a target; the bass keeps the Nazis out, dancing heals
  const SS = makeSoundSystem({ THREE, scene, vox, toon, rnd, clamp, pl, free, surfaceAt, pop, banner, emit, tone, noise, touch: TOUCH,
    damage: (e, d, kx, kz, st) => damage(e, d, kx, kz, st),
    lv: (e, n) => X.lv95ToScene(e, n), audioIO: () => audio() && { ac, master }, panOf: (x, z) => pan({ x, z }),
    mode: () => mode, past: () => past, enemies: () => enemies, heal: n => { if (pl.hp < 100) { pl.hp = Math.min(100, pl.hp + n); hud(); } },
    getCell: (x, z) => (x < 0 || z < -NZ || x >= SX || z >= SZ) ? 255 : occ[(z + NZ) * SX + x], setCell });
  PLACES.push(["SOUND SYSTEM", SS.home.x, SS.home.z, "#e8b830"]);
  // a mirror on a façade of the rue de Saint-Jean (granny.js): the street is reflected in it, and you are an old granny
  const MI = makeGranny({ THREE, scene, camera, renderer: X.renderer, vm, flashMesh, guitar: VM.guitar, lesPaul, blocks: X.blocks, prisms: X.lite && X.prisms, wallCol: X.CLS?.[1], isCity: X.isCity, vox, toon, rnd, clamp, pl, free, groundAt, surfaceAt, tone, pop,
    touch: TOUCH, mode: () => mode, yaw: () => yaw, pitch: () => pitch, recoil: () => recoil, swing: () => swingT > 0 && isMelee(weapon) ? Math.sin(Math.PI * (1 - swingT / WEAPONS[weapon].swing)) : 0,
    place: (x, z, a) => { pl.x = x; pl.z = z; pl.y = surfaceAt(x, z) + EYE; yaw = a; pitch = 0; } });
  PLACES.push(["MIROIR", MI.home.x, MI.home.z, "#e6e6ea"]);
  // L'Usine from the inside (usine.js): two doors, the hall and stairs, Le Rez, Le Zoo, the Moloko / Makhno. usine.js does the
  // walking (US.ok) and the height in there; no villains, no weapons
  const US = makeUsine({ THREE, scene, camera, vox, toon, rnd, clamp, pl, blocks: X.blocks, free, standSpot, groundAt, touch: TOUCH, audioIO: () => audio() && { ac, master },
    noise, banner, pop, flash, dirty: () => X.dirty(), mode: () => mode, past: () => past, sunHeight: () => X.sunInfo().el,
    busy: () => bank.active || AL.active || AR.active || !!perch,
    hideBlocks: X.lite && X.hideBlocks ? t => { const gone = AR.on ? new Set(AR.debug.todays) : null; X.hideBlocks(t || gone ? b => !!(t?.(b) || gone?.has(b)) : null); } : null,
    beer() { if (pl.hp < 100) { pl.hp = Math.min(100, pl.hp + 30); hud(); } sfx.gulp(); pop("SANTE!", "small"); },
    onEnter(a) { enemies.length = 0; tracers.length = 0; firing = false; hoseOn(false); sawOn(false); swingT = 0; shock = null; shockRing.visible = shockWall.visible = false; vm.visible = false; flashMesh.visible = false; yaw = a; pitch = 0; el.classList.add("indoors"); },
    onExit(a) { vm.visible = true; el.classList.remove("indoors"); firing = false; spawnT = 3; yaw = a; pitch = 0; pl.y = surfaceAt(pl.x, pl.z) + EYE; } });
  PLACES.push(...US.places);

  // the time-travel car (timecar.js) on the Plaine de Plainpalais, and Geneva in 1840 (oldgeneva.js)
  let past = false, OG = null, oldData = null;
  if (X.lite && X.setEra) loadOldGeneva().then(d => { oldData = d; }).catch(e => console.warn("old Geneva:", e));
  function placeFree(x, z, a) {          // nearest walkable metre (either era)
    for (let d = 0; d < 40; d++) for (let k = 0; k < Math.max(1, d * 8); k++) {
      const t = k / Math.max(1, d * 8) * 2 * Math.PI, px = x + Math.cos(t) * d, pz = z + Math.sin(t) * d;
      if (free(px, pz) && free(px + 0.4, pz) && free(px - 0.4, pz) && free(px, pz + 0.4) && free(px, pz - 0.4)) { pl.x = px; pl.z = pz; pl.y = surfaceAt(px, pz) + EYE; yaw = a; pitch = 0; return; }
    }
    pl.x = x; pl.z = z; pl.y = surfaceAt(x, z) + EYE; yaw = a; pitch = 0;
  }
  // 1840: the coarse passable grid and the part reachable from the Plaine (built once, on the first jump)
  let past2 = null;
  function pastGrid() {
    const P2 = new Uint8Array(CW * CH), R2 = new Uint8Array(CW * CH), q = new Int32Array(CW * CH);
    for (let r = 0; r < CH; r++) for (let c = 0; c < CW; c++) {
      const x = 2 * c + 0.5, z = 2 * r - NZ + 0.5;
      P2[r * CW + c] = (walk(code(x, z)) + walk(code(x + 1, z)) + walk(code(x, z + 1)) + walk(code(x + 1, z + 1))) >= 2 ? 1 : 0;
    }
    let s = -1;
    for (let d = 0; d < 60 && s < 0; d++) for (let k = 0; k < 16; k++) {
      const c = (1630 + Math.cos(k / 2.55) * d * 2) >> 1, r = (2900 + Math.sin(k / 2.55) * d * 2 + NZ) >> 1;
      if (c >= 0 && r >= 0 && c < CW && r < CH && P2[r * CW + c]) { s = r * CW + c; break; }
    }
    let h = 0, t = 0; if (s >= 0) { R2[s] = 1; q[t++] = s; }
    while (h < t) {
      const i = q[h++], c = i % CW, r = (i / CW) | 0;
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const cc = c + dc, rr = r + dr; if (cc < 0 || rr < 0 || cc >= CW || rr >= CH) continue;
        const j = rr * CW + cc; if (!R2[j] && P2[j]) { R2[j] = 1; q[t++] = j; }
      }
    }
    return { pass: P2, reach: R2 };
  }
  let kit = null;                        // the weapons of the present, kept while we are in 1840
  function slots() { q(".sslots").innerHTML = ORD.map((w, k) => `<i data-w="${w}">${k + 1}</i>`).join(""); }
  function timeJump() {
    if (!oldData) return;
    past = !past;
    enemies.length = 0; tracers.length = 0; arrows.length = 0; toSpawn = 0; spawnT = 2.5;
    hoseOn(false); sawOn(false); swingT = 0; shock = null; shockRing.visible = shockWall.visible = false;
    if (past) {
      OG ??= makeOldGeneva({ X, THREE, scene, D: oldData, SX, SZ, solid: pastSolid() });
      OG.enter(); OCC = OG.occ; BRS = OG.BR; mapNow = OG.mapBase;
      past2 ??= pastGrid(); pass = past2.pass; reach = past2.reach;
      kit = { weapon, have: { ...have } };
      for (const w in have) have[w] = false;
      for (const w of ORDER_PAST) have[w] = true;
      ORD = ORDER_PAST; weapon = "bow"; vm.geometry = VM.bow;
    } else {
      OG.leave(); OCC = occ; BRS = BR; mapNow = mapBase; pass = pass0; reach = reach0;
      if (kit) { Object.assign(have, kit.have); for (const w of ["bow", "halb"]) have[w] = false; weapon = kit.weapon; vm.geometry = VM[weapon]; kit = null; }
      ORD = ORDER;
    }
    slots(); hud();
    signGroup.visible = !past; mugs.count = 0;
    for (const c of cacheMeshes) c.m.visible = !past && !c.taken;
    for (const c of cups) c.m.visible = !past;
    skate?.show?.(!past); tomatoes.show(!past); spit.show(!past); fishing.show(!past); golf.show(!past); brawl.show(!past);
  }
  const car = X.lite && X.setEra ? startTimecar({ X, THREE, scene, camera, controls, vox, toon, PAL, emit, burst, flash, TOUCH, el,
    snd: { audio, noise, tone, noiseSrc, master: () => master },
    card, banner, pop, hideCard: () => { q(".scard").hidden = true; },
    keys: { has: c => KEYS.has(c) }, free, surfaceAt,
    good: (x, z) => { const c = x >> 1, r = (z + NZ) >> 1; return code(x, z) === 0 && c >= 0 && r >= 0 && c < CW && r < CH && reach[r * CW + c] === 1; }, year: 1840, past: () => past, jump: timeJump, shake: k => { pl.shake = Math.max(pl.shake, k); },
    setMode: m => { mode = m; KEYS.clear(); firing = false; hoseOn(false); sawOn(false); },
    unlock: () => { menuOpening = true; if (document.pointerLockElement === canvas) document.exitPointerLock?.(); setTimeout(() => { menuOpening = false; }, 300); },
    resume: () => { q(".scard").hidden = true; mode = "play"; last = 0; hud(); if (!TOUCH) canvas.requestPointerLock?.(); },
    hands: on => { vm.visible = on; },
    sync: (x, z, y, a) => { pl.x = x; pl.z = z; yaw = a; },
    place: (x, z, a) => placeFree(x, z, a),
  }) : null;

  const boostEl = q(".sboost");
  function boostHud() { boostEl.hidden = !(boostT > 0); boostEl.querySelector("b").textContent = String(Math.ceil(boostT)); boostEl.classList.toggle("low", boostT > 0 && boostT <= 10); }
  function hud() {
    const pad = n => String(n * 100).padStart(6, "0");
    q(".sscore").textContent = pad(score); q(".shi").textContent = pad(Math.max(score, best0));
    q(".swave").textContent = String(Math.max(1, wave));
    const n = Math.ceil(pl.hp / 10);
    q(".hp").querySelectorAll("i").forEach((d, k) => d.classList.toggle("on", k < n));
    q(".shealth").classList.toggle("low", pl.hp <= 30);
    q(".sname").textContent = perch ? "SNIPER" : spit.active ? spit.hudName : brawl.active ? brawl.hudName : fishing.active ? fishing.hudName : golf.active ? golf.hudName : tomatoes.active ? tomatoes.hudName : balloons?.active ? balloons.hudName : swans?.active ? `GALETS · CYGNES ${swans.wave}/3` : WEAPONS[weapon].name;
    q(".sammo").textContent = perch ? `x${Math.round(70 / SNIPER.zooms[perch.zoom || 0])}` : spit.active ? spit.hudAmmo : brawl.active ? brawl.hudAmmo : fishing.active ? fishing.hudAmmo : golf.active ? golf.hudAmmo : tomatoes.active ? tomatoes.hudAmmo : balloons?.active ? balloons.hudAmmo : swans?.active ? String(swans.ammo) : weapon === "amp" ? String(Math.floor(ammo.amp)) : weapon === "jet" || weapon === "saw" || weapon === "guitar" ? `${Math.floor(ammo[weapon])}%` : "∞";
    q(".sslots").querySelectorAll("i").forEach(d => { d.classList.toggle("have", have[d.dataset.w]); d.classList.toggle("on", d.dataset.w === weapon); });
  }

  // ---------------------------------------------------------------- villains
  const eTmp = new THREE.Vector3(), eDir = { x: 0, z: 0 }, eye3 = new THREE.Vector3(), plEye = new THREE.Vector3();
  function spawnOne(force) {
    const r = Math.random(), boss = past ? "capt" : "chef";
    const type = force || (wave >= 2 && !enemies.some(e => e.type === boss) && r < 0.12 + wave * 0.02 ? boss : past ? (r < 0.55 ? "halb" : "archer") : r < 0.55 ? "skin" : "ss");
    let spot = null;
    for (let k = 0; k < 80 && !spot; k++) {    // anywhere round you, 35-170 m off, apart from the others, out of sight if we can
      const a = rnd(0, Math.PI * 2), d = perch ? 40 + 150 * Math.sqrt(Math.random()) : 35 + 115 * Math.sqrt(Math.random()), x = pl.x + Math.sin(a) * d, z = pl.z - Math.cos(a) * d;
      if (!reachAt(x, z) || !clear(x, z, 0.5) || !flowDir(x, z, eDir)) continue;   // on the path map round you
      if (k < 60 && enemies.some(o => Math.hypot(o.x - x, o.z - z) < 18)) continue;
      const y = surfaceAt(x, z);
      if (k < 40 && los(eye3.set(x, y + 1.6, z), plEye) !== !!perch) continue;   // out of sight, unless you are up the tower
      spot = [x, z, y];
    }
    if (!spot) return false;
    const T = TYPES[type], hp = T.hp + (type === "chef" || type === "capt" ? Math.floor(wave / 3) : 0);
    // about half start on patrol, strolling the streets until they see or hear you (or lose patience)
    const patrol = Math.random() < 0.7 ? rnd(5, 25) : 0;
    enemies.push({ type, T, x: spot[0], z: spot[1], y: spot[2], yaw: rnd(-Math.PI, Math.PI), hp, hp0: hp, cool: rnd(0.8, 2.5), see: false, seeT: rnd(0, 0.3),
      ph: rnd(0, 6), hitT: 0, stun: 0, kx: 0, kz: 0, stuck: 0, side: Math.random() < 0.5 ? -1 : 1, pace: rnd(0.85, 1.15),
      patrol, head: rnd(-Math.PI, Math.PI), headT: rnd(2, 5), direct: false });
    return enemies[enemies.length - 1];
  }
  function nextWave() {
    wave++; toSpawn = Math.min(40, 3 + wave * 2); spawnT = rnd(0.3, 1.2);
    banner(`VAGUE ${wave}`, wave === 1 ? "LIBEREZ GENEVE!" : wave % 3 === 0 ? "LE CHEF ARRIVE!" : "ILS ARRIVENT!", 2000, "rocket");
    sfx.wave(); hud();
  }
  // body clearance: the centre and four points at radius r are all walkable
  const clear = (x, z, r = 0.3) => free(x, z) && free(x + r, z) && free(x - r, z) && free(x, z + r) && free(x, z - r);
  // can we walk straight there? (sampled every metre on the fine grid)
  function walkLine(ax, az, bx, bz) {
    const L = Math.hypot(bx - ax, bz - az), n = Math.ceil(L);
    for (let k = 1; k <= n; k++) { const f = k / n; if (!clear(ax + (bx - ax) * f, az + (bz - az) * f, 0.3)) return false; }
    return true;
  }
  function snapAlongFlow(e) {        // jump to the centre of the next cell down the flow field (only when nobody sees it)
    const c = (e.x >> 1) - fc0, r = ((e.z + NZ) >> 1) - fr0;
    if (c < 1 || r < 1 || c >= FB - 1 || r >= FB - 1) return false;
    let best = flow[r * FB + c] < 0 ? 1e9 : flow[r * FB + c], bc = null;
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      const v = flow[(r + dr) * FB + c + dc]; if (v >= 0 && v < best) { best = v; bc = [c + dc, r + dr]; }
    }
    if (!bc) return false;
    const x = (bc[0] + fc0) * 2 + 1, z = (bc[1] + fr0) * 2 + 1 - NZ;
    if (!free(x, z)) return false;
    e.x = x; e.z = z; return true;
  }
  function waypoint(e) {
    let c = (e.x >> 1) - fc0, r = ((e.z + NZ) >> 1) - fr0;
    if (c < 1 || r < 1 || c >= FB - 1 || r >= FB - 1) return null;
    if (flow[r * FB + c] < 0) {            // off the field: nearest cell on it
      let best = 1e9, bc = -1, br = -1;
      for (let dr = -3; dr <= 3; dr++) for (let dc = -3; dc <= 3; dc++) {
        const cc = c + dc, rr = r + dr; if (cc < 0 || rr < 0 || cc >= FB || rr >= FB) continue;
        const v = flow[rr * FB + cc]; if (v >= 0 && v + Math.hypot(dr, dc) < best) { best = v + Math.hypot(dr, dc); bc = cc; br = rr; }
      }
      return bc < 0 ? null : [(bc + fc0) * 2 + 1, (br + fr0) * 2 + 1 - NZ];
    }
    let pick = null;
    for (let step = 0; step < 10; step++) {
      let best = flow[r * FB + c], bc = 0, br = 0;
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        const cc = c + dc, rr = r + dr; if (cc < 0 || rr < 0 || cc >= FB || rr >= FB) continue;
        const v = flow[rr * FB + cc]; if (v >= 0 && v < best) { best = v; bc = dc; br = dr; }
      }
      if (!bc && !br) break;
      c += bc; r += br;
      const x = (c + fc0) * 2 + 1, z = (r + fr0) * 2 + 1 - NZ;
      if (step === 0 || walkLine(e.x, e.z, x, z)) pick = [x, z]; else break;
    }
    return pick;
  }
  function enemyMove(e, dt) {
    const T = e.T, spd = T.speed * e.pace * (1 + Math.min(0.5, wave * 0.03)) * (e.stun > 0 ? 0 : 1) * (e.lure ? 1.6 : 1);   // lured: they run to the bait
    const dx = pl.x - e.x, dz = pl.z - e.z, dist = Math.hypot(dx, dz);
    let mx = 0, mz = 0;
    if (e.lure) {                      // drawn to the Mère Royaume's circle (soup.js)
      if (SP.steer(e, dt, eDir)) { mx = eDir.x; mz = eDir.z; }
    } else if (e.patrol > 0) {                // strolling: keep a heading, turn when blocked or bored
      e.patrol -= dt; e.headT -= dt;
      if (e.see || dist < 20) e.patrol = 0;
      const hx = Math.sin(e.head), hz = Math.cos(e.head);
      if (e.headT <= 0 || !clear(e.x + hx * 2, e.z + hz * 2, 0.4)) { e.head = rnd(-Math.PI, Math.PI); e.headT = rnd(2, 6); }
      else { mx = hx * 0.45; mz = hz * 0.45; }
    } else {
      const want = T.melee ? 1 : e.see ? (dist > T.range * 0.6 ? 1 : 0) : 1;   // gunmen stop once in range with a clear shot
      if (want && dist > (T.melee ? 1.1 : 3)) {
        if (e.direct) { mx = dx / dist; mz = dz / dist; }                       // a clear straight run to the player
        else {
          // follow the flow field, aiming at the furthest cell down the path that can be walked to in a straight line
          // (string pulling): smooth corners instead of grazing every wall
          if ((e.wpT = (e.wpT || 0) - dt) <= 0 || !e.wp || Math.hypot(e.wp[0] - e.x, e.wp[1] - e.z) < 1) { e.wpT = 0.4; e.wp = waypoint(e); }
          if (e.wp) { const wx = e.wp[0] - e.x, wz = e.wp[1] - e.z, L = Math.hypot(wx, wz) || 1; mx = wx / L; mz = wz / L; }
          else if (flowDir(e.x, e.z, eDir)) { mx = eDir.x; mz = eDir.z; }
          else { mx = dx / dist; mz = dz / dist; }
        }
        if (e.stuck > 0.5) {
          // blocked: if nobody is looking, hop to the next cell down the flow field; else step sideways
          if (!e.see && snapAlongFlow(e)) e.stuck = 0;
          else { const t = mx; mx = -mz * e.side; mz = t * e.side; if (e.stuck > 1.4) { e.stuck = 0; e.side = -e.side; } }
          if (e.stuck > 0 && e.stuckLong > 5 && snapAlongFlow(e)) { e.stuck = 0; e.stuckLong = 0; }
        }
      }
    }
    let vx = mx * spd + e.kx, vz = mz * spd + e.kz;     // + knockback from the Ampli-canon / Jet d'eau
    e.kx *= Math.max(0, 1 - 4 * dt); e.kz *= Math.max(0, 1 - 4 * dt);
    const nx = e.x + vx * dt, nz = e.z + vz * dt, ox = e.x, oz = e.z;
    if (clear(nx, nz)) { e.x = nx; e.z = nz; }
    else if (clear(nx, e.z)) e.x = nx;
    else if (clear(e.x, nz)) e.z = nz;
    else if (!clear(e.x, e.z) && free(nx, nz)) { e.x = nx; e.z = nz; }   // already scraping a wall: let it slide off
    const moved = Math.hypot(e.x - ox, e.z - oz);
    if ((mx || mz) && moved < spd * Math.hypot(mx, mz) * dt * 0.3) { e.stuck += dt; e.stuckLong = (e.stuckLong || 0) + dt; }
    else { e.stuck = Math.max(0, e.stuck - dt); e.stuckLong = Math.max(0, (e.stuckLong || 0) - dt * 0.5); }
    for (const o of enemies) {          // keep a little apart
      if (o === e) continue; const sx = e.x - o.x, sz = e.z - o.z, d2 = sx * sx + sz * sz;
      if (d2 < 0.64 && d2 > 1e-6) { const d = Math.sqrt(d2), p = (0.8 - d) * 0.5; if (free(e.x + sx / d * p, e.z + sz / d * p)) { e.x += sx / d * p; e.z += sz / d * p; } }
    }
    e.y += (surfaceAt(e.x, e.z) - e.y) * Math.min(1, dt * 10);
    e.walk = moved / Math.max(dt, 1e-3);
    // face the player when seen, else the way we walk
    const ty = e.lure ? SP.face(e, moved, ox, oz) : (e.see || dist < 12) && !e.patrol ? Math.atan2(dx, dz) : (moved > 1e-3 ? Math.atan2(e.x - ox, e.z - oz) : e.yaw);
    let dy = ty - e.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); e.yaw += dy * Math.min(1, dt * 8);
    return dist;
  }
  function enemyAct(e, dt, dist) {
    const T = e.T;
    e.seeT -= dt;
    if (e.seeT <= 0) {
      e.seeT = 0.25; e.see = dist < 90 && los(eye3.set(e.x, e.y + 1.6, e.z), plEye);
      e.direct = e.see && dist < 40 && walkLine(e.x, e.z, pl.x, pl.z);      // seen across the Rhône is not a way across it
    }
    if (e.patrol > 0 || e.lure) return;
    if (e.stun > 0) { e.stun -= dt; return; }
    e.cool -= dt;
    if (e.cool > 0 || mode !== "play") return;
    if (T.melee) {
      if (dist < T.melee && Math.abs(pl.y - EYE - e.y) < 1.5) { e.cool = T.rof; hurt(T.dmg, e); sfx.punch(pan(e)); }
      return;
    }
    if (!e.see || dist > T.range) return;
    e.cool = T.rof * rnd(0.8, 1.4);
    if (T.arrow) {                       // a Savoyard archer: a real arrow you can see coming
      const from = new THREE.Vector3(e.x + Math.sin(e.yaw) * 0.5 - Math.cos(e.yaw) * 0.3, e.y + 1.35, e.z + Math.cos(e.yaw) * 0.5 + Math.sin(e.yaw) * 0.3);
      const chance = clamp(0.6 - dist / 90 + wave * 0.015 - (pl.moving > 0.5 ? 0.2 : 0), 0.08, 0.7), hitIt = Math.random() < chance;
      const aim = plEye.clone().add(new THREE.Vector3(hitIt ? 0 : rnd(-1.8, 1.8), hitIt ? -0.3 : rnd(-0.6, 1.2), hitIt ? 0 : rnd(-1.8, 1.8)));
      const v = aim.clone().sub(from), L = v.length();
      arrows.push({ p: from, v: v.multiplyScalar(38 / L), mine: false, t: 0, stuck: 0, left: L, hitIt, dmg: T.dmg, from: e });
      sfx.bow(pan(e), Math.min(1, 20 / dist)); return;
    }
    const muzzle = eTmp.set(e.x + Math.sin(e.yaw) * 0.8 + Math.cos(e.yaw) * 0.32, e.y + 1.37, e.z + Math.cos(e.yaw) * 0.8 - Math.sin(e.yaw) * 0.32);
    const chance = clamp(0.62 - dist / 85 + wave * 0.015 - (pl.moving > 0.5 ? 0.15 : 0), 0.07, 0.75) * (perch ? 0.5 : 1);   // up the tower, behind the parapet
    const hitIt = Math.random() < chance;
    const aim = plEye.clone().add(new THREE.Vector3(hitIt ? 0 : rnd(-1.5, 1.5), hitIt ? -0.3 : rnd(-0.8, 1), hitIt ? 0 : rnd(-1.5, 1.5)));
    tracer(muzzle, aim);
    for (let k = 0; k < 6; k++) { const [a, b, c] = sph(); emit(muzzle.x, muzzle.y, muzzle.z, a * 2, b * 2, c * 2, 0xffd27a, 0.12, 0, false); }
    sfx.enemyShot(Math.min(1, 25 / dist), pan(e));
    if (hitIt) hurt(T.dmg, e);
  }
  function pan(e) { const rx = Math.cos(yaw), rz = Math.sin(yaw); return clamp(((e.x - pl.x) * rx + (e.z - pl.z) * rz) / Math.max(5, Math.hypot(e.x - pl.x, e.z - pl.z)), -1, 1); }
  function hurt(dmg, from) {
    if (mode !== "play") return;
    pl.hp = Math.max(0, pl.hp - dmg); pl.shake = 0.25; flash(0xff2a1a, 0.38); sfx.hurt(); hud();
    bank.hurt(dmg, from);
    if (pl.hp <= 0) { if (swans.active) swans.knockout(); else if (bank.active) bank.knockout(); else if (brawl.active) brawl.knockout(); else over(); }
  }
  function damage(e, d, kx = 0, kz = 0, stun = 0) {
    e.hp -= d; e.hitT = 0.12; e.kx += kx; e.kz += kz; e.stun = Math.max(e.stun, stun); e.see = true; e.patrol = 0;
    if (e.hp <= 0) {
      const i = enemies.indexOf(e); if (i >= 0) enemies.splice(i, 1);
      const cols = { chef: [COL.coat, COL.coatD, COL.skin, COL.hair, COL.red], ss: [COL.black, COL.blackL, COL.skin, COL.silver, COL.red], skin: [COL.red, COL.jeans, COL.skin, COL.oxblood, COL.white],
        halb: [COL.savoy, COL.white, COL.silver, COL.hose, COL.skin], archer: [COL.jerkin, COL.savoy, COL.white, COL.wood, COL.skin], capt: [COL.silver, COL.savoy, COL.white, COL.plume, COL.skin] }[e.type];
      const boss = e.type === "chef" || e.type === "capt";
      burst(e.x, e.y, e.z, cols, boss ? 140 : 80, 6);
      score += e.T.pts; kills++;
      pop(`+${e.T.pts * 100} ${WORDS[(Math.random() * WORDS.length) | 0]}`, boss ? "big" : "");
      if (e.type === "chef") banner("LE CHEF EST TOMBE!", `+${e.T.pts * 100}`, 1800, "boom");
      if (e.type === "capt") banner("LE CAPITAINE EST TOMBE!", `+${e.T.pts * 100} · VIVE GENEVE!`, 1800, "boom");
      sfx.kill(); hud();
    } else sfx.hit();
  }
  function placeEnemies(now) {
    const M = new THREE.Matrix4(), L = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(1, 1, 1), V = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), ax = new THREE.Vector3(1, 0, 0);
    const cnt = Object.fromEntries(Object.keys(kinds).map(k => [k, 0]));
    for (const e of enemies) {
      const K = kinds[e.type], i = cnt[e.type]++;
      if (i >= MAXE) continue;
      const sw = Math.min(1, (e.walk || 0) / 3), ph = now / (e.T.melee ? 90 : 130) + e.ph, swing = Math.sin(ph) * 0.7 * sw, bob = Math.abs(Math.cos(ph)) * 0.05 * sw + (e.trance ? Math.abs(Math.sin(now / 140 + e.ph)) * 0.16 : 0);   // jumping for joy round the bait
      Q.setFromAxisAngle(up, e.yaw);
      M.compose(V.set(e.x, e.y + bob, e.z), Q, S); K.body.setMatrixAt(i, M);
      const fl = e.hitT > 0 ? 2.4 : e.stun > 0 ? 1.5 : 1;
      cTmp.setRGB(fl, fl * (e.stun > 0 && !(e.hitT > 0) ? 1.2 : 1), fl); K.body.setColorAt(i, cTmp);
      for (const s of [-1, 1]) {
        L.makeRotationAxis(ax, swing * s); L.setPosition(s * 0.12, 0.9, 0);
        K.legs.setMatrixAt(i * 2 + (s > 0 ? 1 : 0), M.clone().multiply(L)); K.legs.setColorAt(i * 2 + (s > 0 ? 1 : 0), cTmp);
      }
    }
    for (const [k, K] of Object.entries(kinds)) {
      K.body.count = Math.min(MAXE, cnt[k]); K.legs.count = K.body.count * 2;
      K.body.instanceMatrix.needsUpdate = K.legs.instanceMatrix.needsUpdate = true;
      K.body.instanceColor.needsUpdate = K.legs.instanceColor.needsUpdate = true;
    }
  }

  // ---------------------------------------------------------------- shooting
  const fwd = new THREE.Vector3(), ro = new THREE.Vector3();
  function rayEnemy(o, d, max) {        // nearest villain along a ray: capsule from the feet to the head
    let bestT = max, hitE = null, head = false;
    for (const e of enemies) {
      const ex = e.x - o.x, ez = e.z - o.z, hd = Math.hypot(d.x, d.z) || 1e-6;
      const t = (ex * d.x + ez * d.z) / (hd * hd); if (t < 0 || t > bestT) continue;
      const px = o.x + d.x * t - e.x, pz = o.z + d.z * t - e.z, y = o.y + d.y * t - e.y;
      if (px * px + pz * pz < 0.42 * 0.42 && y > 0 && y < 1.95) { bestT = t; hitE = e; head = y > 1.5; }
    }
    return hitE && { e: hitE, t: bestT, head };
  }
  function muzzlePos(out) { return out.set(0.17, -0.15, -0.62).applyQuaternion(camera.quaternion).add(camera.position); }
  function shoot(dt) {
    if (mode !== "play" || US.inside) return;
    if (swans.active) { if (firing && !dt) swans.press(); return; }
    if (balloons?.active) { if (firing && !dt) balloons.press(); return; }
    if (tomatoes.active) { if (firing && !dt) tomatoes.press(); return; }
    if (spit.active) { if (firing && !dt) spit.press(); return; }
    if (fishing.active) return;
    if (golf.active) { if (firing && !dt) golf.press(); return; }
    if (brawl.active) { if (firing && !dt) brawl.press(); return; }
    if (perch) { sniperShot(); return; }
    if (firing && coolT <= 0 && swingT <= 0 && pols.trySlap()) {   // a politician within reach: a slap, not a shot
      coolT = 0.45; slapT = 0.32; vm.geometry = HAND; recoil = 0; hoseOn(false); sawOn(false); pl.shake = 0.06; return;
    }
    camera.getWorldDirection(fwd); ro.copy(camera.position);
    if (weapon === "bow") {
      if (coolT > 0 || !firing) return;
      coolT = WEAPONS.bow.cool; recoil = 0.8; sfx.bow();
      const m = muzzlePos(eTmp), sp = WEAPONS.bow.speed;
      arrows.push({ p: m.clone(), v: fwd.clone().multiplyScalar(sp).add(new THREE.Vector3(0, 1.2, 0)), mine: true, t: 0, stuck: 0 });
      alertNear(25); return;
    }
    if (weapon === "pistol") {
      if (coolT > 0 || !firing) return;
      coolT = WEAPONS.pistol.cool; recoil = 1; showFlash(); sfx.pistol();
      const w0 = wallHit(ro, fwd, 220), ip = pols.shotAt(ro, fwd, w0), wt0 = ip || w0, h0 = rayEnemy(ro, fwd, wt0);
      const ib = bank.shotAt(ro, fwd, h0 ? h0.t : wt0);                          // a banker in front catches it (his briefcase bursts)
      const iq = ib ? 0 : PQ.shotAt(ro, fwd, h0 ? h0.t : wt0), wt1 = iq || wt0, h1 = ib || iq ? null : h0;   // a Pâquis walker in the way: a warning
      const ia = ib ? 0 : BT.shotAt(ro, fwd, h1 ? h1.t : wt1), wt2 = ia || wt1, h2 = ia ? null : h1;        // an animal of the Bâtie: no effect
      const is = ib || ia ? 0 : SS.shotAt(ro, fwd, h2 ? h2.t : wt2), wt = is || wt2, h = is ? null : h2;      // someone at the sound system: told off
      if ((ip || ib || iq || ia || is) && !h) { /* bounced off a politician, hit a banker, a warning from the Pâquis, or an animal */ } else if (h) {
        const p = ro.clone().addScaledVector(fwd, h.t);
        for (let k = 0; k < 10; k++) { const [a, b, c] = sph(); emit(p.x, p.y, p.z, a * 3, b * 3 + 1, c * 3, h.head ? 0xffffff : 0xff6a3a, 0.4); }
        damage(h.e, h.head ? 2 : 1, fwd.x * 1.5, fwd.z * 1.5);
        if (h.head) pop("TETE!", "small");
      } else if (wt < 220) {
        const p = ro.clone().addScaledVector(fwd, wt - 0.2);
        for (let k = 0; k < 8; k++) { const [a, b, c] = sph(); emit(p.x, p.y, p.z, a * 2.5, Math.abs(b) * 3, c * 2.5, k % 2 ? PAL.cream : 0x9aa7ab, 0.5); }
      }
      alertNear(70);
    } else if (weapon === "amp") {
      if (coolT > 0 || !firing) return;
      if (ammo.amp < 1) { coolT = 0.3; sfx.empty(); return; }
      ammo.amp -= 1; coolT = WEAPONS.amp.cool; recoil = 1.6; pl.shake = 0.15; powerChord(); flash(PAL.amber, 0.18);
      const m = muzzlePos(eTmp);
      for (let k = 0; k < 160; k++) {    // a cone of sound: rings of amber and cream cubes
        const a = rnd(-0.5, 0.5), b = rnd(-0.25, 0.3), s = rnd(18, 34);
        const d = fwd.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), a); d.y += b;
        emit(m.x, m.y, m.z, d.x * s, d.y * s, d.z * s, k % 3 ? PAL.amber : PAL.cream, rnd(0.5, 0.9), 0, false);
      }
      for (const e of [...enemies]) {
        const dx = e.x - pl.x, dz = e.z - pl.z, d = Math.hypot(dx, dz);
        if (d > 30) continue;
        const ang = Math.acos(clamp((dx * fwd.x + dz * fwd.z) / (d * Math.hypot(fwd.x, fwd.z) || 1), -1, 1));
        if (ang > 0.55 || !los(plEye, eye3.set(e.x, e.y + 1.2, e.z))) continue;
        damage(e, 3, dx / d * 14, dz / d * 14, 1.4);
      }
      noHarm((x, z, y) => {
        const dx = x - pl.x, dz = z - pl.z, d = Math.hypot(dx, dz);
        return d <= 30 && Math.acos(clamp((dx * fwd.x + dz * fwd.z) / (d * Math.hypot(fwd.x, fwd.z) || 1), -1, 1)) <= 0.55 && los(plEye, eye3.set(x, y + 1.2, z));
      });
      alertNear(120); hud();
    } else if (weapon === "guitar") {
      if (coolT > 0 || !firing) return;
      if (ammo.guitar < WEAPONS.guitar.max) { coolT = 0.3; sfx.empty(); pop(`CHARGE ${Math.floor(ammo.guitar)}%`, "small"); return; }
      ammo.guitar = 0; coolT = 1.2; recoil = 2.2; pl.shake = 0.7; bigChord(); flash(PAL.cream, 0.35);
      const R = WEAPONS.guitar.radius, y = surfaceAt(pl.x, pl.z);
      const queue = enemies.map(e => ({ e, d: Math.hypot(e.x - pl.x, e.z - pl.z) })).filter(o => o.d <= R).sort((a, b) => a.d - b.d);
      shock = { x: pl.x, y, z: pl.z, r: 0.5, queue, n: 0 };
      if (noHarm((x, z) => Math.hypot(x - pl.x, z - pl.z) <= R)) return;
      banner("POWER CHORD!", queue.length ? `${queue.length} NAZI${queue.length > 1 ? "S" : ""} DANS LE RAYON` : "MI LA RE... ET PERSONNE", 1800, "boom");
      hud();
    } else if (weapon === "saw") {
      const on = firing && ammo.saw > 0;
      sawOn(on);
      if (!on) { if (firing && ammo.saw <= 0 && coolT <= 0) { sfx.empty(); coolT = 0.4; } return; }
      ammo.saw = Math.max(0, ammo.saw - WEAPONS.saw.use * dt); recoil = Math.max(recoil, 0.25 + Math.random() * 0.2);
      if (noHarm((x, z, y) => inReach(x, z, y, WEAPONS.saw.reach, 0.8))) return;
      for (const e of meleeTargets(WEAPONS.saw.reach, 0.8)) {
        e.sawD = (e.sawD || 0) + dt * WEAPONS.saw.dps;
        if (Math.random() < dt * 30) { const [a, b, c] = sph(); emit(e.x, e.y + 1.1, e.z, a * 3, Math.abs(b) * 3, c * 3, COL.red, 0.5); }
        if (e.sawD >= 1) { e.sawD -= 1; damage(e, 1, 0, 0, 0.2); }
      }
    } else if (isMelee(weapon)) {
      if (coolT > 0 || !firing || swingT > 0) return;
      const W = WEAPONS[weapon]; swingT = W.swing; swingHit = false; coolT = W.swing + 0.05; sfx.swing();
    } else if (weapon === "jet") {
      const on = firing && ammo.jet > 0;
      hoseOn(on);
      if (!on) { if (firing && ammo.jet <= 0 && coolT <= 0) { sfx.empty(); coolT = 0.4; } return; }
      ammo.jet = Math.max(0, ammo.jet - WEAPONS.jet.use * dt); recoil = Math.max(recoil, 0.35);
      const m = muzzlePos(eTmp);
      for (let k = 0; k < 7; k++) {
        const s = rnd(30, 36);
        emit(m.x, m.y, m.z, fwd.x * s + rnd(-0.6, 0.6), fwd.y * s + rnd(-0.4, 0.8), fwd.z * s + rnd(-0.6, 0.6), k % 2 ? 0xdff4ff : 0x7fd0e0, 1.4, 9.8, true);
      }
      const wt = wallHit(ro, fwd, 38); PQ.shotAt(ro, fwd, wt); BT.shotAt(ro, fwd, wt); SS.shotAt(ro, fwd, wt); const h = rayEnemy(ro, fwd, wt);
      if (h) { h.e.jetD = (h.e.jetD || 0) + dt * 6; if (h.e.jetD >= 1) { h.e.jetD -= 1; damage(h.e, 1, fwd.x * 5, fwd.z * 5, 0.3); } else { h.e.kx += fwd.x * 12 * dt; h.e.kz += fwd.z * 12 * dt; } }
    }
  }
  function inReach(x, z, y, reach, arc) {  // something standing at x, z (feet at y) in front of you, within reach
    const hx = Math.sin(yaw), hz = -Math.cos(yaw), dx = x - pl.x, dz = z - pl.z, d = Math.hypot(dx, dz);
    return d < reach + 0.4 && (d < 0.6 || (dx * hx + dz * hz) / d > Math.cos(arc)) && Math.abs(y + 1 - (pl.y - 0.6)) < 1.6;
  }
  function meleeTargets(reach, arc) {   // villains in front of you, within reach (horizontal arc in radians)
    return enemies.filter(e => inReach(e.x, e.z, e.y, reach, arc)).sort((a, b) => Math.hypot(a.x - pl.x, a.z - pl.z) - Math.hypot(b.x - pl.x, b.z - pl.z));
  }
  function swingStep(dt) {             // halfway through the swing, the blow lands
    if (swingT <= 0) return;
    const W = WEAPONS[weapon]; swingT -= dt;
    if (!swingHit && swingT < W.swing * 0.55) {
      swingHit = true;
      if (noHarm((x, z, y) => inReach(x, z, y, W.reach, W.multi ? 1.0 : 0.7))) return;
      const hit = meleeTargets(W.reach, W.multi ? 1.0 : 0.7), hx = Math.sin(yaw), hz = -Math.cos(yaw);
      for (const e of W.multi ? hit : hit.slice(0, 1)) {
        damage(e, W.dmg, hx * W.kb, hz * W.kb, weapon === "bat" ? 0.8 : 0.2);
        for (let k = 0; k < 12; k++) { const [a, b, c] = sph(); emit(e.x, e.y + 1.2, e.z, a * 3, Math.abs(b) * 3, c * 3, k % 2 ? PAL.cream : COL.red, 0.5); }
      }
      if (hit.length) { sfx.thud(); pl.shake = 0.08; }
    }
  }
  function shockStep(dt) {             // the wave grows at `speed` m/s; each villain it reaches is blown off his feet
    if (!shock) return;
    const G = WEAPONS.guitar, s = shock; s.r += G.speed * dt;
    const k = s.r / G.radius, fade = Math.max(0, 1 - k);
    shockRing.visible = shockWall.visible = true;
    shockRing.position.set(s.x, s.y + 0.15, s.z); shockRing.scale.set(s.r, 1, s.r); shockRing.material.opacity = 0.9 * fade;
    shockWall.position.set(s.x, s.y, s.z); shockWall.scale.set(s.r, 2 + 4 * fade, s.r); shockWall.material.opacity = 0.28 * fade;
    for (let j = 0; j < 14; j++) {     // cubes kicked up along the front
      const a = rnd(0, Math.PI * 2), px = s.x + Math.sin(a) * s.r, pz = s.z - Math.cos(a) * s.r;
      emit(px, surfaceAt(px, pz) + 0.2, pz, Math.sin(a) * 6, rnd(2, 6), -Math.cos(a) * 6, j % 3 ? PAL.amber : PAL.cream, rnd(0.3, 0.6));
    }
    while (s.queue.length && s.queue[0].d <= s.r) {
      const { e, d } = s.queue.shift();
      if (!enemies.includes(e)) continue;
      const ux = (e.x - s.x) / (d || 1), uz = (e.z - s.z) / (d || 1);
      for (let j = 0; j < 30; j++) emit(e.x, e.y + rnd(0.3, 1.8), e.z, ux * rnd(8, 16) + rnd(-2, 2), rnd(4, 10), uz * rnd(8, 16) + rnd(-2, 2), j % 2 ? PAL.amber : COL.red, rnd(0.8, 1.4));
      damage(e, e.hp, ux * 30, uz * 30, 2); s.n++;
    }
    if (s.r >= G.radius) {
      shockRing.visible = shockWall.visible = false;
      if (s.n > 1) pop(`${s.n} D'UN SEUL ACCORD!`, "big");
      shock = null;
    }
  }
  function alertNear(r) { for (const e of enemies) if (Math.hypot(e.x - pl.x, e.z - pl.z) < r) { e.seeT = 0; e.patrol = 0; } }
  let flashT = 0;
  function showFlash() { flashT = 0.06; }
  function flash(col, a) { flashA = a; X.flash(col, a); }
  function setWeapon(w) {
    if (!have[w] || w === weapon || swans?.active || balloons?.active || tomatoes.active || spit.active || golf.active || brawl?.active || fishing.active || perch || US.inside) return;
    hoseOn(false); sawOn(false); swingT = 0; weapon = w; vm.geometry = VM[w]; recoil = -0.6; coolT = Math.max(coolT, 0.25); hud();
  }

  // ---------------------------------------------------------------- pickups
  function pickups(dt, now) {
    if ((mugT -= dt) <= 0) {   // which terraces show a beer right now
      mugT = 0.5;
      shownMugs = T3.filter(t => Math.abs(t.x - pl.x) < 110 && Math.abs(t.z - pl.z) < 110 && !(mugCool.get(t.i) > now)).slice(0, MAXM);
    }
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(1.6, 1.6, 1.6), up = new THREE.Vector3(0, 1, 0);
    let n = 0;
    for (const t of shownMugs) {
      if (mugCool.get(t.i) > now) continue;
      const d = Math.hypot(t.x - pl.x, t.z - pl.z);
      if (d < 1.8 && mode === "play") {
        if (pl.hp < 100) {
          pl.hp = Math.min(100, pl.hp + 30); mugCool.set(t.i, now + 90000); sfx.gulp(); flash(PAL.amber, 0.3);
          banner("SANTE!", "+30 · UNE BIERE AU SOLEIL", 1500); hud(); continue;
        }
      }
      Q.setFromAxisAngle(up, now / 700 + t.i);
      M.compose(V.set(t.x, surfaceAt(t.x, t.z) + 0.5 + Math.sin(now / 300 + t.i) * 0.1, t.z), Q, S); mugs.setMatrixAt(n++, M);
    }
    mugs.count = n; mugs.instanceMatrix.needsUpdate = true;
    for (const c of cups) {
      c.m.visible = !(c.back > now);
      if (!c.m.visible) continue;
      const y = surfaceAt(c.x, c.z) + 0.3 + Math.sin(now / 350 + 1) * 0.12;
      c.m.rotation.y = now / 700; c.m.position.y = y;
      const d = Math.hypot(c.x - pl.x, c.z - pl.z);
      if (d < 30 && Math.random() < dt * 6) emit(c.x + rnd(-0.25, 0.25), y + 1.0, c.z + rnd(-0.25, 0.25), rnd(-0.1, 0.1), 0.7, rnd(-0.1, 0.1), PAL.cream, 1.4, 0, false);
      if (d < 2.2 && mode === "play") {
        c.back = now + BOOST.back; c.m.visible = false; boostT = BOOST.s;
        sfx.gulp(); sfx.zoom(); flash(0xb07a45, 0.35);
        banner("CAFE!", `TURBO 1 MINUTE · ${c.where}`, 2400, "rocket"); boostHud();
      }
    }
    for (const c of cacheMeshes) {
      if (c.taken) continue;
      c.m.rotation.y = now / 600; c.m.position.y = groundAt(c.x, c.z) + 0.6 + Math.sin(now / 350) * 0.15;
      const d = Math.hypot(c.x - pl.x, c.z - pl.z);
      if (d < 25 && Math.random() < dt * 8) emit(c.x + rnd(-0.8, 0.8), c.m.position.y + rnd(0, 1.2), c.z + rnd(-0.8, 0.8), 0, 1.2, 0, PAL.amber, 0.8, 0, false);
      if (d < 2.2 && mode === "play") {
        c.taken = true; c.m.visible = false; have[c.id] = true;
        if (WEAPONS[c.id].max) ammo[c.id] = WEAPONS[c.id].max;
        setWeapon(c.id);
        banner(`${c.name}!`, `TROUVE A ${c.where} · TOUCHE ${ORDER.indexOf(c.id) + 1}`, 2600, "rocket");
        setTimeout(() => sfx.fanfare(), 150); hud();
        if (!awarded && MELEE.every(w => have[w])) { awarded = true; setTimeout(award, 2800); }
      }
    }
  }

  // ---------------------------------------------------------------- input
  let locked = false;
  const look = (dx, dy, k) => { if (perch || spit.top) k *= camera.fov / 70; yaw += dx * k; pitch = clamp(pitch - dy * k, spit.top ? -1.52 : -1.35, 1.35); };
  const onMove = e => { if (TOUCH || e.pointerType === "touch") return touchMove(e); if (mode === "play" && locked) look(e.movementX, e.movementY, 0.0022); };
  const onDown = e => {
    if (TOUCH || e.pointerType === "touch") return touchDown(e);
    if (mode !== "play") return;
    if (!locked) { if (!TOUCH) canvas.requestPointerLock?.(); return; }
    if (e.button === 0) { firing = true; shoot(0); }
    else if (e.button === 2) { if (spit.top) spit.zoom(); else zoomStep(0); }
  };
  const onCtx = e => e.preventDefault();
  const onUp = e => { if (TOUCH || e.pointerType === "touch") return touchUp(e); if (e.button === 0) firing = false; };
  // ---- thumbs: a stick appears where the left thumb lands; the right thumb drags the view
  const stick = { id: null, x0: 0, y0: 0, x: 0, y: 0 }, lookT = { id: null, x: 0, y: 0 }, stickEl = q(".sstick");
  let looking = 0;
  function touchDown(e) {
    if (mode !== "play") return;
    const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    if (x < r.width * 0.42 && stick.id === null) {
      Object.assign(stick, { id: e.pointerId, x0: x, y0: y, x: 0, y: 0 });
      stickEl.hidden = false; stickEl.style.transform = `translate(${x}px, ${y}px)`; stickEl.firstChild.style.transform = "";
    } else if (lookT.id === null) Object.assign(lookT, { id: e.pointerId, x: e.clientX, y: e.clientY });
  }
  function touchMove(e) {
    if (e.pointerId === stick.id) {
      const r = canvas.getBoundingClientRect(), R0 = 56;
      let dx = e.clientX - r.left - stick.x0, dy = e.clientY - r.top - stick.y0; const L = Math.hypot(dx, dy);
      if (L > R0) { dx *= R0 / L; dy *= R0 / L; }
      stick.x = dx / R0; stick.y = dy / R0; stickEl.firstChild.style.transform = `translate(${dx}px, ${dy}px)`;
    } else if (e.pointerId === lookT.id && mode === "play") {
      const k = 0.0065 * assistSlow;
      look(e.clientX - lookT.x, e.clientY - lookT.y, k);
      lookT.x = e.clientX; lookT.y = e.clientY; looking = 0.25;
    }
  }
  function touchUp(e) {
    if (e.pointerId === stick.id) { stick.id = null; stick.x = stick.y = 0; stickEl.hidden = true; }
    if (e.pointerId === lookT.id) lookT.id = null;
  }
  // ---- light aim assist: near a villain the view slows down and is drawn gently onto it
  let assistSlow = 1;
  const aTmp = new THREE.Vector3();
  function aimAssist(dt) {
    assistSlow = 1;
    if (!TOUCH || mode !== "play" || perch || !(looking > 0 || firing)) return;
    camera.getWorldDirection(fwd);
    let best = null, bestA = 0.07;            // ~4 degrees
    for (const e of enemies) {
      if (!e.see) continue;
      aTmp.set(e.x - pl.x, e.y + 1.2 - pl.y, e.z - pl.z); const d = aTmp.length(); if (d > 90) continue;
      const a = aTmp.angleTo(fwd); if (a < bestA) { bestA = a; best = aTmp.clone(); }
    }
    if (!best) return;
    assistSlow = 0.5;
    const ty = Math.atan2(best.x, -best.z), tp = Math.atan2(best.y, Math.hypot(best.x, best.z));
    let dy = Math.atan2(Math.sin(ty - yaw), Math.cos(ty - yaw)), dp = tp - pitch, k = Math.min(1, dt * 3);
    yaw += dy * k; pitch += dp * k;
  }
  const onLock = () => {
    const was = locked; locked = document.pointerLockElement === canvas;
    if (was && !locked && mode === "play" && !menuOpening) pause();
  };
  const onWheel = e => {
    if (mode !== "play") return;
    if (perch) { zoomStep(e.deltaY < 0 ? 1 : -1); return; }
    if (spit.active) { if (spit.top && (e.deltaY < 0) === (spit.fov > 30)) spit.zoom(); return; }
    const order = ORD.filter(w => have[w]), i = order.indexOf(weapon);
    setWeapon(order[(i + (e.deltaY > 0 ? 1 : -1) + order.length) % order.length]);
  };
  const KEYS = new Set();
  const onKey = e => {
    const down = e.type === "keydown";
    if (skate && mode.startsWith("skate")) { skate.key(e); return; }
    if (car && (mode === "drive" || mode === "carpick")) { car.key(e); if (mode === "drive" && /^(Key[WASD]|Arrow\w+)$/.test(e.code)) { down ? KEYS.add(e.code) : KEYS.delete(e.code); e.preventDefault(); } return; }
    if (bigOn) { if (down && (e.code === "KeyM" || e.code === "Escape")) bigMap(false); e.preventDefault(); return; }
    if (e.code === "KeyM" && down && !e.repeat && mode === "play" && !perch && !spit.active) { bigMap(true); return; }
    if (e.code === "Escape") { if (down) { if (mode === "play") pause(); else if (mode === "pause") resume(); else if (mode === "menu") closeMenu(); } e.preventDefault(); return; }
    if (e.code === "KeyP" && down) { perfOn = !perfOn; perf.hidden = !perfOn; return; }
    if (spit.top && down && !e.repeat && (e.code === "KeyE" || e.code === "KeyZ")) { if (e.code === "KeyE") spit.leave(); else spit.zoom(); return; }
    if (perch && down && !e.repeat && (e.code === "KeyE" || e.code === "KeyZ")) { if (e.code === "KeyE") descend(); else zoomStep(0); return; }
    if (e.code === "Space" || e.code === "Enter") {
      if (down && !e.repeat) { if (mode === "play") { firing = true; shoot(0); } else if ((mode === "intro" && ready) || mode === "over") newGame(); else if (mode === "pause") resume(); }
      if (!down && mode === "play") firing = false;
      e.preventDefault(); return;
    }
    if (down && /^Digit[1-8]$/.test(e.code)) { if (mode === "menu") { pickWeapon(ORD[+e.code.slice(5) - 1]); } else if (ORD[+e.code.slice(5) - 1]) setWeapon(ORD[+e.code.slice(5) - 1]); return; }
    if (down && (e.code === "Tab" || e.code === "KeyQ")) { e.preventDefault(); if (mode === "play") openMenu(); else if (mode === "menu") closeMenu(); return; }
    KEYS.run = e.shiftKey;
    if (/^(Key[WASD]|Arrow\w+)$/.test(e.code)) { down ? KEYS.add(e.code) : KEYS.delete(e.code); e.preventDefault(); }
  };
  const onBlur = () => { KEYS.clear(); firing = false; skate?.blur(); car?.blur(); if (mode === "play") pause(); };
  canvas.addEventListener("pointermove", onMove); canvas.addEventListener("pointerdown", onDown); canvas.addEventListener("contextmenu", onCtx);
  addEventListener("pointerup", onUp); canvas.addEventListener("wheel", onWheel, { passive: true });
  document.addEventListener("pointerlockchange", onLock);
  addEventListener("keydown", onKey); addEventListener("keyup", onKey); addEventListener("blur", onBlur);

  // ---------------------------------------------------------------- flow
  function intro() {
    mode = "intro";
    card(`<h3 class="sjump">SHOOT THE NAZI!</h3><canvas class="sface" width="376" height="134"></canvas>
      <p class="shelp">${TOUCH ? "POUCE GAUCHE: MARCHER · POUCE DROIT: VISER · FEU: TIRER · ARME: CHANGER (APPUI LONG: MENU) · CARTE: TOUCHER LA MINI-CARTE"
        : "SOURIS OU FLECHES: VISER · CLIC/ESPACE: TIRER · WASD: MARCHER · SHIFT: COURIR · 1-8 OU TAB: ARMES · M: CARTE"}<br>
      BIERES AUX TERRASSES = SANTE · CAFE CHEZ HORACE ET AU FIX = TURBO · SEPT ARMES CACHEES EN VILLE · UN SNIPER A SAINT-PIERRE · GARE AUX CYGNES DES BAINS DES PAQUIS...${TOUCH && !STANDALONE && !FS_API
        ? "<br><span class=\"sfs\">PLEIN ECRAN: PARTAGE > SUR L'ECRAN D'ACCUEIL</span>" : ""}</p>
      <div class="sload"><div class="sblocks">${"<i></i>".repeat(LOAD_BLOCKS)}</div><p class="sinvite">LOADING...</p></div>`,
      [["START", "play", "on"], ["QUIT", "quit"]]);
    loadUI();
  }
  const LOAD_BLOCKS = 16, SMOOTH_N = 40, LOAD_MAX = 6000;
  let ready = false, warmed = 0, smooth = 0, shown = 0, flyIn = null;
  function progress() {
    if (ready) return 1;
    if (!warmed) return 0.45 * (flyIn ? Math.min(1, (performance.now() - flyIn.t0) / 2200) : 1);
    return 0.5 + 0.5 * Math.max(smooth / SMOOTH_N, (performance.now() - warmed) / LOAD_MAX);
  }
  function loadUI() {
    const c = q(".scard"), bl = c.querySelectorAll(".sblocks i"); if (!bl.length) return;
    shown = Math.max(shown, progress());
    const n = Math.round(shown * LOAD_BLOCKS);
    bl.forEach((b, k) => b.classList.toggle("on", k < n));
    const go = c.querySelector('[data-a="play"]'); if (go) go.disabled = !ready;
    if (ready) c.querySelector(".sload").innerHTML = `<p class="sinvite">▶ ${TOUCH ? "TOUCHE START" : "PRESS SPACE"}</p>`;
  }
  // weapon menu (Tab or Q): pauses the game, pick with a click or a number
  let menuOpening = false;
  function openMenu() {
    if (swans.active || balloons?.active || tomatoes.active || spit.active || golf.active || brawl.active || fishing.active || perch) return;
    mode = "menu"; KEYS.clear(); firing = false; hoseOn(false); sawOn(false);
    menuOpening = true; if (document.pointerLockElement === canvas) document.exitPointerLock?.(); setTimeout(() => { menuOpening = false; }, 300);
    const c = q(".scard");
    c.innerHTML = `<h3>ARMES</h3><div class="smenu">${ORD.map((w, k) => `<button class="sbtn ${w === weapon ? "on" : ""}" data-a="w:${w}" type="button" ${have[w] ? "" : "disabled"}>
      <span>${k + 1}</span>${have[w] ? WEAPONS[w].name : "???"}</button>`).join("")}</div>
      <p class="shelp">${past ? "GENEVE 1840 · PAS D'ARMES A FEU AVANT LEUR TEMPS" : `${MELEE.filter(w => have[w]).length}/4 ARMES DE MELEE CACHEES EN VILLE`}</p>
      <div class="sbtns"><button class="sbtn" data-a="close" type="button">RETOUR (TAB)</button></div>`;
    c.hidden = false;
  }
  function pickWeapon(w) { if (!have[w]) return; setWeapon(w); closeMenu(); }
  function closeMenu() { if (mode !== "menu") return; q(".scard").hidden = true; mode = "play"; last = 0; if (!TOUCH) canvas.requestPointerLock?.(); }
  // all four melee weapons found: a flashing 8-bit trophy
  let awardT = 0;
  function award() {
    score += 50; hud(); sfx.fanfare(); setTimeout(() => sfx.fanfare(), 700); flash(PAL.amber, 0.4);
    const t = q(".sbanner");
    t.className = "sbanner award"; t.innerHTML = `<canvas class="strophy" width="96" height="96"></canvas><b>MARCELLUS WALLACE AWARD!</b><span>+5000 · LES QUATRE ARMES TROUVEES</span>`;
    const g = t.querySelector("canvas").getContext("2d"), T = [
      "..XXXXXXXXXXXX..", "XXXXXXXXXXXXXXXX", "X.XXXXXXXXXXXX.X", "X.XXXXXXXXXXXX.X", "X..XXXXXXXXXX..X", ".X.XXXXXXXXXX.X.",
      "..XXXXXXXXXXXX..", "....XXXXXXXX....", "......XXXX......", ".......XX.......", ".......XX.......", "......XXXX......",
      ".....XXXXXX.....", "....XXXXXXXX....", "....XXXXXXXX....", "................"];
    g.fillStyle = "#edb957"; T.forEach((row, r) => [...row].forEach((ch, c) => { if (ch === "X") g.fillRect(c * 6, r * 6, 6, 6); }));
    g.fillStyle = "#031f29"; g.fillRect(42, 18, 12, 12);
    t.hidden = false; void t.offsetWidth; t.classList.add("go");
    clearTimeout(toastT); clearTimeout(awardT); awardT = setTimeout(() => { t.hidden = true; }, 7000);
  }
  // full screen on phones: the Fullscreen API where it exists (Android, iPad); an iPhone has none, so the
  // page is a home-screen web app there (meta tags in index.html) and the intro says how to add it
  const STANDALONE = matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches || navigator.standalone === true;
  const FS_API = !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen);
  function goFull() {
    if (!TOUCH || STANDALONE || document.fullscreenElement || document.webkitFullscreenElement) return;
    const d = document.documentElement;
    try { const r = (d.requestFullscreen || d.webkitRequestFullscreen).call(d, { navigationUI: "hide" }); r?.catch?.(() => {}); } catch (e) {}
  }
  function leaveFull() {
    try { if (document.fullscreenElement) document.exitFullscreen(); else if (document.webkitFullscreenElement) document.webkitExitFullscreen(); } catch (e) {}
  }
  // let the game reach the screen edges past the notch while it runs (the HUD keeps to the safe area)
  const vpMeta = document.querySelector('meta[name="viewport"]'), vpWas = vpMeta?.content;
  if (TOUCH && vpMeta && !/viewport-fit/.test(vpWas)) vpMeta.content = vpWas + ", viewport-fit=cover";
  function newGame() {
    goFull(); audio(); ac?.resume?.(); document.activeElement?.blur?.();
    q(".scard").hidden = true; clearInterval(faceT);
    if (mode === "over") {              // back to the start, weapons hidden again
      if (past) timeJump();             // a new game starts in the present
      toStart();
      for (const c of cacheMeshes) if (!spotList.includes(c)) { c.taken = false; c.m.visible = true; }
      hideMelee(); for (const w of ORDER) have[w] = w === "pistol"; awarded = false; mugCool.clear();
      for (const c of cups) c.back = 0;
    }
    if (perch) { perchOff(); if (mode !== "over") toStart(); }
    swans.reset(); balloons?.reset(); tomatoes.reset(); spit.reset(); fishing.reset(); golf.reset(); brawl.reset(); pols.reset(); bank.reset(); SP.reset(); PQ.reset(); BT.reset(); VO.reset(); AR.reset(); AL.reset(); SS.reset(); US.reset(); MI.reset(); vm.visible = true; enemies.length = 0; P.length = 0; tracers.length = 0;
    score = 0; kills = 0; wave = 0; playT = 0; spawnT = 0.5; pl.hp = 100; weapon = "pistol"; vm.geometry = VM.pistol; ammo.amp = ammo.jet = ammo.saw = ammo.guitar = 0; swingT = 0; shock = null; shockRing.visible = shockWall.visible = false;
    restT = 1.2; boostT = 0; boostHud(); hud(); mode = "play"; last = 0;
    banner("LIBEREZ GENEVE!", "ILS SONT DANS LES RUES", 2000, "rocket");
    if (!TOUCH) canvas.requestPointerLock?.();
  }
  function pause() {
    if (mode !== "play") return;
    mode = "pause"; KEYS.clear(); firing = false; hoseOn(false); sawOn(false);
    if (document.pointerLockElement === canvas) document.exitPointerLock?.();
    card(`<h3>PAUSE</h3><p>SCORE ${String(score * 100).padStart(6, "0")} · NIVEAU ${Math.max(1, wave)}</p>`,
      [["RESUME", "resume", "on"], ...(TOUCH ? [[muted ? "SOUND OFF" : "SOUND ON", "mute"], ["DÉSACTIVER LES NAZIS", "nazi"]] : []), ["QUIT", "quit"]]);
  }
  function resume() { if (mode !== "pause") return; goFull(); q(".scard").hidden = true; mode = "play"; last = 0; if (!TOUCH) canvas.requestPointerLock?.(); }
  function over(why = "") {
    mode = "over"; KEYS.clear(); firing = false; hoseOn(false); sawOn(false); flash(0xff2a1a, 0.5);
    if (document.pointerLockElement === canvas) document.exitPointerLock?.();
    const rec = score > best(); if (rec) localStorage.setItem(BEST_KEY, String(score));
    card(`<h3 class="sjump">GAME OVER</h3><p>SCORE ${String(score * 100).padStart(6, "0")}</p><p>NIVEAU ${wave} · ${kills} ${past ? "SAVOYARDS" : "NAZIS"} A TERRE</p>
      ${why ? `<p class="srespect">${why}</p>` : ""}${rec ? `<p class="sinvite">NEW HI-SCORE!</p>` : ""}`, [["PLAY AGAIN", "play", "on"], ["QUIT", "quit"]]);
    sfx[rec ? "fanfare" : "over"]();
  }
  function warmUp() {                  // build tiles and compile every shader once, with each new mesh in view
    camera.getWorldDirection(fwd);
    const at = camera.position.clone().addScaledVector(fwd, 8);
    const M = new THREE.Matrix4().setPosition(at);
    for (const K of Object.values(kinds)) { K.body.count = 1; K.legs.count = 1; K.body.setMatrixAt(0, M); K.legs.setMatrixAt(0, M); K.body.instanceMatrix.needsUpdate = K.legs.instanceMatrix.needsUpdate = true; }
    mugs.count = 1; mugs.setMatrixAt(0, M); mugs.instanceMatrix.needsUpdate = true; swans.warm(M); balloons?.warm(M); tomatoes.warm(M); spit.warm(M); golf.warm(M); brawl.warm(M);
    emit(at.x, at.y, at.z, 0, 0, 0, 0xffffff, 0.01); stepParticles(0);
    flashMesh.visible = true; flashMesh.position.copy(at);
    if (TOUCH) X.chunks({ cx: pl.x, cz: pl.z, radius: 520 });
    X.dirty(); X.warm();
    for (const K of Object.values(kinds)) { K.body.count = K.legs.count = 0; }
    mugs.count = 0; flashMesh.visible = false; swans.unwarm(); balloons?.unwarm(); tomatoes.unwarm(); spit.unwarm(); golf.unwarm(); brawl.unwarm();
  }

  // ---------------------------------------------------------------- per frame
  const qAim = new THREE.Quaternion(), eul = new THREE.Euler(0, 0, 0, "YXZ"), vmOff = new THREE.Vector3();
  const aim = () => qAim.setFromEuler(eul.set(pitch, -yaw, 0, "YXZ"));
  const saved = { cam: V3.getCam(), fov: camera.fov, near: camera.near, far: camera.far, fog: [scene.fog.near, scene.fog.far] };
  X.clip(0.2, saved.far); X.lowTrees(true);
  scene.fog.near = TOUCH ? 140 : FOG[0]; scene.fog.far = TOUCH ? 500 : FOG[1];
  flyIn = { t0: performance.now(), p0: camera.position.clone(), q0: camera.quaternion.clone() };
  camera.fov = 70; camera.updateProjectionMatrix();
  intro();
  const perf = q(".sperf"); let perfOn = /[?&]fps\b/.test(location.search), pf = { n: 0, sum: 0, max: 0, t: 0 };
  perf.hidden = !perfOn;
  function perfTick(now, raw) {
    if (!perfOn || !raw) return;
    pf.n++; pf.sum += raw; pf.max = Math.max(pf.max, raw);
    if (now - pf.t > 1000) {
      const i = X.info(), cp = X.cpu();
      perf.textContent = `FPS ${Math.round(pf.n / (pf.sum || 1))} · AVG ${(pf.sum / pf.n * 1000).toFixed(0)}MS · MAX ${(pf.max * 1000).toFixed(0)}MS · CPU ${cp.all.toFixed(1)}MS (DRAW ${cp.render.toFixed(1)}) · CALLS ${i.calls} · TRIS ${(i.triangles / 1e6).toFixed(2)}M · NAZIS ${enemies.length}`;
      pf = { n: 0, sum: 0, max: 0, t: now };
    }
  }
  const start3 = () => new THREE.Vector3(pl.x, pl.y, pl.z);
  let chunkT = 0;
  function walkPlayer(dt) {
    const f = (KEYS.has("KeyW") ? 1 : 0) - (KEYS.has("KeyS") ? 1 : 0) - (stick.id !== null ? stick.y : 0);
    pitch = clamp(pitch + ((KEYS.has("ArrowUp") ? 1 : 0) - (KEYS.has("ArrowDown") ? 1 : 0)) * 1.3 * dt, -1.35, 1.35);   // arrows tilt and turn, like the 3D view
    const s = (KEYS.has("KeyD") ? 1 : 0) - (KEYS.has("KeyA") ? 1 : 0) + (stick.id !== null ? stick.x : 0);
    yaw += ((KEYS.has("ArrowRight") ? 1 : 0) - (KEYS.has("ArrowLeft") ? 1 : 0)) * 2.2 * dt;
    let mx = Math.sin(yaw) * f + Math.cos(yaw) * s, mz = -Math.cos(yaw) * f + Math.sin(yaw) * s;
    const L = Math.hypot(mx, mz);
    pl.moving = L > 0 ? 1 : 0;
    if (!L) return;
    const run = KEYS.run || Math.hypot(stick.x, stick.y) > 0.92, v = (run ? RUN : WALK) * (boostT > 0 ? BOOST.k : 1) * bank.speedK * dt * Math.min(1, L) / L; mx *= v; mz *= v;
    const ok = US.inside ? US.ok : (x, z) => { for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; if (!free(x + Math.cos(a) * BODY_R, z + Math.sin(a) * BODY_R)) return false; } return true; };
    const n = Math.max(1, Math.ceil(Math.hypot(mx, mz) / 0.4)); mx /= n; mz /= n;   // short steps so a coffee sprint can't skip through a wall
    for (let i = 0; i < n; i++) {
      if (ok(pl.x + mx, pl.z + mz)) { pl.x += mx; pl.z += mz; }
      else if (ok(pl.x + mx, pl.z)) pl.x += mx;
      else if (ok(pl.x, pl.z + mz)) pl.z += mz;
      else break;
    }
    pl.bob += Math.hypot(mx, mz) * n * (boostT > 0 ? 1.9 / BOOST.k : 1.9);
  }
  function spitLook(dt) {                // up the Tour du Molard: no walking, lean over the parapet (±75° along it, down to the foot)
    const k = camera.fov / 70;
    pitch = clamp(pitch + ((KEYS.has("ArrowUp") || KEYS.has("KeyW") ? 1 : 0) - (KEYS.has("ArrowDown") || KEYS.has("KeyS") ? 1 : 0)) * 1.1 * k * dt, -1.52, 0.4);
    yaw += ((KEYS.has("ArrowRight") || KEYS.has("KeyD") ? 1 : 0) - (KEYS.has("ArrowLeft") || KEYS.has("KeyA") ? 1 : 0)) * 1.6 * k * dt;
    let dy = yaw - spit.yaw0; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); yaw = spit.yaw0 + clamp(dy, -1.3, 1.3);
    pl.moving = 0;
  }
  function perchLook(dt) {               // on the tower: no walking, the arrows aim (slower through the scope)
    const k = camera.fov / 70;
    pitch = clamp(pitch + ((KEYS.has("ArrowUp") ? 1 : 0) - (KEYS.has("ArrowDown") ? 1 : 0)) * 1.3 * k * dt, -1.35, 1.35);
    yaw += ((KEYS.has("ArrowRight") ? 1 : 0) - (KEYS.has("ArrowLeft") ? 1 : 0)) * 2.2 * k * dt;
    pl.moving = 0;
  }
  function portrait() { return TOUCH && innerHeight > innerWidth; }
  function tick(now) {
    el.classList.toggle("portrait", portrait());
    if (portrait() && mode === "play") pause();
    const raw = last ? (now - last) / 1000 : 0;
    const dt = Math.max(0, Math.min(0.05, raw)); last = now;
    perfTick(now, raw);
    if (!ready && mode === "intro") {
      if (warmed && now - warmed > 150) smooth = raw > 0 && raw < 0.034 ? smooth + 1 : Math.max(0, smooth - 1);
      if (smooth >= SMOOTH_N || (warmed && now - warmed > LOAD_MAX)) ready = true;
      loadUI();
    }
    if (mode === "skate") {             // riding the skatepark: skate.js has the camera; the villains wait
      skate.tick(dt, now); placeEnemies(now); stepParticles(dt); stepTracers(dt); stepArrows(dt); updateSigns(dt); turnArrows();
      if (flashA > 0) { flashA = Math.max(0, flashA - dt * 1.6); X.flash(null, flashA); }
      if ((mapT -= dt) <= 0) { mapT = 0.1; drawMap(); }
      return;
    }
    if (mode === "drive") {             // at the wheel of the time-travel car: timecar.js has the camera; the villains wait
      car.tick(dt, now); placeEnemies(now); stepParticles(dt); stepTracers(dt); stepArrows(dt); updateSigns(dt); turnArrows();
      if (flashA > 0) { flashA = Math.max(0, flashA - dt * 1.6); X.flash(null, flashA); }
      if ((mapT -= dt) <= 0) { mapT = 0.1; drawMap(); }
      return;
    }
    if (mode === "mobbed" || (mode === "over" && PQ.mobbing)) {   // jumped by the Pâquis: paquis.js has the camera
      PQ.mobTick(dt, now); placeEnemies(now); stepParticles(dt); stepTracers(dt); stepArrows(dt); updateSigns(dt); turnArrows();
      if (flashA > 0) { flashA = Math.max(0, flashA - dt * 1.6); X.flash(null, flashA); }
      if ((mapT -= dt) <= 0) { mapT = 0.1; drawMap(); }
      return;
    }
    if (mode === "artamis") {            // the glitch back to (or out of) Artamis: you stand still, the villains wait
      AR.cineTick(dt, now); placeEnemies(now); stepParticles(dt); stepTracers(dt); stepArrows(dt); updateSigns(dt); turnArrows();
      if (flashA > 0) { flashA = Math.max(0, flashA - dt * 1.6); X.flash(null, flashA); }
      if ((mapT -= dt) <= 0) { mapT = 0.1; drawMap(); }
      return;
    }
    if (mode === "allies") {             // a kung-fu master drops out of the sky: allies.js has the camera; the villains wait
      AL.cineTick(dt, now); placeEnemies(now); stepParticles(dt); stepTracers(dt); stepArrows(dt); updateSigns(dt); turnArrows();
      if (flashA > 0) { flashA = Math.max(0, flashA - dt * 1.6); X.flash(null, flashA); }
      if ((mapT -= dt) <= 0) { mapT = 0.1; drawMap(); }
      return;
    }
    if (mode === "volcano") {            // the eruption's cinematic: volcano.js has the camera; the villains wait
      VO.cineTick(dt, now); placeEnemies(now); stepParticles(dt); stepTracers(dt); stepArrows(dt); updateSigns(dt); turnArrows();
      if (flashA > 0) { flashA = Math.max(0, flashA - dt * 1.6); X.flash(null, flashA); }
      if ((mapT -= dt) <= 0) { mapT = 0.1; drawMap(); }
      return;
    }
    if (mode === "dung") {               // on your back in the Bois de la Bâtie: batie.js has the camera
      BT.dungTick(dt, now); placeEnemies(now); stepParticles(dt); stepTracers(dt); stepArrows(dt); updateSigns(dt); turnArrows();
      if (flashA > 0) { flashA = Math.max(0, flashA - dt * 1.6); X.flash(null, flashA); }
      if ((mapT -= dt) <= 0) { mapT = 0.1; drawMap(); }
      return;
    }
    if (spit.tick(dt)) return;           // going up or down the Tour du Molard: spit.js has the camera
    if (SG.tick(dt, now)) return;        // sitting on the blanket: the stargazing view owns the camera
    if (JL.tick(dt, now)) return;        // on the Jet d'eau: the launch map or the flight owns the camera
    if (perchTick(dt, now)) return;      // climbing up or down the tower of Saint-Pierre
    const live = mode === "play" ? dt : 0;
    looking = Math.max(0, looking - dt); aimAssist(live);
    if (TOUCH && (chunkT -= dt) <= 0 && !flyIn) { chunkT = 0.5; X.chunks({ cx: pl.x, cz: pl.z, radius: 520 }); }
    if (live) {
      if (perch) perchLook(live); else if (spit.top) spitLook(live); else walkPlayer(live);
      coolT -= live;
      if (have.amp) ammo.amp = Math.min(WEAPONS.amp.max, ammo.amp + live / WEAPONS.amp.regen);
      if (have.jet && !(weapon === "jet" && firing)) ammo.jet = Math.min(WEAPONS.jet.max, ammo.jet + WEAPONS.jet.refill * live);
      if (have.saw && !(weapon === "saw" && firing)) ammo.saw = Math.min(WEAPONS.saw.max, ammo.saw + WEAPONS.saw.refill * live);
      if (have.guitar) ammo.guitar = Math.min(WEAPONS.guitar.max, ammo.guitar + WEAPONS.guitar.refill * live);
      shockStep(live);
      swingStep(live);
      if (boostT > 0) {                 // coffee: count down, speed lines of steam behind you, wider view while running
        const was = Math.ceil(boostT); boostT = Math.max(0, boostT - live);
        if (Math.ceil(boostT) !== was) boostHud();
        if (!boostT) banner("FIN DU CAFE", "RETOUR AU PAS NORMAL", 1600);
        if (pl.moving && Math.random() < live * 30) emit(pl.x + rnd(-1, 1), pl.y - rnd(0.3, 1.5), pl.z + rnd(-1, 1), 0, 0.2, 0, PAL.cream, 0.35, 0, false);
      }
      if (Math.floor(now / 250) !== Math.floor((now - raw * 1000) / 250) && weapon !== "pistol") hud();
    }
    if (!perch && !spit.top && !US.inside) pl.y += (surfaceAt(pl.x, pl.z) + EYE - pl.y) * Math.min(1, dt * 12);
    plEye.set(pl.x, pl.y, pl.z);
    const bobY = Math.sin(pl.bob) * 0.06 * pl.moving, sh = pl.shake > 0 ? pl.shake * 0.4 : 0;
    pl.shake = Math.max(0, pl.shake - dt);
    const eyeP = new THREE.Vector3(pl.x + rnd(-sh, sh) * 0.3, pl.y + bobY + rnd(-sh, sh) * 0.3, pl.z);
    if (flyIn) {
      const k = Math.min(1, (now - flyIn.t0) / 2200), e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
      camera.position.lerpVectors(flyIn.p0, eyeP, e);
      camera.quaternion.slerpQuaternions(flyIn.q0, aim(), e);
      if (k >= 1) { flyIn = null; warmUp(); warmed = now; }
    } else {
      camera.position.copy(eyeP); camera.quaternion.copy(aim());
      const fov = perch ? SNIPER.zooms[perch.zoom] : spit.top ? spit.fov : boostT > 0 && pl.moving && mode === "play" ? BOOST.fov : 70;
      if (Math.abs(camera.fov - fov) > 0.05) { camera.fov += (fov - camera.fov) * Math.min(1, dt * (perch ? 14 : 5)); camera.updateProjectionMatrix(); }
    }
    camera.updateMatrixWorld();
    // shadows, terrain detail and sky follow a point on the ground ahead of us
    camera.getWorldDirection(fwd);
    const hx = Math.sin(yaw), hz = -Math.cos(yaw);
    controls.target.set(pl.x + hx * 120, groundAt(pl.x + hx * 120, pl.z + hz * 120), pl.z + hz * 120);

    if (mode === "play") {
      if ((flowT -= dt) <= 0) { flowT = 0.35; if (perch) updateFlow(...gatherSpot()); else updateFlow(pl.x, pl.z); }   // up the tower: they gather in sight of it
      // no waves: the streets round you keep a population of villains, growing with your kills and time played
      playT += dt;
      const lvl = 1 + Math.floor(kills / 8);
      if (lvl !== wave) { wave = lvl; if (lvl > 1) { banner(`NIVEAU ${lvl}`, lvl % 3 === 0 ? (past ? "LE CAPITAINE ROMPT LES RANGS!" : "LE CHEF ROMPT LES RANGS!") : "ILS SONT PLUS NOMBREUX", 1800, "rocket"); sfx.wave(); } hud(); }
      const want = Math.min(TOUCH ? 12 : 22, (TOUCH ? 4 : 5) + Math.floor(kills / 4) + Math.floor(playT / 45) + bank.extra);   // more of them while you carry the gold
      if (!swans.active && !balloons?.active && !tomatoes.active && !spit.active && !golf.active && !brawl.active && !fishing.active && !US.inside && enemies.length < want && (spawnT -= dt) <= 0) { spawnOne(); spawnT = Math.random() < 0.3 ? rnd(0.1, 0.5) : rnd(0.8, 3); }
      shoot(dt);
    }
    for (const e of [...enemies]) {
      e.hitT -= dt;
      const d = live ? enemyMove(e, live) : Math.hypot(pl.x - e.x, pl.z - e.z);
      if (live) enemyAct(e, live, d);
      // villains lost far behind are brought back in front again
      if (live && d > 220) { const i = enemies.indexOf(e); enemies.splice(i, 1); toSpawn++; continue; }
      // no progress for 8 s, out of sight and not on patrol: stuck in some corner, so it comes back elsewhere
      if (live && !e.patrol && !e.see && !e.lure) {
        if (d < (e.bestD ?? 1e9) - 3) { e.bestD = d; e.bestT = 0; } else if ((e.bestT = (e.bestT || 0) + live) > 8) { enemies.splice(enemies.indexOf(e), 1); toSpawn++; }
      } else e.bestT = 0;
    }
    placeEnemies(now);
    bank.update(live, now);               // hides itself in 1840
    SP.update(live, now);                 // both eras
    if (!past) { swans.update(live, now); balloons?.update(live, now); tomatoes.update(live, now); spit.update(live, now); fishing.update(live, now); golf.update(live, now); brawl.update(live, now); pols.update(live, now); PQ.update(live, now); BT.update(live, now); VO.update(live, now); AR.update(live, now); AL.update(live, now); SS.update(live, now); US.update(live, now); MI.update(live, now); if (!perch && !US.inside) pickups(dt, now); skate?.pickup(dt, now, pl, mode === "play"); }
    else { PQ.hide(); BT.hide(); VO.hide(); AR.hide(); AL.hide(); SS.hide(); US.hide(); MI.hide(); }
    if (past && live && pl.hp < 100 && OG.fountain(pl.x, pl.z, now)) {      // 1840: the fountains heal
      pl.hp = Math.min(100, pl.hp + 25); sfx.gulp(); flash(PAL.teal, 0.3); banner("SANTE!", "+25 · L'EAU DE LA FONTAINE", 1500); hud();
    }
    car?.pickup(dt, now, pl, mode === "play");
    updateSigns(dt); turnArrows();
    stepParticles(dt); stepTracers(dt); stepArrows(dt);
    // weapon in hand: bob, recoil, kick
    recoil = Math.max(0, recoil - dt * 6) * (recoil < 0 ? 0 : 1) + (recoil < 0 ? Math.min(0, recoil + dt * 3) : 0);
    vmOff.set(0.2 + Math.cos(pl.bob * 0.5) * 0.012 * pl.moving, -0.19 + bobY * 0.3 - Math.abs(recoil) * 0.02 - (recoil < 0 ? 0.25 * -recoil : 0), -0.36 + recoil * 0.05);
    vm.position.copy(vmOff).applyQuaternion(camera.quaternion).add(camera.position);
    vm.quaternion.copy(camera.quaternion); vm.rotateY(0.12);
    if (slapT > 0) {                     // a slap: the open hand sweeps across from the right
      slapT -= dt; const k = 1 - Math.max(0, slapT) / 0.32, a = Math.sin(Math.PI * k);
      vm.position.add(fwd.clone().multiplyScalar(0.18 * a)); vm.rotateY(0.9 - 1.9 * k); vm.rotateZ(-0.4 * a);
      if (slapT <= 0) vm.geometry = swans.active ? swans.vmGeo : VM[weapon];
    } else if (fishing.active) {         // the rod (or the clonk): fishing.js tilts it and draws the line from its tip
      fishing.pose(vm);
    } else if (brawl.active) {           // the stick: raised while you hold for a slapshot, a sweep across for a swing
      const c = brawl.charge / 0.8, a = Math.sin(Math.PI * brawl.swing);
      vm.position.add(fwd.clone().multiplyScalar(0.1 * a)); vm.position.y += 0.06 * c;
      vm.rotateX(0.7 * c - 0.5 * a); vm.rotateY(-0.35 * c + 1.1 * a); vm.rotateZ(0.25 * c);
    } else if (golf.active) {            // the club: drawn back over the shoulder while you hold, then a sweep down and through
      const c = golf.charge, k = golf.swing, a = k > 0 ? Math.sin(Math.PI * k) : 0, back = k > 0 ? Math.max(0, 1 - k * 2.2) : c;
      vm.position.add(fwd.clone().multiplyScalar(0.12 * a)); vm.position.y += 0.08 * back - 0.05 * a;
      vm.rotateX(-1.1 * back + 1.3 * a); vm.rotateY(0.4 * back - 0.7 * a); vm.rotateZ(0.5 * back);
    } else if (swans.active || balloons?.active || tomatoes.active) {   // a pebble, a balloon or a tomato: drawn back while you hold the throw
      const c = (tomatoes.active ? tomatoes.charge : balloons?.active ? balloons.charge : swans.charge) / 0.8;
      vm.position.add(fwd.clone().multiplyScalar(-0.12 * c)); vm.position.y += 0.05 * c; vm.rotateX(-0.6 * c - (recoil > 0 ? recoil * 0.3 : 0));
    } else if (isMelee(weapon) && weapon !== "saw") {    // melee held up; a swing chops forward and across
      const W = WEAPONS[weapon], k = swingT > 0 ? 1 - swingT / W.swing : 0, a = Math.sin(Math.PI * k);
      vm.rotateZ(-0.25 + a * 0.9); vm.rotateX(-0.3 - a * 1.6);
    } else vm.rotateX(0.06 + (recoil > 0 ? recoil * 0.12 : 0));
    if (perch) vm.visible = !perch.zoom;
    flashT -= dt; flashMesh.visible = flashT > 0 && !perch?.zoom;
    if (flashMesh.visible) muzzlePos(flashMesh.position);
    if (flashA > 0) { flashA = Math.max(0, flashA - dt * 1.6); X.flash(null, flashA); }
    if ((mapT -= dt) <= 0) { mapT = 0.1; drawMap(); }
  }
  V3.setGame(tick);
  if (TOUCH) X.shadowSize(1024);
  if (/[?&]debug\b/.test(location.search)) window.__shoot = { shock: () => shock && { r: shock.r, vis: shockRing.visible, op: shockRing.material.opacity, y: shock.y, py: pl.y }, tick, pl, enemies, spawnOne, nextWave, newGame, setWeapon, have, ammo, cacheMeshes, damage,
    setAim: (y, p) => { yaw = y; pitch = p; }, stars: SG.debug, jetl: JL.debug, fire: () => { firing = true; shoot(0.05); firing = false; }, state: () => ({ mode, score, wave, kills, hp: pl.hp, weapon, enemies: enemies.length, toSpawn, ready }), solid, free, code, start3, flowDir, updateFlow, reachAt, signs, swans, balloons, brawl: brawl.debug, tomatoes, golf: golf.debug, skate, car, timeJump, past: () => past, arrows, bigMap, groundAt, surfaceAt, pols: pols.debug, bank: bank.debug, fish: fishing.debug, soup: SP.debug, pq: PQ.debug, bt: BT.debug, spit: spit.debug, vo: VO.debug, ar: AR.debug, al: AL.debug, ss: SS.debug, us: US.debug, mi: MI.debug, cups, boost: () => boostT, sniper: { SN, perch: () => perch, gatherSpot, climb, descend, zoomStep } };

  // ---------------------------------------------------------------- leave
  let stopped = false;
  function stop() {
    if (stopped) return; stopped = true;
    SG.dispose(); JL.dispose(); car?.dispose(); OG?.dispose();
    if (document.pointerLockElement === canvas) document.exitPointerLock?.();
    canvas.removeEventListener("pointermove", onMove); canvas.removeEventListener("pointerdown", onDown); canvas.removeEventListener("contextmenu", onCtx);
    removeEventListener("pointerup", onUp); canvas.removeEventListener("wheel", onWheel);
    document.removeEventListener("pointerlockchange", onLock);
    removeEventListener("keydown", onKey); removeEventListener("keyup", onKey); removeEventListener("blur", onBlur);
    clearTimeout(toastT); clearInterval(faceT); hoseOn(false); sawOn(false); clearTimeout(awardT); skate?.dispose();
    V3.setGame(null); X.flash(null, 0); X.lowTrees(false); if (TOUCH) { leaveFull(); if (vpMeta) vpMeta.content = vpWas; X.chunks(null); canvas.style.touchAction = touchWas; } X.clip(saved.near, saved.far);
    scene.fog.near = saved.fog[0]; scene.fog.far = saved.fog[1];
    scene.remove(signGroup);
    for (const m of signMats.values()) { m.map.dispose(); m.dispose(); }
    scene.remove(arrowMesh); arrowMesh.geometry.dispose(); arrowMesh.material.dispose();
    arrowTex.dispose(); for (const sg of signs) sg.ar?.material.dispose();
    const objs = [pts, tLines, mugs, vm, flashMesh, shockRing, shockWall, SN.m, ...cacheMeshes.map(c => c.m)];
    for (const K of Object.values(kinds)) objs.push(K.body, K.legs);
    for (const o of objs) { scene.remove(o); o.geometry?.dispose(); o.dispose?.(); }
    for (const g of Object.values(VM)) g.dispose();
    swans.dispose(); balloons?.dispose(); tomatoes.dispose(); spit.dispose(); fishing.dispose(); golf.dispose(); brawl.dispose(); pols.dispose(); bank.dispose(); SP.dispose(); PQ.dispose(); BT.dispose(); VO.dispose(); AR.dispose(); AL.dispose(); SS.dispose(); US.dispose(); MI.dispose(); HAND.dispose();
    for (const m of mats) m.dispose();
    camera.fov = saved.fov; camera.updateProjectionMatrix();
    V3.setCam(saved.cam);
    el.remove(); document.body.classList.remove("santa-on");
    ac?.close?.();
    app.onExit?.();
  }
  return { stop };
}
