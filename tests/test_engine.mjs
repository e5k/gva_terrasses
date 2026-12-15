// node tests/test_engine.mjs  -- checks the browser engine against the synthetic build
import fs from "node:fs";
import * as E from "../web/engine.js";
const D = new URL("../web/data/", import.meta.url);
const J = f => JSON.parse(fs.readFileSync(new URL(f, D)));
let fail = 0;
const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) fail++; };

// 1. sun position vs reference values (pvlib, Geneva) passed in tests/sunref.json
const ref = JSON.parse(fs.readFileSync(new URL("./sunref.json", import.meta.url)));
let maxdA = 0, maxdE = 0;
for (const r of ref) {
  const p = E.solarPosition(r.utc, E.LAT, E.LON);
  maxdA = Math.max(maxdA, Math.abs(((p.az - r.az + 540) % 360) - 180));
  maxdE = Math.max(maxdE, Math.abs(p.el - r.el));
}
ok(maxdA < 0.05 && maxdE < 0.05, `solar position vs pvlib: max |daz|=${maxdA.toFixed(4)}° |del|=${maxdE.toFixed(4)}°`);

// 2. local time conversion (DST)
ok(new Date(E.localMinuteToUTC("2026-12-15", 12 * 60)).toISOString() === "2026-12-15T11:00:00.000Z", "winter noon = 11:00Z");
ok(new Date(E.localMinuteToUTC("2027-06-21", 12 * 60)).toISOString() === "2027-06-21T10:00:00.000Z", "summer noon = 10:00Z");

// 3. sun table + after-arrival logic
const meta = J("meta.json"), terr = J("terraces.json");
const hz = new Uint8Array(fs.readFileSync(new URL("horizon.bin", D)));
const S = E.sunTable(terr, hz, meta.az_min, meta.az_max, "2027-06-21");
const sunny = terr.map((t, i) => S.pct[i * 1440 + 13 * 60]);
ok(sunny.some(v => v >= 50) && sunny.some(v => v < 50), `June 13:00: ${sunny.filter(v => v >= 50).length}/${terr.length} terraces sunny`);
const a = E.sunAfter(S.pct, terr.findIndex((t, i) => sunny[i] >= 50), 13 * 60, 50);
ok(a.sunnyNow && a.cont > 0 && a.shadeAt > 13 * 60, `sunAfter: ${a.cont} min continuous, shade at ${E.fmtMin(a.shadeAt)}`);

// 4. routing
const g = E.buildGraph(J("graph.json"));
E.attachBikeNodes(g, terr);
const T = E.prepTransit(J("transit.json"));
const day = J("transit_wd.json");
const o = { lon: terr[0].c[0], lat: terr[0].c[1] };
const t0 = performance.now();
const R = E.travelTimes({ g, terraces: terr, transit: T, day }, o, 16 * 60);
console.log(`     travelTimes: ${(performance.now() - t0).toFixed(0)} ms`);
ok(R.walk[0] < 60, `walk to own terrace ${R.walk[0].toFixed(0)} s`);
const far = R.walk.reduce((bi, v, i) => v > R.walk[bi] ? i : bi, 0);
ok(R.bike[far] < R.walk[far], `bike faster than walk on far terrace (${(R.bike[far]/60).toFixed(1)} vs ${(R.walk[far]/60).toFixed(1)} min)`);
ok(Array.from(R.pt).every((v, i) => v <= R.walk[i] + 1e-6), "transit never slower than walking");

// transit from a far origin along the tram line should help
const st = T.stops.map((s, i) => [s, i]);
const tram = st.filter(([s]) => s.name.startsWith("T12"));
const far0 = tram[0][0];
const R2 = E.travelTimes({ g, terraces: terr, transit: T, day }, { lon: far0.lon, lat: far0.lat }, 16 * 60);
const gain = Array.from(R2.pt).map((v, i) => R2.walk[i] - v);
const k = gain.indexOf(Math.max(...gain));
ok(gain[k] > 300, `transit beats walking by ${(gain[k] / 60).toFixed(1)} min from the end of the tram line`);
const legs = E.transitLegs(T, R2.R, R2.ptStop[k]);
console.log("     legs:", legs.map(l => l.type === "ride" ? `${l.route[1]} ${l.route[0]} ${E.fmtMin(l.dep / 60)}→${E.fmtMin(l.arr / 60)}` : l.type).join(" | "));
ok(legs.some(l => l.type === "ride") && legs[0].type === "access", "journey reconstruction");
// 6. seasonal terraces (SITG "terrasse d'été" 01.03-31.10)
ok(E.inSeason([301, 1031], "2027-06-21") && !E.inSeason([301, 1031], "2026-12-15"), "summer season");
ok(E.inSeason([1101, 228], "2027-01-10") && !E.inSeason([1101, 228], "2027-06-21"), "winter season wraps new year");
ok(E.activePoints({ n: 10, ny: 4, season: [301, 1031] }, "2026-12-15") === 4 && E.activePoints({ n: 10 }, "2026-12-15") === 10, "active points");
const T2 = [{ ...terr[0], ny: 0, season: [301, 1031] }];
ok(E.sunTable(T2, hz, meta.az_min, meta.az_max, "2026-12-15").closed[0] && !E.sunTable(T2, hz, meta.az_min, meta.az_max, "2027-06-21").closed[0], "summer-only terrace closed in winter");
process.exit(fail ? 1 : 0);
