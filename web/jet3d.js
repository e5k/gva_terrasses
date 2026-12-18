// Jet d'eau in the 3D view: GPU particles, no per-frame CPU work.
//
// Every particle is fired from the nozzle at ~200 km/h (55.6 m/s), slightly off vertical. Its whole flight is solved
// in closed form in the vertex shader, so a frame only updates a time uniform:
//   a linear drag pulls the droplet's velocity towards the local wind,  dv/dt = g + k (w − v),
//   → v(t) = vt + (v0 − vt) e^(−kt),  x(t) = x0 + vt t + (v0 − vt)(1 − e^(−kt)) / k,   with vt = w + g / k.
// Droplets stay in the compact column (k ≈ 0.03 /s vertically: the plume tops out near 140 m in calm air; 0.15 /s
// sideways, so the column leans ~25 m at the top in a 40 km/h bise) until they break up
// at a random time, then become spray (k 0.3–2 /s) that the wind carries off and that falls slowly. Each particle
// takes the wind at its birth time, with a gust term (two sines) and a little direction wobble, so the plume flutters
// and bends in bise without any simulation state. Wind also shortens the jet (earlier break-up, more drag on the column). Particles below the water line are not drawn.
import * as THREE from "three";

const V0 = 55.6, G = 9.81, LIFE = 16;

export function createJet({ scene, x, z, y, mobile = false }) {
  const N = mobile ? 1600 : 6000;
  const seed = new Float32Array(N * 4), pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const spray = Math.random() < 0.35;             // some droplets leave the column early
    seed.set([
      Math.random(),                                  // birth phase in the life cycle
      spray ? 0.4 + 2.2 * Math.random() : 2.4 + 2.6 * Math.random(),   // break-up time (s)
      0.3 + 1.7 * Math.random() ** 1.5,               // spray drag (1/s): mostly heavy drops, some mist
      Math.random(),                                  // nozzle jitter / gust phase
    ], i * 4);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));  // unused, three needs it for the draw count
  geo.setAttribute("seed", new THREE.BufferAttribute(seed, 4));
  const U = {
    uTime: { value: 0 }, uWind: { value: new THREE.Vector2(0, 0) }, uGust: { value: 0 }, uOn: { value: 1 },
    uScale: { value: 600 }, uColor: { value: new THREE.Color(0xf5f7f2) }, uLight: { value: 1 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false,
    vertexShader: `
      attribute vec4 seed;
      uniform float uTime, uGust, uOn, uScale;
      uniform vec2 uWind;
      varying float vA;
      const float V0 = ${V0.toFixed(2)}, G = ${G.toFixed(2)}, LIFE = ${LIFE.toFixed(1)}, K1 = 0.03, KH = 0.15;
      // position and velocity after t seconds from p0, v0 with drag k towards wind w (closed form)
      // (k per axis: the column is pushed sideways harder than it is slowed down)
      void fly(inout vec3 p, inout vec3 v, float t, vec3 k, vec3 w) {
        vec3 vt = w + vec3(0.0, -G / k.y, 0.0);
        vec3 e = exp(-k * t);
        p += vt * t + (v - vt) * (1.0 - e) / k;
        v = vt + (v - vt) * e;
      }
      void main() {
        float tb = floor(uTime / LIFE - seed.x) + seed.x;         // birth time (in lives)
        float age = uTime - tb * LIFE;
        float born = tb * LIFE;
        // wind at birth: gusts + up to ±12° wobble, coherent between neighbours in time
        float gst = 1.0 + uGust * (0.55 * sin(1.1 * born + 6.28 * seed.w) + 0.45 * sin(2.9 * born));
        float wob = uGust * 0.21 * sin(0.7 * born + 3.0 * seed.w);
        vec2 w2 = mat2(cos(wob), -sin(wob), sin(wob), cos(wob)) * uWind * gst;
        vec3 w = vec3(w2.x, 0.0, w2.y);
        float a = 6.2832 * fract(seed.w * 7.13), r = 0.012 + 0.02 * fract(seed.w * 3.7);
        // exit speed ±7 % so the column has no single apex (a flat cap), and a sideways kick at break-up so the top
        // opens into a rounded, feathery plume that falls back around the column
        float v0 = V0 * (0.9 + 0.14 * fract(seed.w * 13.7));
        vec3 p = vec3(0.0), v = vec3(r * cos(a), 1.0, r * sin(a)) * v0;
        // a crosswind loses the jet height: the column breaks up sooner and is slowed harder (the drag grows with
        // the speed relative to the air), so in a 40 km/h bise it tops out near 100 m instead of 140 m
        float W = length(w2);
        float tbk = seed.y / (1.0 + W / 12.0);
        float t1 = min(age, tbk);
        fly(p, v, t1, vec3(KH, K1 + 0.005 * W, KH), w);              // compact column: leans in the wind
        if (age > tbk) {                                             // spray
          float b = 6.2832 * fract(seed.w * 5.31), kick = 1.5 + 5.0 * fract(seed.w * 9.17);
          v += vec3(cos(b) * kick, 0.0, sin(b) * kick);
          fly(p, v, age - tbk, vec3(seed.z), w);
        }
        float spray = step(tbk, age);
        vA = uOn * (p.y > 0.0 ? 1.0 : 0.0) * (1.0 - smoothstep(LIFE * 0.75, LIFE, age)) * (0.4 + 0.4 * (1.0 - spray));
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = vA > 0.0 ? clamp(uScale * (spray > 0.5 ? 2.2 : 2.4) / -mv.z, 1.0, 24.0) : 0.0;
      }`,
    fragmentShader: `
      uniform vec3 uColor; uniform float uLight;
      varying float vA;
      void main() {
        vec2 q = gl_PointCoord - 0.5;
        float d = dot(q, q);
        if (d > 0.25 || vA <= 0.0) discard;
        gl_FragColor = vec4(uColor * uLight, vA * (1.0 - 4.0 * d));
        #include <colorspace_fragment>
      }`,
  });
  const pts = new THREE.Points(geo, mat);
  pts.position.set(x, y, z);
  pts.frustumCulled = false;
  pts.renderOrder = 8;
  scene.add(pts);
  let speed = 0, dir = 0, gust = 0;
  return {
    points: pts,
    /** ws km/h at 10 m (Cointrin), wd ° the wind comes FROM, gustKmh peak gust. Over open water at plume height the
     *  wind is ~1.3 × the 10 m value. */
    setWind(ws, wd, gustKmh) {
      speed = Math.max(0, ws || 0) / 3.6 * 1.3; dir = wd || 0;
      gust = ws > 1 ? Math.max(0.08, Math.min(0.8, ((gustKmh || ws) / ws - 1))) : 0.08;
      const to = (dir + 180) * Math.PI / 180;      // blowing towards; scene x = east, z = south
      U.uWind.value.set(Math.sin(to) * speed, -Math.cos(to) * speed);
      U.uGust.value = gust;
    },
    setOn(on) { U.uOn.value = on ? 1 : 0; pts.visible = !!on; },
    frame(now, sunEl = 30, pixelHeight = 800) {
      U.uTime.value = now / 1000;
      U.uScale.value = pixelHeight * 0.75;
      U.uLight.value = sunEl > 0 ? 1 : 0.85;          // lit at night
    },
    dispose() { scene.remove(pts); geo.dispose(); mat.dispose(); },
  };
}
