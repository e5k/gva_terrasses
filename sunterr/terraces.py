"""Assemble terraces: SITG polygons (exact footprint) + OSM venues (name, type, hours)."""
from __future__ import annotations

import math

import numpy as np
import shapely
import shapely.affinity
from shapely.geometry import LinearRing, MultiPolygon, Point, Polygon
from shapely.ops import unary_union
from scipy.spatial import cKDTree

from .common import TO_LV95, log

KINDS = {"bar": "bar", "pub": "bar", "biergarten": "bar", "cafe": "cafe",
         "ice_cream": "cafe", "restaurant": "restaurant"}
NAME_KEYS = ("nom_cafe", "enseigne", "nom_etab", "etablissement", "nom", "name", "raison")


def _season(attrs):
    """(start, end) as MMDD ints for summer-only pieces, None for year-round.

    SITG OBJET is e.g. "terrasse à l'année", "terrasse d'été sur chaussée"; for summer pieces
    DEBUT/FIN are the season ("01.03" / "31.10"); for year-round ones DEBUT is the permit start.
    """
    obj = str(attrs.get("OBJET") or "").lower()
    if "été" not in obj and "ete" not in obj and "hiver" not in obj:
        return None
    d, f = attrs.get("DEBUT"), attrs.get("FIN")
    try:
        dd, dm = map(int, str(d).split("."))
        fd, fm = map(int, str(f).split("."))
        return (dm * 100 + dd, fm * 100 + fd)
    except ValueError:
        return (301, 1031) if "hiver" not in obj else (1101, 228)


def _title(name):
    # SITG permit names read "CAFE <ENSEIGNE>" whatever the business; "CAFE ?" = unknown
    if name:
        n = name.strip()
        if n.upper().startswith("CAFE ") and len(n) > 5:
            n = n[5:].strip()
        name = None if n in ("?", "") else n
    if name and name.isupper():
        return " ".join(w.capitalize() if len(w) > 2 else w.lower() for w in name.split())
    return name


def point_footprint(x, y, attrs, buildings, default=3.0):
    """Rectangle LONGUEUR x LARGEUR centred on the SITG point, long side parallel to the nearest
    building facade, minus buildings. Falls back to a square of SURFACE, then to free space
    within `default` m."""
    polys, btree = buildings
    p = Point(x, y)
    L, W, S = (float(attrs.get(k) or 0) for k in ("LONGUEUR", "LARGEUR", "SURFACE"))
    if not (L > 0 and W > 0):
        L = W = math.sqrt(S) if S > 0 else 0
    ang = 0.0
    j = btree.nearest(p) if len(polys) else None
    if j is not None and polys[int(j)].distance(p) < 15:
        ring = polys[int(j)].exterior
        q = ring.interpolate(ring.project(p))
        e = ring.interpolate(ring.project(p) + 0.5)
        b = ring.interpolate(max(ring.project(p) - 0.5, 0))
        ang = math.atan2(e.y - b.y, e.x - b.x)
    if L > 0:
        g = shapely.box(-L / 2, -W / 2, L / 2, W / 2)
        g = shapely.affinity.rotate(g, ang, origin=(0, 0), use_radians=True)
        g = shapely.affinity.translate(g, x, y)
        approx = False
    else:
        g = p.buffer(default)
        approx = True
    near = [polys[k] for k in btree.query(g)] if len(polys) else []
    if near:
        g = g.difference(unary_union(near))
    if g.is_empty or g.area < 0.3:
        g = p.buffer(0.75)   # point inside a building edge: keep a small disc
    return g, approx


def rings_to_geom(rings):
    """Esri JSON rings (outer = clockwise) -> shapely (Multi)Polygon."""
    outers, holes = [], []
    for r in rings:
        if len(r) < 4:
            continue
        (holes if LinearRing(r).is_ccw else outers).append(r)
    polys = []
    for o in outers:
        p = Polygon(o)
        hs = [h for h in holes if p.contains(Point(h[0]))]
        polys.append(Polygon(o, hs))
    if not polys:  # orientation unreliable: treat every ring as outer
        polys = [Polygon(r) for r in rings if len(r) >= 4]
    g = unary_union([p.buffer(0) for p in polys])
    return g


