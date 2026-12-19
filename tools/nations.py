"""Place des Nations for the drawn 3D model (web/data/3dlite/nations.json).

The lite model stops at N 1'119'750, about 40 m short of the Place des Nations. This adds a small strip north
of that edge, in the same scene frame and on the same 4 m ground grid (rows -1, -2, ... above row 0), so view3d
can draw it and the street shooter can walk there:

  c0, rows, w    first grid column, number of rows (row -rows .. -1), columns
  ground         rows * w heights, cm (absolute, like dsm.bin with base 0): mean of swissALTI3D 2 m
  blocks         SITG CAD_BATIMENT_HORSOL outlines clipped to the strip, [base, top, [ring, hole...]] like blocks.json
                 (base = lowest ground inside, top = 90th percentile of swissSURFACE3D 0.5 m inside)
  forest         SITG tree inventory, 8 numbers per tree like forest.json
  chair          Broken Chair (Daniel Berset, 1997): [x, z, ground] of the seat centre, from SWISSIMAGE 2020
  plaza          the coloured square in front of it: [x, z, ...] ring (SITG has no outline for it; drawn by hand
                 from SWISSIMAGE)

Everything is fetched (data.geo.admin.ch STAC + vector.sitg.ge.ch), nothing in data/raw is needed or touched.
Run after build.py (reads web/data/3dlite/meta.json):  python tools/nations.py
"""
from __future__ import annotations

import json
import math
import sys
import urllib.parse
import urllib.request
from pathlib import Path

import numpy as np
import rasterio
import shapely
from rasterio.windows import from_bounds

ROOT = Path(__file__).resolve().parents[1]
LITE = ROOT / "web/data/3dlite"
sys.path.insert(0, str(ROOT))
from sunterr.trees import FIELDS, URL as TREES, alive, crown_radius, kind  # noqa: E402

META = json.loads((LITE / "meta.json").read_text())
x0, y0, R = META["x0"], META["y0"], META["res"]
E1, E2, ROWS = 2499558, 2499898, 60          # strip: E 2'499'558-2'499'898, N y0 .. y0 + 240 m
C0 = int(round((E1 - x0) / R))
WC = int(round((E2 - E1) / R))
BOX = (x0 + C0 * R, y0, x0 + (C0 + WC) * R, y0 + ROWS * R)
CHAIR = (2499714.5, 1119872.0)               # seat centre, SWISSIMAGE 2020 (0.1 m)
PLAZA = [(2499686, 1119883), (2499740, 1119883), (2499719, 1119802), (2499669, 1119805)]                 # the coloured paving, roughly
SITG = "https://vector.sitg.ge.ch/arcgis/rest/services"
STAC = "https://data.geo.admin.ch/api/stac/v0.9/collections/{c}/items"


def get(url, **q):
    with urllib.request.urlopen(url + ("?" + urllib.parse.urlencode(q) if q else ""), timeout=120) as r:
        return json.load(r)


def tiles(coll, tag):
    """newest COG per 1 km tile over the strip"""
    lo = to_wgs(BOX[0], BOX[1]); hi = to_wgs(BOX[2], BOX[3])
    js = get(STAC.format(c=coll), bbox=f"{lo[0]},{lo[1]},{hi[0]},{hi[1]}", limit=100)
    best = {}
    for f in js["features"]:
        year, tile = f["id"].rsplit("_", 2)[-2:]
        for a in f["assets"].values():
            if a["href"].endswith(f"_{tag}_2056_5728.tif") or a["href"].endswith(f"_{tag}_2056.tif"):
                if tile not in best or year > best[tile][0]:
                    best[tile] = (year, a["href"])
    return [h for _, h in best.values()]


