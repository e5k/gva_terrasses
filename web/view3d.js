// 3D view: swisstopo LiDAR surface (1 m) with real-time sun shadows (Three.js).
// Scene frame: x = east (m from the grid's west edge), y = up (m above meta.base), z = south.
// Look: faceted toon shading in the e5k palette (deep teal, cream, amber, burnt orange).
import * as THREE from "three";
import { OrbitControls } from "./vendor/three/OrbitControls.js";
import { LineSegments2 } from "./vendor/three/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "./vendor/three/lines/LineSegmentsGeometry.js";
import { LineMaterial } from "./vendor/three/lines/LineMaterial.js";
import * as E from "./engine.js";
import { createSky, createSkyline, SKY_D, lower } from "./sky3d.js";
import { createJet } from "./jet3d.js";
import { createCloudShadow } from "./cloudshadow.js";
import { buildCathedral, isCathedral } from "./cathedral.js";
import { buildRhinoHorn, buildRhinoTag } from "./rhino.js";
import { buildSkatepark } from "./skatepark.js";
import { buildReformWall, makeReformGround, makePaint, cutReformGround } from "./reformwall.js";
import { buildChair, groundMesh, plazaMesh } from "./nations.js";

const TILE = 250;                       // cells per tile side
const C = {                             // palette (e5k.github.io)
  abyss: 0x031f29, navy: 0x142638, cream: 0xf5e9cf, amber: 0xedb957, orange: 0xb84e25,
  teal: 0x266c6a, steel: 0x406891, slate: 0x596572, paper: 0xf9f9f9, ink: 0x202525,
};
const CLS = [                           // vertex colours per class
  [0.70, 0.68, 0.64],   // ground: warm grey
  [1.00, 0.93, 0.79],   // building: cream
  [0.20, 0.52, 0.47],   // vegetation: teal
  [0.03, 0.17, 0.21],   // water: deep teal (SITG cadastral water surfaces)
  [0.84, 0.80, 0.73],   // bridge deck: paving, a touch lighter than the ground
  // Geneva in 1840 (oldgeneva.js, the shooter's time-travel car)
  [0.55, 0.62, 0.44],   // 5 meadow, gardens
  [0.80, 0.72, 0.56],   // 6 dirt roads and open ground outside the walls
  [0.72, 0.69, 0.64],   // 7 streets inside the walls
  [0.44, 0.54, 0.38],   // 8 fortification ditches and glacis
];
const PIN = { sun: "#edb957", shade: "#406891", off: "#596572" };

// WGS84 <-> LV95 (swisstopo approximate formulas, ~1 m)
export function toLV95(lon, lat) {
  const p = (lat * 3600 - 169028.66) / 10000, l = (lon * 3600 - 26782.5) / 10000;
  const E_ = 2600072.37 + 211455.93 * l - 10938.51 * l * p - 0.36 * l * p * p - 44.54 * l ** 3;
  const N = 1200147.07 + 308807.95 * p + 3745.25 * l * l + 76.63 * p * p - 194.56 * l * l * p + 119.79 * p ** 3;
  return [E_, N];
}
export function toWGS(E_, N) {
  const y = (E_ - 2600000) / 1e6, x = (N - 1200000) / 1e6;
  const l = 2.6779094 + 4.728982 * y + 0.791484 * y * x + 0.1306 * y * x * x - 0.0436 * y ** 3;
  const p = 16.9023892 + 3.238272 * x - 0.270978 * y * y - 0.002528 * x * x - 0.0447 * y * y * x - 0.014 * x ** 3;
  return [l * 100 / 36, p * 100 / 36];
}

// canvas sprites: crisp, constant screen size
function spriteTex(draw, w = 128, h = 128) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
const dotTex = (fill, ring = "#f9f9f9", r = 0.36) => spriteTex((g, w) => {
  g.beginPath(); g.arc(w / 2, w / 2, w * r, 0, 7); g.fillStyle = fill; g.fill();
  g.lineWidth = w * 0.09; g.strokeStyle = ring; g.stroke();
});
function tagTex(text, bg, fg) {            // label box with a pointer: [ LABEL ]▼
  return spriteTex((g, w) => {
    g.font = "800 44px system-ui, -apple-system, sans-serif";
    const tw = g.measureText(text).width, bw = tw + 44, x = (w - bw) / 2;
    g.fillStyle = bg; g.fillRect(x, 8, bw, 70);
    g.beginPath(); g.moveTo(w / 2 - 16, 78); g.lineTo(w / 2 + 16, 78); g.lineTo(w / 2, 104); g.fill();
    g.fillStyle = fg; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(text, w / 2, 45);
  }, 320, 112);
}

// old trees.json (LiDAR crown peaks, [x, z, ground, h, r] each) in the forest.json layout of tools/trees.py
const fromPeaks = t => { const o = []; for (let i = 0; i < t.length; i += 5) o.push(t[i], t[i + 1], t[i + 2], t[i + 3], t[i + 4], Math.min(4, 0.3 * t[i + 3]), 0.2, 0); return o; };

