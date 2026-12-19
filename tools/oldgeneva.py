"""Geneva in 1840 for the time-travel car of the street shooter (web/data/3dlite/old1840.json).

Everything comes from SITG layers of the Office du patrimoine et des sites (DPS), vectorised from old plans:
- DPS_CEARD_BATIMENT: buildings of the Céard plan (1837-1840), walled city only ("Cour" = courtyards, skipped)
- DPS_CEARD_EAU: lake, Rhône and Arve shores (Céard 1837, Mayer atlas 1830, Napoleon atlas 1800) + the flooded ditches
- DPS_CEARD_VOIRIE: streets inside the walls and roads / public open ground outside
- DPS_CEARD_EAU_POTABLE: fountains, wells and pumps
- DPS_FORTIFICATIONS: the fortifications (IMAHGe, "Genève, ville forte"), the 1728 state, which stood until the
  demolition of 1849-1856; parts already gone by 1840 (DATE_FIN <= 1840) are dropped.
Heights: Céard buildings that still stand (>= 70 % under a modern outline, LiDAR roof > 4 m) keep their LiDAR roof
(80th percentile of the 1 m DSM inside); the others get a typical old-town height (4-5 floors, small sheds 6 m).
The fortifications get nominal heights (rampart walls 9 m, bastions 8 m, outworks 5 m, covered way 1.5 m, gates and
towers 13-16 m): the plans give no heights.

Scene coordinates like blocks.json (x east, z south of meta x0/y0). Run after build.py:  python tools/oldgeneva.py
"""
from __future__ import annotations

import json
import urllib.parse
import urllib.request
from pathlib import Path

import numpy as np
import shapely
import shapely.ops
from shapely.geometry import Polygon, box
from shapely.strtree import STRtree

WEB = Path(__file__).resolve().parents[1] / "web" / "data"
SITG = "https://vector.sitg.ge.ch/arcgis/rest/services"
YEAR = 1840
FORT = {   # TYPE_STRUCTURE -> (kind, height above ground)
    "Courtine": ("wall", 9.0), "Bastion": ("bastion", 8.0), "Demi-lune": ("outwork", 5.0), "Contre-garde": ("outwork", 5.0),
    "Chemin-couvert et place-d'armes": ("covert", 1.5), "Porte": ("gate", 13.0), "Tour": ("tower", 16.0),
}


def query(service):
    out, off = [], 0
    while True:
        q = {"where": "1=1", "outFields": "*", "returnGeometry": "true", "outSR": 2056, "resultOffset": off,
             "resultRecordCount": 1000, "orderByFields": "OBJECTID", "f": "json"}
        with urllib.request.urlopen(f"{SITG}/{service}/MapServer/0/query?{urllib.parse.urlencode(q)}", timeout=120) as r:
            js = json.load(r)
        if "error" in js:
            raise RuntimeError(f"{service}: {js['error']}")
        fs = js.get("features", [])
        out += [f for f in fs if (f.get("geometry") or {}).get("rings") or (f.get("geometry") or {}).get("x")]
        off += len(fs)
        if not (js.get("exceededTransferLimit") and fs):
            return out


def polys_of(geom):
    """esri rings -> shapely polygons. Ring direction is not reliable in these layers, so a ring inside another
    ring is a hole and every other ring is an outer ring."""
    rs = [shapely.make_valid(Polygon(r)) for r in geom["rings"] if len(r) >= 4]
    rs = [r for r in rs if r.area > 0.5]
    shells = [s for s in rs if not any(o is not s and o.area > s.area and o.contains(s.representative_point()) for o in rs)]
    flat = []
    for s in shells:
        g = s
        for h in rs:
            if h is not s and h.area < s.area and s.contains(h.representative_point()):
                g = g.difference(h)
        flat += [p for p in getattr(g, "geoms", [g]) if p.geom_type == "Polygon" and p.area > 1]
    return flat


def scene_poly(rs):
    """scene rings (flat x, z lists) -> polygon, holes = rings inside the first one"""
    pts = [list(zip(r[0::2], r[1::2])) for r in rs]
    return shapely.make_valid(Polygon(pts[0], pts[1:]))


