// Simulated cloud shadows drifting over the 3D city (normal view only, not the games).
// The clouds are made up: only how much of the ground they shade (cover), how much high cloud dims the sun (veil) and
// the wind come from the forecast. No DOM here; the field and its calibration are tested in Node
// (tests/test_cloudshadow.mjs).
//
// Field f(x) = MIX·a + (1 − MIX)·b: two samples of one tileable noise texture, at different scales and speeds so the
// clouds change shape as they drift and the tiling doesn't show. A point is shaded where f is under a threshold with a
// soft edge; thresholdFor() picks the threshold so that the mean shade over the ground equals the cover asked for.

export const N = 256, TILE = 5200, MIX = 0.68, SOFT = 0.07, SCALE2 = 2.37;   // texture px, metres per tile, weights
const THIN = 0.2;              // sunlight kept under a cloud, so building shadows and shapes still read on a grey day
const SPEEDUP = 12;            // drift runs faster than real time, or it would hardly be seen to move
const ALOFT = 1.8;             // wind at cloud height over the 10 m wind (rough)

/** Tileable fractal noise, N x N, rank-equalised: every value 0..255 covers the same area. */
export function cloudTexture(seed = 7) {
  let s = seed;
  const rnd = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const f = new Float32Array(N * N);
  for (let o = 0, cells = 12, amp = 1; o < 4; o++, cells *= 2, amp *= 0.5) {
    const g = Float32Array.from({ length: cells * cells }, rnd), ease = t => t * t * t * (t * (6 * t - 15) + 10);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const u = x / N * cells, v = y / N * cells, i = Math.floor(u), j = Math.floor(v), a = ease(u - i), b = ease(v - j);
      const i1 = (i + 1) % cells, j1 = (j + 1) % cells;
      f[y * N + x] += amp * ((g[j * cells + i] * (1 - a) + g[j * cells + i1] * a) * (1 - b) + (g[j1 * cells + i] * (1 - a) + g[j1 * cells + i1] * a) * b);
    }
  }
  const order = Uint32Array.from(f.keys()).sort((p, q) => f[p] - f[q]), out = new Uint8Array(N * N);
  order.forEach((k, r) => { out[k] = Math.floor(r / (N * N) * 256); });
  return out;
}

export const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Shade 0..1 where the field is f. */
export const shadeOf = (f, t) => 1 - smooth(t - SOFT, t + SOFT, f);

let Q = null;                  // quantiles of f for two independent uniform samples
/** Threshold whose mean shade over the ground is cover (0..1). */
export function thresholdFor(cover) {
  if (!Q) {
    const n = 48, v = [];
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) v.push(MIX * (i + 0.5) / n + (1 - MIX) * (j + 0.5) / n);
    v.sort((a, b) => a - b); Q = v.filter((_, k) => k % 6 === 3);
  }
  if (cover <= 0) return -SOFT;
  if (cover >= 1) return 1 + SOFT;
  let lo = -SOFT, hi = 1 + SOFT;
  for (let k = 0; k < 24; k++) {
    const t = (lo + hi) / 2;
    let m = 0; for (const f of Q) m += shadeOf(f, t);
    m / Q.length < cover ? lo = t : hi = t;
  }
  return (lo + hi) / 2;
}

/** Split the chance of sun (0..1, clouds.js) into patchy cloud shade and an even veil from high cloud (%). */
export function split(chance, high = 0, highOpacity = 0.2) {
  const veil = 1 - highOpacity * Math.max(0, Math.min(100, high || 0)) / 100;
  return { cover: Math.max(0, Math.min(1, 1 - chance / veil)), veil };
}

