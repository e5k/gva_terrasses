"""Plainpalais skatepark: cut the bowls out of the 1 m LiDAR surface for the drawn 3D model.

The drawn ("lite") model has a 4 m smooth ground, which fills the bowls in. This reads the 1 m block-max DSM of
web/data/3d, crops the park, removes trees and lamp posts (filled from the neighbours), and writes
web/data/3dlite/skatepark.json: heights in cm relative to the plaine round the park, on a 1 m grid in scene metres.
skatepark.js smooths and upsamples it. Run: python tools/skatepark.py
"""
import json
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
SRC, OUT = ROOT / "web/data/3d", ROOT / "web/data/3dlite/skatepark.json"
# crop in 1 m grid cells (row = scene z, col = scene x), round the park on the north tip of the plaine
R0, R1, C0, C1 = 2420, 2516, 1516, 1600


def main():
    meta = json.loads((SRC / "meta.json").read_text())
    w, h = meta["w"], meta["h"]
    dsm = np.fromfile(SRC / "dsm.bin", dtype=np.uint16).reshape(h, w) * meta["scale"] + meta["base"]
    cls = np.fromfile(SRC / "cls.bin", dtype=np.uint8).reshape(h, w)
    a, c = dsm[R0:R1, C0:C1].astype(float), cls[R0:R1, C0:C1]
    ring = np.concatenate([a[:2].ravel(), a[-2:].ravel(), a[:, :2].ravel(), a[:, -2:].ravel()])
    base = float(np.median(ring))
    bad = (c == 1) | (c == 2) | (a - base > 1.8)
    bad = bad | np.roll(bad, 1, 0) | np.roll(bad, -1, 0) | np.roll(bad, 1, 1) | np.roll(bad, -1, 1)   # crowns spill over
    v = np.where(bad, np.nan, a)
    for _ in range(400):                       # fill holes from the neighbours, outside in
        if not np.isnan(v).any():
            break
        p = np.pad(v, 1, mode="edge")
        nb = np.stack([p[:-2, 1:-1], p[2:, 1:-1], p[1:-1, :-2], p[1:-1, 2:]])
        cnt = (~np.isnan(nb)).sum(0)
        m = np.where(cnt > 0, np.nansum(nb, 0) / np.maximum(cnt, 1), np.nan)
        v = np.where(np.isnan(v), m, v)
    rel = np.round((v - base) * 100).astype(int)
    rel[np.abs(rel) < 6] = 0                   # the plaine and the deck: flat (gravel / LiDAR noise)
    OUT.write_text(json.dumps({"x0": C0, "z0": R0, "res": 1, "w": C1 - C0, "h": R1 - R0, "alt": round(base, 2),
                               "cm": rel.ravel().tolist()}, separators=(",", ":")))
    print(f"{OUT.relative_to(ROOT)}: {C1 - C0}x{R1 - R0} m, plaine {base:.2f} m, deepest {rel.min()} cm, "
          f"highest {rel.max()} cm, {int(bad.sum())} cells filled")


if __name__ == "__main__":
    main()