def _guess_name(attrs):
    for k, v in attrs.items():
        kl = k.lower()
        if isinstance(v, str) and v.strip() and any(n in kl for n in NAME_KEYS):
            return v.strip()
    return None


_STOP = {"cafe", "café", "restaurant", "bar", "le", "la", "les", "l", "du", "de", "des", "chez", "the", "et", "&", "brasserie", "tea", "room"}


def _norm(name):
    import unicodedata
    n = unicodedata.normalize("NFKD", str(name)).encode("ascii", "ignore").decode().lower()
    return " ".join("".join(ch if ch.isalnum() else " " for ch in n).split())


def _tokens(name):
    return {w for w in _norm(name).split() if w not in _STOP and len(w) > 1}


def _match_venue(tree, venues, c, name, dist, near=12.0):
    """OSM venue for a SITG piece: one whose name shares a word with NOM_CAFE within `dist`,
    else the nearest one within `near` m (the permit point sits in front of the door)."""
    idx = tree.query_ball_point([c.x, c.y], dist)
    if not idx:
        return None
    tk = _tokens(name) if name else set()
    def same(vn):
        vt = _tokens(vn or "")
        if tk & vt:
            return True
        a, b = "".join(sorted(tk, key=_norm(name).find)), "".join(sorted(vt, key=_norm(vn or "").find))
        return len(a) >= 4 and len(b) >= 4 and (a in b or b in a)     # "TERRAROSSA" = "Terra Rossa"
    named = [j for j in idx if tk and same(venues[j].get("name"))]
    if tk and not named:
        return None          # the permit names another business than the OSM venues around
    pick = named or idx
    j = min(pick, key=lambda j: (venues[j]["x"] - c.x) ** 2 + (venues[j]["y"] - c.y) ** 2)
    if not named and (venues[j]["x"] - c.x) ** 2 + (venues[j]["y"] - c.y) ** 2 > near ** 2:
        return None
    return int(j)


def _clean_attrs(attrs):
    out = {}
    for k, v in attrs.items():
        if v is None or k.lower() in ("objectid", "shape", "shape_area", "shape_length", "shape.starea()",
                                      "shape.stlength()", "globalid"):
            continue
        if isinstance(v, str) and len(v) > 120:
            continue
        out[k] = v
    return out


def osm_venues(osm):
    rows = []
    for el in osm["elements"]:
        t = el.get("tags", {})
        if "lat" in el:
            lon, lat = el["lon"], el["lat"]
        elif "center" in el:
            lon, lat = el["center"]["lon"], el["center"]["lat"]
        else:
            continue
        x, y = TO_LV95.transform(lon, lat)
        rows.append(dict(osm=f"{el['type'][0]}{el['id']}", x=x, y=y, name=t.get("name"),
                         kind=KINDS.get(t.get("amenity"), "other"), hours=t.get("opening_hours"),
                         outdoor=t.get("outdoor_seating"), web=t.get("website") or t.get("contact:website")))
    return rows


def building_union(osm_b):
    polys = []
    for el in osm_b["elements"]:
        g = el.get("geometry")
        if el["type"] != "way" or not g or len(g) < 4:
            continue
        lon = [p["lon"] for p in g]
        lat = [p["lat"] for p in g]
        x, y = TO_LV95.transform(lon, lat)
        p = Polygon(list(zip(x, y)))
        if p.is_valid and p.area > 4:
            polys.append(p)
    log(f"buildings: {len(polys)} footprints")
    tree = shapely.STRtree(polys)
    return polys, tree


