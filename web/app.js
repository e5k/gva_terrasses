import * as E from "./engine.js";
import * as BZ from "./bise.js";
import * as CL from "./clouds.js";
import { split } from "./cloudshadow.js";

const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const KIND = { bar: "Bar", cafe: "Café", restaurant: "Restaurant", other: "Autre" };
const MODE = { walk: "À pied", bike: "Vélo", pt: "Transports" };
const COL = { sun: "#edb957", filt: "rgba(237,185,87,.42)", shade: "#406891", off: "#9aa7ab" };

const S = {             // app state
  mode: "best", maxT: 20, minS: 30, thr: 50, kinds: new Set(["bar", "cafe", "restaurant", "other"]),
  openOnly: true, sort: "sun", date: null, dep: 0, origin: null, sel: -1,
  minF: -15,              // minimum felt temperature (UTCI, °C) at arrival; -15 = any
  minC: 0,                // minimum chance of sun (%) at arrival, clouds included; 0 = any
};
let D = {};             // loaded data
let SUN = null;         // sun table for S.date
let TT = null;          // travel times for origin + dep
let RES = [];           // evaluation per terrace
let HOURS = [];         // per terrace: null (unknown) or [[openMin, closeMin], ...] for S.date
let CLOUD = null;       // hourly cloud cover % for S.date
let WX = null;          // hourly weather for S.date (bise.js hourly()), Open-Meteo
let SMN = null;         // latest Genève-Cointrin 10-min measurement (MeteoSwiss), for "now"
let CH = null;          // chance that clouds let the sun through, per minute of S.date (clouds.js); null = no forecast
let CHSUM = null;       // its running sum: expected minutes of sun
let WXSTATE = "";       // "wait" | "ok" | "none": forecast for S.date
let V3 = null;          // 3D view (lazy), see view3d.js
let VIEW = "2d";
let ME = null;          // user's GPS position {lat, lon}
let meMarker = null;

// ------------------------------------------------------------------ boot
async function load() {
  const get = async (f, bin) => {
    const r = await fetch(`data/${f}`);
    if (!r.ok) throw new Error(`${f}: ${r.status}`);
    return bin ? new Uint8Array(await r.arrayBuffer()) : r.json();
  };
  // winter horizon with bare deciduous trees (zlib, inflated here); missing or unsupported: no filtered sun
  const bareDelta = () => fetch("data/horizon_bare.bin").then(r => r.ok && "DecompressionStream" in window
    ? new Response(r.body.pipeThrough(new DecompressionStream("deflate"))).arrayBuffer().then(b => new Uint8Array(b)) : null).catch(() => null);
  const [meta, terr, graph, hz, hb] = await Promise.all([get("meta.json"), get("terraces.json"), get("graph.json"), get("horizon.bin", 1),
    bareDelta()]);
  D = { meta, terr, hz, bare: E.bareHorizon(hb, hz, meta.leafoff), g: E.buildGraph(graph), days: {} };
  D.bise = await get("bise.json").catch(() => null);   // wind shelter + sky view per terrace (tools/bise.py)
  E.attachBikeNodes(D.g, terr);
  if (meta.transit) D.transit = E.prepTransit(await get("transit.json"));
  D.get = get;
}

async function dayFor(dateStr) {
  if (!D.transit) return null;
  const wd = new Date(dateStr + "T12:00:00Z").getUTCDay();
  const key = wd === 6 ? "sat" : wd === 0 ? "sun" : "wd";
  const k = D.transit.days[key] ? key : Object.keys(D.transit.days)[0];
  if (!D.days[k]) D.days[k] = await D.get(D.transit.days[k].file);
  D.dayKey = k;
  return D.days[k];
}

// ------------------------------------------------------------------ map
let map, layer, originMarker, routeLayer;
function initMap() {
  const [w, s, e, n] = D.meta.bbox;
  map = L.map("map", { zoomControl: true }).fitBounds([[s, w], [n, e]]);
  // Basemaps: swisstopo WMTS (free, no key) first, OSM as alternative (CARTO now needs an API key). If the active
  // layer's tiles keep failing (blocked host, ad blocker), fall back to the next one.
  const SWT = id => `https://wmts.geo.admin.ch/1.0.0/${id}/default/current/3857/{z}/{x}/{y}.jpeg`;
  const swAttr = '&copy; <a href="https://www.swisstopo.admin.ch">swisstopo</a> · SITG · &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
  // SITG city plan: only cached in LV95, so ask the MapServer to reproject on the fly (export in EPSG:3857, 512 px
  // tiles to keep street labels from being cut at every tile edge).
  const SITG = "https://raster.sitg.ge.ch/arcgis/rest/services/";
  const sitgAttr = '&copy; <a href="https://sitg.ge.ch">SITG</a> · swisstopo · &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
  const SitgLayer = L.TileLayer.extend({
    getTileUrl(c) {
      const sz = this.getTileSize(), nw = c.scaleBy(sz), se = nw.add(sz);
      const a = this._map.unproject(nw, c.z), b = this._map.unproject(se, c.z);
      const p1 = L.CRS.EPSG3857.project(a), p2 = L.CRS.EPSG3857.project(b);
      return `${SITG}${this.options.svc}/MapServer/export?bbox=${p1.x.toFixed(2)},${p2.y.toFixed(2)},${p2.x.toFixed(2)},${p1.y.toFixed(2)}` +
        `&bboxSR=3857&imageSR=3857&size=${sz.x * this.options.hd},${sz.y * this.options.hd}&dpi=${this.options.dpi * this.options.hd}&format=png&transparent=false&f=image`;
    },
  });
  const sitg = (svc, dpi = 96) => new SitgLayer("", { svc, dpi, hd: devicePixelRatio > 1.4 ? 2 : 1, tileSize: 512, zoomOffset: -1, minZoom: 11, maxZoom: 21, attribution: sitgAttr });
  const bases = {
    "Plan SITG gris": sitg("PLAN_SITG_GRIS_EPSG2056"),
    "Plan SITG couleur": sitg("PLAN_SITG_EPSG2056"),
    "Carte grise (swisstopo)": L.tileLayer(SWT("ch.swisstopo.pixelkarte-grau"), { maxZoom: 20, maxNativeZoom: 18, attribution: swAttr }),
    "Photo aérienne (SWISSIMAGE)": L.tileLayer(SWT("ch.swisstopo.swissimage"), { maxZoom: 20, maxNativeZoom: 20, attribution: swAttr }),
    "OpenStreetMap": L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 20, maxNativeZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · SITG · swisstopo' }),
  };
  const order = Object.values(bases);
  let fails = 0, loaded = 0;
  order.forEach((bl, k) => {
    bl.on("tileload", () => { loaded++; });
    bl.on("tileerror", () => {
      if (!map.hasLayer(bl) || loaded > 0 || ++fails < 4 || k === order.length - 1) return;
      console.warn("basemap failing, switching:", Object.keys(bases)[k + 1]);
      fails = 0; map.removeLayer(bl); order[k + 1].addTo(map);
    });
  });
  order[0].addTo(map);
  L.control.layers(bases, null, { position: "topright", collapsed: false }).addTo(map);
  layer = L.layerGroup().addTo(map);
  routeLayer = L.layerGroup().addTo(map);
  D.terr.forEach((t, i) => {
    t._poly = L.polygon(t.poly.map(r => r.map(([lo, la]) => [la, lo])), { weight: 1, color: COL.off, fillOpacity: .6 }).addTo(layer);
    t._dot = L.circleMarker([t.c[1], t.c[0]], { radius: 5, weight: 1.5, color: "#fff", fillColor: COL.off, fillOpacity: 1 }).addTo(layer);
    const pick = () => select(i, true);
    t._poly.on("click", pick); t._dot.on("click", pick);
  });
  const icon = L.divIcon({ className: "", html: '<div class="pin"></div>', iconSize: [22, 22], iconAnchor: [3, 22] });
  originMarker = L.marker([S.origin.lat, S.origin.lon], { draggable: true, icon, keyboard: true, title: "Départ" }).addTo(map);
  originMarker.on("dragend", () => { const p = originMarker.getLatLng(); setOrigin(p.lat, p.lng); });
  map.on("click", ev => setOrigin(ev.latlng.lat, ev.latlng.lng));
  map.on("popupopen", ev => ev.popup.getElement().addEventListener("click", e => {
    const b = e.target.closest("[data-act]"); if (b) popupAction(b.dataset.act, S.sel);
  }));
  map.on("popupclose", () => { S.popup = -1; });
}

