// A volcano in Plainpalais, in the street shooter (shooter.js). A switch on the façade of rue des Maraîchers 13
// ("VOLCAN - NE PAS TOUCHER"): walk into it and the ground starts to shake, a scoria cone pushes up through the park
// just north of the house (like Parícutin in a cornfield, 1943), and a strong eruption begins:
//  - an ash plume (GPU points, closed-form flight like jet3d.js): a buoyant column that rises to ~1.6 km and is bent over
//    by the same wind as the Jet d'eau, the wind growing with height; an umbrella cloud spreading at the top and ash
//    settling out of it downwind in grey curtains. Ash falls on you when you stand under it.
//  - volcanic lightning: short bolts round the vent (the gas-thrust region, where most of it happens) and longer ones in
//    the plume, the plume lit from inside; thunder arrives distance / 343 m/s later.
//  - incandescent pyroclasts from the crater (strombolian fountaining) and a few bombs that land within ~60 m: one on
//    your head hurts.
//  - two lava flows from boccas at the foot of the cone that follow the ground down the streets (steepest descent with
//    inertia, deflected by buildings), a'a crust with glowing cracks and an incandescent front. They advance at ~2 m/s,
//    slowing down. Touching hot lava burns (and pushes you off); villains walking into it melt. Trees in the way burn.
// Walk into the switch again: the eruption stops, the plume drifts away, the flows stop and cool down (they stay).
// The cone is solid in the walk grid (cells carry its height, so bullets fly over the low flanks).

import { LineSegments2 } from "./vendor/three/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "./vendor/three/lines/LineSegmentsGeometry.js";
import { LineMaterial } from "./vendor/three/lines/LineMaterial.js";

const SWITCH_LV = [2499463.49, 1117217.60];      // SITG CAD_ADRESSE: rue des Maraîchers 13
const VENT_LV = [2499435, 1117288];              // the park north of it, ~75 m away
// the cone (m): crater floor, rim, base. Scoria cones stand at ~30-33° (angle of repose); this one is a young one
const CONE = { floorR: 3, floorH: 10, rimR: 8, rimH: 15, baseR: 26, sink: 0.6 };
const PLUME_H = 1600;                             // top of the column (m above the vent)
const LAVA = { maxLen: 150, v0: 2.2, slow: 60, th: 2.2, dps: 32 };   // m, m/s, m (e-fold of the speed), m, HP/s
const CINE = { full: 11.5, short: 4.5 };          // s: first eruption (the cone grows), later ones
const ASH = [0x8a847c, 0x6f6a63, 0xa29b91];

