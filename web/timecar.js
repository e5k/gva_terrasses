// The time-travel car of the street shooter: a stainless-steel coupé with gull-wing doors, parked on the Plaine de
// Plainpalais. Walk up to it and get in (third person); at 100 km/h the coil on the rear deck discharges, a white
// flash, and you are in Geneva in 1840 (oldgeneva.js), still inside its walls, or back in today's city.
// Get out to walk the old streets (fountains heal); the villains only live in the present. Plugs into shooter.js;
// everything here is disposed with the game.

const JUMP = 100 / 3.6;            // m/s: the speed that throws you through time
const ACC = 8.5, BRAKE = 13, REV = 6, VMAX = 60, GRIP = 0.23, CAR_L = 4.2, CAR_W = 1.86;

export function startTimecar(o) {
  const { X, THREE, scene, camera, controls, vox, toon, PAL, snd, emit, burst, flash, TOUCH } = o;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rnd = (a, b) => a + Math.random() * (b - a);
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

  // ---------------------------------------------------------------- model (forward = +z, up = +y)
  const C = { steel: 0xc3c8cb, steelD: 0x9aa1a6, black: 0x17191b, glass: 0x1d2b33, red: 0xc23a22, light: 0xf5e9cf,
    seat: 0x4a3426, coil: 0x6fd6ff, coilD: 0x2c6f8c, hub: 0xd8dcde, vent: 0x3b3f42 };
  const bodyV = [
    [-0.93, 0.3, -2.1, 0.93, 0.78, 2.1, C.steel],                                    // tub
    [-0.935, 0.3, -2.1, 0.935, 0.4, 2.1, C.black],                                   // rubbing strip
    [-0.94, 0.26, 2.06, 0.94, 0.5, 2.18, C.black], [-0.94, 0.26, -2.18, 0.94, 0.5, -2.06, C.black],   // bumpers
    [-0.86, 0.56, 2.1, -0.5, 0.7, 2.12, C.light], [0.5, 0.56, 2.1, 0.86, 0.7, 2.12, C.light],          // headlamps
    [-0.9, 0.56, -2.12, -0.42, 0.72, -2.1, C.red], [0.42, 0.56, -2.12, 0.9, 0.72, -2.1, C.red],       // tail lamps
    [-0.3, 0.6, -2.13, 0.3, 0.66, -2.1, C.black],
    [-0.78, 0.78, 0.9, 0.78, 0.8, 2.0, C.steelD],                                    // bonnet seam
    [-0.36, 1.12, -1.0, 0.36, 1.17, 0.9, C.steel],                                   // roof spine (the doors hinge on it)
    [-0.72, 0.8, 0.86, 0.72, 1.12, 0.92, C.glass],                                   // windscreen
    [-0.8, 0.78, -1.02, 0.8, 1.12, -0.94, C.glass],                                  // rear window
    [-0.8, 0.5, -0.8, -0.12, 0.62, 0.4, C.seat], [0.12, 0.5, -0.8, 0.8, 0.62, 0.4, C.seat],           // seats
    [-0.8, 0.62, -0.95, -0.12, 1.02, -0.75, C.seat], [0.12, 0.62, -0.95, 0.8, 1.02, -0.75, C.seat],
    [-0.12, 0.5, -0.6, 0.12, 0.72, 0.7, C.black],                                    // console
    [-0.75, 0.78, 0.62, 0.75, 0.92, 0.86, C.black],                                  // dash
    // the rear deck: louvres and the coil that does the job
    ...[0, 1, 2, 3, 4].map(k => [-0.78, 0.78, -2.0 + k * 0.17, 0.78, 0.83, -1.92 + k * 0.17, C.black]),
    [-0.55, 0.8, -1.5, 0.55, 0.98, -1.12, C.coilD],
    [-0.62, 0.92, -1.46, -0.5, 1.12, -1.16, C.vent], [0.5, 0.92, -1.46, 0.62, 1.12, -1.16, C.vent],
    [-0.62, 0.42, -2.24, -0.36, 0.68, -2.12, C.vent], [0.36, 0.42, -2.24, 0.62, 0.68, -2.12, C.vent],  // vents
  ];
  const wheelV = ([x0, x1], [z0, z1]) => [[x0, 0, z0, x1, 0.62, z1, C.black], [x0 < 0 ? x0 - 0.01 : x1, 0.2, z0 + 0.15, x0 < 0 ? x0 : x1 + 0.01, 0.42, z1 - 0.15, C.hub]];
  const wheelsV = [...wheelV([-0.98, -0.74], [1.12, 1.72]), ...wheelV([0.74, 0.98], [1.12, 1.72]),
    ...wheelV([-0.98, -0.74], [-1.72, -1.12]), ...wheelV([0.74, 0.98], [-1.72, -1.12])];
  // a gull-wing door, hinged on the roof spine (its own origin), for the right side; the left one is mirrored
  const doorV = s => [
    [0, -0.05, 0, 0.44, 0, 1.9, C.steel],              // roof panel
    [0.42, -0.36, 0, 0.45, -0.03, 1.9, C.glass],         // window
    [0.43, -0.82, 0, 0.58, -0.34, 1.9, C.steel],         // lower door skin
    [0.42, -0.6, 0.1, 0.43, -0.4, 1.8, C.seat],          // trim, seen when open
  ].map(([x0, y0, z0, x1, y1, z1, c]) => s > 0 ? [x0, y0, z0, x1, y1, z1, c] : [-x1, y0, z0, -x0, y1, z1, c]);
  const mat = toon({ emissive: 0x606060 });
  const rig = new THREE.Group(), tilt = new THREE.Group();
  const body = new THREE.Mesh(vox([...bodyV, ...wheelsV]), mat);
  const doors = [1, -1].map(s => {
    const g = new THREE.Group(); g.position.set(s * 0.36, 1.16, -0.95);
    const m = new THREE.Mesh(vox(doorV(s)), mat); m.castShadow = true; g.add(m); g.userData.s = s; return g;
  });
  // the coil glow: brighter with speed, white at the jump
  const glowMat = new THREE.MeshBasicMaterial({ color: C.coil, transparent: true, opacity: 0.5, depthWrite: false });
  const glow = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.12, 0.3), glowMat); glow.position.set(0, 1.0, -1.31);
  body.castShadow = true;
  tilt.add(body, glow, ...doors); rig.add(tilt); scene.add(rig);

  // parked on the Plaine de Plainpalais, nose to the old town: a long open run to the north
  const SPOT = { x: 1630, z: 2900, head: 0 };
  const p = new THREE.Vector3(SPOT.x, 0, SPOT.z);
  let head = SPOT.head, v = 0, steer = 0, door = 1, camYaw = head, charge = 0, armedJump = true, trailT = 0, bumpT = 0;
  let state = "off", armed = true;
  const camP = new THREE.Vector3(), tmp = new THREE.Vector3();
  function place() {
    const fy = o.surfaceAt(p.x + Math.sin(head) * 1.4, p.z - Math.cos(head) * 1.4), by = o.surfaceAt(p.x - Math.sin(head) * 1.4, p.z + Math.cos(head) * 1.4);
    p.y = (fy + by) / 2;
    rig.position.copy(p); rig.rotation.y = Math.PI - head;
    tilt.rotation.x = -Math.atan2(fy - by, 2.8);
    for (const d of doors) d.rotation.z = d.userData.s * door * 1.75;
    X.dirty();
  }
  place();

  // ---------------------------------------------------------------- HUD
  const hud = document.createElement("div");
  hud.className = "tchud"; hud.hidden = true;
  hud.innerHTML = `
    <div class="sbar"><div class="scol"><span class="slab">VITESSE</span><b class="tcv">000</b></div>
      <div class="scol"><span class="slab">DESTINATION</span><b class="tcdest">1840</b></div>
      <div class="scol"><span class="slab">FLUX</span><span class="sblocks tcflux">${"<i></i>".repeat(10)}</span></div></div>
    <p class="skhelp">${TOUCH ? "" : "W GAZ · S FREIN · A/D VOLANT · E SORTIR · 100 KM/H = SAUT DANS LE TEMPS"}</p>
    ${TOUCH ? `<div class="skpad l"><button class="sbtn" data-k="left" type="button">&lt;</button><button class="sbtn" data-k="right" type="button">&gt;</button></div>
    <div class="skpad r"><button class="sbtn" data-k="brake" type="button">FREIN</button><button class="sbtn big" data-k="gas" type="button">GAZ</button></div>
    <button class="sbtn skout" data-k="out" type="button">SORTIR</button>` : ""}`;
  o.el.appendChild(hud);
  const hq = s => hud.querySelector(s);
  const IN = { gas: false, brake: false, left: false, right: false };
  if (TOUCH) for (const b of hud.querySelectorAll("[data-k]")) {
    const k = b.dataset.k;
    b.addEventListener("pointerdown", e => { e.preventDefault(); e.stopPropagation(); if (k === "out") leave(); else IN[k] = true; });
    for (const ev of ["pointerup", "pointercancel", "pointerleave"]) b.addEventListener(ev, () => { if (IN[k] !== undefined) IN[k] = false; });
  }
  const dest = () => (o.past() ? "2026" : String(o.year));
  function hudUp() {
    const kmh = Math.abs(v) * 3.6;
    hq(".tcv").textContent = String(Math.round(kmh)).padStart(3, "0");
    hq(".tcdest").textContent = dest();
    const n = Math.min(10, Math.floor(kmh / 10));
    hq(".tcflux").querySelectorAll("i").forEach((i, k) => i.classList.toggle("on", k < n));
  }

  // ---------------------------------------------------------------- sound: engine drone + the jump
  let eng = null;
  function engine(on) {
    const ac = snd.audio(); if (!ac) return;
    if (on && !eng) {
      const a = ac.createOscillator(), b = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain();
      a.type = "sawtooth"; b.type = "square"; b.detune.value = 7; f.type = "lowpass"; f.frequency.value = 500; g.gain.value = 0;
      a.connect(f); b.connect(f); f.connect(g).connect(snd.master()); a.start(); b.start(); eng = { a, b, f, g };
    } else if (!on && eng) {
      eng.g.gain.setTargetAtTime(0, ac.currentTime, 0.05); eng.a.stop(ac.currentTime + 0.3); eng.b.stop(ac.currentTime + 0.3); eng = null;
    }
  }
  const sfx = {
    door() { snd.noise(0.25, 900, 300, 1, 0.35, "bandpass"); snd.tone(140, 0.12, 0.08, "square", 0.15, 0, 90); },
    bump(k) { snd.noise(0.25, 500, 80, 1, 0.5 * k, "lowpass"); snd.tone(70, 0.15, 0.2 * k, "square", 0, 0, 40); },
    jump() {
      snd.tone(220, 0.6, 0.18, "sawtooth", 0, 0, 1760); snd.noise(1.2, 6000, 200, 0.7, 0.9, "lowpass", 0, 0.45);
      [1047, 784, 523, 392].forEach((f, k) => snd.tone(f, 0.2, 0.12, "square", 0.6 + k * 0.08));
    },
    nope() { snd.tone(196, 0.25, 0.14, "square", 0, 0, 98); },
  };

  // ---------------------------------------------------------------- getting in and out
  function offer() {
    state = "pick"; o.setMode("carpick"); o.unlock();
    const to = o.past() ? "RETOUR EN 2026" : `GENEVE EN ${o.year} · LA VILLE DANS SES REMPARTS`;
    o.card(`<h3 class="sjump">MACHINE A VOYAGER DANS LE TEMPS</h3>
      <p>DESTINATION: ${to}</p><p class="shelp">ROULE A 100 KM/H: LA BOBINE FAIT LE RESTE</p>`, [["MONTER", "tc:drive", "on"], ["RETOUR", "tc:back"]]);
  }
  function choose(a) {
    snd.audio();
    if (a === "drive") drive();
    else if (a === "back") { state = "off"; armed = false; o.resume(); }
  }
  function drive() {
    state = "drive"; o.setMode("drive"); o.hideCard(); o.hands(false); o.unlock();
    o.el.classList.add("skating", "driving"); hud.hidden = false;
    v = 0; steer = 0; charge = 0; armedJump = true; camYaw = head;
    camP.set(p.x - Math.sin(head) * 7, p.y + 3, p.z + Math.cos(head) * 7);
    sfx.door(); engine(true); hudUp();
    o.banner("CONTACT!", TOUCH ? "GAZ · 100 KM/H = SAUT DANS LE TEMPS" : "W GAZ · 100 KM/H = SAUT DANS LE TEMPS", 2400, "rocket");
  }
  function leave() {
    if (state !== "drive") return;
    if (Math.abs(v) > 2) { sfx.nope(); o.pop("FREINE D'ABORD!"); return; }
    state = "off"; armed = false; v = 0; engine(false); sfx.door();
    o.el.classList.remove("skating", "driving"); hud.hidden = true; o.hands(true);
    o.place(p.x - Math.cos(head) * 2.2, p.z - Math.sin(head) * 2.2, head);
    o.resume();
  }

  // ---------------------------------------------------------------- driving
  const corners = [[-0.9, 2.05], [0.9, 2.05], [-0.9, -2.05], [0.9, -2.05], [0, 2.1], [-0.92, 0], [0.92, 0]];
  function fits(x, z, h, y0) {
    const s = Math.sin(h), c = Math.cos(h);
    for (const [a, b] of corners) {
      const px = x + s * b + c * a, pz = z - c * b + s * a;       // b along the heading, a to the right
      if (!o.free(px, pz)) return false;
      if (Math.abs(o.surfaceAt(px, pz) - y0) > 1.6) return false;   // a kerb is fine, a quay wall is not
    }
    return true;
  }
  function step(dt) {
    const K = o.keys;
    const gas = K.has("KeyW") || K.has("ArrowUp") || IN.gas, brk = K.has("KeyS") || K.has("ArrowDown") || IN.brake;
    const want = ((K.has("KeyD") || K.has("ArrowRight") || IN.right) ? 1 : 0) - ((K.has("KeyA") || K.has("ArrowLeft") || IN.left) ? 1 : 0);
    steer += (want - steer) * Math.min(1, dt * 5);
    if (gas) v += (v >= 0 ? ACC * (1 - v / VMAX) : BRAKE) * dt;
    else if (brk) v -= (v > 0.3 ? BRAKE : REV * 0.6) * dt;
    v -= v * 0.03 * dt + Math.sign(v) * Math.min(Math.abs(v), 0.8 * dt) * (gas || brk ? 0 : 1);
    v = clamp(v, -REV, VMAX);
    head = wrap(head + steer * v * GRIP / (1 + v * v / 700) * dt);
    const nx = p.x + Math.sin(head) * v * dt, nz = p.z - Math.cos(head) * v * dt;
    if (fits(nx, nz, head, p.y)) { p.x = nx; p.z = nz; }
    else {
      const k = Math.min(1, Math.abs(v) / 12);
      if (Math.abs(v) > 4 && bumpT <= 0) { sfx.bump(0.4 + k); o.shake(0.25 * k); if (Math.abs(v) > 9) o.pop(["BOUM!", "AIE!", "LA CARROSSERIE!"][(Math.random() * 3) | 0]); bumpT = 0.4; }
      v = -v * 0.25;
    }
    bumpT -= dt;
    // the jump: hold 100 km/h for a moment
    const kmh = Math.abs(v) * 3.6;
    if (v < 50 / 3.6) armedJump = true;
    if (armedJump && v >= JUMP) { charge += dt; if (charge > 0.35) jump(); } else charge = Math.max(0, charge - dt);
  }
  // a good landing spot: open ground joined to the rest of the city (never a rampart, a bastion's pocket or a roof),
  // the car fits and the road is clear for a few car lengths ahead
  function clear(x, z, h) {
    const y0 = o.surfaceAt(x, z);
    if (!fits(x, z, h, y0)) return false;
    for (const b of [-1.8, 0, 1.8]) if (!o.good(x + Math.cos(h) * b * 0.5, z + Math.sin(h) * b * 0.5)) return false;
    for (let d = 4; d <= 16; d += 4) {
      const ax = x + Math.sin(h) * d, az = z - Math.cos(h) * d;
      if (!o.good(ax, az) || Math.abs(o.surfaceAt(ax, az) - y0) > 1.6) return false;
    }
    return true;
  }
  function land() {
    if (!o.good) return;
    const hs = [head, head + Math.PI / 2, head - Math.PI / 2, head + Math.PI];
    for (let d = 0; d <= 160; d += 2) {
      const n = Math.max(1, Math.round(d * Math.PI / 2));             // about one try every 4 m round the ring
      for (let k = 0; k < n; k++) {
        const t = k / n * 2 * Math.PI, x = p.x + Math.cos(t) * d, z = p.z + Math.sin(t) * d;
        for (const h of hs) if (clear(x, z, h)) {
          if (d > 0 || h !== head) v *= 0.5;                          // a jolt on the way down
          p.x = x; p.z = z; head = h; camYaw = h; return;
        }
      }
    }
    p.x = SPOT.x; p.z = SPOT.z; head = camYaw = SPOT.head; v = 0;        // nothing near: back on the Plaine
  }
  function jump() {
    armedJump = false; charge = 0; trailT = 1.6;
    const coil = tmp.set(0, 1.0, -1.3).applyMatrix4(rig.matrixWorld);
    burst(coil.x, coil.y - 1, coil.z, [C.coil, 0xffffff, PAL.amber], 90, 7);
    flash(0xffffff, 0.95); sfx.jump(); o.shake(0.5);
    o.jump();                                         // the city changes under the wheels
    land();
    place();
    o.banner(o.past() ? `GENEVE · ${o.year}` : "GENEVE · 2026", o.past() ? "LES SAVOYARDS ATTAQUENT! · M: CARTE" : "RETOUR AU PRESENT", 3200, "rocket");
    hudUp();
  }
  function trails(dt) {
    if (trailT <= 0) return;
    trailT -= dt;
    for (const a of [-0.86, 0.86]) for (let k = 0; k < 3; k++) {
      const b = -1.4 - k * 0.5, x = p.x + Math.sin(head) * b + Math.cos(head) * a, z = p.z - Math.cos(head) * b + Math.sin(head) * a;
      emit(x + rnd(-0.1, 0.1), o.surfaceAt(x, z) + 0.15, z + rnd(-0.1, 0.1), 0, rnd(0.4, 1.4), 0, Math.random() < 0.5 ? PAL.orange : PAL.amber, rnd(0.8, 1.6), -0.6, false);
    }
  }
  function cam(dt) {
    const target = v < -0.5 ? head : head;
    camYaw += wrap(target - camYaw) * Math.min(1, dt * 3);
    const back = 7.5 + Math.abs(v) * 0.06, hgt = 2.9;
    tmp.set(p.x - Math.sin(camYaw) * back, p.y + hgt, p.z + Math.cos(camYaw) * back);
    camP.lerp(tmp, Math.min(1, dt * 6));
    camP.y = Math.max(camP.y, o.surfaceAt(camP.x, camP.z) + 1.0);
    camera.position.copy(camP); camera.lookAt(p.x, p.y + 1.1, p.z); camera.updateMatrixWorld();
    controls.target.set(p.x + Math.sin(camYaw) * 60, p.y, p.z - Math.cos(camYaw) * 60);
  }
  let hudT = 0;
  function tick(dt, now) {
    if (state !== "drive") return;
    door = Math.max(0, door - dt * 1.6);
    const n = Math.ceil(dt / 0.01);
    for (let k = 0; k < n; k++) step(dt / n);
    place(); trails(dt); cam(dt);
    const sp = Math.abs(v) / JUMP;
    glowMat.opacity = 0.35 + 0.6 * Math.min(1, sp) * (0.75 + 0.25 * Math.sin(now / 40));
    if (sp > 0.8 && Math.random() < dt * 30 * sp) {
      const c = tmp.set(rnd(-0.5, 0.5), 1.05, -1.3).applyMatrix4(rig.matrixWorld);
      emit(c.x, c.y, c.z, rnd(-2, 2), rnd(1, 3), rnd(-2, 2), Math.random() < 0.7 ? C.coil : 0xffffff, rnd(0.15, 0.35), 4, false);
    }
    if (eng) { const ac = snd.audio(); const f = 45 + Math.abs(v) * 6; eng.a.frequency.setTargetAtTime(f, ac.currentTime, 0.05); eng.b.frequency.setTargetAtTime(f * 1.5, ac.currentTime, 0.05); eng.f.frequency.setTargetAtTime(380 + Math.abs(v) * 40, ac.currentTime, 0.05); eng.g.gain.setTargetAtTime(0.05 + Math.min(0.06, Math.abs(v) * 0.003), ac.currentTime, 0.05); }
    if ((hudT -= dt) <= 0) { hudT = 0.08; hudUp(); }
    o.sync(p.x, p.z, p.y, camYaw);
  }
  // parked: doors up, a faint hum; walking up to it offers a ride
  function pickup(dt, now, pl, canTake) {
    if (state !== "off") return;
    if (door < 1) { door = Math.min(1, door + dt * 1.2); place(); }
    glowMat.opacity = 0.3 + 0.15 * Math.sin(now / 300);
    const d = Math.hypot(p.x - pl.x, p.z - pl.z);
    if (d > 7) armed = true;
    if (d < 3.4 && armed && canTake) offer();
  }
  function key(e) {
    const down = e.type === "keydown";
    if (state === "pick") {
      if (!down) return;
      if (e.code === "Digit1" || e.code === "Enter" || e.code === "Space" || e.code === "KeyE") choose("drive");
      else if (e.code === "Escape" || e.code === "Digit2") choose("back");
      e.preventDefault(); return;
    }
    if (state !== "drive") return;
    if ((e.code === "Escape" || e.code === "KeyE") && down) { leave(); e.preventDefault(); }
  }
  return {
    pickup, tick, choose, key, leave, drive,
    driving: () => state === "drive",
    blur() { for (const k in IN) IN[k] = false; },
    dot: () => ({ x: p.x, z: p.z }),
    debug: () => ({ state, x: +p.x.toFixed(1), z: +p.z.toFixed(1), y: +p.y.toFixed(2), head: +head.toFixed(2), kmh: Math.round(Math.abs(v) * 3.6), charge }),
    setInput(k, on) { IN[k] = on; },
    teleport(x, z, h, speed = 0) { p.x = x; p.z = z; head = h; v = speed; place(); },
    land() { land(); place(); return { x: p.x, z: p.z, head }; },
    dispose() {
      engine(false); scene.remove(rig);
      body.geometry.dispose(); for (const d of doors) d.children[0].geometry.dispose();
      glow.geometry.dispose(); glowMat.dispose(); hud.remove();
    },
  };
}
