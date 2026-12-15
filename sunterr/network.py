"""Walk + bike street graph from Overpass JSON."""
from __future__ import annotations

import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

from .common import TO_LV95, log

FOOT_NO = {"motorway", "motorway_link", "construction", "proposed", "raceway",
           "bus_guideway", "abandoned", "razed", "escape", "emergency_bay"}
BIKE_NO = {"motorway", "motorway_link", "construction", "proposed", "raceway", "bus_guideway",
           "steps", "footway", "pedestrian", "corridor", "bridleway", "abandoned", "razed",
           "elevator", "platform"}
YES = {"yes", "designated", "permissive", "destination"}

F_FOOT, F_BIKE_FWD, F_BIKE_BACK, F_STEPS = 1, 2, 4, 8


def foot_ok(t):
    hw = t.get("highway")
    if hw in FOOT_NO:
        return False
    if t.get("foot") in ("no", "private", "use_sidepath"):
        return False
    if t.get("access") in ("no", "private") and t.get("foot") not in YES:
        return False
    return True


def bike_dirs(t):
    hw = t.get("highway")
    bic = t.get("bicycle")
    if bic in ("no", "dismount", "use_sidepath", "private"):
        return False, False
    if hw in BIKE_NO and bic not in YES:
        return False, False
    if t.get("access") in ("no", "private") and bic not in YES:
        return False, False
    ow = t.get("oneway", "no")
    if t.get("junction") in ("roundabout", "circular") and ow == "no":
        ow = "yes"
    contra = t.get("oneway:bicycle") == "no" or any(
        "opposite" in str(t.get(k, "")) for k in ("cycleway", "cycleway:left", "cycleway:right", "cycleway:both"))
    if ow in ("yes", "1", "true"):
        return True, contra
    if ow == "-1":
        return contra, True
    return True, True


def build_graph(osm, dtm):
    nodes = {}
    ways = []
    for el in osm["elements"]:
        if el["type"] == "node":
            nodes[el["id"]] = (el["lon"], el["lat"])
        elif el["type"] == "way" and "nodes" in el:
            ways.append(el)
    eu, ev, ef = [], [], []
    for w in ways:
        t = w.get("tags", {})
        if t.get("area") == "yes" and t.get("highway") not in ("pedestrian", "footway"):
            continue
        f = foot_ok(t)
        bf, bb = bike_dirs(t)
        if not (f or bf or bb):
            continue
        flag = (F_FOOT if f else 0) | (F_BIKE_FWD if bf else 0) | (F_BIKE_BACK if bb else 0)
        if t.get("highway") == "steps":
            flag |= F_STEPS
        nd = [n for n in w["nodes"] if n in nodes]
        for a, b in zip(nd[:-1], nd[1:]):
            if a != b:
                eu.append(a)
                ev.append(b)
                ef.append(flag)
    ids = np.unique(np.array(eu + ev, dtype=np.int64))
    idx = {int(i): k for k, i in enumerate(ids)}
    u = np.array([idx[a] for a in eu], np.int64)
    v = np.array([idx[b] for b in ev], np.int64)
    fl = np.array(ef, np.int64)
    lon = np.array([nodes[int(i)][0] for i in ids])
    lat = np.array([nodes[int(i)][1] for i in ids])
    x, y = TO_LV95.transform(lon, lat)
    x, y = np.asarray(x), np.asarray(y)

    # keep the largest connected component (undirected)
    n = len(ids)
    A = coo_matrix((np.ones(len(u)), (u, v)), shape=(n, n))
    _, lab = connected_components(A, directed=False)
    keep = lab == np.bincount(lab).argmax()
    remap = -np.ones(n, np.int64)
    remap[keep] = np.arange(keep.sum())
    m = keep[u] & keep[v]
    u, v, fl = remap[u[m]], remap[v[m]], fl[m]
    lon, lat, x, y = lon[keep], lat[keep], x[keep], y[keep]
    z = dtm.sample(x, y)
    z = np.where(np.isnan(z), np.nanmedian(z) if np.isfinite(z).any() else 0, z)
    length = np.hypot(x[u] - x[v], y[u] - y[v])
    log(f"graph: {len(x)} nodes, {len(u)} edges "
        f"(foot {(fl & F_FOOT > 0).sum()}, bike {((fl & (F_BIKE_FWD | F_BIKE_BACK)) > 0).sum()})")
    return dict(lon=lon, lat=lat, x=x, y=y, z=z, u=u, v=v, length=length, flags=fl)


def foot_csr(g):
    """Undirected foot graph (metres) for scipy dijkstra."""
    m = (g["flags"] & F_FOOT) > 0
    n = len(g["x"])
    from scipy.sparse import csr_matrix
    u, v, w = g["u"][m], g["v"][m], np.maximum(g["length"][m], 0.01)
    return csr_matrix((np.r_[w, w], (np.r_[u, v], np.r_[v, u])), shape=(n, n))


def export_graph(g):
    return {
        "n": int(len(g["x"])),
        "lon": np.round(g["lon"] * 1e6).astype(np.int64).tolist(),
        "lat": np.round(g["lat"] * 1e6).astype(np.int64).tolist(),
        "z": np.round(g["z"] * 10).astype(np.int64).tolist(),        # decimetres
        "u": g["u"].tolist(), "v": g["v"].tolist(),
        "len": np.round(g["length"] * 10).astype(np.int64).tolist(),  # decimetres
        "f": g["flags"].tolist(),
    }
