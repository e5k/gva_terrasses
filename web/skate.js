// Skate mode for the street shooter: a skateboard waits on the deck of the Plainpalais skatepark (skatepark.js).
// Walk onto it and pick your ride: the skateboard lets you ride the real bowls (regular stance, third person);
// the scooter is game over. Ollie (Space), kickflip (F), spins in the air, grinds on the rails and the ledge,
// combos. The villains wait in the streets while you skate. Plugs into shooter.js; everything here is disposed
// with the game.

const G = 9.8, POP = 3.9, PUSH = 4.2, PUSH_MAX = 7.5, BRAKE = 7, TURN = 2.6, SPIN = 6.8;
const BEST_KEY = "skate-best";

export function startSkate(o) {
  const { X, THREE, scene, camera, controls, vox, toon, COL, PAL, snd, emit, burst, flash, TOUCH } = o;
  const park = X.skatepark;
  const H = (x, z) => park.heightAt(x, z) ?? X.groundAt(x, z);
  const nTmp = new THREE.Vector3();
  const normal = (x, z, out = nTmp) => park.inside(x, z) ? park.normalAt(x, z, out) : out.set(0, 1, 0);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rnd = (a, b) => a + Math.random() * (b - a);
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

  // ---------------------------------------------------------------- models (forward = +z, up = +y, +x = rider's back)
  const C = { deck: PAL.orange, stripe: PAL.amber, grip: 0x1b1d1f, truck: 0xb9c0c4, wheel: 0xf5e9cf, hood: 0x266c6a, hoodD: 0x1d5452,
    jeans: 0x3d5a78, shoe: 0xf4f1e8, sole: 0xc23a22, skin: 0xf0c49c, beanie: 0xedb957, hair: 0x4a3220, black: 0x15181a };
  const boardV = [
    [-0.1, 0.1, -0.4, 0.1, 0.125, 0.4, C.deck], [-0.1, 0.11, 0.4, 0.1, 0.135, 0.47, C.deck], [-0.1, 0.11, -0.47, 0.1, 0.135, -0.4, C.deck],
    [-0.04, 0.099, -0.3, 0.04, 0.101, 0.3, C.stripe],
    [-0.097, 0.125, -0.4, 0.097, 0.13, 0.4, C.grip], [-0.097, 0.135, 0.4, 0.097, 0.14, 0.46, C.grip], [-0.097, 0.135, -0.46, 0.097, 0.14, -0.4, C.grip],
    [-0.085, 0.06, 0.23, 0.085, 0.1, 0.29, C.truck], [-0.085, 0.06, -0.29, 0.085, 0.1, -0.23, C.truck],
    ...[[0.23, 0.29], [-0.29, -0.23]].flatMap(([a, b]) => [[-0.13, 0, a, -0.085, 0.065, b, C.wheel], [0.085, 0, a, 0.13, 0.065, b, C.wheel]]),
  ];
  // regular stance: left foot at the nose, so the rider faces the right-hand side of the way he rides (-x)
  const legsV = [
    [-0.15, 0.13, 0.15, 0.07, 0.21, 0.26, C.shoe], [-0.15, 0.13, 0.15, 0.07, 0.15, 0.26, C.sole],      // left shoe, front
    [-0.15, 0.13, -0.27, 0.07, 0.21, -0.16, C.shoe], [-0.15, 0.13, -0.27, 0.07, 0.15, -0.16, C.sole],  // right shoe, back
    [-0.05, 0.21, 0.15, 0.05, 0.57, 0.25, C.jeans], [-0.05, 0.21, -0.26, 0.05, 0.57, -0.16, C.jeans],  // shins
    [-0.06, 0.55, 0.06, 0.06, 0.92, 0.22, C.jeans], [-0.06, 0.55, -0.22, 0.06, 0.92, -0.07, C.jeans],  // thighs
  ];
  const upperV = [
    [-0.08, 0.86, -0.17, 0.08, 1.0, 0.17, C.jeans],                                                     // hips
    [-0.12, 0.98, -0.18, 0.12, 1.42, 0.18, C.hood], [-0.125, 1.0, -0.06, -0.12, 1.2, 0.06, C.hoodD],     // hoodie + pocket
    [0.12, 1.2, -0.14, 0.15, 1.42, 0.14, C.hoodD],                                                     // hood on the back
    [-0.06, 1.28, 0.18, 0.06, 1.38, 0.52, C.hood], [-0.05, 1.27, 0.52, 0.05, 1.37, 0.6, C.skin],        // left arm, out front
    [-0.06, 1.22, -0.5, 0.06, 1.32, -0.18, C.hood], [-0.05, 1.21, -0.58, 0.05, 1.31, -0.5, C.skin],     // right arm, out back
    [-0.11, 1.42, -0.11, 0.11, 1.64, 0.11, C.skin], [-0.12, 1.58, -0.12, 0.12, 1.72, 0.12, C.beanie],   // head, beanie
    [-0.125, 1.56, -0.125, 0.125, 1.6, 0.125, C.hoodD], [-0.03, 1.72, -0.03, 0.03, 1.76, 0.03, C.beanie],
    [-0.08, 1.52, 0.11, -0.03, 1.56, 0.115, C.black], [0.0, 1.52, 0.11, 0.05, 1.56, 0.115, C.black],    // eyes, looking ahead
    [0.11, 1.44, -0.11, 0.115, 1.58, 0.11, C.hair],
  ];
  const mat = toon({ emissive: 0x555555 });
  const rig = new THREE.Group(), board = new THREE.Mesh(vox(boardV), mat), body = new THREE.Group();
  const legs = new THREE.Mesh(vox(legsV), mat), upper = new THREE.Mesh(vox(upperV), mat);
  const boardPivot = new THREE.Group(); boardPivot.position.y = 0.12; board.position.y = -0.12; boardPivot.add(board);
  body.add(legs, upper); rig.add(boardPivot, body);
  for (const m of [board, legs, upper]) m.castShadow = true;
  rig.visible = false; scene.add(rig);
  // the board waiting on the deck: spins and floats like the weapons
  const pick = new THREE.Mesh(board.geometry, toon({ emissive: 0x6a6a6a }));
  pick.scale.setScalar(2.2); pick.castShadow = true; scene.add(pick);
  const [pkx, pkz] = park.pickup;
  pick.position.set(pkx, H(pkx, pkz) + 0.6, pkz);
  X.dirty();

  // ---------------------------------------------------------------- HUD (inside the shooter overlay)
  const hud = document.createElement("div");
  hud.className = "skhud"; hud.hidden = true;
  hud.innerHTML = `
    <div class="sbar"><div class="scol"><span class="slab">SKATE</span><b class="sksc">000000</b></div>
      <div class="scol"><span class="slab">COMBO</span><b class="skcombo">-</b></div>
      <div class="scol"><span class="slab">RECORD</span><b class="skbest">000000</b></div></div>
    <p class="skhelp">${TOUCH ? "" : "W POUSSER · S FREINER · A/D TOURNER · ESPACE OLLIE · F KICKFLIP · ESC SORTIR"}</p>
    ${TOUCH ? `<div class="skpad l"><button class="sbtn" data-k="left" type="button">&lt;</button><button class="sbtn" data-k="right" type="button">&gt;</button></div>
    <div class="skpad r"><button class="sbtn" data-k="push" type="button">POUSSE</button><button class="sbtn" data-k="flip" type="button">FLIP</button><button class="sbtn big" data-k="ollie" type="button">OLLIE</button></div>
    <button class="sbtn skout" data-k="out" type="button">SORTIR</button>` : ""}`;
  o.el.appendChild(hud);
  const hq = s => hud.querySelector(s);
  const pad6 = n => String(Math.round(n)).padStart(6, "0");
  let best = +(localStorage.getItem(BEST_KEY) || 0);
  function hudUp() {
    hq(".sksc").textContent = pad6(score); hq(".skbest").textContent = pad6(best);
    hq(".skcombo").textContent = combo.n ? `${combo.sum}x${combo.n}` : "-";
  }
  const IN = { push: false, brake: false, left: false, right: false };
  if (TOUCH) for (const b of hud.querySelectorAll("[data-k]")) {
    const k = b.dataset.k;
    b.addEventListener("pointerdown", e => {
      e.preventDefault(); e.stopPropagation();
      if (k === "ollie") ollie(false); else if (k === "flip") ollie(true); else if (k === "out") leave(); else IN[k] = true;
    });
    for (const ev of ["pointerup", "pointercancel", "pointerleave"]) b.addEventListener(ev, () => { if (IN[k] !== undefined) IN[k] = false; });
  }

  // ---------------------------------------------------------------- pixel pictures for the choice card
  const ART = {
    skate: ["........................", "........................", "........................", "........................",
      "........................", "........................", "XX....................XX", ".XXXXXXXXXXXXXXXXXXXXXX.", "..XXXXXXXXXXXXXXXXXXXX..",
      "....ss............ss....", "...wwww..........wwww...", "...wwww..........wwww..."],
    scoot: ["..................kkkk..", "...................kk...", "...................kk...", "...................kk...",
      "...................kk...", "...................kk...", "...................kk...", "...................kk...", "...XXXXXXXXXXXXXXXXkk...",
      "...XXXXXXXXXXXXXXXXXk...", "..ww..............ww....", "..ww..............ww...."],
  };
  const AC = { X: "#b84e25", s: "#b9c0c4", w: "#f5e9cf", k: "#406891" };
  function drawArt(cv, which, cross) {
    const g = cv.getContext("2d"), u = 5, rows = ART[which]; cv.width = rows[0].length * u + 8; cv.height = rows.length * u + 8;
    rows.forEach((row, r) => [...row].forEach((ch, c) => { if (AC[ch]) { g.fillStyle = AC[ch]; g.fillRect(4 + c * u, 4 + r * u, u, u); } }));
    if (cross) { g.strokeStyle = "#ff4a2a"; g.lineWidth = 6; g.beginPath(); g.moveTo(4, 4); g.lineTo(cv.width - 4, cv.height - 4); g.moveTo(cv.width - 4, 4); g.lineTo(4, cv.height - 4); g.stroke(); }
  }

  // ---------------------------------------------------------------- sound
  let roll = null, grindS = null;
  function loops(on) {
    const ac = snd.audio(); if (!ac) return;
    if (on && !roll) {
      const mk = (type, f, q) => {
        const s = snd.noiseSrc(), fl = ac.createBiquadFilter(), g = ac.createGain(); s.loop = true;
        fl.type = type; fl.frequency.value = f; fl.Q.value = q; g.gain.value = 0; s.connect(fl).connect(g).connect(snd.master()); s.start(); return { s, g, fl };
      };
      roll = mk("lowpass", 420, 0.7); grindS = mk("bandpass", 2600, 5);
    } else if (!on && roll) {
      for (const l of [roll, grindS]) { l.g.gain.setTargetAtTime(0, ac.currentTime, 0.03); l.s.stop(ac.currentTime + 0.2); }
      roll = grindS = null;
    }
  }
  const sfx = {
    pop() { snd.noise(0.06, 3200, 900, 1.2, 0.55, "bandpass"); snd.tone(260, 0.05, 0.12, "square", 0, 0, 120); },
    land(k = 1) { snd.noise(0.14, 700, 120, 1, 0.55 * k, "lowpass"); snd.tone(90, 0.08, 0.14 * k, "square", 0, 0, 50); },
    trick() { [659, 784, 1047].forEach((f, k) => snd.tone(f, 0.07, 0.1, "square", k * 0.05)); },
    bail() { snd.noise(0.3, 500, 90, 1, 0.8, "lowpass"); [330, 247, 196].forEach((f, k) => snd.tone(f, 0.12, 0.13, "square", 0.1 + k * 0.1)); },
    combo() { [523, 659, 784, 1047, 1319].forEach((f, k) => snd.tone(f, 0.09, 0.14, "square", k * 0.06)); },
    nope() { [392, 370, 349, 330].forEach((f, k) => snd.tone(f, 0.28, 0.16, "sawtooth", k * 0.3, 0, k === 3 ? 196 : f)); },
  };

  // ---------------------------------------------------------------- state
  let state = "off";                  // off | pick | ride
  let armed = true;                   // the board can be taken (after you leave, only once you have walked away)
  const p = new THREE.Vector3(), v = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  let head = 0, air = false, airT = 0, spin = 0, flip = -1, lip = false, popped = false, peak = 0, crouch = 0, bailT = 0, fakie = false;
  let grind = null, grindT = 0, score = 0, camYaw = 0, wall = null, hold = false;
  const combo = { n: 0, sum: 0, t: 0, names: [] };
  const camP = new THREE.Vector3();
  const hdir = (a, out) => out.set(Math.sin(a), 0, -Math.cos(a));
  const fwd = new THREE.Vector3(), side = new THREE.Vector3(), tmp = new THREE.Vector3(), gv = new THREE.Vector3(0, -G, 0);
  const TARGETS = [...park.rails, ...park.ledges];

  function offer() {                  // the choice card
    state = "pick"; o.setMode("skatepick"); o.unlock();
    o.card(`<h3 class="sjump">SKATEPARK!</h3><div class="skart"><canvas class="ska"></canvas><canvas class="skb"></canvas></div>
      <p>PLAINPALAIS · CHOISIS TA MONTURE</p>`, [["1 SKATE", "sk:skate", "on"], ["2 TROTTINETTE", "sk:scoot"], ["RETOUR", "sk:back"]]);
    drawArt(o.el.querySelector(".ska"), "skate"); drawArt(o.el.querySelector(".skb"), "scoot");
  }
  function choose(which) {
    snd.audio();
    if (which === "skate") ride();
    else if (which === "scoot") {
      state = "pick"; o.setMode("skatepick"); sfx.nope(); flash(0xff2a1a, 0.4);
      o.card(`<h3 class="sjump">GAME OVER</h3><div class="skart"><canvas class="skb"></canvas></div>
        <p>UNE TROTTINETTE? AU SKATEPARK?</p><p class="sinvite">NON.</p>`, [["REESSAYER", "sk:pick", "on"], ["RETOUR EN VILLE", "sk:back"]]);
      drawArt(o.el.querySelector(".skb"), "scoot", true);
    } else if (which === "pick") offer();
    else if (which === "back") { state = "off"; armed = false; o.resume(); }
  }
  function ride() {
    state = "ride"; o.setMode("skate"); o.hideCard(); o.hands(false); o.unlock();
    o.el.classList.add("skating"); hud.hidden = false; rig.visible = true; pick.visible = false;
    const s = park.start; p.set(s.x, H(s.x, s.z), s.z); v.set(0, 0, 0); head = s.heading; camYaw = head;
    air = false; grind = null; flip = -1; bailT = 0; fakie = false; combo.n = combo.sum = 0; combo.names = [];
    hdir(head, tmp); camP.set(p.x - tmp.x * 5, p.y + 2.6, p.z - tmp.z * 5);
    loops(true); hudUp();
    o.banner("SKATE!", TOUCH ? "POUSSE · OLLIE · FLIP" : "W POUSSER · ESPACE OLLIE · F KICKFLIP", 2200, "rocket");
  }
  function leave() {
    if (state !== "ride") return;
    bank(); state = "off"; armed = false; loops(false);
    o.el.classList.remove("skating"); hud.hidden = true; rig.visible = false; pick.visible = true; o.hands(true);
    o.place(p.x, p.z, head);
    o.resume();
  }

  // ---------------------------------------------------------------- tricks and combos
  function add(name, pts) {
    combo.n++; combo.sum += pts; combo.t = 1.8; combo.names.push(name);
    o.pop(`${name} +${pts}`, pts >= 400 ? "big" : ""); sfx.trick(); hudUp();
  }
  function bank() {
    if (!combo.n) return;
    const total = combo.sum * combo.n;
    if (combo.n > 1) { o.banner(`COMBO x${combo.n}`, `+${total}`, 1500, "rocket"); sfx.combo(); }
    score += total;
    if (total > best) { best = total; localStorage.setItem(BEST_KEY, String(best)); if (combo.n > 1 || total > 500) o.pop("RECORD!", "big"); }
    combo.n = combo.sum = 0; combo.names = []; hudUp();
  }
  function bail(why) {
    bailT = 1.5; combo.n = combo.sum = 0; combo.names = []; grind = null; flip = -1;
    sfx.bail(); o.pop(why, "big"); flash(0xff2a1a, 0.25); hudUp();
    burst(p.x, p.y - 0.5, p.z, [C.hood, C.jeans, C.deck, PAL.cream], 50, 4);
  }
  function ollie(kick) {
    if (state !== "ride" || bailT > 0) return;
    if (grind) { endGrind(); air = true; v.y = Math.max(v.y, 0) + POP * 0.8; popped = true; sfx.pop(); if (kick) flip = 0; return; }
    if (air) { if (kick && flip < 0 && airT < 0.5) flip = 0; return; }   // a late flip, early in the air
    const n = normal(p.x, p.z);
    v.addScaledVector(n, POP); air = true; airT = 0; spin = 0; popped = true; lip = false; peak = p.y; crouch = 0;
    if (kick) flip = 0;
    p.addScaledVector(n, 0.05); sfx.pop();
  }

  // ---------------------------------------------------------------- grinds
  function segPoint(sg, t, out) { return out.set(sg.ax + (sg.bx - sg.ax) * t, sg.ay + (sg.by - sg.ay) * t, sg.az + (sg.bz - sg.az) * t); }
  function tryGrind(prevY) {
    if (v.y > 0) return;
    for (const sg of TARGETS) {
      const dx = sg.bx - sg.ax, dz = sg.bz - sg.az, L2 = dx * dx + dz * dz;
      const t = ((p.x - sg.ax) * dx + (p.z - sg.az) * dz) / L2;
      if (t < 0.02 || t > 0.98) continue;
      segPoint(sg, t, tmp);
      if (Math.hypot(p.x - tmp.x, p.z - tmp.z) > 0.45) continue;
      if (p.y > tmp.y + 0.35 || prevY < tmp.y - 0.08) continue;          // must come down onto it from above
      const L = Math.sqrt(L2), ux = dx / L, uz = dz / L, along = v.x * ux + v.z * uz;
      const dir = Math.abs(along) > 0.3 ? Math.sign(along) : Math.sign(Math.sin(head) * ux - Math.cos(head) * uz) || 1;
      grind = { sg, t, dir, spd: Math.max(2.5, Math.abs(along)), L, ux, uz };
      grindT = 0; air = false; if (flip >= 0 && flip < 0.85) { bail("LE PLATEAU!"); return; }
      landTricks(true); sfx.land(0.6);
      return;
    }
  }
  function endGrind() {
    if (!grind) return;
    const a = Math.abs(Math.sin(head) * grind.ux - Math.cos(head) * grind.uz);
    const name = grind.sg.kind === "ledge" ? (a > 0.6 ? "5-0 MURET" : "SMITH MURET") : (a > 0.6 ? "50-50" : "BOARDSLIDE");
    add(name, Math.round(100 + 300 * grindT) - Math.round(100 + 300 * grindT) % 10);
    v.set(grind.ux * grind.dir * grind.spd, 0, grind.uz * grind.dir * grind.spd);
    grind = null; airT = 0; spin = 0; peak = p.y; lip = false; popped = false;
  }
  function stepGrind(dt) {
    const g = grind, sg = g.sg, slope = (sg.by - sg.ay) / g.L;
    g.spd += (-G * slope * g.dir - 0.5) * dt;   // downhill helps, a little drag
    g.t += g.dir * g.spd * dt / g.L; grindT += dt; combo.t = 1.8;
    if (Math.random() < dt * 40) emit(p.x, p.y + 0.02, p.z, rnd(-1, 1), rnd(0.5, 2), rnd(-1, 1), 0xffd27a, 0.25, 9.8, false);
    if (g.spd < 0.6 || g.t < 0 || g.t > 1) { g.t = clamp(g.t, 0, 1); segPoint(sg, g.t, p); p.y += 0.06; endGrind(); air = true; return; }
    segPoint(sg, g.t, p); p.y += 0.06;
    v.set(g.ux * g.dir * g.spd, slope * g.dir * g.spd, g.uz * g.dir * g.spd);
  }

  // ---------------------------------------------------------------- landing
  function landTricks(onGrind) {
    const n180 = Math.round(Math.abs(spin) / Math.PI - 0.15);
    const parts = [];
    let pts = 0;
    if (lip) { const h = Math.max(0, peak - H(p.x, p.z)); parts.push("AIR"); pts += 150 + Math.round(h * 60) * 5; }
    else if (popped && airT > 0.25) { parts.push("OLLIE"); pts += 100; }
    if (flip >= 0) { parts.push(n180 >= 2 ? "360 FLIP" : "KICKFLIP"); pts += 300; }
    if (n180 >= 1 && !(flip >= 0 && n180 === 2)) { parts.push(String(n180 * 180)); pts += 150 * n180; }
    else if (n180 >= 1) pts += 300;
    if (!parts.length && airT > 0.6) { parts.push("DROP"); pts += 50; }
    flip = -1; lip = false; popped = false; spin = 0;
    if (pts) add((fakie ? "FAKIE " : "") + parts.join(" "), pts);
    else if (!onGrind) combo.t = Math.max(combo.t, 0.3);
  }
  function land(n) {
    const vn = v.dot(n);
    v.addScaledVector(n, -vn);
    air = false;
    if (bailT > 0) return;
    hdir(head, fwd); fwd.addScaledVector(n, -fwd.dot(n)).normalize();
    const sp = v.length();
    if (sp > 1.2) {
      const ang = Math.acos(clamp(fwd.dot(tmp.copy(v).normalize()), -1, 1));
      if (ang > 2.2) { head = wrap(head + Math.PI); fakie = !fakie; }               // landed backwards: ride fakie
      else if (ang > 0.95) { bail("DE TRAVERS!"); return; }
    }
    if (flip >= 0 && flip < 0.85) { bail("LE PLATEAU!"); return; }
    if (vn < -11) { bail("TROP HAUT!"); return; }
    sfx.land(clamp(-vn / 6, 0.3, 1)); crouch = clamp(-vn / 8, 0.2, 0.8);
    landTricks(false);
  }

  // ---------------------------------------------------------------- per frame
  function stepRide(dt) {
    if (bailT > 0) {
      bailT -= dt;
      v.multiplyScalar(Math.max(0, 1 - 3 * dt)); p.addScaledVector(v, dt); p.y = Math.max(p.y - 4 * dt, H(p.x, p.z));
      if (bailT <= 0) { v.set(0, 0, 0); air = false; p.y = H(p.x, p.z); fakie = false; }
      return;
    }
    const turn = ((IN.right || K.has("KeyD") || K.has("ArrowRight")) ? 1 : 0) - ((IN.left || K.has("KeyA") || K.has("ArrowLeft")) ? 1 : 0);
    const push = IN.push || K.has("KeyW") || K.has("ArrowUp"), brake = IN.brake || K.has("KeyS") || K.has("ArrowDown");
    if (grind) { head += turn * 1.5 * dt; stepGrind(dt); return; }
    if (air) {
      airT += dt; v.addScaledVector(gv, dt); v.multiplyScalar(1 - 0.05 * dt);
      const prevY = p.y; p.addScaledVector(v, dt); peak = Math.max(peak, p.y);
      head += turn * SPIN * dt; spin += turn * SPIN * dt;
      if (flip >= 0) flip = Math.min(1, flip + dt / 0.42);
      tryGrind(prevY); if (grind) return;
      const s = H(p.x, p.z);
      if (p.y <= s) { p.y = s; land(normal(p.x, p.z)); }
      return;
    }
    // on the ground: gravity along the slope, push, grip, steer
    const n = normal(p.x, p.z);
    tmp.copy(gv).addScaledVector(n, -gv.dot(n)); v.addScaledVector(tmp, dt);
    v.addScaledVector(n, -v.dot(n));
    hdir(head, fwd); fwd.addScaledVector(n, -fwd.dot(n)).normalize(); side.crossVectors(n, fwd).normalize();
    let vf = v.dot(fwd), vs = v.dot(side);
    vs *= Math.exp(-9 * dt);                                       // wheels grip: the board carves where it points
    if (push && vf < PUSH_MAX && vf > -0.5) vf += PUSH * dt;
    if (brake) vf -= Math.sign(vf) * Math.min(Math.abs(vf), BRAKE * dt);
    vf -= Math.sign(vf) * Math.min(Math.abs(vf), (0.2 + 0.004 * vf * vf) * dt);
    v.copy(fwd).multiplyScalar(vf).addScaledVector(side, vs);
    head += turn * TURN / (1 + Math.abs(vf) / 9) * dt;
    if (vf < -0.4) { head = wrap(head + Math.PI); fakie = !fakie; }     // rolling back down a wall: now riding fakie
    crouch = Math.max(0, crouch - dt * 2);
    // the ledge has square sides: run into it and you stop
    const nx = p.x + v.x * dt, nz = p.z + v.z * dt;
    if (park.onLedge(nx, nz) && H(nx, nz) - p.y > 0.2) {
      const l = park.ledges[0], ux = (l.bx - l.ax) / l.len, uz = (l.bz - l.az) / l.len, along = v.x * ux + v.z * uz;
      v.set(ux * along * 0.8, 0, uz * along * 0.8); if (Math.abs(along) < 1) v.set(0, 0, 0); sfx.land(0.4);
      return;
    }
    // climbing a steep wall: remember it. Reaching the flat deck a moment later = over the coping: an air
    if (n.y < 0.72 && v.y > 1.2) wall = { t: 0, vy: Math.max(v.y, 0.8 * v.length()), nx: n.x, nz: n.z };
    else if (wall && (wall.t += dt) > 0.3) wall = null;
    if (wall && n.y > 0.9 && v.y > -0.5) {
      const hl = Math.hypot(wall.nx, wall.nz) || 1, ix = wall.nx / hl, iz = wall.nz / hl, out = -(v.x * ix + v.z * iz);
      v.x += ix * (out + 0.7); v.z += iz * (out + 0.7);              // keep the run along the wall, drift back in
      v.y = Math.max(wall.vy, 2); wall = null;
      air = true; airT = 0; spin = 0; peak = p.y; popped = false; lip = true; p.y += 0.05;
      return;
    }
    const prevY = p.y; p.addScaledVector(v, dt);
    const s = H(p.x, p.z);
    if (p.y < s) p.y = s;
    else if (p.y - s > 0.09 && v.length() > 2.5) {                 // the ground falls away (a lip, the deck edge): fly
      air = true; airT = 0; spin = 0; peak = p.y; popped = false;
      if (n.y < 0.55 && v.y > 1) {                                  // off a steep wall: an air, straight up and back in
        lip = true; const hx = n.x, hz = n.z, hl = Math.hypot(hx, hz) || 1, out = -(v.x * hx + v.z * hz) / hl;
        if (out > 0) { v.x += hx / hl * out * 0.9; v.z += hz / hl * out * 0.9; }
      }
    } else p.y = s;
    if (prevY - p.y > 0 && Math.random() < dt * v.length() * 0.3) emit(p.x, p.y + 0.03, p.z, rnd(-0.3, 0.3), 0.3, rnd(-0.3, 0.3), 0xd8d2c4, 0.3, 0, false);
  }
  const M4 = new THREE.Matrix4(), bx = new THREE.Vector3(), by = new THREE.Vector3(), bz = new THREE.Vector3();
  function pose(dt, now) {
    // the rig's frame: up = the ground's normal (eases to the sky in the air), forward = where the board points
    const want = air || grind ? tmp.set(0, 1, 0) : normal(p.x, p.z, tmp);
    up.lerp(want, Math.min(1, dt * (air ? 4 : 14))).normalize();
    hdir(head, bz); bz.addScaledVector(up, -bz.dot(up)).normalize(); bx.crossVectors(up, bz).normalize(); by.copy(up);
    M4.makeBasis(bx, by, bz); rig.quaternion.setFromRotationMatrix(M4); rig.position.copy(p);
    // board: nose up at the pop, kickflip round its long axis
    const k = air ? Math.min(1, airT / 0.32) : 1;
    boardPivot.rotation.set(air && popped ? -Math.sin(Math.PI * k) * 0.45 : 0, 0, flip >= 0 ? flip * Math.PI * 2 : 0);
    // body: crouch for the pop and the landing, tuck in the air, fall over in a bail
    const c = bailT > 0 ? 0.5 : air ? 0.35 + 0.25 * Math.sin(Math.min(1, airT / 0.5) * Math.PI) : grind ? 0.3 : crouch;
    legs.scale.y = 1 - 0.32 * c; legs.position.y = 0.13 * 0.32 * c; upper.position.y = -0.79 * 0.32 * c;
    if (bailT > 0) { body.rotation.x = 0; body.rotation.z = Math.min(1.45, (1.5 - bailT) * 6); body.position.set(0.5 * Math.min(1, (1.5 - bailT) * 4), -0.1, 0); boardPivot.rotation.z += (1.5 - bailT) * 9; }
    else { body.rotation.set(0, 0, Math.sin(now / 400) * 0.03 * (air ? 0 : 1)); body.position.set(0, 0, 0); }
  }
  function cam(dt) {
    const sp = Math.hypot(v.x, v.z);
    let target = head;
    if (!air && !grind && sp > 1.5) target = Math.atan2(v.x, -v.z);             // follow the line you ride
    camYaw += wrap(target - camYaw) * Math.min(1, dt * (air ? 1.2 : 3));
    const back = 5.2, hgt = 2.5, sideK = 1.4 * (fakie ? -1 : 1);     // a little to the side the rider faces
    tmp.set(p.x - Math.sin(camYaw) * back + Math.cos(camYaw) * sideK, p.y + hgt, p.z + Math.cos(camYaw) * back + Math.sin(camYaw) * sideK);
    camP.lerp(tmp, Math.min(1, dt * 6));
    camP.y = Math.max(camP.y, H(camP.x, camP.z) + 0.8);
    camera.position.copy(camP); camera.lookAt(p.x, p.y + 0.9, p.z); camera.updateMatrixWorld();
    controls.target.set(p.x + Math.sin(camYaw) * 30, p.y, p.z - Math.cos(camYaw) * 30);
  }
  function tick(dt, now) {
    if (state !== "ride") return;
    const n = Math.ceil(dt / 0.008);                                // small physics steps: steep walls, fast lips
    if (!hold) for (let k = 0; k < n; k++) stepRide(dt / n);
    if (!air && !grind && bailT <= 0 && combo.n && (combo.t -= dt) <= 0) bank();
    pose(dt, now); cam(dt);
    if (roll) {
      const ac = snd.audio(), sp = v.length(), on = !air && !grind && bailT <= 0;
      roll.g.gain.setTargetAtTime(on ? Math.min(0.22, sp * 0.03) : 0, ac.currentTime, 0.05); roll.fl.frequency.setTargetAtTime(250 + sp * 70, ac.currentTime, 0.1);
      grindS.g.gain.setTargetAtTime(grind ? 0.12 : 0, ac.currentTime, 0.03);
    }
    o.sync(p.x, p.z, p.y, camYaw);
  }
  // the board on the deck (called every frame while walking)
  function pickup(dt, now, pl, canTake) {
    if (state !== "off") return;
    pick.rotation.y = now / 600; pick.position.y = H(pkx, pkz) + 0.6 + Math.sin(now / 350) * 0.15;
    const d = Math.hypot(pkx - pl.x, pkz - pl.z);
    if (d < 25 && Math.random() < dt * 8) emit(pkx + rnd(-0.8, 0.8), pick.position.y + rnd(0, 1.2), pkz + rnd(-0.8, 0.8), 0, 1.2, 0, PAL.amber, 0.8, 0, false);
    if (d > 6) armed = true;
    if (d < 2.2 && armed && canTake) offer();
  }
  const K = new Set();
  function key(e) {
    const down = e.type === "keydown";
    if (state === "pick") {
      if (!down) return;
      if (e.code === "Digit1") choose("skate"); else if (e.code === "Digit2") choose("scoot");
      else if (e.code === "Escape") choose("back");
      else if (e.code === "Space" || e.code === "Enter") { const b = o.el.querySelector(".scard .sbtn.on"); if (b) choose(b.dataset.a.slice(3)); }
      e.preventDefault(); return;
    }
    if (state !== "ride") return;
    if (e.code === "Escape") { if (down) leave(); e.preventDefault(); return; }
    if (e.code === "Space") { if (down && !e.repeat) ollie(false); e.preventDefault(); return; }
    if (e.code === "KeyF") { if (down && !e.repeat) ollie(true); return; }
    if (/^(Key[WASD]|Arrow\w+)$/.test(e.code)) { down ? K.add(e.code) : K.delete(e.code); e.preventDefault(); }
  }
  return {
    pickup, tick, choose, key, offer, ride, leave,
    blur() { K.clear(); for (const k in IN) IN[k] = false; },
    riding: () => state === "ride",
    show(on) { pick.visible = on && state === "off"; },
    dot: () => ({ x: pkx, z: pkz, show: state === "off" }),
    debug: () => ({ state, p: p.toArray().map(x => +x.toFixed(2)), v: +v.length().toFixed(2), air, grind: !!grind, head: +head.toFixed(2), fakie, score, combo: { ...combo }, bailT }),
    setInput(k, on) { IN[k] = on; }, ollie, hold(on) { hold = on; },
    teleport(x, z, h, speed = 0) { p.set(x, H(x, z), z); head = h; hdir(h, v).multiplyScalar(speed); air = false; grind = null; bailT = 0; flip = -1; fakie = false; },
    dispose() {
      loops(false); scene.remove(rig); scene.remove(pick);
      for (const g of [board.geometry, legs.geometry, upper.geometry]) g.dispose();
      hud.remove();
    },
  };
}
