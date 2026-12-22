// Bise mode: felt temperature (UTCI) per terrace from the weather, the sun table, wind shelter and sky view.
// No DOM here (tested in Node, see tests/test_bise.mjs).
//
// UTCI (Universal Thermal Climate Index, Bröde et al. 2012, Int J Biometeorol 56:481) is the air temperature of a
// reference environment (walking, 50 % RH, calm, Tmrt = Ta) that gives the same physiological strain. It combines
// air temperature, wind at 10 m, humidity and mean radiant temperature (Tmrt). The 6th-order polynomial below is
// the official operational approximation, as in pythermalcomfort (MIT) utci(); tests compare against it.

const SIG = 5.67e-8;

/** Saturation vapour pressure (hPa) over water, Hardy (1998), as in the UTCI reference code. */
export function esat(ta) {
  const g = [-2836.5744, -6028.076559, 19.54263612, -0.02737830188, 0.000016261698, 7.0229056e-10, -1.8680009e-13];
  const tk = ta + 273.15;
  let es = 2.7150305 * Math.log(tk);
  for (let i = 0; i < g.length; i++) es += g[i] * tk ** (i - 2);
  return Math.exp(es) * 0.01;
}

/** UTCI (°C). ta air °C, tr mean radiant °C, va wind m/s at 10 m, rh %. Inputs are clamped to the model's range
 *  (Ta −50…50, Tmrt−Ta −30…70, va 0.5…17 m/s). */