export async function create(container, opts) {
  const { onPick, onProgress } = opts;
  const DIR = opts.folder || "3d";
  const get = async (f, type) => {
    const r = await fetch(`data/${DIR}/${f}`);
    if (!r.ok) throw new Error(`${DIR}/${f}: ${r.status}`);
    if (type === "json") return r.json();
    const rd = r.body.getReader(), parts = [];
    let got = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; onProgress?.(f, got); }
    const buf = new Uint8Array(got); let o = 0; for (const p of parts) { buf.set(p, o); o += p.length; }
    return buf.buffer;
  };
  const meta = await get("meta.json", "json");
  const LITE = meta.style === "lite";
  const [dsmBuf, clsBuf, T3, BL, BR, TR] = await Promise.all([get("dsm.bin"), get("cls.bin"), get("terraces3d.json", "json"),
    ...(LITE ? [get("blocks.json", "json"), get("bridges.json", "json"), get("forest.json", "json").catch(() => get("trees.json", "json").then(fromPeaks))] : [])]);
  // flat jetties in the lake (tools/decks.py): the 4 m ground turns them into jagged ridges, so they are drawn as
  // slabs like the bridge decks; the street shooter walks on them too
  const DK = LITE ? await get("decks.json", "json").catch(() => []) : [], BRd = LITE ? BR.concat(DK) : BR;
  const ZG = new Uint16Array(dsmBuf), CLG = new Uint8Array(clsBuf), W = meta.w, H = meta.h, sc = meta.scale;
  // the time-travel car (shooter) swaps in another ground (heights + classes) for Geneva in 1840: setEra()
  let Z = ZG, CL = CLG, era = null;
  const R = meta.res || 1;                 // metres per grid cell (1 m LiDAR surface, 4 m smooth ground in lite)
  // Place des Nations (tools/nations.py): a strip of ground rows north of the model (r < 0), with its buildings and
  // trees added to the model's own lists
  const NAT = LITE ? await get("nations.json", "json").catch(() => null) : null;
  if (NAT) { BL.push(...NAT.blocks); TR.push(...NAT.forest); }
  const inNat = (c, r) => NAT && r < 0 && r >= -NAT.rows && c >= NAT.c0 && c < NAT.c0 + NAT.w;
  const hAt = (c, r) => inNat(c, r) ? NAT.ground[(r + NAT.rows) * NAT.w + c - NAT.c0] / 100
    : Z[Math.min(H - 1, Math.max(0, r)) * W + Math.min(W - 1, Math.max(0, c))] * sc;
  const scenePos = (lon, lat) => { const [e, n] = toLV95(lon, lat); return [e - meta.x0, meta.y0 - n]; };
  const groundAt0 = LITE ? (x, z) => {    // on the drawn ground triangles (cells split from (c+1, r) to (c, r+1)), not
    // bilinear: on steep ground the two differ by up to a metre, and villains sank into it or floated above it
    const fx = x / R - 0.5, fz = z / R - 0.5, c = Math.floor(fx), r = Math.floor(fz), u = fx - c, v = fz - r;
    const h10 = hAt(c + 1, r), h01 = hAt(c, r + 1);
    if (u + v <= 1) { const h00 = hAt(c, r); return h00 + u * (h10 - h00) + v * (h01 - h00); }
    const h11 = hAt(c + 1, r + 1); return h11 + (1 - u) * (h01 - h11) + (1 - v) * (h10 - h11);
  } : (x, z) => {   // lowest surface around (x,z): ground under trees/awnings
    let m = Infinity; const c = Math.floor(x), r = Math.floor(z);
    for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) m = Math.min(m, hAt(c + dc, r + dr));
    return m;
  };
  // Plainpalais skatepark (skatepark.js): the bowls from the 1 m LiDAR, cut into the smooth lite ground
  const SKP = LITE ? await get("skatepark.json", "json").catch(() => null) : null;
  const park = SKP && buildSkatepark(THREE, SKP, groundAt0, { colourAt: (x, z) => CLS[CL[Math.min(H - 1, Math.max(0, Math.floor(z / R))) * W + Math.min(W - 1, Math.max(0, Math.floor(x / R)))]] || CLS[0] });
  // Reformation Wall (reformwall.js): the rampart, the wall and its moat, which the 4 m ground turns into a slope
  const wallG = LITE ? makeReformGround(groundAt0) : null;
  const groundAt = LITE ? (x, z) => wallG.heightAt(x, z) ?? (era ? null : park?.heightAt(x, z)) ?? groundAt0(x, z) : groundAt0;   // the wall stays in 1840 (it cuts the ground)

  // ---------------------------------------------------------------- renderer / scene
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 2, 20000);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI * 0.47;
  controls.minDistance = 30; controls.maxDistance = 4000;
  controls.screenSpacePanning = false;     // pan slides along the ground
  controls.zoomToCursor = true;
  // keyboard: WASD moves over the ground relative to the view heading, ←/→ orbit around the target, ↑/↓ tilt
  // (↑ looks up towards the horizon, ↓ looks down onto the map), within the orbit limits.
  // e.code = physical key, so it is the same WASD block on QWERTZ/AZERTY. Shift = faster.
  const keys = new Set();
  const KEYMAP = { KeyW: "f", ArrowUp: "tu", KeyS: "b", ArrowDown: "td", KeyA: "l", KeyD: "r", ArrowLeft: "rl", ArrowRight: "rr" };
  const typing = el => el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
  function onKeyDown(e) {
    const k = KEYMAP[e.code];
    if (!k || !active || game || e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
    keys.add(k); keys.fast = e.shiftKey; e.preventDefault();
  }
  function onKeyUp(e) { const k = KEYMAP[e.code]; if (k) keys.delete(k); keys.fast = e.shiftKey; }
  function clearKeys() { keys.clear(); }
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", clearKeys);
  let keyT = 0;
  const kFwd = new THREE.Vector3(), kSide = new THREE.Vector3(), kMove = new THREE.Vector3();
  function keyNav(now) {
    const dt = keyT ? Math.min(0.1, (now - keyT) / 1000) : 0; keyT = now;
    if (!keys.size || !dt) return;
    fly = null;
    const boost = keys.fast ? 2.5 : 1;
    const rot = ((keys.has("rr") ? 1 : 0) - (keys.has("rl") ? 1 : 0)) * 1.4 * boost * dt;   // rad/s
    if (rot) {   // swing the camera around the target's vertical axis
      const off = camera.position.clone().sub(controls.target).applyAxisAngle(THREE.Object3D.DEFAULT_UP, -rot);
      camera.position.copy(controls.target).add(off);
    }
    const tilt = ((keys.has("td") ? 1 : 0) - (keys.has("tu") ? 1 : 0)) * 0.6 * boost * dt;   // rad/s
    if (tilt) {   // swing the camera over the target, polar angle kept inside the controls' limits
      const off = camera.position.clone().sub(controls.target), sph = new THREE.Spherical().setFromVector3(off);
      sph.phi = Math.max(Math.max(0.05, controls.minPolarAngle), Math.min(controls.maxPolarAngle, sph.phi - tilt));
      camera.position.copy(controls.target).add(off.setFromSpherical(sph));
    }
    const f = (keys.has("f") ? 1 : 0) - (keys.has("b") ? 1 : 0), r = (keys.has("r") ? 1 : 0) - (keys.has("l") ? 1 : 0);
    if (f || r) {   // speed scales with distance, so it feels the same zoomed in or out
      camera.getWorldDirection(kFwd); kFwd.y = 0; kFwd.normalize();
      kSide.crossVectors(kFwd, THREE.Object3D.DEFAULT_UP).normalize();
      const v = camera.position.distanceTo(controls.target) * 0.9 * boost * dt;
      kMove.copy(kFwd).multiplyScalar(f).addScaledVector(kSide, r).normalize().multiplyScalar(v);
      controls.target.add(kMove); camera.position.add(kMove);
    }
  }
  function setDrag(mode) {                 // "pan": left-drag moves the map, right-drag orbits; "rotate": the reverse
    const pan = mode !== "rotate";
    controls.mouseButtons = { LEFT: pan ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: pan ? THREE.MOUSE.ROTATE : THREE.MOUSE.PAN };
    controls.touches = { ONE: pan ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE, TWO: pan ? THREE.TOUCH.DOLLY_ROTATE : THREE.TOUCH.DOLLY_PAN };
  }
  setDrag("pan");

  // shade is lit only by a teal sky: shadows read as deep teal, sunlit faces as cream/amber
  const hemi = new THREE.HemisphereLight(0x7fb7b0, 0x0b3a44, 1.25);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffe2a8, 3.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -650, right: 650, top: 650, bottom: -650, near: 10, far: 6000 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = LITE ? 1.5 : 0.6;   // lite: big flat walls, push acne off them
  scene.add(sun, sun.target);

  // sky gradient retinted with the sun height: abyss night, amber dusk, steel-blue day
  const skyCan = document.createElement("canvas"); skyCan.width = 2; skyCan.height = 256;
  const skyTex = new THREE.CanvasTexture(skyCan); skyTex.colorSpace = THREE.SRGBColorSpace;
  scene.background = skyTex;
  scene.fog = new THREE.Fog(0xedb957, 2600, 9000);
  const mix = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), Math.max(0, Math.min(1, t)));
  function paintSky(el) {
    const day = (el + 2) / 30;
    const top = el < -6 ? new THREE.Color(C.abyss) : mix(C.navy, C.steel, day);
    const hor = el < -6 ? new THREE.Color(0x1d3b47) : mix(C.orange, C.amber, day * 1.4).lerp(new THREE.Color(C.cream), Math.max(0, day - 0.6));
    const g = skyCan.getContext("2d"), grd = g.createLinearGradient(0, 0, 0, 256);
    grd.addColorStop(0, `#${top.getHexString()}`); grd.addColorStop(0.7, `#${hor.getHexString()}`); grd.addColorStop(1, `#${hor.getHexString()}`);
    g.fillStyle = grd; g.fillRect(0, 0, 2, 256); skyTex.needsUpdate = true;
    scene.fog.color.copy(hor).multiplyScalar(0.8);
    skyline.colour(hor, mix(C.steel, C.abyss, (2 - el) / 10));   // ground haze a touch darker than the sky: a soft horizon line
  }

  // ---------------------------------------------------------------- terrain tiles (LOD 1/2/4 m), faceted toon
  const ramp = new THREE.DataTexture(new Uint8Array([70, 70, 70, 255, 150, 150, 150, 255, 255, 255, 255, 255]), 3, 1);
  ramp.minFilter = ramp.magFilter = THREE.NearestFilter; ramp.needsUpdate = true;
  const mat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp });
  mat.flatShading = !LITE;                 // lite: smooth ground, faceted blocks
  if (LITE) cutReformGround(mat);          // the Reformation Wall draws its own ground (reformwall.js)
  // ground beyond the model: an apron that leaves the model's rim at its own height and eases over APRON m
  // to one level GL, then a flat plane with a hole for the model, out past the far clip. No plinth, no shadows
  // on it, and it gives a horizon line that the sun, moon and stars set behind.
  const APRON = 3000, X0 = R / 2, X1 = (W - 0.5) * R, Z0 = R / 2, Z1 = (H - 0.5) * R;
  const rim = [];                          // [x, z, side, u] round the model edge
  for (const [side, len] of [[0, X1 - X0], [1, Z1 - Z0], [2, X1 - X0], [3, Z1 - Z0]]) {
    const n = Math.max(2, Math.ceil(len / 16));
    for (let k = 0; k < n; k++) {
      const u = k / n;
      rim.push(side === 0 ? [X0 + u * (X1 - X0), Z0] : side === 1 ? [X1, Z0 + u * (Z1 - Z0)] : side === 2 ? [X1 - u * (X1 - X0), Z1] : [X0, Z1 - u * (Z1 - Z0)]);
    }
  }
  const rimH = rim.map(([x, z]) => groundAt(x, z));
  const GL = [...rimH].sort((a, b) => a - b)[Math.floor(rimH.length * 0.2)];
  const out = ([x, z]) => [X0 - APRON + (x - X0) / (X1 - X0) * (X1 - X0 + 2 * APRON), Z0 - APRON + (z - Z0) / (Z1 - Z0) * (Z1 - Z0 + 2 * APRON)];
  const baseMat = new THREE.MeshToonMaterial({ color: new THREE.Color(...CLS[0]), gradientMap: ramp, side: THREE.DoubleSide });
  {
    const n = rim.length, pos = new Float32Array(n * 6), idx = [];
    rim.forEach((p, i) => {
      const [ox, oz] = out(p);
      const under = NAT && p[1] === Z0 && p[0] > (NAT.c0 - 1) * R && p[0] < (NAT.c0 + NAT.w + 1) * R;   // below the strip
      pos.set([p[0], rimH[i] - (under ? 12 : 0.3), p[1], ox, GL, oz], i * 6);
      const j = (i + 1) % n;
      idx.push(2 * i, 2 * i + 1, 2 * j, 2 * j, 2 * i + 1, 2 * j + 1);
    });
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setIndex(idx);
    g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(n * 6).map((_, k) => k % 3 === 1 ? 1 : 0), 3));   // lit like flat ground: no toon bands on the slope
    scene.add(new THREE.Mesh(g, baseMat));
    const [ax, az] = out([X0, Z0]), [bx, bz] = out([X1, Z1]), F = 60000;
    const sh = new THREE.Shape([[-F, F], [F, F], [F, -F], [-F, -F]].map(([x, z]) => new THREE.Vector2(x, z)));
    sh.holes.push(new THREE.Path([[ax, -az], [bx, -az], [bx, -bz], [ax, -bz]].map(([x, z]) => new THREE.Vector2(x, z))));
    const plane = new THREE.Mesh(new THREE.ShapeGeometry(sh).rotateX(-Math.PI / 2), baseMat);
    plane.position.y = GL; scene.add(plane);
  }
  const skyline = createSkyline({ scene, centre: new THREE.Vector3(W * R / 2, 0, H * R / 2), base: meta.base || 0, groundY: GL });
  const idxCache = {};
  function indices(n) {
    if (idxCache[n]) return idxCache[n];
    const a = new Uint32Array((n - 1) * (n - 1) * 6); let k = 0;
    for (let r = 0; r < n - 1; r++) for (let c = 0; c < n - 1; c++) {
      const i = r * n + c; a[k++] = i; a[k++] = i + n; a[k++] = i + 1; a[k++] = i + 1; a[k++] = i + n; a[k++] = i + n + 1;
    }
    return (idxCache[n] = new THREE.BufferAttribute(a, 1));
  }
  function tileGeom(tc, tr, step) {
    const c0 = tc * TILE, r0 = tr * TILE, n = Math.floor(TILE / step) + 1;
    const pos = new Float32Array(n * n * 3), col = new Float32Array(n * n * 3);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const c = Math.min(W - 1, c0 + i * step), r = Math.min(H - 1, r0 + j * step), k = (j * n + i) * 3;
      let h = Z[r * W + c] * sc;
      // LiDAR: coarse tiles keep the highest cell (roofs); lite: point samples, so a coarse tile stays on groundAt
      if (step > 1 && !LITE) for (let dr = 0; dr < step && r + dr < H; dr++) for (let dc = 0; dc < step && c + dc < W; dc++) h = Math.max(h, Z[(r + dr) * W + c + dc] * sc);
      pos[k] = (c + 0.5) * R; pos[k + 1] = park && !era ? park.sink(pos[k], pos[k + 2] = (r + 0.5) * R, h) : h; pos[k + 2] = (r + 0.5) * R;
      const cc = CLS[CL[r * W + c]] || CLS[0];
      col[k] = cc[0]; col[k + 1] = cc[1]; col[k + 2] = cc[2];
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.setIndex(indices(n));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }
  const tiles = [];
  for (let tr = 0; tr * TILE < H - 1; tr++) for (let tc = 0; tc * TILE < W - 1; tc++) {
    const m = new THREE.Mesh(undefined, mat);
    m.castShadow = m.receiveShadow = true;
    tiles.push({ tc, tr, cx: (tc + 0.5) * TILE * R, cz: (tr + 0.5) * TILE * R, lod: 0, geoms: {}, m });
    scene.add(m);
  }
  if (NAT) {                               // the Place des Nations strip: one mesh, always at full detail
    const m = new THREE.Mesh(groundMesh(NAT, hAt, R, CLS[0]), mat.clone()); m.material.side = THREE.DoubleSide;
    m.castShadow = m.receiveShadow = true; scene.add(m);
    tiles.push({ tc: -1, tr: -1, cx: (NAT.c0 + NAT.w / 2) * R, cz: -NAT.rows * R / 2, lod: 1, geoms: {}, m, fixed: true });
  }
  let lodQueue = [];
  function updateLOD() {
    const t = controls.target, d = camera.position.distanceTo(t);
    const near = Math.max(350, d * 0.9), mid = near * 2.2;
    lodQueue = [];
    for (const x of tiles) {
      if (x.fixed) continue;
      const dist = Math.hypot(x.cx - t.x, x.cz - t.z);
      // game: tiles are 1 km wide, so go by the gap between the camera and the tile's edge, not its centre (the tile
      // under the player was often coarse, its ground metres off the one the player and villains stand on)
      const gap = game ? Math.hypot(Math.max(0, Math.abs(camera.position.x - x.cx) - TILE * R / 2), Math.max(0, Math.abs(camera.position.z - x.cz) - TILE * R / 2)) : 0;
      const want = LITE ? ((game ? gap < 450 : dist < mid) ? 1 : 2) : dist < near ? 1 : dist < mid ? 2 : 4;
      if (want !== x.lod) lodQueue.push([dist, x, want]);
    }
    lodQueue.sort((a, b) => a[0] - b[0]);
  }
  function pumpLOD(budget = 6) {
    while (budget-- > 0 && lodQueue.length) {
      const [, x, want] = lodQueue.shift();
      x.geoms[want] ??= tileGeom(x.tc, x.tr, want);
      x.m.geometry = x.geoms[want]; x.lod = want;
      for (const k of [1, 2]) if (k !== want && x.geoms[k] && want > k) { x.geoms[k].dispose(); delete x.geoms[k]; }
    }
  }

  // ---------------------------------------------------------------- lite: buildings as prisms, bridges, trees
  const pickExtra = [];
  // lite: crisp vector edges (roof outlines + wall corners) as screen-space fat lines, drawn into the ink target
  const edgeMat = new LineMaterial({ color: C.abyss, linewidth: 1.5, transparent: false });
  const lite = {};                         // drawn model parts, kept for crop()
  let cropFog = null;
  // the outline of Saint-Pierre is kept in BL (walking, roofAt) but not drawn: cathedral.js draws it in detail
  const BLd = LITE ? BL.filter(b => !isCathedral(b)) : [];
  let hiddenB = null;                      // hideBlocks(): today's buildings taken away (Artamis in the shooter)
  if (LITE) {
    // [[base, top, [outer, hole...]], ...] -> one non-indexed geometry. simple: one straight base edge per wall (the
    // game's cut copy); roof: another colour for the roofs (vertex colours), walls in `color`
    function prisms(list, color, simple, roof) {
      const P = [], L = [], K = [], wc = new THREE.Color(color), rc = roof ? new THREE.Color(roof) : null;
      const paint = (n, c) => { if (rc) for (let q = 0; q < n; q++) K.push(c.r, c.g, c.b); };
      const v2 = fl => Array.from({ length: fl.length / 2 }, (_, k) => new THREE.Vector2(fl[2 * k], fl[2 * k + 1]));
      for (const [b, t0, rr, , , lift] of list) {
        // a 6th entry `lift` drapes the top over the ground: at least `lift` m above it at every outline vertex (ramparts
        // on a slope, oldgeneva.js); otherwise one flat top at t
        const t = lift ? (x, z) => Math.max(t0, groundAt(x, z) + lift) : () => t0;
        const outer = v2(rr[0]), holes = rr.slice(1).map(v2);
        if (THREE.ShapeUtils.isClockWise(outer)) outer.reverse();
        for (const h of holes) if (!THREE.ShapeUtils.isClockWise(h)) h.reverse();
        for (const f of THREE.ShapeUtils.triangulateShape(outer, holes)) {      // roof
          const all = outer.concat(...holes);
          for (const i of [f[0], f[2], f[1]]) P.push(all[i].x, t(all[i].x, all[i].y), all[i].y);
          paint(3, rc);
        }
        for (const ring of [outer, ...holes]) for (let k = 0; k < ring.length; k++) {   // walls
          const a = ring[k], c = ring[(k + 1) % ring.length], ta = t(a.x, a.y), tc = t(c.x, c.y);
          P.push(a.x, b, a.y, c.x, b, c.y, c.x, tc, c.y, a.x, b, a.y, c.x, tc, c.y, a.x, ta, a.y); paint(6, wc);
          L.push(a.x, ta, a.y, c.x, tc, c.y);                                          // roof edge
          const len = Math.hypot(c.x - a.x, c.y - a.y), ns = simple ? 1 : Math.max(1, Math.ceil(len / R));   // base edge, on the ground
          for (let q = 0; q < ns; q++) {
            const x1 = a.x + (c.x - a.x) * q / ns, z1 = a.y + (c.y - a.y) * q / ns;
            const x2 = a.x + (c.x - a.x) * (q + 1) / ns, z2 = a.y + (c.y - a.y) * (q + 1) / ns;
            L.push(x1, Math.min(t(x1, z1), Math.max(b, groundAt(x1, z1)) + 0.2), z1, x2, Math.min(t(x2, z2), Math.max(b, groundAt(x2, z2)) + 0.2), z2);
          }
          const p = ring[(k + ring.length - 1) % ring.length];                         // corner if the wall turns
          const u = Math.atan2(a.y - p.y, a.x - p.x), w = Math.atan2(c.y - a.y, c.x - a.x);
          const turn = Math.abs(Math.atan2(Math.sin(w - u), Math.cos(w - u)));
          if (turn > 0.35) L.push(a.x, Math.max(b, groundAt(a.x, a.y)), a.y, a.x, ta, a.y);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
      if (rc) g.setAttribute("color", new THREE.Float32BufferAttribute(K, 3));
      g.computeVertexNormals(); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, new THREE.MeshToonMaterial({ color: rc ? 0xffffff : color, vertexColors: !!rc, gradientMap: ramp, side: THREE.DoubleSide,
        polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }));   // faces back a hair so edges win
      m.castShadow = m.receiveShadow = true; scene.add(m); pickExtra.push(m);
      const eg = new LineSegmentsGeometry(); eg.setPositions(L);
      const e = new LineSegments2(eg, edgeMat); e.frustumCulled = false; scene.add(e);
      return { m, e, list, color, simple, roof, dispose() {
        scene.remove(m, e); m.geometry.dispose(); e.geometry.dispose(); if (m.geometry !== g) g.dispose(); if (e.geometry !== eg) eg.dispose(); m.material.dispose();
        const i = pickExtra.indexOf(m); if (i >= 0) pickExtra.splice(i, 1); layersDirty = true;
      } };
    }
    lite.prisms = prisms;
    lite.full = [prisms(BLd, new THREE.Color(...CLS[1])), prisms(BRd, new THREE.Color(...CLS[4]))];
    // Saint-Pierre cathedral (cathedral.js): drawn in detail instead of its extruded outline, in every mode
    if (BLd.length < BL.length) {
      const cat = buildCathedral();
      const m = new THREE.Mesh(cat.geometry, new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp, side: THREE.DoubleSide,
        polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }));
      m.castShadow = m.receiveShadow = true; scene.add(m); pickExtra.push(m);
      const eg = new LineSegmentsGeometry(); eg.setPositions(cat.edges);
      const e = new LineSegments2(eg, edgeMat); e.frustumCulled = false; scene.add(e);
      lite.cathedral = { m, e };
    }
    {                                      // Reformation Wall (reformwall.js), with its paint layer for the balloon game
      const rw = buildReformWall(groundAt0), paint = makePaint();
      const mat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
      paint.patch(mat);
      const m = new THREE.Mesh(rw.geometry, mat); m.castShadow = m.receiveShadow = true; scene.add(m); pickExtra.push(m);
      const eg = new LineSegmentsGeometry(); eg.setPositions(rw.edges);
      const e = new LineSegments2(eg, edgeMat); e.frustumCulled = false; scene.add(e);
      lite.reform = { m, e }; wallG.paint = paint;
    }
    if (NAT) {                             // the Broken Chair and the coloured paving of the Place des Nations
      const ch = buildChair(NAT.chair);
      const m = new THREE.Mesh(ch.geometry, new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp,
        polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }));
      m.castShadow = m.receiveShadow = true; scene.add(m); pickExtra.push(m);
      const eg = new LineSegmentsGeometry(); eg.setPositions(ch.edges);
      const e = new LineSegments2(eg, edgeMat); e.frustumCulled = false; scene.add(e);
      const pz = new THREE.Mesh(plazaMesh(NAT.plaza, groundAt), new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp,
        depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
      pz.receiveShadow = true; scene.add(pz);
      lite.chair = { m, e, pz };
    }
    if (park) {                            // skatepark: same toon concrete as the ground
      const m = park.group.children[0]; m.material.dispose();
      m.material = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
      scene.add(park.group); pickExtra.push(m);
      const eg = new LineSegmentsGeometry(); eg.setPositions(park.edges);
      const e = new LineSegments2(eg, edgeMat); e.frustumCulled = false; scene.add(e);
      lite.park = { m, e };
    }
    // ------------------------------------------------------------ trees (tools/trees.py -> forest.json)
    // Cantonal inventory trees (species, height, crown) + LiDAR crowns where the inventory has none. Per tree: a
    // trunk, and a crown of its family: round (most broadleaves, pines, yews; columns are narrow rounds) or a
    // two-tier cone (firs, spruces, cedars...). Deciduous trees turn amber in autumn and are bare in winter: a few
    // branches (they cast thin shadows) under a faint ghost of the crown (no shadow), so the low sun goes through.
    // Instanced per 500 m chunk: chunks far from the camera draw 20-triangle crowns, no trunks and no bare
    // branches (only the ghost crown), and are frustum-culled as a whole.
    function makeForest() {
      const n = TR.length / 8, CH = 500, NC = Math.ceil(W * R / CH);
      const unit = g => { g.computeBoundingBox(); const b = g.boundingBox; g.translate(0, -b.min.y, 0); g.scale(1, 1 / (b.max.y - b.min.y), 1); return g; };
      const merge = gs => {                       // plain concat of non-indexed positions (flat shading)
        const P = []; for (const g of gs) P.push(...(g.index ? g.toNonIndexed() : g).attributes.position.array);
        const m = new THREE.BufferGeometry(); m.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); m.computeVertexNormals(); return m;
      };
      const cone = (r, h, y, seg) => new THREE.ConeGeometry(r, h, seg).translate(0, y + h / 2, 0);
      const limb = (a, b, r) => {                 // thin 3-sided tube from a to b
        const d = new THREE.Vector3().subVectors(b, a), g = new THREE.CylinderGeometry(r * 0.6, r, d.length(), 3, 1, true);
        g.translate(0, d.length() / 2, 0);
        g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
        return g.translate(a.x, a.y, a.z);
      };
      const V = (x, y, z) => new THREE.Vector3(x, y, z);
      const bare = [limb(V(0, -0.05, 0), V(0, 0.75, 0), 0.05)], bareLow = [bare[0]];
      for (let k = 0; k < 5; k++) {
        const a = k * 2.4 + 0.3, y0 = 0.02 + 0.12 * k, e = V(0.8 * Math.cos(a), 0.62 + 0.07 * k, 0.8 * Math.sin(a));
        bare.push(limb(V(0, y0, 0), e, 0.035)); if (k < 4) bareLow.push(bare.at(-1));
        const m = V(0.45 * Math.cos(a), (y0 + e.y) / 2 + 0.05, 0.45 * Math.sin(a));
        bare.push(limb(m, V(0.75 * Math.cos(a + 0.7), 0.95, 0.75 * Math.sin(a + 0.7)), 0.02));
      }
      const G = {
        round: [unit(new THREE.IcosahedronGeometry(1, 1)), unit(new THREE.IcosahedronGeometry(1, 0))],
        cone: [unit(merge([cone(1, 0.72, 0, 7), cone(0.66, 0.6, 0.42, 7)])), unit(cone(1, 1, 0, 5))],
        trunk: [new THREE.CylinderGeometry(0.7, 1, 1, 5, 1, true).translate(0, 0.5, 0)],
        bare: [merge(bare), merge(bareLow)],
      };
      G.shell = [G.round[1]];
      const toon = (color, o = {}) => new THREE.MeshToonMaterial({ color, gradientMap: ramp, flatShading: true, ...o });
      const MAT = {
        round: toon(0xffffff), cone: toon(0xffffff), trunk: toon(0x5b4232), bare: toon(0x6b5646),
        shell: toon(0x9a8a78, { transparent: true, opacity: 0.2, depthWrite: false }),
      };
      // base colours: broadleaves teal (a little jitter), evergreens darker
      const leaf = new THREE.Color(...CLS[2]), dark = new THREE.Color(C.abyss), fall = [new THREE.Color(C.amber), new THREE.Color(C.orange), new THREE.Color(0xc98a3c)];
      const rnd = i => { const s = Math.sin(i * 12.9898) * 43758.5453; return s - Math.floor(s); };
      const base = Array.from({ length: n }, (_, i) => {
        const k = TR[i * 8 + 7], c = leaf.clone().multiplyScalar(0.88 + 0.24 * rnd(i));
        return k >= 3 ? c.lerp(dark, k % 3 === 1 ? 0.42 : 0.3) : c;
      });
      const chunks = Array.from({ length: NC * NC }, (_, k) => ({ cx: (k % NC + 0.5) * CH, cz: (Math.floor(k / NC) + 0.5) * CH, ids: [], m: {} }));
      for (let i = 0; i < n; i++) {
        const c = Math.min(NC - 1, Math.max(0, Math.floor(TR[i * 8] / CH))), r = Math.min(NC - 1, Math.max(0, Math.floor(TR[i * 8 + 1] / CH)));
        chunks[r * NC + c].ids.push(i);
      }
      const group = new THREE.Group(); scene.add(group);
      const o = new THREE.Object3D(), col = new THREE.Color();
      let season = null, low = false, cropC = null;
      const gone = new Set();                     // trees taken away by the shooter (buried under the volcano, burnt by lava)
      for (const ch of chunks) {
        if (!ch.ids.length) continue;
        for (const name of Object.keys(G)) {
          const m = new THREE.InstancedMesh(G[name][0], MAT[name], ch.ids.length);
          m.castShadow = name !== "shell"; m.receiveShadow = name !== "shell"; m.count = 0; m.visible = false;
          ch.m[name] = m; group.add(m);
        }
      }
      // season from the date: leaves 10 Apr - 20 Nov, autumn colours from October
      function seasonOf(date) {
        const [, M, D] = (date || "2026-07-01").split("-").map(Number), md = M * 100 + D;
        if (md >= 1120 || md < 410) return { bare: true, fall: 0 };
        return { bare: false, fall: md >= 1001 ? Math.min(1, (md - 1001) / 30 + 0.15) : 0 };
      }
      function fill(ch) {
        const cnt = { round: 0, cone: 0, trunk: 0, bare: 0, shell: 0 };
        const put = (name, i, x, y, z, sx, sy, sz, c) => {
          const m = ch.m[name], k = cnt[name]++;
          o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.rotation.set(0, i * 2.39, 0); o.updateMatrix();
          m.setMatrixAt(k, o.matrix); if (c) m.setColorAt(k, c);
        };
        for (const i of ch.ids) {
          if (gone.has(i)) continue;
          const [x, z, g, h, r, hb, tr, k] = TR.slice(i * 8, i * 8 + 8), shape = k % 3, ever = k >= 3, ch2 = h - hb;
          put("trunk", i, x, g - 0.5, z, tr, hb + 0.5 + ch2 * (shape === 1 ? 0.5 : 0.3), tr);
          if (!ever && season.bare) {
            put("bare", i, x, g + hb, z, r * 0.9, ch2 * 0.9, r * 0.9);
            put("shell", i, x, g + hb, z, r, ch2, r);
            continue;
          }
          col.copy(base[i]);
          if (!ever && season.fall) col.lerp(fall[i % 3], rnd(i + 7) < season.fall ? 0.85 : 0.3 * season.fall);   // trees turn one by one
          put(shape === 1 ? "cone" : "round", i, x, g + hb, z, r, ch2, r, col);
        }
        for (const [name, m] of Object.entries(ch.m)) {
          m.count = cnt[name]; m.instanceMatrix.needsUpdate = true;
          if (m.instanceColor) m.instanceColor.needsUpdate = true;
          m.computeBoundingSphere();
        }
      }
      // per chunk: crown detail and trunks by distance to the camera; crop() / chunks() hide far chunks
      function lod() {
        const p = camera.position;
        for (const ch of chunks) {
          if (!ch.ids.length) continue;
          const d = Math.hypot(ch.cx - p.x, ch.cz - p.z) - CH * 0.71;
          const on = !cropC || Math.hypot(ch.cx - cropC.cx, ch.cz - cropC.cz) < cropC.radius + CH * 0.71;
          const near = !low && d < 700;
          for (const [name, m] of Object.entries(ch.m)) {
            const far = name === "trunk" ? (low ? 400 : 1100) : name === "bare" ? (low ? 300 : 900) : Infinity;
            m.visible = on && m.count > 0 && d < far;
            if (G[name][1]) m.geometry = G[name][near ? 0 : 1];
            m.castShadow = name !== "shell" && (!low || d < 450);       // street level: only nearby trees cast
          }
        }
      }
      return {
        group,
        setDate(date) {
          const s = seasonOf(date);
          if (season && s.bare === season.bare && Math.abs(s.fall - season.fall) < 0.05) return;
          season = s; for (const ch of chunks) if (ch.ids.length) fill(ch);
          lod();
        },
        lod, setLow(on) { low = on; lod(); }, crop(c) { cropC = c; lod(); },
        // take away the trees for which test(x, z, crown r) is true (cut(null): all back); returns how many went
        cut(test, back) {
          const redo = new Set();
          if (back) { for (const ch of chunks) for (const i of ch.ids) if (gone.has(i) && test(TR[i * 8], TR[i * 8 + 1], TR[i * 8 + 4])) { gone.delete(i); redo.add(ch); } }
          else if (!test) { for (const ch of chunks) if (ch.ids.some(i => gone.has(i))) redo.add(ch); gone.clear(); }
          else for (const ch of chunks) for (const i of ch.ids) if (!gone.has(i) && test(TR[i * 8], TR[i * 8 + 1], TR[i * 8 + 4])) { gone.add(i); redo.add(ch); }
          if (season) { for (const ch of redo) fill(ch); lod(); }
          return redo.size;
        },
        dispose() { for (const g of Object.values(G)) g.forEach(x => x.dispose()); },
      };
    }
    lite.forest = makeForest(); lite.forest.setDate(null);
  }
  {                                        // the red horn of the RHINO squat (rhino.js), bd des Philosophes 24, both styles
    const h = buildRhinoHorn(groundAt0);
    const m = new THREE.Mesh(h.geometry, new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp, emissive: 0x6a0c08 }));   // stays red in the shade
    m.castShadow = m.receiveShadow = true; scene.add(m); pickExtra.push(m);
    const eg = new LineSegmentsGeometry(); eg.setPositions(h.edges);
    const e = new LineSegments2(eg, edgeMat); e.frustumCulled = false; scene.add(e);
    // "Zappelli, fils de Zappelli" on the Philosophes façade (the LiDAR wall sits up to ~0.5 m further out than the outline)
    const tag = buildRhinoTag(groundAt0, LITE ? 0.06 : 0.6); scene.add(tag);
    lite.rhino = { m, e, tag };
  }

  // ---------------------------------------------------------------- terraces: footprint + screen-size marker
  const tGroup = new THREE.Group(); scene.add(tGroup);
  const fMat = { sun: new THREE.MeshBasicMaterial({ color: C.amber }), shade: new THREE.MeshBasicMaterial({ color: C.steel }),
    off: new THREE.MeshBasicMaterial({ color: C.slate, transparent: true, opacity: 0.75 }) };
  // dots draw on top (no depth test); a dot whose centre sits behind a roof or tree (low views) fades as a whole:
  // the vertex shader reads the scene depth once at the dot's centre and compares it with the dot's own depth
  const occU = { tDep: { value: null }, occNF: { value: new THREE.Vector2(camera.near, camera.far) } };
  function occlusion(m) {
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, occU);
      sh.vertexShader = "uniform sampler2D tDep; uniform vec2 occNF; varying float vOcc;\n" +
        sh.vertexShader.replace("#include <logdepthbuf_vertex>", `#include <logdepthbuf_vertex>
          vec4 cc = projectionMatrix * modelViewMatrix[3];
          vec2 cuv = cc.xy / cc.w * 0.5 + 0.5;
          float d = texture2D(tDep, cuv).x;
          float scene = occNF.x * occNF.y / (occNF.y - d * (occNF.y - occNF.x));
          vOcc = smoothstep(3.0, 10.0, -modelViewMatrix[3].z - scene);`);
      sh.fragmentShader = "varying float vOcc;\n" +
        sh.fragmentShader.replace("#include <map_fragment>", "#include <map_fragment>\n diffuseColor.a *= 1.0 - 0.8 * vOcc;");
    };
    return m;
  }
  const sMat = Object.fromEntries(Object.entries(PIN).map(([k, c]) => [k, occlusion(new THREE.SpriteMaterial({ map: dotTex(c), sizeAttenuation: false, depthTest: false }))]));
  const T = T3.map((t, i) => {
    const shapes = t.r.map(fl => new THREE.Shape(Array.from({ length: fl.length / 2 }, (_, k) => new THREE.Vector2(fl[2 * k], -fl[2 * k + 1]))));
    const foot = new THREE.Mesh(new THREE.ShapeGeometry(shapes).rotateX(-Math.PI / 2), fMat.off);
    const y = groundAt(t.c[0], t.c[1]);
    foot.position.y = y + 0.25; foot.userData.i = i; foot.renderOrder = 2;
    const dot = new THREE.Sprite(sMat.off);
    dot.position.set(t.c[0], y + 4, t.c[1]); dot.userData.i = i; dot.renderOrder = 10;
    tGroup.add(foot, dot);
    return { foot, dot, y, state: "off" };
  });
  // every dot floats on a thin stalk above its terrace (like the DÉPART pin, lower), coloured by its state
  const stalkPos = new Float32Array(T.length * 6), stalkCol = new Float32Array(T.length * 6);
  const stalkGeo = new THREE.BufferGeometry();
  stalkGeo.setAttribute("position", new THREE.BufferAttribute(stalkPos, 3));
  stalkGeo.setAttribute("color", new THREE.BufferAttribute(stalkCol, 3));
  const stalks = new THREE.LineSegments(stalkGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.8, depthWrite: false }));
  stalks.frustumCulled = false; stalks.renderOrder = 9; scene.add(stalks);
  const STALK_COL = Object.fromEntries(Object.entries(PIN).map(([k, c]) => [k, new THREE.Color(c)]));
  let stalkH = -1;
  function placeStalks(h, force) {
    if (!force && Math.abs(h - stalkH) < 0.5) return;
    stalkH = h;
    T.forEach((x, i) => {
      const p = x.dot.position; p.y = x.y + h;
      stalkPos.set([p.x, x.y + 0.3, p.z, p.x, p.y, p.z], i * 6);
    });
    stalkGeo.attributes.position.needsUpdate = true;
  }
  function colourStalk(i) {
    const c = STALK_COL[T[i].state];
    stalkCol.set([c.r, c.g, c.b, c.r, c.g, c.b], i * 6); stalkGeo.attributes.color.needsUpdate = true;
  }
  T.forEach((_, i) => colourStalk(i));
  const selTex = spriteTex((g, w) => {
    g.beginPath(); g.arc(w / 2, w / 2, w * 0.42, 0, 7); g.lineWidth = w * 0.08; g.strokeStyle = "#b84e25"; g.stroke();
    g.beginPath(); g.arc(w / 2, w / 2, w * 0.27, 0, 7); g.fillStyle = "#b84e25"; g.fill();
    g.lineWidth = w * 0.06; g.strokeStyle = "#f9f9f9"; g.stroke();
  });
  const selSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: selTex, sizeAttenuation: false, depthTest: false }));
  selSprite.renderOrder = 12; selSprite.visible = false;   // only its material is used, on the selected dot itself
  const SEL_COL = new THREE.Color(C.orange); let shownSel = -1;
  const selStem = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 1, 0)]),
    new THREE.LineBasicMaterial({ color: C.orange, depthTest: false }));
  selStem.renderOrder = 11; selStem.visible = false;

  // departure ("DÉPART") and GPS ("VOUS") markers: labelled tags on a stem, plus a ground ring
  function marker(text, bg, fg) {
    const g = new THREE.Group();
    const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: tagTex(text, bg, fg), sizeAttenuation: false, depthTest: false }));
    tag.center.set(0.5, 0.02); tag.renderOrder = 13;
    const stem = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 1, 0)]),
      new THREE.LineBasicMaterial({ color: new THREE.Color(bg), depthTest: false }));
    stem.renderOrder = 12;
    const ring = new THREE.Mesh(new THREE.RingGeometry(2.5, 4.5, 40).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(bg), transparent: true, opacity: 0.85, depthTest: false }));
    ring.renderOrder = 12;
    g.add(stem, ring, tag); g.visible = false; scene.add(g);
    return { g, tag, stem, ring };
  }
  const origin = marker("DÉPART", "#b84e25", "#f9f9f9"), me = marker("VOUS", "#031f29", "#edb957");
  function place(b, lon, lat) {
    if (lon == null) { b.g.visible = false; return; }
    const [x, z] = scenePos(lon, lat);
    b.g.position.set(x, groundAt(x, z) + 0.4, z); b.g.visible = true;
  }

  // ---------------------------------------------------------------- itinerary: ribbon on the ground + transit arcs
  const routeGroup = new THREE.Group(); scene.add(routeGroup);
  const rMat = {
    walk: new THREE.MeshBasicMaterial({ color: C.orange, side: THREE.DoubleSide }),
    ghost: new THREE.MeshBasicMaterial({ color: C.orange, transparent: true, opacity: 0.35, depthTest: false, side: THREE.DoubleSide }),
    ride: new THREE.MeshBasicMaterial({ color: C.teal }),
    rideGhost: new THREE.MeshBasicMaterial({ color: C.teal, transparent: true, opacity: 0.4, depthTest: false }),
  };
  function ribbon(pts, width) {           // flat strip following the ground, 1.2 m up
    const P = [];
    for (const p of pts) { if (P.length && Math.hypot(p[0] - P.at(-1)[0], p[1] - P.at(-1)[1]) < 0.5) continue; P.push(p); }
    const D = [];
    for (let k = 0; k < P.length; k++) {
      if (k) { const [x0, z0] = P[k - 1], [x1, z1] = P[k], n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 4); for (let s = 1; s < n; s++) D.push([x0 + (x1 - x0) * s / n, z0 + (z1 - z0) * s / n]); }
      D.push(P[k]);
    }
    const v = [], idx = [];
    for (let k = 0; k < D.length; k++) {
      const [x, z] = D[k], a = D[Math.max(0, k - 1)], b = D[Math.min(D.length - 1, k + 1)];
      let dx = b[0] - a[0], dz = b[1] - a[1]; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
      const y = groundAt(x, z) + 1.2;
      v.push(x - dz * width / 2, y, z + dx * width / 2, x + dz * width / 2, y, z - dx * width / 2);
      if (k) { const i = 2 * k; idx.push(i - 2, i - 1, i, i - 1, i + 1, i); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); g.setIndex(idx);
    return g;
  }
  function arcTube(a, b) {                 // transit ride: arc between stops
    const [x0, z0] = a, [x1, z1] = b, d = Math.hypot(x1 - x0, z1 - z0);
    const y0 = groundAt(x0, z0) + 2, y1 = groundAt(x1, z1) + 2, top = Math.max(y0, y1) + Math.min(120, 0.18 * d + 15);
    const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3((x0 + x1) / 2, top, (z0 + z1) / 2), new THREE.Vector3(x1, y1, z1));
    return new THREE.TubeGeometry(curve, 48, 1.6, 8, false);
  }
  function setRoute(legs) {
    for (const o of routeGroup.children) o.geometry.dispose();
    routeGroup.clear();
    for (const l of legs || []) {
      const pts = l.pts.map(([lat, lon]) => scenePos(lon, lat));
      if (pts.length < 2) continue;
      const g = l.type === "ride" ? arcTube(pts[0], pts.at(-1)) : ribbon(pts, l.type === "bike" ? 3.5 : 2.6);
      const [m1, m2] = l.type === "ride" ? [rMat.ride, rMat.rideGhost] : [rMat.walk, rMat.ghost];
      const ghost = new THREE.Mesh(g, m2); ghost.renderOrder = 3;
      routeGroup.add(new THREE.Mesh(g, m1), ghost);
    }
    layersDirty = true;
  }

  // ---------------------------------------------------------------- sun disc + path arc
  const sunDisc = new THREE.Sprite(new THREE.SpriteMaterial({ map: spriteTex((g, w) => {
    const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    r.addColorStop(0, "#fff6dc"); r.addColorStop(0.28, "#edb957"); r.addColorStop(0.32, "rgba(237,185,87,0.55)"); r.addColorStop(1, "rgba(184,78,37,0)");
    g.fillStyle = r; g.fillRect(0, 0, w, w);
  }), fog: false, depthWrite: false }));
  sunDisc.scale.setScalar(SKY_D * 0.2);
  scene.add(sunDisc);
  // night sky: stars, moon with its phase, bright planets (sky3d.js); the moon also lights the scene at night
  const sky = createSky({ scene, lat: E.LAT, lon: E.LON });
  // Jet d'eau (jet3d.js): wind-driven GPU particles at the end of the Jetée des Eaux-Vives
  const jet = (() => {
    const [jx, jz] = scenePos(6.15589, 46.20737);
    if (jx < 0 || jz < 0 || jx > W * R || jz > H * R) return null;
    return createJet({ scene, x: jx, z: jz, y: groundAt(jx, jz) + 1, mobile: matchMedia("(pointer: coarse)").matches });
  })();
  sky.moon.scale.setScalar(SKY_D * 0.2);   // same size as the sun disc
  Promise.all([sky.ready, skyline.ready]).then(() => applySun());
  const MOONLIGHT = new THREE.Color(0xc7dcdc);
  const dirVec = (az, el) => { const a = az * Math.PI / 180, e = el * Math.PI / 180; return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)); };


  // ---------------------------------------------------------------- state
  const st = { date: null, minute: 720, sel: -1, pct: null, closed: null, thr: 50, ok: null };
  const farH = az => { const h = meta.far_horizon; if (!h) return 0; const k = Math.round(az) - meta.az_min; return k >= 0 && k < h.length ? h[k] : 0; };
  let sunInfo = { az: 180, el: 30, blocked: false };
  function applySun() {
    if (!st.date) return;
    const p = E.solarPosition(E.localMinuteToUTC(st.date, st.minute));
    const blocked = p.el <= farH(p.az);
    sunInfo = { az: p.az, el: p.el, blocked };
    const k = Math.max(0, Math.min(1, (p.el - farH(p.az)) / 6)), hi = Math.min(1, p.el / 30);
    sun.intensity = blocked ? 0 : 3.4 * (0.4 + 0.6 * k);
    sun.color.copy(mix(0xff9a52, 0xfff1d6, hi));
    hemi.intensity = p.el > 0 ? 1.25 : 0.7;
    hemi.color.set(p.el > 0 ? 0x7fb7b0 : 0x3a6b78);
    sun.userData.dir = dirVec(p.az, p.el);
    sun.userData.light = sun.userData.dir;
    sunDisc.visible = p.el > -8;          // the ground hides it as it sets
    paintSky(p.el);
    // after dusk the same shadow-casting light follows the moon, cool and as strong as its phase
    sky.update(E.localMinuteToUTC(st.date, st.minute), p.el);
    const mi = sky.info();
    sunInfo.moonEl = mi.moonEl; sunInfo.moonFrac = mi.moonFrac;
    if (p.el < -1 && mi.moonEl > farH(((Math.atan2(mi.moonDir.x, -mi.moonDir.z) / Math.PI * 180) + 360) % 360)) {
      const up = Math.min(1, mi.moonEl / 8), night = Math.min(1, (-p.el - 1) / 5);
      sun.intensity = 1.1 * mi.moonFrac * up * night;
      sun.color.copy(MOONLIGHT);
      sun.userData.light = mi.moonDir.clone();
    }
    colourTerraces();
  }
  function colourTerraces() {
    if (!st.pct) return;
    const m = Math.min(1439, Math.round(st.minute));
    for (let i = 0; i < T.length; i++) {
      const s = st.ok && !st.ok[i] ? "off" : st.pct[i * 1440 + m] >= st.thr ? "sun" : "shade";
      if (s === T[i].state) continue;
      T[i].state = s; T[i].foot.material = fMat[s]; T[i].dot.material = sMat[s]; colourStalk(i);
    }
  }

  // ---------------------------------------------------------------- picking
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let down = null;
  renderer.domElement.addEventListener("pointerdown", e => { down = [e.clientX, e.clientY]; });
  renderer.domElement.addEventListener("pointerup", e => {
    if (game) return;
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;
    const r = renderer.domElement.getBoundingClientRect();
    const px = e.clientX - r.left, py = e.clientY - r.top;
    ndc.set((px / r.width) * 2 - 1, -(py / r.height) * 2 + 1);
    if (sky.pick(px, py, r.width, r.height, camera)) return;   // planet: toggle its name
    ray.setFromCamera(ndc, camera);
    let best = -1, bd = 14;                // markers are screen-sized: pick in screen space
    const v = new THREE.Vector3();
    for (let i = 0; i < T.length; i++) {
      if (!T[i].dot.visible) continue;
      v.copy(T[i].dot.position).project(camera); if (v.z > 1) continue;
      const d = Math.hypot((v.x + 1) / 2 * r.width - px, (1 - v.y) / 2 * r.height - py);
      if (d < bd) { bd = d; best = i; }
    }
    if (best >= 0) return onPick?.({ i: best });
    const hit = ray.intersectObjects(T.filter(t => t.foot.visible).map(t => t.foot))[0];
    if (hit) return onPick?.({ i: hit.object.userData.i });
    const g = ray.intersectObjects([...tiles.map(t => t.m), ...pickExtra])[0];
    if (g) onPick?.({ lv95: [meta.x0 + g.point.x, meta.y0 - g.point.z] });
  });
  const pv = new THREE.Vector3();
  function screenOf(i) {
    pv.copy(T[i].dot.position).project(camera);
    if (pv.z > 1) return null;
    const r = renderer.domElement.getBoundingClientRect();
    return [(pv.x + 1) / 2 * r.width, (1 - pv.y) / 2 * r.height - 16];
  }

  // ---------------------------------------------------------------- camera
  let fly = null;
  function flyTo(target, pos) { fly = { t0: performance.now(), a: [controls.target.clone(), camera.position.clone()], b: [target, pos] }; }
  function focus(i, dist = 300) {
    const t = T3[i]; if (!t) return;
    const y = T[i].y;
    const dir = camera.position.clone().sub(controls.target); dir.y = 0;
    if (dir.lengthSq() < 1) dir.set(0, 0, 1);
    dir.normalize();
    flyTo(new THREE.Vector3(t.c[0], y, t.c[1]), new THREE.Vector3(t.c[0] + dir.x * dist * 0.75, y + dist * 0.65, t.c[1] + dir.z * dist * 0.75));
  }
  {
    const cx = W * R / 2, cz = H * R / 2, y = groundAt(cx, cz);
    controls.target.set(cx, y, cz);
    camera.position.set(cx - 500, y + 650, cz + 900);
  }

  // ---------------------------------------------------------------- ink outline (post pass)
  // World geometry (layer 0) goes to an off-screen target with its depth; a full-screen pass draws ink where the
  // Laplacian of 1/depth jumps (silhouettes, roof steps and ridges; zero on any plane, so ground stays clean), with a
  // slight hand-drawn wobble. Overlays (markers, tags, ghost routes: anything drawn without depth test) go on
  // layer 1 and are drawn afterwards, on top of the ink.
  let layersDirty = true, game = null;
  const OVER = 1;
  const clouds = createCloudShadow(THREE, { camera, ground: GL });   // drifting cloud shadows, off in the games
  function assignLayers() {
    if (!game) scene.traverse(o => clouds.patch(o.material));
    scene.traverse(o => { const m = o.material; if (m && !Array.isArray(m)) m.depthTest === false ? o.layers.set(OVER) : o.layers.set(0); });
    layersDirty = false;
  }
  const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  rt.depthTexture = new THREE.DepthTexture(1, 1);
  occU.tDep.value = rt.depthTexture;
  const inkMat = new THREE.ShaderMaterial({
    uniforms: { tCol: { value: rt.texture }, tDep: { value: rt.depthTexture }, res: { value: new THREE.Vector2(1, 1) },
      near: { value: camera.near }, far: { value: camera.far }, inkCol: { value: new THREE.Color(C.abyss) },
      px: { value: 1 }, scan: { value: 0 }, tint: { value: new THREE.Color(0xff0000) }, tintA: { value: 0 }, wobble: { value: LITE ? 0 : 0.55 }, fade: { value: new THREE.Vector2(1500, 6000) } },
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: `
      #include <packing>
      uniform sampler2D tCol, tDep; uniform vec2 res, fade; uniform float near, far, px, wobble, scan, tintA; uniform vec3 inkCol, tint;
      varying vec2 vUv;
      float iz(vec2 uv) { return 1.0 / -perspectiveDepthToViewZ(texture2D(tDep, uv).x, near, far); }
      void main() {
        vec4 col = texture2D(tCol, vUv);
        vec2 frag = vUv * res, o = px / res;
        vec2 wob = vec2(sin(frag.y * 0.05 + 1.3) + 0.5 * sin(frag.y * 0.17), cos(frag.x * 0.045) + 0.5 * sin(frag.x * 0.13 + 2.0)) * wobble * o;
        vec2 uv = vUv + wob;
        float c = iz(uv);
        float lap = iz(uv + vec2(o.x, 0.0)) + iz(uv - vec2(o.x, 0.0)) + iz(uv + vec2(0.0, o.y)) + iz(uv - vec2(0.0, o.y)) - 4.0 * c;
        float dg = iz(uv + o) + iz(uv - o) + iz(uv + vec2(o.x, -o.y)) + iz(uv - vec2(o.x, -o.y)) - 4.0 * c;
        float e = max(abs(lap), 0.5 * abs(dg)) / c;
        float ink = smoothstep(0.004, 0.012, e);
        float dist = 1.0 / c;
        ink *= 1.0 - 0.85 * smoothstep(fade.x, fade.y, dist);
        gl_FragColor = vec4(mix(mix(col.rgb, inkCol, ink * 0.92), tint, tintA) * (1.0 - scan * step(mod(gl_FragCoord.y, 4.0), 1.99)), 1.0);   // game: CRT scanlines, hit/heal flash
        #include <colorspace_fragment>
      }`,
    depthTest: false, depthWrite: false,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), inkMat); quad.frustumCulled = false;
  const qScene = new THREE.Scene(); qScene.add(quad);
  renderer.info.autoReset = false;         // count draw calls over the whole frame (all passes), not the last pass
  const dbg = { ink: true };                // switches for the frame-time benchmark (santa.js, key B)
  function render() {
    renderer.info.reset();
    if (layersDirty) assignLayers();
    if (!dbg.ink) { camera.layers.enableAll(); renderer.setRenderTarget(null); renderer.render(scene, camera); camera.layers.set(0); return; }
    camera.layers.set(0);
    renderer.setRenderTarget(rt); renderer.render(scene, camera);
    renderer.setRenderTarget(null); renderer.render(qScene, camera);
    const bg = scene.background; scene.background = null; renderer.autoClear = false;
    camera.layers.set(OVER); renderer.render(scene, camera);
    scene.background = bg; renderer.autoClear = true; camera.layers.set(0);
  }

  // ---------------------------------------------------------------- loop
  let raf = 0, active = false, last = 0;
  const S_DOT = 0.022, S_SEL = 0.05, S_TAG = [0.085, 0.03];
  const anchor = new THREE.Vector3();
  const cpu = { all: 0, render: 0 };
  const shC = new THREE.Vector3(), shX = new THREE.Vector3(), shY = new THREE.Vector3();
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const c0 = performance.now();
    if (game) { game(now); if (layersDirty) assignLayers(); }   // a mini-game (santa.js) drives the camera
    else keyNav(now);
    if (fly && !game) {
      const k = Math.min(1, (now - fly.t0) / 900), e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
      controls.target.lerpVectors(fly.a[0], fly.b[0], e); camera.position.lerpVectors(fly.a[1], fly.b[1], e);
      if (k >= 1) fly = null;
    }
    if (!game) controls.update();
    {   // lines thin out as the camera pulls back (1.5 px close up, ~0.5 px over the whole city)
      const k = Math.max(0.3, Math.min(1, 700 / camera.position.distanceTo(controls.target))), pr = renderer.getPixelRatio();
      edgeMat.linewidth = 1.5 * pr * k;
      inkMat.uniforms.px.value = LITE ? Math.max(0.5, pr * 0.9 * k) : Math.max(1, pr * 0.9);
    }
    if (now - last > 200) { updateLOD(); lite.forest?.lod(); last = now; }
    pumpLOD();
    const t = controls.target, d = sun.userData.dir || new THREE.Vector3(0, 1, 0), dist = camera.position.distanceTo(t);
    const ld = sun.userData.light || d;
    // shadow box: centred between the target and the ground under the camera (low views show a lot of
    // foreground), sized for the whole visible town, in fixed size steps, and snapped to whole shadow-map texels
    // in light space so shadows don't swim or jump while dragging
    shC.set(camera.position.x - t.x, 0, camera.position.z - t.z);
    const hd = shC.length();
    const want = Math.max(250, Math.min(3200, Math.max(dist * 0.9, hd * 0.9)));
    const ext = 250 * 1.25 ** Math.ceil(Math.log(want / 250) / Math.log(1.25));
    if (ext !== sun.shadow.camera.right) {
      Object.assign(sun.shadow.camera, { left: -ext, right: ext, top: ext, bottom: -ext, far: 9000 });
      sun.shadow.camera.updateProjectionMatrix();
    }
    shC.multiplyScalar(0.4).add(t);
    shX.crossVectors(THREE.Object3D.DEFAULT_UP, ld); if (shX.lengthSq() < 1e-6) shX.set(1, 0, 0); shX.normalize();
    shY.crossVectors(ld, shX);
    const tex = 2 * ext / sun.shadow.mapSize.x, u = Math.round(shC.dot(shX) / tex) * tex, v = Math.round(shC.dot(shY) / tex) * tex;
    shC.copy(ld).multiplyScalar(shC.dot(ld)).addScaledVector(shX, u).addScaledVector(shY, v);
    sun.target.position.copy(shC); sun.position.copy(shC).addScaledVector(ld, 4500);
    // sun, moon and stars all sit on one sphere round the camera, lowered so that 0° elevation lands on the
    // visible horizon line of the ground plane (which dips below eye level as the camera climbs)
    const dip = Math.asin(Math.max(0, Math.min(0.5, (camera.position.y - GL) / SKY_D)));
    sunDisc.position.copy(lower(d, dip, anchor)).multiplyScalar(SKY_D).add(camera.position);
    sky.frame(camera, dip, d, now, renderer.getPixelRatio());
    skyline.frame(camera, dip);
    // markers keep their screen size; stems scale with distance so tags float above the roofs
    const lift = Math.max(25, dist * 0.09);
    for (const x of T) { const s = x.state === "off" ? S_DOT * 0.7 : S_DOT; x.dot.scale.set(s, s, 1); }
    const h0 = Math.max(22, dist * 0.045);
    placeStalks(h0, shownSel !== st.sel);
    for (const b of [origin, me]) {
      if (!b.g.visible) continue;
      b.tag.position.y = lift; b.tag.scale.set(S_TAG[0], S_TAG[1], 1);
      b.stem.scale.y = lift; b.ring.scale.setScalar(Math.max(1, dist / 400) * (1 + 0.15 * Math.sin(now / 280)));
    }
    // the selected café's own dot rises on a taller orange stalk and takes the selection look (no second pin)
    if (shownSel >= 0 && shownSel !== st.sel && T[shownSel]) { T[shownSel].dot.material = sMat[T[shownSel].state]; colourStalk(shownSel); }
    shownSel = st.sel;
    if (st.sel >= 0) {
      const x = T[st.sel], p = x.dot.position;
      p.y = x.y + Math.max(h0 * 1.6, lift * 0.8);
      x.dot.material = selSprite.material; x.dot.scale.set(S_SEL, S_SEL, 1);
      stalkPos.set([p.x, x.y + 0.3, p.z, p.x, p.y, p.z], st.sel * 6);
      stalkCol.set([SEL_COL.r, SEL_COL.g, SEL_COL.b, SEL_COL.r, SEL_COL.g, SEL_COL.b], st.sel * 6);
      stalkGeo.attributes.position.needsUpdate = stalkGeo.attributes.color.needsUpdate = true;
    }
    clouds.frame(now, ld, !!game);
    jet?.frame(now, sunInfo.el, renderer.domElement.height);
    const c1 = performance.now();
    render();
    const c2 = performance.now();
    cpu.render = cpu.render * 0.9 + (c2 - c1) * 0.1; cpu.all = cpu.all * 0.9 + (c2 - c0) * 0.1;
    opts.onFrame?.();
  }
  function resize() {
    const r = container.getBoundingClientRect();
    renderer.setSize(r.width, r.height, false);
    renderer.domElement.style.width = "100%"; renderer.domElement.style.height = "100%";
    camera.aspect = r.width / Math.max(1, r.height); camera.updateProjectionMatrix();
    const pr = renderer.getPixelRatio();
    rt.setSize(Math.max(1, r.width * pr), Math.max(1, r.height * pr));
    inkMat.uniforms.res.value.set(Math.max(1, r.width * pr), Math.max(1, r.height * pr));
    edgeMat.resolution.set(Math.max(1, r.width * pr), Math.max(1, r.height * pr));
  }
  const ro = new ResizeObserver(resize); ro.observe(container);
  const BASE = meta.base || 0;

  return {
    meta,
    start() { if (active) return; active = true; resize(); raf = requestAnimationFrame(frame); },
    stop() { active = false; cancelAnimationFrame(raf); keys.clear(); keyT = 0; },
    setDay(date, pct, closed) { st.date = date; lite.forest?.setDate(date); st.pct = pct; st.closed = closed; for (const x of T) x.state = ""; applySun(); },
    setTime(minute) { st.minute = minute; applySun(); },
    setFilter(ok, thr) { st.ok = ok; st.thr = thr; for (const x of T) x.state = ""; colourTerraces(); },
    // wind for the Jet d'eau: km/h at 10 m, direction it comes from (°), gust km/h; on = false stops the jet
    setWind(ws, wd, gust, on = true) { jet?.setWind(ws, wd, gust); jet?.setOn(on); },
    // simulated cloud shadows: { cover, veil, ws, wd } (cloudshadow.js) or null; showClouds(false) hides them
    setClouds: c => clouds.set(c), showClouds: on => clouds.enable(on), clouds,
    jet,
    select(i) { st.sel = i; },
    setRoute,
    focus, screenOf,
    setDrag,
    // camera in absolute heights, so it carries over between the drawn and LiDAR models (same x0/y0, other base)
    getCam: () => ({ t: [controls.target.x, controls.target.y + BASE, controls.target.z], p: [camera.position.x, camera.position.y + BASE, camera.position.z] }),
    setCam(c) { controls.target.set(c.t[0], c.t[1] - BASE, c.t[2]); camera.position.set(c.p[0], c.p[1] - BASE, c.p[2]); fly = null; controls.update(); },
    dispose() {
      active = false; cancelAnimationFrame(raf); ro.disconnect(); controls.dispose();
      window.removeEventListener("keydown", onKeyDown); window.removeEventListener("keyup", onKeyUp); window.removeEventListener("blur", clearKeys);
      scene.traverse(o => { o.geometry?.dispose(); const m = o.material; (Array.isArray(m) ? m : m ? [m] : []).forEach(x => { x.map?.dispose(); x.dispose(); }); });
      lite.forest?.dispose(); clouds.dispose(); rt.dispose(); renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove();
    },
    setOrigin(lon, lat) { place(origin, lon, lat); },
    setMe(lon, lat) { place(me, lon, lat); },
    sunInfo: () => sunInfo,
    // mini-game hook (santa.js): fn(now) runs each frame instead of the orbit controls; null gives them back
    setGame(fn) {
      game = fn; controls.enabled = !fn; fly = null; keys.clear();
      // the game is full screen and wants a steady frame rate: render at 1 device pixel (it is 8-bit anyway)
      // with a lighter shadow map; both come back when it ends
      renderer.setPixelRatio(fn ? 1 : Math.min(devicePixelRatio, 2));
      inkMat.uniforms.scan.value = fn ? 0.16 : 0;
      const ms = fn ? 2048 : 4096;
      if (sun.shadow.mapSize.x !== ms) { sun.shadow.mapSize.set(ms, ms); sun.shadow.map?.dispose(); sun.shadow.map = null; }
      resize();
      tGroup.visible = stalks.visible = selStem.visible = !fn; layersDirty = true;
      for (const b of [origin, me]) { if (fn) { b.wasVisible = b.g.visible; b.g.visible = false; } else if (b.wasVisible) b.g.visible = true; }
    },
    gameCtx: () => ({
      THREE, scene, camera, controls, renderer, canvas: renderer.domElement, meta, groundAt, sunInfo: () => sunInfo,
      sky, clock: () => ({ date: st.date, minute: st.minute }),   // night sky + HUD date/time (stargazing)
      dirty() { layersDirty = true; },
      info: () => renderer.info.render, pixelRatio: () => renderer.getPixelRatio(), cpu: () => cpu,
      // benchmark switches: ink (outline pass + its MSAA target), shadows, edges (fat building lines), trees
      debug(name, on) {
        if (name === "ink") dbg.ink = on;
        if (name === "shadows") { renderer.shadowMap.autoUpdate = on; if (on) renderer.shadowMap.needsUpdate = true; }
        if (name === "edges") for (const p of [...(lite.full || []), ...(lite.cut || []), ...(lite.cathedral ? [lite.cathedral] : []), ...(lite.reform ? [lite.reform] : []), ...(lite.rhino ? [lite.rhino] : [])]) p.e.visible = on && p.m.visible;
        if (name === "trees" && lite.forest) lite.forest.group.visible = on;
        if (name === "msaa") { rt.samples = on ? 4 : 0; rt.dispose(); }
        if (name === "pixels") { renderer.setPixelRatio(on ? 1 : 0.5); resize(); }
      },
      // draw only what lies within `radius` m of (cx, cz): terrain tiles, buildings, bridges, trees; fog hides the
      // edge. crop(null) brings the whole city back.
      crop(c) {
        const on = !!c;
        if (on) { cropFog ??= [scene.fog.near, scene.fog.far]; scene.fog.near = c.radius * 0.45; scene.fog.far = c.radius * 0.98; }
        else if (cropFog) { [scene.fog.near, scene.fog.far] = cropFog; cropFog = null; }
        const tileR = TILE * R * 0.71;
        for (const t of tiles) t.m.visible = !on || Math.hypot(t.cx - c.cx, t.cz - c.cz) < c.radius + tileR;
        if (!LITE) return;
        const near = ([, , rr]) => { const o = rr[0]; for (let k = 0; k < o.length; k += 8) if (Math.hypot(o[k] - c.cx, o[k + 1] - c.cz) < c.radius) return true; return false; };
        if (on && !lite.cut) lite.cut = [lite.prisms((lite.cutAll = BLd.filter(near)).filter(b => !hiddenB?.(b)), new THREE.Color(...CLS[1]), true), lite.prisms(BRd.filter(near), new THREE.Color(...CLS[4]), true)];
        for (const p of lite.full) p.m.visible = p.e.visible = !on && !era;
        for (const p of lite.cut || []) p.m.visible = p.e.visible = on && !era;
        lite.forest.crop(c);
        layersDirty = true;
      },
      // build every terrain tile for the current view and compile all shaders now, in one go, so the first
      // seconds of play don't stutter while tiles and materials are made on demand
      warm() { updateLOD(); pumpLOD(1e4); if (layersDirty) assignLayers(); camera.layers.set(0); renderer.compile(scene, camera); camera.layers.set(OVER); renderer.compile(scene, camera); camera.layers.set(0); },
      // street shooter (shooter.js): raw building / bridge outlines, terraces, the class grid, and the camera clip
      // planes (first person needs a near plane in centimetres; the ink pass reads the same near/far)
      blocks: BL, bridges: BR, decks: DK, terraces: T3, grid: { W, H, R, cls: CLG, Z: ZG, sc }, skatepark: park, reform: wallG, nations: NAT,
      clip(near, far) {
        camera.near = near; camera.far = far; camera.updateProjectionMatrix();
        inkMat.uniforms.near.value = near; inkMat.uniforms.far.value = far; occU.occNF.value.set(near, far);
      },
      // phone: the city in 250 m chunks (built once), only those near the player drawn; chunks(null) gives the
      // whole merged city back. Turning or walking never rebuilds anything, it only shows/hides chunks.
      chunks(c) {
        if (!LITE) return;
        if (c && !lite.chunks) {
          const S = 250, groups = new Map(), key = (x, z) => `${Math.floor(x / S)},${Math.floor(z / S)}`;
          for (const [list, ci] of [[BLd, 1], [BRd, 4]]) for (const b of list) {
            const k = key(b[2][0][0], b[2][0][1]) + ":" + ci; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(b);
          }
          lite.chunks = [...groups].map(([k, list]) => {
            const [i, j] = k.split(":")[0].split(",").map(Number), ci = +k.split(":")[1];
            return { cx: (i + 0.5) * S, cz: (j + 0.5) * S, ci, all: list, p: lite.prisms(ci === 1 && hiddenB ? list.filter(b => !hiddenB(b)) : list, new THREE.Color(...CLS[ci]), true) };
          });
        }
        lite.forest?.crop(c ? { cx: c.cx, cz: c.cz, radius: c.radius + 180 } : null);
        if (lite.chunks) for (const ch of lite.chunks) ch.p.m.visible = ch.p.e.visible = !era && !!c && Math.hypot(ch.cx - c.cx, ch.cz - c.cz) < c.radius + 180;
        for (const p of lite.full) p.m.visible = p.e.visible = !c && !era;
        const tileR = TILE * R * 0.71;
        for (const t of tiles) t.m.visible = !c || Math.hypot(t.cx - c.cx, t.cz - c.cz) < c.radius + tileR;
        layersDirty = true;
      },
      // Geneva in another year (oldgeneva.js): e = { Z, CL } ground heights (cm) and classes on the lite grid; today's
      // buildings, bridges, trees, skatepark and Jet d'eau are hidden (the cathedral stays). setEra(null) = today.
      setEra(e) {
        if (!LITE || !!e === !!era) return;
        era = e || null; Z = era ? era.Z : ZG; CL = era ? era.CL : CLG;
        const show = !era;
        for (const p of [...lite.full, ...(lite.cut || []), ...(lite.chunks || []).map(c => c.p)]) {
          if (!show) { p.wasVis = p.m.visible; p.m.visible = p.e.visible = false; } else if (p.wasVis !== undefined) { p.m.visible = p.e.visible = p.wasVis; delete p.wasVis; }
        }
        if (lite.forest) lite.forest.group.visible = show;
        if (lite.chair) lite.chair.m.visible = lite.chair.e.visible = lite.chair.pz.visible = show;   // Place des Nations: not in 1840
        if (lite.park) lite.park.m.visible = lite.park.e.visible = show;
        if (lite.rhino) lite.rhino.m.visible = lite.rhino.e.visible = lite.rhino.tag.visible = show;      // the squat came in 1988
        if (park) park.group.visible = show;
        if (jet) { if (!show) { jet.was = jet.points.visible; jet.setOn(false); } else if (jet.was !== undefined) { jet.setOn(jet.was); delete jet.was; } }
        for (const t of tiles) { for (const g of Object.values(t.geoms)) g?.dispose?.(); t.geoms = {}; t.lod = 0; }
        updateLOD(); pumpLOD(1e4); layersDirty = true;
      },
      lite: LITE,
      prisms: (list, color, roof) => lite.prisms(list, color, false, roof),
      ramp, CLS, isCity: m => [...(lite.full || []), ...(lite.cut || [])].some(p => p.m === m),   // the merged whole-city meshes (granny.js)
      shadowSize(n) { if (sun.shadow.mapSize.x !== n) { sun.shadow.mapSize.set(n, n); sun.shadow.map?.dispose(); sun.shadow.map = null; } },
      // low-poly tree crowns (street level: trees were 60 % of the triangles)
      lowTrees(on) { lite.forest?.setLow(on); },
      // take trees away (the volcano in the shooter): cutTrees((x, z, r) => bool), cutTrees(null) puts them all back;
      // cutTrees(test, true) puts back only those (Artamis)
      cutTrees(test, back) { return lite.forest?.cut(test, back) || 0; },
      // Artamis (shooter): take some of today's buildings away, hideBlocks(b => bool) with b = [base, top, rings]
      // (from `blocks`); hideBlocks(null) brings them back. The merged meshes keep their objects, so every
      // show/hide rule above still holds: only their geometry is swapped for one built without those buildings.
      hideBlocks(test) {
        if (!LITE) return;
        hiddenB = test || null;
        // p: a prisms() part, all: every building it stands for (p.list = those it was first built with)
        const regeo = (p, all) => {
          const cur = { g: p.m.geometry, eg: p.e.geometry };
          p.orig ??= { g: cur.g, eg: cur.eg, n: p.list.length };
          if (!test && p.orig.n === all.length) { p.m.geometry = p.orig.g; p.e.geometry = p.orig.eg; }
          else {
            const t = lite.prisms(test ? all.filter(b => !test(b)) : all, p.color, p.simple, p.roof);
            scene.remove(t.m, t.e); const i = pickExtra.indexOf(t.m); if (i >= 0) pickExtra.splice(i, 1); t.m.material.dispose();
            p.m.geometry = t.m.geometry; p.e.geometry = t.e.geometry;
          }
          if (cur.g !== p.orig.g && cur.g !== p.m.geometry) { cur.g.dispose(); cur.eg.dispose(); }
        };
        const need = (p, all) => p && ((test && all.some(test)) || p.list.length !== all.length || (p.orig && p.m.geometry !== p.orig.g));
        if (need(lite.full[0], BLd)) regeo(lite.full[0], BLd);
        if (lite.cut && need(lite.cut[0], lite.cutAll)) regeo(lite.cut[0], lite.cutAll);
        for (const ch of lite.chunks || []) if (ch.ci === 1 && need(ch.p, ch.all)) regeo(ch.p, ch.all);
        layersDirty = true;
      },
      // whole-screen colour flash, done in the ink pass (a CSS overlay over the canvas costs frames)
      flash(color, a) { if (color != null) inkMat.uniforms.tint.value.set(color); inkMat.uniforms.tintA.value = a; },
      terrace(i) { const t = T3[i]; return t && new THREE.Vector3(t.c[0], T[i].y, t.c[1]); },
      lv95ToScene: (e, n) => [e - meta.x0, meta.y0 - n],
      // highest roof (scene y) at x,z: building outlines in the drawn model, the LiDAR surface otherwise
      roofAt(x, z, rad = 12) {
        if (LITE) {
          let best = -Infinity;
          for (const [, t, rr] of BL) {
            const o = rr[0]; let inside = false;
            for (let a = 0, b = o.length - 2; a < o.length; b = a, a += 2)
              if ((o[a + 1] > z) !== (o[b + 1] > z) && x < (o[b] - o[a]) * (z - o[a + 1]) / (o[b + 1] - o[a + 1]) + o[a]) inside = !inside;
            if (inside) best = Math.max(best, t);
          }
          return best > -Infinity ? best : groundAt(x, z);
        }
        let m = -Infinity; const c0 = Math.floor(x / R), r0 = Math.floor(z / R), k = Math.ceil(rad / R);
        for (let dr = -k; dr <= k; dr++) for (let dc = -k; dc <= k; dc++) m = Math.max(m, hAt(c0 + dc, r0 + dr));
        return m;
      },
    }),
    lookAtLonLat(lon, lat) { const [x, z] = scenePos(lon, lat); const y = groundAt(x, z); flyTo(new THREE.Vector3(x, y, z), new THREE.Vector3(x - 250, y + 380, z + 450)); },
    setCamera(i, dx, dy, dz) { const t = T3[i]; const y = T[i].y; controls.target.set(t.c[0], y, t.c[1]); camera.position.set(t.c[0] + dx, y + dy, t.c[1] + dz); fly = null; },
  };
}