/** Shader side. patch(material) makes a lit material dim its sunlight (not its ambient light) under the clouds. */
export function createCloudShadow(THREE, { camera, ground = 0 }) {
  const tex = new THREE.DataTexture(cloudTexture(), N, N, THREE.RedFormat, THREE.UnsignedByteType);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true;
  const U = {
    csTex: { value: tex }, csCam: { value: camera.matrixWorld }, csOff: { value: new THREE.Vector4() },
    csLight: { value: new THREE.Vector3(0, 0, ground) },      // horizontal run of the light per metre of height, ground level
    csP: { value: new THREE.Vector3(0, -SOFT, 1) },           // on/off, threshold, veil
  };
  const seen = new WeakSet();
  const HEAD = `
    uniform sampler2D csTex; uniform mat4 csCam; uniform vec4 csOff; uniform vec3 csLight, csP;
    float cloudLight() {
      if (csP.x < 0.5) return 1.0;
      vec3 w = (csCam * vec4(-vViewPosition, 1.0)).xyz;
      vec2 q = w.xz - csLight.xy * (w.y - csLight.z);          // where this sun ray meets the ground: walls match the street
      float f = ${MIX.toFixed(3)} * texture2D(csTex, (q - csOff.xy) / ${TILE.toFixed(1)}).r
              + ${(1 - MIX).toFixed(3)} * texture2D(csTex, (q - csOff.zw) * ${SCALE2.toFixed(3)} / ${TILE.toFixed(1)} + 0.37).r;
      return csP.z * mix(${THIN.toFixed(2)}, 1.0, smoothstep(csP.y - ${SOFT.toFixed(3)}, csP.y + ${SOFT.toFixed(3)}, f));
    }
    void main() {`;
  const CALL = "getDirectionalLightInfo( directionalLight, directLight );";
  const LIGHTS = THREE.ShaderChunk.lights_fragment_begin.replace(CALL, CALL + " directLight.color *= csK;");
  const cur = { cover: 0, veil: 1 }, want = { cover: 0, veil: 1, vx: 0, vz: 0 };
  let last = 0, solved = -1, on = true, have = false;
  const still = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const M = TILE * 100;        // the pattern repeats over a tile: keep the offsets small for the shader's precision
  return {
    uniforms: U,
    patch(m) {
      if (!m?.isMeshToonMaterial || seen.has(m)) return;
      seen.add(m);
      const before = m.onBeforeCompile, key = m.customProgramCacheKey();
      m.onBeforeCompile = function (sh, r) {
        before.call(this, sh, r);
        Object.assign(sh.uniforms, U);
        sh.fragmentShader = sh.fragmentShader.replace("void main() {", HEAD)
          .replace("#include <lights_fragment_begin>", "float csK = cloudLight();\n" + LIGHTS);
      };
      m.customProgramCacheKey = () => "clouds|" + key;
      m.needsUpdate = true;
    },
    /** {cover 0..1, veil 0..1, ws km/h at 10 m, wd ° it comes from} or null (no forecast). */
    set(c) {
      if (!c) { have = false; return; }
      const v = Math.max(1.5, c.ws / 3.6 * ALOFT) * SPEEDUP, a = c.wd * Math.PI / 180;
      Object.assign(want, { cover: c.cover, veil: c.veil, vx: -Math.sin(a) * v, vz: Math.cos(a) * v });
      if (!have) { cur.cover = want.cover; cur.veil = want.veil; }
      have = true;
    },
    enable(x) { on = x; },
    /** light: unit vector towards the sun or moon; hidden = a game is running. */
    frame(now, light, hidden) {
      const dt = Math.min(0.1, last ? (now - last) / 1000 : 0); last = now;
      const act = on && have && !hidden;
      U.csP.value.x = act ? 1 : 0;
      if (!act) return;
      const k = 1 - Math.exp(-dt * 5);       // cover eases while the time slider moves
      cur.cover += (want.cover - cur.cover) * k; cur.veil += (want.veil - cur.veil) * k;
      if (Math.abs(cur.cover - want.cover) < 0.002) cur.cover = want.cover;
      if (cur.cover !== solved) { U.csP.value.y = thresholdFor(cur.cover); solved = cur.cover; }
      U.csP.value.z = cur.veil;
      const o = U.csOff.value, h = 1 / Math.max(0.15, light.y);
      if (!still) {
        o.x = (o.x + want.vx * dt) % M; o.y = (o.y + want.vz * dt) % M;
        o.z = (o.z + want.vx * 0.8 * dt) % M; o.w = (o.w + want.vz * 0.8 * dt) % M;
      }
      U.csLight.value.set(light.x * h, light.z * h, ground);
    },
    dispose() { tex.dispose(); },
  };
}
