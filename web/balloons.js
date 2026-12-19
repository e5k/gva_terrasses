// "Ballons de peinture": a side game inside the street shooter (shooter.js), at the Reformation Wall (reformwall.js).
// A cart full of water balloons filled with paint stands on the lawn of the Parc des Bastions, a rainbow flag on its
// pole. Walk up to it: for one minute you throw balloons at the wall, their colours going round the six stripes of
// the rainbow flag (red, orange, yellow, green, blue, violet). Click to throw, hold to throw further. The paint stays
// on the wall (a canvas laid on it, see makePaint) and runs down in drips.
// Points: the wall 1, the big letters 2, the six statues 3, the four reformers 5 (a hit on the head doubles it), six
// hits in a row without a miss = ARC-EN-CIEL! (+15), the four reformers all painted = +20, and at the end half the
// share of the wall you painted. The villains stay away while you paint.
//
// Everything here is made once; shooter.js passes its helpers in G and calls update() every frame.
import { REFORM, STATUES, BLOCKS, WORDS, toWall, toWorld } from "./reformwall.js";

export const RAINBOW = [0xe40303, 0xff8c00, 0xffed00, 0x008026, 0x004cff, 0x732982];
const NAMES = ["ROUGE", "ORANGE", "JAUNE", "VERT", "BLEU", "VIOLET"];
const ROUND = 60, FLEE_R = 50, MAXB = 24, MAXD = 90, COOL = 0.32;
const SPLAT = ["SPLAT!", "SPLOTCH!", "FLOC!", "PLAF!", "SPLASH!", "SCHMOUTZ!"];

