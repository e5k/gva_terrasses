// node tests/test_bise.mjs: UTCI polynomial vs pythermalcomfort 2.x/3.x utci(limit_inputs=False), MRT sanity,
// MeteoSwiss SMN parsing and the bise.json wind factors.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as B from "../web/bise.js";

const REF = [[2, 25, 3, 70, 3.3613789198455377], [2, -3, 8, 80, -19.73583438447265], [-5, -8, 12, 60, -37.514618806002005],
  [25, 50, 1, 40, 31.067518130948084], [10, 10, 0.5, 50, 10.630541033491218], [0, 30, 5, 90, -3.3641285597972876]];
for (const [ta, tr, va, rh, u] of REF) assert.ok(Math.abs(B.utci(ta, tr, va, rh) - u) < 1e-9, `utci(${ta},${tr},${va},${rh})`);

// low winter sun: Tmrt well above air in the sun, a little below it in the shade (clear sky)
const w = { ta: 2, rh: 70, el: 20, dni: 600, dif: 60, svf: 0.3 };
const sun = B.tmrt({ ...w, sun: 1 }), shade = B.tmrt({ ...w, sun: 0 });
assert.ok(sun > 18 && sun < 35, `tmrt sun ${sun}`);
assert.ok(shade > -8 && shade < 4, `tmrt shade ${shade}`);
// more wind = colder; sun = warmer
assert.ok(B.utci(2, sun, 1, 70) > B.utci(2, sun, 8, 70));
assert.ok(B.utci(2, sun, 3, 70) > B.utci(2, shade, 3, 70) + 5);

const csv = "Station/Location;Date;tre200s0;rre150z0;sre000z0;gre000z0;ure200s0;tde200s0;dkl010z0;fu3010z0;fu3010z1\n" +
  "GVE;202612181340;7.60;0.00;10.00;255.00;76.60;3.80;298.00;4.00;9.40\n";
const m = B.parseSMN(csv);
assert.deepEqual([m.ta, m.rh, m.wd, m.ws, m.gust], [7.6, 76.6, 298, 4, 9.4]);
assert.equal(new Date(m.time).toISOString(), "2026-12-18T13:40:00.000Z");

const bise = JSON.parse(readFileSync(new URL("../web/data/bise.json", import.meta.url)));
const terr = JSON.parse(readFileSync(new URL("../web/data/terraces.json", import.meta.url)));
assert.equal(bise.f.length, terr.length);
for (let i = 0; i < terr.length; i++) {
  const f = B.windFactor(bise, i, 45);
  assert.ok(f >= 0.1 && f <= 1.3, `factor ${i}`);
}
assert.ok(B.isBise({ wd: 45, ws: 30 }) && !B.isBise({ wd: 225, ws: 30 }));
console.log("bise ok");
