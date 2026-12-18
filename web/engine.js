// Sun + routing engine (no DOM). Used by app.js and by tests/test_engine.mjs.
// Times: "minute of local day" (0..1439, Europe/Zurich) for sun; "seconds of service day" for GTFS.

const D2R = Math.PI / 180, R2D = 180 / Math.PI;
export const LAT = 46.2044, LON = 6.1432;
export const TZ = "Europe/Zurich";

// ----------------------------------------------------------------------------- sun position (NOAA)
export function solarPosition(utcMs, lat = LAT, lon = LON) {
  const jd = utcMs / 86400000 + 2440587.5;
  const T = (jd - 2451545) / 36525;
  const L0 = (280.46646 + T * (36000.76983 + T * 0.0003032)) % 360;
  const M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
  const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
  const Mr = M * D2R;
  const C = Math.sin(Mr) * (1.914602 - T * (0.004817 + 0.000014 * T)) +
    Math.sin(2 * Mr) * (0.019993 - 0.000101 * T) + Math.sin(3 * Mr) * 0.000289;
  const omega = 125.04 - 1934.136 * T;
  const lambda = L0 + C - 0.00569 - 0.00478 * Math.sin(omega * D2R);
  const eps0 = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60;
  const eps = eps0 + 0.00256 * Math.cos(omega * D2R);
  const decl = Math.asin(Math.sin(eps * D2R) * Math.sin(lambda * D2R));
  const y = Math.tan(eps * D2R / 2) ** 2;
  const L0r = L0 * D2R;
  const eqT = 4 * R2D * (y * Math.sin(2 * L0r) - 2 * e * Math.sin(Mr) + 4 * e * y * Math.sin(Mr) * Math.cos(2 * L0r)
    - 0.5 * y * y * Math.sin(4 * L0r) - 1.25 * e * e * Math.sin(2 * Mr));
  const minUTC = ((utcMs / 60000) % 1440 + 1440) % 1440;
  const ha = ((minUTC + eqT + 4 * lon) / 4 - 180) * D2R;
  const la = lat * D2R;
  const cosZ = Math.sin(la) * Math.sin(decl) + Math.cos(la) * Math.cos(decl) * Math.cos(ha);
  const el = 90 - Math.acos(Math.max(-1, Math.min(1, cosZ))) * R2D;
  let az = Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(la) - Math.tan(decl) * Math.cos(la)) * R2D + 180;
  az = (az + 360) % 360;
  // atmospheric refraction (NOAA)
  let r = 0;
  if (el < 85) {
    const te = Math.tan(el * D2R);
    if (el > 5) r = 58.1 / te - 0.07 / te ** 3 + 0.000086 / te ** 5;
    else if (el > -0.575) r = 1735 + el * (-518.2 + el * (103.4 + el * (-12.79 + el * 0.711)));
    else r = -20.774 / te;
    r /= 3600;
  }
  return { az, el: el + r };
}

// ----------------------------------------------------------------------------- local time helpers
const _fmt = new Intl.DateTimeFormat("en-US", {
  timeZone: TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", second: "2-digit",
});
export function tzOffsetMin(utcMs) {
  const p = Object.fromEntries(_fmt.formatToParts(new Date(utcMs)).map(x => [x.type, x.value]));
  const asUTC = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return Math.round((asUTC - Math.floor(utcMs / 1000) * 1000) / 60000);
}
/** UTC ms of local minute m on dateStr (YYYY-MM-DD) in Europe/Zurich. */
export function localMinuteToUTC(dateStr, m) {
  const [Y, Mo, D] = dateStr.split("-").map(Number);
  const guess = Date.UTC(Y, Mo - 1, D, 0, m);
  return guess - tzOffsetMin(guess - 2 * 3600e3) * 60000;
}
/** Today's date and minute in Zurich. */
export function nowLocal() {
  const p = Object.fromEntries(_fmt.formatToParts(new Date()).map(x => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, minute: (+p.hour) * 60 + (+p.minute) };
}
export const fmtMin = m => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(Math.round(m) % 60).padStart(2, "0")}`;
export function fmtDur(min) {
  if (!isFinite(min)) return "–";
  min = Math.round(min);
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")}`;
}

