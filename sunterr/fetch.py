"""Download raw inputs into data/raw (each step is cached: delete a file to refetch).

Sources
- DSM : swisstopo swissSURFACE3D Raster 0.5 m (STAC API)  -- or local GeoTIFFs via --dsm-dir
        (e.g. SITG "MNS 2023, pixel 0.2 m", which is more recent)
- DTM : swisstopo swissALTI3D 2 m (STAC API)              -- or --dtm-dir
- Far : Copernicus GLO-30 DEM tiles (AWS open data), for Jura / Saleve / Alps horizon
- Terraces : Ville de Geneve "Terrasses sur domaine public" (SITG ArcGIS REST)
- OSM : venues, street network, buildings (Overpass API)
- GTFS: Swiss national timetable (opentransportdata.swiss, CKAN)
"""
from __future__ import annotations

import datetime as dt
import json
import re
import time

import requests

from .common import RAW, Config, lv95_bounds_to_wgs, log

UA = {"User-Agent": "geneva-sunny-terraces/0.1 (prototype; contact: you@example.org)"}

STAC = "https://data.geo.admin.ch/api/stac/v0.9/collections/{c}/items"
COP = ("https://copernicus-dem-30m.s3.amazonaws.com/"
       "Copernicus_DSM_COG_10_{lat}_00_{lon}_00_DEM/Copernicus_DSM_COG_10_{lat}_00_{lon}_00_DEM.tif")
SITG_TERR = "https://vector.sitg.ge.ch/arcgis/rest/services/VDG_TERRASSE_RESTO/MapServer"
SITG_VEC = "https://vector.sitg.ge.ch/arcgis/rest/services"
# cadastral survey (MO) for the 3D scene: water surfaces and bridge decks
SITG_COVER = {
    "water": ("CAD_NATURE_SOL", "TYPE='eau' AND GENRE<>'cours d''eau enterré'"),
    "bridge": ("CAD_OBJETDIVERS_POLY", "CODE_OBJET='pont, passerelle'"),
    "building": ("CAD_BATIMENT_HORSOL", "COMMUNE IN (%s)"),     # cadastral above-ground buildings (OSM is ~1-3 m off)
}
# SITG's spatial index sometimes fails (ORA-29902); attribute-only queries still work, so fall back to
# the communes around the scene and clip locally
SITG_COMMUNES = ["Genève-Cité", "Genève-Eaux-Vives", "Genève-Petit-Saconnex", "Genève-Plainpalais", "Carouge",
                 "Lancy", "Cologny", "Chêne-Bougeries", "Grand-Saconnex", "Pregny-Chambésy", "Vernier", "Onex"]
OVERPASS = ["https://overpass-api.de/api/interpreter",
            "https://overpass.kumi.systems/api/interpreter",
            "https://overpass.private.coffee/api/interpreter"]
CKAN = "https://data.opentransportdata.swiss/api/3/action/package_show"
# the CKAN API answers 403 to scripts (Dec 2026); the dataset HTML page lists the same zips
GTFS_PAGE = "https://data.opentransportdata.swiss/en/dataset/{pid}"


def _get(url, params=None, timeout=180, retries=3, method="GET", data=None, stream=False):
    last = None
    for i in range(retries):
        try:
            r = requests.request(method, url, params=params, data=data, headers=UA,
                                 timeout=timeout, stream=stream)
            if r.status_code == 429 or r.status_code >= 500:
                raise requests.HTTPError(f"{r.status_code} for {r.url}")
            r.raise_for_status()
            return r
        except Exception as e:  # noqa: BLE001
            last = e
            wait = 5 * (i + 1)
            log(f"  retry {i + 1}/{retries} in {wait}s: {e}")
            time.sleep(wait)
    raise RuntimeError(f"failed: {url}: {last}")