export function makeVolcano(G) {
  const { THREE, scene, camera, rnd, clamp, pl } = G;
  const TOUCH = G.touch;
  const [vx, vz] = G.lv(...VENT_LV);
  const vy = G.groundAt(vx, vz) - CONE.sink;      // the cone's base plane
  const geos = [], mats = [];
  const keep = (g, m) => { if (g) geos.push(g); if (m) mats.push(m); };

  // ------------------------------------------------------------ the switch on the wall of n° 13
  const sw = (() => {
    const [ax, az] = G.lv(...SWITCH_LV);
    // nearest walkable metre next to a wall, and the wall's normal there
    let best = null;
    for (let d = 0; d <= 8 && !best; d += 0.25) for (let k = 0, n = Math.max(1, Math.round(d * 12)); k < n; k++) {
      const t = k / n * 2 * Math.PI, x = ax + Math.cos(t) * d, z = az + Math.sin(t) * d;
      if (!G.free(x, z)) continue;
      let nx = 0, nz = 0;
      for (let j = 0; j < 16; j++) { const a = j / 16 * 2 * Math.PI; if (!G.free(x + Math.cos(a) * 1.2, z + Math.sin(a) * 1.2)) { nx -= Math.cos(a); nz -= Math.sin(a); } }
      if (Math.hypot(nx, nz) > 0.5) { const L = Math.hypot(nx, nz); best = { x, z, nx: nx / L, nz: nz / L }; break; }
    }
    best ??= { x: ax, z: az, nx: 0, nz: 1 };
    let t = 0; while (t < 2 && G.free(best.x - best.nx * t, best.z - best.nz * t)) t += 0.05;   // walk back to the wall
    return { x: best.x - best.nx * (t - 0.06), z: best.z - best.nz * (t - 0.06), nx: best.nx, nz: best.nz, y: G.groundAt(best.x, best.z) };
  })();
  const swRoot = new THREE.Group();
  {
    const Y = 0xf2c418, K = 0x15181a, GR = 0x8a9096, R = 0xd8321e;
    const parts = [[-0.3, 1.05, -0.05, 0.3, 1.85, 0.06, GR], [-0.26, 1.09, 0.06, 0.26, 1.81, 0.075, 0x6a7076]];
    for (let i = 0; i < 6; i++) parts.push([-0.3 + i * 0.1, 1.85, -0.05, -0.25 + i * 0.1, 1.95, 0.07, i % 2 ? K : Y], [-0.3 + i * 0.1, 0.95, -0.05, -0.25 + i * 0.1, 1.05, 0.07, i % 2 ? Y : K]);
    parts.push([-0.04, 1.2, 0.075, 0.04, 1.32, 0.16, 0x444a50]);        // lever pivot
    const box = new THREE.Mesh(G.vox(parts), G.toon()); swRoot.add(box); keep(box.geometry);
    const lever = new THREE.Mesh(G.vox([[-0.025, 0, -0.025, 0.025, 0.36, 0.025, 0xc0c4c8], [-0.06, 0.34, -0.06, 0.06, 0.46, 0.06, R]]), G.toon());
    lever.position.set(0, 1.26, 0.13); lever.rotation.x = 0.7; swRoot.add(lever); keep(lever.geometry);
    // the label: pixel font on a little enamel plate
    const cv = document.createElement("canvas"); cv.width = 128; cv.height = 64; const g = cv.getContext("2d");
    g.fillStyle = "#f4f1e8"; g.fillRect(0, 0, 128, 64); g.fillStyle = "#d8321e"; g.fillRect(4, 4, 120, 56); g.fillStyle = "#f4f1e8"; g.fillRect(8, 8, 112, 48);
    g.fillStyle = "#15181a"; g.font = "bold 22px monospace"; g.textAlign = "center"; g.fillText("VOLCAN", 64, 30);
    g.font = "bold 11px monospace"; g.fillText("NE PAS TOUCHER", 64, 48);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.23), new THREE.MeshBasicMaterial({ map: tex }));
    plate.position.set(0, 1.62, 0.08); swRoot.add(plate); keep(plate.geometry, plate.material); mats.push(tex);
    swRoot.position.set(sw.x, sw.y, sw.z); swRoot.rotation.y = Math.atan2(sw.nx, sw.nz);
    swRoot.userData.lever = lever;
    scene.add(swRoot);
  }
  const front = { x: sw.x + sw.nx * 0.7, z: sw.z + sw.nz * 0.7 };      // where you stand to pull it

  // ------------------------------------------------------------ the cone
  const coneH = r => r <= CONE.floorR ? CONE.floorH : r <= CONE.rimR ? CONE.floorH + (CONE.rimH - CONE.floorH) * ((r - CONE.floorR) / (CONE.rimR - CONE.floorR)) ** 0.7
    : r >= CONE.baseR ? 0 : CONE.rimH * ((CONE.baseR - r) / (CONE.baseR - CONE.rimR)) ** 1.25;
  const cone = (() => {
    const AN = 56, RN = 30, P = [], C = [], I = [];
    const rs = [];
    for (let i = 0; i <= RN; i++) rs.push(i <= 6 ? CONE.floorR * i / 6 : i <= 12 ? CONE.floorR + (CONE.rimR - CONE.floorR) * (i - 6) / 6 : CONE.rimR + (CONE.baseR + 1.5 - CONE.rimR) * (i - 12) / (RN - 12));
    const c = new THREE.Color(), dark = new THREE.Color(0x3a3230), mid = new THREE.Color(0x4e4440), ox = new THREE.Color(0x8a4228), ashC = new THREE.Color(0x7a746c);
    const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
    for (let i = 0; i <= RN; i++) for (let j = 0; j < AN; j++) {
      const a = j / AN * 2 * Math.PI, r0 = rs[i], jit = i > 0 && i < RN ? (hash(i, j) - 0.5) * 0.35 : 0;
      const r = r0 + jit * 0.6, h = i === RN ? -1.2 : coneH(r0) + jit * (r0 > CONE.rimR ? 0.5 : 0.2) + (i === 12 ? 0.25 * Math.sin(a * 3 + 1) : 0);
      P.push(Math.cos(a) * r, h, Math.sin(a) * r);
      // colour: oxidised red round the rim and in the crater, black scoria on the flanks, an ash-grey apron
      if (r0 <= CONE.rimR + 1.5) c.copy(ox).lerp(dark, 0.3 + 0.4 * hash(j, i));
      else if (r0 > CONE.baseR - 5) c.copy(mid).lerp(ashC, (r0 - CONE.baseR + 5) / 6.5);
      else c.copy(dark).lerp(mid, hash(i * 3, j));
      C.push(c.r, c.g, c.b);
    }
    for (let i = 0; i < RN; i++) for (let j = 0; j < AN; j++) {
      const a = i * AN + j, b = i * AN + (j + 1) % AN, d = (i + 1) * AN + j, e = (i + 1) * AN + (j + 1) % AN;
      I.push(a, b, d, b, e, d);       // counter-clockwise seen from outside
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3));
    g.setIndex(I); g.computeVertexNormals(); const ng = g;
    const m = new THREE.Mesh(ng, G.toon({ emissive: 0x202020 })); m.castShadow = m.receiveShadow = true;
    m.position.set(vx, vy, vz); m.visible = false; scene.add(m); keep(ng);
    return m;
  })();
  // the lava pond in the crater: a disc that glows and flickers
  const pondMat = new THREE.MeshBasicMaterial({ color: 0xff7a1e }), pond = new THREE.Mesh(new THREE.CircleGeometry(CONE.floorR + 0.6, 20), pondMat);
  pond.rotation.x = -Math.PI / 2; pond.position.set(0, CONE.floorH + 0.12, 0); cone.add(pond); keep(pond.geometry, pondMat);

  // ------------------------------------------------------------ ash plume (GPU, no per-frame CPU work)
  const NA = TOUCH ? 1400 : 4500, LIFE = 70, TAU = 13, TD = 7;
  const plumeU = {
    uTime: { value: 0 }, uT0: { value: 1e9 }, uT1: { value: 1e9 }, uScale: { value: 600 }, uHt: { value: PLUME_H },
    uWind: { value: new THREE.Vector2(3, 0) }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uLight: { value: 1 },
    uBolt: { value: new THREE.Vector3() }, uFlash: { value: 0 }, uGlow: { value: 0 },
  };
  const plume = (() => {
    const s1 = new Float32Array(NA * 4), s2 = new Float32Array(NA * 4);
    for (let i = 0; i < NA; i++) {
      s1.set([Math.random(), Math.random(), Math.random() * 6.2832, Math.random()], i * 4);
      s2.set([Math.random(), 0.25 + 0.7 * Math.random(), 1.5 + 5 * Math.random() ** 2, Math.random()], i * 4);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(NA * 3), 3));
    geo.setAttribute("s1", new THREE.BufferAttribute(s1, 4)); geo.setAttribute("s2", new THREE.BufferAttribute(s2, 4));
    const mat = new THREE.ShaderMaterial({
      uniforms: plumeU, transparent: true, depthWrite: false,
      vertexShader: `
        attribute vec4 s1, s2;   // s1: birth phase, kind, angle, rand · s2: radial, release height, settling m/s, size
        uniform float uTime, uT0, uT1, uScale, uHt, uLight, uFlash, uGlow;
        uniform vec2 uWind; uniform vec3 uSun, uBolt;
        varying float vA; varying vec3 vCol;
        const float LIFE = ${LIFE.toFixed(1)}, TAU = ${TAU.toFixed(1)}, TD = ${TD.toFixed(1)};
        // horizontal drift of a parcel that takes TD s to pick up the wind speed
        float drift(float a) { return a - TD * (1.0 - exp(-a / TD)); }
        void main() {
          float k = floor(uTime / LIFE - s1.x), born = (k + s1.x) * LIFE, a = uTime - born;
          vA = 0.0; gl_PointSize = 0.0; gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          if (born < uT0 || born > uT1) return;
          bool fall = s1.y > 0.7;
          float Ht = uHt * (0.86 + 0.2 * s1.w);
          // buoyant rise, decelerating: ~120 m/s at the vent, the top in about a minute
          // rise: z = Ht (1 - e^(-a/TAU))^1.5: slow off the vent (a dense dark jet), then fast, then levelling off
          float hr = Ht * s2.y, ar = -TAU * log(1.0 - pow(s2.y, 1.0 / 1.5));   // fallout: release height and time
          float z = Ht * pow(1.0 - exp(-a / TAU), 1.5), settle = 0.0;
          if (fall && a > ar) { settle = a - ar; z = hr - s2.z * settle; }
          // wind grows with height (x1 at the ground, x3 at the top), column radius ~0.13 z (entrainment)
          float zz = fall && a > ar ? hr : z;
          vec2 W = uWind * (1.0 + 2.0 * clamp(zz / uHt, 0.0, 1.0));
          vec2 d = W * drift(a);
          float b = 3.5 + 0.15 * min(z, Ht);                          // the vent is ~7 m across
          float th = s1.z + 0.22 * a * (s1.w - 0.5);
          float r = b * sqrt(s2.x);
          // umbrella: past 85 % of the top the cloud spreads sideways as a gravity current
          float au = -TAU * log(1.0 - pow(0.85, 1.0 / 1.5)), um = max(0.0, a - au);
          float ru = fall ? 0.0 : 34.0 * pow(um, 0.8) * (0.35 + 0.65 * s2.x);
          vec3 off = vec3(cos(th) * (r + ru), b * 0.35 * (s2.w - 0.5) + (ru > 0.0 ? 18.0 * sin(th * 3.0 + s1.w * 9.0) : 0.0), sin(th) * (r + ru));
          vec3 p = vec3(d.x, z, d.y) + off;
          vec4 wp = modelMatrix * vec4(p, 1.0);
          // colour: dark at the base, paler higher up; lit on the sun side; orange from the vent below; lightning
          float hz = clamp(z / uHt, 0.0, 1.0);
          vec3 c = mix(vec3(0.17, 0.155, 0.145), vec3(0.56, 0.53, 0.5), hz * 0.75 + 0.25 * s1.w);
          vec3 n = normalize(vec3(cos(th), 0.5 + 0.5 * hz, sin(th)));
          c *= (0.5 + 0.65 * max(dot(n, uSun), 0.0)) * uLight;
          if (settle == 0.0) c += vec3(1.0, 0.36, 0.08) * uGlow * max(0.15, 1.15 - uLight) * exp(-z / 70.0) * (1.0 - 0.5 * s2.x);   // lit by the fountain (not the ash falling back)
          c += vec3(0.72, 0.72, 1.0) * uFlash * exp(-distance(wp.xyz, uBolt) / 230.0);
          vCol = c;
          float alpha = (fall && settle > 0.0 ? 0.2 * clamp(z / 60.0, 0.0, 1.0) : 0.5 - 0.22 * s2.x) * smoothstep(0.0, 1.2, a) * (1.0 - smoothstep(LIFE * 0.72, LIFE, a));
          alpha *= 1.0 - smoothstep(900.0, 2400.0, ru);
          vA = z > 0.0 ? alpha : 0.0;
          float size = (fall && settle > 0.0 ? 6.0 : b * 1.15 + 2.5 + ru * 0.22) * (0.7 + 0.6 * s2.w);
          vec4 mv = viewMatrix * wp;
          gl_Position = projectionMatrix * mv;
          gl_PointSize = vA > 0.0 ? clamp(size * uScale / -mv.z, 1.0, ${TOUCH ? 160 : 320}.0) : 0.0;
        }`,
      fragmentShader: `
        varying float vA; varying vec3 vCol;
        void main() {
          vec2 q = gl_PointCoord - 0.5; float d = dot(q, q);
          if (d > 0.25 || vA <= 0.0) discard;
          // each sprite is a puff: a sphere lit from above, so the column reads as cauliflower billows
          vec3 n = vec3(q.x * 2.0, -q.y * 2.0, sqrt(max(0.0, 1.0 - 4.0 * d)));
          float sh = 0.62 + 0.5 * clamp(dot(n, normalize(vec3(-0.25, 0.75, 0.6))), 0.0, 1.0);
          gl_FragColor = vec4(vCol * sh, vA * smoothstep(0.25, 0.12, d));
          #include <colorspace_fragment>
        }`,
    });
    const pts = new THREE.Points(geo, mat); pts.position.set(vx, vy + CONE.floorH, vz); pts.frustumCulled = false; pts.renderOrder = 9; pts.visible = false;
    scene.add(pts); keep(geo, mat);
    return pts;
  })();

  // ------------------------------------------------------------ incandescent pyroclasts from the crater (additive)
  const NPY = TOUCH ? 200 : 520, PLIFE = 7;
  const pyU = { uTime: { value: 0 }, uT0: { value: 1e9 }, uT1: { value: 1e9 }, uScale: { value: 600 } };
  const pyro = (() => {
    const s = new Float32Array(NPY * 4);
    for (let i = 0; i < NPY; i++) s.set([Math.random(), 12 + 26 * Math.random() ** 1.5, Math.random() * 6.2832, Math.random()], i * 4);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(NPY * 3), 3)); geo.setAttribute("s", new THREE.BufferAttribute(s, 4));
    const mat = new THREE.ShaderMaterial({
      uniforms: pyU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute vec4 s;        // phase, speed m/s, azimuth, rand
        uniform float uTime, uT0, uT1, uScale;
        varying float vA; varying vec3 vCol;
        const float LIFE = ${PLIFE.toFixed(1)};
        float coneH(float r) {
          if (r <= ${CONE.rimR.toFixed(1)}) return ${(CONE.floorH - 0.3).toFixed(1)};
          return r >= ${CONE.baseR.toFixed(1)} ? ${(-CONE.floorH).toFixed(1)} : ${CONE.rimH.toFixed(1)} * pow((${CONE.baseR.toFixed(1)} - r) / ${(CONE.baseR - CONE.rimR).toFixed(1)}, 1.25) - ${CONE.floorH.toFixed(1)};
        }
        void main() {
          float k = floor(uTime / LIFE - s.x), born = (k + s.x) * LIFE, t = uTime - born;
          vA = 0.0; gl_PointSize = 0.0; gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          if (born < uT0 || born > uT1) return;
          // bursts: particles leave in pulses of ~1.5 s (strombolian explosions), more or less vertical
          float el = 1.5708 - 0.3 * fract(s.w * 7.7) * fract(s.w * 3.3);
          vec3 v = s.y * vec3(cos(el) * cos(s.z), sin(el), cos(el) * sin(s.z));
          vec3 p = vec3(0.0, 0.0, 0.0) + v * t + vec3(0.0, -4.905 * t * t, 0.0);
          if (p.y < coneH(length(p.xz)) && t > 0.2) return;
          float cool = clamp(t / 3.5, 0.0, 1.0);
          vCol = mix(vec3(1.0, 0.85, 0.4), vec3(0.9, 0.22, 0.04), cool);
          vA = (1.0 - 0.6 * cool) * step(0.35, fract(born * 0.7 + s.w * 0.3));
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = vA > 0.0 ? clamp((0.35 + 0.6 * fract(s.w * 3.1)) * uScale / -mv.z, 1.5, 14.0) : 0.0;
        }`,
      fragmentShader: `
        varying float vA; varying vec3 vCol;
        void main() {
          vec2 q = gl_PointCoord - 0.5; float d = dot(q, q);
          if (d > 0.25 || vA <= 0.0) discard;
          gl_FragColor = vec4(vCol * vA * (1.0 - 3.0 * d), 1.0);
        }`,
    });
    const pts = new THREE.Points(geo, mat); pts.position.set(vx, vy + CONE.floorH, vz); pts.frustumCulled = false; pts.renderOrder = 9; pts.visible = false;
    scene.add(pts); keep(geo, mat);
    return pts;
  })();

  // ------------------------------------------------------------ lightning
  const boltGeo = new LineSegmentsGeometry(), glowGeo = new LineSegmentsGeometry();
  const boltMat = new LineMaterial({ color: 0xffffff, linewidth: 2.6, transparent: true, depthWrite: false });
  const glowMat = new LineMaterial({ color: 0xb9a8ff, linewidth: 9, transparent: true, opacity: 0.35, depthWrite: false });
  const bolt = new LineSegments2(boltGeo, boltMat), glow = new LineSegments2(glowGeo, glowMat);
  for (const o of [glow, bolt]) { o.frustumCulled = false; o.visible = false; o.renderOrder = 10; scene.add(o); }
  keep(boltGeo, boltMat); keep(glowGeo, glowMat);
  let strike = null, boltT = 3;
  const windNow = () => plumeU.uWind.value;
  function axisAt(z) {                    // where the plume's axis is at height z (same formula as the shader)
    const Ht = PLUME_H, a = -TAU * Math.log(1 - Math.min(0.97, z / Ht) ** (1 / 1.5)), W = windNow(), f = (1 + 2 * Math.min(1, z / Ht)) * (a - TD * (1 - Math.exp(-a / TD)));
    return [vx + W.x * f, vy + CONE.floorH + z, vz + W.y * f];
  }
  function makeBolt(now, hold = false) {
    const vent = Math.random() < 0.45;   // vent discharges: small and frequent, right above the crater
    const z0 = vent ? rnd(25, 140) : rnd(200, Math.min(900, (now - plumeU.uT0.value * 1000) / 1000 * 60 + 200));
    const [ax, ay, az] = axisAt(z0), b0 = 3.5 + 0.15 * z0;
    const segs = [];
    function walk(x, y, z, n, len, down) {
      let dx = rnd(-1, 1), dy = -down, dz = rnd(-1, 1);
      for (let i = 0; i < n; i++) {
        dx += rnd(-0.9, 0.9); dy += rnd(-0.6, 0.6) - down * 0.25; dz += rnd(-0.9, 0.9);
        const L = Math.hypot(dx, dy, dz) || 1; dx /= L; dy /= L; dz /= L;
        const s = len * rnd(0.5, 1.2), x2 = x + dx * s, y2 = Math.max(vy + 1, y + dy * s), z2 = z + dz * s;
        segs.push(x, y, z, x2, y2, z2); x = x2; y = y2; z = z2;
        if (n > 6 && Math.random() < 0.12) walk(x, y, z, (n / 3) | 0, len * 0.7, down * 0.6);
      }
    }
    walk(ax + rnd(-b0, b0) * 0.5, ay, az + rnd(-b0, b0) * 0.5, vent ? 7 + (Math.random() * 6 | 0) : 12 + (Math.random() * 10 | 0), vent ? rnd(4, 9) : rnd(18, 40), vent ? 0.3 : 0.5);
    boltGeo.setPositions(segs); glowGeo.setPositions(segs);
    const cv = G.canvas(); boltMat.resolution.set(cv.width, cv.height); glowMat.resolution.set(cv.width, cv.height);
    plumeU.uBolt.value.set(ax - vx, ay - vy - CONE.floorH, az - vz).add(plume.position);
    strike = { t: 0, life: rnd(0.3, 0.5), hold }; if (hold) boltT = 1e9;
    // thunder: a crack then a long rumble, delayed by the distance
    const d = Math.hypot(ax - pl.x, ay - pl.y, az - pl.z), at = d / 343, v = clamp(150 / d, 0.05, 1), pan = G.panOf(ax, az);
    G.noise(0.35, 3200, 900, 0.8, 0.3 * v * v, "bandpass", pan, at);
    G.noise(rnd(2.5, 4), 260, 45, 0.7, 0.5 * Math.sqrt(v), "lowpass", pan, at + 0.05);
  }
  function stepBolt(dt) {
    if (!strike) { plumeU.uFlash.value = 0; return; }
    if (!strike.hold) strike.t += dt; const t = strike.t, L = strike.life;
    const on = t < 0.07 || (t > 0.11 && t < 0.2) || (t > 0.24 && t < L);
    const f = on ? (t < 0.24 ? 1 : 1 - (t - 0.24) / (L - 0.24)) : 0;
    bolt.visible = glow.visible = f > 0.02; boltMat.opacity = f; glowMat.opacity = 0.35 * f;
    plumeU.uFlash.value = 1.6 * f;
    if (t > L) { strike = null; bolt.visible = glow.visible = false; plumeU.uFlash.value = 0; }
  }

  // ------------------------------------------------------------ volcanic bombs (a few, near the cone; they hurt)
  const NB = 24, bombs = [];
  const bombMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const bombMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.45, 0), bombMat, NB);
  bombMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(NB * 3).fill(1), 3);
  bombMesh.count = 0; bombMesh.frustumCulled = false; scene.add(bombMesh); keep(bombMesh.geometry, bombMat);
  function launchBomb(aimYou) {
    if (bombs.length >= NB) return;
    let tx, tz;
    const dYou = Math.hypot(pl.x - vx, pl.z - vz);
    if (aimYou && dYou < 70) { tx = pl.x + rnd(-5, 5); tz = pl.z + rnd(-5, 5); }
    else { const a = rnd(0, 6.2832), r = rnd(CONE.baseR - 4, 62) * Math.sqrt(Math.random()) + 4; tx = vx + Math.cos(a) * r; tz = vz + Math.sin(a) * r; }
    const T = rnd(4.5, 6.5), y0 = vy + CONE.floorH + 1, ty = G.surfaceAt(tx, tz);
    bombs.push({ x: vx, y: y0, z: vz, vx: (tx - vx) / T, vz: (tz - vz) / T, vy: (ty - y0 + 4.905 * T * T) / T, t: 0, spin: rnd(0, 6) });
  }
  const M4 = new THREE.Matrix4(), Q4 = new THREE.Quaternion(), V4 = new THREE.Vector3(), S4 = new THREE.Vector3(1, 1, 1), E4 = new THREE.Euler(), C4 = new THREE.Color();
  function stepBombs(dt) {
    for (let i = bombs.length - 1; i >= 0; i--) {
      const b = bombs[i]; b.t += dt; b.vy -= 9.81 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      if (b.t % 0.05 < dt) G.emit(b.x, b.y, b.z, 0, 0.3, 0, b.t < 2 ? 0xff9a3a : 0x5a5450, 0.7, -0.4, false);   // trail of gas
      const g = G.surfaceAt(b.x, b.z);
      if (b.vy < 0 && b.y < g + 0.3) {
        bombs.splice(i, 1);
        for (let k = 0; k < 18; k++) { const [a, c, e] = G.sph(); G.emit(b.x, g + 0.3, b.z, a * 5, Math.abs(c) * 6, e * 5, k % 3 ? 0x3a3330 : 0xff7a2a, rnd(0.6, 1.4)); }
        const d = Math.hypot(b.x - pl.x, b.z - pl.z);
        G.noise(0.4, 300, 60, 1, 0.5 * clamp(25 / Math.max(1, d), 0.05, 1), "lowpass", G.panOf(b.x, b.z));
        if (d < 2.6 && G.mode() === "play") { G.hurt(18); G.banner("BOMBE VOLCANIQUE!", "ELOIGNEZ-VOUS DU CONE", 1600); }
        else if (d < 6) pl.shake = Math.max(pl.shake, 0.3);
      }
    }
    bombs.forEach((b, i) => {
      E4.set(b.t * b.spin, b.t * 1.3, 0); Q4.setFromEuler(E4); M4.compose(V4.set(b.x, b.y, b.z), Q4, S4); bombMesh.setMatrixAt(i, M4);
      C4.set(0xffb040).lerp(C4.clone().set(0x5a1e0e), clamp(b.t / 5, 0, 1)); bombMesh.setColorAt(i, C4);
    });
    bombMesh.count = bombs.length; bombMesh.instanceMatrix.needsUpdate = true; if (bombMesh.instanceColor) bombMesh.instanceColor.needsUpdate = true;
  }

  // ------------------------------------------------------------ lava flows
  const flows = [];
  const lavaU = { uTime: { value: 0 }, uSun: plumeU.uSun, uLight: { value: 1 } };
  function trace(a0) {                    // a path from the foot of the cone: down the (smoothed) slope with inertia, round buildings
    let x = vx + Math.cos(a0) * (CONE.baseR + 1), z = vz + Math.sin(a0) * (CONE.baseR + 1), dx = Math.cos(a0), dz = Math.sin(a0);
    const pts = [[x, z]], seen = new Map();
    const ok = (px, pz) => G.free(px, pz) && Math.hypot(px - vx, pz - vz) > CONE.baseR + 0.5;
    const key = (px, pz) => (Math.round(px / 2) * 4096 + Math.round(pz / 2));
    if (!ok(x, z)) return pts;
    for (let i = 0; i < LAVA.maxLen; i++) {
      // slope over ±8 m: the street's fall, not the kerbs
      const gx = (G.groundAt(x + 8, z) - G.groundAt(x - 8, z)) / 16, gz = (G.groundAt(x, z + 8) - G.groundAt(x, z - 8)) / 16;
      // near the cone the flow is pushed out by the lava behind it (the park is a slight hollow: it would pond round the cone)
      const rr = Math.hypot(x - vx, z - vz), push = 1.6 * Math.exp(-(rr - CONE.baseR) / 25);
      let wx = dx - gx * 30 + (x - vx) / rr * push, wz = dz - gz * 30 + (z - vz) / rr * push; const L = Math.hypot(wx, wz) || 1; wx /= L; wz /= L;
      let best = null;
      for (const t of [0, 0.25, -0.25, 0.5, -0.5, 0.8, -0.8, 1.1, -1.1, 1.45, -1.45, 1.8, -1.8]) {
        const cx = wx * Math.cos(t) - wz * Math.sin(t), cz = wx * Math.sin(t) + wz * Math.cos(t);
        if (!ok(x + cx * 3, z + cz * 3) || !ok(x + cx, z + cz) || !ok(x + cx * 2 - cz * 1.2, z + cz * 2 + cx * 1.2) || !ok(x + cx * 2 + cz * 1.2, z + cz * 2 - cx * 1.2)) continue;
        const k = key(x + cx * 2, z + cz * 2); if (seen.has(k) && i - seen.get(k) > 4) continue;   // never back over itself
        // of two equal turns, the one going down
        if (best && Math.abs(t) === Math.abs(best.t) && G.groundAt(x + cx * 4, z + cz * 4) < G.groundAt(x + best.cx * 4, z + best.cz * 4)) best = { t, cx, cz };
        if (!best) best = { t, cx, cz };
        else if (Math.abs(t) > Math.abs(best.t)) break;
      }
      if (!best) break;
      dx = dx * 0.55 + best.cx * 0.45; dz = dz * 0.55 + best.cz * 0.45; const D = Math.hypot(dx, dz); dx /= D; dz /= D;
      x += dx; z += dz; pts.push([x, z]); seen.set(key(x, z), i);
    }
    return pts;
  }
  function buildFlow(path) {
    // widths: grows from the bocca, squeezed between walls
    const n = path.length, P = path.map(([x, z], i) => {
      const [x2, z2] = path[Math.min(n - 1, i + 1)], [x1, z1] = path[Math.max(0, i - 1)];
      let tx = x2 - x1, tz = z2 - z1; const L = Math.hypot(tx, tz) || 1; tx /= L; tz /= L;
      const nx = -tz, nz = tx, wMax = 2.6 + 3.6 * Math.min(1, i / 22);
      let l = 0, r = 0; while (l < wMax / 2 && G.free(x + nx * (l + 0.5), z + nz * (l + 0.5))) l += 0.5;
      while (r < wMax / 2 && G.free(x - nx * (r + 0.5), z - nz * (r + 0.5))) r += 0.5;
      return { x, z, nx, nz, w: Math.max(1.6, Math.min(l, r) * 2 + 0.4), s: i };
    });
    for (let k = 0; k < 3; k++) for (let i = 1; i < n - 1; i++) P[i].w = (P[i - 1].w + 2 * P[i].w + P[i + 1].w) / 4;
    const NU = 9, pos = [], ctr = [], lv = [], idx = [];
    for (const p of P) for (let j = 0; j < NU; j++) {
      const u = j / (NU - 1) * 2 - 1, x = p.x + p.nx * u * p.w / 2, z = p.z + p.nz * u * p.w / 2;
      pos.push(x, G.groundAt(x, z), z); ctr.push(p.x, p.z); lv.push(p.s, u, p.w);
    }
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < NU - 1; j++) { const a = i * NU + j, b = a + 1, c = a + NU, d = c + 1; idx.push(a, c, b, b, c, d); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute("ctr", new THREE.Float32BufferAttribute(ctr, 2));
    geo.setAttribute("lv", new THREE.Float32BufferAttribute(lv, 3)); geo.setIndex(idx);
    const U = { ...lavaU, uFront: { value: 0 }, uHot: { value: 1 }, uSeed: { value: rnd(0, 50) } };
    const mat = new THREE.ShaderMaterial({
      uniforms: U,
      vertexShader: `
        attribute vec2 ctr; attribute vec3 lv;   // centre of the cross-section; along (m), across (-1..1), width
        uniform float uFront;
        varying vec3 vW; varying vec2 vL; varying float vBehind;
        void main() {
          float behind = uFront - lv.x;
          float k = clamp(behind / 1.2, 0.0, 1.0);                     // the front: a steep rubble face, a little narrower
          vec3 p = position;
          p.xz = ctr + (p.xz - ctr) * (0.55 + 0.45 * sqrt(k));
          p.y += ${LAVA.th.toFixed(2)} * (1.0 - pow(abs(lv.y), 6.0)) * sqrt(k) * (0.8 + 0.2 * sin(lv.x * 0.7 + lv.y * 2.0)) + 0.06;
          vec4 wp = modelMatrix * vec4(p, 1.0);
          vW = wp.xyz; vL = lv.xy; vBehind = behind;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }`,
      fragmentShader: `
        uniform float uTime, uHot, uSeed, uLight; uniform vec3 uSun;
        varying vec3 vW; varying vec2 vL; varying float vBehind;
        float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        // cell edges (cracks between crust plates)
        float cracks(vec2 p) { vec2 i = floor(p), f = fract(p); float d1 = 9.0, d2 = 9.0;
          for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), o = vec2(h(i + g), h(i + g + 7.3));
            float d = length(g + o - f); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
          return d2 - d1; }
        void main() {
          if (vBehind < 0.0) discard;
          vec3 n = normalize(cross(dFdx(vW), dFdy(vW)));
          if (n.y < 0.0) n = -n;
          float lit = 0.45 + 0.7 * max(dot(n, uSun), 0.0);
          // the crust rides on the flowing core: plates drift along the flow, slower at the edges
          vec2 q = vW.xz * 0.32 + vec2(uSeed);
          float e = cracks(q + vec2(0.0, -uTime * 0.25 * (1.0 - abs(vL.y))));
          float crack = (1.0 - smoothstep(0.015, 0.07, e)) * (1.0 - smoothstep(0.04, 0.12, fwidth(e)));   // fade where they'd alias
          float rough = vn(vW.xz * 3.1) * 0.5 + vn(vW.xz * 7.3) * 0.25;
          vec3 crust = mix(vec3(0.05, 0.048, 0.047), vec3(0.15, 0.14, 0.135), rough) * lit * uLight;
          float frontGlow = exp(-vBehind / 6.0) * (0.6 + 0.4 * vn(vW.xz * 1.7 + vec2(0.0, uTime * 0.3)));   // the advancing front is incandescent
          float core = (1.0 - abs(vL.y)) * 0.1 * (0.6 + 0.4 * sin(vW.x * 0.5 + vW.z * 0.4 + uTime * 1.5));
          float g = uHot * clamp(crack * (0.8 + 0.2 * sin(uTime * 2.0 + uSeed)) * (0.5 + 0.5 * exp(-vBehind / 40.0)) + frontGlow * 0.9 + core * exp(-vBehind / 60.0), 0.0, 1.2);
          vec3 hot = mix(vec3(0.75, 0.12, 0.02), vec3(1.0, 0.78, 0.3), clamp(g * g, 0.0, 1.0));
          gl_FragColor = vec4(mix(crust, hot, clamp(g, 0.0, 1.0)), 1.0);
          #include <colorspace_fragment>
        }`,
    });
    const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.receiveShadow = true; scene.add(mesh);
    return { P, mesh, geo, mat, U, front: 0, len: n - 1, hot: 1, burnt: 0, puffT: 0 };
  }
  function openFlows() {
    // try a ring of boccas round the foot of the cone and keep the two longest paths, well apart
    const cand = [];
    for (let k = 0; k < 24; k++) { const a = k / 24 * 2 * Math.PI + rnd(-0.05, 0.05); cand.push({ a, p: trace(a) }); }
    // the lava takes the ways that lead furthest from the cone
    for (const c of cand) { const [ex, ez] = c.p.at(-1); c.score = Math.hypot(ex - vx, ez - vz) + 0.3 * c.p.length; }
    cand.sort((p, q) => q.score - p.score);
    const pick = [];
    for (const c of cand) if (c.p.length > 25 && pick.every(p => Math.abs(Math.atan2(Math.sin(p.a - c.a), Math.cos(p.a - c.a))) > 1.2)) { pick.push(c); if (pick.length === 2) break; }
    while (flows.length + pick.length > 6) { const f = flows.shift(); scene.remove(f.mesh); f.geo.dispose(); f.mat.dispose(); }   // the oldest cold ones go
    for (const c of pick) flows.push(buildFlow(c.p));
  }
  function stepFlows(dt, running) {
    for (const f of flows) {
      if (running && f.hot > 0.5 && f.front < f.len) f.front = Math.min(f.len, f.front + LAVA.v0 * Math.exp(-f.front / LAVA.slow) * dt + 0.25 * dt);
      if (!running) f.hot = Math.max(0, f.hot - dt / 45);        // the eruption is over: crust closes, glow fades
      f.U.uFront.value = f.front + 0.01; f.U.uHot.value = f.hot;
      // the front steams and smokes
      if (f.hot > 0.3 && f.front > 1 && (f.puffT -= dt) <= 0 && Math.hypot(f.P[f.front | 0].x - pl.x, f.P[f.front | 0].z - pl.z) < 160) {
        f.puffT = 0.12; const p = f.P[Math.floor(f.front)];
        G.emit(p.x + rnd(-1, 1), G.groundAt(p.x, p.z) + 1, p.z + rnd(-1, 1), rnd(-0.3, 0.3), rnd(0.8, 1.6), rnd(-0.3, 0.3), Math.random() < 0.5 ? 0xd8d2c8 : 0x6a625a, rnd(1.5, 2.5), -0.2, false);
      }
    }
  }
  // is (x, z) on hot lava? returns the push-out direction, or null
  function onLava(x, z, pad = 0) {
    for (const f of flows) {
      if (f.hot < 0.25) continue;
      const n = Math.floor(f.front);
      for (let i = 0; i <= n; i += 1) {
        const p = f.P[i], dx = x - p.x, dz = z - p.z;
        if (Math.abs(dx) > 6 || Math.abs(dz) > 6) continue;
        const across = dx * p.nx + dz * p.nz, along = dx * -p.nz + dz * p.nx;
        if (Math.abs(across) < p.w / 2 + pad && Math.abs(along) < 0.7) return [Math.sign(across || 1) * p.nx, Math.sign(across || 1) * p.nz];
      }
    }
    return null;
  }
  // trees the flows have reached burn (taken away), once a second
  let burnT = 0;
  function burnTrees() {
    const segs = [];
    for (const f of flows) { const n = Math.floor(f.front); if (n > f.burnt) { for (let i = f.burnt; i <= n; i += 2) segs.push(f.P[i]); f.burnt = n; } }
    if (!segs.length) return;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const p of segs) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
    const n = G.cutTrees((x, z, r) => x > x0 - 8 && x < x1 + 8 && z > z0 - 8 && z < z1 + 8 && segs.some(p => Math.hypot(x - p.x, z - p.z) < p.w / 2 + 1.2));
    if (n) for (const p of segs.slice(-3)) for (let k = 0; k < 6; k++) G.emit(p.x + rnd(-2, 2), G.groundAt(p.x, p.z) + rnd(2, 8), p.z + rnd(-2, 2), rnd(-1, 1), rnd(1, 3), rnd(-1, 1), k % 2 ? 0xff8a2a : 0x2a2420, rnd(1, 2), 1, false);
  }

  // ------------------------------------------------------------ walk grid: the cone is solid
  let stamped = null;
  function stamp(on) {
    if (on && !stamped) {
      stamped = [];
      const R = CONE.baseR;
      for (let z = Math.floor(vz - R); z <= Math.ceil(vz + R); z++) for (let x = Math.floor(vx - R); x <= Math.ceil(vx + R); x++) {
        const r = Math.hypot(x + 0.5 - vx, z + 0.5 - vz); if (r > R - 0.5) continue;
        const was = G.getCell(x, z); if (was === 255) continue;
        const h = clamp(Math.round(coneH(r) + CONE.sink + 0.5), 1, 180);
        if (was >= 1 && was <= 180 && was >= h) continue;
        stamped.push([x, z, was]); G.setCell(x, z, h);
      }
    } else if (!on && stamped) { for (const [x, z, was] of stamped) G.setCell(x, z, was); stamped = null; }
  }

  // ------------------------------------------------------------ sound: the roar of the vent
  let roar = null;
  function roarOn(on) {
    const A = G.audioIO(); if (!A) return;
    const { ac, master } = A;
    if (on && !roar) {
      const buf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = buf.getChannelData(0);
      let b = 0; for (let i = 0; i < d.length; i++) { b = 0.97 * b + 0.03 * (Math.random() * 2 - 1); d[i] = b * 6; }   // brown-ish noise
      const s = ac.createBufferSource(); s.buffer = buf; s.loop = true;
      const lp = ac.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 160; lp.Q.value = 0.8;
      const g = ac.createGain(); g.gain.value = 0; const pn = ac.createStereoPanner();
      s.connect(lp).connect(g).connect(pn).connect(master); s.start();
      roar = { s, g, pn, lp };
    } else if (!on && roar) { const r = roar; roar = null; r.g.gain.setTargetAtTime(0, ac.currentTime, 0.6); setTimeout(() => { try { r.s.stop(); } catch (e) {} }, 3000); }
  }
  function roarLevel(v, bright = 0) {
    if (!roar) return; const A = G.audioIO(); if (!A) return;
    roar.g.gain.setTargetAtTime(v, A.ac.currentTime, 0.15); roar.lp.frequency.setTargetAtTime(140 + 400 * bright, A.ac.currentTime, 0.2);
    roar.pn.pan.value = G.panOf(vx, vz);
  }
  function boom(big = 1) {
    const d = Math.hypot(vx - pl.x, vz - pl.z), v = clamp(90 / Math.max(10, d), 0.05, 1), at = d / 343, pan = G.panOf(vx, vz);
    G.noise(1.6 * big, 180, 30, 0.7, 0.7 * v * big, "lowpass", pan, at);
    G.tone(48, 1.2 * big, 0.4 * v * big, "sine", at, pan, 26);
    setTimeout(() => { if (state.on) pl.shake = Math.max(pl.shake, 0.45 * v * big); }, at * 1000);
  }

  // ------------------------------------------------------------ the eruption
  const state = { on: false, grown: false, cine: null, away: true, greeted: false, ashT: 0, ashSaid: 0, boomT: 4, bombT: 3, t0: 0 };
  function startEruption(now) {
    state.on = true; state.t0 = now;
    plumeU.uT0.value = now / 1000; plumeU.uT1.value = 1e9; plume.visible = true;
    pyU.uT0.value = now / 1000; pyU.uT1.value = 1e9; pyro.visible = true;
    openFlows(); boltT = 1.2; state.boomT = 2; state.bombT = 2;
    boom(1.6);
  }
  function stopEruption(now) {
    state.on = false;
    plumeU.uT1.value = now / 1000; pyU.uT1.value = now / 1000;
    roarOn(false);
    G.banner("FIN DE L'ERUPTION", "LES COULEES REFROIDISSENT", 2400, "rocket");
  }
  function grow(k) {                     // 0..1: the cone pushes up out of the park
    cone.visible = k > 0;
    const e = k < 1 ? 1 - (1 - k) ** 2 : 1;
    cone.scale.set(0.55 + 0.45 * e, Math.max(0.001, e), 0.55 + 0.45 * e);
  }
  function pull() {                      // the switch: on (with the cinematic) or off
    swRoot.userData.lever.rotation.x = state.on ? 0.7 : -0.7;
    G.tone(900, 0.05, 0.25, "square"); G.noise(0.08, 2000, 800, 1, 0.3);
    if (state.on) { stopEruption(performance.now()); return; }
    const full = !state.grown, cam0 = { p: camera.position.clone(), q: camera.quaternion.clone() };
    // a vantage point: back from the vent towards the switch, a bit to the side and up
    // a vantage point: round the vent towards the switch side, 70 m out, high enough over the roofs near it
    // (a clear line of sight to the foot of the cone, as low as possible, as close to the switch's side as possible)
    const a0 = Math.atan2(sw.z - vz, sw.x - vx);
    const blocked = (x, y, z) => {
      const L0 = Math.hypot(vx - x, vz - z), ux = (vx - x) / L0, uz = (vz - z) / L0;
      for (const side of [0, -12, 12]) {             // the middle of the cone and both flanks
        const gx = vx - uz * side, gz = vz + ux * side, tx = gx - x, ty = vy + 3 - y, tz = gz - z, L = Math.hypot(tx, tz);
        for (let d = 3; d < L - CONE.baseR + 4; d += 1) {
          const f = d / L, px = x + tx * f, pz = z + tz * f, c = G.getCell(Math.round(px), Math.round(pz));
          if (c >= 1 && c <= 180 && y + ty * f < G.groundAt(px, pz) + c + 1) return true;
        }
      }
      return false;
    };
    let P = null, bestS = -1e9;
    for (let k = -10; k <= 10; k++) for (const R of [52, 66, 84]) {
      const a = a0 + k * 0.28, x = vx + Math.cos(a) * R, z = vz + Math.sin(a) * R;
      let roof = 0;
      for (let j = 0; j < 12; j++) { const c = G.getCell(Math.round(x + Math.cos(j) * 5), Math.round(z + Math.sin(j) * 5)); if (c >= 1 && c <= 180) roof = Math.max(roof, c); }
      for (let y = Math.max(vy + 24, G.groundAt(x, z) + roof + 6); y < vy + 90; y += 6) {
        if (blocked(x, y, z)) continue;
        const s = -Math.abs(k) * 3 - (y - vy) - (R - 52) * 0.4;
        if (s > bestS) { bestS = s; P = new THREE.Vector3(x, y, z); }
        break;
      }
    }
    P ??= new THREE.Vector3(vx + Math.cos(a0) * 80, vy + 70, vz + Math.sin(a0) * 80);
    state.cine = { t: 0, now0: performance.now(), T: full ? CINE.full : CINE.short, full, cam0, P, started: false, cut: false, bolt1: false, grownAt: 0 };
    G.startCine();
    letterbox(true);
    roarOn(true);
    if (full) G.banner("", "...", 1200);
  }

  // letterbox bars for the cinematic
  const bars = document.createElement("div");
  bars.innerHTML = `<div style="position:absolute;left:0;right:0;top:0;height:0;background:#000;transition:height .5s"></div><div style="position:absolute;left:0;right:0;bottom:0;height:0;background:#000;transition:height .5s"></div>`;
  Object.assign(bars.style, { position: "absolute", inset: "0", pointerEvents: "none", zIndex: "3" });
  G.layer.appendChild(bars);
  function letterbox(on) { for (const b of bars.children) b.style.height = on ? "11%" : "0"; }

  const tmpQ = new THREE.Quaternion(), tmpM = new THREE.Matrix4(), tmpV = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  function cineTick(dt, now) {
    const c = state.cine; if (!c) return;
    c.t = c.fixed ?? (performance.now() - c.now0) / 1000; const t = c.t, full = c.full;      // wall-clock, so slow frames don't stretch it
    // timeline (full): shaking 0-3 s, the cone 2.8-8 s, the eruption at 7.6 s; short: the blast at 1.2 s
    const tGrow0 = 2.8, tGrow1 = 8, tErupt = full ? 7.6 : 1.2;
    const shake = full ? clamp(t / 3, 0, 1) * (t < tErupt ? 1 : 0.6) : clamp(t, 0, 1) * 0.7;
    roarLevel(0.12 + 0.35 * shake, t > tErupt ? 1 : 0.2);
    if (full) {
      if (t > 0.6 && t < tGrow1 && Math.random() < dt * 30) {     // dust and steam out of the cracking lawn
        const a = rnd(0, 6.2832), r = rnd(0, CONE.baseR * clamp((t - 0.6) / 2.5, 0.2, 1));
        G.emit(vx + Math.cos(a) * r, G.groundAt(vx, vz) + 0.3, vz + Math.sin(a) * r, rnd(-0.5, 0.5), rnd(1.5, 4), rnd(-0.5, 0.5), Math.random() < 0.6 ? 0xd8d2c8 : 0x8a7a60, rnd(1.2, 2.4), -0.3, false);
      }
      if (t > tGrow0 - 0.3 && !c.cut) {                         // the lawn gives way: the trees on it go
        c.cut = true; stamp(true); G.cutTrees((x, z) => Math.hypot(x - vx, z - vz) < CONE.baseR + 1);
        for (const en of [...G.enemies()]) if (Math.hypot(en.x - vx, en.z - vz) < CONE.baseR + 1) G.damage(en, 99);   // buried
        for (let k = 0; k < 120; k++) { const a = rnd(0, 6.2832), r = rnd(0, CONE.baseR); G.emit(vx + Math.cos(a) * r, vy + 1, vz + Math.sin(a) * r, Math.cos(a) * rnd(2, 6), rnd(3, 9), Math.sin(a) * rnd(2, 6), k % 3 ? 0x4a3a2a : 0x3a6a3a, rnd(1, 2.5)); }
        boom(0.8);
      }
      if (t > tGrow0) {
        const k = clamp((t - tGrow0) / (tGrow1 - tGrow0), 0, 1); grow(k);
        pondMat.color.setHSL(0.06, 1, 0.45 + 0.1 * Math.sin(now / 90));
        if (Math.random() < dt * 25) {                          // scoria thrown off the rising top
          const top = vy + CONE.rimH * k, a = rnd(0, 6.2832);
          G.emit(vx + Math.cos(a) * 4, top + 1, vz + Math.sin(a) * 4, Math.cos(a) * rnd(2, 8), rnd(6, 16), Math.sin(a) * rnd(2, 8), Math.random() < 0.4 ? 0xff8a2a : 0x2e2826, rnd(1.5, 3));
        }
      }
    }
    if (!c.started && t > tErupt) {
      c.started = true; state.grown = true; grow(1); startEruption(now);
      G.banner("ERUPTION!", "RUE DES MARAICHERS · PANACHE A 1600 M", 2600, "boom");
      G.flash(0xff7a2a, 0.35);
    }
    if (c.started && !c.bolt1 && t > tErupt + 0.9) { c.bolt1 = true; makeBolt(now); }
    // camera: from your eyes to the vantage point, looking at the vent; after the blast it tilts up with the column
    const k = clamp(t / 1.4, 0, 1), e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
    if (t >= c.T - 0.5 && !c.dark) { c.dark = true; G.flash(0x000000, 1.2); }     // a cut to black, back to your eyes
    const rise = c.started ? clamp((t - tErupt) / 3.5, 0, 1) : 0;
    const look = tmpV.set(vx, vy + 6 + 45 * rise * rise, vz);
    const P = c.P.clone().add(new THREE.Vector3(Math.sin(t * 0.3) * 4, 2 * Math.sin(t * 0.2), Math.cos(t * 0.3) * 4));
    tmpM.lookAt(P, look, UP); tmpQ.setFromRotationMatrix(tmpM);
    const sh = shake * 0.35;
    camera.position.lerpVectors(c.cam0.p, P, e).add(new THREE.Vector3(rnd(-sh, sh), rnd(-sh, sh), rnd(-sh, sh)));
    camera.quaternion.slerpQuaternions(c.cam0.q, tmpQ, e);
    camera.updateMatrixWorld();
    G.controls.target.copy(tmpV.set(vx, vy, vz));
    frameFx(dt, now);
    if (t >= c.T) { state.cine = null; letterbox(false); G.endCine(); G.flash(0x000000, 0.8); }
  }

  // per frame, whatever the mode: uniforms, bolts, bombs, flows
  function frameFx(dt, now) {
    const s = now / 1000;
    plumeU.uTime.value = s; pyU.uTime.value = s; lavaU.uTime.value = s;
    const cv = G.canvas(), sc = cv.height / (2 * Math.tan(camera.fov * Math.PI / 360));
    plumeU.uScale.value = sc; pyU.uScale.value = sc;
    const jet = G.jet?.();
    if (jet?.points?.material?.uniforms?.uWind) plumeU.uWind.value.copy(jet.points.material.uniforms.uWind.value).multiplyScalar(1 / 1.3);
    const si = G.sunInfo?.(); if (si) {
      const a = si.az * Math.PI / 180, el = si.el * Math.PI / 180;
      plumeU.uSun.value.set(Math.sin(a) * Math.cos(el), Math.sin(el), -Math.cos(a) * Math.cos(el));
      const day = clamp((si.el + 4) / 14, 0, 1);
      plumeU.uLight.value = 0.22 + 0.78 * day; lavaU.uLight.value = 0.25 + 0.75 * day;
    }
    plumeU.uGlow.value = state.on ? 0.9 + 0.3 * Math.sin(now / 130) : Math.max(0, plumeU.uGlow.value - dt * 0.3);
    if (state.grown) pondMat.color.setHSL(0.06, 1, state.on ? 0.45 + 0.1 * Math.sin(now / 90) : Math.max(0.08, pondMat.color.getHSL({}).l - dt * 0.01));
    stepBolt(dt); stepBombs(dt); stepFlows(dt, state.on);
    if (state.on) {
      if ((boltT -= dt) <= 0) { boltT = rnd(0.8, 3.5); makeBolt(now); }
      if ((state.bombT -= dt) <= 0) { state.bombT = rnd(0.8, 2.5); launchBomb(Math.random() < 0.18); }
      if ((state.boomT -= dt) <= 0) { state.boomT = rnd(3, 9); boom(rnd(0.5, 1.1)); }
      // tremor: felt within a few hundred metres
      const d = Math.hypot(vx - pl.x, vz - pl.z);
      pl.shake = Math.max(pl.shake, 0.12 * clamp(120 / Math.max(20, d), 0, 1));
      roarLevel(0.45 * clamp(110 / Math.max(20, d), 0.04, 1), 1);
    }
    if ((burnT -= dt) <= 0) { burnT = 1; burnTrees(); }
  }

  // ash fall where you stand: under the plume, downwind
  function ashFall(dt) {
    // only while it erupts, or for 40 s after it stopped (uT1 is 1e9 until the first stop: never use it alone)
    if (plumeU.uT0.value > 1e8) return 0;
    if (!state.on && (plumeU.uT1.value > 1e8 || now0() - plumeU.uT1.value * 1000 > 40000)) return 0;
    const W = windNow(), ws = Math.hypot(W.x, W.y), dx = pl.x - vx, dz = pl.z - vz, d = Math.hypot(dx, dz);
    let k = 0;
    if (ws > 0.5) {
      const ux = W.x / ws, uz = W.y / ws, along = dx * ux + dz * uz, across = Math.abs(-dx * uz + dz * ux);
      if (along > 40) k = clamp(1 - across / (50 + along * 0.35), 0, 1) * clamp((along - 40) / 150, 0, 1) * clamp(1 - (along - 2500) / 1500, 0, 1);
    } else k = clamp(1 - d / 600, 0, 1) * clamp(d / 60, 0, 1);
    if (!state.on) k *= 0.5;
    const elapsed = (now0() - state.t0) / 1000;                    // ash needs time to come down
    k *= clamp((elapsed - 8) / 20, 0, 1);
    for (let i = 0; i < k * 60 * dt; i++) {
      ashN++;
      G.emit(pl.x + rnd(-9, 9), pl.y + rnd(2, 7), pl.z + rnd(-9, 9), W.x * 0.8 + rnd(-0.3, 0.3), rnd(-0.6, -0.2), W.y * 0.8 + rnd(-0.3, 0.3), ASH[(Math.random() * 3) | 0], rnd(3, 5), 0.15, false);
    }
    return k;
  }
  const now0 = () => performance.now();
  let ashN = 0;                          // ash flakes emitted (debug)

  // ------------------------------------------------------------ per frame (play)
  let hurtT = 0;
  function update(dt, now) {
    if (G.past()) { hide(true); return; }
    hide(false);
    if (!state.cine) frameFx(dt, now);
    const d = Math.hypot(front.x - pl.x, front.z - pl.z);
    if (d > 3) state.away = true;
    if (!state.greeted && d < 7) { state.greeted = true; G.pop("INTERRUPTEUR: VOLCAN", "small"); }
    if (d > 30) state.greeted = false;
    if (G.mode() === "play" && dt > 0 && state.away && d < 1.25 && !state.cine) { state.away = false; pull(); return; }
    if (dt > 0 && G.mode() === "play") {
      // hot lava: it burns and you're pushed off
      const out = onLava(pl.x, pl.z, 0.35);
      hurtT -= dt;
      if (out) {
        const nx = pl.x + out[0] * 7 * dt, nz = pl.z + out[1] * 7 * dt;
        if (G.free(nx, nz)) { pl.x = nx; pl.z = nz; }
        if (hurtT <= 0) { hurtT = 0.25; G.hurt(LAVA.dps / 4); G.pop(["AIE! C'EST CHAUD!", "1100 DEGRES!", "TU FONDS!", "LAVE!"][(Math.random() * 4) | 0], "small"); G.flash(0xff6a1a, 0.4); }
        for (let k = 0; k < 3; k++) G.emit(pl.x + rnd(-0.4, 0.4), pl.y - 1.5, pl.z + rnd(-0.4, 0.4), rnd(-0.5, 0.5), rnd(1, 3), rnd(-0.5, 0.5), 0xff8a2a, 0.6, 0, false);
      }
      // villains on the lava melt
      for (const e of [...G.enemies()]) if (onLava(e.x, e.z, 0.2) || (state.grown && Math.hypot(e.x - vx, e.z - vz) < CONE.baseR - 1)) {
        G.damage(e, 99); G.pop("+ FONDU DANS LA LAVE", "small");
      }
      const ak = ashFall(dt);
      if (ak > 0.35 && (state.ashSaid -= dt) <= 0) { state.ashSaid = 60; G.banner("PLUIE DE CENDRES", "PORTEZ UN MASQUE, PROTEGEZ VOS YEUX", 2400); }
    }
  }
  let hidden = false;
  function hide(h) {
    if (h === hidden) return; hidden = h;
    swRoot.visible = !h; cone.visible = !h && state.grown; plume.visible = !h && plumeU.uT0.value < 1e8; pyro.visible = !h && pyU.uT0.value < 1e8;
    bombMesh.visible = !h; for (const f of flows) f.mesh.visible = !h;
    if (h) { roarLevel(0); bolt.visible = glow.visible = false; }
  }
  function reset() {
    if (state.cine) { state.cine = null; letterbox(false); }
    roarOn(false); state.on = false; state.grown = false; state.away = true; state.greeted = false; state.ashSaid = 0;
    plumeU.uT0.value = plumeU.uT1.value = pyU.uT0.value = pyU.uT1.value = 1e9; plume.visible = pyro.visible = false; plumeU.uGlow.value = 0;
    cone.visible = false; grow(0); stamp(false); G.cutTrees(null);
    for (const f of flows) { scene.remove(f.mesh); f.geo.dispose(); f.mat.dispose(); } flows.length = 0;
    bombs.length = 0; bombMesh.count = 0; strike = null; bolt.visible = glow.visible = false;
    swRoot.userData.lever.rotation.x = 0.7;
  }

  return {
    update, cineTick, reset, hide: () => hide(true),
    get active() { return !!state.cine; }, get on() { return state.on; },
    home: { x: sw.x, z: sw.z }, vent: { x: vx, z: vz },
    dots(dot) {
      if (Math.hypot(sw.x - pl.x, sw.z - pl.z) < 200) dot(sw.x, sw.z, "#d8321e", 4);
      if (state.grown && Math.hypot(vx - pl.x, vz - pl.z) < 220) dot(vx, vz, "#3a3330", 7);
      for (const f of flows) if (f.hot > 0.2) for (let i = 0; i <= f.front; i += 5) { const p = f.P[i]; if (Math.hypot(p.x - pl.x, p.z - pl.z) < 190) dot(p.x, p.z, "#ff6a1a", 2.5); }
    },
    debug: {
      state, flows, sw, front, vent: [vx, vz], bolt, glow, plume, pyro, cone, get strike() { return strike; }, pull, plumeU, onLava, makeBolt: hold => makeBolt(performance.now(), hold), launchBomb, trace,
      at(t) { if (state.cine) state.cine.fixed = t; },
      skip(to) { if (state.cine) state.cine.now0 = performance.now() - (to ?? state.cine.T - 0.01) * 1000; },
      ashCount: () => ashN, advance(m) { for (const f of flows) f.front = Math.min(f.len, f.front + m); },
    },
    dispose() {
      reset();
      for (const o of [swRoot, cone, plume, pyro, bolt, glow, bombMesh]) scene.remove(o);
      for (const g of geos) g.dispose(); for (const m of mats) m.dispose();
      bars.remove();
    },
  };
}