// ----------------------------------------------------------------------------- sun table
/**
 * For every terrace and every local minute of the day: % of sample points in sun.
 * horizon: Uint8Array (n_points * nAz), half-degrees.  Returns {pct: Uint8Array(nT*1440), el, az}
 */
/** Is MMDD date inside a [startMMDD, endMMDD] season (may wrap over new year)? null = all year. */
export function inSeason(season, dateStr) {
  if (!season) return true;
  const md = +dateStr.slice(5, 7) * 100 + +dateStr.slice(8, 10);
  const [a, b] = season;
  return a <= b ? md >= a && md <= b : md >= a || md <= b;
}

/** Sample points used on that date: all of them in season, else only the year-round ones. */
export function activePoints(T, dateStr) {
  return T.ny === undefined || inSeason(T.season, dateStr) ? T.n : T.ny;
}

/** Bare-tree horizon from horizon_bare.bin (build.py, already inflated): leafy minus bare, per point and azimuth. */
export function bareHorizon(delta, horizon, leafoff) {
  if (!delta || !leafoff || delta.length !== horizon.length) return null;
  const hz = new Uint8Array(horizon.length);
  for (let k = 0; k < hz.length; k++) hz[k] = horizon[k] - delta[k];
  return { hz, season: leafoff };
}

/**
 * bare (bareHorizon, optional): in its leaf-off season a point is lit when the sun clears its bare-tree horizon;
 * fpct is then the % of points lit only through bare branches (part of pct), null out of season.
 */
export function sunTable(terraces, horizon, azMin, azMax, dateStr, bare = null) {
  const nAz = azMax - azMin + 1, nT = terraces.length;
  const nAct = terraces.map(T => activePoints(T, dateStr));
  const closed = nAct.map(n => n === 0);   // summer-only terrace out of season
  const el = new Float32Array(1440), az = new Float32Array(1440);
  for (let m = 0; m < 1440; m++) {
    const p = solarPosition(localMinuteToUTC(dateStr, m));
    el[m] = p.el; az[m] = p.az;
  }
  const pct = new Uint8Array(nT * 1440);
  const B = bare && inSeason(bare.season, dateStr) ? bare : null, fpct = B ? new Uint8Array(nT * 1440) : null;
  for (let m = 0; m < 1440; m++) {
    if (el[m] <= 0) continue;
    const a = Math.round(az[m]) - azMin;
    if (a < 0 || a >= nAz) continue;
    const e2 = el[m] * 2;
    for (let t = 0; t < nT; t++) {
      // out of season: still compute the sun on the whole (summer) footprint, so the app can say
      // "closed, but it is sunny there"; `closed` flags it
      const T = terraces[t], n = nAct[t] || T.n;
      if (n === 0) continue;
      let lit = 0, filt = 0;
      for (let k = 0; k < n; k++) {
        if (e2 > horizon[(T.off + k) * nAz + a]) { lit++; continue; }
        if (B && e2 > B.hz[(T.off + k) * nAz + a]) filt++;
      }
      pct[t * 1440 + m] = Math.round(100 * (lit + filt) / n);
      if (filt) fpct[t * 1440 + m] = Math.round(100 * filt / n);
    }
  }
  return { pct, fpct, el, az, closed };
}

/** Continuous sun from arrival minute (until shade, closing or end of day) + when sun returns. */
export function sunAfter(pct, t, mArr, thr, closeMin = 1440) {
  const base = t * 1440;
  const m0 = Math.max(0, Math.ceil(mArr));
  const end = Math.min(1440, closeMin);
  let cont = 0, total = 0, returns = null, shadeAt = null;
  const sunnyNow = m0 < end && pct[base + m0] >= thr;
  let run = sunnyNow;
  for (let m = m0; m < end; m++) {
    const s = pct[base + m] >= thr;
    if (s) {
      total++;
      if (run) cont++;
      if (returns === null && !sunnyNow) returns = m;
    } else if (run) { run = false; shadeAt = m; }
  }
  return { sunnyNow, cont, total, returns, shadeAt: sunnyNow ? (shadeAt ?? end) : null, pctNow: m0 < 1440 ? pct[base + m0] : 0 };
}

