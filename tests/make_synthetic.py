"""Write a small synthetic Geneva-like dataset into data/raw, in the same formats as the real
sources, so the whole pipeline + web app can be tested offline.

    python tests/make_synthetic.py
    python build.py --offline --bbox 2500000 1117800 2500600 1118400 --near-radius 200 --far-radius 30000
"""
from __future__ import annotations

import io
import json
import shutil
import sys
import zipfile
from pathlib import Path

import numpy as np
import rasterio
from rasterio.transform import from_origin

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from sunterr.common import RAW, TO_WGS  # noqa: E402

BBOX = (2500000, 1117800, 2500600, 1118400)
CELL, BLD = 60.0, 40.0         # street grid pitch, building size
rng = np.random.default_rng(42)


def ground(x, y):
    return 375.0 + 0.03 * (np.asarray(y) - BBOX[1])     # 3 % slope towards north


def write_tif(path, a, x0, y0, res, crs="EPSG:2056"):
    path.parent.mkdir(parents=True, exist_ok=True)
    with rasterio.open(path, "w", driver="GTiff", height=a.shape[0], width=a.shape[1], count=1,
                       dtype="float32", crs=crs, transform=from_origin(x0, y0, res, res), nodata=-9999) as d:
        d.write(a.astype(np.float32), 1)


def blocks(x1, y1, x2, y2):
    out = []
    for bx in np.arange(np.floor(x1 / CELL) * CELL, x2, CELL):
        for by in np.arange(np.floor(y1 / CELL) * CELL, y2, CELL):
            m = (CELL - BLD) / 2
            out.append((bx + m, by + m, bx + m + BLD, by + m + BLD, float(rng.uniform(12, 28))))
    return out


