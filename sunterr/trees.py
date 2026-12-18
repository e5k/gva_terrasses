"""Trees: the cantonal tree inventory (SITG SIPV_ICA_ARBRE_ISOLE, "ICA") and the deciduous canopy mask.

swissSURFACE3D is flown preferably with little vegetation (late winter / early spring), so the crowns in the DSM
are mostly bare branches that the 2.5D raster turns into solid blocks. In winter, sun through those branches is
real but filtered: build.py computes a second "bare trees" horizon with the deciduous crowns lowered to the ground,
and the app shows sun that only gets through the branches as its own state ("soleil à travers les branches").
"""
from __future__ import annotations

import json
import urllib.parse
import urllib.request

import numpy as np

from .common import RAW, log

URL = "https://vector.sitg.ge.ch/arcgis/rest/services/SIPV_ICA_ARBRE_ISOLE/FeatureServer/0/query"
FIELDS = ("NOM_COMPLET,CLASSE,STATUT,SOUCHE,STADE_DEVELOPPEMENT,FORME,HAUTEUR_TOTALE,HAUTEUR_TRONC,"
          "RAYON_COURONNE,DIAMETRE_COURONNE,CIRCONFERENCE_1M,DIAMETRE_1M")
PATH = RAW / "sitg_trees.json"


def fetch_inventory(bounds, refresh=False):
    """All inventory trees in bounds (E1, N1, E2, N2, LV95): attributes + E, N. Cached in data/raw."""
    if PATH.exists() and not refresh:
        d = json.loads(PATH.read_text())
        if isinstance(d, dict):
            b = d["bounds"]
            if b[0] <= bounds[0] and b[1] <= bounds[1] and b[2] >= bounds[2] and b[3] >= bounds[3]:
                return d["trees"]
    e1, n1, e2, n2 = bounds
    out, off = [], 0
    while True:
        q = {"where": "1=1", "geometry": f"{e1},{n1},{e2},{n2}", "geometryType": "esriGeometryEnvelope",
             "inSR": 2056, "outSR": 2056, "spatialRel": "esriSpatialRelIntersects", "outFields": FIELDS, "f": "json",
             "resultOffset": off, "resultRecordCount": 4000, "orderByFields": "OBJECTID", "returnGeometry": "true"}
        with urllib.request.urlopen(URL + "?" + urllib.parse.urlencode(q), timeout=180) as r:
            d = json.load(r)
        if "error" in d:
            raise RuntimeError(d["error"])
        out += [dict(f["attributes"], E=f["geometry"]["x"], N=f["geometry"]["y"]) for f in d["features"]]
        off += len(d["features"])
        if not d.get("exceededTransferLimit"):
            break
    PATH.parent.mkdir(parents=True, exist_ok=True)
    PATH.write_text(json.dumps({"bounds": list(bounds), "trees": out}, separators=(",", ":"), ensure_ascii=False))
    log(f"sitg trees: {len(out)}")
    return out


def alive(a):
    """Standing trees only: 'Historique' entries are felled trees."""
    return a["STATUT"] != "Historique" and a["SOUCHE"] != "Oui" and a["STADE_DEVELOPPEMENT"] != "Mort"


# ------------------------------------------------------------------ species -> crown shape, evergreen
CONE = {"picea", "abies", "cedrus", "thuja", "chamaecyparis", "sequoiadendron", "sequoia", "metasequoia", "taxodium",
        "larix", "cryptomeria", "tsuga", "pseudotsuga", "araucaria", "cunninghamia", "thujopsis", "juniperus",
        "glyptostrobus", "liquidambar"}
COLUMN = {"cupressus", "calocedrus", "×cupressocyparis", "cupressocyparis"}
EVERGREEN = {"picea", "abies", "cedrus", "thuja", "chamaecyparis", "sequoiadendron", "sequoia", "cryptomeria", "tsuga",
             "pseudotsuga", "araucaria", "cunninghamia", "thujopsis", "juniperus", "pinus", "taxus", "cupressus",
             "calocedrus", "×cupressocyparis", "cupressocyparis", "cephalotaxus", "podocarpus", "torreya",
             "ilex", "buxus", "laurus", "eriobotrya", "ligustrum", "photinia", "trachycarpus", "chamaerops",
             "phillyrea", "arbutus", "cinnamomum", "osmanthus", "pittosporum", "eucalyptus", "olea", "viburnum"}