// ----------------------------------------------------------------------------- street graph
const F_FOOT = 1, F_BF = 2, F_BB = 4, F_STEPS = 8;

function walkSpeed(gr) { // Tobler hiking function, m/s (5 km/h on flat)
  return 6 * Math.exp(-3.5 * Math.abs(gr + 0.05)) / 3.6 * 0.99;
}
function bikeSpeed(gr) { // m/s, 15 km/h on flat
  const v = 15 / 3.6;
  return gr > 0 ? v * Math.max(0.3, 1 - 8 * gr) : v * Math.min(1.6, 1 - 4 * gr);
}

export function buildGraph(G) {
  const n = G.n;
  const lat0 = G.lat[0] / 1e6 * D2R;
  const kx = 111320 * Math.cos(lat0), ky = 110540;
  const x = new Float64Array(n), y = new Float64Array(n), z = new Float32Array(n);
  for (let i = 0; i < n; i++) { x[i] = G.lon[i] / 1e6 * kx; y[i] = G.lat[i] / 1e6 * ky; z[i] = G.z[i] / 10; }
  const m = G.u.length;
  const walk = [], bike = [];
  for (let k = 0; k < m; k++) {
    const u = G.u[k], v = G.v[k], f = G.f[k], L = Math.max(G.len[k] / 10, 0.1);
    let gr = (z[v] - z[u]) / L; gr = Math.max(-0.4, Math.min(0.4, gr));
    if (f & F_FOOT) {
      const st = f & F_STEPS ? 1.6 : 1;
      walk.push([u, v, st * L / walkSpeed(gr)], [v, u, st * L / walkSpeed(-gr)]);
    }
    if (f & F_BF) bike.push([u, v, L / bikeSpeed(gr)]);
    if (f & F_BB) bike.push([v, u, L / bikeSpeed(-gr)]);
  }
  const csr = list => {
    const off = new Int32Array(n + 1);
    for (const e of list) off[e[0] + 1]++;
    for (let i = 0; i < n; i++) off[i + 1] += off[i];
    const to = new Int32Array(list.length), w = new Float32Array(list.length), pos = off.slice(0, n);
    for (const e of list) { const p = pos[e[0]]++; to[p] = e[1]; w[p] = e[2]; }
    const has = new Uint8Array(n);
    for (const e of list) { has[e[0]] = 1; has[e[1]] = 1; }
    return { off, to, w, has };
  };
  return { n, x, y, z, kx, ky, lon: G.lon, lat: G.lat, walk: csr(walk), bike: csr(bike) };
}

export function nearestNode(g, lon, lat, net) {
  const px = lon * g.kx, py = lat * g.ky;
  let best = -1, bd = Infinity;
  for (let i = 0; i < g.n; i++) {
    if (net && !net.has[i]) continue;
    const d = (g.x[i] - px) ** 2 + (g.y[i] - py) ** 2;
    if (d < bd) { bd = d; best = i; }
  }
  return { node: best, dist: Math.sqrt(bd) };
}

