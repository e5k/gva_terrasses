// node tests/test_clouds.mjs: chance of sun from cloud layers, hourly interpolation, station nowcast, expected minutes.
import assert from "node:assert/strict";
import * as C from "../web/clouds.js";
import { hourly, parseSMN } from "../web/bise.js";

const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} vs ${b}`);
near(C.clearChance({ cloud: 0, low: 0, mid: 0, high: 0 }), 1);
near(C.clearChance({ cloud: 100, low: 100, mid: 0, high: 0 }), 0);        // stratus
near(C.clearChance({ cloud: 100, low: 0, mid: 0, high: 100 }), 0.8);      // cirrus only
near(C.clearChance({ cloud: 75, low: 50, mid: 50, high: 0 }), 0.325);
near(C.clearChance({ cloud: 30 }), 0.7);                                  // no layers: total cover
assert.equal(C.clearChance({ cloud: null }), null);

const day = f => Array.from({ length: 24 }, (_, h) => ({ cloud: f(h) }));
const p = C.chanceTable(day(h => (h < 12 ? 100 : 0)));
near(p[11 * 60], 0); near(p[11 * 60 + 30], 0.5); near(p[12 * 60], 1); near(p[1439], 1);
assert.equal(C.chanceTable(null), null);
assert.equal(C.chanceTable(day(h => (h === 5 ? null : 0))), null);
near(C.chanceTable(day(h => (h >= 20 ? null : 40)))[1439], 0.6);           // last forecast day: evening missing

const n = C.chanceTable(day(() => 100), { minute: 600, sun: 1 });
near(n[600], 1); near(n[630], 0.5); near(n[660], 0); near(n[900], 0);

const s = C.cumulate(C.chanceTable(day(() => 40)));
near(s[700] - s[600], 60, 1e-3);

const js = { hourly: Object.fromEntries(["temperature_2m", "relative_humidity_2m", "wind_speed_10m", "wind_direction_10m",
  "cloud_cover", "cloud_cover_low", "cloud_cover_mid", "cloud_cover_high"].map((k, i) => [k, [i]])) };
js.hourly.time = ["2026-12-22T00:00"];
const h = hourly(js)[0];
assert.deepEqual([h.cloud, h.low, h.mid, h.high], [4, 5, 6, 7]);
assert.equal(parseSMN("Station/Location;Date;sre000z0\nGVE;202612181340;7.00\n").sun, 7);
console.log("clouds ok");