def open_gates(out, ground_at):
    """The Céard streets stop at the ramparts, so the walled city was a sealed pocket in the game. Cut a 7 m road
    through each gate (Porte Neuve, Porte de Rive, Porte de Cornavin), from the first street inside to the open ground
    outside: through the walls, outworks and covered way, and over the flooded ditches on a bridge, as in 1840."""
    forts = [(f, scene_poly(f[2])) for f in out["forts"]]
    inner = shapely.union_all([scene_poly(r) for r in out["inner"]])
    zone = shapely.union_all([p for _, p in forts])
    water = shapely.union_all([scene_poly(r) for r in out["water"]])
    moat = water.intersection(zone.buffer(80))
    env = shapely.union_all([zone, moat, *[scene_poly(r) for r in out["ditches"]]]).buffer(30).buffer(-26)
    cuts = []
    for f, g in forts:
        if f[3] != "gate":
            continue
        c = g.centroid
        m = inner.intersection(c.buffer(250)).centroid                          # the streets the gate serves
        d = np.array([c.x - m.x, c.y - m.y]); d /= np.linalg.norm(d) or 1      # outwards
        t_in = -12.0
        while t_in > -80 and not inner.contains(shapely.Point(c.x + d[0] * t_in, c.y + d[1] * t_in)):
            t_in -= 2
        t_in -= 4
        # out past the last wall, outwork or moat (the envelope closes the gaps between them)
        t = 0.0
        while t < 400 and env.contains(shapely.Point(c.x + d[0] * t, c.y + d[1] * t)):
            t += 2
        line = shapely.LineString([(c.x + d[0] * t_in, c.y + d[1] * t_in), (c.x + d[0] * (t + 8), c.y + d[1] * (t + 8))])
        cut = line.buffer(3.5, cap_style="flat")
        cuts.append(cut)
        out["outer"].append([[v for x, y in np.asarray(cut.exterior.coords)[:-1] for v in (round(x, 1), round(y, 1))]])
        over = cut.intersection(water)
        for b in getattr(over, "geoms", [over]):
            if b.geom_type != "Polygon" or b.area < 4:
                continue
            ends = [pt for pt in np.asarray(line.coords) if not water.contains(shapely.Point(*pt))]
            deck = max(374.6, float(np.mean([ground_at(*pt) for pt in ends])) if ends else 374.6)
            bb = b.buffer(0.5, join_style="mitre")
            out["bridges"].append([369.0, round(deck, 2), [[v for x, y in np.asarray(bb.exterior.coords)[:-1] for v in (round(x, 1), round(y, 1))]]])
        print(f"{f[4]}: road {t - t_in + 8:.0f} m through the fortifications")
    cut_u = shapely.union_all(cuts)
    nf = []
    for f, g in forts:
        rest = g.difference(cut_u) if g.intersects(cut_u) else g
        for p in getattr(rest, "geoms", [rest]):
            if p.geom_type == "Polygon" and p.area > 2:
                nf.append([f[0], f[1], [[v for x, y in np.asarray(r.coords)[:-1] for v in (round(x, 1), round(y, 1))]
                                        for r in [p.exterior, *p.interiors]], f[3], f[4]])
    out["forts"] = nf


def fit_forts(out, ground_at):
    """The fortifications stand on today's ground (lite 4 m grid), which climbs ~30 m from the lake to the old town: a
    prism with one flat top drawn from the lowest point of a long rampart was buried on the hill side, an invisible
    wall in the game. Parts on a slope (> 2.5 m of ground between their lowest and highest point) get their outline
    cut every 8 m and a 6th entry, `lift` = 2.5 m: view3d.js prisms() then drapes their top at least that high over
    the ground at each vertex. The covered way (an earth bank) is left as it is: oldgeneva.js draws it as grass on the
    ground and lets you walk on it."""
    n = 0
    for f in out["forts"]:
        b, t, rs, kind = f[:4]
        if kind == "covert":
            continue
        p = scene_poly(rs)
        x0, z0, x1, z1 = p.bounds
        xs, zs = np.meshgrid(np.arange(x0 + 1, x1, 2.0), np.arange(z0 + 1, z1, 2.0))
        ins = shapely.contains_xy(p, xs, zs)
        g = np.array([ground_at(x, z) for x, z in np.vstack([np.asarray(p.exterior.coords), np.c_[xs[ins], zs[ins]]])])
        if g.max() - g.min() < 2.5:
            continue
        q = shapely.segmentize(p, 8.0)
        f[2] = [[v for x, z in np.asarray(r.coords)[:-1] for v in (round(x, 1), round(z, 1))] for r in [q.exterior, *q.interiors]]
        f[:] = f[:5] + [2.5]
        n += 1
    print(f"fortifications: {n} of {len(out['forts'])} parts on a slope, draped over the ground")