def download(url, path):
    if path.exists() and path.stat().st_size > 0:
        return path
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".part")
    log(f"  downloading {url}")
    with _get(url, stream=True, timeout=600) as r:
        with open(tmp, "wb") as f:
            for chunk in r.iter_content(1 << 20):
                f.write(chunk)
    tmp.rename(path)
    return path


def _need(path, cfg: Config):
    if path.exists():
        return False
    if cfg.offline:
        raise FileNotFoundError(f"offline mode and missing {path}")
    return True


# --------------------------------------------------------------------------- rasters
def stac_tiles(collection, bbox_wgs, res_tag):
    """Newest GeoTIFF per 1 km tile of a swisstopo STAC collection."""
    url = STAC.format(c=collection)
    params = {"bbox": ",".join(f"{v:.6f}" for v in bbox_wgs), "limit": 100}
    best = {}
    while url:
        js = _get(url, params).json()
        params = None
        for it in js.get("features", []):
            m = re.search(r"_(\d{4})_(\d{4}-\d{4})$", it["id"])
            if not m:
                continue
            year, tile = int(m.group(1)), m.group(2)
            for a in it.get("assets", {}).values():
                href = a.get("href", "")
                name = href.rsplit("/", 1)[-1]
                if name.endswith(".tif") and f"_{res_tag}_2056" in name:
                    if tile not in best or year > best[tile][0]:
                        best[tile] = (year, href)
        url = next((l["href"] for l in js.get("links", []) if l.get("rel") == "next"), None)
    return [h for _, h in sorted(best.values())]


def fetch_swisstopo(cfg: Config, kind):
    """kind: 'dsm' (swissSURFACE3D raster 0.5 m) or 'dtm' (swissALTI3D 2 m)."""
    folder = RAW / kind
    if (kind == "dsm" and cfg.dsm_dir) or (kind == "dtm" and cfg.dtm_dir):
        return
    coll, res = {"dsm": ("ch.swisstopo.swisssurface3d-raster", "0.5"),
                 "dtm": ("ch.swisstopo.swissalti3d", "2")}[kind]
    bounds = cfg.dsm_bounds if kind == "dsm" else cfg.net_bounds
    if cfg.offline:
        if not any(folder.glob("*.tif")):
            raise FileNotFoundError(f"offline mode and no tiles in {folder}")
        return
    hrefs = stac_tiles(coll, lv95_bounds_to_wgs(bounds), res)
    log(f"{kind}: {len(hrefs)} tiles from {coll}")
    for h in hrefs:
        download(h, folder / h.rsplit("/", 1)[-1])


def fetch_far(cfg: Config):
    folder = RAW / "far"
    e1, n1, e2, n2 = cfg.bbox
    r = cfg.far_radius
    w, s, e, n = lv95_bounds_to_wgs((e1 - r, n1 - r, e2 + r, n2 + r))
    if cfg.offline:
        if not any(folder.glob("*.tif")):
            raise FileNotFoundError(f"offline mode and no tiles in {folder}")
        return
    import math
    for la in range(math.floor(s), math.floor(n) + 1):
        for lo in range(math.floor(w), math.floor(e) + 1):
            lat = f"N{la:02d}" if la >= 0 else f"S{-la:02d}"
            lon = f"E{lo:03d}" if lo >= 0 else f"W{-lo:03d}"
            url = COP.format(lat=lat, lon=lon)
            try:
                download(url, folder / url.rsplit("/", 1)[-1])
            except RuntimeError as ex:
                log(f"  far tile missing ({ex}); horizon will ignore it")