/** Dijkstra with binary heap. Returns {dist (s), pred}. */
/** src: a node id, or a Float64Array of start costs per node (multi-source; Infinity = not a source). */
export function dijkstra(net, n, src, maxCost = 3600) {
  const dist = new Float64Array(n).fill(Infinity), pred = new Int32Array(n).fill(-1);
  const hn = new Int32Array(net.to.length + n + 1), hc = new Float64Array(net.to.length + n + 1);
  let size = 0;
  const push = (v, c) => {
    let i = size++;
    while (i > 0) { const p = (i - 1) >> 1; if (hc[p] <= c) break; hn[i] = hn[p]; hc[i] = hc[p]; i = p; }
    hn[i] = v; hc[i] = c;
  };
  const pop = () => {
    const v = hn[0], c = hc[0], ln = hn[--size], lc = hc[size];
    let i = 0;
    for (;;) {
      let l = 2 * i + 1; if (l >= size) break;
      if (l + 1 < size && hc[l + 1] < hc[l]) l++;
      if (hc[l] >= lc) break;
      hn[i] = hn[l]; hc[i] = hc[l]; i = l;
    }
    hn[i] = ln; hc[i] = lc;
    return [v, c];
  };
  if (typeof src === "number") { dist[src] = 0; push(src, 0); }
  else for (let v = 0; v < n; v++) if (src[v] <= maxCost) { dist[v] = src[v]; push(v, src[v]); }
  while (size) {
    const [u, c] = pop();
    if (c > dist[u]) continue;
    if (c > maxCost) break;
    for (let p = net.off[u]; p < net.off[u + 1]; p++) {
      const v = net.to[p], nc = c + net.w[p];
      if (nc < dist[v]) { dist[v] = nc; pred[v] = u; push(v, nc); }
    }
  }
  return { dist, pred };
}

export function pathCoords(g, pred, target) {
  const out = [];
  for (let v = target, k = 0; v >= 0 && k < 1e5; v = pred[v], k++) out.push([g.lat[v] / 1e6, g.lon[v] / 1e6]);
  return out.reverse();
}

// ----------------------------------------------------------------------------- transit (CSA)
export function prepTransit(meta) {
  const ns = meta.stops.length, foot = Array.from({ length: ns }, () => []);
  const f = meta.foot;
  for (let i = 0; i < f.length; i += 3) foot[f[i]].push([f[i + 1], f[i + 2]]);
  return { ...meta, ns, footAdj: foot };
}

/**
 * Earliest-arrival Connection Scan from walking access times.
 * access: Float64Array(ns) seconds of walking from origin to stop (Infinity if none).
 * t0: departure, seconds of service day. Returns {arr, inConn, inFoot, board}.
 */
export function csa(T, day, access, t0, horizon = 5400, transfer = 60) {
  const ns = T.ns, c = day.c, N = day.n;
  const arr = new Float64Array(ns).fill(Infinity), ready = new Float64Array(ns).fill(Infinity);
  const inConn = new Int32Array(ns).fill(-3), inFoot = new Int32Array(ns).fill(-1);
  let maxTrip = 0;
  for (let i = 0; i < N; i++) if (c[6 * i + 4] > maxTrip) maxTrip = c[6 * i + 4];
  const board = new Int32Array(maxTrip + 1).fill(-1);
  for (let s = 0; s < ns; s++) if (isFinite(access[s])) { arr[s] = ready[s] = t0 + access[s]; inConn[s] = -1; }
  let lo = 0, hi = N;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (c[6 * mid + 2] < t0) lo = mid + 1; else hi = mid; }
  const tEnd = t0 + horizon;
  for (let i = lo; i < N; i++) {
    const j = 6 * i, dep = c[j + 2];
    if (dep > tEnd) break;
    const a = c[j], b = c[j + 1], tr = c[j + 4];
    if (board[tr] < 0) { if (ready[a] > dep) continue; board[tr] = i; }
    const at = c[j + 3];
    if (at < arr[b]) {
      arr[b] = at; inConn[b] = i; inFoot[b] = -1;
      ready[b] = Math.min(ready[b], at + transfer);
      for (const [to, w] of T.footAdj[b]) {
        const tt = at + w;
        if (tt < arr[to]) { arr[to] = tt; ready[to] = Math.min(ready[to], tt); inConn[to] = -2; inFoot[to] = b; }
      }
    }
  }
  return { arr, inConn, inFoot, board, c };
}

