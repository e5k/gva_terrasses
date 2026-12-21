"""Shared configuration, paths and coordinate helpers."""
from __future__ import annotations

import json
import pathlib
from dataclasses import dataclass, field

from pyproj import Transformer

ROOT = pathlib.Path(__file__).resolve().parents[1]
RAW = ROOT / "data" / "raw"
WORK = ROOT / "data" / "work"
WEB_DATA = ROOT / "web" / "data"

TO_LV95 = Transformer.from_crs("EPSG:4326", "EPSG:2056", always_xy=True)
TO_WGS = Transformer.from_crs("EPSG:2056", "EPSG:4326", always_xy=True)

# Geneva city centre (Rade, Paquis, Eaux-Vives, Vieille-Ville, Plainpalais) in LV95. The terrace area reaches 200 m
# further west than the 3D scenes' box (2026-12-21: Collège Rousseau / Servette); the 3D scenes keep their own box, so
# their origin (x0, y0) and every hand-placed scene coordinate in web/*.js stay valid
DEFAULT_BBOX = (2498300.0, 1116500.0, 2501500.0, 1119500.0)
SCENE_BBOX = (2498500.0, 1116500.0, 2501500.0, 1119500.0)


@dataclass
class Config:
    bbox: tuple = DEFAULT_BBOX          # terrace area (E1, N1, E2, N2), LV95
    scene_bbox: tuple = SCENE_BBOX      # 3D scenes (web/data/3d, 3dlite): box + 250 m margin
    near_radius: float = 500.0         # m, LiDAR horizon search radius
    far_radius: float = 80000.0        # m, terrain horizon radius (Jura, Saleve, Mont Blanc)
    far_res: float = 60.0              # m, resolution of the far-field DEM
    network_buffer: float = 2000.0     # m around bbox for street graph + transit stops
    spacing: float = 1.5               # m, sample grid inside terrace polygons
    max_pts: int = 16                  # sample points kept per terrace
    eye: float = 1.2                   # m, seated eye height above ground
    az_min: int = 45                   # azimuth range stored (sun never leaves it in Geneva)
    az_max: int = 315
    dsm_dir: str | None = None         # optional local DSM GeoTIFFs (e.g. SITG MNS 2023)
    dtm_dir: str | None = None
    offline: bool = False              # only use files already in data/raw
    skip_transit: bool = False
    dates: list = field(default_factory=list)  # explicit transit dates YYYY-MM-DD

    @property
    def dsm_bounds(self):
        e1, n1, e2, n2 = self.bbox
        r = self.near_radius + 20
        return (e1 - r, n1 - r, e2 + r, n2 + r)

    @property
    def net_bounds(self):
        e1, n1, e2, n2 = self.bbox
        b = self.network_buffer
        return (e1 - b, n1 - b, e2 + b, n2 + b)


def lv95_bounds_to_wgs(b):
    """(E1,N1,E2,N2) -> (west, south, east, north) covering the box."""
    xs = [b[0], b[2], b[0], b[2]]
    ys = [b[1], b[1], b[3], b[3]]
    lon, lat = TO_WGS.transform(xs, ys)
    return (min(lon), min(lat), max(lon), max(lat))


def dump_json(obj, path):
    path = pathlib.Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, separators=(",", ":"))


def load_json(path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def log(*a):
    print("[sunterr]", *a, flush=True)
