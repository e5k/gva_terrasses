// node tools/check_clouds.mjs: chance of sun (web/clouds.js) from the last 92 days of Open-Meteo forecasts against the
// hourly sunshine measured at Genève-Cointrin (MeteoSwiss open data, sre000h0, minutes; the stamp is the end of the hour).
import { clearChance } from "../web/clouds.js";
import { solarPosition } from "../web/engine.js";

const get = async u => { const r = await fetch(u); if (!r.ok) throw new Error(`${r.status} ${await r.text()}`); return r; };
const vars = "cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high,sunshine_duration";
const f = (await (await get(`https://api.open-meteo.com/v1/forecast?latitude=46.2044&longitude=6.1432&hourly=${vars}&timezone=GMT&past_days=92&forecast_days=1`)).json()).hourly;
const csv = (await (await get("https://data.geo.admin.ch/ch.meteoschweiz.ogd-smn/gve/ogd-smn_gve_h_recent.csv")).text()).trim().split(/\r?\n/);
const col = csv[0].split(";").indexOf("sre000h0"), obs = new Map();
for (const l of csv.slice(1)) {
  const v = l.split(";"), m = v[1].match(/(\d+)\.(\d+)\.(\d+) (\d+)/);
  if (v[col] !== "") obs.set(Date.UTC(+m[3], m[2] - 1, +m[1], +m[4]), +v[col] / 60);
}
const at = k => clearChance({ cloud: f.cloud_cover[k], low: f.cloud_cover_low[k], mid: f.cloud_cover_mid[k], high: f.cloud_cover_high[k] });
const R = [];
for (let k = 0; k < f.time.length - 1; k++) {
  const t = Date.parse(f.time[k] + "Z"), o = obs.get(t + 36e5), a = at(k), b = at(k + 1);
  if (o == null || a == null || b == null || solarPosition(t).el < 12 || solarPosition(t + 36e5).el < 12) continue;
  R.push([(a + b) / 2, o, f.sunshine_duration[k + 1] / 3600]);
}
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
const report = (name, i) => {
  const p = mean(R.map(r => r[i])), o = mean(R.map(r => r[1])), s = g => Math.sqrt(mean(R.map(r => (r[g] - mean(R.map(q => q[g]))) ** 2)));
  console.log(`${name}: mean ${p.toFixed(2)} (measured ${o.toFixed(2)}), r ${(mean(R.map(r => (r[i] - p) * (r[1] - o))) / s(i) / s(1)).toFixed(2)}, mean squared error ${mean(R.map(r => (r[i] - r[1]) ** 2)).toFixed(3)}`);
};
console.log(`${R.length} hours`);
report("chance of sun", 0); report("Open-Meteo sunshine_duration", 2);
for (let a = 0; a < 1; a += 0.2) {
  const q = R.filter(r => r[0] >= a && (r[0] < a + 0.2 || a > 0.75));
  console.log(`  chance ${Math.round(a * 100)}-${Math.round(a * 100 + 20)} %: measured ${q.length ? Math.round(mean(q.map(r => r[1])) * 100) : "-"} % (${q.length} h)`);
}
