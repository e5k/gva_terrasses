#!/usr/bin/env python
"""Build the data for the Geneva sunny-terrace web app.

    python build.py                      # pilot area (city centre), downloads everything
    python build.py --bbox 2497000 1115000 2503000 1121000
    python build.py --dsm-dir ~/DATA/sitg_mns2023    # use SITG MNS 2023 tiles instead of swisstopo
    python build.py --offline            # only use files already in data/raw (tests)

Then:  cd web && python -m http.server 8000   ->  http://localhost:8000
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import time

import numpy as np

from sunterr import fetch, horizon, mesh, network, rasters, terraces, transit
from sunterr.common import RAW, WEB_DATA, Config, TO_WGS, dump_json, load_json, log, lv95_bounds_to_wgs


def parse():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--bbox", nargs=4, type=float, metavar=("E1", "N1", "E2", "N2"))
    ap.add_argument("--dsm-dir")
    ap.add_argument("--dtm-dir")
    ap.add_argument("--near-radius", type=float, default=500)
    ap.add_argument("--far-radius", type=float, default=80000)
    ap.add_argument("--no-far", action="store_true", help="skip terrain (mountain) horizon")
    ap.add_argument("--spacing", type=float, default=1.5)
    ap.add_argument("--max-pts", type=int, default=16)
    ap.add_argument("--offline", action="store_true")
    ap.add_argument("--skip-transit", action="store_true")
    ap.add_argument("--no-3d", action="store_true", help="skip the 3D scene export (web/data/3d)")
    ap.add_argument("--dates", nargs="*", default=[], help="transit dates YYYY-MM-DD (weekday/sat/sun)")
    ap.add_argument("--today", help="reference date for timetable selection (default: today)")
    a = ap.parse_args()
    cfg = Config(near_radius=a.near_radius, far_radius=a.far_radius, spacing=a.spacing,
                 max_pts=a.max_pts, dsm_dir=a.dsm_dir, dtm_dir=a.dtm_dir, offline=a.offline,
                 skip_transit=a.skip_transit, dates=a.dates)
    if a.bbox:
        cfg.bbox = tuple(a.bbox)
    return cfg, a


def main():
    cfg, a = parse()
    today = dt.date.fromisoformat(a.today) if a.today else dt.date.today()
    t0 = time.time()

    # ------------------------------------------------------------------ 1. fetch
    log("1/6 fetching inputs (cached in data/raw)")
    fetch.fetch_swisstopo(cfg, "dsm")
    fetch.fetch_swisstopo(cfg, "dtm")
    if not a.no_far:
        fetch.fetch_far(cfg)
    fetch.fetch_terraces(cfg)
    if not a.no_3d:
        try:
            fetch.fetch_cover(cfg)
        except Exception as e:     # 3D falls back to lake-level water, no bridges
            log(f"sitg cover unavailable ({e})")
    fetch.fetch_osm(cfg)
    if not cfg.skip_transit:
        fetch.fetch_gtfs(cfg, today)

    # ------------------------------------------------------------------ 2. rasters
    log("2/6 rasters")
    dsm = rasters.load_dsm(cfg)
    dtm = rasters.load_dtm(cfg)
    far = None if a.no_far else rasters.load_far(cfg)

    # ------------------------------------------------------------------ 3. street graph
    log("3/6 street graph")
    g = network.build_graph(load_json(RAW / "osm_highways.json"), dtm)
    csr = network.foot_csr(g)

    # ------------------------------------------------------------------ 4. terraces + sample points
    log("4/6 terraces")
    venues = terraces.osm_venues(load_json(RAW / "osm_venues.json"))
    bpolys, btree = terraces.building_union(load_json(RAW / "osm_buildings.json"))
    terrs = terraces.assemble(load_json(RAW / "sitg_terraces.json"), venues, cfg.bbox, (bpolys, btree))
    from shapely.ops import unary_union
    from scipy.spatial import cKDTree
    foot_nodes = np.unique(np.r_[g["u"][(g["flags"] & 1) > 0], g["v"][(g["flags"] & 1) > 0]])
    ftree = cKDTree(np.c_[g["x"][foot_nodes], g["y"][foot_nodes]])

    PX, PY, OWN = [], [], []
    for i, t in enumerate(terrs):
        geom = t["geom"]
        near_b = [bpolys[j] for j in btree.query(geom.buffer(1))]
        obst = unary_union(near_b) if near_b else None
        # year-round points first, then summer-only ones (t["ny"] = number of year-round points)
        yr, su = t.get("year", geom), t.get("summer")
        parts = [q for q in (yr, su) if q is not None and not q.is_empty]
        tot = sum(q.area for q in parts) or 1.0
        XS, YS, ny = [], [], 0
        left = cfg.max_pts
        for j, q in enumerate(parts):
            k = left if j == len(parts) - 1 else min(left - 1, max(1, round(cfg.max_pts * q.area / tot)))
            left -= k
            sp = min(cfg.spacing, max(0.3, (q.area / k) ** 0.5 / 1.5))   # narrow strips
            X, Y = horizon.sample_points(q, sp, k, obst, seed=i)
            XS.append(X)
            YS.append(Y)
            if q is yr:
                ny = len(X)
        X, Y = np.concatenate(XS), np.concatenate(YS)
        t["ny"] = ny
        PX.append(X)
        PY.append(Y)
        OWN.append(np.full(len(X), i))
        c = geom.representative_point()
        d, j = ftree.query([c.x, c.y])
        t.update(cx=c.x, cy=c.y, node=int(foot_nodes[j]), snap=float(d), npts=len(X))
    px, py, own = np.concatenate(PX), np.concatenate(PY), np.concatenate(OWN)
    ground = dtm.sample(px, py)
    ground = np.where(np.isnan(ground), dsm.sample(px, py), ground)
    pz = ground + cfg.eye
    cx = np.array([t["cx"] for t in terrs])
    cy = np.array([t["cy"] for t in terrs])
    cz = np.array([np.nanmean(pz[own == i]) for i in range(len(terrs))])

    # ------------------------------------------------------------------ 5. horizons
    log("5/6 horizon profiles")
    th = time.time()
    # points under a high roof edge (DSM > 4 m above the ground at the point itself): eaves and
    # overhangs of the façade they lean against, not a ceiling at head height
    # (only next to a building outline: under a tree crown the shade is real)
    over = dsm.sample(px, py) - ground
    import shapely
    from sunterr.mesh import _polys
    cov = RAW / "sitg_cover.json"
    allb = list(bpolys) + (_polys(load_json(cov).get("building")) if cov.exists() else [])
    nearb = shapely.unary_union([b.buffer(2.0) for b in shapely.STRtree(allb).geometries.take(
        shapely.STRtree(allb).query(shapely.box(px.min() - 5, py.min() - 5, px.max() + 5, py.max() + 5)))])
    skip = np.where((over > 4.0) & shapely.contains_xy(nearb, px, py), 1.6, 0.0)
    log(f"   {int((skip > 0).sum())} points under a roof edge")
    # roof eaves: a 2.5D DSM fills the space under an overhang down to the ground, so a low sun that runs
    # along a façade (rays parallel to it, inside the eave strip) was blocked for tens of metres. Cells
    # just outside the cadastral outlines (<= 1.5 m) that stand > 4 m above the ground are thin eaves,
    # not walls: for the horizon they are lowered to the ground. Walls and roofs inside outlines stay.
    from rasterio.features import rasterize as _rz
    from rasterio.transform import from_origin as _fo
    solid = shapely.unary_union([shapely.make_valid(b) for b in allb])
    tf = _fo(dsm.x0, dsm.y0, dsm.res, dsm.res)
    inside = _rz([(solid, 1)], out_shape=dsm.a.shape, transform=tf, fill=0, dtype="uint8") == 1
    near_ = _rz([(solid.buffer(1.5), 1)], out_shape=dsm.a.shape, transform=tf, fill=0, dtype="uint8") == 1
    rr, cc = np.nonzero(near_ & ~inside)
    gx, gy = dsm.x0 + (cc + 0.5) * dsm.res, dsm.y0 - (rr + 0.5) * dsm.res
    gz = dtm.sample(gx, gy)
    eave = np.isfinite(gz) & (dsm.a[rr, cc] - gz > 4.0)
    a_h = dsm.a.copy(); a_h[rr[eave], cc[eave]] = gz[eave]
    dsm_h = rasters.Grid(a_h, dsm.x0, dsm.y0, dsm.res)
    log(f"   {int(eave.sum())} eave cells lowered for the horizon")
    hq = horizon.compute(px, py, pz, cx, cy, cz, own, dsm_h, far, cfg, skip)
    log(f"   done in {time.time() - th:.0f}s")
    # winter: the LiDAR is flown with little foliage, so deciduous crowns in the DSM are bare branches drawn as
    # solid blocks. A second horizon with those crowns lowered to the ground gives the sun that only gets through
    # the branches ("filtered" in the app, 20 Nov - 9 Apr). Stored only for points where it differs.
    hqb_idx = None
    try:
        from sunterr import trees as trees_
        H_, W_ = dsm.a.shape
        inv = trees_.fetch_inventory((dsm.x0, dsm.y0 - H_ * dsm.res, dsm.x0 + W_ * dsm.res, dsm.y0))
        mask, gnd = trees_.deciduous_canopy(dsm, dtm, solid, inv)
        a_b = dsm_h.a.copy(); a_b[mask] = np.minimum(a_b[mask], gnd[mask])
        del mask, gnd
        hqb = horizon.compute(px, py, pz, cx, cy, cz, own, rasters.Grid(a_b, dsm.x0, dsm.y0, dsm.res), far, cfg, skip)
        del a_b
        hqb_idx = np.nonzero((hqb != hq).any(axis=1))[0]
        log(f"   bare trees: {len(hqb_idx)} of {len(px)} points see more sky in winter")
    except Exception as e:  # no inventory: no filtered sun
        log(f"   bare-tree horizon skipped ({e})")

    # ------------------------------------------------------------------ 6. transit + export
    log("6/6 transit + export")
    WEB_DATA.mkdir(parents=True, exist_ok=True)
    egress = [[] for _ in terrs]
    tmeta = None
    if not cfg.skip_transit:
        tmeta, days, egress = transit.build_transit(
            RAW / "gtfs.zip", cfg.net_bounds, g, csr, today,
            [t["node"] for t in terrs], [t["snap"] for t in terrs], cfg.dates or None)
        for k, d in days.items():
            dump_json(d, WEB_DATA / f"transit_{k}.json")
        dump_json(tmeta, WEB_DATA / "transit.json")

    off = 0
    out = []
    for i, t in enumerate(terrs):
        geom = t["geom"]
        polys = list(geom.geoms) if geom.geom_type == "MultiPolygon" else [geom]
        rings = []
        for p in polys:
            x, y = p.exterior.coords.xy
            lon, lat = TO_WGS.transform(np.asarray(x), np.asarray(y))
            rings.append([[round(a, 6), round(b, 6)] for a, b in zip(lon, lat)])
        clon, clat = TO_WGS.transform(t["cx"], t["cy"])
        out.append(dict(id=i, name=t["name"], kind=t["kind"], hours=t["hours"], osm=t["osm"], web=t["web"],
                        footprint=t["footprint"], layers=t["layers"], area=round(geom.area, 1),
                        c=[round(clon, 6), round(clat, 6)], poly=rings, node=t["node"],
                        snap=round(t["snap"], 1), off=off, n=t["npts"], ny=t["ny"], season=t.get("season"),
                        eg=[v for e in egress[i] for v in e]))
        off += t["npts"]
    (WEB_DATA / "horizon.bin").write_bytes(hq.tobytes())
    if hqb_idx is not None:     # zlib of uint8 (n_points x n_az): leafy minus bare horizon, mostly zeros (~1 MB)
        import zlib
        (WEB_DATA / "horizon_bare.bin").write_bytes(zlib.compress((hq - np.minimum(hqb, hq)).tobytes(), 9))
    dump_json(out, WEB_DATA / "terraces.json")
    dump_json(network.export_graph(g), WEB_DATA / "graph.json")
    w, s, e, n = lv95_bounds_to_wgs(cfg.bbox)
    meta = dict(created=dt.datetime.now().isoformat(timespec="seconds"), bbox=[w, s, e, n],
                az_min=cfg.az_min, az_max=cfg.az_max, eye=cfg.eye, n_points=int(len(px)),
                n_terraces=len(out), transit=tmeta is not None,
                leafoff=[1120, 409] if hqb_idx is not None else None,   # MMDD window of the bare-tree horizon
                sources=dict(dsm=cfg.dsm_dir or "swisstopo swissSURFACE3D Raster 0.5 m",
                             dtm=cfg.dtm_dir or "swisstopo swissALTI3D 2 m",
                             far=None if a.no_far else "Copernicus GLO-30",
                             terraces="Ville de Genève – Terrasses sur domaine public (SITG)",
                             osm="© OpenStreetMap contributors",
                             transit="opentransportdata.swiss GTFS" if tmeta else None))
    if not a.no_3d:
        cover = RAW / "sitg_cover.json"
        mesh.export(cfg, dsm, dtm, far, bpolys, load_json(cover) if cover.exists() else None)
        mesh.export_terraces(terrs, dtm)
        mesh.export_lite(cfg, dsm, dtm, bpolys, load_json(cover) if cover.exists() else None)
        meta["has_3d"] = True
    dump_json(meta, WEB_DATA / "meta.json")
    log(f"wrote {len(out)} terraces, {len(px)} points to {WEB_DATA}  ({time.time() - t0:.0f}s total)")


if __name__ == "__main__":
    main()
