// Night sky for the 3D view: Yale Bright Star catalogue (to mag 5.2), the moon with its phase, and the bright
// planets, placed for Geneva at the HUD date/time. Positions come from astronomy-engine (MIT, loaded lazily);
// the stars turn as one rotation (local sidereal time + latitude), so a slider tick costs one matrix.
// Look: flat cream moon with a crisp terminator, cream faceted stars; planet names show on click.
import * as THREE from "three";

const D2R = Math.PI / 180;
export const SKY_D = 19000;              // sky sphere radius around the camera (camera.far = 20000)
const R_STARS = SKY_D;
/** direction lowered for drawing: elevation e -> e - dip * (1 - e / 90°), so the horizon sits on the ground's
 *  horizon line and the zenith stays put. Same mapping as the star shader. */
export function lower(v, dip, out = new THREE.Vector3()) {
  const e = Math.asin(Math.max(-1, Math.min(1, v.y))), e2 = e - dip * (1 - e / (Math.PI / 2));
  const h = Math.hypot(v.x, v.z) || 1;
  return out.set(v.x / h * Math.cos(e2), Math.sin(e2), v.z / h * Math.cos(e2));
}
const PLANETS = [["Venus", "Vénus", 0xf5e9cf], ["Jupiter", "Jupiter", 0xf5e9cf], ["Mars", "Mars", 0xe07a46], ["Saturn", "Saturne", 0xedb957]];

// B-V colour index -> palette: hot stars pale steel-cream, sun-like cream, cool stars amber
function starColour(bv) {
  const c = new THREE.Color();
  const blue = new THREE.Color(0xd9e8ef), cream = new THREE.Color(0xf5e9cf), amber = new THREE.Color(0xedb957);
  return bv < 0.5 ? c.copy(blue).lerp(cream, Math.max(0, (bv + 0.2) / 0.7)) : c.copy(cream).lerp(amber, Math.min(1, (bv - 0.5) / 1.0));
}

