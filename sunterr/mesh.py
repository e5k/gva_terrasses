"""Export the LiDAR surface model as a 3D scene for the browser (web/3d.html).

Writes into web/data/3d/:
  dsm.bin   uint16, row-major, north row first: surface height in cm above meta.base
  cls.bin   uint8 class per cell: 0 ground, 1 building (OSM footprint), 2 vegetation / other
            raised object (DSM - DTM > 2 m outside buildings), 3 water (SITG cadastral water
            surfaces; lake level as fallback), 4 bridge deck (SITG cadastre "pont, passerelle")
  meta.json grid origin (LV95 west / north edge), resolution, size, base height, far-terrain
            horizon (degrees per azimuth az_min..az_max) for the scene centre
"""
from __future__ import annotations

import numpy as np
import shapely
from rasterio.features import rasterize
from rasterio.transform import from_origin

from .common import WEB_DATA, dump_json, log
from .horizon import _far

LAKE_LEVEL = 372.6     # m, Léman / Rhône in town (LN02), cells at or below are water


def _polys(rings_list):
    out = []
    for rings in rings_list or []:
        try:   # esri rings: outer + holes; make_valid sorts the orientation out
            p = shapely.make_valid(shapely.Polygon(rings[0], rings[1:]))
        except Exception:
            continue
        if not p.is_empty:
            out.append(p)
    return out


def export(cfg, dsm, dtm, far, bpolys, cover=None, margin=250.0, res=1.0):
    e1, n1, e2, n2 = cfg.scene_bbox
    x0 = max(np.floor(e1 - margin), np.ceil(dsm.x0))
    y0 = min(np.ceil(n2 + margin), np.floor(dsm.y0))
    x1 = min(np.ceil(e2 + margin), dsm.x0 + dsm.a.shape[1] * dsm.res)
    y1 = max(np.floor(n1 - margin), dsm.y0 - dsm.a.shape[0] * dsm.res)
    W, H = int((x1 - x0) / res), int((y0 - y1) / res)

    # DSM 0.5 m -> 1 m by block max (keeps poles, railings and thin crowns)
    k = int(round(res / dsm.res))
    c0, r0 = int(round((x0 - dsm.x0) / dsm.res)), int(round((dsm.y0 - y0) / dsm.res))
    a = dsm.a[r0:r0 + H * k, c0:c0 + W * k].reshape(H, k, W, k)
    z = np.nanmax(a, axis=(1, 3)).astype(np.float32)

    # ground at cell centres (DTM 2 m, nearest)
    xs = x0 + (np.arange(W) + 0.5) * res
    ys = y0 - (np.arange(H) + 0.5) * res
    X, Y = np.meshgrid(xs, ys)
    g = dtm.sample(X.ravel(), Y.ravel()).reshape(H, W)
    g = np.where(np.isnan(g), z, g)
    z = np.where(np.isnan(z), g, z)

    tr = from_origin(x0, y0, res, res)
    box = shapely.box(x0, y1, x1, y0)
    # building mask: SITG cadastral outlines (surveyed, match the LiDAR) plus OSM footprints for anything
    # the cadastre lacks; without it, roof parts outside the OSM outline were classed as trees
    sitg_b = _polys((cover or {}).get("building"))
    shapes = [(p, 1) for p in list(bpolys) + sitg_b if p.intersects(box)]
    bld = rasterize(shapes, out_shape=(H, W), transform=tr, fill=0, dtype="uint8") if shapes else np.zeros((H, W), np.uint8)
    # the 1 m block-max DSM makes roofs/eaves ~1 m wider than OSM footprints: raised cells
    # within 2 m of a footprint are building too, not vegetation
    near = rasterize([(p.buffer(2.0), 1) for p, _ in shapes], out_shape=(H, W), transform=tr, fill=0,
                     dtype="uint8") if shapes else np.zeros((H, W), np.uint8)
    raised = (z - g) > 2.0
    cls = np.zeros((H, W), np.uint8)
    cls[raised] = 2
    cls[bld == 1] = 1
    cls[raised & (near == 1)] = 1
    # whatever raised is left outside every footprint: smooth, flat-topped patches of some size are
    # man-made (sheds, kiosks, covered passages, roof parts missing from both sources); tree crowns
    # are rough at 1 m
    from scipy import ndimage
    rough = ndimage.maximum_filter(z, 3) - ndimage.minimum_filter(z, 3)
    smooth = (cls == 2) & (rough < 0.35)
    lab, n = ndimage.label(smooth)
    if n:
        size = ndimage.sum(np.ones_like(z), lab, index=np.arange(1, n + 1))
        big = np.zeros(n + 1, bool); big[1:] = size >= 25
        blob = big[lab]
        # grow back into the patch's rim (its edge cells are rough by definition)
        blob = ndimage.binary_dilation(blob, iterations=2) & (cls == 2)
        cls[blob] = 1
    water_p = [p for p in _polys((cover or {}).get("water")) if p.intersects(box)]
    bridge_p = [p for p in _polys((cover or {}).get("bridge")) if p.intersects(box)]
    if water_p:
        wat = rasterize([(p, 1) for p in water_p], out_shape=(H, W), transform=tr, fill=0, dtype="uint8") == 1
        # everything inside the cadastral water outline except building footprints and bridge decks
        # (handled below) is water: boats, moorings, buoys, sparse/noisy LiDAR returns on the water and
        # crowns leaning over the banks are flattened to the DTM water level
        wat &= bld == 0
    else:
        wat = (z <= LAKE_LEVEL) & (g <= LAKE_LEVEL) & (bld == 0)
    cls[wat] = 3
    if bridge_p:
        # MO bridge decks: anything raised there is the deck (it was classed vegetation: above the
        # DTM and outside any building footprint), and the deck surface is road, not water
        brg = rasterize([(p, 1) for p in bridge_p], out_shape=(H, W), transform=tr, fill=0, dtype="uint8") == 1
        cls[brg & (bld == 0)] = 4
    if water_p:
        flat = wat & (cls != 4)
        z[flat] = g[flat]
        cls[flat] = 3

    base = float(np.floor(np.nanmin(z)))
    q = np.clip(np.round((z - base) * 100), 0, 65535).astype("<u2")

    # far-terrain horizon at the scene centre (mountains: Jura, Salève, Alps)
    az = np.arange(cfg.az_min, cfg.az_max + 1, dtype=np.float64)
    horizon = None
    if far is not None:
        cx, cy = (e1 + e2) / 2, (n1 + n2) / 2
        cz = float(dtm.sample(np.array([cx]), np.array([cy]))[0]) + cfg.eye
        out = np.empty((1, len(az)), np.float64)
        _far(np.array([cx]), np.array([cy]), np.array([cz]), far.a, far.x0, far.y0, far.res, az,
             float(cfg.near_radius), cfg.far_radius, float(np.nanmax(far.a)), out)
        horizon = [round(float(v), 2) for v in np.degrees(np.arctan(out[0]))]

    d = WEB_DATA / "3d"
    d.mkdir(parents=True, exist_ok=True)
    (d / "dsm.bin").write_bytes(q.tobytes())
    (d / "cls.bin").write_bytes(cls.tobytes())
    dump_json(dict(x0=x0, y0=y0, res=res, w=W, h=H, base=base, scale=0.01,
                   az_min=cfg.az_min, az_max=cfg.az_max, far_horizon=horizon,
                   classes=["ground", "building", "vegetation", "water", "bridge"]), d / "meta.json")
    log(f"3d: {W} x {H} cells @ {res} m -> {d}  ({(q.nbytes + cls.nbytes) / 1e6:.0f} MB)")