export function utci(ta, tr, va, rh) {
  ta = Math.max(-50, Math.min(50, ta));
  const D = Math.max(-30, Math.min(70, tr - ta));
  va = Math.max(0.5, Math.min(17, va));
  const Pa = Math.min(5, esat(ta) * rh / 100 / 10);   // kPa
  const Ta = ta;
  return Ta + 0.607562052 + -0.0227712343 * Ta + 8.06470249e-4 * Ta * Ta + -1.54271372e-4 * Ta * Ta * Ta + -3.24651735e-6 * Ta * Ta * Ta * Ta + 7.32602852e-8 * Ta * Ta * Ta * Ta * Ta + 1.35959073e-9 * Ta * Ta * Ta * Ta * Ta * Ta + -2.25836520 * va + 0.0880326035 * Ta * va + 0.00216844454 * Ta * Ta * va + -1.53347087e-5 * Ta * Ta * Ta * va + -5.72983704e-7 * Ta * Ta * Ta * Ta * va + -2.55090145e-9 * Ta * Ta * Ta * Ta * Ta * va + -0.751269505 * va * va + -0.00408350271 * Ta * va * va + -5.21670675e-5 * Ta * Ta * va * va + 1.94544667e-6 * Ta * Ta * Ta * va * va + 1.14099531e-8 * Ta * Ta * Ta * Ta * va * va + 0.158137256 * va * va * va + -6.57263143e-5 * Ta * va * va * va + 2.22697524e-7 * Ta * Ta * va * va * va + -4.16117031e-8 * Ta * Ta * Ta * va * va * va + -0.0127762753 * va * va * va * va + 9.66891875e-6 * Ta * va * va * va * va + 2.52785852e-9 * Ta * Ta * va * va * va * va + 4.56306672e-4 * va * va * va * va * va + -1.74202546e-7 * Ta * va * va * va * va * va + -5.91491269e-6 * va * va * va * va * va * va + 0.398374029 * D + 1.83945314e-4 * Ta * D + -1.73754510e-4 * Ta * Ta * D + -7.60781159e-7 * Ta * Ta * Ta * D + 3.77830287e-8 * Ta * Ta * Ta * Ta * D + 5.43079673e-10 * Ta * Ta * Ta * Ta * Ta * D + -0.0200518269 * va * D + 8.92859837e-4 * Ta * va * D + 3.45433048e-6 * Ta * Ta * va * D + -3.77925774e-7 * Ta * Ta * Ta * va * D + -1.69699377e-9 * Ta * Ta * Ta * Ta * va * D + 1.69992415e-4 * va * va * D + -4.99204314e-5 * Ta * va * va * D + 2.47417178e-7 * Ta * Ta * va * va * D + 1.07596466e-8 * Ta * Ta * Ta * va * va * D + 8.49242932e-5 * va * va * va * D + 1.35191328e-6 * Ta * va * va * va * D + -6.21531254e-9 * Ta * Ta * va * va * va * D + -4.99410301e-6 * va * va * va * va * D + -1.89489258e-8 * Ta * va * va * va * va * D + 8.15300114e-8 * va * va * va * va * va * D + 7.55043090e-4 * D * D + -5.65095215e-5 * Ta * D * D + -4.52166564e-7 * Ta * Ta * D * D + 2.46688878e-8 * Ta * Ta * Ta * D * D + 2.42674348e-10 * Ta * Ta * Ta * Ta * D * D + 1.54547250e-4 * va * D * D + 5.24110970e-6 * Ta * va * D * D + -8.75874982e-8 * Ta * Ta * va * D * D + -1.50743064e-9 * Ta * Ta * Ta * va * D * D + -1.56236307e-5 * va * va * D * D + -1.33895614e-7 * Ta * va * va * D * D + 2.49709824e-9 * Ta * Ta * va * va * D * D + 6.51711721e-7 * va * va * va * D * D + 1.94960053e-9 * Ta * va * va * va * D * D + -1.00361113e-8 * va * va * va * va * D * D + -1.21206673e-5 * D * D * D + -2.18203660e-7 * Ta * D * D * D + 7.51269482e-9 * Ta * Ta * D * D * D + 9.79063848e-11 * Ta * Ta * Ta * D * D * D + 1.25006734e-6 * va * D * D * D + -1.81584736e-9 * Ta * va * D * D * D + -3.52197671e-10 * Ta * Ta * va * D * D * D + -3.36514630e-8 * va * va * D * D * D + 1.35908359e-10 * Ta * va * va * D * D * D + 4.17032620e-10 * va * va * va * D * D * D + -1.30369025e-9 * D * D * D * D + 4.13908461e-10 * Ta * D * D * D * D + 9.22652254e-12 * Ta * Ta * D * D * D * D + -5.08220384e-9 * va * D * D * D * D + -2.24730961e-11 * Ta * va * D * D * D * D + 1.17139133e-10 * va * va * D * D * D * D + 6.62154879e-10 * D * D * D * D * D + 4.03863260e-13 * Ta * D * D * D * D * D + 1.95087203e-12 * va * D * D * D * D * D + -4.73602469e-12 * D * D * D * D * D * D + 5.12733497 * Pa + -0.312788561 * Ta * Pa + -0.0196701861 * Ta * Ta * Pa + 9.99690870e-4 * Ta * Ta * Ta * Pa + 9.51738512e-6 * Ta * Ta * Ta * Ta * Pa + -4.66426341e-7 * Ta * Ta * Ta * Ta * Ta * Pa + 0.548050612 * va * Pa + -0.00330552823 * Ta * va * Pa + -0.00164119440 * Ta * Ta * va * Pa + -5.16670694e-6 * Ta * Ta * Ta * va * Pa + 9.52692432e-7 * Ta * Ta * Ta * Ta * va * Pa + -0.0429223622 * va * va * Pa + 0.00500845667 * Ta * va * va * Pa + 1.00601257e-6 * Ta * Ta * va * va * Pa + -1.81748644e-6 * Ta * Ta * Ta * va * va * Pa + -1.25813502e-3 * va * va * va * Pa + -1.79330391e-4 * Ta * va * va * va * Pa + 2.34994441e-6 * Ta * Ta * va * va * va * Pa + 1.29735808e-4 * va * va * va * va * Pa + 1.29064870e-6 * Ta * va * va * va * va * Pa + -2.28558686e-6 * va * va * va * va * va * Pa + -0.0369476348 * D * Pa + 0.00162325322 * Ta * D * Pa + -3.14279680e-5 * Ta * Ta * D * Pa + 2.59835559e-6 * Ta * Ta * Ta * D * Pa + -4.77136523e-8 * Ta * Ta * Ta * Ta * D * Pa + 8.64203390e-3 * va * D * Pa + -6.87405181e-4 * Ta * va * D * Pa + -9.13863872e-6 * Ta * Ta * va * D * Pa + 5.15916806e-7 * Ta * Ta * Ta * va * D * Pa + -3.59217476e-5 * va * va * D * Pa + 3.28696511e-5 * Ta * va * va * D * Pa + -7.10542454e-7 * Ta * Ta * va * va * D * Pa + -1.24382300e-5 * va * va * va * D * Pa + -7.38584400e-9 * Ta * va * va * va * D * Pa + 2.20609296e-7 * va * va * va * va * D * Pa + -7.32469180e-4 * D * D * Pa + -1.87381964e-5 * Ta * D * D * Pa + 4.80925239e-6 * Ta * Ta * D * D * Pa + -8.75492040e-8 * Ta * Ta * Ta * D * D * Pa + 2.77862930e-5 * va * D * D * Pa + -5.06004592e-6 * Ta * va * D * D * Pa + 1.14325367e-7 * Ta * Ta * va * D * D * Pa + 2.53016723e-6 * va * va * D * D * Pa + -1.72857035e-8 * Ta * va * va * D * D * Pa + -3.95079398e-8 * va * va * va * D * D * Pa + -3.59413173e-7 * D * D * D * Pa + 7.04388046e-7 * Ta * D * D * D * Pa + -1.89309167e-8 * Ta * Ta * D * D * D * Pa + -4.79768731e-7 * va * D * D * D * Pa + 7.96079978e-9 * Ta * va * D * D * D * Pa + 1.62897058e-9 * va * va * D * D * D * Pa + 3.94367674e-8 * D * D * D * D * Pa + -1.18566247e-9 * Ta * D * D * D * D * Pa + 3.34678041e-10 * va * D * D * D * D * Pa + -1.15606447e-10 * D * D * D * D * D * Pa + -2.80626406 * Pa * Pa + 0.548712484 * Ta * Pa * Pa + -0.00399428410 * Ta * Ta * Pa * Pa + -9.54009191e-4 * Ta * Ta * Ta * Pa * Pa + 1.93090978e-5 * Ta * Ta * Ta * Ta * Pa * Pa + -0.308806365 * va * Pa * Pa + 0.0116952364 * Ta * va * Pa * Pa + 4.95271903e-4 * Ta * Ta * va * Pa * Pa + -1.90710882e-5 * Ta * Ta * Ta * va * Pa * Pa + 0.00210787756 * va * va * Pa * Pa + -6.98445738e-4 * Ta * va * va * Pa * Pa + 2.30109073e-5 * Ta * Ta * va * va * Pa * Pa + 4.17856590e-4 * va * va * va * Pa * Pa + -1.27043871e-5 * Ta * va * va * va * Pa * Pa + -3.04620472e-6 * va * va * va * va * Pa * Pa + 0.0514507424 * D * Pa * Pa + -0.00432510997 * Ta * D * Pa * Pa + 8.99281156e-5 * Ta * Ta * D * Pa * Pa + -7.14663943e-7 * Ta * Ta * Ta * D * Pa * Pa + -2.66016305e-4 * va * D * Pa * Pa + 2.63789586e-4 * Ta * va * D * Pa * Pa + -7.01199003e-6 * Ta * Ta * va * D * Pa * Pa + -1.06823306e-4 * va * va * D * Pa * Pa + 3.61341136e-6 * Ta * va * va * D * Pa * Pa + 2.29748967e-7 * va * va * va * D * Pa * Pa + 3.04788893e-4 * D * D * Pa * Pa + -6.42070836e-5 * Ta * D * D * Pa * Pa + 1.16257971e-6 * Ta * Ta * D * D * Pa * Pa + 7.68023384e-6 * va * D * D * Pa * Pa + -5.47446896e-7 * Ta * va * D * D * Pa * Pa + -3.59937910e-8 * va * va * D * D * Pa * Pa + -4.36497725e-6 * D * D * D * Pa * Pa + 1.68737969e-7 * Ta * D * D * D * Pa * Pa + 2.67489271e-8 * va * D * D * D * Pa * Pa + 3.23926897e-9 * D * D * D * D * Pa * Pa + -0.0353874123 * Pa * Pa * Pa + -0.221201190 * Ta * Pa * Pa * Pa + 0.0155126038 * Ta * Ta * Pa * Pa * Pa + -2.63917279e-4 * Ta * Ta * Ta * Pa * Pa * Pa + 0.0453433455 * va * Pa * Pa * Pa + -0.00432943862 * Ta * va * Pa * Pa * Pa + 1.45389826e-4 * Ta * Ta * va * Pa * Pa * Pa + 2.17508610e-4 * va * va * Pa * Pa * Pa + -6.66724702e-5 * Ta * va * va * Pa * Pa * Pa + 3.33217140e-5 * va * va * va * Pa * Pa * Pa + -0.00226921615 * D * Pa * Pa * Pa + 3.80261982e-4 * Ta * D * Pa * Pa * Pa + -5.45314314e-9 * Ta * Ta * D * Pa * Pa * Pa + -7.96355448e-4 * va * D * Pa * Pa * Pa + 2.53458034e-5 * Ta * va * D * Pa * Pa * Pa + -6.31223658e-6 * va * va * D * Pa * Pa * Pa + 3.02122035e-4 * D * D * Pa * Pa * Pa + -4.77403547e-6 * Ta * D * D * Pa * Pa * Pa + 1.73825715e-6 * va * D * D * Pa * Pa * Pa + -4.09087898e-7 * D * D * D * Pa * Pa * Pa + 0.614155345 * Pa * Pa * Pa * Pa + -0.0616755931 * Ta * Pa * Pa * Pa * Pa + 0.00133374846 * Ta * Ta * Pa * Pa * Pa * Pa + 0.00355375387 * va * Pa * Pa * Pa * Pa + -5.13027851e-4 * Ta * va * Pa * Pa * Pa * Pa + 1.02449757e-4 * va * va * Pa * Pa * Pa * Pa + -0.00148526421 * D * Pa * Pa * Pa * Pa + -4.11469183e-5 * Ta * D * Pa * Pa * Pa * Pa + -6.80434415e-6 * va * D * Pa * Pa * Pa * Pa + -9.77675906e-6 * D * D * Pa * Pa * Pa * Pa + 0.0882773108 * Pa * Pa * Pa * Pa * Pa + -0.00301859306 * Ta * Pa * Pa * Pa * Pa * Pa + 0.00104452989 * va * Pa * Pa * Pa * Pa * Pa + 2.47090539e-4 * D * Pa * Pa * Pa * Pa * Pa + 0.00148348065 * Pa * Pa * Pa * Pa * Pa * Pa;
}