EVERGREEN_SP = {("quercus", "ilex"), ("magnolia", "grandiflora"), ("prunus", "laurocerasus"), ("prunus", "lusitanica"),
                ("ligustrum", "lucidum"), ("quercus", "suber")}


def kind(name, classe):
    """shape + 3 * evergreen; shape 0 round, 1 cone, 2 column."""
    w = (name or "").replace("'", " ").replace('"', " ").lower().split()
    genus, sp = (w + ["", ""])[:2]
    fastig = any(t.startswith(("fastig", "columnar", "pyramidal", "italica", "stricta")) for t in w)
    ever = genus in EVERGREEN or (genus, sp) in EVERGREEN_SP
    if genus == "pinus":
        shape = 0                                        # Geneva pines: round, high crowns
    elif fastig or genus in COLUMN:
        shape = 2
    elif genus in CONE:
        shape = 1
    elif genus == "taxus":
        shape = 0
    elif classe == "Conifères":
        shape, ever = 1, True
    else:
        shape = 0
    return shape + 3 * ever


def crown_radius(a):
    return a["RAYON_COURONNE"] or (a["DIAMETRE_COURONNE"] or 0) / 2 or None


# ------------------------------------------------------------------ deciduous canopy on the DSM grid
def deciduous_canopy(dsm, dtm, solid, inv):
    """Boolean mask on dsm.a: cells of deciduous tree crowns. Raised cells (> 2 m above the DTM) outside
    building outlines (+1 m) that are rough like a crown, or inside an inventory broadleaf's crown; minus
    the crowns of inventory evergreens. Trees only the LiDAR knows (private gardens) count as deciduous."""
    from rasterio.features import rasterize
    from rasterio.transform import from_origin
    from scipy import ndimage
    import shapely

    H, W = dsm.a.shape
    cols = np.floor((dsm.x0 + (np.arange(W) + 0.5) * dsm.res - dtm.x0) / dtm.res).astype(int)
    rows = np.floor((dtm.y0 - (dsm.y0 - (np.arange(H) + 0.5) * dsm.res)) / dtm.res).astype(int)
    okc, okr = (cols >= 0) & (cols < dtm.a.shape[1]), (rows >= 0) & (rows < dtm.a.shape[0])
    g = np.full((H, W), np.nan, np.float32)
    g[np.ix_(okr, okc)] = dtm.a[np.ix_(rows[okr], cols[okc])]
    raised = np.nan_to_num(dsm.a - g, nan=0.0) > 2.0
    tf = from_origin(dsm.x0, dsm.y0, dsm.res, dsm.res)
    bld = rasterize([(solid.buffer(1.0), 1)], out_shape=(H, W), transform=tf, fill=0, dtype="uint8") == 1
    z = np.nan_to_num(dsm.a, nan=0.0)
    rough = (ndimage.maximum_filter(z, 3) - ndimage.minimum_filter(z, 3)) >= 0.35
    rough = ndimage.binary_closing(rough, np.ones((3, 3), bool))
    dec, ever = [], []
    for a in inv:
        if not alive(a):
            continue
        r = min(14.0, max(1.0, crown_radius(a) or 3.0))
        (ever if kind(a["NOM_COMPLET"], a["CLASSE"]) >= 3 else dec).append(shapely.Point(a["E"], a["N"]).buffer(r, 8))
    in_dec = rasterize([(p, 1) for p in dec], out_shape=(H, W), transform=tf, fill=0, dtype="uint8") == 1 if dec else np.zeros((H, W), bool)
    in_ever = rasterize([(p, 1) for p in ever], out_shape=(H, W), transform=tf, fill=0, dtype="uint8") == 1 if ever else np.zeros((H, W), bool)
    mask = raised & ~bld & (rough | in_dec) & ~in_ever
    log(f"   deciduous canopy: {mask.sum() * dsm.res ** 2 / 1e4:.0f} ha ({len(dec)} inventory broadleaves, "
        f"{len(ever)} evergreens kept)")
    return mask, g