def export_terraces(terrs, dtm, eye=0.0):
    """Terrace outlines in the 3D scene frame: x east, y north (m) from the scene's west/north
    edge, plus ground height. Same order as terraces.json."""
    import json
    d = WEB_DATA / "3d"
    m = json.loads((d / "meta.json").read_text())
    x0, y0 = m["x0"], m["y0"]
    out = []
    for t in terrs:
        g = t["geom"]
        polys = list(g.geoms) if g.geom_type == "MultiPolygon" else [g]
        rings = []
        for p in polys:
            xs, ys = p.exterior.coords.xy
            rings.append([v for a, b in zip(xs, ys) for v in (round(a - x0, 2), round(y0 - b, 2))])
        z = dtm.sample(np.array([t["cx"]]), np.array([t["cy"]]))[0]
        out.append(dict(r=rings, z=round(float(z) if z == z else m["base"], 2),
                        c=[round(t["cx"] - x0, 2), round(y0 - t["cy"], 2)]))
    dump_json(out, d / "terraces3d.json")


def export_lite(cfg, dsm, dtm, bpolys, cover=None, margin=250.0, res=4.0, out="3dlite"):
    """Light, "drawn" 3D scene (PeakFinder-like), ~10x smaller than export():
      dsm.bin   uint16 cm above base: smooth ground (DTM) at `res` m, water flattened
      cls.bin   uint8 per cell: 0 ground, 3 water
      blocks.json  buildings as prisms: SITG cadastral outlines (OSM fallback) raised to the LiDAR roof
                   height (90th percentile of the DSM inside the outline): [base, top, [ring, hole...]]
      bridges.json bridge decks as thin slabs: [base, top, [ring]]
      trees.json   one crown per local maximum of the canopy height model: flat [x, z, ground, h, r, ...]
    Coordinates in the scene frame (x east, z south, metres from the grid's west/north edge).
    The sun times shown in the app come from horizon.bin (full 0.5 m LiDAR), not from this model."""
    from scipy import ndimage
    e1, n1, e2, n2 = cfg.scene_bbox
    x0 = max(np.floor(e1 - margin), np.ceil(dsm.x0))
    y0 = min(np.ceil(n2 + margin), np.floor(dsm.y0))
    x1 = min(np.ceil(e2 + margin), dsm.x0 + dsm.a.shape[1] * dsm.res)
    y1 = max(np.floor(n1 - margin), dsm.y0 - dsm.a.shape[0] * dsm.res)
    box = shapely.box(x0, y1, x1, y0)

    # 1 m surface + ground, as in export(), for heights and trees
    W1, H1 = int(x1 - x0), int(y0 - y1)
    k = int(round(1.0 / dsm.res))
    c0, r0 = int(round((x0 - dsm.x0) / dsm.res)), int(round((dsm.y0 - y0) / dsm.res))
    z1 = np.nanmax(dsm.a[r0:r0 + H1 * k, c0:c0 + W1 * k].reshape(H1, k, W1, k), axis=(1, 3)).astype(np.float32)
    X, Y = np.meshgrid(x0 + np.arange(W1) + 0.5, y0 - np.arange(H1) - 0.5)
    g1 = dtm.sample(X.ravel(), Y.ravel()).reshape(H1, W1)
    g1 = np.where(np.isnan(g1), z1, g1); z1 = np.where(np.isnan(z1), g1, z1)
    tr1 = from_origin(x0, y0, 1.0, 1.0)

    blds = [p for p in _polys((cover or {}).get("building")) if p.intersects(box)] or \
        [p for p in bpolys if p.intersects(box)]
    water_p = [p for p in _polys((cover or {}).get("water")) if p.intersects(box)]
    bridge_p = [p for p in _polys((cover or {}).get("bridge")) if p.intersects(box)]
    lab = rasterize([(p, i + 1) for i, p in enumerate(blds)], out_shape=(H1, W1), transform=tr1, fill=0, dtype="int32")
    idx = np.arange(1, len(blds) + 1)
    ground = ndimage.minimum(g1, lab, idx)
    top = ndimage.labeled_comprehension(z1, lab, idx, lambda v: np.percentile(v, 90), np.float64, np.nan)

    # ground grid at `res` (mean of the 1 m DTM), water flattened to its minimum
    f = int(res)
    Hc, Wc = H1 // f, W1 // f
    g = g1[:Hc * f, :Wc * f].reshape(Hc, f, Wc, f).mean(axis=(1, 3))
    cls = np.zeros((Hc, Wc), np.uint8)
    if water_p:
        wat = rasterize([(p, 1) for p in water_p], out_shape=(Hc, Wc), transform=from_origin(x0, y0, res, res),
                        fill=0, dtype="uint8") == 1
        lw, n = ndimage.label(wat)
        if n:
            lvl = ndimage.minimum(g, lw, np.arange(1, n + 1))
            g[wat] = lvl[lw[wat] - 1]
        cls[wat] = 3
    base = float(np.floor(min(np.nanmin(g), np.nanmin(ground) if len(blds) else np.inf)))

    def ring(cs):
        return [v for x, y in list(cs)[:-1] for v in (round(x - x0, 1), round(y0 - y, 1))]

    def rings(p):
        p = shapely.make_valid(p.simplify(0.6)).buffer(0)
        out = []
        for q in (p.geoms if p.geom_type == "MultiPolygon" else [p]):
            if q.geom_type != "Polygon" or q.area < 4:
                continue
            out.append([ring(q.exterior.coords)] + [ring(h.coords) for h in q.interiors])
        return out

    # merge touching buildings whose roofs are within 1.5 m (party walls would draw lines across one roof)
    ok = [i for i in range(len(blds)) if np.isfinite(ground[i]) and np.isfinite(top[i]) and top[i] - ground[i] >= 2.0]
    par = {i: i for i in ok}

    def root(i):
        while par[i] != i:
            par[i] = par[par[i]]; i = par[i]
        return i
    geo = [blds[i].buffer(0.4) for i in ok]
    tree = shapely.STRtree(geo)
    a, b = tree.query(geo, predicate="intersects")
    for u, v in zip(a, b):
        i, j = ok[u], ok[v]
        if i < j and abs(top[i] - top[j]) < 1.5:
            par[root(i)] = root(j)
    groups = {}
    for i in ok:
        groups.setdefault(root(i), []).append(i)
    merged = []
    for m in groups.values():
        if len(m) == 1:
            merged.append((blds[m[0]], ground[m[0]], top[m[0]]))
            continue
        ar = np.array([blds[i].area for i in m])
        u = shapely.union_all([shapely.make_valid(blds[i]).buffer(0.4, join_style="mitre") for i in m]).buffer(-0.4, join_style="mitre")
        merged.append((u, min(ground[i] for i in m), float(np.average([top[i] for i in m], weights=ar))))
    log("lite: %d buildings -> %d blocks after merging touching roofs" % (len(ok), len(merged)))

    blocks = []
    for p, gz, tz in merged:
        for rr in rings(shapely.make_valid(p).intersection(box)):
            blocks.append([round(float(gz) - base, 1), round(float(tz) - base, 1), rr])
    bridges = []
    for p in bridge_p:
        m = rasterize([(p, 1)], out_shape=(H1, W1), transform=tr1, fill=0, dtype="uint8") == 1
        if not m.any():
            continue
        tz = float(np.median(z1[m]))
        for rr in rings(shapely.make_valid(p).intersection(box)):
            bridges.append([round(tz - 1.2 - base, 1), round(tz - base, 1), rr])

    # trees: local maxima of the canopy height model outside buildings and water
    chm = z1 - g1
    veg = (chm > 3.0) & (lab == 0) & (rasterize([(p.buffer(1.5), 1) for p in blds], out_shape=(H1, W1), transform=tr1,
                                                fill=0, dtype="uint8") == 0)
    if water_p:
        veg &= rasterize([(p, 1) for p in water_p], out_shape=(H1, W1), transform=tr1, fill=0, dtype="uint8") == 0
    # roofs the cadastre misses are smooth; crowns are rough (same smooth-patch rule as export())
    rough = ndimage.maximum_filter(z1, 3) - ndimage.minimum_filter(z1, 3)
    flat = ndimage.binary_opening(rough < 0.35, np.ones((5, 5), bool))
    veg &= ~ndimage.binary_dilation(flat & (chm > 2.0), iterations=2) & (chm < 35.0)
    sm = ndimage.gaussian_filter(np.where(veg, chm, 0), 1.0)
    peak = veg & (sm == ndimage.maximum_filter(sm, 7)) & (sm > 2.5)
    rr_, cc_ = np.nonzero(peak)
    trees = []
    for r, c in zip(rr_, cc_):
        h = float(chm[r, c])
        trees += [float(c) + 0.5, float(r) + 0.5, round(float(g1[r, c]) - base, 1), round(h, 1),
                  round(min(7.0, max(1.8, 0.33 * h)), 1)]

    d = WEB_DATA / out
    d.mkdir(parents=True, exist_ok=True)
    (d / "dsm.bin").write_bytes(np.clip(np.round((g - base) * 100), 0, 65535).astype("<u2").tobytes())
    (d / "cls.bin").write_bytes(cls.tobytes())
    import json
    (d / "blocks.json").write_text(json.dumps(blocks, separators=(",", ":")))
    (d / "bridges.json").write_text(json.dumps(bridges, separators=(",", ":")))
    (d / "trees.json").write_text(json.dumps(trees, separators=(",", ":")))
    src = json.loads((WEB_DATA / "3d" / "meta.json").read_text()) if (WEB_DATA / "3d" / "meta.json").exists() else {}
    dump_json(dict(src, x0=x0, y0=y0, res=res, w=Wc, h=Hc, base=base, scale=0.01, style="lite",
                   classes=["ground", "", "", "water"]), d / "meta.json")
    # terrace outlines: same frame as 3d/ (x0, y0 identical)
    t3 = WEB_DATA / "3d" / "terraces3d.json"
    if t3.exists():
        (d / "terraces3d.json").write_bytes(t3.read_bytes())
    size = sum(p.stat().st_size for p in d.iterdir())
    log(f"3d lite: {len(blocks)} blocks, {len(bridges)} bridges, {len(trees) // 5} trees, {Wc} x {Hc} ground @ {res} m"
        f" -> {d} ({size / 1e6:.1f} MB)")