def main():
    lm = json.loads((WEB / "3dlite" / "meta.json").read_text())
    fm = json.loads((WEB / "3d" / "meta.json").read_text())
    x0, y0, res = lm["x0"], lm["y0"], lm["res"]
    ground = np.fromfile(WEB / "3dlite" / "dsm.bin", dtype="<u2").reshape(lm["h"], lm["w"]) * lm["scale"] + lm["base"]
    dsm = np.fromfile(WEB / "3d" / "dsm.bin", dtype="<u2").reshape(fm["h"], fm["w"]) * fm["scale"] + fm["base"]
    area = box(x0, y0 - lm["h"] * res, x0 + lm["w"] * res, y0)

    def g_at(e, n):
        c = np.clip(((np.asarray(e) - x0) / res).astype(int), 0, lm["w"] - 1)
        r = np.clip(((y0 - np.asarray(n)) / res).astype(int), 0, lm["h"] - 1)
        return ground[r, c]

    def rings(p, step=0.0):
        p = p.simplify(step) if step else p
        out = []
        for ring in [p.exterior, *p.interiors]:
            xy = np.asarray(ring.coords)[:-1]
            out.append([v for x, y in xy for v in (round(x - x0, 1), round(y0 - y, 1))])
        return out

    def base_of(p):
        xy = np.asarray(p.exterior.coords)
        return round(float(g_at(xy[:, 0], xy[:, 1]).min()) - 0.3, 2)

    # modern outlines (scene coords in blocks.json) for "still standing"
    modern = [Polygon([(x0 + o[k], y0 - o[k + 1]) for k in range(0, len(o), 2)]) for _, _, (o, *_) in
              json.loads((WEB / "3dlite" / "blocks.json").read_text())]
    modern = [shapely.make_valid(m) for m in modern]
    tree = STRtree(modern)
    # Saint-Pierre: cathedral.js draws it in every era
    cath = shapely.Point(x0 + 2187, y0 - 2308.5)

    houses, kept, rng = [], 0, np.random.default_rng(1840)
    for f in query("DPS_CEARD_BATIMENT"):
        if f["attributes"].get("TYPE_STRUCTURE") != "Bâtiment":
            continue
        for p in polys_of(f["geometry"]):
            if p.area < 6 or p.contains(cath) or (p.area > 800 and p.distance(cath) < 15):
                continue
            base = base_of(p)
            cover = sum(p.intersection(modern[i]).area for i in tree.query(p)) / p.area
            e1, n1, e2, n2 = p.bounds
            xs, ys = np.meshgrid(np.arange(np.floor(e1) + 0.5, e2, 1.0), np.arange(np.floor(n1) + 0.5, n2, 1.0))
            ins = shapely.contains_xy(p, xs, ys)
            top = None
            if cover >= 0.7 and ins.sum() >= 4:
                c = ((xs[ins] - fm["x0"]) / fm["res"]).astype(int); r = ((fm["y0"] - ys[ins]) / fm["res"]).astype(int)
                roof = float(np.percentile(dsm[r, c], 80))
                if roof - base > 4:
                    top, kept = roof, kept + 1
            if top is None:
                top = base + (6.0 if p.area < 40 else float(rng.uniform(13.5, 17.5)))
            houses.append([base, round(min(top, base + 32), 2), rings(p, 0.2)])

    water, ditches, inner, outer, bridges, forts, street_bridges = [], [], [], [], [], [], []
    water_geo = []
    for f in query("DPS_CEARD_EAU"):
        for p in polys_of(f["geometry"]):
            p = p.intersection(area)
            for q in getattr(p, "geoms", [p]):
                if q.geom_type == "Polygon" and q.area > 20:
                    water.append(rings(q, 0.5)); water_geo.append(q)
    water_u = shapely.union_all(water_geo)
    for f in query("DPS_CEARD_VOIRIE"):
        dst = inner if "intérieure" in f["attributes"]["TYPE_STRUCTURE"] else outer
        for p in polys_of(f["geometry"]):
            p = p.intersection(area)
            for q in getattr(p, "geoms", [p]):
                if q.geom_type == "Polygon" and q.area > 4:
                    dst.append(rings(q, 0.3))
                    # streets over the water = the bridges of 1840 (Bergues, Ile, Machine, Coulouvrenière...)
                    over = q.intersection(water_u)
                    for b in getattr(over, "geoms", [over]):
                        if b.geom_type == "Polygon" and b.area > 30:
                            bb = b.buffer(0.5, join_style="mitre"); street_bridges.append(bb)
                            bridges.append([369.0, 374.6, rings(bb, 0.2)])
    for f in query("DPS_FORTIFICATIONS"):
        a = f["attributes"]
        if a.get("PERIODE_AFFICH") != "1728" or (a.get("DATE_FIN") or 9999) <= YEAR:
            continue
        t = a["TYPE_STRUCTURE"]
        for p in polys_of(f["geometry"]):
            if t == "Fossé sec":
                ditches.append(rings(p, 0.3))
            elif t == "Pont":
                # the Rhône crossings are already in the 1840 streets (above); these are the bridges over the ditches
                if p.intersection(water_u).area > 0.3 * p.area and any(p.intersection(q).area > 0.3 * p.area for q in street_bridges):
                    continue
                b = base_of(p); bridges.append([b - 2, max(b + 1.3, 374.6) if b < 371 else b + 1.3, rings(p, 0.2)])
            elif t in FORT:
                kind, h = FORT[t]
                b = base_of(p)
                forts.append([b, round(b + h + (0.3 * (p.area ** 0.5) / 10 if kind == "bastion" else 0), 2), rings(p, 0.2), kind,
                              a.get("ADR_ANCIENNE") or ""])
    springs = []
    for f in query("DPS_CEARD_EAU_POTABLE"):
        g = f["geometry"]
        if "x" in g:
            springs.append([round(g["x"] - x0, 1), round(y0 - g["y"], 1), {"Fontaine": 0, "Puits": 1}.get(f["attributes"]["TYPE_STRUCTURE"], 2)])
    out = {"year": YEAR, "houses": houses, "forts": forts, "bridges": bridges, "water": water, "ditches": ditches,
           "inner": inner, "outer": outer, "springs": springs}
    open_gates(out, lambda x, z: float(g_at(x0 + x, y0 - z)))
    fit_forts(out, lambda x, z: float(g_at(x0 + x, y0 - z)))
    (WEB / "3dlite" / "old1840.json").write_text(json.dumps(out, separators=(",", ":")))
    print(f"{len(houses)} houses ({kept} with their LiDAR roof), {len(forts)} fortification parts, {len(bridges)} bridges,"
          f" {len(water)} water, {len(ditches)} ditches, {len(inner)}+{len(outer)} street polys, {len(springs)} fountains/wells")


if __name__ == "__main__":
    import sys
    if "--gates" in sys.argv or "--fit" in sys.argv:   # re-cut the gates / re-seat the forts of an existing old1840.json
        lm = json.loads((WEB / "3dlite" / "meta.json").read_text())
        gr = np.fromfile(WEB / "3dlite" / "dsm.bin", dtype="<u2").reshape(lm["h"], lm["w"]) * lm["scale"] + lm["base"]
        f = WEB / "3dlite" / "old1840.json"
        out = json.loads(f.read_text())
        at = lambda x, z: float(gr[min(lm["h"] - 1, max(0, int(z / lm["res"]))), min(lm["w"] - 1, max(0, int(x / lm["res"])))])
        if "--gates" in sys.argv:
            open_gates(out, at)
        fit_forts(out, at)
        f.write_text(json.dumps(out, separators=(",", ":")))
    else:
        main()
