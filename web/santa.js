// "Père Noël" mini-game: from the towers of Saint-Pierre cathedral, throw snowballs at Santa's sleigh as it crosses
// the sky over Geneva. Every three hits earn a homing firework rocket.
// Plugs into view3d.js through setGame()/gameCtx(); loaded only when the game is opened.

import { santaFace } from "./santaface.js";

const TOWER = [2500423, 1117453];       // LV95: Saint-Pierre cathedral, on top of the old town, central to the whole city
const RADIUS = 1500;                     // only the city within this distance is drawn while playing (fog hides the edge)
const EYE = 10;                          // eye above the roof: a lookout on the mast, so the flat roof doesn't hide the city (m)
const ROUND = 60;                        // seconds per round
const BALL_V = 320, GRAV = 9.81;         // snowball speed (m/s) and gravity
const HIT_R = 18;                        // hit radius round the sleigh and round the reindeer (m)
const BEST_KEY = "santa-best", MUTE_KEY = "santa-mute";
const PAL = { abyss: 0x031f29, cream: 0xf5e9cf, amber: 0xedb957, orange: 0xb84e25, teal: 0x266c6a, steel: 0x406891 };

export function startSanta(V3, app) {
  const X = V3.gameCtx(), { THREE, scene, camera, controls, canvas } = X;
  const stage = app.stage;
  const coarse = matchMedia("(pointer: coarse)").matches;

  // ---------------------------------------------------------------- where we stand
  const [tx, tz] = X.lv95ToScene(...TOWER);
  const roof = X.roofAt(tx, tz), gTower = X.groundAt(tx, tz);
  const eye = new THREE.Vector3(tx, roof + EYE, tz);
  X.crop({ cx: tx, cz: tz, radius: RADIUS });
  const saved = { cam: V3.getCam(), fov: camera.fov };
  let yaw = 0.57, pitch = 0.08;          // look NNE, over the Arve towards the old town and the Rade

  // ---------------------------------------------------------------- the sleigh (built facing +z)
  const lam = (c, e = 0.35) => new THREE.MeshLambertMaterial({ color: c, emissive: new THREE.Color(c).multiplyScalar(e) });
  const M = {
    red: lam(0xc23a22), trim: lam(PAL.amber), white: lam(0xf9f9f9, 0.5), skin: lam(0xf0c49c),
    brown: lam(0x7a5230), dark: lam(0x2a1a10), sack: lam(0x8a6a3a), nose: lam(0xff2a1a, 1.2), antler: lam(PAL.cream),
  };
  const box = (w, h, l, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), m); o.position.set(x, y, z); return o; };
  const ball = (r, m, x, y, z) => { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8), m); o.position.set(x, y, z); return o; };
  const santa = new THREE.Group(), body = new THREE.Group();
  santa.add(body);
  body.add(
    box(6, 3.2, 9, M.red, 0, 1.6, 0), box(6.4, 0.5, 9.4, M.trim, 0, 3.3, 0), box(6, 3.4, 1.4, M.red, 0, 4.4, -4),
    box(0.5, 0.5, 11, M.trim, -2.6, -0.6, 0.6), box(0.5, 0.5, 11, M.trim, 2.6, -0.6, 0.6),
    box(0.5, 2.2, 0.5, M.trim, -2.6, 0.4, 5.9), box(0.5, 2.2, 0.5, M.trim, 2.6, 0.4, 5.9),
    box(3.4, 3.8, 3, M.red, 0, 5, -1.6), box(3.5, 0.6, 3.1, M.dark, 0, 4.3, -1.6),
    ball(1.25, M.skin, 0, 7.6, -1.5), ball(1.15, M.white, 0, 7.0, -0.7),
    ball(2.4, M.sack, 0, 5, -5.6),
  );
  const hat = new THREE.Mesh(new THREE.ConeGeometry(1.3, 2.6, 10), M.red); hat.position.set(0, 9.3, -1.7); hat.rotation.x = -0.35;
  body.add(hat, ball(0.5, M.white, 0, 10.4, -2.2));
  const deer = [];
  function reindeer(x, z, lead) {
    const g = new THREE.Group(); g.position.set(x, 1.5, z);
    g.add(box(1.6, 1.8, 4, M.brown, 0, 0, 0), box(1, 1.1, 1.8, M.brown, 0, 1.6, 2.4));
    g.add(box(0.25, 1.5, 0.25, M.antler, -0.45, 2.8, 2.1), box(0.25, 1.5, 0.25, M.antler, 0.45, 2.8, 2.1));
    g.add(box(0.9, 0.2, 0.2, M.antler, -0.6, 3.3, 2.1), box(0.9, 0.2, 0.2, M.antler, 0.6, 3.3, 2.1));
    const legs = [];
    for (const [lx, lz] of [[-0.55, 1.4], [0.55, 1.4], [-0.55, -1.4], [0.55, -1.4]]) {
      const leg = new THREE.Group(); leg.position.set(lx, -0.8, lz);
      leg.add(box(0.35, 2, 0.35, M.dark, 0, -1, 0)); g.add(leg); legs.push(leg);
    }
    if (lead) g.add(ball(0.42, M.nose, 0, 1.5, 3.4));
    body.add(g); deer.push({ g, legs, ph: Math.random() * 6 });
  }
  reindeer(-1.8, 10, false); reindeer(1.8, 10, false); reindeer(-1.8, 16, false); reindeer(1.8, 16, false); reindeer(0, 22, true);
  {   // harness
    const L = [];
    for (const d of deer) L.push(0, 2.5, 4.5, d.g.position.x, 2, d.g.position.z + 1);
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(L, 3));
    body.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: PAL.amber })));
  }
  santa.scale.setScalar(2.2); santa.visible = false;
  scene.add(santa);
  const HIT_PTS = [new THREE.Vector3(0, 4, 0), new THREE.Vector3(0, 3, 15)];   // sleigh, reindeer (local, before scale)

  // ---------------------------------------------------------------- particles (snow puffs, smoke, fireworks)
  const NP = 1500, pPos = new Float32Array(NP * 3), pCol = new Float32Array(NP * 3), P = [];
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3)); pGeo.setAttribute("color", new THREE.BufferAttribute(pCol, 3));
  const pts = new THREE.Points(pGeo, new THREE.PointsMaterial({ size: 5 * Math.min(2, devicePixelRatio), sizeAttenuation: false,
    vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  pts.frustumCulled = false; scene.add(pts);
  function emit(pos, vel, col, life, grav = 0, drag = 0) { if (P.length < NP) P.push({ p: pos.clone(), v: vel.clone(), c: new THREE.Color(col), t: 0, life, grav, drag }); }
  const rnd = (a, b) => a + Math.random() * (b - a);
  const sphereDir = () => new THREE.Vector3(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize();
  function puff(pos, n = 40, col = 0xf9f9f9, sp = 18) { for (let k = 0; k < n; k++) emit(pos, sphereDir().multiplyScalar(rnd(0.3, 1) * sp), col, rnd(0.5, 1.1), 6, 1.5); }
  function firework(pos) {
    const cols = [PAL.amber, PAL.cream, 0xff6a3a, 0x58c8c0, 0xffd27a];
    for (let s = 0; s < 3; s++) {
      const c = cols[(Math.random() * cols.length) | 0], o = pos.clone().add(sphereDir().multiplyScalar(s ? 25 : 0));
      for (let k = 0; k < 150; k++) emit(o, sphereDir().multiplyScalar(rnd(45, 70)), c, rnd(1.6, 2.6), 9, 0.9);
    }
    sfx.boom();
  }
  function stepParticles(dt) {
    let n = 0;
    for (let k = P.length - 1; k >= 0; k--) {
      const q = P[k]; q.t += dt;
      if (q.t >= q.life) { P[k] = P[P.length - 1]; P.pop(); continue; }
      q.v.y -= q.grav * dt; q.v.multiplyScalar(Math.max(0, 1 - q.drag * dt)); q.p.addScaledVector(q.v, dt);
    }
    for (const q of P) {
      const f = 1 - q.t / q.life;
      pPos[n * 3] = q.p.x; pPos[n * 3 + 1] = q.p.y; pPos[n * 3 + 2] = q.p.z;
      pCol[n * 3] = q.c.r * f; pCol[n * 3 + 1] = q.c.g * f; pCol[n * 3 + 2] = q.c.b * f; n++;
    }
    pGeo.setDrawRange(0, n);
    pGeo.attributes.position.needsUpdate = pGeo.attributes.color.needsUpdate = true;
  }

  // ---------------------------------------------------------------- sound (WebAudio, made on the fly)
  let ac = null, master = null, muted = localStorage.getItem(MUTE_KEY) === "1";
  function audio() {
    if (ac) return ac;
    try { ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createGain(); master.gain.value = muted ? 0 : 0.5; master.connect(ac.destination); } catch { ac = null; }
    return ac;
  }
  let noiseBuf = null;
  function noise(dur, f0, f1, q, gain, type = "bandpass", pan = 0) {
    if (!audio()) return;
    if (!noiseBuf) { noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const t = ac.currentTime, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), p = ac.createStereoPanner();
    s.buffer = noiseBuf; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); p.pan.value = pan;
    s.connect(f).connect(g).connect(p).connect(master); s.start(t); s.stop(t + dur);
  }
  function tone(freq, dur, gain, type = "sine", at = 0, pan = 0, f1 = freq) {
    if (!audio()) return;
    const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain(), p = ac.createStereoPanner();
    o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    p.pan.value = pan; o.connect(g).connect(p).connect(master); o.start(t); o.stop(t + dur + 0.02);
  }
  const sfx = {
    throw() { noise(0.18, 2500, 600, 1.2, 0.5); },
    splat() { noise(0.16, 900, 200, 0.8, 0.6, "lowpass"); },
    bell(vol, pan) { const b = rnd(0.95, 1.06); for (const [f, g] of [[2093, 1], [3136, 0.5], [5274, 0.3]]) tone(f * b, 0.22, 0.12 * vol * g, "sine", 0, pan); },
    hit() { tone(988, 0.08, 0.14, "square"); tone(1319, 0.25, 0.14, "square", 0.07); },   // 8-bit coin
    rocket() { noise(0.9, 400, 3000, 0.7, 0.4); },
    boom() { noise(1.2, 1200, 60, 0.6, 0.9, "lowpass"); for (let k = 0; k < 14; k++) setTimeout(() => noise(0.05, 4000, 2000, 2, 0.25), 300 + Math.random() * 900); },
    over() { [659, 523, 392, 262].forEach((f, k) => tone(f, 0.22, 0.16, "square", k * 0.2)); },
    fanfare() {   // chiptune "power-up": rising square arpeggio, then a held chord
      [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, k) => tone(f, 0.11, 0.18, "square", k * 0.075));
      for (const f of [1047, 1319, 1568]) tone(f, 0.55, 0.1, "square", 0.55);
    },
  };

  // ---------------------------------------------------------------- overlay
  const el = document.createElement("div");
  el.id = "santa"; el.className = "santa";
  el.innerHTML = `
    <div class="sbar">
      <div class="scol"><span class="slab">SCORE</span><b class="sscore">000000</b>
        <span class="sstreak" title="3 hits = 1 rocket"><i></i><i></i><i></i><em class="srocket" hidden>ROCKET!</em></span></div>
      <div class="scol"><span class="slab">HI-SCORE</span><b class="shi">000000</b></div>
      <div class="scol"><span class="slab">TIME</span><b class="stime">60</b></div>
    </div>
    <div class="sbtnbar"><button class="sbtn smute" type="button"></button><button class="sbtn squit" type="button">QUIT</button></div>
    <div class="scross"></div>
    <div class="sarrow" hidden></div>
    <div class="sperf" hidden></div>
    <div class="sbanner" hidden></div>
    <div class="spops"></div>
    <div class="scard hud"></div>`;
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
    function card(html, buttons) {
    const c = q(".scard");
    c.innerHTML = `${html}<div class="sbtns">${buttons.map(([t, a, cls]) => `<button class="sbtn ${cls || ""}" data-a="${a}" type="button">${t}</button>`).join("")}</div>`;
    c.hidden = false;
    stopFace?.(); stopFace = null;
    const fc = c.querySelector(".sface");
    if (fc) stopFace = santaFace(fc, () => { if (ac && ac.state === "running") { noise(0.5, 900, 80, 0.6, 0.6, "lowpass"); tone(220, 0.3, 0.12, "square", 0, 0, 55); } });
  }
  let stopFace = null;
  q(".scard").addEventListener("click", e => {
    const b = e.target.closest("[data-a]"); if (!b) return;
    e.stopPropagation();
    if (b.dataset.a === "play") { if (ready) newRound(); }
    else if (b.dataset.a === "resume") resume();
    else if (b.dataset.a === "quit") stop();
  });
  // big arcade banner across the screen, and little "+100" pops next to the crosshair
  let toastT = 0;
  function banner(big, small = "", ms = 2200, cls = "") {
    const t = q(".sbanner");
    t.className = `sbanner ${cls}`; t.innerHTML = `<b>${big}</b>${small ? `<span>${small}</span>` : ""}`;
    t.hidden = false; void t.offsetWidth; t.classList.add("go");
    clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, ms);
  }
  const WORDS = ["PAF!", "SPLASH!", "TOUCHÉ!", "POUF!", "SCHPLOUF!", "BIM!", "NICE!"];
  function pop(text, cls = "") {
    const d = document.createElement("div"); d.className = `spop ${cls}`; d.textContent = text;
    d.style.setProperty("--dx", `${rnd(-60, 60)}px`);
    q(".spops").appendChild(d); setTimeout(() => d.remove(), 1100);
  }

  // ---------------------------------------------------------------- game state
  let mode = "intro";                    // intro | fly | play | pause | over
  let score = 0, left = ROUND, streak = 0, rocketReady = false, nextPass = 0, paused = 0;
  const balls = [];
  let pass = null;                       // current flight: {curve, len, speed, u}
  let wobble = 0, last = 0, flyIn = null;

  function hud() {
    const pad = n => String(n * 100).padStart(6, "0");   // arcade points: 100 a snowball, 300 a rocket
    q(".sscore").textContent = pad(score); q(".shi").textContent = pad(Math.max(score, best()));
    const s = Math.max(0, Math.ceil(left)); q(".stime").textContent = String(s).padStart(2, "0");
    q(".stime").classList.toggle("low", s <= 10);
    q(".sstreak").querySelectorAll("i").forEach((d, k) => d.classList.toggle("on", k < streak));
    q(".srocket").hidden = !rocketReady;
  }
  function newPass() {
    const th = rnd(0, Math.PI * 2), R0 = 820, a = th, b = th + Math.PI + rnd(-0.9, 0.9);
    const at = (ang, r, h) => new THREE.Vector3(tx + Math.sin(ang) * r, gTower + h, tz - Math.cos(ang) * r);
    const near = rnd(150, 520), side = rnd(-1, 1) > 0 ? 1 : -1, mid = (a + b) / 2 + side * 0.6;
    const A = at(a, R0, rnd(70, 230)), B = at(b, R0, rnd(70, 230));
    const C1 = at(mid - 0.35, near, rnd(60, 220)), C2 = at(mid + 0.35, near * rnd(0.8, 1.3), rnd(60, 220));
    const curve = new THREE.CubicBezierCurve3(A, C1, C2, B), len = curve.getLength();
    pass = { curve, len, speed: rnd(85, 125), u: 0, bell: 0 };
    santa.visible = true;
  }
  const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), fwd = new THREE.Vector3();
  function hitPoints() { return HIT_PTS.map(p => p.clone().applyMatrix4(santa.matrixWorld)); }
  function segDist(a, b, c) {           // distance from point c to segment ab
    tmp.subVectors(b, a); const l2 = tmp.lengthSq();
    const t = l2 ? Math.max(0, Math.min(1, tmp2.subVectors(c, a).dot(tmp) / l2)) : 0;
    return tmp2.copy(a).addScaledVector(tmp, t).distanceTo(c);
  }

  // ---------------------------------------------------------------- shooting
  const ballGeo = new THREE.SphereGeometry(1.4, 10, 8), ballMat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x8aa0a8 });
  const rocketGeo = new THREE.ConeGeometry(1.1, 5, 8).rotateX(Math.PI / 2), rocketMat = lam(PAL.orange, 0.8);
  function fire() {
    if (mode !== "play") return;
    camera.getWorldDirection(fwd);
    const start = camera.position.clone().addScaledVector(fwd, 3).add(new THREE.Vector3(0, -0.8, 0));
    if (rocketReady) {
      rocketReady = false; hud();
      const m = new THREE.Mesh(rocketGeo, rocketMat); m.position.copy(start); scene.add(m); X.dirty();
      balls.push({ m, v: fwd.clone().multiplyScalar(150), t: 0, rocket: true });
      sfx.rocket();
    } else {
      const m = new THREE.Mesh(ballGeo, ballMat); m.position.copy(start); scene.add(m); X.dirty();
      balls.push({ m, v: fwd.clone().multiplyScalar(BALL_V), t: 0 });
      sfx.throw();
    }
  }
  function removeBall(k) { const b = balls[k]; scene.remove(b.m); balls.splice(k, 1); }
  function scoreHit(where, rocket) {
    score += rocket ? 3 : 1; wobble = 1;
    if (rocket) { firework(where); banner("BOOM!", "+300 · JOYEUX NOËL", 1800, "boom"); }
    else {
      puff(where, 70, 0xf9f9f9, 26); streak++;
      pop(`+100 ${WORDS[(Math.random() * WORDS.length) | 0]}`);
      if (streak >= 3) {
        streak = 0; rocketReady = true;
        banner("ROCKET READY!", coarse ? "TAP TO FIRE" : "PRESS SPACE", 2400, "rocket");
        setTimeout(() => sfx.fanfare(), 250);
      }
    }
    sfx.hit(); hud();
  }
  function miss(where) { if (where) { puff(where, 24, 0xdfe8ea, 10); sfx.splat(); } }   // misses don't reset the rocket counter: any 3 hits earn one

  // ---------------------------------------------------------------- input
  let locked = false, drag = null;
  const look = (dx, dy, k) => { yaw += dx * k; pitch = Math.max(-1.2, Math.min(1.35, pitch - dy * k)); };
  const onMove = e => {
    if (mode !== "play") return;
    if (locked) return look(e.movementX, e.movementY, 0.0022);
    if (drag && drag.id === e.pointerId) { look(-(e.clientX - drag.x), -(e.clientY - drag.y), coarse ? 0.006 : 0.004); drag.moved += Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y); drag.x = e.clientX; drag.y = e.clientY; }
  };
  const onDown = e => {
    if (mode !== "play") return;
    if (locked) { if (e.button === 0) fire(); return; }
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0, t: performance.now() };
  };
  const onUp = e => {
    if (!drag || drag.id !== e.pointerId) return;
    if (mode === "play" && !locked && drag.moved < 10 && performance.now() - drag.t < 400) fire();
    drag = null;
  };
  const onLock = () => {
    const was = locked; locked = document.pointerLockElement === canvas;
    if (was && !locked && mode === "play") pause();
  };
  const KEYS = new Set();
  const onKey = e => {
    if (e.code === "Escape") { if (e.type === "keydown") { if (mode === "play") pause(); else if (mode === "pause") resume(); } e.preventDefault(); return; }
    if (e.code === "KeyP" && e.type === "keydown") { if (perf.dataset.hold) { delete perf.dataset.hold; return; } perfOn = !perfOn; perf.hidden = !perfOn; return; }
    if (e.code === "KeyB" && e.type === "keydown" && !bench) { perfOn = true; perf.hidden = false; bench = { k: 0, t0: 0, sum: 0, n: 0, res: [] }; return; }
    if (e.code === "Space" || e.code === "Enter") {
      if (e.type === "keydown" && !e.repeat) { if (mode === "play") fire(); else if ((mode === "intro" && ready) || mode === "over") newRound(); else if (mode === "pause") resume(); }
      e.preventDefault(); return;
    }
    KEYS.fine = e.shiftKey;
    if (/^Arrow/.test(e.code)) { e.type === "keydown" ? KEYS.add(e.code) : KEYS.delete(e.code); e.preventDefault(); }
  };
  canvas.addEventListener("pointermove", onMove); canvas.addEventListener("pointerdown", onDown);
  addEventListener("pointerup", onUp); addEventListener("pointercancel", onUp);
  document.addEventListener("pointerlockchange", onLock);
  addEventListener("keydown", onKey); addEventListener("keyup", onKey);

  // ---------------------------------------------------------------- flow
  function intro() {
    mode = "intro";
    card(`<h3 class="sjump">SHOOT SANTA!</h3><canvas class="sface" width="384" height="288"></canvas>
      <div class="sload"><div class="sblocks">${"<i></i>".repeat(LOAD_BLOCKS)}</div><p class="sinvite">LOADING...</p></div>`,
      [["START", "play", "on"], ["QUIT", "quit"]]);
    loadUI();
  }
  // loading: fly to the roof, build tiles + shaders, then wait for a run of smooth frames before START unlocks
  const LOAD_BLOCKS = 16, SMOOTH_N = 40, LOAD_MAX = 6000;
  let ready = false, warmed = 0, smooth = 0, shown = 0;
  function progress() {
    if (ready) return 1;
    if (!warmed) return 0.45 * (flyIn ? Math.min(1, (performance.now() - flyIn.t0) / 2200) : 1);
    // smooth frames fill the bar, and so does time, so it keeps moving on a slower machine
    return 0.5 + 0.5 * Math.max(smooth / SMOOTH_N, (performance.now() - warmed) / LOAD_MAX);
  }
  function loadUI() {
    const c = q(".scard"), bl = c.querySelectorAll(".sblocks i"); if (!bl.length) return;
    shown = Math.max(shown, progress());       // the bar never goes backwards
    const n = Math.round(shown * LOAD_BLOCKS);
    bl.forEach((b, k) => b.classList.toggle("on", k < n));
    const go = c.querySelector('[data-a="play"]'); if (go) go.disabled = !ready;
    if (ready) c.querySelector(".sload").innerHTML = `<p class="sinvite">▶ ${coarse ? "TAP START" : "PRESS SPACE"}</p>`;
  }
  function newRound() {
    audio(); ac?.resume?.(); document.activeElement?.blur?.();
    q(".scard").hidden = true; stopFace?.(); stopFace = null;
    score = 0; left = ROUND; streak = 0; rocketReady = false; nextPass = 0.8; pass = null; santa.visible = false;
    for (let k = balls.length - 1; k >= 0; k--) removeBall(k);
    hud(); mode = "play";
  }
  function pause() {
    if (mode !== "play") return;
    mode = "pause"; drag = null; KEYS.clear();
    if (document.pointerLockElement === canvas) document.exitPointerLock?.();
    card(`<h3>PAUSE</h3><p>SCORE ${String(score * 100).padStart(6, "0")}</p>`, [["RESUME", "resume", "on"], ["QUIT", "quit"]]);
  }
  function resume() { if (mode !== "pause") return; q(".scard").hidden = true; mode = "play"; last = 0; }
  function over() {
    mode = "over"; santa.visible = false; pass = null; drag = null; KEYS.clear();
    if (document.pointerLockElement === canvas) document.exitPointerLock?.();
    const rec = score > best(); if (rec) localStorage.setItem(BEST_KEY, String(score));
    card(`<h3 class="sjump">GAME OVER</h3><p>SCORE ${String(score * 100).padStart(6, "0")}</p>
      ${rec ? `<p class="sinvite">NEW HI-SCORE!</p>` : ""}`, [["PLAY AGAIN", "play", "on"], ["QUIT", "quit"]]);
    sfx[rec ? "fanfare" : "over"]();
  }

  // once on the roof (while the start screen shows): make the tiles and compile the sleigh, snowball, rocket and
  // particle shaders, with each of them briefly in view
  function warmUp() {
    camera.getWorldDirection(fwd);
    const at = camera.position.clone().addScaledVector(fwd, 120);
    const was = santa.visible; santa.visible = true; santa.position.copy(at); santa.updateMatrixWorld();
    const b = new THREE.Mesh(ballGeo, ballMat), r = new THREE.Mesh(rocketGeo, rocketMat);
    b.position.copy(at); r.position.copy(at); scene.add(b, r);
    emit(at, new THREE.Vector3(), 0xffffff, 0.01); stepParticles(0);
    X.dirty(); X.warm();
    scene.remove(b, r); santa.visible = was; X.dirty();
  }

  // ---------------------------------------------------------------- per frame (called by view3d instead of the orbit controls)
  const qTarget = new THREE.Quaternion(), eul = new THREE.Euler(0, 0, 0, "YXZ");
  const aim = () => qTarget.setFromEuler(eul.set(pitch, -yaw, 0, "YXZ"));
  flyIn = { t0: performance.now(), p0: camera.position.clone(), q0: camera.quaternion.clone() };
  camera.fov = 60; camera.updateProjectionMatrix();
  intro();
  const arrow = q(".sarrow");
  let stageBox = { width: stage.clientWidth, height: stage.clientHeight };
  const boxRO = new ResizeObserver(() => { stageBox = { width: stage.clientWidth, height: stage.clientHeight }; }); boxRO.observe(stage);
  // frame-time readout: ?debug, or press P during the game
  const perf = q(".sperf"); let perfOn = /[?&]debug\b/.test(location.search), pf = { n: 0, sum: 0, max: 0, t: 0 };
  perf.hidden = !perfOn;
  // B: benchmark. Each setting runs 2.5 s (the first 0.8 s ignored), average frame time shown for each
  const BENCH = [["BASE", []], ["NO INK", ["ink"]], ["NO SHADOW", ["shadows"]], ["NO EDGES", ["edges"]], ["NO TREES", ["trees"]],
    ["NO MSAA", ["msaa"]], ["NO CSS FX", ["css"]], ["HALF RES", ["pixels"]], ["ALL OFF", ["ink", "shadows", "edges", "trees", "css"]]];
  let bench = null;
  function setOpt(name, on) { if (name === "css") el.classList.toggle("nofx", !on); else X.debug(name, on); }
  function benchTick(now, raw) {
    if (!bench) return;
    const b = bench, cur = BENCH[b.k];
    if (!b.t0) { b.t0 = now; for (const o of cur[1]) setOpt(o, false); }
    if (now - b.t0 > 800 && raw) { b.sum += raw; b.n++; }
    if (now - b.t0 > 2500) {
      for (const o of cur[1]) setOpt(o, true);
      b.res.push(`${cur[0]} ${(b.sum / Math.max(1, b.n) * 1000).toFixed(0)}`);
      b.k++; b.t0 = 0; b.sum = 0; b.n = 0;
      if (b.k >= BENCH.length) { perf.textContent = `MS/FRAME · ${b.res.join(" · ")} (P: BACK TO LIVE)`; perf.dataset.hold = "1"; bench = null; return; }
    }
    perf.textContent = `BENCHMARK ${b.k + 1}/${BENCH.length}: ${cur[0]} · ${b.res.join(" · ")}`;
  }
  function perfTick(now, raw) {
    benchTick(now, raw);
    if (!perfOn || !raw || bench || perf.dataset.hold) return;
    pf.n++; pf.sum += raw; pf.max = Math.max(pf.max, raw);
    if (now - pf.t > 1000) {
      const i = X.info();
      const cp = X.cpu();
      perf.textContent = `FPS ${Math.round(pf.n / (pf.sum || 1))} · AVG ${(pf.sum / pf.n * 1000).toFixed(0)}MS · MAX ${(pf.max * 1000).toFixed(0)}MS · CPU ${cp.all.toFixed(1)}MS (DRAW ${cp.render.toFixed(1)}) · CALLS ${i.calls} · TRIS ${(i.triangles / 1e6).toFixed(2)}M · ${innerWidth}x${innerHeight}@${X.pixelRatio()}`;
      pf = { n: 0, sum: 0, max: 0, t: now };
    }
  }
  function tick(now) {
    const raw = last ? (now - last) / 1000 : 0;
    const dt = Math.max(0, Math.min(0.05, raw)); last = now;
    perfTick(now, raw);
    if (!ready && mode === "intro") {
      if (warmed && now - warmed > 150) smooth = raw > 0 && raw < 0.034 ? smooth + 1 : Math.max(0, smooth - 1);
      if (smooth >= SMOOTH_N || (warmed && now - warmed > LOAD_MAX)) { ready = true; if (ac) { tone(1047, 0.12, 0.12, "square"); tone(1568, 0.2, 0.12, "square", 0.1); } }
      loadUI();
    }
    if (flyIn) {
      const k = Math.min(1, (now - flyIn.t0) / 2200), e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
      camera.position.lerpVectors(flyIn.p0, eye, e);
      camera.quaternion.slerpQuaternions(flyIn.q0, aim(), e);
      if (k >= 1) { flyIn = null; warmUp(); warmed = now; }
    } else {
      // arrows: slow at first for fine aiming, faster the longer they are held; Shift keeps it slow
      if (KEYS.size && mode === "play") {
        KEYS.held = (KEYS.held || 0) + dt;
        const v = KEYS.fine ? 0.2 : Math.min(1.6, 0.6 + KEYS.held * 2.2);   // rad/s
        yaw += ((KEYS.has("ArrowRight") ? 1 : 0) - (KEYS.has("ArrowLeft") ? 1 : 0)) * v * dt;
        pitch = Math.max(-1.2, Math.min(1.35, pitch + ((KEYS.has("ArrowUp") ? 1 : 0) - (KEYS.has("ArrowDown") ? 1 : 0)) * v * 0.7 * dt));
      } else KEYS.held = 0;
      camera.position.copy(eye); camera.quaternion.copy(aim());
    }
    // shadows, LOD and sky follow a point on the ground ahead of us
    camera.getWorldDirection(fwd); fwd.y = 0; if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, -1); fwd.normalize();
    // the orbit target stays on the tower: terrain detail (LOD) and the shadow area then stay put while you
    // aim around, instead of rebuilding tiles every time the view turns
    controls.target.set(tx, gTower, tz);

    if (mode === "play") {
      left -= dt; if (left <= 0) { left = 0; hud(); over(); }
      else if (Math.ceil(left) !== Math.ceil(left + dt)) hud();
    }
    const live = mode === "play" ? dt : 0;
    // Santa's flight
    if (live && !pass && (nextPass -= live) <= 0) newPass();
    if (pass) {
      pass.u += pass.speed * live / pass.len;
      if (pass.u >= 1) { pass = null; santa.visible = false; nextPass = rnd(0.6, 1.8); }
      else {
        const p = pass.curve.getPointAt(pass.u), t = pass.curve.getTangentAt(pass.u);
        santa.position.copy(p); santa.lookAt(p.x + t.x, p.y + t.y * 0.4, p.z + t.z);
        wobble = Math.max(0, wobble - live * 0.8);
        body.rotation.z = Math.sin(now / 90) * 0.5 * wobble + Math.sin(now / 700) * 0.06;
        body.position.y = Math.sin(now / 400) * 1.5;
        for (const d of deer) { const s = Math.sin(now / 110 + d.ph); d.g.position.y = 1.5 + s * 0.5; d.legs.forEach((l, k) => { l.rotation.x = (k < 2 ? s : -s) * 0.7; }); }
        santa.updateMatrixWorld();
        if (live && (pass.bell -= live) <= 0) {   // sleigh bells, louder when close, panned to his side
          pass.bell = rnd(0.09, 0.16);
          const d = p.distanceTo(eye), rel = tmp.copy(p).sub(eye).normalize(), right = tmp2.set(-fwd.z, 0, fwd.x);
          sfx.bell(Math.min(1, 180 / d), Math.max(-1, Math.min(1, rel.dot(right))));
        }
      }
    }
    // snowballs and rockets
    const hp = pass ? hitPoints() : null;
    for (let k = balls.length - 1; k >= 0; k--) {
      const b = balls[k], a = b.m.position.clone(); b.t += live;
      if (b.rocket) {
        if (hp) { const want = tmp.copy(hp[0]).sub(a).normalize().multiplyScalar(b.v.length()); b.v.lerp(want, Math.min(1, 1.6 * live)); }
        b.v.setLength(Math.min(260, b.v.length() + 60 * live));
        b.m.lookAt(a.clone().add(b.v));
        if (live) for (let s = 0; s < 4; s++) emit(a, sphereDir().multiplyScalar(3), s ? 0x9aa7ab : PAL.amber, rnd(0.6, 1.2), -2, 1);
      } else b.v.y -= GRAV * live;
      b.m.position.addScaledVector(b.v, live);
      const z = b.m.position;
      if (hp && hp.some(h => segDist(a, z, h) < (b.rocket ? HIT_R * 1.3 : HIT_R))) { scoreHit(z.clone(), b.rocket); removeBall(k); continue; }
      if (z.y < X.groundAt(z.x, z.z) && b.t > 0.3) { if (b.rocket) firework(z.clone()); miss(z.clone()); removeBall(k); continue; }
      if (b.t > (b.rocket ? 6 : 5)) { if (b.rocket) firework(z.clone()); miss(null); removeBall(k); }
    }
    stepParticles(dt);
    // off-screen pointer towards Santa
    if (pass && mode === "play") {
      const v = tmp.copy(santa.position).project(camera), behind = v.z > 1;
      const off = behind || Math.abs(v.x) > 0.95 || Math.abs(v.y) > 0.95;
      arrow.hidden = !off;
      if (off) {
        let x = v.x, y = v.y; if (behind) { x = -x; y = -y; }
        const ang = Math.atan2(-y, x), r = stageBox, m = 46;
        const s = Math.min((r.width / 2 - m) / Math.abs(Math.cos(ang) || 1e-6), (r.height / 2 - m) / Math.abs(Math.sin(ang) || 1e-6));
        arrow.style.transform = `translate(${r.width / 2 + Math.cos(ang) * s}px, ${r.height / 2 + Math.sin(ang) * s}px) translate(-50%, -50%) rotate(${ang}rad)`;
      }
    } else arrow.hidden = true;
  }
  V3.setGame(tick);
  if (/[?&]debug\b/.test(location.search)) window.__santa = { santa, eye, fire, tick, aim: (y, p) => { yaw = y; pitch = p; }, state: () => ({ mode, score, streak, rocketReady, pass: !!pass, balls: balls.length, parts: P.length }) };

  // ---------------------------------------------------------------- leave
  let stopped = false;
  function stop() {
    if (stopped) return; stopped = true;
    if (document.pointerLockElement === canvas) document.exitPointerLock?.();
    canvas.removeEventListener("pointermove", onMove); canvas.removeEventListener("pointerdown", onDown);
    removeEventListener("pointerup", onUp); removeEventListener("pointercancel", onUp);
    document.removeEventListener("pointerlockchange", onLock);
    removeEventListener("keydown", onKey); removeEventListener("keyup", onKey);
    clearTimeout(toastT);
    V3.setGame(null); X.crop(null);
    for (const o of [santa, pts, ...balls.map(b => b.m)]) {
      scene.remove(o);
      o.traverse(n => { n.geometry?.dispose(); });
    }
    for (const m of [...Object.values(M), ballMat, rocketMat, pts.material]) m.dispose();
    camera.fov = saved.fov; camera.updateProjectionMatrix();
    V3.setCam(saved.cam);
    stopFace?.(); boxRO.disconnect();
    el.remove(); document.body.classList.remove("santa-on");
    ac?.close?.();
    app.onExit?.();
  }
  return { stop };
}