function setOrigin(lat, lon) {
  S.origin = { lat, lon };
  originMarker.setLatLng([lat, lon]);
  if (V3) V3.setOrigin(lon, lat);
  routeTimes();
}

// ------------------------------------------------------------------ computations
async function onDate() {
  CLOUD = null; WX = null; WXSTATE = "wait";   // first: never pair the new date with the old forecast
  SUN = E.sunTable(D.terr, D.hz, D.meta.az_min, D.meta.az_max, S.date, D.bare);
  if (V3) V3.setDay(S.date, SUN.pct, SUN.closed);
  D.day = await dayFor(S.date);
  HOURS = D.terr.map(t => openIntervals(t.hours, S.date));
  fetchCloud(S.date);
  routeTimes();
}

function openIntervals(spec, dateStr) {
  if (!spec || typeof opening_hours === "undefined") return null;
  try {
    const oh = new opening_hours(spec, { lat: E.LAT, lon: E.LON, address: { country_code: "ch", state: "Genève" } });
    const from = new Date(E.localMinuteToUTC(dateStr, 0)), to = new Date(E.localMinuteToUTC(dateStr, 1439));
    const base = from.getTime();
    return oh.getOpenIntervals(from, to).map(([a, b]) => [Math.round((a - base) / 6e4), Math.round((b - base) / 6e4)]);
  } catch { return null; }
}
const fmtMD = md => `${String(md % 100).padStart(2, "0")}.${String(Math.floor(md / 100)).padStart(2, "0")}`;
function closeAt(i, m) {          // -> {open, close} ; close = minute the venue closes (1440 if unknown)
  const iv = HOURS[i];
  if (!iv) return { open: null, close: 1440 };
  for (const [a, b] of iv) if (m >= a && m < b) return { open: true, close: Math.min(1440, b) };
  return { open: false, close: m };
}

function routeTimes() {
  if (!S.origin || !SUN) return;
  TT = E.travelTimes({ g: D.g, terraces: D.terr, transit: D.transit, day: D.day }, S.origin, S.dep);
  evaluate();
}

function evaluate() {
  chance();
  const modes = S.mode === "best" ? ["walk", "bike", "pt"] : [S.mode];
  RES = D.terr.map((t, i) => {
    const r = { i, by: {} };
    for (const m of ["walk", "bike", "pt"]) {
      const sec = TT[m][i];
      if (!isFinite(sec)) continue;
      const arr = S.dep + sec / 60;
      // summer-only terraces out of season stay listed (a few chairs are often still out), with a note
      const h = { ...closeAt(i, Math.ceil(arr)), season: SUN.closed[i] };
      const sun = E.sunAfter(SUN.pct, i, arr, S.thr, h.open === false ? Math.ceil(arr) : h.close);
      const x = r.by[m] = { sec, arr, open: h.open, close: h.close, season: !!h.season, ...sun };
      // clouds: chance when the sun reaches the terrace (arrival, or when it comes back), expected minutes after arrival
      const a = Math.min(1439, Math.max(0, Math.ceil(arr))), at = sun.sunnyNow ? a : sun.returns;
      x.chance = CH && at !== null ? CH[at] : null;
      x.exp = CH ? CHSUM[Math.min(1440, a + sun.cont)] - CHSUM[a] : sun.cont;
    }
    let best = null;
    for (const m of modes) {
      const x = r.by[m];
      if (!x || x.sec / 60 > S.maxT) continue;
      if (!best || moreSun(x, best) < 0) best = { ...x, m };
    }
    r.best = best;
    r.felt = D.bise ? feltAt(i, best ? best.arr : S.dep) : null;
    const t0 = D.terr[i];
    r.ok = !!best && best.cont >= S.minS && (S.minF <= -15 || !r.felt || r.felt.utci >= S.minF) &&
      (!S.minC || !CH || (best.sunnyNow && best.chance * 100 >= S.minC)) && S.kinds.has(t0.kind) &&
      !(S.openOnly && best.open === false);
    return r;
  });
  if (V3) { V3.setFilter(RES.map(r => r.ok), S.thr); feed3d(); }
  render();
  if (VIEW === "3d") syncHud();
}

// most expected sun first (shadows and clouds), then most sun by shadows alone, then nearest
const moreSun = (a, b) => Math.round(b.exp) - Math.round(a.exp) || b.cont - a.cont || a.sec - b.sec;

// chance table for S.date: hourly cloud forecast, corrected around now by the sunshine measured at Cointrin
function chance() {
  let now = null;
  if (SMN && SMN.sun != null) {
    const n = E.nowLocal(), age = Math.round((Date.now() - SMN.time) / 6e4), minute = n.minute - age;
    // with the sun low, the station can be in the shade of the mountains: that says nothing about clouds
    if (n.date === S.date && age >= 0 && age <= 40 && minute >= 0 && SUN.el[minute] > 8) now = { minute, sun: Math.min(1, SMN.sun / 10) };
  }
  CH = CL.chanceTable(WX, now);
  CHSUM = CH && CL.cumulate(CH);
}

// ------------------------------------------------------------------ rendering
function sunGradient(i, from = 360, to = 1320) {
  const p = SUN.pct, base = i * 1440, span = to - from, stops = [];
  let prev = null, start = from;
  const col = s => s === 2 ? COL.sun : s === 1 ? COL.filt : "var(--line)";
  for (let m = from; m <= to; m += 5) {
    const s = m < to && p[base + m] >= S.thr ? (filtered(i, m) ? 1 : 2) : 0;
    if (prev !== null && s !== prev) {
      stops.push(`${col(prev)} ${((start - from) / span * 100).toFixed(1)}% ${((m - from) / span * 100).toFixed(1)}%`);
      start = m;
    }
    prev = s;
  }
  stops.push(`${col(prev)} ${((start - from) / span * 100).toFixed(1)}% 100%`);
  return `linear-gradient(to right, ${stops.join(",")})`;
}
// sunny only thanks to bare winter branches: in the sun with them, not without
function filtered(i, m) {
  if (!SUN.fpct) return false;
  const k = i * 1440 + Math.round(m);
  return SUN.fpct[k] > 0 && SUN.pct[k] - SUN.fpct[k] < S.thr;
}
const BRANCHES = "à travers les branches";
const pos = (m, from = 360, to = 1320) => Math.max(0, Math.min(100, (m - from) / (to - from) * 100)).toFixed(1);

