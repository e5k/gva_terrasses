// Geneva in 1840 for the street shooter's time-travel car (timecar.js). Data: tools/oldgeneva.py ->
// data/3dlite/old1840.json, from the SITG heritage layers (Céard plan 1837-1840: buildings, streets, shores,
// fountains; the fortifications as they stood from the 1720s until their demolition in 1849-1856).
//
// enter() swaps the drawn city for the old one: view3d setEra() re-grounds the terrain (1840 shores, streets,
// meadows, ditches) and hides today's buildings, bridges, trees, skatepark and Jet d'eau; this file adds the old
// houses, the ramparts, the bridges of the time, fountains and wells, and trees in the fields outside the walls.
// The shooter walks on walk.occ / walk.BR (same codes as its own grid) while we are in 1840.

const COL = {
  wall: 0xf2e4c8, roof: 0xa8553a,            // plaster, old tiles
  stone: 0xcfc5b0, grass: 0x6f8a55, slate: 0x56606a, deck: 0xb9a98c,
  trunk: 0x5a4632, crown: 0x4f7a4a, basin: 0xb8b0a0,
};
const WATER = 36902;                         // cm: the lite model draws water at 369.02 m

export async function loadOldGeneva(X) {
  const r = await fetch("data/3dlite/old1840.json");
  if (!r.ok) throw new Error(`old1840.json: ${r.status}`);
  return r.json();
}

// even-odd scanline fill of cell centres; rings in scene metres, cell = metres per cell
function filler(arr, w, h, cell) {
  const xs = [];
  return function fill(rings, val) {
    let z0 = Infinity, z1 = -Infinity;
    for (const r of rings) for (let k = 1; k < r.length; k += 2) { z0 = Math.min(z0, r[k]); z1 = Math.max(z1, r[k]); }
    for (let row = Math.max(0, Math.floor(z0 / cell)); row <= Math.min(h - 1, Math.ceil(z1 / cell)); row++) {
      const z = (row + 0.5) * cell; xs.length = 0;
      for (const r of rings) {
        const n = r.length;
        for (let a = 0, b = n - 2; a < n; b = a, a += 2) {
          const za = r[a + 1], zb = r[b + 1];
          if ((za > z) !== (zb > z)) xs.push(r[a] + (z - za) / (zb - za) * (r[b] - r[a]));
        }
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const c0 = Math.max(0, Math.ceil(xs[k] / cell - 0.5)), c1 = Math.min(w - 1, Math.floor(xs[k + 1] / cell - 0.5));
        for (let c = c0; c <= c1; c++) typeof val === "function" ? val(row * w + c) : (arr[row * w + c] = val);
      }
    }
  };
}

