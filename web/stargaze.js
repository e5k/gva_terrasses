// Stargazing at Parc Trembley, inside the street shooter: a telescope and a blanket on the lawn. Walk onto them and
// you sit down in the grass; night falls on the app's date, the sky turns (faster on demand), shooting stars cross it
// (catch one for a wish), constellation figures and names switch on and off, and the telescope zooms in (Jupiter shows
// its four big moons). E stands you back up, in the afternoon, with the villains where you left them.
//
// Self-contained: shooter.js creates it, calls tick() every frame (true = we own the camera this frame), mapDot() for
// the minimap and dispose() on exit. The sky itself is sky3d.js (stars, moon, planets, figures).

import { solarPosition, localMinuteToUTC } from "./engine.js";
import { lower, SKY_D } from "./sky3d.js";

const SPOT = [2498975, 1119395];        // LV95: open lawn of the Parc Trembley, ~30 m from the nearest crown
const SIT = 0.95, FOV = 70, ZOOMS = [70, 24, 6, 1.2];
const SPEEDS = [30, 600];               // sky time per real time: a slow turn, or the whole night in a minute
// meteor showers (approximate dates, MMDD) with their radiants (J2000 deg): inside the window most shooting stars
// fly away from the radiant, and more of them near the peak
const SHOWERS = [
  { name: "QUADRANTIDES", from: 101, to: 105, peak: 103, ra: 230, de: 49 },
  { name: "LYRIDES", from: 416, to: 425, peak: 422, ra: 271, de: 34 },
  { name: "PERSEIDES", from: 717, to: 824, peak: 812, ra: 48, de: 58 },
  { name: "ORIONIDES", from: 1002, to: 1107, peak: 1021, ra: 95, de: 16 },
  { name: "LEONIDES", from: 1106, to: 1130, peak: 1117, ra: 152, de: 22 },
  { name: "GEMINIDES", from: 1204, to: 1217, peak: 1214, ra: 112, de: 33 },
];
const WISHES = [
  "UNE TERRASSE AU SOLEIL EN DECEMBRE", "PAS DE BISE DEMAIN", "LE LEMAN A 24 DEGRES", "UN TRAM 12 A L'HEURE",
  "UNE PLACE AUX BAINS DES PAQUIS", "LE JET D'EAU RIEN QUE POUR MOI", "UNE FONDUE SANS FIN", "LE SALEVE SANS NUAGES",
  "UN VELO QUI NE SE FAIT PAS VOLER", "UNE BIERE FRAICHE AU BORD DU RHONE", "PLUS JAMAIS DE NAZIS", "UN LOYER RAISONNABLE",
];
const strip = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
const hhmm = m => { m = ((Math.round(m) % 1440) + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; };

// the stargazing HUD's own styles (kept here so the feature stays in one file); same 8-bit look as the shooter
const CSS = `
.santa.shoot.stars .smap,.santa.shoot.stars .shealth,.santa.shoot.stars .sweap,.santa.shoot.stars .sbar,
.santa.shoot.stars .stouch,.santa.shoot.stars .sstick{display:none!important}
.santa.shoot.stars .scross{opacity:.45;width:14px;height:14px}
.santa .sgaze{position:absolute;left:0;right:0;bottom:18px;display:flex;flex-direction:column;align-items:center;gap:10px;text-align:center}
.santa .sgaze p{margin:0;font:10px/1.5 var(--px);color:var(--cream);text-shadow:2px 2px 0 #031f29}
.santa .sgaze .sgaim{color:#8fb3c2;min-height:15px}
.santa .sgbtns{display:flex;flex-wrap:wrap;gap:10px;justify-content:center}
.santa .sgeye{position:absolute;inset:0;--r:min(44vh,44vw);
  background:radial-gradient(circle at 50% 50%,transparent 0 var(--r),#5a4a2a calc(var(--r) + 1px) calc(var(--r) + 5px),#031f29 calc(var(--r) + 6px))}
.santa.shoot.touch .sgaze{bottom:10px}
.santa.shoot.touch .sgaze .sbtn{font-size:11px;padding:10px 12px}
`;

export function createStargaze(G) {
  if (!document.getElementById("stargaze-css")) {
    const st = document.createElement("style"); st.id = "stargaze-css"; st.textContent = CSS; document.head.appendChild(st);
  }
  const { X, V3, el, game, TOUCH } = G, { THREE, scene, camera, canvas, sky } = X;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ---------------------------------------------------------------- the spot: telescope on its tripod + a blanket
  const [x0, z0] = X.lv95ToScene(...SPOT), [sx, sz] = G.nearestReach(Math.round(x0), Math.round(z0));
  const gy = G.surfaceAt(sx, sz);
  const C = G.COL, brass = 0xc8a14a;
  const blanket = [];
  for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++)   // 1.8 x 1.2 m check, orange and cream
    blanket.push([-0.9 + i * 0.3, 0, -0.6 + j * 0.3, -0.6 + i * 0.3, 0.03, -0.3 + j * 0.3, (i + j) % 2 ? C.orange : C.cream]);
  const tripod = [
    [-0.03, 0, -0.03, 0.03, 1.15, 0.03, C.gun], [-0.4, 0, -0.03, -0.34, 0.9, 0.03, C.gun], [0.34, 0, -0.03, 0.4, 0.9, 0.03, C.gun],
    [-0.03, 0, 0.34, 0.03, 0.9, 0.4, C.gun], [-0.08, 1.1, -0.08, 0.08, 1.22, 0.08, C.gunL],
  ];
  const tube = [                          // along +z, pivot at the origin
    [-0.09, -0.09, -0.55, 0.09, 0.09, 0.75, C.steel], [-0.1, -0.1, 0.62, 0.1, 0.1, 0.78, brass], [-0.1, -0.1, -0.56, 0.1, 0.1, -0.48, brass],
    [-0.025, -0.025, -0.75, 0.025, 0.025, -0.56, C.gun], [-0.035, 0.09, -0.2, 0.035, 0.16, 0.25, C.gunL],
  ];
  const group = new THREE.Group(); group.position.set(sx, gy, sz);
  const mat = G.toon({ emissive: 0x6a6a6a });
  const mBlanket = new THREE.Mesh(G.vox(blanket), mat), mTripod = new THREE.Mesh(G.vox(tripod), mat), mTube = new THREE.Mesh(G.vox(tube), mat);
  mBlanket.position.set(0, 0.01, 1.2); mTripod.position.set(0, 0, 0); mTube.position.set(0, 1.25, 0);
  mTube.rotation.order = "YXZ"; mTube.rotation.set(-0.7, 2.6, 0);
  for (const m of [mBlanket, mTripod, mTube]) { m.castShadow = true; group.add(m); }
  scene.add(group);
  const seat = new THREE.Vector3(sx, gy + SIT, sz + 1.2);     // where you sit, on the blanket

  // ---------------------------------------------------------------- shooting stars: camera-facing ribbons on the sky
  const NM = 6, mPos = new Float32Array(NM * 4 * 3), mUV = new Float32Array(NM * 4 * 2), mA = new Float32Array(NM * 4), mIdx = [];
  for (let i = 0; i < NM; i++) { const b = 4 * i; mIdx.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  const mGeo = new THREE.BufferGeometry();
  mGeo.setAttribute("position", new THREE.BufferAttribute(mPos, 3)); mGeo.setAttribute("uv", new THREE.BufferAttribute(mUV, 2));
  mGeo.setAttribute("aA", new THREE.BufferAttribute(mA, 1)); mGeo.setIndex(mIdx);
  const mMat = new THREE.ShaderMaterial({
    uniforms: { uCol: { value: new THREE.Color(0xf5e9cf) } },
    vertexShader: `attribute float aA; varying vec2 vUv; varying float vA;
      void main() { vUv = uv; vA = aA; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec3 uCol; varying vec2 vUv; varying float vA;
      void main() {
        float a = vA * pow(vUv.x, 1.8) * (1.0 - smoothstep(0.55, 1.0, abs(vUv.y * 2.0 - 1.0)));
        if (a < 0.01) discard;
        gl_FragColor = vec4(mix(uCol, vec3(1.0), vUv.x * vUv.x), a);
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const meteorMesh = new THREE.Mesh(mGeo, mMat); meteorMesh.frustumCulled = false; meteorMesh.renderOrder = -1; meteorMesh.visible = false;
  scene.add(meteorMesh);
  // Jupiter's moons in the telescope: four small points
  const jGeo = new THREE.BufferGeometry(); jGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(12), 3));
  const jPts = new THREE.Points(jGeo, new THREE.PointsMaterial({ color: 0xf5e9cf, size: 3, sizeAttenuation: false, depthWrite: false, fog: false, transparent: true }));
  jPts.frustumCulled = false; jPts.visible = false; jPts.renderOrder = -1; scene.add(jPts);

  // ---------------------------------------------------------------- HUD (small DOM strip; the eyepiece mask only while zoomed)
  const hudEl = document.createElement("div"); hudEl.className = "sgaze"; hudEl.hidden = true;
  hudEl.innerHTML = `<p class="sginfo"></p><p class="sgaim"></p>
    <div class="sgbtns">
      <button class="sbtn" data-g="fig" type="button">${TOUCH ? "" : "C "}CONSTELLATIONS</button>
      <button class="sbtn" data-g="zoom" type="button">${TOUCH ? "" : "Z "}LUNETTE</button>
      <button class="sbtn" data-g="time" type="button">${TOUCH ? "" : "T "}TEMPS</button>
      ${TOUCH ? `<button class="sbtn" data-g="wish" type="button">VOEU!</button>` : ""}
      <button class="sbtn" data-g="up" type="button">${TOUCH ? "" : "E "}SE LEVER</button>
    </div>`;
  const eyepiece = document.createElement("div"); eyepiece.className = "sgeye"; eyepiece.hidden = true;
  el.appendChild(eyepiece); el.appendChild(hudEl);
  const hq = s => hudEl.querySelector(s);
  hudEl.addEventListener("click", e => {
    const b = e.target.closest("[data-g]"); if (!b || !S.on) return;
    e.stopPropagation(); act(b.dataset.g);
  });
  hudEl.addEventListener("pointerdown", e => e.stopPropagation());

  // ---------------------------------------------------------------- state
  const S = { on: false, t: 0, minute: 0, night: 0, saved: 900, speed: 0, zoom: 0, fov: FOV, yaw: 0, pitch: 0.55, wishes: 0,
    away: true, hinted: false, nextMeteor: 2, shower: null, sent: 0, from: null, leaving: 0, aimT: 0 };
  const meteors = [];
  const keys = new Set();

  function showerOn(date) {
    const md = +date.slice(5, 7) * 100 + +date.slice(8, 10);
    return SHOWERS.find(s => md >= s.from && md <= s.to) || null;
  }
  // first minute after dusk when the sun is 18° under the horizon (or the darkest minute of a short June night)
  function nightStart(date) {
    let best = 1320, low = 99;
    for (let m = 16 * 60; m <= 26 * 60; m += 5) {
      const el = solarPosition(localMinuteToUTC(date, m)).el;
      if (el < -18) return m;
      if (el < low) { low = el; best = m; }
    }
    return best;
  }

  function enter() {
    const clk = X.clock(); if (!clk.date) return;
    S.on = true; S.t = 0; S.leaving = 0; S.saved = clk.minute; S.date = clk.date;
    S.night = S.minute = nightStart(clk.date); S.speed = 0; S.zoom = 0; S.fov = FOV;
    S.from = camera.position.clone();
    S.yaw = Math.PI; S.pitch = 0.05;                       // facing south, then the head tips back
    S.shower = showerOn(clk.date); S.nextMeteor = 1.5;
    game.mode = "stars"; game.hide();
    el.classList.add("stars"); hudEl.hidden = false;
    G.flash(0x031f29, 0.9);
    V3.setTime(S.minute);
    sky.setFigures(S.figs ?? false);
    const sh = S.shower, peak = sh && Math.abs(+S.date.slice(5, 7) * 100 + +S.date.slice(8, 10) - sh.peak) <= 1;
    G.banner("NUIT AU PARC TREMBLEY", sh ? `ETOILES FILANTES: LES ${sh.name}${peak ? " (MAXIMUM!)" : ""}` : "ALLONGE DANS L'HERBE... ATTRAPE UNE ETOILE FILANTE", 3200, "rocket");
    G.tone?.(523, 0.3, 0.06, "sine"); G.tone?.(784, 0.5, 0.05, "sine", 0.25);
    info();
  }
  function leave() {
    if (!S.on) return;
    S.on = false; meteors.length = 0; meteorMesh.visible = false; jPts.visible = false; eyepiece.hidden = true; hudEl.hidden = true;
    el.classList.remove("stars");
    S.figs = sky.figures(); sky.setFigures(false);
    V3.setTime(S.saved);
    camera.fov = FOV; camera.updateProjectionMatrix();
    // stand up beside the blanket, looking back over the park
    game.pl.x = sx + 2.4; game.pl.z = sz + 2.6; game.yaw = S.yaw; game.pitch = 0;
    game.show(); game.mode = "play"; S.away = false;
    G.flash(0xf5e9cf, 0.35);
    G.banner("DEBOUT!", S.wishes ? `${S.wishes} VOEU${S.wishes > 1 ? "X" : ""} EN POCHE` : "LA VILLE T'ATTEND", 1600);
    if (!TOUCH) canvas.requestPointerLock?.();
  }
  function act(a) {
    if (a === "fig") { sky.setFigures(!sky.figures()); info(); }
    else if (a === "zoom") { S.zoom = (S.zoom + 1) % ZOOMS.length; info(); }
    else if (a === "time") { S.speed = (S.speed + 1) % SPEEDS.length; info(); }
    else if (a === "up") leave();
    else if (a === "wish") wish(null);
  }
  const rate = () => S.fov < 30 ? 1 : SPEEDS[S.speed];
  function info() {
    hq(".sginfo").textContent = `PARC TREMBLEY · ${hhmm(S.minute)} · TEMPS X${rate()} · VOEUX ${S.wishes}`;
    hudEl.querySelector('[data-g="fig"]').classList.toggle("on", sky.figures());
    hudEl.querySelector('[data-g="zoom"]').classList.toggle("on", S.zoom > 0);
    hudEl.querySelector('[data-g="time"]').classList.toggle("on", S.speed > 0);
  }

  // ---------------------------------------------------------------- shooting stars
  const tA = new THREE.Vector3(), tB = new THREE.Vector3(), tC = new THREE.Vector3(), axis = new THREE.Vector3();
  function spawnMeteor() {
    const fire = Math.random() < 0.08;
    let start = null, dir = null;
    if (S.shower && Math.random() < 0.75) {             // shower member: flies along a great circle away from the radiant
      const R = sky.toScene(S.shower.ra, S.shower.de, new THREE.Vector3());
      for (let k = 0; k < 20 && !start; k++) {
        const off = rnd(8, 50) * Math.PI / 180, around = rnd(0, Math.PI * 2);
        const perp = new THREE.Vector3(1, 0, 0).cross(R); if (perp.lengthSq() < 1e-6) perp.set(0, 0, 1).cross(R);
        perp.normalize().applyAxisAngle(R, around);
        const p = R.clone().applyAxisAngle(perp, off);
        if (p.y < Math.sin(18 * Math.PI / 180)) continue;
        start = p; dir = perp;                            // rotation axis: carries the point away from R
      }
    }
    if (!start) {
      const az = rnd(0, Math.PI * 2), e = rnd(22, 75) * Math.PI / 180;
      start = new THREE.Vector3(Math.sin(az) * Math.cos(e), Math.sin(e), -Math.cos(az) * Math.cos(e));
      const t1 = new THREE.Vector3(0, 1, 0).cross(start).normalize(), t2 = start.clone().cross(t1);
      const a = rnd(0, Math.PI * 2), tan = t1.multiplyScalar(Math.cos(a)).addScaledVector(t2, Math.sin(a) - 0.6).normalize();
      dir = start.clone().cross(tan).normalize();         // rotation axis for a great circle through start along tan
    }
    const len = (fire ? rnd(25, 45) : rnd(8, 24)) * Math.PI / 180;
    meteors.push({ start, axis: dir, len, dur: fire ? rnd(1.4, 2.2) : rnd(0.45, 1.0), t: 0, fire, w: fire ? 9 : rnd(2.5, 4.5), caught: false });
    if (meteors.length > NM) meteors.shift();
  }
  // head and tail directions at time t
  function meteorAt(m, head, tail) {
    const k = m.t / m.dur, hk = k * m.len, tk = Math.max(0, hk - m.len * (0.25 + 0.25 * Math.min(1, k * 2)));
    head.copy(m.start).applyAxisAngle(m.axis, hk); tail.copy(m.start).applyAxisAngle(m.axis, tk);
    return k;
  }
  function stepMeteors(dt) {
    const dip = sky.info().dip, D = SKY_D * 0.9, c = camera.position;
    const pxW = 2 * D * Math.tan(camera.fov * Math.PI / 360) / Math.max(1, canvas.clientHeight);   // world size of a pixel
    let n = 0;
    for (let i = meteors.length - 1; i >= 0; i--) { meteors[i].t += dt; if (meteors[i].t > meteors[i].dur) meteors.splice(i, 1); }
    for (const m of meteors) {
      const k = meteorAt(m, tA, tB);
      lower(tA, dip, tA).multiplyScalar(D).add(c); lower(tB, dip, tB).multiplyScalar(D).add(c);
      const env = Math.min(1, k * 6) * Math.min(1, (1 - k) * 4) * (m.caught ? 1.6 : 1);
      tC.subVectors(tA, tB); axis.subVectors(tA, c).cross(tC).normalize().multiplyScalar(m.w * pxW / 2);
      const b = 4 * n;
      mPos.set([tB.x - axis.x * 0.3, tB.y - axis.y * 0.3, tB.z - axis.z * 0.3, tA.x - axis.x, tA.y - axis.y, tA.z - axis.z,
        tA.x + axis.x, tA.y + axis.y, tA.z + axis.z, tB.x + axis.x * 0.3, tB.y + axis.y * 0.3, tB.z + axis.z * 0.3], 3 * b);
      mUV.set([0, 0, 1, 0, 1, 1, 0, 1], 2 * b);
      mA.fill(env * (m.fire ? 1 : 0.85), b, b + 4);
      n++;
    }
    for (let k = n; k < NM; k++) mA.fill(0, 4 * k, 4 * k + 4);
    mGeo.attributes.position.needsUpdate = mGeo.attributes.uv.needsUpdate = mGeo.attributes.aA.needsUpdate = true;
    meteorMesh.visible = n > 0;
  }
  // a wish: a shooting star near the crosshair (or the tap) while it still burns
  const pv = new THREE.Vector3();
  function wish(at) {
    const r = canvas.getBoundingClientRect(), px = at ? at[0] : r.width / 2, py = at ? at[1] : r.height / 2;
    const dip = sky.info().dip, lim = Math.max(70, r.height * 0.16);
    let best = null, bd = lim;
    for (const m of meteors) {
      if (m.caught) continue;
      meteorAt(m, tA, tB);
      for (const v of [tA, tB, tC.addVectors(tA, tB).normalize()]) {
        pv.copy(lower(v, dip, pv)).multiplyScalar(SKY_D * 0.9).add(camera.position).project(camera);
        if (pv.z > 1) continue;
        const d = Math.hypot((pv.x + 1) / 2 * r.width - px, (1 - pv.y) / 2 * r.height - py);
        if (d < bd) { bd = d; best = m; }
      }
    }
    if (!best) return false;
    best.caught = true; S.wishes++;
    const pts = best.fire ? 20 : 5;
    game.score(pts);
    G.banner(best.fire ? "BOLIDE! VOEU EXAUCE!" : "VOEU EXAUCE!", WISHES[Math.floor(Math.random() * WISHES.length)], 2600, best.fire ? "rocket" : "");
    G.pop(`+${pts * 100}`, "big");
    [1047, 1319, 1568, 2093].forEach((f, k) => G.tone?.(f, 0.18, 0.06, "sine", k * 0.07));
    info(); return true;
  }

  // ---------------------------------------------------------------- input (only while sitting)
  const onMove = e => {
    if (!S.on) return;
    const k = 0.0022 * S.fov / FOV;
    if (document.pointerLockElement === canvas) look(e.movementX, e.movementY, k);
    else if (drag && e.pointerId === drag.id) { look(e.clientX - drag.x, e.clientY - drag.y, k * 2.6); drag.x = e.clientX; drag.y = e.clientY; drag.moved += 1; }
  };
  let drag = null;
  const onDown = e => {
    if (!S.on) return;
    if (TOUCH || e.pointerType === "touch") { drag = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, moved: 0 }; return; }
    if (document.pointerLockElement !== canvas) { canvas.requestPointerLock?.(); return; }
    if (e.button === 0) wish(null);
    if (e.button === 2) act("zoom");
  };
  const onUp = e => {
    if (!S.on || !drag || e.pointerId !== drag.id) return;
    const r = canvas.getBoundingClientRect();
    if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 10) wish([e.clientX - r.left, e.clientY - r.top]);   // a tap: wish there
    drag = null;
  };
  const onWheel = e => { if (!S.on) return; S.fov = clamp(S.fov * (e.deltaY > 0 ? 1.15 : 1 / 1.15), ZOOMS.at(-1), FOV); S.zoom = -1; };
  const onCtx = e => { if (S.on) e.preventDefault(); };
  function look(dx, dy, k) { S.yaw += dx * k; S.pitch = clamp(S.pitch - dy * k, -0.35, 1.52); }
  const onKey = e => {
    if (!S.on) return;
    const down = e.type === "keydown";
    if (/^Arrow/.test(e.code)) { down ? keys.add(e.code) : keys.delete(e.code); return; }
    if (!down || e.repeat) return;
    if (e.code === "KeyC") act("fig");
    else if (e.code === "KeyZ") act("zoom");
    else if (e.code === "KeyT") act("time");
    else if (e.code === "KeyE" || e.code === "Escape") act("up");
    else if (e.code === "Space" || e.code === "Enter") wish(null);
  };
  canvas.addEventListener("pointermove", onMove); canvas.addEventListener("pointerdown", onDown);
  addEventListener("pointerup", onUp); canvas.addEventListener("wheel", onWheel, { passive: true }); canvas.addEventListener("contextmenu", onCtx);
  addEventListener("keydown", onKey); addEventListener("keyup", onKey);

  // ---------------------------------------------------------------- per frame
  const qv = new THREE.Quaternion(), eul = new THREE.Euler(0, 0, 0, "YXZ"), eye = new THREE.Vector3();
  let setT = 0;
  function aimText() {               // what the telescope points at: moon, planet (Jupiter with its moons), or nothing
    camera.getWorldDirection(tC);
    const bodies = sky.bodies(localMinuteToUTC(S.date, S.minute)), lim = S.fov * Math.PI / 180 * 0.35;
    let best = null, bd = lim;
    for (const b of bodies) { const a = tC.angleTo(b.dir); if (a < bd) { bd = a; best = b; } }
    jPts.visible = false;
    if (!best) return S.fov < 30 ? "PAS GRAND-CHOSE ICI... ESSAIE LA LUNE OU UNE PLANETE" : "";
    if (best.moons && S.fov < 15) {
      const P = jGeo.attributes.position, dip = sky.info().dip;
      best.moons.forEach((m, i) => { lower(m.dir, dip, tA).multiplyScalar(SKY_D * 0.965).add(camera.position); P.setXYZ(i, tA.x, tA.y, tA.z); });
      P.needsUpdate = true; jPts.visible = true;
      return `JUPITER ET SES LUNES: ${best.moons.map(m => strip(m.name)).join(" · ")}`;
    }
    const extra = best.name === "Lune" ? ` · ECLAIREE A ${Math.round(sky.info().moonFrac * 100)}%` : best.name === "Saturne" && S.fov < 15 ? " · ET SES ANNEAUX (IMAGINE-LES)" : "";
    return `${strip(best.name)}${extra}`;
  }
  function tick(dt, now) {
    if (!S.on) {
      // the telescope's tube sweeps slowly, like a little motorised mount
      mTube.rotation.y = 2.6 + Math.sin(now / 4000) * 0.5; mTube.rotation.x = -0.7 + Math.sin(now / 5300) * 0.15;
      if (game.mode !== "play") return false;
      const d = Math.hypot(game.pl.x - sx, game.pl.z - (sz + 0.6));
      if (d > 6) S.away = true;
      if (!S.hinted && d < 70) { S.hinted = true; G.banner("UN TELESCOPE DANS L'HERBE...", "VA T'ASSEOIR SUR LA COUVERTURE", 2400); }
      if (d < 1.9 && S.away) enter();
      return false;
    }
    S.t += dt;
    game.fade(dt);
    // sit down: from standing to the blanket in 1.2 s, then the head tips back towards the sky
    const k = Math.min(1, S.t / 1.2), e = k * k * (3 - 2 * k);
    eye.lerpVectors(S.from, seat, e);
    if (S.t < 2.2) S.pitch = Math.max(S.pitch, 0.05 + 0.6 * Math.min(1, Math.max(0, (S.t - 0.6) / 1.6)) ** 2);
    S.yaw += ((keys.has("ArrowRight") ? 1 : 0) - (keys.has("ArrowLeft") ? 1 : 0)) * 1.1 * dt * S.fov / FOV;
    S.pitch = clamp(S.pitch + ((keys.has("ArrowUp") ? 1 : 0) - (keys.has("ArrowDown") ? 1 : 0)) * 0.8 * dt * S.fov / FOV, -0.35, 1.52);
    camera.position.copy(eye);
    camera.quaternion.copy(qv.setFromEuler(eul.set(S.pitch, -S.yaw, 0, "YXZ")));
    // zoom: presets with Z, free with the wheel; the eyepiece mask below 30°
    if (S.zoom >= 0) S.fov += (ZOOMS[S.zoom] - S.fov) * Math.min(1, dt * 5);
    if (Math.abs(camera.fov - S.fov) > 0.01) { camera.fov = S.fov; camera.updateProjectionMatrix(); }
    eyepiece.hidden = S.fov > 30;
    camera.updateMatrixWorld();
    // the sky turns: time flows at x30 or x600 (real time in the telescope, so the target stays in view); past dawn a new night starts
    S.minute += dt * rate() / 60;
    if ((setT -= dt) <= 0) {
      setT = rate() > 30 ? 0.05 : 0.5;
      if (solarPosition(localMinuteToUTC(S.date, S.minute)).el > -9 && S.minute > S.night + 60) {
        S.minute = S.night; G.banner("UNE NOUVELLE NUIT", "", 1400);
      }
      V3.setTime(S.minute); info();
    }
    // shooting stars: one every few seconds (more in a shower, most at its peak)
    if ((S.nextMeteor -= dt) <= 0) {
      spawnMeteor();
      const md = +S.date.slice(5, 7) * 100 + +S.date.slice(8, 10), peak = S.shower && Math.abs(md - S.shower.peak) <= 1;
      S.nextMeteor = (peak ? rnd(0.6, 3) : S.shower ? rnd(1.5, 5) : rnd(2.5, 8)) / (S.speed ? 1.6 : 1);
      if (Math.random() < 0.12) S.nextMeteor = rnd(0.1, 0.4);   // sometimes two close together
    }
    stepMeteors(dt);
    if ((S.aimT -= dt) <= 0) { S.aimT = 0.2; hq(".sgaim").textContent = S.fov < 30 ? aimText() : (jPts.visible = false, sky.figures() ? "" : "C: LES CONSTELLATIONS"); }
    // controls target: something ahead on the ground, so shadows and the city detail follow the view
    X.controls.target.set(eye.x + Math.sin(S.yaw) * 120, eye.y, eye.z - Math.cos(S.yaw) * 120);
    return true;
  }

  return {
    tick,
    /** minimap: the telescope shows within 150 m */
    mapDot(dot) { if (Math.hypot(sx - game.pl.x, sz - game.pl.z) < 150) dot(sx, sz, "#8fb3c2", 4); },
    active: () => S.on,
    debug: { aimAt: d => { S.yaw = Math.atan2(d.x, -d.z); S.pitch = Math.asin(d.y); }, bodies: () => sky.bodies(localMinuteToUTC(S.date, S.minute)), enter: () => { game.pl.x = sx; game.pl.z = sz + 0.6; S.away = true; S.from = null; enter(); }, leave, spawnMeteor, meteors, S, wish, spot: [sx, sz], meteorMesh, mPos, mA },
    dispose() {
      if (S.on) { sky.setFigures(false); camera.fov = FOV; camera.updateProjectionMatrix(); }
      canvas.removeEventListener("pointermove", onMove); canvas.removeEventListener("pointerdown", onDown);
      removeEventListener("pointerup", onUp); canvas.removeEventListener("wheel", onWheel); canvas.removeEventListener("contextmenu", onCtx);
      removeEventListener("keydown", onKey); removeEventListener("keyup", onKey);
      scene.remove(group, meteorMesh, jPts);
      for (const m of [mBlanket, mTripod, mTube]) m.geometry.dispose();
      mGeo.dispose(); mMat.dispose(); jGeo.dispose(); jPts.material.dispose();
      hudEl.remove(); eyepiece.remove();
    },
  };
}
