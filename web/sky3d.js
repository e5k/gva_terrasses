// Night sky for the 3D view: Yale Bright Star catalogue (to mag 5.2), the moon with its phase, and the bright
// planets, placed for Geneva at the HUD date/time. Positions come from astronomy-engine (MIT, loaded lazily);
// the stars turn as one rotation (local sidereal time + latitude), so a slider tick costs one matrix.
// Look follows e5k.github.io/scene: amber grainy moon clipped by its terminator, cream faceted stars.
import * as THREE from "three";

const D2R = Math.PI / 180;
const R_STARS = 9000;                   // sky sphere radius around the camera (camera.far = 20000)
const PLANETS = [["Venus", "Vénus", 0xf5e9cf], ["Jupiter", "Jupiter", 0xf5e9cf], ["Mars", "Mars", 0xe07a46], ["Saturn", "Saturne", 0xedb957]];

// B-V colour index -> palette: hot stars pale steel-cream, sun-like cream, cool stars amber
function starColour(bv) {
  const c = new THREE.Color();
  const blue = new THREE.Color(0xd9e8ef), cream = new THREE.Color(0xf5e9cf), amber = new THREE.Color(0xedb957);
  return bv < 0.5 ? c.copy(blue).lerp(cream, Math.max(0, (bv + 0.2) / 0.7)) : c.copy(cream).lerp(amber, Math.min(1, (bv - 0.5) / 1.0));
}

// small stars are diamonds, bright ones four-point sparkles (astroid): crisp, faceted, no blur
const starMaterial = () => new THREE.ShaderMaterial({
  uniforms: { uLim: { value: -9 }, uAlpha: { value: 0 }, uPx: { value: 1 }, uTime: { value: 0 } },
  vertexShader: `
    attribute float aMag; attribute vec3 aCol;
    uniform float uLim, uAlpha, uPx, uTime;
    varying vec3 vCol; varying float vA, vSpark;
    void main() {
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vec3 dir = normalize(wp.xyz - cameraPosition);
      float seed = fract(sin(dot(position, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
      float tw = 0.86 + 0.14 * sin(uTime * (1.5 + 2.5 * seed) + seed * 40.0);
      vA = uAlpha * smoothstep(aMag - 0.4, aMag + 0.9, uLim) * smoothstep(0.0, 0.09, dir.y) * tw;
      vSpark = aMag < 1.3 ? 1.0 : 0.0;
      vCol = aCol;
      gl_PointSize = uPx * clamp(7.5 - 1.1 * aMag, 3.2, 11.0) * (vSpark > 0.5 ? 2.2 : 1.0);
      gl_Position = projectionMatrix * viewMatrix * wp;
      if (vA < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    }`,
  fragmentShader: `
    varying vec3 vCol; varying float vA, vSpark;
    void main() {
      vec2 q = abs(gl_PointCoord * 2.0 - 1.0);
      float a;
      if (vSpark > 0.5) a = max(1.0 - smoothstep(0.92, 1.0, sqrt(q.x) + sqrt(q.y)), 1.0 - smoothstep(0.26, 0.32, q.x + q.y));
      else a = 1.0 - smoothstep(0.85, 1.0, q.x + q.y);
      if (a * vA < 0.02) discard;
      gl_FragColor = vec4(vCol, a * vA);
      #include <colorspace_fragment>
    }`,
  transparent: true, depthWrite: false, fog: false,
});

function canvasTex(w, h, draw) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  draw(c.getContext("2d"));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function labelTex(text) {               // mono kicker, like the app's credits
  return canvasTex(256, 48, g => {
    g.font = "600 22px ui-monospace, SFMono-Regular, Menlo, monospace"; g.textBaseline = "middle";
    g.fillStyle = "rgba(245,233,207,0.85)"; g.fillText(text.toUpperCase().split("").join("\u200a"), 4, 24);
  });
}

