"""Official street axes (SITG GMO_GRAPHE_VOIES_OFFICIELLES) clipped to the 3D model, for the street-name signs of the
street shooter (web/shooter.js). Writes web/data/3dlite/streets.json: [[name, [x, z, x, z, ...]], ...] in scene metres
(x = E - x0, z = y0 - N). Run: python tools/streets.py"""
import json, urllib.parse, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
META = json.loads((ROOT / "web/data/3dlite/meta.json").read_text())
URL = "https://vector.sitg.ge.ch/arcgis/rest/services/GMO_GRAPHE_VOIES_OFFICIELLES/FeatureServer/0/query"
x0, y0, size = META["x0"], META["y0"], META["w"] * META["res"]
bbox = f"{x0},{y0 - size},{x0 + size},{y0}"


def page(offset):
    q = {"where": "1=1", "geometry": bbox, "geometryType": "esriGeometryEnvelope", "inSR": 2056, "outSR": 2056,
         "spatialRel": "esriSpatialRelIntersects", "outFields": "VOIE", "f": "json", "resultOffset": offset,
         "resultRecordCount": 2000, "returnGeometry": "true"}
    with urllib.request.urlopen(URL + "?" + urllib.parse.urlencode(q), timeout=120) as r:
        return json.load(r)


out, off = [], 0
while True:
    d = page(off)
    if "error" in d:
        raise SystemExit(d["error"])
    for f in d["features"]:
        name = (f["attributes"].get("VOIE") or "").strip()
        if not name:
            continue
        for path in f["geometry"].get("paths", []):
            pts = [round(v, 1) for e, n in path for v in (e - x0, y0 - n)]
            if len(pts) >= 4:
                out.append([name, pts])
    if not d.get("exceededTransferLimit"):
        break
    off += len(d["features"])
(ROOT / "web/data/3dlite/streets.json").write_text(json.dumps(out, separators=(",", ":"), ensure_ascii=False))
print(len(out), "pieces,", len({n for n, _ in out}), "streets")
