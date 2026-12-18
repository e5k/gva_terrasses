"""Real trees for the light 3D model: the cantonal tree inventory (SITG SIPV_ICA_ARBRE_ISOLE, "ICA") inside the
3D area, topped up with the LiDAR crowns of web/data/3dlite/trees.json where the inventory has nothing (private
gardens, railway banks...). Writes web/data/3dlite/forest.json, a flat list of 8 numbers per tree, scene metres:

    x, z, ground, height, crown radius, crown base (above ground), trunk radius, kind

kind = shape + 3 * evergreen, shape 0 round (also columnar trees, narrow), 1 cone (conifers), 2 column.
Ground comes from the lite model's 4 m smooth ground (dsm.bin), so trunks stand on what is drawn.
Run: python tools/trees.py   (add --refresh to download the inventory again)"""
import json, math, sys, urllib.parse, urllib.request
from array import array
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
LITE = ROOT / "web/data/3dlite"
META = json.loads((LITE / "meta.json").read_text())
RAW = ROOT / "data/raw/sitg_trees.json"
URL = "https://vector.sitg.ge.ch/arcgis/rest/services/SIPV_ICA_ARBRE_ISOLE/FeatureServer/0/query"
FIELDS = ("NOM_COMPLET,CLASSE,STATUT,SOUCHE,STADE_DEVELOPPEMENT,FORME,HAUTEUR_TOTALE,HAUTEUR_TRONC,"
          "RAYON_COURONNE,DIAMETRE_COURONNE,CIRCONFERENCE_1M,DIAMETRE_1M")
x0, y0, R, W, H = META["x0"], META["y0"], META["res"], META["w"], META["h"]
size = W * R


def fetch():
    if RAW.exists() and "--refresh" not in sys.argv:
        return json.loads(RAW.read_text())
    out, off = [], 0
    while True:
        q = {"where": "1=1", "geometry": f"{x0},{y0 - size},{x0 + size},{y0}", "geometryType": "esriGeometryEnvelope",
             "inSR": 2056, "outSR": 2056, "spatialRel": "esriSpatialRelIntersects", "outFields": FIELDS, "f": "json",
             "resultOffset": off, "resultRecordCount": 4000, "orderByFields": "OBJECTID", "returnGeometry": "true"}
        with urllib.request.urlopen(URL + "?" + urllib.parse.urlencode(q), timeout=180) as r:
            d = json.load(r)
        if "error" in d:
            raise SystemExit(d["error"])
        out += [dict(f["attributes"], E=f["geometry"]["x"], N=f["geometry"]["y"]) for f in d["features"]]
        off += len(d["features"])
        if not d.get("exceededTransferLimit"):
            break
    RAW.parent.mkdir(parents=True, exist_ok=True)
    RAW.write_text(json.dumps(out, separators=(",", ":"), ensure_ascii=False))
    return out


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


# ------------------------------------------------------------------ ground (lite 4 m grid, as view3d groundAt)
Z = array("H"); Z.frombytes((LITE / "dsm.bin").read_bytes())


def ground(x, z):
    hat = lambda c, r: Z[min(H - 1, max(0, r)) * W + min(W - 1, max(0, c))] * META["scale"]
    fx, fz = x / R - 0.5, z / R - 0.5
    c, r = math.floor(fx), math.floor(fz)
    u, v = fx - c, fz - r
    return (hat(c, r) * (1 - u) + hat(c + 1, r) * u) * (1 - v) + (hat(c, r + 1) * (1 - u) + hat(c + 1, r + 1) * u) * v