const WINTER = "Normalement pas de terrasse en hiver, mais essayez toujours !";
function sunText(x, i = -1) {
  if (!x) return "Hors de portée";
  if (x.open === false) return "Fermé à l'arrivée";
  if (x.sunnyNow) return `Soleil <b>${E.fmtDur(x.cont)}</b> après l'arrivée${i >= 0 && filtered(i, Math.ceil(x.arr)) ? ` (${BRANCHES})` : ""}${x.shadeAt < 1440 ? ` · ombre à ${E.fmtMin(x.shadeAt)}` : ""}`;
  if (x.returns !== null) return `Ombre à l'arrivée · soleil à <b>${E.fmtMin(x.returns)}</b>`;
  return "À l'ombre jusqu'à la fermeture / au coucher";
}

const pc = p => `${Math.round(p * 20) * 5} %`;   // steps of 5: the forecast is no finer than that
function chanceLine(x) {
  if (!x || x.chance === null || x.open === false) return "";
  const when = x.sunnyNow ? "" : ` à ${E.fmtMin(x.returns)}`;
  return `<div class="chance"><i style="--p:${x.chance.toFixed(2)}"></i>Chance de soleil${when} <b>${pc(x.chance)}</b>${x.sunnyNow ? ` · env. ${E.fmtDur(x.exp)} avec les nuages` : ""}</div>`;
}
// thin strip under the sun bar: the greyer, the more likely the clouds
function cloudStrip(from = 360, to = 1320) {
  if (!CH) return "";
  const stops = [];
  for (let m = from; m <= to; m += 30) stops.push(`rgba(154,167,171,${(1 - CH[m]).toFixed(2)}) ${pos(m, from, to)}%`);
  return `<div class="clouds" title="Nuages prévus : plus c'est gris, moins le soleil a de chances de passer" style="background:linear-gradient(to right,${stops.join(",")})"></div>`;
}
const daysAhead = () => Math.round((Date.parse(S.date) - Date.parse(E.nowLocal().date)) / 864e5);
function cloudText(m, el) {
  if (!CH) return WXSTATE === "wait" ? "" : ` · ${daysAhead() > 14 ? "pas de prévision de nuages si loin" : "prévision de nuages indisponible"} (ombres seules)`;
  const cc = CLOUD[Math.floor(m / 60)];
  return (cc == null ? "" : ` · nébulosité ${Math.round(cc)} %`) + (el > 0 ? ` · chance de soleil <b>${pc(CH[m])}</b>` : "") +
    (daysAhead() > 5 ? " (à plus de 5 jours, simple tendance)" : "");
}

function render() {
  const shown = RES.filter(r => r.ok);
  const key = S.sort === "time" ? (a, b) => a.best.sec - b.best.sec
    : S.sort === "felt" ? (a, b) => (b.felt?.utci ?? -99) - (a.felt?.utci ?? -99) || a.best.sec - b.best.sec
      : (a, b) => moreSun(a.best, b.best);
  shown.sort(key);
  const pinned = S.sel >= 0 && !RES[S.sel].ok && RES[S.sel].best ? [RES[S.sel]] : [];
  $("count").textContent = `${shown.length} terrasse${shown.length === 1 ? "" : "s"} sur ${D.terr.length}`;
  $("list").innerHTML = [...pinned, ...shown.slice(0, 150)].map(r => {
    const t = D.terr[r.i], b = r.best;
    return `<li data-i="${r.i}" tabindex="0" class="${r.i === S.sel ? "sel" : ""}">${r.ok ? "" : `<span class="pinned">Sélection, hors de vos filtres</span>`}
      <div class="name"><span>${esc(t.name)}</span><span class="k">${KIND[t.kind] || ""}</span></div>
      <div class="sunline ${b.sunnyNow ? "yes" : ""}">${sunText(b, r.i)}</div>${chanceLine(b)}${r.felt ? feltLine(r.felt) : ""}${SUN.closed[r.i] ? `<div class="winter">${WINTER}</div>` : ""}
      <div class="bar" style="background:${sunGradient(r.i)}"><i style="left:${pos(S.dep)}%"></i><i class="arr" style="left:${pos(b.arr)}%"></i></div>
      <div class="meta"><span>${MODE[b.m]} <b>${Math.round(b.sec / 60)} min</b></span><span>arrivée ${E.fmtMin(b.arr)}</span>${t.footprint === "approx" ? "<span>emprise estimée</span>" : ""}</div>
    </li>`;
  }).join("") || `<li class="muted">Aucune terrasse ne correspond. Augmentez le temps de trajet ou réduisez le soleil ou la chance de soleil minimum.</li>`;
  // map colours
  for (const r of RES) {
    const t = D.terr[r.i];
    const c = !r.ok ? COL.off : r.best.sunnyNow ? COL.sun : COL.shade;
    const sel = r.i === S.sel;
    t._poly.setStyle({ color: sel ? "#b84e25" : c, weight: sel ? 3 : 1, fillColor: c, fillOpacity: r.ok ? .75 : .35 });
    t._dot.setStyle({ fillColor: c, color: sel ? "#b84e25" : "#fff", weight: sel ? 3 : 1.5, radius: sel ? 8 : r.ok ? 6 : 3.5, fillOpacity: r.ok ? 1 : .6 });
    if (r.ok || sel) t._dot.bringToFront();
  }
  if (S.sel >= 0) detail(S.sel);
  status();
}

function status() {
  const m = Math.round(S.dep);
  const el = SUN.el[m];
  let set = null;
  for (let k = 1439; k > 0; k--) if (SUN.el[k] > 0) { set = k; break; }
  $("status").innerHTML = (D.meta.synthetic ? "<b>Données de test synthétiques</b> · " : "") + `${el > 0 ? `Soleil à ${el.toFixed(0)}° d'élévation` : "Soleil couché"} · coucher ${set ? E.fmtMin(set) : "–"}` +
    cloudText(m, el) + wxText(m) +
    (D.day ? `<br><span class="small">Horaire TP : ${{ wd: "jour de semaine", sat: "samedi", sun: "dimanche" }[D.dayKey]} type (${esc(D.transit.days[D.dayKey].date)})</span>` : "");
}

