# Terrasses au soleil · Genève

**Live: <https://e5k.github.io/gva_terrasses/>**

Find a bar, café or restaurant terrace in Geneva that will still be **in the sun when you get
there**: walking, by bike or by public transport, from where you are, at the time you choose.
Shadows come from the swisstopo LiDAR surface model (0.5 m) plus the mountain horizon, and a
3D view shows the city with live shadows.

The repository ships with the built data for the city centre (`web/data`), so the site runs as
is. Run `build.py` to rebuild it (for another area or a new timetable).

## Quick start

```bash
conda env create -f environment.yml && conda activate sunterr   # or: pip install numpy pandas scipy shapely pyproj rasterio numba pyarrow requests

# 1. see the app with the synthetic test data
cd web && python -m http.server 8000        # open http://localhost:8000

# 2. build real data for the pilot area (city centre, ~3 x 3 km)
cd .. && python build.py                    # downloads ~0.5-1 GB the first time (cached in data/raw)
cd web && python -m http.server 8000
```

Useful options:

| | |
|---|---|
| `--bbox E1 N1 E2 N2` | area in LV95 (default `2498500 1116500 2501500 1119500`) |
| `--dsm-dir PATH` | use your own DSM GeoTIFFs, e.g. SITG *MNS 2023 (0.2 m)* instead of swisstopo swissSURFACE3D |
| `--no-far` | skip the mountain horizon (Jura, Salève, Alps) |
| `--skip-transit` | no GTFS (walk + bike only) |
| `--dates 2027-01-12 2027-01-16 2027-01-17` | timetable days (weekday / Saturday / Sunday) |

## How it works

```
build.py (Python, offline)                                web/ (static, in the browser)
──────────────────────────                                ──────────────────────────────
SITG terrace polygons ─┐                                  sun position every minute (NOAA)
OSM venues + hours ────┼─> terraces + sample points ──┐   sun % per terrace per minute
LiDAR DSM 0.5 m ───────┼─> horizon angle per point ───┼─> horizon.bin ─┐
DTM 2 m, Copernicus ───┘   & azimuth (near + far)     │                ├─> sun left on arrival
OSM streets + DTM ───────> walk/bike graph ───────────┼─> graph.json ──┤   (until shade / closing)
Swiss GTFS ──────────────> connections per day type ──┴─> transit_*.json┘   Dijkstra walk/bike,
                                                                            Connection Scan transit
```

* **Horizon profiles**: for each terrace sample point (eye height 1.2 m) and each azimuth
  45–315°, the elevation angle of the skyline from the LiDAR DSM (≤ 500 m, buildings and trees)
  and from a coarse DEM out to 80 km (Jura, Salève, Mont Blanc, with earth curvature and
  refraction). A point is lit when `sun elevation > horizon(azimuth)`, so any date and minute is
  evaluated instantly in the browser.
* **Travel times**: walking uses Tobler's hiking function on DTM slopes; cycling is 15 km/h on the
  flat, slope-dependent, respects one-ways, and adds 2 min to unlock and park. Public transport is
  an earliest-arrival Connection Scan on the real timetable, with walking access ≤ 15 min,
  footpath transfers, and a 1 min minimum change.
* **Remaining sun** = continuous minutes from arrival during which at least *X %* of the terrace
  is lit (default 50 %), stopping at closing time when OSM `opening_hours` is known.

## Known limitations

* LiDAR flights are leaf-off (March), so summer tree shade is underestimated. Parasols and
  awnings are invisible.
* SITG polygons only cover terraces on City of Geneva public land. Elsewhere, venues tagged
  `outdoor_seating=yes` in OSM get an *estimated* footprint (free space within 8 m).
* Transit uses one representative weekday, Saturday and Sunday from the current timetable, with
  no real-time data and no public holidays.
* Opening hours are evaluated in the browser's time zone (fine when you are in Geneva).

Tests (overwrite `web/data` with synthetic data): `python tests/make_synthetic.py && python build.py --offline --bbox 2500000 1117800 2500600 1118400 --near-radius 200 --far-radius 30000 && node tests/test_engine.mjs`


## Licence

Code and app: © e5k, [CC BY-NC 4.0](LICENSE) (attribution, non-commercial).

Bundled libraries keep their own licences (`web/vendor/`): Leaflet (BSD-2-Clause), SunCalc
(BSD-2-Clause), opening_hours.js (LGPL-3.0, <https://github.com/opening-hours/opening_hours.js>),
three.js (MIT), Astronomy Engine (MIT, `astronomy.min.mjs`, moon and planet positions).

## Data sources and credits

The built data in `web/data` is derived from these sources, which keep their own terms:

| Source | Used for | Terms |
|---|---|---|
| © swisstopo, swissSURFACE3D Raster, swissALTI3D | shadows, 3D model | free use with attribution (swisstopo open government data, <https://www.swisstopo.admin.ch>) |
| © SITG, Ville de Genève: terrasses sur domaine public, cadastre (bâtiments, nature du sol, ponts), plan SITG | terraces, 3D buildings/water/bridges, 2D basemap | SITG open data, attribution (<https://sitg.ge.ch>) |
| © OpenStreetMap contributors | buildings, streets, venues and opening hours | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/): the OSM-derived files in `web/data` (graph.json, terraces.json) are under ODbL |
| opentransportdata.swiss (GTFS) | public transport timetable | opentransportdata.swiss terms of use, attribution |
| Copernicus DEM GLO-30 | mountain horizon | © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA |
| Yale Bright Star Catalogue via [d3-celestial](https://github.com/ofrohn/d3-celestial) | night-sky stars in the 3D view (`web/data/sky/stars.bin`) | BSD-3-Clause, © 2015 Olaf Frohn (see `web/data/sky/LICENSE`) |
| Open-Meteo | cloud cover (chance of sun), wind, temperature and radiation (felt temperature) | [CC BY 4.0](https://open-meteo.com/en/license), free tier for non-commercial use |