def to_wgs(e, n):
    y, x = (e - 2600000) / 1e6, (n - 1200000) / 1e6
    lon = 2.6779094 + 4.728982 * y + 0.791484 * y * x + 0.1306 * y * x * x - 0.0436 * y ** 3
    lat = 16.9023892 + 3.238272 * x - 0.270978 * y * y - 0.002528 * x * x - 0.0447 * y * y * x - 0.014 * x ** 3
    return lon * 100 / 36, lat * 100 / 36


def mosaic(coll, tag, res):
    """the strip (plus 20 m) at `res` m from the COG tiles, NaN where missing"""
    b = (BOX[0] - 20, BOX[1] - 20, BOX[2] + 20, BOX[3] + 20)
    W, H = int((b[2] - b[0]) / res), int((b[3] - b[1]) / res)
    out = np.full((H, W), np.nan, np.float32)
    for h in tiles(coll, tag):
        with rasterio.open("/vsicurl/" + h) as s:
            t = s.bounds
            ib = (max(b[0], t.left), max(b[1], t.bottom), min(b[2], t.right), min(b[3], t.top))
            if ib[0] >= ib[2] or ib[1] >= ib[3]:
                continue
            a = s.read(1, window=from_bounds(*ib, s.transform)).astype(np.float32)
            a[a < -1000] = np.nan
            c, r = int(round((ib[0] - b[0]) / res)), int(round((b[3] - ib[3]) / res))
            out[r:r + a.shape[0], c:c + a.shape[1]] = a
    return out, b


def sample(a, b, res, e, n):
    c = np.clip(((np.asarray(e) - b[0]) / res).astype(int), 0, a.shape[1] - 1)
    r = np.clip(((b[3] - np.asarray(n)) / res).astype(int), 0, a.shape[0] - 1)
    return a[r, c]


def sitg_polys(service, where):
    e1, n1, e2, n2 = BOX
    js = get(f"{SITG}/{service}/MapServer/0/query", where=where, geometry=f"{e1},{n1},{e2},{n2}",
             geometryType="esriGeometryEnvelope", inSR=2056, outSR=2056, spatialRel="esriSpatialRelIntersects",
             outFields="OBJECTID", returnGeometry="true", f="json", resultRecordCount=2000)
    if "error" in js:
        raise RuntimeError(js["error"])
    return [f["geometry"]["rings"] for f in js["features"] if (f.get("geometry") or {}).get("rings")]


def scene_ring(cs):
    return [v for x, y in list(cs)[:-1] for v in (round(x - x0, 1), round(y0 - y, 1))]


