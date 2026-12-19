// Jet d'eau launcher, inside the street shooter: walk to the end of the Jetée des Eaux-Vives and climb onto the jet.
// A map of the city opens: pick where you want to land (a click, or AU HASARD), and the jet carries you up its
// column, throws you off near the top and you fly over the rooftops to land on that street. DESCENDRE (or E / Esc)
// climbs back down without flying.
//
// Self-contained like stargaze.js: shooter.js creates it, calls tick() every frame (true = we own the camera this
// frame), mapDot() for the minimap and dispose() on exit. While the map is open or you fly, the villains wait.

import { toLV95 } from "./view3d.js";

const NOZZLE = [6.15589, 46.20737];       // lon/lat: the jet's nozzle at the end of the jetty (same as view3d.js)
const TOP = 105;                          // m above the lake where the column lets go of you
const RISE = 2.6, LAND = 0.7;             // s up the column, s to get back up after the landing
const PLACES = [                          // labels on the launch map (lon/lat)
  ["CORNAVIN", 6.14265, 46.20935], ["PLAINPALAIS", 6.14090, 46.19780], ["CATHEDRALE", 6.14855, 46.20105],
  ["BAINS DES PAQUIS", 6.15395, 46.21015], ["JARDIN ANGLAIS", 6.15005, 46.20385], ["L'USINE", 6.13975, 46.20420],
  ["LES GROTTES", 6.13955, 46.21025], ["BOURG-DE-FOUR", 6.14985, 46.20060], ["PARC TREMBLEY", 6.13345, 46.22185],
  ["CAROUGE", 6.13940, 46.18620], ["EAUX-VIVES", 6.16050, 46.20120], ["PAQUIS", 6.14805, 46.21055],
  ["JONCTION", 6.13060, 46.20260], ["CHAMPEL", 6.15350, 46.19370], ["SERVETTE", 6.13170, 46.21390],
  ["PLACE DES NATIONS", 6.13884, 46.22273],
];

const CSS = `
.santa.shoot.jetfly .shealth,.santa.shoot.jetfly .sweap,.santa.shoot.jetfly .scross,
.santa.shoot.jetfly .stouch,.santa.shoot.jetfly .sstick{display:none!important}
.santa .sjet{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);background:#031f29;pointer-events:auto;
  padding:16px 16px 10px;text-align:center;
  box-shadow:0 calc(-1*var(--b)) 0 0 var(--amber),0 var(--b) 0 0 var(--amber),calc(-1*var(--b)) 0 0 0 var(--amber),var(--b) 0 0 0 var(--amber)}
.santa .sjet h3{margin:0 0 8px;font:400 clamp(13px,2vw,20px)/1.3 var(--px);color:var(--amber);text-shadow:3px 3px 0 var(--orange)}
.santa .sjet p{margin:0 0 10px;min-height:12px;font:10px/1.3 var(--px);color:var(--cream)}
.santa .sjet canvas{display:block;margin:0 auto;cursor:crosshair;image-rendering:pixelated;touch-action:none}
.santa .sjet .sbtns{margin-top:6px}
.santa.portrait .sjet{display:none}
`;