class Grid:                                             # point lookup within a radius
    def __init__(self, pts, cell=10.0):
        self.cell, self.g = cell, {}
        for i, (x, z) in enumerate(pts):
            self.g.setdefault((int(x // cell), int(z // cell)), []).append(i)
        self.pts = pts

    def near(self, x, z, rad):
        k = int(math.ceil(rad / self.cell)); cx, cz = int(x // self.cell), int(z // self.cell)
        for i in range(cx - k, cx + k + 1):
            for j in range(cz - k, cz + k + 1):
                for n in self.g.get((i, j), ()):
                    px, pz = self.pts[n]
                    d = math.hypot(px - x, pz - z)
                    if d <= rad:
                        yield n, d


def main():
    ica = fetch()
    lid = json.loads((LITE / "trees.json").read_text())                      # [x, z, g, h, r] * n (LiDAR peaks)
    L = [lid[i:i + 5] for i in range(0, len(lid), 5)]
    lg = Grid([(t[0], t[1]) for t in L])
    out, stats = [], {"ica": 0, "skipped": 0, "h_lidar": 0, "h_default": 0, "lidar_kept": 0}
    kept, kept_r = [], []
    for a in ica:
        if a["STATUT"] == "Historique" or a["SOUCHE"] == "Oui" or a["STADE_DEVELOPPEMENT"] == "Mort":
            stats["skipped"] += 1; continue                                   # felled, stumps, dead
        x, z = a["E"] - x0, y0 - a["N"]
        if not (0 <= x < size and 0 <= z < size):
            continue
        r = a["RAYON_COURONNE"] or (a["DIAMETRE_COURONNE"] or 0) / 2 or None
        h = a["HAUTEUR_TOTALE"]
        peaks = list(lg.near(x, z, max(3.0, r or 4.0)))
        if not h or h <= 0:
            if peaks:
                h = max(L[n][3] for n, _ in peaks); stats["h_lidar"] += 1
            else:
                h = {"Jeune": 5.0, "Adulte": 14.0, "Sénéscent": 16.0}.get(a["STADE_DEVELOPPEMENT"], 9.0)
                stats["h_default"] += 1
        h = min(45.0, max(1.5, h))
        if not r:
            r = min(L[n][4] for n, _ in peaks) if peaks else 0.3 * h
        k = kind(a["NOM_COMPLET"], a["CLASSE"])
        shape = k % 3
        r = min(14.0, max(0.5, r))
        if shape == 2:
            r = min(r, max(0.6, 0.16 * h))                                    # columns stay narrow
        tr = (a["CIRCONFERENCE_1M"] or 0) / (2 * math.pi) / 100 or (a["DIAMETRE_1M"] or 0) / 200 or 0.012 * h + 0.05
        tr = min(1.0, max(0.08, tr))
        hb = a["HAUTEUR_TRONC"]
        bushy = a["FORME"] in ("Cépée", "Touffe", "Baliveau")
        if not hb or hb <= 0 or hb >= 0.8 * h:
            hb = (0.08 if shape else (0.15 if bushy else 0.35)) * h
            if shape == 0 and not bushy:
                hb = min(hb, 5.0)
        kept.append((x, z)); kept_r.append(r)
        out += [round(x, 1), round(z, 1), round(ground(x, z), 1), round(h, 1), round(r, 1), round(hb, 1),
                round(tr, 2), k]
        stats["ica"] += 1
    ig = Grid(kept)
    for x, z, g, h, r in L:                    # LiDAR crowns with no inventory tree under them: unknown, round, leafy
        if any(d < max(3.5, kept_r[n] + 0.5 * r) for n, d in ig.near(x, z, 14.0 + 0.5 * r)):   # inside a known crown
            continue
        out += [x, z, round(ground(x, z), 1), h, r, round(min(4.0, 0.3 * h), 1), round(min(0.5, 0.012 * h + 0.05), 2), 0]
        stats["lidar_kept"] += 1
    (LITE / "forest.json").write_text(json.dumps(out, separators=(",", ":")))
    kinds = [out[i + 7] for i in range(0, len(out), 8)]
    print(stats, "kinds:", {k: kinds.count(k) for k in sorted(set(kinds))}, "->", len(out) // 8, "trees",
          f"{(LITE / 'forest.json').stat().st_size / 1e6:.2f} MB")


main()