export function makeOldGeneva({ X, THREE, scene, D, SX, SZ, solid = [] }) {
  const toonC = color => new THREE.MeshToonMaterial({ color, gradientMap: X.ramp });
  const { W, H, R, Z: Z0, cls: CL0 } = X.grid;
  // ---------------------------------------------------------------- the ground of 1840 (4 m lite grid)
  const Z = Z0.slice(), CL = new Uint8Array(CL0.length).fill(5);
  const busy = new Uint8Array(CL0.length);            // no trees here
  {
    const fc = filler(CL, W, H, R), fb = filler(busy, W, H, R);
    for (const r of D.outer) { fc(r, 6); fb(r, 1); }
    for (const r of D.inner) { fc(r, 7); fb(r, 1); }
    for (const r of D.ditches) { fc(r, 8); fb(r, 1); }
    for (const [, , r, kind] of D.forts) { fc(r, kind === "covert" ? 5 : 8); fb(r, 1); }   // the covered way: a grass bank
    for (const [, , r] of D.houses) fb(r, 1);
    // today's water that was dry land in 1840 (quays moved, islands): raise it to the bank
    for (let i = 0; i < CL0.length; i++) if (CL0[i] === 3) Z[i] = 37350;
    const fw = filler(null, W, H, R);
    for (const r of D.water) fw(r, i => { CL[i] = 3; Z[i] = WATER; busy[i] = 1; });
  }

  // ---------------------------------------------------------------- walkable grid (1 m), the shooter's codes
  // 0 street, 1..180 building (height, m), 181+i bridge i (BR[i] = [base, top]), 255 water
  const occ = new Uint8Array(SX * SZ), BR = [];
  {
    const f = filler(occ, SX, SZ, 1);
    for (const r of D.water) f(r, 255);
    for (const [b, t, r] of D.houses) f(r, Math.max(1, Math.min(180, Math.round(t - b))));
    for (const [b, t, r, kind] of D.forts) if (kind !== "covert") f(r, Math.max(1, Math.min(180, Math.round(t - b))));
    for (const [r, v] of solid) f(r, v);            // what stands in both eras (Saint-Pierre, the Reformation Wall)
    for (const [b, t, r] of D.bridges.slice(0, 74)) { BR.push([b, t]); f(r, 181 + BR.length - 1); }
  }
  // minimap of 1840 (2 m a pixel, same colours as the shooter's)
  const mapBase = document.createElement("canvas"); mapBase.width = SX >> 1; mapBase.height = SZ >> 1;
  {
    const CW = SX >> 1, CH = SZ >> 1, g = mapBase.getContext("2d"), img = g.createImageData(CW, CH), d = img.data;
    for (let r = 0; r < CH; r++) for (let c = 0; c < CW; c++) {
      const v = occ[2 * r * SX + 2 * c], i = (r * CW + c) * 4;
      const col = v === 255 ? [0x40, 0x68, 0x91] : v >= 1 && v <= 180 ? [0x26, 0x6c, 0x6a] : v > 180 ? [0xb8, 0x4e, 0x25] : [0x03, 0x1f, 0x29];
      d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  }

  // ---------------------------------------------------------------- meshes, built on the first visit
  let built = null;
  function build() {
    const parts = [];
    parts.push(X.prisms(D.houses, COL.wall, COL.roof));
    const kinds = { masonry: ["wall", "gate", "tower"], earth: ["bastion", "outwork"] };
    parts.push(X.prisms(D.forts.filter(f => kinds.masonry.includes(f[3])), COL.stone, COL.slate));
    parts.push(X.prisms(D.forts.filter(f => kinds.earth.includes(f[3])), COL.stone, COL.grass));
    parts.push(X.prisms(D.bridges, COL.deck, COL.deck));
    const meshes = [];
    // fountains (stone basin + pillar), wells and pumps (low round curb)
    {
      const mat = toonC(COL.basin);
      const basin = new THREE.BoxGeometry(1.8, 0.7, 1.8).translate(0, 0.35, 0);
      const pillar = new THREE.CylinderGeometry(0.18, 0.24, 1.6, 6).translate(0, 0.8, 0);
      const well = new THREE.CylinderGeometry(0.75, 0.8, 0.8, 8).translate(0, 0.4, 0);
      const fnt = D.springs.filter(s => s[2] === 0), wl = D.springs.filter(s => s[2] !== 0);
      const M = new THREE.Matrix4();
      for (const [geo, list] of [[basin, fnt], [pillar, fnt], [well, wl]]) {
        const m = new THREE.InstancedMesh(geo, mat, list.length);
        list.forEach(([x, z], i) => m.setMatrixAt(i, M.makeTranslation(x, X.groundAt(x, z), z)));
        m.castShadow = m.receiveShadow = true; scene.add(m); meshes.push(m);
      }
    }
    // trees in the fields: one in ~60 meadow cells (16 m² each), off the roads, water and walls
    {
      const pts = [];
      let seed = 1840; const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      for (let r = 2; r < H - 2; r++) for (let c = 2; c < W - 2; c++) {
        const i = r * W + c;
        if (CL[i] !== 5 || rand() > 1 / 55) continue;
        let ok = true;
        for (let dr = -2; dr <= 2 && ok; dr++) for (let dc = -2; dc <= 2; dc++) if (busy[i + dr * W + dc]) { ok = false; break; }
        if (ok) pts.push([(c + rand()) * R, (r + rand()) * R, 7 + rand() * 9]);
      }
      const trunk = new THREE.CylinderGeometry(0.25, 0.35, 1, 5).translate(0, 0.5, 0);
      const crown = new THREE.IcosahedronGeometry(1, 0);
      const mt = toonC(COL.trunk), mc = toonC(COL.crown);
      const T = new THREE.InstancedMesh(trunk, mt, pts.length), Cr = new THREE.InstancedMesh(crown, mc, pts.length);
      const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
      pts.forEach(([x, z, h], i) => {
        const y = X.groundAt(x, z), cr = h * 0.33;
        T.setMatrixAt(i, M.compose(V.set(x, y, z), Q.identity(), S.set(1, h * 0.55, 1)));
        Cr.setMatrixAt(i, M.compose(V.set(x, y + h - cr, z), Q.setFromAxisAngle(up, i), S.set(cr, cr * 0.9, cr)));
      });
      for (const m of [T, Cr]) { m.castShadow = true; m.receiveShadow = true; m.computeBoundingSphere(); scene.add(m); meshes.push(m); }
    }
    built = { parts, meshes };
  }
  function show(on) {
    for (const p of built.parts) p.m.visible = p.e.visible = on;
    for (const m of built.meshes) m.visible = on;
  }

  let active = false;
  const cool = new Map();
  return {
    year: D.year, occ, BR, mapBase,
    get active() { return active; },
    enter() {
      if (active) return; active = true;
      X.setEra({ Z, CL });
      if (!built) build(); else show(true);
      X.dirty();
    },
    leave() {
      if (!active) return; active = false;
      X.setEra(null); if (built) show(false); X.dirty();
    },
    // a drink at a fountain: +25 health, each fountain once a minute
    fountain(x, z, now) {
      for (let i = 0; i < D.springs.length; i++) {
        const s = D.springs[i];
        if (s[2] === 0 && Math.abs(s[0] - x) < 2.2 && Math.abs(s[1] - z) < 2.2 && !(cool.get(i) > now)) { cool.set(i, now + 60000); return true; }
      }
      return false;
    },
    dispose() {
      if (active) X.setEra(null);
      if (!built) return;
      for (const p of built.parts) p.dispose();
      const seen = new Set();
      for (const m of built.meshes) { scene.remove(m); for (const o of [m.geometry, m.material]) if (!seen.has(o)) { seen.add(o); o.dispose(); } }
    },
  };
}