function popupHTML(i) {
  const t = D.terr[i], r = RES[i], b = r?.best || Object.values(r?.by || {})[0];
  const pctNow = SUN.pct[i * 1440 + Math.round(S.dep)];
  return `<button class="x" data-act="close" aria-label="Fermer">×</button>
    <h3>${esc(t.name)}</h3>
    <div class="meta"><span>${KIND[t.kind] || ""}</span><span>${t.area} m²</span>${SUN.closed[i] ? "<span>hors saison</span>" : ""}</div>
    <div class="popsun">${b ? sunText(b, i) : "Hors de portée"}</div>${chanceLine(b)}${feltPop(i, b ? b.arr : S.dep)}${SUN.closed[i] ? `<div class="winter">${WINTER}${t.season ? ` <span>(terrasse d'été du ${fmtMD(t.season[0])} au ${fmtMD(t.season[1])})</span>` : ""}</div>` : ""}
    <div class="bar" style="background:${sunGradient(i)}"><i style="left:${pos(S.dep)}%"></i>${b ? `<i class="arr" style="left:${pos(b.arr)}%"></i>` : ""}</div>${cloudStrip()}
    <div class="meta small"><span>Maintenant ${pctNow} % au soleil${filtered(i, S.dep) ? ` (${BRANCHES})` : ""}</span>${b ? `<span>${MODE[b.m || "walk"]} <b>${Math.round(b.sec / 60)} min</b></span>` : ""}${t.hours ? `<span>${esc(t.hours)}</span>` : ""}</div>
    <div class="popbtns"><button class="btn" data-act="more">Détails</button><button class="btn ghost" data-act="${VIEW === "3d" ? "2d" : "3d"}">${VIEW === "3d" ? "Voir sur la carte" : "Voir en 3D"}</button></div>`;
}
function popupAction(act, i) {
  if (act === "close") { closePopups(); return; }
  if (act === "more") { $("detail").scrollIntoView({ behavior: "smooth", block: "start" }); return; }
  if (act === "3d" || act === "2d") setView(act).then(() => select(i));
}
function closePopups() { map.closePopup(); $("pop3d").hidden = true; S.popup = -1; }