/** UTCI stress class (French labels). */
export function stress(u) {
  return u > 46 ? "chaleur extrême" : u > 38 ? "très forte chaleur" : u > 32 ? "forte chaleur" : u > 26 ? "chaleur modérée"
    : u > 9 ? "confortable" : u > 0 ? "léger froid" : u > -13 ? "froid modéré" : u > -27 ? "froid fort" : u > -40 ? "froid très fort" : "froid extrême";
}

/** Projected area factor of a standing person for direct sun at elevation el (°) (Fanger; used in RayMan/SOLWEIG). */
export const fp = el => 0.308 * Math.cos(el * (1 - el * el / 48402) * Math.PI / 180);

/** Clear-sky direct normal and diffuse horizontal irradiance (W/m²), rough, for when no weather data is there. */
export function clearSky(el, cloud = 0) {
  if (el <= 0) return { dni: 0, dif: 0 };
  const am = 1 / (Math.sin(el * Math.PI / 180) + 0.50572 * (el + 6.07995) ** -1.6364);
  const dni = 1361 * 0.7 ** (am ** 0.678) * (1 - 0.9 * (cloud / 100) ** 2.5);
  const ghi0 = 1361 * Math.sin(el * Math.PI / 180) * 0.75;
  const dif = Math.max(0.1 * ghi0, ghi0 * (0.12 + 0.35 * cloud / 100));
  return { dni, dif };
}