export function makeBalloons(G) {
  const { THREE, scene, vox, toon, rnd, clamp, pl, wall } = G;
  const paint = wall.paint, L = REFORM.lawn;
  const hex = c => "#" + c.toString(16).padStart(6, "0");
  const C = { wood: 0x8a5a2e, woodD: 0x5e3b1c, wheel: 0x23252b, steel: 0xc9ced2, water: 0x7fd0e0, skin: 0xf0c49c, white: 0xf4f1e8 };

  // ------------------------------------------------------------ models
  const ball = (c, s = 1) => [[-0.1, -0.1, -0.1, 0.1, 0.1, 0.1], [-0.07, -0.13, -0.07, 0.07, 0.12, 0.07], [-0.13, -0.07, -0.07, 0.13, 0.07, 0.07],
    [-0.07, -0.07, -0.13, 0.07, 0.07, 0.13], [-0.025, 0.11, -0.025, 0.025, 0.16, 0.025]].map(b => [...b.map(v => v * s), c]);
  const geos = [];
  const mk = list => { const g = vox(list); geos.push(g); return g; };
  // the cart: a wooden barrow with a tub of balloons, and a rainbow flag on a pole
  const cartList = [
    [-0.8, 0.45, -0.5, 0.8, 0.55, 0.5, C.woodD], [-0.8, 0.55, -0.5, 0.8, 1.0, -0.42, C.wood], [-0.8, 0.55, 0.42, 0.8, 1.0, 0.5, C.wood],
    [-0.8, 0.55, -0.5, -0.72, 1.0, 0.5, C.wood], [0.72, 0.55, -0.5, 0.8, 1.0, 0.5, C.wood], [-0.72, 0.55, -0.42, 0.72, 0.85, 0.42, C.water],
    [-0.9, 0.0, -0.3, -0.8, 0.6, -0.1, C.wheel], [-0.9, 0.0, 0.1, -0.8, 0.6, 0.3, C.wheel], [-0.95, 0.2, -0.45, -0.8, 0.4, 0.45, C.wheel],
    [0.8, 0.0, -0.1, 1.5, 0.08, 0.1, C.woodD], [0.7, 0.0, -0.45, 0.8, 0.45, -0.35, C.woodD], [0.7, 0.0, 0.35, 0.8, 0.45, 0.45, C.woodD],
    [1.45, 0.08, -0.35, 1.55, 0.9, -0.27, C.woodD], [1.45, 0.08, 0.27, 1.55, 0.9, 0.35, C.woodD],
    [-0.75, 0.0, -0.06, -0.7, 2.9, 0.0, C.steel],
  ];
  RAINBOW.forEach((c, k) => {
    cartList.push([-0.7, 2.84 - (k + 1) * 0.11, -0.04, 0.3, 2.84 - k * 0.11, -0.02, c]);           // the flag, six stripes
    const [a, b] = [(k % 3) * 0.4 - 0.4, Math.floor(k / 3) * 0.36 - 0.18];
    for (const q of ball(c, 1.25)) cartList.push([q[0] + a, q[1] + 0.95, q[2] + b, q[3] + a, q[4] + 0.95, q[5] + b, c]);
  });
  const cart = new THREE.Mesh(mk(cartList), toon({ emissive: 0x6a6a6a })); cart.castShadow = true; scene.add(cart);
  const mat = toon({ emissive: 0x8a8a8a });
  const balGeo = mk(ball(C.white, 1.5));
  const balMesh = new THREE.InstancedMesh(balGeo, mat, MAXB); balMesh.count = 0; balMesh.frustumCulled = false; balMesh.castShadow = true;
  balMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAXB * 3).fill(1), 3); scene.add(balMesh);
  // paint on the ground: a flat cross of slabs, tinted per instance
  const decGeo = mk([[-0.5, 0, -0.32, 0.5, 0.025, 0.32, C.white], [-0.32, 0, -0.5, 0.32, 0.025, 0.5, C.white], [-0.42, 0, -0.42, 0.42, 0.02, 0.42, C.white],
    [0.55, 0, 0.1, 0.68, 0.02, 0.23, C.white], [-0.7, 0, -0.3, -0.58, 0.02, -0.18, C.white], [0.2, 0, -0.72, 0.32, 0.02, -0.6, C.white]]);
  const decMat = toon({ emissive: 0x8a8a8a, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const decMesh = new THREE.InstancedMesh(decGeo, decMat, MAXD); decMesh.count = 0; decMesh.frustumCulled = false; decMesh.receiveShadow = true;
  decMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAXD * 3).fill(1), 3); scene.add(decMesh);
  // the balloon in your hand, one per colour
  const vmGeos = RAINBOW.map(c => mk([...ball(c, 0.34).map(b => [b[0], b[1] + 0.025, b[2] - 0.09, b[3], b[4] + 0.025, b[5] - 0.09, c]),
    [-0.032, -0.13, -0.08, 0.032, -0.02, -0.01, C.skin], [-0.04, -0.045, -0.115, -0.025, 0.0, -0.06, C.skin]]));

  // ------------------------------------------------------------ place
  const [cx0, cz0] = toWorld(0, 16), [hx, hz] = G.nearestReach(Math.round(cx0), Math.round(cz0));
  const home = { x: hx, z: hz };
  cart.position.set(hx, G.groundAt(hx, hz), hz);
  cart.rotation.y = -REFORM.angle * Math.PI / 180;            // along the wall, the flag at its west end

  // ------------------------------------------------------------ sound
  const whoosh = () => G.noise(0.22, 500, 1900, 0.8, 0.25);
  const splosh = (vol = 1) => { G.noise(0.28, 1600, 220, 0.7, 0.55 * vol, "lowpass"); G.noise(0.12, 3200, 1400, 1, 0.18 * vol); G.tone(260, 0.12, 0.14 * vol, "sine", 0, 0, 90); };
  const plop = () => { G.tone(700, 0.14, 0.16, "sine", 0, 0, 220); G.noise(0.25, 1300, 300, 0.6, 0.3, "lowpass"); };

  // ------------------------------------------------------------ state
  const balloons = [], decals = [];
  let active = false, timeLeft = 0, colour = 0, combo = 0, rainbows = 0, coolT = 0, homeCool = 0, pressed = false, charge = 0, score0 = 0, away = true;
  const hits = new Map();
  const fwd = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);

  function enter() {
    active = true; timeLeft = ROUND; colour = 0; combo = 0; rainbows = 0; coolT = 0; pressed = false; charge = 0; hits.clear();
    balloons.length = 0; score0 = G.score(); away = false;
    G.onEnter(vmGeos[0]);
    G.sfx.wave();
    G.banner("BALLONS DE PEINTURE!", G.touch ? "FEU: LANCER · MAINTENIR = PLUS LOIN · 60 SECONDES" : "CLIC: LANCER · MAINTENIR = PLUS LOIN · 60 SECONDES", 3200, "rocket");
  }
  function leave(how) {
    active = false; pressed = false; charge = 0; homeCool = 6;
    G.onExit();
    if (how === "done") {
      const pct = Math.round(paint.coverage * 100), bonus = Math.round(pct / 2);
      G.addScore(bonus); G.heal(100);
      G.sfx.fanfare(); setTimeout(() => G.sfx.fanfare(), 700); G.flash(0xffed00, 0.35);
      G.banner("POST TENEBRAS COLORES!", `+${(G.score() - score0) * 100} · MUR PEINT A ${pct}% · ${rainbows} ARC${rainbows === 1 ? "" : "S"}-EN-CIEL`, 7000, "award");
      const t = G.q(".sbanner"), cv = document.createElement("canvas"); cv.className = "strophy"; cv.width = cv.height = 96; t.prepend(cv);
      const g = cv.getContext("2d");
      g.fillStyle = "#c9ced2"; g.fillRect(12, 6, 6, 84);
      RAINBOW.forEach((c, k) => { g.fillStyle = hex(c); g.fillRect(18, 12 + k * 9, 66, 9); });
    } else G.banner("ABANDON!", "LE MUR RESTE A MOITIE GRIS", 2200, "boom");
    G.hud();
  }

  // ------------------------------------------------------------ throwing
  function throwBalloon(power) {
    coolT = COOL; G.camera.getWorldDirection(fwd); right.crossVectors(fwd, up).normalize();
    const o = G.camera.position.clone().addScaledVector(fwd, 0.5).addScaledVector(right, 0.18); o.y -= 0.12;
    const v = 9 + 15 * power, c = colour;
    balloons.push({ x: o.x, y: o.y, z: o.z, vx: fwd.x * v, vy: fwd.y * v + 2, vz: fwd.z * v, t: 0, c, spin: rnd(0, 6) });
    colour = (colour + 1) % RAINBOW.length; G.setVM(vmGeos[colour]); G.kick(0.8); whoosh(); G.hud();
  }
  const statueAt = (u, v, yr) => STATUES.find(S => Math.hypot(u - S.u, v - S.v) < (S.big ? 0.85 : 0.6) && yr > S.y && yr < S.y + S.h + (S.pose === "raise" ? 0.7 : 0.1));
  const blockAt = (u, v, yr) => BLOCKS.find(([u0, u1, v0, v1, y1]) => u > u0 && u < u1 && v > v0 && v < v1 && yr < y1 && yr > -2.2);
  // what a balloon at (x, y, z) runs into, if anything
  function probe(x, y, z) {
    const [u, v] = toWall(x, z), yr = y - L;
    if (Math.abs(u) < wall.UW + 1 && v > -12 && v < 4) {
      const S = statueAt(u, v, yr); if (S) return { kind: "statue", u, v, yr, S };
      if (blockAt(u, v, yr)) return { kind: "wall", u, v, yr };
      const face = Math.abs(u) < 9.5 && yr > 0.35 ? 0.45 : 0.12, tp = wall.top(u) + wall.PARA;
      if (Math.abs(u) <= wall.UW && v < face && yr < tp && (v > -0.6 || yr < wall.top(u))) return { kind: "wall", u, v, yr: Math.min(yr, tp - 0.1) };
      if (Math.abs(u) <= wall.UM && v >= 0 && v < wall.VM && yr < wall.WATER) return { kind: "moat", u, v, yr };
    }
    if (y < G.groundAt(x, z)) return { kind: "ground" };
    if (G.solid(x, z, y)) return { kind: "solid" };
    return null;
  }
  function droplets(x, y, z, col, n, sp = 3.5) {
    for (let k = 0; k < n; k++) { const [a, b, c] = G.sph(); G.emit(x, y, z, a * sp, Math.abs(b) * sp * 0.8 + 0.5, c * sp, col, rnd(0.4, 0.9)); }
  }
  function burst(b, h) {
    const col = RAINBOW[b.c], name = NAMES[b.c];
    let pts = 0, word = "";
    if (h.kind === "statue" || h.kind === "wall") {
      const head = h.kind === "statue" && h.yr > h.S.y + h.S.h * 0.8;
      paint.splat(h.u, h.yr, hex(col), h.kind === "statue" ? 0.75 : rnd(0.75, 1.0));
      droplets(b.x, b.y, b.z, col, 22);
      splosh(1);
      if (h.kind === "statue") {
        pts = (h.S.big ? 5 : 3) * (head ? 2 : 1);
        word = head ? `${h.S.name} EN PLEINE BARBE!` : `${h.S.name} EN ${name}!`;
        hits.set(h.S.name, true);
        if (h.S.big && STATUES.filter(S => S.big).every(S => hits.get(S.name)) && !hits.get("four")) {
          hits.set("four", true); G.addScore(20); G.banner("LES QUATRE EN COULEURS!", "+2000 · FAREL, CALVIN, BEZE ET KNOX", 2200, "boom"); G.sfx.wave();
        }
      } else {
        const w = WORDS.find(([u0, u1, y0, y1]) => h.u > u0 - 0.6 && h.u < u1 + 0.6 && h.yr > y0 - 0.6 && h.yr < y1 + 0.6);
        pts = w ? 2 : 1; word = w ? `${w[4]}!` : SPLAT[(Math.random() * SPLAT.length) | 0];
      }
      combo++;
      if (combo % 6 === 0) { rainbows++; pts += 15; arc(); G.banner("ARC-EN-CIEL!", `+1500 · ${rainbows}`, 1500, "rocket"); G.sfx.fanfare(); }
      G.addScore(pts); G.pop(`+${pts * 100} ${word}`, h.kind === "statue" ? "big" : "");
    } else {
      combo = 0;
      if (h.kind === "moat") {
        plop(); G.pop("PLOUF!", "small");
        for (let k = 0; k < 18; k++) G.emit(b.x, L + wall.WATER, b.z, rnd(-1.4, 1.4), rnd(1.5, 3.5), rnd(-1.4, 1.4), k % 3 ? col : 0x7fd0e0, 0.7, 9.8, false);
      } else {
        splosh(0.7); droplets(b.x, b.y + 0.1, b.z, col, 14, 2.5);
        if (h.kind === "ground") {
          const y = G.groundAt(b.x, b.z);
          decals.push({ x: b.x, y: y + 0.03, z: b.z, c: col, s: rnd(0.8, 1.3), r: rnd(0, 6) }); if (decals.length > MAXD) decals.shift();
          drawDecals();
        }
      }
    }
    G.hud();
  }
  // a rainbow in the air in front of the wall, from particles
  function arc() {
    for (let k = 0; k <= 130; k++) {
      const a = Math.PI * k / 130;
      RAINBOW.forEach((c, i) => {
        const r = 9.5 - i * 0.3, [x, z] = toWorld(Math.cos(a) * r, 4);
        G.emit(x, L + 1 + Math.sin(a) * r, z, 0, 0, 0, c, 1.8, 0, false);
      });
    }
  }
  function stepBalloons(dt) {
    for (let k = balloons.length - 1; k >= 0; k--) {
      const b = balloons[k], n = Math.max(1, Math.ceil(Math.hypot(b.vx, b.vy, b.vz) * dt / 0.2));
      let hit = null;
      for (let s = 0; s < n && !hit; s++) {
        const h = dt / n; b.vy -= 9.8 * h; b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h;
        hit = probe(b.x, b.y, b.z);
      }
      b.t += dt;
      if (hit && hit.kind !== "solid") burst(b, hit);
      else if (hit) { combo = 0; splosh(0.6); droplets(b.x, b.y, b.z, RAINBOW[b.c], 14); G.hud(); }
      if (hit || b.t > 6) balloons.splice(k, 1);
    }
  }

  // ------------------------------------------------------------ per frame
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S3 = new THREE.Vector3(), cT = new THREE.Color();
  function drawDecals() {
    decals.forEach((d, i) => {
      Q.setFromAxisAngle(up, d.r); M.compose(V.set(d.x, d.y, d.z), Q, S3.set(d.s, 1, d.s)); decMesh.setMatrixAt(i, M); decMesh.setColorAt(i, cT.set(d.c));
    });
    decMesh.count = decals.length; decMesh.instanceMatrix.needsUpdate = true; if (decMesh.instanceColor) decMesh.instanceColor.needsUpdate = true;
  }
  function draw(now) {
    let n = 0;
    for (const b of balloons) {
      if (n >= MAXB) break;
      const w = 1 + Math.sin(b.t * 30) * 0.12;
      Q.setFromAxisAngle(up, b.spin + b.t * 5); M.compose(V.set(b.x, b.y, b.z), Q, S3.set(w, 2 - w, w)); balMesh.setMatrixAt(n, M); balMesh.setColorAt(n, cT.set(RAINBOW[b.c])); n++;
    }
    balMesh.count = n; balMesh.instanceMatrix.needsUpdate = true; if (balMesh.instanceColor) balMesh.instanceColor.needsUpdate = true;
    cart.position.y = G.groundAt(home.x, home.z) + (active ? 0 : Math.abs(Math.sin(now / 420)) * 0.05);
  }
  function update(dt, now) {
    const play = G.mode() === "play";
    paint.step(dt);
    const dHome = Math.hypot(home.x - pl.x, home.z - pl.z);
    if (!active) {
      homeCool = Math.max(0, homeCool - dt);
      if (dHome > 5) away = true;
      if (play && dt && away && homeCool <= 0) {
        if (dHome < 25 && Math.random() < dt * 4) { const c = RAINBOW[(Math.random() * 6) | 0]; G.emit(home.x + rnd(-0.6, 0.6), cart.position.y + 1.3, home.z + rnd(-0.6, 0.6), 0, 1.0, 0, c, 0.8, 0, false); }
        if (dHome < 2.6) enter();
      }
      if (dt && play) stepBalloons(dt);
      draw(now); return;
    }
    if (dt && play) {
      coolT -= dt;
      if (pressed) charge = Math.min(0.8, charge + dt);
      if (pressed && !G.firing()) { pressed = false; if (coolT <= 0) throwBalloon(charge / 0.8); charge = 0; }
      const t0 = Math.ceil(timeLeft); timeLeft -= dt;
      if (Math.ceil(timeLeft) !== t0) { G.hud(); if (timeLeft <= 5.5 && timeLeft > 0) G.tone(880, 0.06, 0.1); }
      stepBalloons(dt);
      if (timeLeft <= 0 && !balloons.length) { leave("done"); draw(now); return; }
      if (dHome > FLEE_R) { leave("fled"); draw(now); return; }
    }
    draw(now);
  }

  return {
    get active() { return active; },
    get charge() { return charge; },
    get hudName() { return `BALLONS · ${NAMES[colour]} · ${Math.max(0, Math.ceil(timeLeft))} S`; },
    get hudAmmo() { return `${Math.round(paint.coverage * 100)}%`; },
    home, update,
    press() { if (active && G.mode() === "play" && timeLeft > 0) pressed = true; },
    dots(dot) { if (Math.hypot(home.x - pl.x, home.z - pl.z) < 200) dot(home.x, home.z, hex(RAINBOW[(Date.now() / 300 | 0) % 6]), 4); },
    reset() { if (active) { active = false; G.onExit(); } balloons.length = 0; pressed = false; charge = 0; homeCool = 0; away = true; },
    warm(M0) { balMesh.count = 1; balMesh.setMatrixAt(0, M0); balMesh.instanceMatrix.needsUpdate = true; decMesh.count = 1; decMesh.setMatrixAt(0, M0); decMesh.instanceMatrix.needsUpdate = true; },
    unwarm() { balMesh.count = 0; decMesh.count = decals.length; drawDecals(); },
    debug: { enter, leave, balloons, throw: p => throwBalloon(p), probe, get timeLeft() { return timeLeft; }, set timeLeft(v) { timeLeft = v; } },
    dispose() {
      for (const o of [cart, balMesh, decMesh]) { scene.remove(o); o.dispose?.(); }
      for (const g of geos) g.dispose();
    },
  };
}