# --------------------------------------------------------------------------- terraces
def fetch_terraces(cfg: Config):
    path = RAW / "sitg_terraces.json"
    if not _need(path, cfg):
        return path
    e1, n1, e2, n2 = cfg.bbox
    meta = _get(SITG_TERR, {"f": "json"}).json()
    feats = []
    for lyr in meta.get("layers", []):
        if lyr.get("subLayerIds"):
            continue
        info = _get(f"{SITG_TERR}/{lyr['id']}", {"f": "json"}).json()
        gtype = info.get("geometryType")
        # Dec 2026: the live service is ONE point layer (one point per terrace piece, with
        # LARGEUR/LONGUEUR/SURFACE in m and OBJET/DEBUT/FIN for the season); polygons kept for
        # older/other services and the synthetic tests.
        if gtype not in ("esriGeometryPolygon", "esriGeometryPoint"):
            continue
        off, paged = 0, True
        while True:
            q = {"where": "1=1", "outFields": "*", "returnGeometry": "true", "f": "json",
                 "geometry": f"{e1},{n1},{e2},{n2}", "geometryType": "esriGeometryEnvelope",
                 "inSR": 2056, "outSR": 2056, "spatialRel": "esriSpatialRelIntersects"}
            if paged:
                q.update(resultOffset=off, resultRecordCount=1000)
            js = _get(f"{SITG_TERR}/{lyr['id']}/query", q).json()
            if "error" in js:
                if paged:
                    paged = False
                    continue
                raise RuntimeError(js["error"])
            fs = js.get("features", [])
            for f in fs:
                g = f.get("geometry") or {}
                if g.get("rings"):
                    feats.append({"layer": lyr["name"], "attributes": f.get("attributes", {}),
                                  "rings": g["rings"]})
                elif g.get("x") is not None and g.get("y") is not None:
                    feats.append({"layer": lyr["name"], "attributes": f.get("attributes", {}),
                                  "point": [g["x"], g["y"]]})
            if not (paged and js.get("exceededTransferLimit") and fs) or off > 200000:
                break
            off += len(fs)
        log(f"terraces: layer '{lyr['name']}' -> {sum(1 for x in feats if x['layer'] == lyr['name'])}")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(feats, ensure_ascii=False))
    return path


# --------------------------------------------------------------------------- OSM
def _overpass(query, path, cfg):
    if not _need(path, cfg):
        return path
    last = None
    for ep in OVERPASS:
        try:
            r = _get(ep, method="POST", data={"data": query}, timeout=300)
            # mirrors answer HTTP 200 with an HTML error page when their database is down
            try:
                js = r.json()
            except ValueError:
                raise RuntimeError(f"{ep}: not JSON ({r.text[:120]!r})")
            if js.get("remark") and not js.get("elements"):
                raise RuntimeError(f"{ep}: {js['remark'][:200]}")
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(r.content)
            return path
        except RuntimeError as e:
            last = e
    raise RuntimeError(f"overpass failed: {last}")


def fetch_osm(cfg: Config):
    w, s, e, n = lv95_bounds_to_wgs(cfg.net_bounds)
    bb = f"{s:.6f},{w:.6f},{n:.6f},{e:.6f}"
    w2, s2, e2, n2 = lv95_bounds_to_wgs(cfg.dsm_bounds)
    bb2 = f"{s2:.6f},{w2:.6f},{n2:.6f},{e2:.6f}"
    _overpass(f'[out:json][timeout:180];nwr["amenity"~"^(bar|cafe|restaurant|pub|biergarten|ice_cream)$"]({bb2});out center tags;',
              RAW / "osm_venues.json", cfg)
    _overpass(f'[out:json][timeout:300];way["highway"]({bb});(._;>;);out body qt;',
              RAW / "osm_highways.json", cfg)
    _overpass(f'[out:json][timeout:300];way["building"]({bb2});out geom qt;',
              RAW / "osm_buildings.json", cfg)


# --------------------------------------------------------------------------- GTFS
def timetable_year(d: dt.date):
    """Swiss timetable year Y runs from mid-December Y-1 to mid-December Y."""
    return d.year + 1 if (d.month == 12 and d.day >= 13) else d.year