def main():
    if RAW.exists():
        shutil.rmtree(RAW)
    e1, n1, e2, n2 = BBOX
    # ---------- DSM (0.5 m) over bbox +- 300 m
    pad = 300
    res = 0.5
    x0, y0 = e1 - pad, n2 + pad
    W = int((e2 - e1 + 2 * pad) / res)
    H = int((n2 - n1 + 2 * pad) / res)
    xs = x0 + (np.arange(W) + 0.5) * res
    ys = y0 - (np.arange(H) + 0.5) * res
    X, Y = np.meshgrid(xs, ys)
    G = ground(X, Y)
    dsm = G.copy()
    B = blocks(e1 - pad, n1 - pad, e2 + pad, n2 + pad)
    for bx1, by1, bx2, by2, h in B:
        m = (X >= bx1) & (X < bx2) & (Y >= by1) & (Y < by2)
        dsm[m] = ground(bx1, by1) + h
    for _ in range(25):  # trees
        tx, ty = rng.uniform(e1 - pad, e2 + pad), rng.uniform(n1 - pad, n2 + pad)
        m = (X - tx) ** 2 + (Y - ty) ** 2 < 16
        dsm[m] = np.maximum(dsm[m], G[m] + 10)
    # split into 2 tiles like swisstopo
    half = W // 2
    write_tif(RAW / "dsm" / "synthetic_a_0.5_2056.tif", dsm[:, :half], x0, y0, res)
    write_tif(RAW / "dsm" / "synthetic_b_0.5_2056.tif", dsm[:, half:], x0 + half * res, y0, res)
    # ---------- DTM (2 m) over bbox +- 2100 m
    pad2, r2 = 2100, 2.0
    W2 = int((e2 - e1 + 2 * pad2) / r2)
    H2 = int((n2 - n1 + 2 * pad2) / r2)
    xs2 = e1 - pad2 + (np.arange(W2) + 0.5) * r2
    ys2 = n2 + pad2 - (np.arange(H2) + 0.5) * r2
    X2, Y2 = np.meshgrid(xs2, ys2)
    write_tif(RAW / "dtm" / "synthetic_dtm_2_2056.tif", ground(X2, Y2), e1 - pad2, n2 + pad2, r2)
    # ---------- far DEM in EPSG:4326 with a 'Saleve' ridge to the south-east
    lon = np.arange(5.0, 7.4, 0.002)
    lat = np.arange(47.0, 45.4, -0.002)
    LO, LA = np.meshgrid(lon, lat)
    far = 380 + 1000 * np.exp(-(((LO - 6.18) / 0.05) ** 2 + ((LA - 46.12) / 0.04) ** 2))
    write_tif(RAW / "far" / "synthetic_far.tif", far, 5.0 - 0.001, 47.0 + 0.001, 0.002, crs="EPSG:4326")

    # ---------- SITG terraces + OSM venues: south (sunny) and north (shaded) faces of blocks in bbox
    feats, venues = [], []
    inner = [b for b in B if b[0] >= e1 and b[2] <= e2 and b[1] >= n1 and b[3] <= n2]
    vid = 1
    names = ["Café du Soleil", "Bar de l'Ombre", "Le Terrasson", "Chez Nord", "La Plage", "Brasserie Sud",
             "Le Petit Coin", "Café des Arcades", "Bistro Est", "La Buvette"]
    for k, (bx1, by1, bx2, by2, h) in enumerate(inner):
        for side in ("S", "N"):
            if side == "S":
                ring = [[bx1 + 10, by1 - 4.5], [bx1 + 10, by1 - 0.5], [bx1 + 22, by1 - 0.5], [bx1 + 22, by1 - 4.5]]
                vx, vy = bx1 + 16, by1 + 1
            else:
                ring = [[bx1 + 10, by2 + 0.5], [bx1 + 10, by2 + 4.5], [bx1 + 22, by2 + 4.5], [bx1 + 22, by2 + 0.5]]
                vx, vy = bx1 + 16, by2 - 1
            ring.append(ring[0])  # clockwise in (x east, y north) -> esri outer ring
            feats.append({"layer": "Terrasses d'été" if k % 2 else "Terrasses annuelles",
                          "attributes": {"OBJECTID": vid, "NOM_ETABLISSEMENT": names[vid % len(names)].upper(),
                                         "TYPE_TERRASSE": "été" if k % 2 else "annuelle"},
                          "rings": [ring]})
            lo, la = TO_WGS.transform(vx, vy)
            am = ["cafe", "bar", "restaurant"][vid % 3]
            venues.append({"type": "node", "id": 1000 + vid, "lat": la, "lon": lo,
                           "tags": {"amenity": am, "name": f"{names[vid % len(names)]} {vid}",
                                    "opening_hours": "Mo-Sa 08:00-23:00; Su 10:00-18:00",
                                    "outdoor_seating": "yes"}})
            vid += 1
    # a venue with outdoor seating but no SITG polygon (approx footprint), at an east face
    bx1, by1, bx2, by2, h = inner[0]
    lo, la = TO_WGS.transform(bx2 - 1, (by1 + by2) / 2)
    venues.append({"type": "node", "id": 999, "lat": la, "lon": lo,
                   "tags": {"amenity": "bar", "name": "Bar Approx", "outdoor_seating": "yes"}})
    (RAW).mkdir(parents=True, exist_ok=True)
    (RAW / "sitg_terraces.json").write_text(json.dumps(feats, ensure_ascii=False))
    (RAW / "osm_venues.json").write_text(json.dumps({"elements": venues}))

    # ---------- buildings (out geom)
    els = []
    for i, (bx1, by1, bx2, by2, h) in enumerate(B):
        xs_, ys_ = [bx1, bx2, bx2, bx1, bx1], [by1, by1, by2, by2, by1]
        lo, la = TO_WGS.transform(xs_, ys_)
        els.append({"type": "way", "id": 5000 + i, "tags": {"building": "yes"},
                    "geometry": [{"lat": b, "lon": a} for a, b in zip(lo, la)]})
    (RAW / "osm_buildings.json").write_text(json.dumps({"elements": els}))

    # ---------- street grid (nodes every 30 m on street centrelines) over net bounds
    ne1, nn1, ne2, nn2 = e1 - 2000, n1 - 2000, e2 + 2000, n2 + 2000
    gx = np.arange(np.floor(ne1 / CELL) * CELL, ne2, 30.0)
    gy = np.arange(np.floor(nn1 / CELL) * CELL, nn2, 30.0)
    nid = {}
    nodes = []

    def node(x, y):
        key = (round(x), round(y))
        if key not in nid:
            nid[key] = 10_000_000 + len(nid)
            lo, la = TO_WGS.transform(x, y)
            nodes.append({"type": "node", "id": nid[key], "lat": la, "lon": lo})
        return nid[key]

    ways = []
    wid = 1
    for x in gx[::2]:  # N-S streets every 60 m
        ways.append({"type": "way", "id": wid, "nodes": [node(x, y) for y in gy],
                     "tags": {"highway": "residential", **({"oneway": "yes"} if wid == 3 else {})}})
        wid += 1
    for y in gy[::2]:
        ways.append({"type": "way", "id": wid, "nodes": [node(x, y) for x in gx],
                     "tags": {"highway": "tertiary"}})
        wid += 1
    ways.append({"type": "way", "id": wid, "nodes": [node(gx[10], gy[10]), node(gx[12], gy[12])],
                 "tags": {"highway": "footway"}})
    (RAW / "osm_highways.json").write_text(json.dumps({"elements": ways + nodes}))

    # ---------- GTFS: a tram N-S and a bus E-W through the area
    cx = gx[len(gx) // 2 - (len(gx) // 2) % 2]
    cy = gy[len(gy) // 2 - (len(gy) // 2) % 2]
    stops, platforms = [], []
    lines = {"T12": [(cx, y) for y in np.arange(nn1 + 100, nn2, 300)],
             "B5": [(x, cy) for x in np.arange(ne1 + 100, ne2, 300)]}
    st_rows = ["stop_id,stop_name,stop_lat,stop_lon,location_type,parent_station"]
    seq = {}
    for ln, pts in lines.items():
        ids = []
        for j, (x, y) in enumerate(pts):
            lo, la = TO_WGS.transform(x, y)
            sid = f"P{ln}_{j}"
            st_rows.append(f"S{sid},{ln} stop {j},{la:.6f},{lo:.6f},1,")
            for pl in "AB":
                st_rows.append(f"{sid}:{pl},{ln} stop {j},{la:.6f},{lo:.6f},0,S{sid}")
            ids.append(sid)
        seq[ln] = ids
    routes = "route_id,agency_id,route_short_name,route_long_name,route_type\nR12,TPG,12,,900\nR5,TPG,5,,700\n"
    trips = ["route_id,service_id,trip_id"]
    sts = ["trip_id,arrival_time,departure_time,stop_id,stop_sequence"]
    tn = 0
    for ln, rid, hw in (("T12", "R12", 6), ("B5", "R5", 10)):
        for svc in ("WD", "WE"):
            step = hw if svc == "WD" else hw * 2
            for start in range(5 * 60, 24 * 60, step):
                for d, ids in (("A", seq[ln]), ("B", seq[ln][::-1])):
                    tid = f"t{tn}"
                    tn += 1
                    trips.append(f"{rid},{svc},{tid}")
                    t = start * 60
                    for k, sid in enumerate(ids):
                        hh, mm, ss = t // 3600, (t % 3600) // 60, t % 60
                        ts = f"{hh:02d}:{mm:02d}:{ss:02d}"
                        sts.append(f"{tid},{ts},{ts},{sid}:{d},{k + 1}")
                        t += 60  # 300 m per minute (18 km/h)
    cal = ("service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\n"
           "WD,1,1,1,1,1,0,0,20261213,20271211\nWE,0,0,0,0,0,1,1,20261213,20271211\n")
    caldates = "service_id,date,exception_type\nWD,20261225,2\nWE,20261225,1\n"
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("stops.txt", "﻿" + "\n".join(st_rows) + "\n")
        z.writestr("routes.txt", routes)
        z.writestr("trips.txt", "\n".join(trips) + "\n")
        z.writestr("stop_times.txt", "﻿" + "\n".join(sts) + "\n")
        z.writestr("calendar.txt", cal)
        z.writestr("calendar_dates.txt", caldates)
    (RAW / "gtfs.zip").write_bytes(buf.getvalue())
    print(f"synthetic data written to {RAW}: {len(feats)} terraces, {len(B)} buildings, {tn} trips")


if __name__ == "__main__":
    main()