// the moon of e5k.github.io/scene: amber disc with warm grain, lit part bounded by the limb and an elliptical
// terminator, two warm halos following the lit shape. Drawn with the lit side to the right (+x), sprite rotation
// turns it towards the sun.
const MOON_PX = 256, MOON_R = 0.2 * MOON_PX;   // halos must fade out inside the canvas
let grain = null;
function grainCanvas() {
  if (grain) return grain;
  const n = 96, c = document.createElement("canvas"); c.width = c.height = n;
  const g = c.getContext("2d"), im = g.createImageData(n, n);
  // value noise, 3 octaves (same idea as the site's feTurbulence + warm colour matrix)
  const rnd = (x, y, s) => { const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
  const vn = (x, y, f, s) => {
    const X = x * f, Y = y * f, i = Math.floor(X), j = Math.floor(Y), u = X - i, v = Y - j;
    const a = rnd(i, j, s), b = rnd(i + 1, j, s), cc = rnd(i, j + 1, s), d = rnd(i + 1, j + 1, s);
    return (a * (1 - u) + b * u) * (1 - v) + (cc * (1 - u) + d * u) * v;
  };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const t = (vn(x, y, 0.08, 1) * 0.5 + vn(x, y, 0.2, 2) * 0.3 + vn(x, y, 0.45, 3) * 0.2);
    const k = (y * n + x) * 4;
    im.data[k] = 255 * (0.3 + 0.7 * t); im.data[k + 1] = 255 * (0.2 + 0.55 * t); im.data[k + 2] = 255 * (0.05 + 0.18 * t); im.data[k + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  return (grain = c);
}
function drawMoon(g, frac) {
  const w = MOON_PX, cx = w / 2, cy = w / 2, r = MOON_R;
  g.clearRect(0, 0, w, w);
  const lit = new Path2D();
  for (let y = -r; y <= r; y += 1) lit.lineTo(cx + Math.sqrt(Math.max(0, r * r - y * y)), cy + y);
  for (let y = r; y >= -r; y -= 1) lit.lineTo(cx + (1 - 2 * frac) * Math.sqrt(Math.max(0, r * r - y * y)), cy + y);
  lit.closePath();
  // halos: radial glows centred on the lit part's centroid, stronger for a fuller moon
  const hx = cx + r * (1 - frac) * 0.85;
  for (const [rad, col, a] of [[r * 2.3, "233,187,113", 0.10 + 0.14 * frac], [r * 1.5, "255,225,160", 0.18 + 0.22 * frac]]) {
    const gr = g.createRadialGradient(hx, cy, r * 0.4, hx, cy, rad);
    gr.addColorStop(0, `rgba(${col},${(a * frac ** 0.5).toFixed(3)})`); gr.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = gr; g.fillRect(0, 0, w, w);
  }
  // earthshine: the dark disc stays faintly visible
  g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fillStyle = "rgba(38,108,106,0.12)"; g.fill();
  if (frac < 0.005) return;
  g.save(); g.clip(lit);
  g.fillStyle = "#eab14e"; g.fillRect(cx - r, cy - r, 2 * r, 2 * r);
  g.globalAlpha = 0.65; g.imageSmoothingEnabled = true; g.drawImage(grainCanvas(), cx - r, cy - r, 2 * r, 2 * r);
  g.restore();
}

export function createSky({ scene, lat, lon, height = 380 }) {
  let A = null;                          // astronomy-engine, once loaded
  const ready = import("./vendor/astronomy.min.mjs").then(m => { A = m; });

  // stars: unit vectors in the J2000 equatorial frame
  const stars = new THREE.Points(new THREE.BufferGeometry(), starMaterial());
  stars.matrixAutoUpdate = false; stars.frustumCulled = false; stars.renderOrder = -3; stars.visible = false;
  scene.add(stars);
  const loaded = fetch("data/sky/stars.bin").then(r => r.ok ? r.arrayBuffer() : Promise.reject(r.status)).then(buf => {
    const f = new Float32Array(buf), n = f.length / 4;
    const pos = new Float32Array(n * 3), mag = new Float32Array(n), col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const ra = f[4 * i] * D2R, de = f[4 * i + 1] * D2R;
      pos.set([Math.cos(de) * Math.cos(ra), Math.cos(de) * Math.sin(ra), Math.sin(de)], 3 * i);
      mag[i] = f[4 * i + 2];
      const c = starColour(f[4 * i + 3]); col.set([c.r, c.g, c.b], 3 * i);
    }
    const g = stars.geometry;
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("aMag", new THREE.BufferAttribute(mag, 1));
    g.setAttribute("aCol", new THREE.BufferAttribute(col, 3));
  }).catch(e => console.warn("sky: stars", e));

  // planets: same shader, directions written in the scene frame each update
  const pMat = starMaterial();
  const planets = new THREE.Points(new THREE.BufferGeometry(), pMat);
  planets.matrixAutoUpdate = false; planets.frustumCulled = false; planets.renderOrder = -2;
  const pPos = new Float32Array(PLANETS.length * 3), pMag = new Float32Array(PLANETS.length), pCol = new Float32Array(PLANETS.length * 3);
  PLANETS.forEach(([, , c], i) => { const k = new THREE.Color(c); pCol.set([k.r, k.g, k.b], 3 * i); });
  planets.geometry.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
  planets.geometry.setAttribute("aMag", new THREE.BufferAttribute(pMag, 1));
  planets.geometry.setAttribute("aCol", new THREE.BufferAttribute(pCol, 3));
  scene.add(planets);
  const labels = PLANETS.map(([, fr]) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTex(fr), sizeAttenuation: false, depthWrite: false, fog: false, transparent: true }));
    s.center.set(-0.06, 0.5); s.scale.set(0.11, 0.02, 1); s.renderOrder = -1; s.visible = false;
    scene.add(s); return s;
  });

  // moon
  const moonCan = document.createElement("canvas"); moonCan.width = moonCan.height = MOON_PX;
  const moonTex = new THREE.CanvasTexture(moonCan); moonTex.colorSpace = THREE.SRGBColorSpace;
  const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: moonTex, fog: false, depthWrite: false, transparent: true }));
  moon.visible = false; moon.renderOrder = -1; scene.add(moon);
  let drawnFrac = -1;

  const st = { night: 0, moonDir: new THREE.Vector3(0, -1, 0), moonEl: -90, frac: 0, pDir: PLANETS.map(() => new THREE.Vector3()), pVis: [] };
  const rot = new THREE.Matrix4(), obs = () => new A.Observer(lat, lon, height);
  const horDir = (az, el, v = new THREE.Vector3()) => { const a = az * D2R, e = el * D2R; return v.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)); };

  /** utcMs: time shown; sunEl: sun elevation (deg). */
  function update(utcMs, sunEl) {
    // global fade: nothing above -1°, stars come out as the sky darkens; full sky past nautical twilight
    const dark = Math.max(0, Math.min(1, (-sunEl - 3) / 12));
    st.night = Math.max(0, Math.min(1, (-sunEl - 1) / 3));
    if (!A) { stars.visible = planets.visible = moon.visible = false; return; }
    const d = new Date(utcMs), o = obs();
    // moon (with parallax: topocentric)
    const me = A.Equator("Moon", d, o, true, true), mh = A.Horizon(d, o, me.ra, me.dec, "normal");
    st.moonEl = mh.altitude; horDir(mh.azimuth, mh.altitude, st.moonDir);
    st.frac = A.Illumination("Moon", d).phase_fraction;
    const moonUp = Math.max(0, Math.min(1, (st.moonEl + 1) / 4));
    // limiting magnitude: the whole catalogue (5.2) on a dark night, ~0.8 less under a full moon. Brighter than
    // Geneva's real sky, on purpose: a city-lights sky shows only a few dozen stars
    const lim = -1.5 + 6.9 * dark - 0.8 * st.frac * moonUp;
    // stars: equatorial -> horizontal is one rotation (LST, latitude)
    const L = (A.SiderealTime(d) * 15 + lon) * D2R, p = lat * D2R;
    const sL = Math.sin(L), cL = Math.cos(L), sp = Math.sin(p), cp = Math.cos(p);
    rot.set(
      -sL, cL, 0, 0,
      cp * cL, cp * sL, sp, 0,
      sp * cL, sp * sL, -cp, 0,
      0, 0, 0, 1);
    for (const m of [stars.material, pMat]) { m.uniforms.uLim.value = lim; m.uniforms.uAlpha.value = st.night; }
    stars.visible = st.night > 0;
    // planets
    PLANETS.forEach(([b], i) => {
      const eq = A.Equator(b, d, o, true, true), h = A.Horizon(d, o, eq.ra, eq.dec, "normal");
      horDir(h.azimuth, h.altitude, st.pDir[i]); pPos.set([st.pDir[i].x, st.pDir[i].y, st.pDir[i].z], 3 * i);
      pMag[i] = A.Illumination(b, d).mag;
      st.pVis[i] = st.night > 0.3 && h.altitude > 2 && pMag[i] < lim + 0.3;
    });
    planets.geometry.attributes.position.needsUpdate = planets.geometry.attributes.aMag.needsUpdate = true;
    planets.visible = st.night > 0;
    // moon: shown by day too (paler), whenever it is above the horizon
    moon.visible = st.moonEl > -1;
    moon.material.opacity = 0.55 + 0.45 * Math.max(0, Math.min(1, (-sunEl + 2) / 8));
    if (Math.abs(st.frac - drawnFrac) > 0.004) { drawMoon(moonCan.getContext("2d"), st.frac); moonTex.needsUpdate = true; drawnFrac = st.frac; }
  }

  const tmp = new THREE.Matrix4(), a = new THREE.Vector3(), b = new THREE.Vector3(), tan = new THREE.Vector3();
  /** per frame: keep the sky centred on the camera, turn the moon's lit side to the sun. */
  function frame(camera, anchor, rArc, sunDir, now, pxRatio) {
    const c = camera.position;
    stars.matrix.makeTranslation(c.x, c.y, c.z).multiply(tmp.makeScale(R_STARS, R_STARS, R_STARS)).multiply(rot);
    stars.matrixWorld.copy(stars.matrix);
    planets.matrix.makeTranslation(c.x, c.y, c.z).multiply(tmp.makeScale(R_STARS * 0.98, R_STARS * 0.98, R_STARS * 0.98));
    planets.matrixWorld.copy(planets.matrix);
    for (const m of [stars.material, pMat]) { m.uniforms.uTime.value = now / 1000; m.uniforms.uPx.value = pxRatio; }
    labels.forEach((s, i) => {
      s.visible = planets.visible && !!st.pVis[i];
      if (s.visible) s.position.copy(st.pDir[i]).multiplyScalar(R_STARS * 0.97).add(c);
      s.material.opacity = st.night;
    });
    if (moon.visible) {
      moon.position.copy(st.moonDir).multiplyScalar(rArc).add(anchor);
      // bright limb: towards the sun along the great circle through the moon
      tan.copy(sunDir).addScaledVector(st.moonDir, -sunDir.dot(st.moonDir));
      if (tan.lengthSq() > 1e-8) {
        tan.normalize();
        a.copy(moon.position).project(camera);
        b.copy(st.moonDir).addScaledVector(tan, 0.02).normalize().multiplyScalar(rArc).add(anchor).project(camera);
        moon.material.rotation = Math.atan2(b.y - a.y, (b.x - a.x) * camera.aspect);   // NDC -> pixels
      }
    }
  }

  return {
    ready: Promise.all([ready, loaded]),
    update, frame, moon,
    info: () => ({ moonEl: st.moonEl, moonFrac: st.frac, moonDir: st.moonDir, night: st.night }),
  };
}
