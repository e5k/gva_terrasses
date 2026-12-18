"""Wind shelter and sky view per terrace, for the bise mode (web/data/bise.json).

Reads only files that are already in web/data:
  3d/dsm.bin      1 m block-max surface (buildings, trees), uint16 cm above `base`
  3d/cls.bin      1 m classes: 0 ground, 1 building, 2 vegetation, 3 water, 4 bridge
  3dlite/dsm.bin  4 m smooth ground
  3d/terraces3d.json  terrace outlines in the scene frame (x = E - x0, z = y0 - N), same order as terraces.json

For each terrace it samples a few points inside its outline and, for 16 wind directions, casts a fan of rays
upwind over the surface model:
  * shelter s: each obstacle of height h (above the terrace) at distance d shelters by min(1, h/8)·exp(-d/3h)
    (a wake ~3 h long at 1/e, the usual rule of thumb for building and hedge wakes). Trees count at half height
    (bare in winter, porous). The fan of 5 rays (±12°) lets gaps between buildings through.
  * fetch: the share of open water 30–900 m upwind. A lakefront facing the bise gets the full station wind.
  * canyon: a street that runs along the wind (no shelter straight upwind, walls > 6 m on both sides within
    15 m) channels it: ×1.15.
  factor f = (0.72 + 0.33·water) · (1 − 0.7·s) · canyon, clipped to 0.1–1.3. The app multiplies the
  Genève-Cointrin 10 m wind by f, so f is "how much of the airport wind this terrace gets".
It also stores the sky view factor (mean cos² of the horizon angle over 32 azimuths), used for the
long-wave part of the mean radiant temperature.

    python tools/bise.py            # ~1 min, writes web/data/bise.json
"""
import json
import math
import sys
from pathlib import Path

import numpy as np

WEB = Path(__file__).resolve().parent.parent / "web" / "data"
NDIR, NSKY = 16, 32
FAN = np.radians([-12, -6, 0, 6, 12])


def load():
    m = json.loads((WEB / "3d/meta.json").read_text())
    surf = np.fromfile(WEB / "3d/dsm.bin", "<u2").reshape(m["h"], m["w"]).astype(np.float32) * m["scale"] + m["base"]
    cls = np.fromfile(WEB / "3d/cls.bin", "u1").reshape(m["h"], m["w"])
    ml = json.loads((WEB / "3dlite/meta.json").read_text())
    ground = np.fromfile(WEB / "3dlite/dsm.bin", "<u2").reshape(ml["h"], ml["w"]).astype(np.float32) * ml["scale"] + ml["base"]
    terr = json.loads((WEB / "3d/terraces3d.json").read_text())
    return m, surf, cls, ml, ground, terr


def sample_points(T, n_max=10):
    """Ring centroids plus vertices pulled 40 % towards them."""
    pts = []
    for r in T["r"]:
        a = np.asarray(r, float).reshape(-1, 2)[:-1]
        if len(a) == 0:
            continue
        c = a.mean(0)
        pts.append(c)
        pts.extend(c + 0.6 * (a - c))
    pts = np.asarray(pts) if pts else np.asarray([T["c"]], float)
    if len(pts) > n_max:
        pts = pts[np.linspace(0, len(pts) - 1, n_max).round().astype(int)]
    return pts


def main():
    m, surf, cls, ml, ground, terr = load()
    H, W = surf.shape
    res = m["res"]
    d_near = np.concatenate([np.arange(2, 60, 1.0), np.arange(60, 300, 3.0)])   # shelter rays
    d_far = np.arange(30, 900, 6.0)                                                  # water fetch
    d_side = np.arange(2, 15, 1.0)

    def at(arr, x, z, r=res):
        i = np.clip((z / r).astype(int), 0, arr.shape[0] - 1)
        j = np.clip((x / r).astype(int), 0, arr.shape[1] - 1)
        inside = (x >= 0) & (z >= 0) & (x < arr.shape[1] * r) & (z < arr.shape[0] * r)
        return arr[i, j], inside

    out_f, out_svf = [], []
    for t, T in enumerate(terr):
        P = sample_points(T)
        gx, _ = at(ground, P[:, 0], P[:, 1], ml["res"])
        g = np.minimum(gx, at(surf, P[:, 0], P[:, 1])[0])[:, None]          # (n,1) terrace ground
        fs = np.zeros(NDIR)
        for k in range(NDIR):
            th = math.radians(k * 360 / NDIR)                                # wind FROM this azimuth
            angs = th + FAN
            ux, uz = np.sin(angs), -np.cos(angs)                             # upwind, north = -z
            s_fan = []
            for a in range(len(FAN)):
                X = P[:, 0:1] + ux[a] * d_near[None]
                Z = P[:, 1:2] + uz[a] * d_near[None]
                h, ins = at(surf, X, Z)
                c, _ = at(cls, X, Z)
                h = (h - g) * np.where(c == 2, 0.5, 1.0)
                h = np.where(ins & (h > 1.5), h, 0)
                sh = np.where(h > 0, np.minimum(1, h / 8) * np.exp(-d_near[None] / (3 * np.maximum(h, 1e-3))), 0)
                s_fan.append(sh.max(1))
            s = np.mean(s_fan, 0)                                            # (n,)
            s_mid = s_fan[2]
            X = P[:, 0:1] + ux[2] * d_far[None]
            Z = P[:, 1:2] + uz[2] * d_far[None]
            c, ins = at(cls, X, Z)
            water = ((c == 3) & ins).sum(1) / np.maximum(ins.sum(1), 20)    # outside the model: unknown, not land
            # street along the wind: walls both sides, nothing straight upwind
            px, pz = -uz[2], ux[2]
            walls = []
            for sg in (1, -1):
                X = P[:, 0:1] + sg * px * d_side[None]
                Z = P[:, 1:2] + sg * pz * d_side[None]
                h, _ = at(surf, X, Z)
                walls.append(((h - g) > 6).any(1))
            canyon = np.where(walls[0] & walls[1] & (s_mid < 0.15), 1.15, 1.0)
            f = (0.72 + 0.33 * water) * (1 - 0.7 * s) * canyon
            fs[k] = np.clip(f, 0.1, 1.3).mean()
        # sky view factor
        az = np.radians(np.arange(NSKY) * 360 / NSKY)
        hz = np.zeros((len(P), NSKY))
        for k in range(NSKY):
            X = P[:, 0:1] + np.sin(az[k]) * d_near[None]
            Z = P[:, 1:2] - np.cos(az[k]) * d_near[None]
            h, ins = at(surf, X, Z)
            h = np.where(ins, h - g - 1.2, 0)                                # from eye height
            hz[:, k] = np.arctan2(np.maximum(h, 0), d_near[None]).max(1)
        svf = float((np.cos(hz) ** 2).mean())
        out_f.append([int(round(v * 100)) for v in fs])
        out_svf.append(round(svf, 2))
        if t % 200 == 0:
            print(t, len(terr), out_f[-1][2], out_svf[-1], file=sys.stderr)

    doc = {
        "about": "Wind factor (x100) vs Genève-Cointrin for wind FROM 0,22.5,...,337.5°, and sky view factor, per terrace. tools/bise.py",
        "dirs": NDIR, "f": out_f, "svf": out_svf,
    }
    (WEB / "bise.json").write_text(json.dumps(doc, separators=(",", ":")))
    f = np.asarray(out_f) / 100
    print("written", WEB / "bise.json", "bise (NE=45°): min %.2f median %.2f max %.2f" % (f[:, 2].min(), np.median(f[:, 2]), f[:, 2].max()))


if __name__ == "__main__":
    main()