function detail(i) {
  const t = D.terr[i], r = RES[i];
  const rows = ["walk", "bike", "pt"].map(m => {
    const x = r.by[m];
    if (!x) return `<tr><td>${MODE[m]}</td><td>–</td></tr>`;
    const walkOnly = m === "pt" && TT.ptStop[i] < 0;
    return `<tr><td>${MODE[m]}</td><td><b>${Math.round(x.sec / 60)} min</b> → ${E.fmtMin(x.arr)}${walkOnly ? " (à pied, plus rapide)" : ""}<br>${sunText(x, i)}${chanceLine(x)}</td></tr>`;
  }).join("");
  let legs = "";
  if (TT.R && TT.ptStop[i] >= 0) {
    const st = D.transit.stops;
    legs = `<ol class="legs">${E.transitLegs(D.transit, TT.R, TT.ptStop[i]).map(l =>
      l.type === "ride" ? `<li>${esc(l.route[1])} <b>${esc(l.route[0])}</b> ${E.fmtMin(l.dep / 60)} ${esc(st[l.from].name)} → ${E.fmtMin(l.arr / 60)} ${esc(st[l.to].name)}</li>`
        : l.type === "foot" ? `<li>correspondance à pied → ${esc(st[l.to].name)}</li>`
          : `<li>à pied jusqu'à ${esc(st[l.to].name)}</li>`).join("")}<li>à pied jusqu'à la terrasse</li></ol>`;
  }
  const iv = HOURS[i];
  const hours = t.hours ? `${esc(t.hours)}${iv === null ? " (non interprété)" : ""}` : "inconnus";
  const pct = SUN.pct[i * 1440 + Math.round(r.best?.arr ?? S.dep)];
  $("detail").hidden = false;
  $("detail").innerHTML = `
    <h2>${esc(t.name)}</h2>
    <div class="meta"><span>${KIND[t.kind]}</span><span>${t.area} m²</span><span>${t.footprint === "sitg" ? "emprise SITG" : "emprise estimée (OSM)"}</span>${t.layers.map(l => `<span>${esc(l)}</span>`).join("")}${t.season ? `<span>${SUN.closed[i] ? "hors saison" : "partie d'été"} ${fmtMD(t.season[0])}–${fmtMD(t.season[1])}</span>` : ""}</div>
    <div><div class="bar" style="background:${sunGradient(i)}"><i style="left:${pos(S.dep)}%"></i>${r.best ? `<i class="arr" style="left:${pos(r.best.arr)}%"></i>` : ""}</div>${cloudStrip()}
      <div class="axis"><span>06:00</span><span>10:00</span><span>14:00</span><span>18:00</span><span>22:00</span></div>
      <div class="small muted">${pct} % de la terrasse au soleil à l'arrivée${filtered(i, r.best?.arr ?? S.dep) ? `, ${BRANCHES} (arbres sans feuilles)` : ""}</div></div>
    <table>${rows}</table>${legs}
    <div class="small">Horaires : ${hours}</div>
    <div class="small">${t.osm ? `<a href="https://www.openstreetmap.org/${{ n: "node", w: "way", r: "relation" }[t.osm[0]]}/${t.osm.slice(1)}" target="_blank" rel="noopener">OSM</a>` : ""}
      ${t.web ? ` · <a href="${esc(t.web)}" target="_blank" rel="noopener">site web</a>` : ""}</div>`;
  drawRoute(i);
}

let LEGS = [];           // itinerary of the selected terrace: [{type: walk|bike|ride|foot, pts: [[lat, lon], ...]}]
function routeLegs(i) {
  const r = RES[i];
  if (!r?.best) return [];
  const t = D.terr[i], m = r.best.m, end = [t.c[1], t.c[0]];
  if (m === "bike") {
    const park = TT.bikePark[i];
    if (park < 0) return [{ type: "bike", pts: [...E.pathCoords(D.g, TT.B.pred, t.bnode), end] }];
    return [{ type: "bike", pts: E.pathCoords(D.g, TT.B.pred, park) },          // ride, then walk the pedestrian part
      { type: "walk", pts: [...E.pathCoords(D.g, TT.BW.pred, t.node), end] }];
  }
  if (m === "pt" && TT.ptStop[i] >= 0) {
    const st = D.transit.stops, out = [];
    for (const l of E.transitLegs(D.transit, TT.R, TT.ptStop[i])) {
      if (l.type === "access") out.push({ type: "walk", pts: E.pathCoords(D.g, TT.W.pred, st[l.to].node) });
      else out.push({ type: l.type === "ride" ? "ride" : "foot", pts: [[st[l.from].lat, st[l.from].lon], [st[l.to].lat, st[l.to].lon]] });
    }
    const s = st[TT.ptStop[i]];
    out.push({ type: "walk", pts: [[s.lat, s.lon], end] });
    return out;
  }
  return [{ type: "walk", pts: [...E.pathCoords(D.g, TT.W.pred, t.node), end] }];
}

function drawRoute(i) {
  routeLayer.clearLayers();
  LEGS = routeLegs(i);
  const style = { color: "#b84e25", weight: 4, opacity: .9 };
  for (const l of LEGS) {
    const o = l.type === "ride" ? { ...style, color: "#266c6a", weight: 6 } : l.type === "bike" ? style : l.type === "foot" ? { ...style, weight: 3 } : { ...style, dashArray: "2 7" };
    L.polyline(l.pts, o).addTo(routeLayer);
  }
  V3?.setRoute(LEGS);
}

function select(i, fromMap) {
  S.sel = i; S.popup = i;
  render();
  const li = document.querySelector(`#list li[data-i="${i}"]`);
  if (li) { li.scrollIntoView({ block: "nearest", behavior: "smooth" }); li.classList.add("flash"); setTimeout(() => li.classList.remove("flash"), 1300); }
  const t = D.terr[i];
  if (VIEW === "2d") {
    if (!fromMap) map.panTo([t.c[1], t.c[0]]);
    L.popup({ offset: [0, -6], maxWidth: 280, closeButton: false, className: "pop" }).setLatLng([t.c[1], t.c[0]]).setContent(popupHTML(i)).openOn(map);
  } else {
    V3.select(i);
    if (!fromMap) V3.focus(i);
    $("pop3d").innerHTML = popupHTML(i); $("pop3d").hidden = false;
    syncHud();
  }
}

// ------------------------------------------------------------------ weather (optional, Open-Meteo)
async function fetchCloud(dateStr) {
  try {
    const vars = "cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high,temperature_2m,relative_humidity_2m,wind_speed_10m,wind_direction_10m,wind_gusts_10m,direct_normal_irradiance_instant,diffuse_radiation_instant";
    const u = `https://api.open-meteo.com/v1/forecast?latitude=${E.LAT}&longitude=${E.LON}&hourly=${vars}&timezone=Europe%2FZurich&start_date=${dateStr}&end_date=${dateStr}`;
    const js = await (await fetch(u)).json();
    if (js.hourly && dateStr === S.date) {
      const h = js.hourly;
      h.direct_normal_irradiance = h.direct_normal_irradiance_instant; h.diffuse_radiation = h.diffuse_radiation_instant;
      CLOUD = h.cloud_cover; WX = BZ.hourly(js);
    }
  } catch { /* offline */ }
  if (dateStr !== S.date) return;
  WXSTATE = WX ? "ok" : "none";   // none: out of forecast range (about 16 days), offline or over Open-Meteo's daily limit
  if (TT) evaluate();
}

// ------------------------------------------------------------------ felt temperature (UTCI, bise.js), every terrace
// Weather for a minute of S.date: the latest Genève-Cointrin measurement (MeteoSwiss SMN, every 10 min) when the
// chosen time is within half an hour of now, else Open-Meteo's hourly forecast / recent past, interpolated.
// Radiation always comes from Open-Meteo (clear-sky estimate scaled by cloud cover when missing).
const FELT = [
  { max: -6, c: "#bfe3f5", t: "glacial" }, { max: 0, c: "#5b8fd0", t: "froid" }, { max: 6, c: "#6fb3a0", t: "frais" },
  { max: 12, c: "#edb957", t: "doux" }, { max: 99, c: "#e0763c", t: "chaud" },
];
const feltClass = u => FELT.findIndex(f => u < f.max);
const DEFAULT_WX = { ta: 5, rh: 70, ws: 10, wd: 45, gust: 18, cloud: 30 };   // when there is no weather for the date
let wxCache = { key: "", w: null };
async function fetchSMN() {
  try {
    const r = await fetch("https://data.geo.admin.ch/ch.meteoschweiz.messwerte-aktuell/VQHA80.csv", { cache: "no-store" });
    if (r.ok) { SMN = BZ.parseSMN(await r.text()); wxCache.key = ""; if (TT) evaluate(); }
  } catch { /* offline */ }
}
function weatherAt(m) {
  const key = `${S.date}|${Math.round(m)}|${!!WX}|${SMN?.time}`;
  if (wxCache.key === key) return wxCache.w;
  let w = null, src = "";
  if (WX) {
    const h = Math.max(0, Math.min(23, m / 60 - 0.0001)), k = Math.min(22, Math.floor(h)), u = h - k, a = WX[k], b = WX[k + 1] || a;
    const lin = f => a[f] == null ? b[f] : b[f] == null ? a[f] : a[f] * (1 - u) + b[f] * u;
    const dx = (1 - u) * a.ws * Math.sin(a.wd * Math.PI / 180) + u * b.ws * Math.sin(b.wd * Math.PI / 180);
    const dy = (1 - u) * a.ws * Math.cos(a.wd * Math.PI / 180) + u * b.ws * Math.cos(b.wd * Math.PI / 180);
    w = { ta: lin("ta"), rh: lin("rh"), ws: lin("ws"), wd: (Math.atan2(dx, dy) * 180 / Math.PI + 360) % 360, gust: lin("gust"),
      cloud: lin("cloud"), dni: lin("dni"), dif: lin("dif") };
    src = "prévision Open-Meteo";
  }
  const now = E.nowLocal();
  if (SMN && SMN.ta != null && S.date === now.date && Math.abs(m - now.minute) <= 30) {
    w = { ...(w || { cloud: CLOUD ? CLOUD[Math.floor(m / 60)] : 20 }), ta: SMN.ta, rh: SMN.rh ?? w?.rh ?? 70, ws: SMN.ws ?? w?.ws, wd: SMN.wd ?? w?.wd, gust: SMN.gust ?? w?.gust };
    src = `mesure MeteoSuisse Cointrin ${new Date(SMN.time).toLocaleTimeString("fr-CH", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Zurich" })}`;
  }
  if (!w) { w = { ...DEFAULT_WX }; src = "pas de météo pour cette date : valeurs par défaut"; }
  if (w.dni == null || w.dif == null) { const el = SUN?.el[Math.round(m)] ?? 0; Object.assign(w, BZ.clearSky(el, w.cloud ?? 20)); }
  w.src = src;
  wxCache = { key, w };
  return w;
}
function feltAt(i, m) {
  const mm = Math.max(0, Math.min(1439, Math.round(m)));
  const k = i * 1440 + mm, through = SUN.fpct ? SUN.fpct[k] : 0;   // bare branches let ~60 % of the direct sun through
  return BZ.felt(D.bise, i, weatherAt(mm), SUN.el[mm], (SUN.pct[k] - 0.4 * through) / 100);
}
const compass = d => ["N", "NE", "E", "SE", "S", "SO", "O", "NO"][Math.round(d / 45) % 8];
const fmtT = x => `${x < 0 ? "−" : ""}${Math.abs(Math.round(x))} °C`;
function feltLine(f) {
  const k = feltClass(f.utci);
  return `<div class="felt"><i style="background:${FELT[k].c}"></i>Ressenti <b>${fmtT(f.utci)}</b> · vent ${Math.round(f.va * 3.6)} km/h</div>`;
}
function feltPop(i, m) {
  if (!D.bise) return "";
  const mm = Math.max(0, Math.min(1439, Math.round(m))), w = weatherAt(mm), el = SUN.el[mm];
  const sun = BZ.felt(D.bise, i, w, el, 1), shade = BZ.felt(D.bise, i, w, el, 0), here = feltAt(i, mm);
  const f = BZ.windFactor(D.bise, i, w.wd);
  return `<div class="feltpop">${feltLine(here)}<div class="small muted">${el > 0 ? `au soleil ${fmtT(sun.utci)} · à l'ombre ${fmtT(shade.utci)} · ` : ""}air ${fmtT(w.ta)} · ici ${Math.round(f * 100)} % du vent de Cointrin</div></div>`;
}
function wxText(m) {
  if (!D.bise) return "";
  const w = weatherAt(m);
  const bise = BZ.isBise(w) ? "<b>Bise</b> " : "Vent ";
  return `<br>${bise}${compass(w.wd)} ${Math.round(w.ws)} km/h (rafales ${Math.round(w.gust ?? w.ws)}) · air ${fmtT(w.ta)} · ${Math.round(w.rh)} % HR <span class="small">(${esc(w.src)})</span>`;
}
// 3D: the wind for the Jet d'eau
function feed3d() {
  if (!V3 || !SUN) return;
  const w = weatherAt(S.dep);
  V3.setWind(w.ws, w.wd, w.gust);
  // simulated cloud shadows: as much ground shaded as the chance of sun leaves out; no forecast, no clouds
  const k = Math.min(1439, Math.round(S.dep)), c = CH && split(CH[k], WX[Math.floor(k / 60)].high, CL.HIGH_OPACITY);
  if (c || WXSTATE !== "wait") V3.setClouds(c && { ...c, ws: w.ws, wd: w.wd });   // keep the old ones while a new date loads
  V3.showClouds(CLOUDS3D);
  const b = $("clouds3d");
  b.hidden = !c; b.classList.toggle("on", CLOUDS3D); b.setAttribute("aria-pressed", CLOUDS3D);
  if (c) b.textContent = `Nuages ${Math.round(c.cover * 100)} %`;
}
let CLOUDS3D = localStorage.getItem("clouds3d") !== "0";
// ------------------------------------------------------------------ controls
function bind() {
  const now = E.nowLocal();
  S.date = now.date; S.dep = now.minute;
  $("date").value = S.date; $("time").value = E.fmtMin(S.dep);
  $("date").addEventListener("change", () => { if ($("date").value) { S.date = $("date").value; onDate(); } });
  $("time").addEventListener("change", () => {
    const [h, m] = ($("time").value || "12:00").split(":").map(Number);
    S.dep = h * 60 + m; routeTimes(); if (VIEW === "3d") syncHud();
  });
  $("now").addEventListener("click", () => {
    const n = E.nowLocal(); const dChange = n.date !== S.date;
    S.date = n.date; S.dep = n.minute; $("date").value = S.date; $("time").value = E.fmtMin(S.dep);
    dChange ? onDate() : routeTimes();
  });
  $("mode").addEventListener("click", ev => {
    const b = ev.target.closest("button"); if (!b) return;
    S.mode = b.dataset.m;
    $("mode").querySelectorAll("button").forEach(x => x.classList.toggle("on", x === b));
    evaluate();
  });
  const slider = (id, key, fmt, fn = evaluate) => {
    const el = $(id), out = $(id + "v");
    const upd = () => { S[key] = +el.value; out.textContent = fmt(S[key]); };
    el.addEventListener("input", () => { upd(); fn(); });
    upd();
  };
  slider("maxT", "maxT", v => `${v} min`);
  slider("minS", "minS", v => v === 0 ? "peu importe" : E.fmtDur(v));
  slider("minF", "minF", v => v <= -15 ? "peu importe" : fmtT(v));
  slider("minC", "minC", v => v === 0 ? "peu importe" : `${v} %`);
  slider("thr", "thr", v => `${v} %`);
  $("kinds").addEventListener("change", () => {
    S.kinds = new Set([...$("kinds").querySelectorAll("input:checked")].map(x => x.value)); evaluate();
  });
  $("openOnly").addEventListener("change", ev => { S.openOnly = ev.target.checked; evaluate(); });
  $("sort").addEventListener("change", ev => { S.sort = ev.target.value; render(); });
  $("list").addEventListener("click", ev => { const li = ev.target.closest("li[data-i]"); if (li) select(+li.dataset.i); });
  $("list").addEventListener("keydown", ev => { if (ev.key === "Enter") { const li = ev.target.closest("li[data-i]"); if (li) select(+li.dataset.i); } });
  $("locate").addEventListener("click", () => {
    if (!navigator.geolocation) return;
    $("locate").textContent = "Localisation…";
    navigator.geolocation.getCurrentPosition(p => {
      $("locate").textContent = "Ma position";
      const [w, s, e, n] = D.meta.bbox, pad = 0.03;
      const { latitude: la, longitude: lo } = p.coords;
      if (lo < w - pad || lo > e + pad || la < s - pad || la > n + pad) {
        $("status").textContent = "Vous êtes hors de la zone couverte : placez l'épingle sur la carte.";
        return;
      }
      showMe(la, lo);
      setOrigin(la, lo); VIEW === "2d" ? map.panTo([la, lo]) : V3.lookAtLonLat(lo, la);
    }, () => { $("locate").textContent = "Ma position"; }, { enableHighAccuracy: true, timeout: 10000 });
  });
}

(async () => {
  try {
    await load();
  } catch (e) {
    $("load3d").hidden = true;
    $("status").textContent = `Données introuvables (${e.message}). Lancez « python build.py » puis servez le dossier web/.`;
    return;
  }
  const [w, s, e, n] = D.meta.bbox;
  S.origin = { lat: (s + n) / 2, lon: (w + e) / 2 };
  bind();
  initMap();
  const src = D.meta.sources;
  const made = new Date(D.meta.created || Date.now()), year = made.getFullYear() + (made.getMonth() === 11 ? 1 : 0);   // timetable year starts mid-December
  const L = (href, text) => `<a href="${href}" target="_blank" rel="noopener">${esc(text)}</a>`;
  const srcs = [
    L("https://ckan.opendata.swiss/perma/VDG_TERRASSE_RESTO@ville-geneve", src.terraces),
    "cadastre " + L("https://sitg.ge.ch", "SITG") + " (bâtiments, eau, ponts)",
    "inventaire cantonal des arbres " + L("https://sitg.ge.ch", "SITG") + " (arbres 3D, soleil d'hiver)",
    "MNS " + L("https://www.swisstopo.admin.ch/en/height-model-swisssurface3d-raster", src.dsm),
    src.dtm ? "MNT " + L("https://www.swisstopo.admin.ch/en/height-model-swissalti3d", src.dtm) : "",
    src.far ? "relief " + L("https://registry.opendata.aws/copernicus-dem/", src.far) : "",
    L("https://www.openstreetmap.org/copyright", src.osm),
    src.transit ? L(`https://data.opentransportdata.swiss/fr/dataset/timetable-${year}-gtfs2020`, src.transit) : "",
    "météo " + L("https://open-meteo.com/", "Open-Meteo") + " et " + L("https://opendata.swiss/fr/dataset/automatische-wetterstationen-aktuelle-messwerte", "MeteoSuisse (Genève-Cointrin)"),
    "ressenti " + L("https://www.utci.org/", "UTCI") + " (coefficients via " + L("https://github.com/CenterForTheBuiltEnvironment/pythermalcomfort", "pythermalcomfort") + ")",
    "étoiles " + L("https://github.com/ofrohn/d3-celestial", "Yale BSC via d3-celestial"),
    "lune et planètes " + L("https://github.com/cosinekitty/astronomy", "Astronomy Engine"),
  ].filter(Boolean);
  $("credits").innerHTML = `<b>Données</b> · ${srcs.join(" · ")}<br>Généré le ${esc(D.meta.created)}. Prototype : en hiver (20 nov.–9 avril), le soleil qui ne passe qu'entre les branches des feuillus est indiqué « ${BRANCHES} » (barre plus pâle) ; parasols et stores non pris en compte. La chance de soleil est une estimation tirée de la nébulosité prévue (réglée sur l'ensoleillement mesuré à Cointrin à l'automne 2026), la même pour toute la ville.`;
  await onDate();
  bind3d();
  setInterval(fetchSMN, 10 * 60e3);   // MeteoSwiss updates every 10 minutes
  fetchSMN();                // live wind for the Jet d'eau
  if (BOOT3D) setView("3d");   // 3D is the default and the page opens on it (unless "Carte" was picked meanwhile)
  try {   // show the user's position straight away when they already allowed it
    const perm = await navigator.permissions?.query({ name: "geolocation" });
    if (perm?.state === "granted") $("locate").click();
  } catch { /* no permissions API */ }
})();

// ------------------------------------------------------------------ user position
function showMe(lat, lon) {
  ME = { lat, lon };
  const icon = L.divIcon({ className: "", html: '<div class="me"></div>', iconSize: [22, 22], iconAnchor: [11, 11] });
  if (!meMarker) meMarker = L.marker([lat, lon], { icon, interactive: false, keyboard: false, zIndexOffset: 1000 }).addTo(map);
  else meMarker.setLatLng([lat, lon]);
  if (V3) V3.setMe(lon, lat);
}

// ------------------------------------------------------------------ keyboard on the 2D map
// WASD pans the Leaflet map while it is shown (arrows already pan it once it has focus). Shift = faster.
// The 3D view has its own handler in view3d.js.
{
  const held = new Set(), DIR = { KeyW: [0, -1], KeyS: [0, 1], KeyA: [-1, 0], KeyD: [1, 0] };
  let raf = 0, t0 = 0, fast = false;
  const typing = el => el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
  function step(now) {
    if (!held.size || VIEW !== "2d") { raf = 0; t0 = 0; return; }
    const dt = t0 ? Math.min(0.1, (now - t0) / 1000) : 0; t0 = now;
    let dx = 0, dy = 0; for (const c of held) { dx += DIR[c][0]; dy += DIR[c][1]; }
    const v = 600 * (fast ? 2.5 : 1) * dt, n = Math.hypot(dx, dy) || 1;   // px/s
    if (dx || dy) map.panBy([dx / n * v, dy / n * v], { animate: false });
    raf = requestAnimationFrame(step);
  }
  addEventListener("keydown", e => {
    if (!DIR[e.code] || VIEW !== "2d" || !map || e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
    held.add(e.code); fast = e.shiftKey; e.preventDefault();
    if (!raf) raf = requestAnimationFrame(step);
  });
  addEventListener("keyup", e => { held.delete(e.code); fast = e.shiftKey; });
  addEventListener("blur", () => held.clear());
}

// ------------------------------------------------------------------ 3D view
let FULL3D = ["lidar", "full"].includes(new URLSearchParams(location.search).get("style"));
// The page opens straight on the 3D stage (its loading message on top); the Leaflet map sits underneath,
// sized but covered, until the model is ready or the visitor picks "Carte".
let BOOT3D = true;
function endBoot3d() {
  BOOT3D = false; $("scene3d").hidden = true;
  $("viewtoggle").querySelectorAll("button").forEach(b => b.classList.toggle("on", b.dataset.v === "2d"));
  map?.invalidateSize();
}
async function setView(v) {
  if (v === "2d" && BOOT3D) { endBoot3d(); $("load3d").hidden = true; return; }
  if (v === VIEW) return;
  const boot = BOOT3D;
  if (v === "3d" && !V3 && !(await load3d())) { if (BOOT3D) endBoot3d(); return; }
  if (boot && !BOOT3D) return;   // "Carte" was picked while the model was loading: stay on the map
  BOOT3D = false;
  VIEW = v;
  $("viewtoggle").querySelectorAll("button").forEach(b => b.classList.toggle("on", b.dataset.v === v));
  $("map").hidden = v === "3d"; $("scene3d").hidden = v !== "3d"; $("hud3d").hidden = v !== "3d";
  closePopups();
  if (v === "3d") { V3.start(); syncHud(); if (S.sel >= 0) select(S.sel); }
  else { V3?.stop(); map.invalidateSize(); if (S.sel >= 0) select(S.sel); }
}

// builds the 3D view for the current model (drawn or LiDAR) and feeds it the app state; true on success
async function load3d() {
  {
    $("load3d").hidden = false; $("load3d").textContent = "Chargement du modèle 3D…";
    try {
      const mod = await import("./view3d.js");
      const seen = {};
      const folder = FULL3D ? "3d" : "3dlite";   // light drawn model by default, LiDAR mesh with ?style=lidar
      V3 = window.__v3 = await mod.create($("scene3d"), {
        folder,
        onProgress: (f, got) => { seen[f] = got; const g = Object.values(seen).reduce((a, x) => a + x, 0);
          $("load3d").textContent = `Chargement du modèle 3D… ${(g / 1e6).toFixed(1)} Mo`; },
        onPick: ({ i, lv95 }) => {
          if (i !== undefined) return select(i, true);
          const [lon, lat] = mod.toWGS(lv95[0], lv95[1]); closePopups(); setOrigin(lat, lon);
        },
        onFrame: () => place3dPopup(),
      });
      V3.setDay(S.date, SUN.pct, SUN.closed);
      V3.setFilter(RES.map(r => r.ok), S.thr);
      feed3d();
      V3.setTime(S.dep);
      V3.setOrigin(S.origin.lon, S.origin.lat);
      if (ME) V3.setMe(ME.lon, ME.lat);
      V3.setRoute(LEGS);
      $("load3d").hidden = true;
    } catch (e) {
      console.error(e);
      $("load3d").textContent = `Vue 3D indisponible : ${e.message}. Lancez « python build.py » (sans --no-3d).`;
      return false;
    }
  }
  return true;
}

// drawn <-> LiDAR without reloading the page: date, time, filters, origin, selection and camera all stay
async function switchModel() {
  const cam = V3?.getCam();
  FULL3D = !FULL3D; modelLabel();
  const u = new URL(location.href);
  FULL3D ? u.searchParams.set("style", "lidar") : u.searchParams.delete("style");
  history.replaceState(null, "", u);
  const old = V3; V3 = window.__v3 = null; old?.dispose(); closePopups();
  if (!(await load3d())) return;
  if (cam) V3.setCam(cam);
  if (VIEW === "3d") { V3.start(); syncHud(); if (S.sel >= 0) select(S.sel, true); }   // true: don't fly the camera
}
function modelLabel() {
  if (!$("model3d")) return;   // the HUD button is gone (Seb); ?style=lidar still loads the LiDAR mesh
  $("model3d").textContent = FULL3D ? "◇ Vue dessinée" : "▦ Relief LiDAR";
  $("model3d").title = FULL3D ? "Revenir au modèle dessiné (≈ 4 Mo)" : "Charger le relief LiDAR détaillé (≈ 37 Mo)";
}

function place3dPopup() {
  const el = $("pop3d");
  if (el.hidden || S.popup < 0) return;
  const p = V3.screenOf(S.popup);
  if (!p) { el.style.visibility = "hidden"; return; }
  // keep the card inside the stage: above the marker when there is room, else below it; slide sideways at the edges
  // and keep clear of the time bar. The arrow keeps pointing at the marker.
  const W = $("stage").clientWidth, H = $("stage").clientHeight, w = el.offsetWidth, h = el.offsetHeight, M = 10, GAP = 14;
  const hud = $("hud3d").hidden ? H : $("hud3d").offsetTop - 44;
  const top0 = 54;                                   // below the Carte/3D toggle
  let below = p[1] - GAP - h < top0;
  if (below && p[1] + 34 + h > hud) below = (p[1] - top0) < (hud - p[1]);   // neither fits: take the roomier side
  let y = below ? p[1] + 34 : p[1] - GAP - h;
  y = Math.max(top0, Math.min(hud - h, y));
  const x = Math.max(M, Math.min(W - w - M, p[0] - w / 2));
  el.classList.toggle("below", below);
  el.style.setProperty("--ax", `${Math.max(14, Math.min(w - 14, p[0] - x))}px`);
  el.style.visibility = ""; el.style.left = `${x}px`; el.style.top = `${y}px`;
}

function syncHud() {
  $("t3d").value = Math.round(S.dep); $("t3dv").textContent = E.fmtMin(S.dep);
  if (!V3) return;
  feed3d();
  V3.setTime(S.dep);
  const s = V3.sunInfo();
  const moon = s.el <= 0 && s.moonEl > 0 ? ` · Lune ${Math.round(s.moonFrac * 100)} %` : "";
  $("sun3d").textContent = (s.el <= 0 ? "Soleil couché" : s.blocked ? "Soleil derrière le relief" : `Soleil ${s.el.toFixed(0)}° · azimut ${s.az.toFixed(0)}°`) + moon;
  // band: daylight, or the selected terrace's sun
  const from = 300, to = 1435, stops = [];
  const col = v => v === 2 ? COL.sun : v === 1 ? COL.filt : "var(--line)";
  let prev = null, start = from;
  for (let m = from; m <= to; m += 5) {
    const on = m < to && (S.sel >= 0 ? SUN.pct[S.sel * 1440 + m] >= S.thr && (filtered(S.sel, m) ? 1 : 2) : SUN.el[m] > 0 && 2);
    if (prev !== null && on !== prev) { stops.push(`${col(prev)} ${((start - from) / (to - from) * 100).toFixed(1)}% ${((m - from) / (to - from) * 100).toFixed(1)}%`); start = m; }
    prev = on;
  }
  stops.push(`${col(prev)} ${((start - from) / (to - from) * 100).toFixed(1)}% 100%`);
  $("sunband").style.background = `linear-gradient(to right, ${stops.join(",")})`;
  if (S.popup >= 0 && !$("pop3d").hidden) $("pop3d").innerHTML = popupHTML(S.popup);
}

function bindFull() {          // mobile: map / 3D full screen (the panel is stacked under the stage there)
  const b = document.createElement("button");
  b.id = "fullbtn"; b.className = "chip"; b.type = "button";
  const set = on => {
    document.body.classList.toggle("full", on);
    b.textContent = on ? "✕ Réduire" : "⛶ Plein écran"; b.setAttribute("aria-pressed", on);
    setTimeout(() => { map?.invalidateSize(); if (S.popup >= 0 && VIEW === "2d") select(S.popup); }, 50);
  };
  b.addEventListener("click", () => set(!document.body.classList.contains("full")));
  $("stage").appendChild(b); set(false);
}

function bind3d() {
  bindFull();
  $("viewtoggle").addEventListener("click", ev => { const b = ev.target.closest("button"); if (b) setView(b.dataset.v); });
  $("pop3d").addEventListener("click", e => { const b = e.target.closest("[data-act]"); if (b) popupAction(b.dataset.act, S.sel); });
  let tm = 0;
  $("t3d").addEventListener("input", () => {
    S.dep = +$("t3d").value; $("time").value = E.fmtMin(S.dep); syncHud();
    clearTimeout(tm); tm = setTimeout(routeTimes, 250);   // re-route once the scrubbing pauses
  });
  // touch screens: iOS range inputs only move when the tiny thumb is grabbed and fight with page scrolling,
  // so the whole scrub strip follows the finger instead (the native input stays for mouse and keyboard)
  if (matchMedia("(pointer: coarse)").matches) {
    const sc = $("t3d").closest(".scrub"), inp = $("t3d");
    sc.classList.add("touch");
    let on = false, raf = 0, x = 0;
    const apply = () => {
      raf = 0;
      const r = inp.getBoundingClientRect(), f = Math.min(1, Math.max(0, (x - r.left) / r.width));
      const v = +inp.min + Math.round(f * (inp.max - inp.min) / 5) * 5;
      if (v !== +inp.value) { inp.value = v; inp.dispatchEvent(new Event("input")); }
    };
    const move = e => { x = e.clientX; if (!raf) raf = requestAnimationFrame(apply); };
    sc.addEventListener("pointerdown", e => { on = true; sc.setPointerCapture(e.pointerId); e.preventDefault(); move(e); });
    sc.addEventListener("pointermove", e => { if (on) { e.preventDefault(); move(e); } });
    for (const t of ["pointerup", "pointercancel"]) sc.addEventListener(t, () => { if (on) { on = false; routeTimes(); } });
  }

  $("clouds3d").addEventListener("click", () => {
    CLOUDS3D = !CLOUDS3D; localStorage.setItem("clouds3d", CLOUDS3D ? "1" : "0"); feed3d();
  });

  modelLabel();
  // Père Noël mini-game (santa.js): button in December only, ?mode=santa opens it any day
  const santaURL = new URLSearchParams(location.search).get("mode") === "santa";
  $("santa3d").hidden = !(santaURL || new Date().getMonth() === 11);
  $("santa3d").addEventListener("click", openSanta);
  if (santaURL) setTimeout(async () => { if (VIEW === "3d" || await waitFor3d()) openSanta(); }, 0);
  // street shooter (shooter.js): all year, ?mode=shoot opens it
  const shootURL = new URLSearchParams(location.search).get("mode") === "shoot";
  $("shoot3d").addEventListener("click", openShooter);
  if (shootURL) setTimeout(async () => { if (VIEW === "3d" || await waitFor3d()) openShooter(); }, 0);
  // Halloween mode: no.
  $("ghost3d").addEventListener("click", () => {
    const b = $("ghost3d"); b.classList.remove("no"); void b.offsetWidth; b.classList.add("no");
    clearTimeout(b._t); b._t = setTimeout(() => b.classList.remove("no"), 1600);
  });
  let playing = 0;
  $("play").addEventListener("click", () => {
    if (playing) { clearInterval(playing); playing = 0; $("play").textContent = "▶"; routeTimes(); return; }
    $("play").textContent = "❚❚";
    playing = setInterval(() => {
      S.dep = S.dep >= 1435 ? 300 : S.dep + 5; $("time").value = E.fmtMin(S.dep); syncHud();
    }, 80);
  });
}


// ------------------------------------------------------------------ Père Noël mini-game
let SANTA = null;
async function waitFor3d() {
  for (let k = 0; k < 600 && !V3; k++) await new Promise(r => setTimeout(r, 100));
  return !!V3;
}
async function openSanta() {
  if (SANTA) return;
  if (VIEW !== "3d") await setView("3d");
  if (!V3) return;
  closePopups();
  const { startSanta } = await import("./santa.js");
  SANTA = startSanta(V3, {
    stage: $("stage"),
    onExit() { SANTA = null; if (S.sel >= 0) V3?.select(S.sel); },
  });
}

// ------------------------------------------------------------------ street shooter (needs the drawn "lite" model)
async function openShooter() {
  if (SANTA) return;
  if (FULL3D) await switchModel();
  if (VIEW !== "3d") await setView("3d");
  if (!V3) return;
  closePopups();
  const minute = S.dep;
  V3.setTime(15 * 60);                     // play in the afternoon light; the app's time comes back on exit
  const { startShooter } = await import("./shooter.js");
  SANTA = startShooter(V3, {
    stage: $("stage"),
    start: S.origin ? [S.origin.lon, S.origin.lat] : null,   // start at the "Départ" pin (GPS position once located)
    onExit() { SANTA = null; V3?.setTime(minute); syncHud(); if (S.sel >= 0) V3?.select(S.sel); },
  });
}