/** Mean radiant temperature (°C) for a standing person, six-direction scheme (Thorsson et al. 2007, SOLWEIG) with
 *  simple surface temperatures:
 *   ta °C, rh %, el sun elevation °, sun 0..1 share of the terrace in sun, dni/dif W/m², svf sky view factor,
 *   cloud %. Ground warms a little when sunlit; façades are taken 2 °C above air in winter (heated buildings). */
export function tmrt({ ta, rh, el, sun, dni, dif, svf, cloud = 0 }) {
  const ak = 0.7, ep = 0.97, albG = 0.15, eg = 0.95, ew = 0.9;
  const TK = ta + 273.15;
  const ea = esat(ta) * rh / 100;                                  // hPa
  const c = Math.max(0, Math.min(1, cloud / 100));
  const eSky = Math.min(1, 1.24 * (ea / TK) ** (1 / 7) * (1 + 0.22 * c * c));   // Brutsaert + cloud
  const Lsky = eSky * SIG * TK ** 4;
  const sinE = Math.max(0, Math.sin(el * Math.PI / 180));
  const I = el > 0 ? dni : 0, Dh = el > 0 ? dif : 0;
  const Gg = I * sinE * sun + Dh * svf;                              // shortwave reaching the ground here
  const Kup = Dh * svf, Kdown = albG * Gg, Klat = 0.5 * Kup + 0.5 * Kdown;
  const Tg = TK + 0.015 * (1 - albG) * Gg, Tw = TK + (ta < 12 ? 2 : 0);
  const Lw = ew * SIG * Tw ** 4;
  const Ldown = svf * Lsky + (1 - svf) * Lw, Lup = eg * SIG * Tg ** 4, Llat = 0.5 * (svf * Lsky + (1 - svf) * Lw) + 0.5 * Lup;
  const S = ak * (fp(Math.max(0, el)) * I * sun + 0.06 * Kup + 0.06 * Kdown + 0.88 * Klat) + ep * (0.06 * Ldown + 0.06 * Lup + 0.88 * Llat);
  return (S / (ep * SIG)) ** 0.25 - 273.15;
}

