"""Flat jetties for the drawn 3D model (web/data/3dlite/decks.json).

The drawn ("lite") model has a smooth 4 m ground, so a jetty a few metres wide sticking out into the lake
(Bains des Pâquis, jetée des Pâquis, Eaux-Vives) comes out as a jagged ridge half under water, and you can't
walk on it in the street shooter. This takes the SITG cadastral hard surfaces and sand ("revêtement dur",
"éboulis sable") and landing stages and breakwaters ("débarcadère", "ouvrage prot. rives") in the Rade that lie mostly over water in the 4 m class
grid, and writes them as flat slabs at the LiDAR deck height (30th percentile of the 1 m DSM inside, so cabins
don't lift it). view3d.js draws them like the bridge decks and the shooter walks on them.

Writes a list of [base, top, [ring, ...]] in scene coordinates (x east, z south of meta x0/y0), same as
bridges.json. Run after build.py (reads web/data/3d and 3dlite):  python tools/decks.py
"""
from __future__ import annotations

import json
import urllib.parse
import urllib.request
from pathlib import Path

import numpy as np
import shapely

WEB = Path(__file__).resolve().parents[1] / "web" / "data"
SITG = "https://vector.sitg.ge.ch/arcgis/rest/services"
RADE = (2499900, 1117500, 2502600, 1119800)          # LV95 box: the Rade, both shores
SOURCES = [("CAD_NATURE_SOL", "TYPE='revêtement dur' OR GENRE='éboulis sable'"),
           ("CAD_OBJETDIVERS_POLY", "CODE_OBJET IN ('débarcadère', 'ouvrage prot. rives')")]
MIN_WATER = 0.3       # share of the polygon over 4 m water cells (the jagged part)
MIN_AREA = 25.0       # m²


def query(service, where):
    e1, n1, e2, n2 = RADE
    out, off = [], 0
    while True:
        q = {"where": where, "geometry": f"{e1},{n1},{e2},{n2}", "geometryType": "esriGeometryEnvelope", "inSR": 2056,
             "spatialRel": "esriSpatialRelIntersects", "outFields": "OBJECTID", "returnGeometry": "true", "outSR": 2056,
             "resultOffset": off, "resultRecordCount": 2000, "orderByFields": "OBJECTID", "f": "json"}
        with urllib.request.urlopen(f"{SITG}/{service}/MapServer/0/query?{urllib.parse.urlencode(q)}", timeout=90) as r:
            js = json.load(r)
        if "error" in js:
            raise RuntimeError(f"{service}: {js['error']}")
        fs = js.get("features", [])
        out += [f["geometry"]["rings"] for f in fs if (f.get("geometry") or {}).get("rings")]
        off += len(fs)
        if not (js.get("exceededTransferLimit") and fs):
            return out


def grid(name):
    meta = json.loads((WEB / name / "meta.json").read_text())
    h = np.fromfile(WEB / name / "dsm.bin", dtype="<u2").reshape(meta["h"], meta["w"]) * meta["scale"] + meta["base"]
    c = np.fromfile(WEB / name / "cls.bin", dtype=np.uint8).reshape(meta["h"], meta["w"])
    return meta, h, c


def main():
    lm, _, lcls = grid("3dlite")
    fm, fdsm, _ = grid("3d")
    x0, y0 = lm["x0"], lm["y0"]
    polys = []
    for service, where in SOURCES:
        for rings in query(service, where):
            p = shapely.make_valid(shapely.Polygon(rings[0], rings[1:]))
            polys += [g for g in getattr(p, "geoms", [p]) if g.geom_type == "Polygon" and g.area >= MIN_AREA]
    decks = []
    for p in polys:
        e1, n1, e2, n2 = p.bounds
        xs, ys = np.meshgrid(np.arange(np.floor(e1) + 0.5, e2, 1.0), np.arange(np.floor(n1) + 0.5, n2, 1.0))
        inside = shapely.contains_xy(p, xs, ys)
        if inside.sum() < 10:
            continue
        px, py = xs[inside], ys[inside]
        lc = ((px - x0) / lm["res"]).astype(int), ((y0 - py) / lm["res"]).astype(int)
        ok = (lc[0] >= 0) & (lc[1] >= 0) & (lc[0] < lm["w"]) & (lc[1] < lm["h"])
        if ok.mean() < 0.9 or (lcls[lc[1][ok], lc[0][ok]] == 3).mean() < MIN_WATER:
            continue
        fc = ((px - fm["x0"]) / fm["res"]).astype(int), ((fm["y0"] - py) / fm["res"]).astype(int)
        top = float(np.clip(np.percentile(fdsm[fc[1], fc[0]], 30), 372.9, 375.0))
        rings = [[v for x, y in np.asarray(r.coords)[:-1] for v in (round(x - x0, 1), round(y0 - y, 1))]
                 for r in [p.exterior, *p.interiors]]
        decks.append([round(top - 4.0, 2), round(top, 2), rings])
    (WEB / "3dlite" / "decks.json").write_text(json.dumps(decks, separators=(",", ":")))
    print(f"{len(decks)} decks of {len(polys)} polygons -> {WEB / '3dlite' / 'decks.json'}")


if __name__ == "__main__":
    main()