export function transitLegs(T, R, stop) {
  const legs = [];
  let s = stop;
  for (let k = 0; k < 12; k++) {
    const ic = R.inConn[s];
    if (ic === -1) { legs.unshift({ type: "access", to: s }); break; }
    if (ic === -2) { legs.unshift({ type: "foot", from: R.inFoot[s], to: s }); s = R.inFoot[s]; continue; }
    if (ic < 0) break;
    const c = R.c, tr = c[6 * ic + 4], bi = R.board[tr], from = c[6 * bi];
    legs.unshift({ type: "ride", from, to: s, dep: c[6 * bi + 2], arr: c[6 * ic + 3], route: T.routes[c[6 * ic + 5]] });
    s = from;
  }
  return legs;
}

/** Attach nearest bikeable node to each terrace (pedestrian zones: ride to the edge, then walk). */
export function attachBikeNodes(g, terraces) {
  for (const T of terraces) {
    const r = nearestNode(g, T.c[0], T.c[1], g.bike);
    T.bnode = r.node; T.bsnap = r.dist;
  }
}

// ----------------------------------------------------------------------------- travel times
export const WALK_FLAT = 1.33;      // m/s, for snapping distances
export const BIKE_OVERHEAD = 120;   // s, unlock + park
export const MAX_ACCESS = 15 * 60;  // s, walking to a stop

/** All travel times (seconds) from an origin. */
export function travelTimes(ctx, origin, depMinute) {
  const { g, terraces, transit, day } = ctx;
  const on = nearestNode(g, origin.lon, origin.lat, g.walk);
  const ob = nearestNode(g, origin.lon, origin.lat, g.bike);
  const W = dijkstra(g.walk, g.n, on.node, 5400);
  const B = dijkstra(g.bike, g.n, ob.node, 5400);
  // ride-then-walk: lock the bike at any node the ride reaches, then walk on the footpath network. Needed where the
  // last stretch is pedestrian-only and the bike graph is cut off from it (e.g. the Bains des Pâquis jetty).
  const seed = new Float64Array(g.n).fill(Infinity);
  for (let v = 0; v < g.n; v++) if (isFinite(B.dist[v]) && g.walk.has[v]) seed[v] = B.dist[v];
  const BW = dijkstra(g.walk, g.n, seed, 5400);
  const snapO = on.dist / WALK_FLAT, snapB = ob.dist / WALK_FLAT;
  const n = terraces.length;
  const walk = new Float64Array(n), bike = new Float64Array(n), pt = new Float64Array(n);
  const bikePark = new Int32Array(n).fill(-1);   // node where the bike is left (-1 = ride to the terrace's bike node)
  const ptStop = new Int32Array(n).fill(-1);
  let R = null;
  if (transit && day) {
    const access = new Float64Array(transit.ns).fill(Infinity);
    transit.stops.forEach((s, i) => {
      const t = W.dist[s.node] + snapO + s.snap / WALK_FLAT;
      if (t <= MAX_ACCESS) access[i] = t;
    });
    R = csa(transit, day, access, depMinute * 60, 5400);
  }
  for (let i = 0; i < n; i++) {
    const T = terraces[i], snapT = T.snap / WALK_FLAT;
    walk[i] = W.dist[T.node] + snapO + snapT;
    // ride to the nearest bikeable node, walk the rest (pedestrian zones)
    const ride = B.dist[T.bnode] + T.bsnap / WALK_FLAT, rideWalk = BW.dist[T.node] + snapT;
    if (rideWalk < ride) {
      let v = T.node; while (BW.pred[v] >= 0) v = BW.pred[v];
      bikePark[i] = v;
    }
    bike[i] = Math.min(ride, rideWalk) + snapB + BIKE_OVERHEAD;
    let best = walk[i], bs = -1;
    if (R) {
      for (let k = 0; k < T.eg.length; k += 2) {
        const s = T.eg[k], tt = R.arr[s] + T.eg[k + 1] - depMinute * 60;
        if (tt < best && (R.inConn[s] >= 0 || R.inConn[s] === -2)) { best = tt; bs = s; }
      }
    }
    pt[i] = best; ptStop[i] = bs;
  }
  return { walk, bike, pt, ptStop, bikePark, W, B, BW, R, on, ob };
}