def main():
    dtm, bt = mosaic("ch.swisstopo.swissalti3d", "0.5", 0.5)
    dsm, bs = mosaic("ch.swisstopo.swisssurface3d-raster", "0.5", 0.5)
    print("dtm", np.nanmin(dtm), np.nanmax(dtm), "dsm nan", np.isnan(dsm).mean())

    # ground: 4 m cells, mean of the 0.5 m DTM (the lite grid uses the mean of 1 m)
    ground = []
    for r in range(-ROWS, 0):
        for c in range(C0, C0 + WC):
            e, n = x0 + c * R, y0 - r * R                  # NW corner of the cell
            ee, nn = np.meshgrid(e + np.arange(0.25, R, 0.5), n - np.arange(0.25, R, 0.5))
            ground.append(int(round(float(np.nanmean(sample(dtm, bt, 0.5, ee.ravel(), nn.ravel()))) * 100)))

    # buildings: outlines that the main model does not have (it keeps everything touching its box)
    box = shapely.box(*BOX)
    main_box = shapely.box(x0, y0 - META["h"] * R, x0 + META["w"] * R, y0)
    blocks = []
    for rings in sitg_polys("CAD_BATIMENT_HORSOL", "1=1"):
        p = shapely.make_valid(shapely.Polygon(rings[0], rings[1:]))
        if p.intersects(main_box):
            continue
        p = shapely.make_valid(p.intersection(box)).buffer(0)
        for q in getattr(p, "geoms", [p]):
            if q.geom_type != "Polygon" or q.area < 6:
                continue
            q = q.simplify(0.6)
            e1, n1, e2, n2 = q.bounds
            ee, nn = np.meshgrid(np.arange(np.floor(e1) + 0.25, e2, 0.5), np.arange(np.floor(n1) + 0.25, n2, 0.5))
            ins = shapely.contains_xy(q, ee, nn)
            if ins.sum() < 8:
                continue
            g = sample(dtm, bt, 0.5, ee[ins], nn[ins]); s = sample(dsm, bs, 0.5, ee[ins], nn[ins])
            base, top = float(np.nanmin(g)), float(np.nanpercentile(s, 90))
            if top - base < 2:
                continue
            blocks.append([round(base, 1), round(top, 1), [scene_ring(q.exterior.coords)] +
                           [scene_ring(i.coords) for i in q.interiors]])

    # trees: the cantonal inventory, heights from the attributes or the LiDAR, as tools/trees.py
    e1, n1, e2, n2 = BOX
    js = get(TREES, where="1=1", geometry=f"{e1},{n1},{e2},{n2}", geometryType="esriGeometryEnvelope", inSR=2056,
             outSR=2056, spatialRel="esriSpatialRelIntersects", outFields=FIELDS, returnGeometry="true", f="json",
             resultRecordCount=4000)
    forest = []
    hmap = dsm - dtm
    for f in js["features"]:
        a = f["attributes"]
        if not alive(a):
            continue
        E, N = f["geometry"]["x"], f["geometry"]["y"]
        r = crown_radius(a)
        h = a["HAUTEUR_TOTALE"]
        if not h or h <= 0:
            rr = max(2.0, r or 3.0)
            ee, nn = np.meshgrid(np.arange(E - rr, E + rr, 0.5), np.arange(N - rr, N + rr, 0.5))
            h = float(np.nanmax(sample(hmap, bs, 0.5, ee.ravel(), nn.ravel()))) if rr else 0
            if not h or h < 2:
                h = {"Jeune": 5.0, "Adulte": 14.0}.get(a["STADE_DEVELOPPEMENT"], 9.0)
        h = min(40.0, max(1.5, h))
        k = kind(a["NOM_COMPLET"], a["CLASSE"])
        r = min(12.0, max(0.5, r or 0.3 * h))
        if k % 3 == 2:
            r = min(r, max(0.6, 0.16 * h))
        tr = (a["CIRCONFERENCE_1M"] or 0) / (2 * math.pi) / 100 or (a["DIAMETRE_1M"] or 0) / 200 or 0.012 * h + 0.05
        hb = a["HAUTEUR_TRONC"]
        if not hb or hb <= 0 or hb >= 0.8 * h:
            hb = min(5.0, (0.08 if k % 3 else 0.35) * h)
        g = float(sample(dtm, bt, 0.5, [E], [N])[0])
        forest += [round(E - x0, 1), round(y0 - N, 1), round(g, 1), round(h, 1), round(r, 1), round(hb, 1),
                   round(min(1.0, max(0.08, tr)), 2), k]

    cx, cz = CHAIR[0] - x0, y0 - CHAIR[1]
    out = {"c0": C0, "rows": ROWS, "w": WC, "ground": ground, "blocks": blocks, "forest": forest,
           "chair": [round(cx, 1), round(cz, 1), round(float(sample(dtm, bt, 0.5, [CHAIR[0]], [CHAIR[1]])[0]), 2)],
           "plaza": [v for e, n in PLAZA for v in (round(e - x0, 1), round(y0 - n, 1))]}
    (LITE / "nations.json").write_text(json.dumps(out, separators=(",", ":")))
    print(f"{len(blocks)} buildings, {len(forest) // 8} trees, chair at scene {cx:.1f}, {cz:.1f};",
          f"{(LITE / 'nations.json').stat().st_size / 1e3:.0f} kB")


main()