def _gtfs_from_page(pid):
    """Newest gtfs_fpYYYY_YYYYMMDD.zip linked from the dataset's HTML page."""
    try:
        html = _get(GTFS_PAGE.format(pid=pid), retries=1).text
    except Exception as e:  # noqa: BLE001
        log(f"  gtfs page {pid} not available: {e}")
        return None
    links = set(re.findall(r'href="(https://[^"]+/download/gtfs_fp\d{4}_(\d{8})\.zip)"', html))
    return max(links, key=lambda t: t[1])[0] if links else None


def fetch_gtfs(cfg: Config, ref_date: dt.date):
    path = RAW / "gtfs.zip"
    if not _need(path, cfg):
        return path
    y = timetable_year(ref_date)
    for pid in (f"timetable-{y}-gtfs2020", f"timetable-{y - 1}-gtfs2020"):
        try:
            res = _get(CKAN, {"id": pid}).json()["result"]["resources"]
        except Exception as e:  # noqa: BLE001
            log(f"  gtfs dataset {pid} not available: {e}")
            continue
        zips = [r for r in res if str(r.get("url", "")).lower().endswith(".zip")]
        zips.sort(key=lambda r: r.get("created") or r.get("last_modified") or "")
        if zips:
            log(f"gtfs: {pid} / {zips[-1]['url'].rsplit('/', 1)[-1]}")
            return download(zips[-1]["url"], path)
    for pid in (f"timetable-{y}-gtfs2020", f"timetable-{y - 1}-gtfs2020"):
        url = _gtfs_from_page(pid)
        if url:
            log(f"gtfs: {pid} / {url.rsplit('/', 1)[-1]} (from dataset page)")
            return download(url, path)
    raise RuntimeError("no GTFS found on opentransportdata.swiss")


def _sitg_polys(service, where, bbox, spatial=True):
    e1, n1, e2, n2 = bbox
    rings, off = [], 0
    while True:
        q = {"where": where, "outFields": "OBJECTID", "returnGeometry": "true", "f": "json", "outSR": 2056,
             "resultOffset": off, "resultRecordCount": 2000, "orderByFields": "OBJECTID"}
        if spatial:
            q.update(geometry=f"{e1},{n1},{e2},{n2}", geometryType="esriGeometryEnvelope", inSR=2056,
                     spatialRel="esriSpatialRelIntersects")
        js = _get(f"{SITG_VEC}/{service}/MapServer/0/query", q).json()
        if "error" in js:
            if spatial and "COMMUNE" in where:
                log(f"{service}: spatial query failed, falling back to communes")
                return _sitg_polys(service, where, bbox, spatial=False)
            raise RuntimeError(f"{service}: {js['error']}")
        fs = [f["geometry"]["rings"] for f in js.get("features", []) if (f.get("geometry") or {}).get("rings")]
        n = len(js.get("features", []))
        if not spatial:   # clip locally
            fs = [rr for rr in fs if any(e1 <= x <= e2 and n1 <= y <= n2 for r in rr for x, y in r)]
        rings += fs
        off += n
        if not (js.get("exceededTransferLimit") and n):
            return rings


def fetch_cover(cfg: Config, margin=300.0):
    """SITG cadastral water surfaces (lake, Rhône, Arve), bridge decks and building outlines around the 3D scene."""
    path = RAW / "sitg_cover.json"
    if path.exists() and set(SITG_COVER) <= set(json.loads(path.read_text())):
        return path
    if cfg.offline and not path.exists():
        raise FileNotFoundError(f"offline mode and missing {path}")
    e1, n1, e2, n2 = cfg.bbox
    box = (e1 - margin, n1 - margin, e2 + margin, n2 + margin)
    old = json.loads(path.read_text()) if path.exists() else {}
    communes = ",".join("'" + c.replace("'", "''") + "'" for c in SITG_COMMUNES)
    out = {k: old[k] if old.get(k) else _sitg_polys(svc, where.replace("%s", communes), box)
           for k, (svc, where) in SITG_COVER.items()}
    log("sitg cover: " + ", ".join(f"{len(v)} {k}" for k, v in out.items()))
    path.write_text(json.dumps(out))
    return path
