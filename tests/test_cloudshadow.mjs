// node tests/test_cloudshadow.mjs: the simulated clouds shade the share of the ground they are asked to.
import assert from "node:assert/strict";
import * as C from "../web/cloudshadow.js";

const tex = C.cloudTexture(), n = C.N;
assert.ok(Math.abs(tex.reduce((a, b) => a + b, 0) / tex.length - 127.5) < 0.5);
const wrap = i => ((i % n) + n) % n;
const at = (u, v) => {      // bilinear, repeating, like the GPU
  const x = u * n - 0.5, y = v * n - 0.5, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, t = (p, q) => tex[wrap(q) * n + wrap(p)];
  return ((t(i, j) * (1 - a) + t(i + 1, j) * a) * (1 - b) + (t(i, j + 1) * (1 - a) + t(i + 1, j + 1) * a) * b) / 255;
};
const shade = (cover, off) => {            // mean over the 3.5 x 4.5 km of the model
  const t = C.thresholdFor(cover); let s = 0, k = 0;
  for (let x = 0; x < 3500; x += 35) for (let z = 0; z < 4500; z += 45, k++)
    s += C.shadeOf(C.MIX * at((x - off) / C.TILE, z / C.TILE) + (1 - C.MIX) * at((x - 0.8 * off) * C.SCALE2 / C.TILE + 0.37, z * C.SCALE2 / C.TILE + 0.37), t);
  return s / k;
};
for (const c of [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1]) {
  const v = []; for (let off = 0; off < 60000; off += 1500) v.push(shade(c, off));
  const m = v.reduce((a, b) => a + b, 0) / v.length;
  console.log(`cover ${c}: mean ${m.toFixed(3)}, over the city from ${Math.min(...v).toFixed(2)} to ${Math.max(...v).toFixed(2)}`);
  assert.ok(Math.abs(m - c) < 0.04, `cover ${c} -> ${m}`);
}
assert.deepEqual(C.split(1, 0), { cover: 0, veil: 1 });
const s = C.split(0.8, 100); assert.ok(Math.abs(s.cover) < 1e-9 && Math.abs(s.veil - 0.8) < 1e-9);   // cirrus only: even veil
assert.equal(C.split(0, 0).cover, 1);
console.log("cloud shadows ok");