// small stars are diamonds, bright ones four-point sparkles (astroid): crisp, faceted, no blur
const starMaterial = () => new THREE.ShaderMaterial({   // depthTest on: the ground hides what is below its horizon
  uniforms: { uLim: { value: -9 }, uAlpha: { value: 0 }, uPx: { value: 1 }, uTime: { value: 0 }, uDip: { value: 0 } },
  vertexShader: `
    attribute float aMag; attribute vec3 aCol;
    uniform float uLim, uAlpha, uPx, uTime, uDip;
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
      float e = asin(clamp(dir.y, -1.0, 1.0)), e2 = e - uDip * (1.0 - e / 1.5708);
      vec2 hz = normalize(dir.xz + 1e-6);
      wp.xyz = cameraPosition + vec3(hz.x * cos(e2), sin(e2), hz.y * cos(e2)) * ${SKY_D * 0.97}.0;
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
function labelTex(text, colour = "rgba(245,233,207,0.85)", centre = false) {   // mono kicker, like the app's credits
  return canvasTex(256, 48, g => {
    g.font = "600 22px ui-monospace, SFMono-Regular, Menlo, monospace"; g.textBaseline = "middle";
    g.fillStyle = colour; if (centre) g.textAlign = "center";
    g.fillText(text.toUpperCase().split("").join("\u200a"), centre ? 128 : 4, 24, 248);
  });
}

// flat moon in the app's style (like the sun disc): cream disc with a crisp terminator, soft cream glow that
// grows with the phase, the dark side a faint teal. Drawn with the lit side to the right (+x); the sprite's
// rotation turns it towards the sun.
const MOON_PX = 256, MOON_R = 0.16 * MOON_PX;
function drawMoon(g, frac) {
  const w = MOON_PX, cx = w / 2, cy = w / 2, r = MOON_R;
  g.clearRect(0, 0, w, w);
  const gl = g.createRadialGradient(cx, cy, r * 0.9, cx, cy, w * 0.36);
  gl.addColorStop(0, `rgba(245,233,207,${(0.04 + 0.16 * frac).toFixed(3)})`); gl.addColorStop(1, "rgba(245,233,207,0)");
  g.fillStyle = gl; g.fillRect(0, 0, w, w);
  g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fillStyle = "#16384a"; g.fill();   // opaque: hides the stars behind the dark side
  if (frac < 0.005) return;
  const lit = new Path2D();
  lit.moveTo(cx, cy - r);
  for (let y = -r; y <= r; y += 0.5) lit.lineTo(cx + Math.sqrt(Math.max(0, r * r - y * y)), cy + y);
  for (let y = r; y >= -r; y -= 0.5) lit.lineTo(cx + (1 - 2 * frac) * Math.sqrt(Math.max(0, r * r - y * y)), cy + y);
  lit.closePath();
  g.fillStyle = "#f5e9cf"; g.fill(lit);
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
  // constellation figures and names (stargazing at Parc Trembley): loaded on first use, drawn in the stars' frame
  const fig = { lines: null, names: [], on: false, alpha: 0, loading: null };
  const figMat = new THREE.ShaderMaterial({
    uniforms: { uAlpha: { value: 0 }, uDip: { value: 0 }, uCol: { value: new THREE.Color(0x8fb3c2) } },
    vertexShader: `
      uniform float uDip; varying float vH;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vec3 dir = normalize(wp.xyz - cameraPosition);
        vH = dir.y;
        float e = asin(clamp(dir.y, -1.0, 1.0)), e2 = e - uDip * (1.0 - e / 1.5708);
        vec2 hz = normalize(dir.xz + 1e-6);
        wp.xyz = cameraPosition + vec3(hz.x * cos(e2), sin(e2), hz.y * cos(e2)) * ${SKY_D * 0.965}.0;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: `
      uniform float uAlpha; uniform vec3 uCol; varying float vH;
      void main() {
        float a = uAlpha * 0.55 * smoothstep(0.0, 0.06, vH);
        if (a < 0.01) discard;
        gl_FragColor = vec4(uCol, a);
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, fog: false,
  });
  function loadFigures() {
    fig.loading ??= fetch("data/sky/constellations.json").then(r => r.ok ? r.json() : Promise.reject(r.status)).then(C => {
      const eq = (ra, de) => { ra *= D2R; de *= D2R; return [Math.cos(de) * Math.cos(ra), Math.cos(de) * Math.sin(ra), Math.sin(de)]; };
      const pos = [];
      for (const pl of C.lines) for (let k = 0; k + 3 < pl.length; k += 2) pos.push(...eq(pl[k], pl[k + 1]), ...eq(pl[k + 2], pl[k + 3]));
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      fig.lines = new THREE.LineSegments(g, figMat);
      fig.lines.matrixAutoUpdate = false; fig.lines.frustumCulled = false; fig.lines.renderOrder = -3; fig.lines.visible = false;
      scene.add(fig.lines);
      fig.names = C.names.map(([ra, de, name, rank]) => {
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTex(name, "rgba(143,179,194,0.95)", true), sizeAttenuation: false, depthWrite: false, fog: false, transparent: true }));
        s.center.set(0.5, 0.5); s.scale.set(0.18, 0.034, 1); s.renderOrder = -1; s.visible = false;
        s.userData = { eq: new THREE.Vector3(...eq(ra, de)), rank }; scene.add(s); return s;
      });
    }).catch(e => console.warn("sky: constellations", e));
    return fig.loading;
  }
  let drawnFrac = -1, shownLabel = -1;
  const pv = new THREE.Vector3();
  /** click at (px, py) in canvas pixels: shows the name of the planet under it (or hides it); true if one was hit */
  function pick(px, py, w, h, camera) {
    let best = -1, bd = 16;
    PLANETS.forEach((_, i) => {
      if (!planets.visible || !st.pVis[i]) return;
      pv.copy(lp[i]).multiplyScalar(R_STARS * 0.97).add(camera.position).project(camera);
      if (pv.z > 1) return;
      const d = Math.hypot((pv.x + 1) / 2 * w - px, (1 - pv.y) / 2 * h - py);
      if (d < bd) { bd = d; best = i; }
    });
    shownLabel = best >= 0 && best !== shownLabel ? best : -1;
    return best >= 0;
  }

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
    moon.visible = st.moonEl > -8;
    moon.material.opacity = 0.55 + 0.45 * Math.max(0, Math.min(1, (-sunEl + 2) / 8));
    if (Math.abs(st.frac - drawnFrac) > 0.004) { drawMoon(moonCan.getContext("2d"), st.frac); moonTex.needsUpdate = true; drawnFrac = st.frac; }
  }

  const tmp = new THREE.Matrix4(), a = new THREE.Vector3(), b = new THREE.Vector3(), tan = new THREE.Vector3();
  /** per frame: keep the sky centred on the camera, turn the moon's lit side to the sun. */
  const lp = PLANETS.map(() => new THREE.Vector3()), lm = new THREE.Vector3(), ls = new THREE.Vector3(), nv = new THREE.Vector3();
  function frame(camera, dip, sunDir, now, pxRatio) {
    st.dip = dip;
    PLANETS.forEach((_, i) => lower(st.pDir[i], dip, lp[i]));
    const c = camera.position;
    stars.matrix.makeTranslation(c.x, c.y, c.z).multiply(tmp.makeScale(R_STARS, R_STARS, R_STARS)).multiply(rot);
    stars.matrixWorld.copy(stars.matrix);
    planets.matrix.makeTranslation(c.x, c.y, c.z).multiply(tmp.makeScale(R_STARS * 0.98, R_STARS * 0.98, R_STARS * 0.98));
    planets.matrixWorld.copy(planets.matrix);
    for (const m of [stars.material, pMat]) { m.uniforms.uTime.value = now / 1000; m.uniforms.uPx.value = pxRatio; m.uniforms.uDip.value = dip; }
    if (fig.lines) {
      fig.alpha += ((fig.on ? 1 : 0) * st.night - fig.alpha) * 0.12;
      fig.lines.visible = fig.alpha > 0.01;
      fig.lines.matrix.copy(stars.matrix); fig.lines.matrixWorld.copy(stars.matrix);
      figMat.uniforms.uAlpha.value = fig.alpha; figMat.uniforms.uDip.value = dip;
      for (const s of fig.names) {
        nv.copy(s.userData.eq).applyMatrix4(rot);
        s.visible = fig.lines.visible && nv.y > 0.05;
        if (!s.visible) continue;
        lower(nv, dip, nv); s.position.copy(nv).multiplyScalar(R_STARS * 0.96).add(c);
        s.material.opacity = fig.alpha * (s.userData.rank === 1 ? 1 : 0.8);
      }
    }
    labels.forEach((s, i) => {
      s.visible = planets.visible && !!st.pVis[i] && i === shownLabel;
      if (s.visible) s.position.copy(lp[i]).multiplyScalar(R_STARS * 0.97).add(c);
      s.material.opacity = st.night;
    });
    if (moon.visible) {
      lower(st.moonDir, dip, lm); lower(sunDir, dip, ls);
      moon.position.copy(lm).multiplyScalar(SKY_D).add(c);
      // bright limb: towards the sun along the great circle through the moon
      tan.copy(ls).addScaledVector(lm, -ls.dot(lm));
      if (tan.lengthSq() > 1e-8) {
        tan.normalize();
        a.copy(moon.position).project(camera);
        b.copy(lm).addScaledVector(tan, 0.02).normalize().multiplyScalar(SKY_D).add(c).project(camera);
        moon.material.rotation = Math.atan2(b.y - a.y, (b.x - a.x) * camera.aspect);   // NDC -> pixels
      }
    }
  }

  return {
    ready: Promise.all([ready, loaded]),
    update, frame, moon, pick,
    /** constellation figures and names on/off (loaded on first use) */
    setFigures(on) { fig.on = on; if (on) loadFigures(); },
    figures: () => fig.on,
    /** what a telescope could point at: moon and planets above the horizon, unit directions in the scene frame
     *  (not lowered), magnitude; Jupiter carries its four big moons as directions too */
    bodies(utcMs) {
      const out = [];
      if (st.moonEl > 0) out.push({ name: "Lune", dir: st.moonDir.clone(), mag: -12 });
      PLANETS.forEach(([b, fr], i) => {
        if (!A || st.pDir[i].y <= 0) return;
        const o = { name: fr, dir: st.pDir[i].clone(), mag: pMag[i] };
        if (b === "Jupiter" && utcMs != null) {
          // geocentric J2000 vectors (AU): Jupiter + each moon's offset, turned by the same rotation as the stars;
          // the offsets are added to Jupiter's refracted direction
          const d = new Date(utcMs), J = A.GeoVector("Jupiter", d, true), M = A.JupiterMoons(d);
          const jv = new THREE.Vector3(J.x, J.y, J.z), jr = jv.length(), j0 = jv.clone().divideScalar(jr).applyMatrix4(rot);
          o.moons = ["io", "europa", "ganymede", "callisto"].map((k, n) => {
            const m = M[k], v = new THREE.Vector3(J.x + m.x, J.y + m.y, J.z + m.z).normalize().applyMatrix4(rot);
            return { name: ["Io", "Europe", "Ganymède", "Callisto"][n], dir: v.sub(j0).add(o.dir).normalize() };
          });
        }
        out.push(o);
      });
      return out;
    },
    info: () => ({ moonEl: st.moonEl, moonFrac: st.frac, moonDir: st.moonDir, night: st.night, dip: st.dip || 0 }),
    /** J2000 right ascension / declination (deg) -> unit direction in the scene frame at the last update (not lowered) */
    toScene(ra, de, out = new THREE.Vector3()) { ra *= D2R; de *= D2R; return out.set(Math.cos(de) * Math.cos(ra), Math.cos(de) * Math.sin(ra), Math.sin(de)).applyMatrix4(rot); },
  };
}

// Schematic mountain skyline in three flat layers with parallax: near (Salève) and mid (Jura, Voirons) ridges
// are world-fixed walls on circles round the scene centre, so they slide against each other as the camera
// moves; the far Alps sit on the sky sphere round the camera like the stars. Elevations come from
// data/sky/skyline.json (tools/skyline.py), as seen from the scene centre.
export function createSkyline({ scene, centre, base, groundY }) {
  const layers = [];
  const ready = fetch("data/sky/skyline.json").then(r => r.ok ? r.json() : Promise.reject(r.status)).then(S => {
    const n = S.far.length, step = S.step * D2R;
    const mk = (key, order) => {
      const pos = new Float32Array((n + 1) * 6), idx = [];
      for (let k = 0; k < n; k++) { const a = 2 * k, b = 2 * (k + 1); idx.push(a, a + 1, b, b, a + 1, b + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setIndex(idx);
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x1d3b47, side: THREE.DoubleSide, fog: false }));
      m.frustumCulled = false; m.renderOrder = order; scene.add(m);
      const L = { m, pos, el: S[key].map(e => Math.max(e, 0.15) * D2R), n, step, k: { far: 0.35, mid: 0.58, near: 0.78 }[key] };
      layers.push(L); return L;
    };
    const eyeY = S.eye - base;          // viewpoint the skyline was computed from, in scene height
    // world-fixed ridges: top at the elevation seen from the centre, foot below the ground plane
    for (const [key, R] of [["mid", 11000], ["near", 6800]]) {
      const L = mk(key, -5);
      for (let k = 0; k <= n; k++) {
        const az = (k % n) * step, e = L.el[k % n], x = centre.x + Math.sin(az) * R, z = centre.z - Math.cos(az) * R;
        L.pos.set([x, eyeY + Math.tan(e) * R, z, x, groundY - 30, z], 6 * k);
      }
      L.m.geometry.attributes.position.needsUpdate = true;
    }
    mk("far", -6).sky = true;          // rebuilt round the camera in frame()
  }).catch(e => console.warn("sky: skyline", e));
  let lastDip = -1;
  const v = new THREE.Vector3(), w = new THREE.Vector3();
  return {
    ready,
    frame(camera, dip) {
      const L = layers.find(l => l.sky); if (!L) return;
      L.m.position.copy(camera.position);
      if (Math.abs(dip - lastDip) < 0.0003) return;
      lastDip = dip;
      const D = SKY_D * 0.93;
      for (let k = 0; k <= L.n; k++) {
        const az = (k % L.n) * L.step, e = L.el[k % L.n];
        lower(v.set(Math.sin(az) * Math.cos(e), Math.sin(e), -Math.cos(az) * Math.cos(e)), dip, w).multiplyScalar(D);
        L.pos.set([w.x, w.y, w.z, w.x, w.y - D * 0.2, w.z], 6 * k);
      }
      L.m.geometry.attributes.position.needsUpdate = true;
    },
    /** flat colours: each layer a step from the sky's horizon colour towards the ground tone (aerial perspective) */
    colour(hor, ground) { layers.forEach(L => L.m.material.color.copy(hor).lerp(ground, L.k)); },
  };
}