export function createJetLaunch(G) {
  if (!document.getElementById("jetlaunch-css")) {
    const st = document.createElement("style"); st.id = "jetlaunch-css"; st.textContent = CSS; document.head.appendChild(st);
  }
  const { X, V3, el, game, TOUCH, mapBase, CW, CH } = G, NZ = G.NZ || 0, { THREE, camera, canvas } = X;
  const jet = V3.jet;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ease = k => k * k * (3 - 2 * k);
  const toScene = (lon, lat) => X.lv95ToScene(...toLV95(lon, lat));

  // ---------------------------------------------------------------- the spot: the tip of the jetty, by the nozzle
  const [nx, nz] = toScene(...NOZZLE);
  // where you can actually stand nearest the nozzle: the walker needs free ground 0.4 m round it, and the jetty's
  // tip is narrower than that, so the nearest reachable 2 m cell can be out of reach on foot
  const stand = (x, z) => G.reachAt(x, z) && [0, 1, 2, 3, 4, 5, 6, 7].every(k => G.free(x + Math.cos(k * Math.PI / 4) * 0.45, z + Math.sin(k * Math.PI / 4) * 0.45));
  // ... and joined to the rest of the jetty: a flood fill (0.5 m steps) from a standing spot ~35 m back along it
  const [sx, sz] = (() => {
    const N = 161, h = 0.5, at = (i, j) => [nx + (i - 80) * h, nz + (j - 80) * h], seen = new Uint8Array(N * N), q = [];
    for (let k = 0; k < 360 && !q.length; k += 3) {
      const i = Math.round(80 + Math.sin(k * Math.PI / 180) * 70), j = Math.round(80 - Math.cos(k * Math.PI / 180) * 70);
      if (stand(...at(i, j))) { seen[j * N + i] = 1; q.push(j * N + i); }
    }
    let best = G.nearestReach(Math.round(nx), Math.round(nz)), bd = Infinity;
    while (q.length) {
      const c = q.pop(), i = c % N, j = (c / N) | 0, [x, z] = at(i, j), d = Math.hypot(x - nx, z - nz);
      if (d < bd) { bd = d; best = [x, z]; }
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const a = i + di, b = j + dj, e = b * N + a;
        if (a >= 0 && b >= 0 && a < N && b < N && !seen[e]) { seen[e] = 1; if (stand(...at(a, b))) q.push(e); }
      }
    }
    return best;
  })();
  const ok = !!jet && G.reachAt(sx, sz) && Math.hypot(sx - nx, sz - nz) < 40;
  const water = G.groundAt(nx, nz) + 1;
  const S = { on: null, away: false, hinted: false, t: 0, target: null, from: null, to: null, yaw: 0, pitch: 0, chunkT: 0 };
  const eye = new THREE.Vector3(), eul = new THREE.Euler(0, 0, 0, "YXZ");

  // ---------------------------------------------------------------- the launch map
  const box = document.createElement("div");
  box.className = "sjet"; box.hidden = true;
  box.innerHTML = `<h3>OU VEUX-TU ATTERRIR ?</h3><p class="sjinfo"></p><canvas></canvas>
    <div class="sbtns"><button class="sbtn on" data-j="go" type="button" disabled>LANCE-MOI!</button>
    <button class="sbtn" data-j="rnd" type="button">AU HASARD</button><button class="sbtn" data-j="no" type="button">DESCENDRE</button></div>`;
  el.appendChild(box);
  const cv = box.querySelector("canvas"), g = cv.getContext("2d"), info = box.querySelector(".sjinfo"), goBtn = box.querySelector("[data-j=go]");
  const places = PLACES.map(([name, lon, lat]) => { const [x, z] = toScene(lon, lat); return { name, x, z }; })
    .filter(p => p.x > 0 && p.z > -NZ && p.x < CW * 2 && p.z < CH * 2 - NZ);   // the grid starts NZ m north of z = 0
  // the walkable part of the city, framed square round the reachable streets (sampled every 8 m)
  let frame = null;
  function framing() {
    if (frame) return frame;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let z = -NZ; z < CH * 2 - NZ; z += 8) for (let x = 0; x < CW * 2; x += 8) if (G.reachAt(x, z)) {
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z);
    }
    const side = Math.max(x1 - x0, z1 - z0) + 120, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    return (frame = { x: cx - side / 2, z: cz - side / 2, side });
  }
  let px = 0, dpr = 1;
  const toPx = (x, z) => [(x - frame.x) / frame.side * px, (z - frame.z) / frame.side * px];
  function draw() {
    const f = framing(), s = px * dpr;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = "#031f29"; g.fillRect(0, 0, s, s);
    g.imageSmoothingEnabled = true;
    g.drawImage(mapBase, f.x / 2, (f.z + NZ) / 2, f.side / 2, f.side / 2, 0, 0, s, s);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.font = "8px 'Press Start 2P', monospace"; g.textAlign = "center"; g.textBaseline = "bottom";
    for (const p of places) {
      const [x, y] = toPx(p.x, p.z);
      g.fillStyle = "#edb957"; g.fillRect(x - 1.5, y - 1.5, 3, 3);
      g.fillStyle = "#031f29"; g.fillText(p.name, x + 1, y - 3);
      g.fillStyle = "#f5e9cf"; g.fillText(p.name, x, y - 4);
    }
    // the jet: a white plume where you stand
    const [jx, jy] = toPx(nx, nz);
    g.fillStyle = "#f5e9cf"; g.fillRect(jx - 1.5, jy - 16, 3, 16); g.fillRect(jx - 4, jy - 18, 8, 3);
    g.fillStyle = "#edb957"; g.textAlign = "left"; g.fillText("TOI", jx + 6, jy - 6);
    if (S.target) {                           // the flight: a dashed arc to an orange cross
      const [tx, ty] = toPx(S.target.x, S.target.z), mx = (jx + tx) / 2, my = (jy + ty) / 2 - Math.hypot(tx - jx, ty - jy) * 0.35;
      g.strokeStyle = "#edb957"; g.lineWidth = 2; g.setLineDash([4, 4]);
      g.beginPath(); g.moveTo(jx, jy - 18); g.quadraticCurveTo(mx, my, tx, ty); g.stroke(); g.setLineDash([]);
      g.strokeStyle = "#b84e25"; g.lineWidth = 3;
      g.beginPath(); g.moveTo(tx - 6, ty - 6); g.lineTo(tx + 6, ty + 6); g.moveTo(tx + 6, ty - 6); g.lineTo(tx - 6, ty + 6); g.stroke();
    }
  }
  function nearName(x, z) {
    let best = null, bd = 260;
    for (const p of places) { const d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; best = p.name; } }
    return best;
  }
  function pick(x, z) {
    const [tx, tz] = G.nearestReach(Math.round(x), Math.round(z), 40);
    if (!G.reachAt(tx, tz)) { S.target = null; info.textContent = "PAS DE RUE ICI · CHOISIS UNE RUE"; goBtn.disabled = true; draw(); return; }
    const d = Math.hypot(tx - sx, tz - sz);
    if (d < 120) { S.target = null; info.textContent = "TROP PRES · VISE PLUS LOIN"; goBtn.disabled = true; draw(); return; }
    S.target = { x: tx, z: tz, d, name: nearName(tx, tz) };
    info.textContent = `${S.target.name ? `${S.target.name} · ` : ""}${(d / 1000).toFixed(1)} KM`;
    goBtn.disabled = false; draw();
  }
  function pickRandom() {
    const f = framing();
    for (let k = 0; k < 400; k++) {
      const x = f.x + Math.random() * f.side, z = f.z + Math.random() * f.side;
      if (G.reachAt(x, z) && Math.hypot(x - sx, z - sz) > 300) return pick(x, z);
    }
  }
  cv.addEventListener("pointerdown", e => {
    e.preventDefault(); e.stopPropagation();
    const r = cv.getBoundingClientRect();
    pick(frame.x + (e.clientX - r.left) / r.width * frame.side, frame.z + (e.clientY - r.top) / r.height * frame.side);
  });
  box.addEventListener("click", e => {
    const b = e.target.closest("[data-j]"); if (!b) return;
    e.stopPropagation();
    if (b.dataset.j === "go") launch(); else if (b.dataset.j === "rnd") pickRandom(); else climbDown();
  });
  const onKey = e => {
    if (!S.on) return;
    if (S.on !== "map") { e.stopImmediatePropagation(); return; }   // flying: no weapons, no menu
    if (e.code === "Enter" && S.target) { e.preventDefault(); e.stopImmediatePropagation(); launch(); }
    else if (e.code === "KeyR") { e.stopImmediatePropagation(); pickRandom(); }
    else if (e.code === "Escape" || e.code === "KeyE") { e.preventDefault(); e.stopImmediatePropagation(); climbDown(); }
    else e.stopImmediatePropagation();          // the shooter's keys (weapons, menu) wait until you are down
  };
  addEventListener("keydown", onKey, true);

  function openMap() {
    if (!jet?.points.visible) { G.banner("LE JET D'EAU EST COUPE", "REVIENS QUAND IL JAILLIT", 2200); S.away = false; return; }
    S.on = "map"; S.target = null;
    game.mode = "jetmap";
    if (document.pointerLockElement === canvas) document.exitPointerLock?.();
    // the map as big as the screen allows, with room for the title and the buttons
    px = Math.floor(Math.max(160, Math.min(innerWidth - 60, innerHeight - (innerHeight < 500 ? 110 : 170), 640)));
    dpr = Math.min(2, devicePixelRatio || 1);
    cv.width = cv.height = Math.round(px * dpr); cv.style.width = cv.style.height = `${px}px`;
    info.textContent = TOUCH ? "TOUCHE LA CARTE" : "CLIQUE SUR LA CARTE"; goBtn.disabled = true;
    box.hidden = false; draw();
    G.tone?.(392, 0.12, 0.06, "square"); G.tone?.(523, 0.16, 0.06, "square", 0.1);
  }
  function climbDown() {
    box.hidden = true; S.on = null; S.away = false;
    game.mode = "play";
    if (!TOUCH) canvas.requestPointerLock?.();
  }
  function launch() {
    if (!S.target) return;
    box.hidden = true; S.on = "rise"; S.t = 0;
    game.mode = "jetfly"; game.hands(false); el.classList.add("jetfly");
    S.from = new THREE.Vector3(game.pl.x, game.pl.y, game.pl.z);
    S.top = new THREE.Vector3(nx, water + TOP, nz);
    S.to = new THREE.Vector3(S.target.x, G.surfaceAt(S.target.x, S.target.z) + G.EYE, S.target.z);
    S.yaw0 = game.yaw; S.yaw = Math.atan2(S.to.x - nx, -(S.to.z - nz)); S.pitch = -0.5;
    // the flight: longer for further, a higher arc for further
    S.T = 2.4 + S.target.d / 420; S.H = 18 + S.target.d * 0.05;
    if (!TOUCH) canvas.requestPointerLock?.();       // still inside the click, so the browser allows it
    G.flash(0xf5e9cf, 0.5);
    G.noise?.(RISE, 300, 2600, 0.6, 0.5); G.tone?.(196, RISE, 0.05, "sawtooth", 0, 0, 784);
    G.banner("ACCROCHE-TOI!", "LE JET D'EAU T'EMPORTE", 1600, "rocket");
  }
  function land() {
    S.on = "land"; S.t = 0;
    const pl = game.pl; pl.x = S.to.x; pl.z = S.to.z; pl.y = S.to.y; pl.shake = 0.5;
    G.flash(0xf5e9cf, 0.6);
    G.noise?.(0.25, 500, 80, 1, 0.8, "lowpass"); G.tone?.(110, 0.15, 0.2, "square", 0, 0, 50);
    for (let k = 0; k < 40; k++) {                  // a splash of spray where you land
      const a = Math.random() * 6.283, v = 2 + Math.random() * 4;
      G.emit(S.to.x, S.to.y - G.EYE + 0.2, S.to.z, Math.cos(a) * v, 2 + Math.random() * 4, Math.sin(a) * v, 0xdfeef0, 0.8 + Math.random() * 0.6);
    }
    G.banner("ATTERRI!", `${S.target.name ? `${S.target.name} · ` : ""}VOL DE ${(S.target.d / 1000).toFixed(1)} KM`, 2000);
    game.score(Math.max(1, Math.round(S.target.d / 500)));
  }
  function done() {
    S.on = null; S.away = false; el.classList.remove("jetfly");
    game.hands(true); game.yaw = S.yaw; game.pitch = 0;
    game.mode = "play";
  }

  // ---------------------------------------------------------------- per frame
  function tick(dt, now) {
    if (!ok) return false;
    if (!S.on) {
      if (game.mode !== "play" || game.busy()) return false;
      const d = Math.hypot(game.pl.x - sx, game.pl.z - sz);
      if (d > 8) S.away = true;
      if (!S.hinted && d < 80) { S.hinted = true; G.banner("LE JET D'EAU...", "GRIMPE DESSUS: IL TE LANCE OU TU VEUX", 2600); }
      if (d < 3.5 && S.away) openMap();       // the tip of the jetty: close enough to climb on
      return false;
    }
    if (S.on === "map") { game.fade(dt); game.frame(dt); return true; }
    S.t += dt;
    let p, yaw = S.yaw, pitch;
    if (S.on === "rise") {
      // slide onto the nozzle, then up the column, turning towards where you will land
      const k = Math.min(1, S.t / RISE), up = ease(clamp((k - 0.12) / 0.88, 0, 1)), over = ease(Math.min(1, k / 0.15));
      p = eye.set(S.from.x + (nx - S.from.x) * over, 0, S.from.z + (nz - S.from.z) * over);
      p.y = (S.from.y + (water + 2 - S.from.y) * over) + (S.top.y - water - 2) * up;
      const turn = ease(Math.min(1, k * 1.4));
      let dy = S.yaw - S.yaw0; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      yaw = S.yaw0 + dy * turn; pitch = -0.45 * (1 - up) + 0.05 * up;
      p.x += (Math.random() - 0.5) * 0.25 * (1 - up * 0.5); p.z += (Math.random() - 0.5) * 0.25;
      for (let n = 0; n < 3; n++) {                     // spray rushing past
        const a = Math.random() * 6.283, r = 2.5 + Math.random() * 3;
        G.emit(p.x + Math.cos(a) * r, p.y - 2 + Math.random() * 6, p.z + Math.sin(a) * r, 0, -12 - Math.random() * 10, 0, 0xeaf4f4, 0.5, 0, false);
      }
      if (k >= 1) {
        S.on = "fly"; S.t = 0;
        G.noise?.(S.T, 900, 300, 0.5, 0.25); G.tone?.(880, 0.4, 0.05, "square", 0, 0, 1320);
        G.banner("WHEEEE!", "", 1200, "rocket");
      }
    } else if (S.on === "fly") {
      // ballistic-looking arc: horizontal speed dies away so the last part is a steep drop into the street
      const k = Math.min(1, S.t / S.T), f = 1 - (1 - k) ** 2, b = 4 * k * (1 - k);
      p = eye.set(S.top.x + (S.to.x - S.top.x) * f, S.top.y + (S.to.y - S.top.y) * k + S.H * b, S.top.z + (S.to.z - S.top.z) * f);
      const dh = 2 * (1 - k) * S.target.d, dv = (S.to.y - S.top.y) + S.H * 4 * (1 - 2 * k);
      S.pitch += (clamp(Math.atan2(dv, dh), -1.25, 0.35) - S.pitch) * Math.min(1, dt * 4);
      pitch = S.pitch;
      game.pl.x = p.x; game.pl.z = p.z;
      if (TOUCH && (S.chunkT -= dt) <= 0) { S.chunkT = 0.4; X.chunks({ cx: p.x, cz: p.z, radius: 520 }); }
      if (k >= 1) land();
    }
    if (S.on === "land") {
      // knees bend and you stand back up
      const k = Math.min(1, S.t / LAND), dip = Math.sin(Math.PI * k) * 0.9;
      p = eye.set(S.to.x, S.to.y - dip, S.to.z); pitch = S.pitch * (1 - ease(k));
      if (k >= 1) { done(); return false; }
    }
    camera.position.copy(p);
    camera.quaternion.setFromEuler(eul.set(pitch, -yaw, 0, "YXZ"));
    camera.updateMatrixWorld();
    const hx = Math.sin(yaw), hz = -Math.cos(yaw);       // shadows and terrain detail follow the view
    X.controls.target.set(p.x + hx * 120, G.groundAt(p.x + hx * 120, p.z + hz * 120), p.z + hz * 120);
    game.fade(dt); game.frame(dt);
    return true;
  }

  return {
    tick,
    get active() { return !!S.on; },
    mapDot(dot) { if (ok && !S.on && Math.hypot(sx - game.pl.x, sz - game.pl.z) < 200) dot(sx, sz, "#f5e9cf", 4); },
    debug: { spot: [sx, sz], nozzle: [nx, nz], ok, S, openMap, pick, launch, framing },
    dispose() { removeEventListener("keydown", onKey, true); box.remove(); el.classList.remove("jetfly"); },
  };
}
