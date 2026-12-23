// Chance that clouds let the sun through, and the sun a terrace can expect once shadows AND clouds are counted.
// No DOM here (tested in Node, see tests/test_clouds.mjs).
//
// Cloud cover is the share of the sky hidden by cloud, so 1 - cover is roughly the chance that the line of sight to the
// sun is clear at a given moment. Layers are combined with random overlap; mid and high cloud let part of the sun through.
// The two opacities were set on the sunshine measured at Genève-Cointrin (23 Sept - 22 Dec 2026, 572 hours with the sun
// above 12°, same-day forecasts): mean chance 34 %, measured 34 %, r = 0.84. See tools/check_clouds.mjs. Longer
// lead times and other seasons are not checked.

export const MID_OPACITY = 0.7, HIGH_OPACITY = 0.2;   // share of the sun that mid / high cloud is taken to hide
const share = x => Math.max(0, Math.min(100, x)) / 100;

/** Chance of sun 0..1 from one hour of forecast {cloud, low, mid, high} in %; null without cloud data. */
export function clearChance(h) {
  if (!h) return null;
  if (h.low != null && h.mid != null && h.high != null)
    return (1 - share(h.low)) * (1 - MID_OPACITY * share(h.mid)) * (1 - HIGH_OPACITY * share(h.high));
  return h.cloud == null ? null : 1 - share(h.cloud);
}

/**
 * Chance per local minute (Float32Array 1440), linear between the hourly values; null without a forecast.
 * now (optional): {minute, sun 0..1} = share of the last 10 minutes with sun measured at the station. It counts fully
 * at that minute and fades out linearly over the next (and previous) hour.
 */
export function chanceTable(hours, now = null) {
  const c = (hours || []).map(clearChance);
  for (let k = 18; k < c.length; k++) c[k] ??= c[k - 1];   // the last forecast day stops in the evening
  if (c.length < 24 || c.some(x => x == null)) return null;
  const out = new Float32Array(1440);
  for (let m = 0; m < 1440; m++) {
    const k = Math.floor(m / 60), u = m / 60 - k, b = c[Math.min(k + 1, c.length - 1)];
    out[m] = c[k] * (1 - u) + b * u;
    if (now) {
      const w = Math.max(0, 1 - Math.abs(m - now.minute) / 60);
      out[m] = w * now.sun + (1 - w) * out[m];
    }
  }
  return out;
}

/** Running sum, so that expected minutes of sun over [a, b) = sum[b] - sum[a]. */
export function cumulate(p) {
  const s = new Float64Array(p.length + 1);
  for (let m = 0; m < p.length; m++) s[m + 1] = s[m] + p[m];
  return s;
}