/** Share of the station wind that reaches terrace i for wind FROM dir (°): linear between the 16 sectors. */
export function windFactor(B, i, dir) {
  const n = B.dirs, f = B.f[i], x = ((dir % 360) + 360) % 360 / (360 / n), k = Math.floor(x) % n, u = x - Math.floor(x);
  return ((1 - u) * f[k] + u * f[(k + 1) % n]) / 100;
}

/** Felt temperature at terrace i. w = {ta, rh, ws (km/h, 10 m), wd (°), dni, dif, cloud}; el sun elevation °,
 *  sun 0..1. Returns {utci, tmrt, va (m/s at 10 m, local)}. */
export function felt(B, i, w, el, sun) {
  const va = Math.max(0.5, w.ws / 3.6 * windFactor(B, i, w.wd));
  const tr = tmrt({ ta: w.ta, rh: w.rh, el, sun, dni: w.dni, dif: w.dif, svf: B.svf[i], cloud: w.cloud });
  return { utci: utci(w.ta, tr, va, w.rh), tmrt: tr, va };
}

/** Is this bise? NE sector (20–80°) and at least 15 km/h at Cointrin. */
export const isBise = w => w && w.wd >= 20 && w.wd <= 80 && w.ws >= 15;

/** Hourly weather from an Open-Meteo answer: array of 24 {ta, rh, ws, wd, gust, cloud, dni, dif}. */
export function hourly(js) {
  const h = js.hourly; if (!h || !h.time) return null;
  return h.time.map((_, k) => ({
    ta: h.temperature_2m[k], rh: h.relative_humidity_2m[k], ws: h.wind_speed_10m[k], wd: h.wind_direction_10m[k],
    gust: h.wind_gusts_10m?.[k] ?? h.wind_speed_10m[k], cloud: h.cloud_cover[k],
    low: h.cloud_cover_low?.[k], mid: h.cloud_cover_mid?.[k], high: h.cloud_cover_high?.[k],
    dni: h.direct_normal_irradiance?.[k], dif: h.diffuse_radiation?.[k],
  }));
}

/** Latest Genève-Cointrin (GVE) 10-minute measurement from the MeteoSwiss SMN CSV (VQHA80.csv). */
export function parseSMN(csv, station = "GVE") {
  const lines = csv.trim().split(/\r?\n/), head = lines[0].split(";");
  const row = lines.find(l => l.startsWith(station + ";")); if (!row) return null;
  const v = row.split(";"), get = k => { const x = parseFloat(v[head.indexOf(k)]); return isFinite(x) ? x : null; };
  const t = v[1];   // yyyymmddHHMM UTC
  return {
    time: Date.UTC(+t.slice(0, 4), +t.slice(4, 6) - 1, +t.slice(6, 8), +t.slice(8, 10), +t.slice(10, 12)),
    ta: get("tre200s0"), rh: get("ure200s0"), ws: get("fu3010z0"), gust: get("fu3010z1"), wd: get("dkl010z0"),
    ghi: get("gre000z0"), sun: get("sre000z0"),   // sunshine: minutes in the last 10
  };
}