def assemble(sitg_feats, venues, bbox, buildings, match_dist=30.0):
    e1, n1, e2, n2 = bbox
    area = shapely.box(e1, n1, e2, n2)
    vx = np.array([v["x"] for v in venues]) if venues else np.zeros(0)
    vy = np.array([v["y"] for v in venues]) if venues else np.zeros(0)
    tree = cKDTree(np.c_[vx, vy]) if venues else None

    groups = {}   # key -> dict
    for f in sitg_feats:
        attrs = f.get("attributes", {})
        if "rings" in f:
            g = rings_to_geom(f["rings"])
        else:
            if str(attrs.get("OBJET") or "").startswith("banc"):
                continue
            g, _ = point_footprint(*f["point"], attrs, buildings)
        if g.is_empty or not g.intersects(area):
            continue
        c = g.representative_point()
        season = _season(attrs)
        # one terrace per café: SITG pieces are grouped by the permit holder's name (NOM_CAFE),
        # never by "nearest OSM venue" (that merged neighbours: Ottolenghi's year-round terrace
        # ended up under SACHI). The OSM venue only lends name / type / hours / website.
        nm = _guess_name(attrs)
        no = attrs.get("NO_TERRASSE")
        if nm:   # same name more than 80 m away = another branch of a chain
            k = 0
            while ("name", _norm(nm), k) in groups and min(
                    q.distance(c) for q in groups[("name", _norm(nm), k)]["geoms"] + groups[("name", _norm(nm), k)]["summer"]) > 80:
                k += 1
            key = ("name", _norm(nm), k)
        else:
            key = ("no", no) if no else ("sitg", id(f))
        vi = _match_venue(tree, venues, c, nm, match_dist) if tree is not None else None
        grp = groups.setdefault(key, {"geoms": [], "summer": [], "seasons": set(), "layers": set(), "attrs": []})
        if season is None:
            grp["geoms"].append(g)
        else:
            grp["summer"].append(g)
            grp["seasons"].add(season)
        grp["layers"].add(attrs.get("OBJET") or f["layer"])
        grp["attrs"].append(_clean_attrs(f["attributes"]))
        grp.setdefault("venues", []).append(vi)
        grp.setdefault("name", _guess_name(f["attributes"]))

    out = []
    used = set()
    for key, grp in groups.items():
        vs = [v for v in grp["venues"] if v is not None]
        grp["venue"] = max(set(vs), key=vs.count) if vs else None
        year = unary_union(grp["geoms"]) if grp["geoms"] else Polygon()
        summer = unary_union(grp["summer"]).difference(year) if grp["summer"] else Polygon()
        g = unary_union([year, summer])
        v = venues[grp["venue"]] if grp["venue"] is not None else None
        if v is not None:
            used.add(grp["venue"])
        ss = sorted(grp["seasons"])
        season = [ss[0][0], ss[-1][1]] if ss and not summer.is_empty else None
        out.append(dict(geom=g, year=year, summer=summer, season=season, footprint="sitg",
                        name=(v or {}).get("name") or _title(grp["name"]) or "Terrasse",
                        kind=(v or {}).get("kind", "other"), hours=(v or {}).get("hours"),
                        osm=(v or {}).get("osm"), web=(v or {}).get("web"),
                        layers=sorted(grp["layers"]), sitg=grp["attrs"][:3]))
    n_sitg = len(out)

    # OSM venues with outdoor seating but no SITG polygon: approximate footprint = free space
    # within 8 m of the venue point (sidewalk / square in front of the building)
    polys, btree = buildings
    for i, v in enumerate(venues):
        if i in used or v.get("outdoor") not in ("yes", "summer", "seasonal"):
            continue
        p = Point(v["x"], v["y"])
        if not area.contains(p):
            continue
        disk = p.buffer(8.0)
        near = [polys[j] for j in btree.query(disk)]
        free = disk.difference(unary_union(near)) if near else disk
        if free.is_empty or free.area < 3:
            continue
        if isinstance(free, MultiPolygon):  # keep the piece closest to the venue
            free = min(free.geoms, key=lambda q: q.distance(p))
        out.append(dict(geom=free, year=free, summer=Polygon(), season=None, footprint="approx", name=v.get("name") or "Terrasse",
                        kind=v["kind"], hours=v.get("hours"), osm=v["osm"], web=v.get("web"),
                        layers=[], sitg=[]))
    log(f"terraces: {n_sitg} from SITG, {len(out) - n_sitg} approximated from OSM outdoor_seating")
    return out
