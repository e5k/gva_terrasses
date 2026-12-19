"""Constellation figures and French names for the night sky (web/data/sky/constellations.json).

Source: d3-celestial data/constellations.lines.json + constellations.json (BSD-3, Olaf Frohn), the same
repository the star catalogue comes from. Output: {"lines": [[ra, dec, ra, dec, ...], ...] polylines in degrees
(J2000), "names": [[ra, dec, "ORION"], ...] at each constellation's label point}.
Usage: python tools/constellations.py LINES_JSON NAMES_JSON
"""
import json
import sys

lines_src, names_src = sys.argv[1], sys.argv[2]
L = json.load(open(lines_src))
N = json.load(open(names_src))
r = lambda v: round(v, 3)
lines = []
for f in L["features"]:
    for path in f["geometry"]["coordinates"]:
        lines.append([r(c) for lon, lat in path for c in (lon % 360, lat)])
names = []
for f in N["features"]:
    p = f["properties"]
    lon, lat = f["geometry"]["coordinates"]
    names.append([r(lon % 360), r(lat), (p.get("fr") or p["name"]).replace("\u2005", " "), int(p.get("rank", 3))])
json.dump({"lines": lines, "names": names}, open("web/data/sky/constellations.json", "w"), ensure_ascii=False, separators=(",", ":"))
print(len(lines), "polylines,", len(names), "names")
