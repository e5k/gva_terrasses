# Notes for Claude Code

Prototype web app: find sunny café/bar/restaurant terraces in Geneva, reachable by walking,
cycling or public transport, ranked by sun remaining on arrival. See README.md for usage.

## Layout
- `build.py`: orchestrates the pipeline. `sunterr/`: fetch, rasters, network, terraces,
  horizon (numba), transit (GTFS → connections).
- `web/`: static app. `engine.js` has the sun, Dijkstra and CSA logic (no DOM, tested in Node);
  `app.js` is the UI (Leaflet); `vendor/` holds Leaflet 1.9.4, suncalc and opening_hours 3.16.
- `tests/make_synthetic.py` writes fake inputs in the real formats into `data/raw`.
  `tests/test_engine.mjs` checks the browser engine (solar position vs pvlib, DST, sun table,
  routing, CSA journeys).

## Status
Whole chain verified end to end on **synthetic data only**. The build machine could not reach
the real data hosts, so these assumptions about the real sources are UNVERIFIED and are the
first things to check when running `python build.py` against the real sources:

1. **swisstopo STAC** (`fetch.stac_tiles`): item ids matching `_(YYYY)_(XXXX-YYYY)$`, and asset
   file names containing `_0.5_2056` (swissSURFACE3D raster) or `_2_2056` (swissALTI3D).
   Collections: `ch.swisstopo.swisssurface3d-raster`, `ch.swisstopo.swissalti3d`.
2. **SITG terraces** (`fetch.fetch_terraces`): service `VDG_TERRASSE_RESTO/MapServer`.
   Assumes polygon layers, esri JSON rings, and `resultOffset` paging. Attribute names are
   unknown, so `terraces._guess_name` looks for keys containing nom/enseigne/etablissement.
   Inspect `data/raw/sitg_terraces.json` and adapt (season/type fields are worth surfacing in
   the UI). Polygons may slightly overlap building edges: points inside OSM buildings are dropped.
3. **Copernicus GLO-30** URL pattern in `fetch.COP` (bucket `copernicus-dem-30m`, tiles
   N45–N46, E005–E007).
4. **GTFS** (`fetch.fetch_gtfs`): CKAN `package_show?id=timetable-YYYY-gtfs2020` on
   data.opentransportdata.swiss, newest `.zip` resource. The 2027 timetable year starts
   2026-12-13. `transit.py` streams `stop_times.txt` with pyarrow and collapses platforms onto
   `parent_station`. Check memory, time, and that TPG tram/bus + Léman Express appear.
5. **Overpass**: three queries (venues, highways with `(._;>;)`, buildings with `out geom`).
   May time out on overpass-api.de; a fallback endpoint is included.

## Real-data run (2026-12-15)
Built end to end on the real sources for the default pilot bbox (58 s on 4 cores):
1025 terraces (1019 SITG, 6 OSM-estimated), 16 062 points, 295 transit stops.
- swisstopo STAC: assumptions hold; newest DSM tiles are 2025.
- SITG: the service is ONE **point** layer, not polygons. Fields: NOM_CAFE, NO_TERRASSE, LIEU,
  OBJET ("terrasse à l'année", "terrasse d'été [sur chaussée|sur privé]", ...), DEBUT/FIN
  (dd.mm; a season only for été/hiver pieces), LARGEUR/LONGUEUR/SURFACE (m). `terraces.point_footprint`
  draws LONGUEUR x LARGEUR rectangles centred on the point, long side along the nearest facade,
  minus OSM buildings. Pieces are grouped per OSM venue (≤30 m) or NO_TERRASSE.
- Seasons: summer-only pieces get their own sample points after the year-round ones
  (`ny` = year-round count, `season` = [MMDD, MMDD]); `engine.sunTable` uses only the first `ny`
  points out of season and marks venues with ny=0 as closed.
- GTFS: the CKAN API answers 403 to scripts; `fetch._gtfs_from_page` scrapes the dataset page
  (download redirects to r2.cloudflarestorage.com). TPG tram/bus and Léman Express are present.
- Overpass: HTTP-200 HTML error pages are now rejected. From cloud machines Overpass and
  Geofabrik reset connections; fetch OSM on a normal network if that happens.
- Sanity: lakeside terraces lead in December (Buvette des Bains sun 08:38–16:16, terrain cuts
  ~30 min before astronomical sunset); 129/1025 terraces get any sun on 15 Dec vs 617 on 21 Jun.
  Cornavin → Plainpalais ≈ 17 min door to door (bus 5/6/10 + tram 12, ~10 min on board).

## 3D view (2026-12-15)
- `sunterr/mesh.py` exports `web/data/3d/`: 1 m block-max DSM (uint16 cm above `base`), class grid
  (ground / building = OSM footprint, raised cells within 2 m of one / vegetation / water ≤ 372.6 m),
  far-terrain horizon at the scene centre, terrace outlines in the scene frame. ~37 MB for the pilot.
  Skip with `--no-3d`.
- `web/view3d.js` (Three.js 0.171, vendored, importmap in index.html): 250 m tiles with LOD 1/2/4 m,
  DirectionalLight shadow map (4096², extent follows zoom), sun from `engine.solarPosition`, light off
  when the sun is under the far horizon, sky tinted by sun height, dashed sun-path arc.
  Terraces/pins coloured from the same sun table as the list (amber sun, slate shade, grey filtered).
- `app.js`: Carte/3D switch sharing the sidebar; clicking a terrace (2D or 3D) opens a popup and
  highlights + scrolls the list item (pinned on top if outside the filters); "Ma position" shows a
  blue GPS dot (auto when permission already granted); 3D time scrubber with play.
- Basemap: CARTO now needs an API key, so swisstopo WMTS (grey map, SWISSIMAGE) + OSM.

## Sanity checks to do on real data
- Pick known terraces (e.g. Bains des Pâquis, Place du Bourg-de-Four, Plainpalais) and compare
  the sun timeline with reality or with Shadowmap.
- Late-afternoon winter sun should be cut by the Jura; early winter sun near Salève/Alps.
- Horizon run time: about 1000 terraces × 16 pts × 271 az should take well under a minute with
  numba on Apple silicon.
- Transit: from Cornavin to Plainpalais by tram should be ≈ 8–12 min door to door.

## Ideas / next steps
- Leaf-on tree mask (SITG canopy MNC) for May–October.
- Live shadow overlay on the map (2 m DSM in a Web Worker).
- Real-time GTFS-RT, public holidays, the venue's own seasonal terraces (été/hiver layers).
- Deploy as a static site (GitHub Pages); data files are plain JSON/binary.

## Round 3 (2026-12-15)
- 3D is the default view and the page opens on it: #scene3d (with its loading message) covers the Leaflet map until the model is ready (`BOOT3D` in app.js; "Carte" during loading keeps the map, a failed load falls back to it).
- 2D basemap: SITG city plan (grey default, colour alt) from `raster.sitg.ge.ch/.../PLAN_SITG[_GRIS]_EPSG2056/MapServer/export`
  with `bboxSR=imageSR=3857`, 512 px tiles. The SITG cache is LV95-only, so the server reprojects on the fly. swisstopo + OSM remain as alternatives.
- 3D controls: left-drag pans along the ground, right-drag orbits; HUD chip swaps them (`V3.setDrag("pan"|"rotate")`). Arrow keys pan, zoom goes to the cursor.
- Ink outline: world (layer 0) renders to a multisampled target with a depth texture; a full-screen pass inks where the Laplacian of 1/viewZ jumps
  (plane-invariant, so flat ground stays clean), with a small sine wobble. Anything with `depthTest:false` is moved to layer 1 and drawn after the ink.
  Keep `depthWrite:false` on new overlay-ish materials or they get outlined. HUD chip "Encre" toggles it (`V3.setInk`).
- 3D popup (`place3dPopup`) is clamped to the stage, flips below the marker when there's no room above, and avoids the HUD; `--ax` moves the arrow.

## Round 4 (2026-12-15)
- 3D water and bridges now come from the SITG cadastre (`fetch.fetch_cover` -> data/raw/sitg_cover.json):
  CAD_NATURE_SOL TYPE='eau' (minus buried streams) and CAD_OBJETDIVERS_POLY "pont, passerelle". Bridges used to
  render as vegetation: swissALTI3D (DTM) has no bridges, so the deck is "raised > 2 m outside any building".
  Bridge cells are now class 4 (paving colour); water cells are flattened to the DTM and drawn deep teal.
  Without the cover file, mesh.py falls back to the old lake-level rule.
- Ink outline is always on (no toggle).
- Summer-only terraces out of season: the sun table is still computed on the whole footprint (`closed` flags them),
  the popup says the terrace is closed and when it opens instead of a misleading "0 % au soleil".
- tests/test_engine.mjs assumes the synthetic data's tram; it fails at "tram" on the real build (pre-existing).
- Round 5: terraces with no part open on the date (`SUN.closed`) are removed from the 2D map, the 3D scene, picking and
  the list; the count reads "N sur M terrasses ouvertes". Inside SITG water polygons everything but OSM building footprints
  and bridge decks is flattened to the DTM and classed water (no more boats, moorings or overhanging crowns on the Rhône).
- Building mask (2026-12-15): SITG CAD_BATIMENT_HORSOL outlines (in sitg_cover.json "building") + OSM, raised cells within
  2 m of either are building; remaining raised patches that are smooth (3x3 range < 0.35 m) and >= 25 m² are building too.
  SITG's spatial index sometimes errors (ORA-29902): `_sitg_polys` then falls back to a COMMUNE IN (...) query and clips locally.
- Overhang fix (2026-12-15): a 2.5D DSM can't represent eaves, so points along a façade sat "inside" the roof column and
  got 83-88° horizons in every direction (shade all day). Points with DSM > 4 m above ground at the point and within 2 m of
  a building outline now ignore DSM cells within 1.6 m when tracing the horizon (`skip` in horizon._near). ~6000 of 16062
  points were affected; sunny terraces at 13:00 on 21 June went from 359 to 483.
- Seb (2026-12-15 evening): summer-only terraces stay visible out of season with the note "Normalement pas de terrasse en
  hiver, mais essayez toujours !" (list + popup), sun computed on their summer footprint. Mobile: "Plein écran" button
  (body.full) hides the panel and gives the stage 100dvh.
- Grouping fix (2026-12-15): SITG pieces are grouped per café by NOM_CAFE (same name > 80 m apart = another branch),
  not by nearest OSM venue (that merged Ottolenghi's year-round terrace into SACHI). The OSM venue is attached only when
  its name matches NOM_CAFE (word overlap or squashed containment: TERRAROSSA = Terra Rossa), or, for unnamed permits,
  when it is within 12 m. "CAFE " prefix of permit names is stripped. 1019 -> 1265 SITG terraces.

## Light 3D model (default)
The 3D view loads web/data/3dlite by default (SITG building outlines extruded to the LiDAR roof height, touching roofs within 1.5 m merged, 4 m smooth ground, instanced trees, crisp vector edges via three/lines LineSegments2 incl. base edges). The detailed LiDAR mesh (web/data/3d) loads with ?style=lidar, via the HUD button "Relief LiDAR". Built by mesh.export_lite() in build.py. Sun times still come from horizon.bin (full 0.5 m LiDAR).
Model switch (Relief LiDAR / Vue dessinée) swaps the 3D view in place (view3d dispose/getCam/setCam) and keeps date, time, filters, selection and camera. Café dots sit on thin stalks coloured by state and fade as a whole when the scene depth at their centre is in front of them. Lines thin out with camera distance. On touch screens the whole HUD time strip follows the finger. Data credits use the mono kicker style with links to each dataset.

## Roof eaves in the horizon (2026-12-16)
A 2.5D DSM fills the space under roof eaves down to the ground. Terraces flush against a façade sit in that
strip, so a low sun running along the façade was blocked for tens of metres (rue de Vermont: Baratin/Sublime
showed shade at 13:47 on 16 Dec, but were in the sun). build.py now lowers DSM cells within 1.5 m outside the
cadastral + OSM outlines that stand > 4 m above the DTM to the ground, for the horizon computation only.
Effect: 10–55 % more terraces sunny depending on date/time; Vermont cafés match observations to ~5 min.

## Real trees (2026-12-18)
`tools/trees.py` writes web/data/3dlite/forest.json (8 numbers per tree: x, z, ground, h, crown r, crown base, trunk r,
kind = shape + 3*evergreen; shape 0 round, 1 cone, 2 column). Trees come from the SITG cantonal inventory
SIPV_ICA_ARBRE_ISOLE (STATUT "Historique", stumps and dead trees dropped; ~18 400 in the lite area), species -> shape /
evergreen by genus; missing heights/crowns from the nearest LiDAR peak. LiDAR peaks (trees.json) outside every inventory
crown are kept as round leafy trees (private gardens, ~15 000). Run it after build.py (it reads trees.json + dsm.bin).
view3d.js `makeForest()`: instanced per 500 m chunk (round / cone / trunk / bare / shell meshes); deciduous trees turn
amber from October, are bare 20 Nov - 10 Apr (branch skeleton that casts thin shadows + a faint ghost crown that casts
none). Far chunks: 20-triangle crowns, no trunks, no branches. lowTrees(true) (shooter) also limits tree shadows to 450 m.
Terrace sun times still come from horizon.bin (LiDAR), not from these trees.

## Winter sun through bare trees (2026-12-18)
swissSURFACE3D is flown with little foliage, so DSM crowns are bare branches rendered as solid blocks. build.py step 5
computes a second horizon with the deciduous canopy lowered to the DTM (`sunterr/trees.py deciduous_canopy`: raised
> 2 m, outside building outlines + 1 m, rough like a crown or inside an inventory broadleaf crown, minus inventory
evergreen crowns; LiDAR-only trees count as deciduous). Written as web/data/horizon_bare.bin = zlib(leafy - bare horizon,
uint8 n_points x n_az), ~1 MB; meta.leafoff = [1120, 409]. app.js inflates it with DecompressionStream;
`engine.sunTable(..., bare)` then counts those points as lit and returns `fpct` (% lit only through branches). Seb chose:
it counts as sun in filters/sort, but text says "(à travers les branches)" and bars are paler (COL.filt).
On 18 Dec at 13:00, 108 -> 224 terraces sunny (116 filtered). Unvalidated on the ground; parasols/kiosks with rough
tops could be misread as crowns.

## Felt temperature (2026-12-18, branch bise-mode)
Felt temperature (UTCI) for every terrace, a filter on it, plus a wind-driven Jet d'eau in 3D. Seb: no separate
"bise mode", just compute it for all terraces and make it a filter.
- `tools/bise.py` (numpy only, reads web/data/3d + 3dlite, ~25 s) writes `web/data/bise.json`: per terrace, the share of
  the Genève-Cointrin 10 m wind it gets for 16 directions (upwind ray fan over the 1 m surface: obstacle of height h at
  distance d shelters by min(1,h/8)·exp(−d/3h), trees at half height; open-water fetch raises it; streets along the wind ×1.15)
  and the sky view factor. Median for bise (NE) ≈ 0.33, lakefront up to ~1. Rerun after a rebuild of the 3D data.
- `web/bise.js` (no DOM, `node tests/test_bise.mjs`): UTCI polynomial (identical to pythermalcomfort), mean radiant
  temperature with the SOLWEIG six-direction scheme (sun share from the sun table, DNI/diffuse from Open-Meteo or a
  clear-sky fallback, sky view from bise.json), SMN CSV parser.
- `app.js`: every list item shows "Ressenti X °C · vent local" at arrival (swatch colour by UTCI class), popup shows
  sun / shade values (sun only through bare branches counts 60 %); slider "Température ressentie à l'arrivée ≥" (−15 = any) and sort "Ressenti le plus doux".
  Map/3D dot colours stay sun/shade. Status line shows wind, air temp, RH and the source. Weather: MeteoSwiss SMN
  VQHA80.csv (GVE, CORS ok, 10 min) when the time is within 30 min of now, else Open-Meteo hourly (best_match).
  No data for the date → defaults (5 °C, 10 km/h).
- `web/jet3d.js`: Jet d'eau as GPU points, closed-form flight with linear drag towards the wind (column k=0.03 vertical,
  0.15 sideways; spray after a random break-up time, k 0.3–2), gusts from the birth time. 6000 points, 1600 on touch.
  Wind shortens it (break-up time / (1 + W/12), column drag + 0.005·W, W m/s at plume height): top ≈ 140 m calm,
  ≈ 105 m in a 40 km/h bise.

## Plainpalais skatepark (2026-12-18)
- `tools/skatepark.py` cuts the park out of the 1 m LiDAR DSM (web/data/3d) into `web/data/3dlite/skatepark.json`: 84x96 m crop,
  cm relative to the plaine, trees/lamps filled from the neighbours. The bowl is ~2.8 m deep in the block-max DSM.
- `web/skatepark.js` (drawn model only): Catmull-Rom to 0.5 m + one 1-2-1 blur, concrete coloured by depth and slope, ink
  contours (bowl lips, raised tops, concrete outline), two rails and a ledge (`RAILS`, `LEDGES`, park metres). The lite ground
  already sags into the bowls, so the park's base is a plane fitted round its border; tile vertices >9 m inside are sunk 6 m
  (`park.sink` in tileGeom). view3d's `groundAt` is park-aware, so the shooter walks down into the bowls.
- `web/skate.js` (shooter): a board floats on the deck at the north end. Choice card: skate rides, scooter = GAME OVER.
  Third-person, regular stance. W push, S brake, A/D carve/spin, Space ollie, F kickflip, Esc back to the city.
  Physics on the heightfield in 8 ms sub-steps: grip kills sideways speed, rolling back = fakie, leaving a steep wall onto
  the flat deck = coping air (outward speed removed so you drop back in), landing >55 deg off the line or mid-flip = bail.
  Grinds lock onto rails/ledge when you come down onto them. Combos: tricks within 1.8 s, banked score = sum x count;
  best combo in localStorage `skate-best`. Villains freeze while you skate. `?mode=shoot&debug`: `__shoot.skate`
  (teleport, hold, setInput, ollie, debug).

## Stargazing at Parc Trembley (2026-12-18, branch stargazing)
Inside the street shooter. `web/stargaze.js` (self-contained, its CSS injected from the file): a telescope + blanket
on the Parc Trembley lawn (LV95 2498975/1119395, ~30 m from the nearest crown, ~57 m from buildings). Walking onto
the blanket sits you down (eye 0.95 m, mode "stars", villains/weapon hidden and frozen); night falls on the app's date
(first minute with the sun < -18°), the sky turns at x30 (T: x600; real time in the telescope so targets stay put),
past dawn a new night starts. C: constellation figures + French names (sky3d `setFigures`, data/sky/constellations.json
from tools/constellations.py, d3-celestial BSD-3). Z / wheel / right click: telescope 70° -> 24° -> 6° -> 1.2° with an
eyepiece mask; names the Moon (phase %) or planet in view; Jupiter shows its four Galilean moons at their true positions
(astronomy-engine JupiterMoons). Shooting stars every few seconds (8 % fireballs); inside a real shower window
(Quadrantids, Lyrids, Perseids, Orionids, Leonids, Geminids) most fly away from the radiant. Click/Space (tap or VOEU!
on touch) near one = a wish (+500, fireball +2000) with a Geneva wish. E / Esc / SE LEVER stands you up beside the
blanket at the game's previous time. Hooks in shooter.js: createStargaze(...) after `best0`, `if (SG.tick(dt, now)) return;`
in tick, `SG.mapDot(dot)` in drawMap, `SG.dispose()` in stop. view3d gameCtx exposes `sky` and `clock()`.
Debug: `?mode=shoot&debug` -> `__shoot.stars.enter()`, `.spawnMeteor()`, `.bodies()`, `.aimAt(dir)`.

## Flat jetties (2026-12-19)
The 4 m smooth ground turned thin jetties in the lake into jagged ridges half under water (Bains des Pâquis, the
Pâquis breakwater), and the shooter could not walk on them. `tools/decks.py` (numpy + shapely, needs vector.sitg.ge.ch)
writes web/data/3dlite/decks.json: SITG cadastral hard surfaces / sand, landing stages and breakwaters in the Rade that lie
≥ 30 % over 4 m water cells, as flat slabs at the 30th percentile of the 1 m DSM (clamped 372.9–375 m). view3d.js draws them
with the bridges (paving colour) and exposes `gameCtx().decks`; shooter.js fills them into the walk grid before the
buildings (cabins stay solid), one bridge code per 0.25 m height. Rerun after a rebuild of the 3D data.

## Les Paul at Lead Music (2026-12-19, branch les-paul)
Shooter weapon 8 "LES PAUL": a voxel sunburst single-cut (`lesPaul` in shooter.js, half size) floats outside Lead Music,
rue Albert-Richard 2 (SITG CAD_ADRESSE point 2499712.65/1118098.15). Fire = one power chord (`bigChord`: E5 + octave
through a hard tanh fuzz, 3 s ring, whammy dive) and a shockwave (`shockStep`: ground ring + see-through wall growing at
60 m/s) that floors every villain within 55 m, no line of sight needed, in order of distance. Charge 0-100 %, full at
pickup, refills in 15 s. Keys now 1-8 (guitar last so the older numbers stay). Debug: `__shoot.shock()`.

## Reformation Wall + paint balloons (2026-12-19, branch reform-wall)
- `web/reformwall.js` draws the Mur des Réformateurs in the drawn model (like cathedral.js), measured on the 1 m DSM: face
  35.5° south of east, frame origin scene (1968.75, 2389.68), lawn 378.6 m, rampart top 385.2 m + 1.45 cm/m eastwards, moat
  116 x 2.7 m (LiDAR sees it at 377.4 m; water drawn 0.45 m below the lawn). Four 5 m reformers on the IHS pedestal, six 3 m
  statues on pedestals in the moat, bas-reliefs, POST TENEBRAS / LUX either side, Luther and Zwingli stones, lawn slab.
  The terrain tiles discard fragments over the wall, moat and lawn (`cutReformGround`): a heightfield crossing a vertical
  face makes ramps, worst on the 8/16 m LOD tiles. view3d's `groundAt` is wall-aware (lawn, water, rampart top);
  `gameCtx().reform` gives the ground, the walk-grid rings (wall = building, moat = water) and the paint layer.
- Paint layer (`makePaint`): a 2048x176 canvas (16 px/m) laid on the wall plane, projected along the wall normal onto
  faces that look out of the wall (MeshToon onBeforeCompile). Splats + drips; stays until the page reloads.
- `web/balloons.js` (shooter side game, hooks next to the swans'): cart with a rainbow flag 16 m in front of the centre;
  60 s round, colours cycle red-orange-yellow-green-blue-violet, hold to throw further. Points: wall 1, letters 2, small
  statues 3, reformers 5 (head x2), 6 hits in a row = ARC-EN-CIEL +15, all four reformers +20, end bonus = painted % / 2.
  Debug: `__shoot.balloons.debug` (enter, leave, throw(power), probe, timeLeft).

## Place des Nations + politicians (2026-12-19, branch nations-politicians)
The lite model stops at N 1'119'750, ~40 m short of the Place des Nations. `tools/nations.py` (numpy, shapely, rasterio;
fetches swissALTI3D + swissSURFACE3D COGs from data.geo.admin.ch and SITG buildings/trees, touches nothing in data/raw)
writes web/data/3dlite/nations.json: a strip of the same 4 m ground grid at rows -60..-1 (scene z < 0), columns c0..c0+w,
E 2'499'558-2'499'898, plus its buildings, inventory trees, the Broken Chair spot (seat centre E 2'499'714.5 N 1'119'872,
from SWISSIMAGE 2020: the 2025 DSM doesn't show it) and a rough outline of the coloured paving.
- view3d.js: `hAt` reads the strip for r < 0 (so groundAt is seamless), blocks/trees are appended to BL/TR, the strip ground
  is one fixed tile (with a 15 m skirt), the apron's inner rim is sunk under it, `web/nations.js` draws the chair (12 m,
  front-left leg broken, back to the Palais) and the pastel paving. gameCtx exposes `nations`.
- shooter.js: the walk grid now starts NZ = rows*R m further north: fine row = z + NZ, coarse row = (z + NZ) >> 1 (every
  `>> 1` / `* 2 + 1` on z carries the offset). The chair's three standing legs are solid; you walk under the seat.
- `web/politicians.js`: 8 fictional delegates (6 on touch), men and women, Black, white and Asian, roam 38 m round the
  chair; every 7-20 s one farts (synth reed + green puff), turns into the cloud, sniffs and goes "mmmh-AAAH" (formant
  voice). Bullets bounce off ("IMMUNITE DIPLOMATIQUE!", the shot stops there); firing within 1.9 m in front of one is a
  slap (open-hand viewmodel, +100, head spin, outraged line, walks off in a huff). Debug: `__shoot.pols`.

## Time-travel car and Geneva in 1840 (2026-12-19, branch old-geneva)
Inside the street shooter (drawn model only). A stainless-steel gull-wing coupé (`web/timecar.js`, generic, no film
names) is parked on the Plaine de Plainpalais (scene 1630/2900, nose north). Walking up to it offers a card; driving is
third person (W gas, S brake/reverse, A/D steer, E/Esc out when stopped; touch: < > FREIN GAZ SORTIR). Holding 100 km/h
for 0.35 s discharges the coil: white flash, flame trails, and the city flips between today and 1840 (and back).
Villains only exist in the present; in 1840 the 127 Céard fountains heal +25 (each once a minute).
- `tools/oldgeneva.py` (shapely, needs vector.sitg.ge.ch) writes `web/data/3dlite/old1840.json` from the SITG heritage
  layers: DPS_CEARD_BATIMENT (Céard plan 1837-1840, walled city only; slivers < 6 m² and the cathedral outline dropped),
  DPS_CEARD_EAU (1840 lake/Rhône/Arve shore + flooded ditches), DPS_CEARD_VOIRIE (streets inside, roads/open ground
  outside), DPS_CEARD_EAU_POTABLE (fountains, wells, pumps), DPS_FORTIFICATIONS (PERIODE_AFFICH 1728, minus parts with
  DATE_FIN <= 1840). Houses still standing (>= 70 % under a modern outline) keep their LiDAR roof, others 13.5-17.5 m
  (sheds 6 m). Fortification heights are nominal (walls 9, bastions 8+, outworks 5, covered way 1.5, gates 13, towers 16).
  1840 bridges = streets over the 1840 water (deck 374.6 m). Ring direction in these layers is unreliable: a ring inside
  another ring is a hole. Outside the walls the Céard plan has no buildings, so the countryside is meadows + random trees.
- `web/oldgeneva.js`: era ground (copy of the lite Z/CL: classes 5 meadow, 6 roads, 7 inner streets, 8 ditches; 1840
  water at 369.02 m, today's water that was dry raised to 373.5 m), the 1 m walk grid with the shooter's codes, the 1840
  minimap, and the meshes (houses with terracotta roofs, stone ramparts with grass tops, bridges, fountains, ~5000 trees).
- `view3d.js` gameCtx: `setEra({Z, CL} | null)` swaps the ground grids, rebuilds the terrain tiles and hides today's
  buildings/bridges/decks, forest, skatepark and Jet d'eau (the cathedral stays); `groundAt` ignores the skatepark in an
  era. `prisms(list, color, roof)` draws extruded outlines with a separate roof colour (returns {m, e, dispose}).
  `grid` now also carries the raw ground `Z` and `sc`.
- shooter.js: `OCC`/`BRS` are the live walk grid and bridge list (swapped by `timeJump()`), mode "drive"/"carpick" like
  the skate modes. Debug: `?mode=shoot&debug` -> `__shoot.car` (choose('drive'), setInput('gas', true), teleport,
  leave, debug), `__shoot.timeJump()`, `__shoot.past()`.

## Savoyards in 1840 + safe landing (2026-12-19, branch savoyards)
- In 1840 the villains are Savoyards (`TYPES` halb / archer / capt, models built from `savoyHead`/`morion` in shooter.js): red
  doublets with the white cross, halberdiers (melee), archers (real arrows you can see coming, `arrows` + `stepArrows`), and
  "LE CAPITAINE" (cuirass, plumed morion, sword) as the boss. Your kit there is bow / halberd / hammer (`ORDER_PAST`); the
  present kit is kept in `kit` and restored on the way back. Your arrows drop a little (6 m/s²), stick in walls 5 s, head x1.5.
  Game over in 1840 starts the new game in the present.
- The walled city was a sealed pocket (gates and walls are solid), so the car could land inside a bastion ring and stay
  stuck. `tools/oldgeneva.py open_gates()` cuts a 7 m road through Porte Neuve, Porte de Rive and Porte de Cornavin (walls,
  outworks, covered way; bridges over the moat). `python tools/oldgeneva.py --gates` applies it to an existing old1840.json
  without refetching (run it only once on a file made before open_gates).
- timecar.js `land()` after each jump: nearest spot (spiral to 160 m, 4 headings) that is open ground (`code 0`) on the
  shooter's reach grid, where the car fits and 16 m ahead is clear; else back to the Plaine spot. Speed halves if moved.

## Big map + 1840 invisible walls (2026-12-19, branch bigmap)
- M (or a tap on the minimap) opens a full-screen map (`bigMap`/`drawBig` in shooter.js, mode "bigmap" freezes the game; M/Esc/tap
  closes). Today: 1.8 km round you with labelled spots (car, sniper, skatepark, swans, Jet d'eau, telescope, balloons, politicians,
  coffee, amp / jet / Les Paul until taken). 1840: you and the walled city, the three gates, fountains, "VIEILLE VILLE".
- 1840 invisible walls: fortification prisms had one flat top from their lowest point, so on the old-town hill they were buried
  under today's ground but still solid. `tools/oldgeneva.py fit_forts()` cuts sloped parts every 8 m and adds a 6th entry
  `lift` (2.5 m); view3d.js `prisms()` drapes such tops over the ground. `python tools/oldgeneva.py --fit` re-seats an existing
  file. The covered way ("covert") is now a walkable grass bank (not extruded, not in the walk grid). Saint-Pierre and the
  Reformation Wall are solid in 1840 too (`pastSolid()` -> makeOldGeneva `solid`).

## Banking district: bankers + Operation Lingots (2026-12-20, branch bank-heist)
Inside the street shooter, rue de la Corraterie / Place de Bel-Air. `web/bank.js` (self-contained, its CSS injected
from the file), all fictional ("BANQUE DISCRETION & FILS, DEPUIS 1891"), no real bank or person.
- Bankers: 7 rigs (5 on touch), men and women, pinstripe suits, some bowler hats, briefcases; roam 125 m round scene
  (1762, 2025). A pistol shot bursts the briefcase into banknotes (+100 AMENDE, a line about banking secrecy, they flee;
  a new briefcase after 25-40 s). The shot stops at the banker (pistol code in shooter.js: `bank.shotAt` after `rayEnemy`).
- Operation Lingots: the vault (round door, brass plate) is on the west façade of the Corraterie, found at run time by
  walking west from scene (1760.75, 2044) to the first building cell; pallet of 12 gold bars 2.6 m out. Walking onto the
  pallet starts a 240 s round: carry 3 bars max (each -15 % speed, `bank.speedK` in walkPlayer) to the RESTITUTION van at
  Place de Bel-Air (~98 m). +5 villains wanted while it runs (`bank.extra`). A Nazi hit can knock a bar out of your hands
  (melee always, shots 30 %), loose bars are picked up by walking over them. Bankers within 42 m chase you (3 at a time)
  and take a bar back to the pallet; shoot one carrying a bar and he drops it. Win = 12 in the van (+3000 + time bonus,
  full health); KO = gold back to the vault, you wake behind the van at 30 HP (hook in `hurt`); time out / leaving 280 m
  ends it. Vault refills 20 s later once you are 12 m off. Hidden in 1840.
- Debug: `?mode=shoot&debug` -> `__shoot.bank` (bankers, heist, loose, start, end, ko, teleport('pallet'|'van')).

## Rotten tomatoes at the Hôtel de Ville (2026-12-20, branch tomatoes)
Shooter side game in front of the Grand Conseil (rue de l'Hôtel-de-Ville 2, SITG CAD_ADRESSE: note X = N, Y = E there).
`web/tomatoes.js`, hooks in shooter.js next to the balloons' (`tomatoes.active` everywhere `balloons?.active` is checked,
`tomatoes.show(!past)` in timeJump). A crate of rotten tomatoes on the Ancien Arsenal side, an oak door with the Geneva flag
drawn on the façade (the drawn building sits ~0.25 m out from the first free grid metre), the usher in a red-and-yellow
mantle beside it. Walking onto the crate starts a 75 s round: fictional deputies (the Nations roster + 4 more, 8 on touch)
come out of the door every 1.3-3 s and walk NW or SE down the street (fixed LV95 waypoints `MID`, `ENDS`); LA PRESIDENTE
(chain of office, x5) comes out once half-way. Hits: body 1, face x2, pulp lumps stick to the jacket/face (child meshes,
max 8), a funny line per hit (`LINES`, `FACE`, `GLASSES`, `PRES`); a second hit and they run, hands over the head. Usher -3.
5 hits in a row = SAUCE BOLOGNAISE (+10), 3 on the same deputy = KETCHUP INTEGRAL (+5), end bonus 2 per deputy hit,
TOMATE D'OR / D'ARGENT / DE BRONZE (>=10 / >=5 / less). Villains paused during the round.
`politicians.js` now exports `polParts(THREE, R)` (shared models; new options sash / chain / cape) and `ROSTER`.
Debug: `__shoot.tomatoes.debug` (enter, leave, throw(power), deps, pres, usher, door, ends, comeOut, timeLeft, sauced).

## Pâquis walkers (2026-12-20, branch paquis-walkers)
`web/paquis.js`: 7 cartoon sex workers (5 on touch) in winter street clothes wait on corners within 105 m of scene
(2030, 1170) (rue de Berne x rue de Zurich), pace a few metres, smoke, and call out when you pass. Not a side game: the
Nazis keep roaming. Any attempt to shoot one counts (pistol ray `PQ.shotAt`, jet ray, amp cone / power chord / melee via
`PQ.blast(test)`; 1.6 s between counts): 1st and 2nd = warning banners, 3rd = mode "mobbed" (paquis.js owns the camera:
they run in, pile on you, you end up on the ground) and `over(why)` shows "CA T'APPRENDRA A NOUS RESPECTER!".
Warnings reset with a new game. Debug: `__shoot.pq` (ws, warns(), offence(i)).

## Hockey brawl at the Vernets (2026-12-20, branch vernets-brawl)
`web/brawl.js` (shooter side game, hooks next to the balloons'): away fans of a made-up club, the "HC Rostigraben"
(yellow/black, beanies, viking helmets, beer), chant outside the Patinoire des Vernets (forecourt LV95 2499254/1116698, SE of
CAD_BATIMENT EGID 295074673; doors at rue Hans-Wilsdorf 6). Walking up to the stick on the crowd barrier starts the fight:
three periods (4, 6 with 2 can throwers, 5 + the capo with a megaphone; fewer on touch), only 2-3 come at you at once, the
others circle at 4 m and shout. Click = stick swing (2.6 m, 1 dmg, knock-back), hold and release = slapshot (puck, 2 dmg,
head x1.5 points). Hooligans have 3 HP (capo 10); KO = flat on their back with stars until the period ends, then they limp
back in through the doors. Punch 7 (capo 12), beer can 5. Win = VICTOIRE AUX VERNETS (+ full health, +20 per break);
0 HP = PENALITE DE MATCH (moved ~20 m away, 25 HP); > 60 m away = FORFAIT. Villains don't spawn during the fight.
Debug: `__shoot.brawl` (enter, leave, hit, slap, swing, startPeriod, crew, rigs).

## Bois de la Bâtie animals (2026-12-20, branch bois-batie)
`web/batie.js`: the animal park's residents roam within 80 m of scene (285, 2560) (plateau east of the pond): 3 does,
2 boars, 2 peacocks (the fan opens now and then), 3 rabbits (7 animals on touch). Not targets: every weapon goes through
`BT.shotAt` / `BT.blast` (shooter's `noHarm` covers the Pâquis walkers too); a hit stops the shot, "AUCUN EFFET".
3rd try (1 s between counts) = mode "dung": they run in and circle you, the boar shoves you on your back, then each one
turns its rear to you and farts / pees / poos (particles lobbed 1 m in front of the camera + a pixel canvas over the view
for splats and tint). No damage: banner "DIGNITE: 0%", you get up, then 40 s of flies, smell and fading splats.
Counter resets after the attack and with a new game. Debug: `__shoot.bt` (as, tries(), attempt(i), dung(), stink(), mess()).

## Mère Royaume's soup trap (2026-12-20, branch mere-royaume)
`web/soup.js`, both eras. A red-and-yellow tiled circle (R 3 m, "POSEZ L'APPAT ICI" on the ground) at the top of the rue de la
Monnaie, where it meets the Cité (old Porte de la Monnaie; target scene (1797, 1979), the open spot nearest it with the whole circle
walkable is picked at run time, per era). The Mère Royaume (bonnet, shawl, pot of soup) leans out of a window on the nearest façade
seen from the circle (code >= 7 m, > R + 1.2 m away), plaque under it. Three baits lie 10-45 m round (today: Le Chef cardboard
cutout = MODELS.chef squashed flat, gramophone with a Wagner record; 1840: Savoy banner, barrel of wine). Walk over one = carried
(drawn bottom left); walk into the circle with it = lure, 45 s: every villain within 180 m gets `e.lure` (shooter.js enemyMove asks
`SP.steer` / `SP.face`, enemyAct skips them, the 8 s stuck-respawn ignores them, they run x1.6), 5 more spawn 35-80 m off (3 on
touch). They walk a BFS field from the circle (soup.js, 2 m cells on the shooter's `pass`, 360 m box) to a spot inside it and
hop for joy (`e.trance`). She throws every 2.2 s while one is inside (8 ladles max): the soup flies 0.85 s, the splash kills
everything within R + 0.5 (you too lose 10 HP if you stand in it). Bonus +2/kill at the end, x3 for 3+ in one splash.
Bait gone after, back home 25 s later. Debug: `__shoot.soup` (lure, site(), grab(i), teleport('circle'|i), startLure, endLure, throwSoup).

## Golf on the quai Gustave-Ador (2026-12-20, branch quai-golf)
`web/golf.js` (shooter side game, hooks next to the tomatoes'): a fictional "GOLF CLUB DU QUAI" (canvas board, "MEMBRES
SEULEMENT") left a tee mat, a bag and a bucket of balls on the lakefront promenade (on the quai road, past the row of plane trees), 25 m out from n° 28 (LV95 2501165/1117935,
lake normal (-0.553, -0.833) in scene axes). Windows are laid out at run time on the lake-facing walls of the blocks along the
quai (`G.blocks`: edges whose outward normal is within ~37° of the lake direction, 15-80 m behind the tee, midpoint within 85 m,
nothing solid 2-22 m in front): ground floor 4.2 m, 3.1 m floors, 1.25 x 1.8 m windows every ~2.9 m (~320 windows on 8
walls). Two InstancedMeshes (whole / broken with curtains and shards), swapped by scaling the instance to zero.
Walking onto the mat starts a 90 s round with 40 balls: hold = wind-up (power fills in 1.1 s), release = swing; the ball
leaves along the camera direction + 0.12 rad loft at 12-48 m/s. Ball vs walls: each façade is a plane (`s` sign change), a
window rect breaks it, a wall bounces it; other solids knock it back; ground bounces then rolls. Residents (fictional,
`RICH` with polParts + monocle / champagne flute / cigar / fur collar) lean out of a window in view every 2.5-5.5 s, or
come to see after a break, and shout a line (`SHOUT`). Points: window 1, top floor 2 (PENTHOUSE), through a broken window 1,
resident 5 (BIRDIE), head 10 (HOLE IN ONE), every 5 scoring balls in a row +10 (ALBATROS); end bonus 1 per window, CLUB
D'OR / D'ARGENT / DE BRONZE (>=25 / >=12 / less). Windows are repaired when a round starts. Villains paused during the round.
Debug: `__shoot.golf` (enter, leave, hit(power), home, wins, facades, people, appear(win, delay), timeLeft, broke, left).
Ball vs grid: the walk grid's wall cells stick out up to ~0.6 m in front of the drawn façades (127 of 317 windows had a solid
cell 5 cm in front), so within 1.2 m in front of a façade only the façade plane counts (`nearFacade`). Window hits count
0.3 m round the frame. `__shoot.golf.step(dt)` steps the balls without rendering (headless test: every window with a
lobbed line from the tee breaks).

## Volcano at rue des Maraîchers (2026-12-20, branch volcano)
`web/volcano.js` (shooter, hooks in shooter.js next to the Bâtie's): a switch box "VOLCAN / NE PAS TOUCHER" on the façade of
rue des Maraîchers 13 (SITG CAD_ADRESSE 2499463.49/1117217.60; placed on the nearest wall at run time). Walk into it: mode
"volcano" (cinematic, volcano.js owns the camera, letterbox): shaking and steam 0-3 s, the park's trees within the cone go
(`X.cutTrees`, new in view3d's forest: `cut(test)` / `cut(null)`), a scoria cone grows 2.8-8 s in the park ~75 m north (vent
LV95 2499435/1117288; crater floor 10 m, rim 15 m at r 8, base r 26 ≈ 30-33° flanks), eruption at 7.6 s. Later pulls toggle it
off/on (short 4.5 s cinematic). The cone is stamped into the walk grid with its height per cell (`setCell` in shooter.js also
updates the coarse pass grid); new game / quit put cells and trees back.
- Plume: GPU points, closed form like jet3d.js. z = Ht (1 − e^(−a/13))^1.5 (Ht ≈ 1.6 km), radius 3.5 + 0.15 z, drift with the
  Jet d'eau's wind (uWind / 1.3) growing x3 to the top, umbrella spreading past 85 % of Ht, 30 % of particles fall out
  (1.5-6.5 m/s) downwind. Sprites are lit puffs; glow from the vent at night. Ash falls on you downwind (`ashFall`).
- Lightning: LineSegments2 bolts (45 % small vent discharges, the rest in the plume), the plume flashes near them, thunder
  delayed by distance / 343. Pyroclasts: additive GPU ballistics from the crater. Bombs: CPU, land within ~60 m, 18 HP.
- Lava: two flows from the 24 boccas round the foot whose traced path ends furthest away (smoothed slope + push off the cone
  + inertia, deflected by buildings, never back over itself), ribbon mesh revealed up to `front` (2.2 m/s, slowing), a'a crust
  shader with drifting plates, glowing cracks and an incandescent front. Hot lava burns (32 HP/s, pushes you off), melts
  villains, burns trees. Stopped flows cool over 45 s and stay (max 6).
- Debug `?mode=shoot&debug` -> `__shoot.vo`: at(t) freezes the cinematic clock (headless frames are slow), skip(), pull(),
  advance(m), makeBolt(hold), launchBomb(), trace(a), flows, state.

## Fishing at Île Rousseau (2026-12-20, branch fishing)
`web/fishing.js` (shooter side game, hooks next to the tomatoes'; `fishing.active` everywhere the other side games are
checked, `fishing.pose(vm)` in the viewmodel code draws the line from the rod tip). A rod + bucket lean on the Rousseau
statue (the solid cells inside the island box `ISLAND`); walking up puts you at the island's south railing (southernmost
standable spot, facing the longest run of open water). Hold to cast (5-30 m), click when the float goes under, hold to
reel / let go to give line; tension gauge (red = 0.85). 3 perch on worms (1-3 nibbles, 0.6 s window), then a pike on a
perch as live bait (wait 2 s for it to swallow, 1 s window, runs + one jump, teeth cut the line after 1.5 s in the red),
then the catfish: cast a ball of worms, clonk in rhythm (8 beats of 0.72 s, 6 within 0.17 s), 1.5 s window, long fight;
it runs towards the Pont des Bergues piers (`pierSide`) or the weed: pull the view the other way while reeling, |phi| > 0.95
snaps. 1.8 s in the red with it = PLOUF (25 HP). Pike and catfish are kissed on the mouth (MWAH, hearts, the catfish
blushes) and released. Win = ROI DU RHONE (+3000, leftover perch +100 each, full health). Walking >10 m from the railing
with perch in the bucket eats them (FILETS DE PERCHE, +25 HP each). No warden (Seb). Villains don't spawn while fishing.
Debug: `__shoot.fish` (enter, leave, st, fish, T, clonk, hold(v), set({perch, got3, pike}), bite, castNow).

## Spitting from the Tour du Molard (2026-12-20, branch rts-spit; moved 2026-12-21)
`web/spit.js` (shooter side game, hooks next to the tomatoes'). First built on the 64 m Tour de la RTS; Seb found it too hard
and the forecourt a dead end, so it now sits on the Tour du Molard (SITG outline ~7 x 7 m, 20.8 m, LV95 2500393/1117763, scene
~2143/1987) at the lake end of the Place du Molard. The tower block is found at run time in `X.blocks` (> 12 m, containing
`TOWER`); the face whose outward normal is nearest `FACE_DIR` (south, down the square) gets an oak door at its foot and a
parapet sized to the face. Walking into the door: a 2.8 s ride up the outside (mode "lift", spit.js owns the camera, shooter
calls `spit.tick(dt)` first), then mode "play" with `spit.top`: no walking (`spitLook` clamps yaw ±1.3 rad round the face
normal, pitch down to -1.52), FOV 46 (Z / right click / wheel / ARME: 22). Lanes: "along" lanes from the tower down the square
(65 % of walkers, towards or away from you) and "cross" lanes parallel to the face, each the longest free run of the walk grid.
Spitting: the gob is aimed to land where the crosshair meets the ground in still air (`launch` solves the speed for the ~2 s
fall, linear drag `DRAG` towards the wind), then a random 0.4-2.2 m/s wind drifts it; a ring shows the real landing (`predict`;
no depth test, overlay layer 1, dark rim, pulsing, so it shows in shadow). Hold = bigger gob. Hit zone 0.48 m (+ gob size). The
tower's own face is ignored by the wall test (`wallAt`). Points: body 1, head 2, Nazi x3, reporter x2, tourist photographing
the tower hit in the face x3, umbrella = blocked, municipal police scores like anyone (he whistles; Seb: no negative points).
3 hits in a row load a GLAIRE (everyone within 2.1 m, +5 each +10). 60 s round, LAMA D'OR / D'ARGENT / DE BRONZE, E / DESCENDRE
to stop early (on touch the DESCENDRE button sits top left beside pause while perched, sniper too). Villains don't spawn while
`spit.active`. Debug: `__shoot.spit` (enter, leave, spit(power), landingFor(yaw, pitch, power), pool, lanes, door, EYE, face,
wind([x, z]), glaire).

## Artamis before the écoquartier (2026-12-21, branch artamis)
`web/artamis.js` (shooter, hooks next to the volcano's): a VHS tape on a plinth on the pavement south of the Jonction
écoquartier (LV95 ~2499318/1117489, moved at run time to a spot free in both eras). Walk into it: mode "artamis", a 3.6 s
glitch cinematic (CSS bars/scanlines over the stage, canvas jitter + hue filter, RGB-split "BACK TO THE GOOD OLD DAYS",
year rolling 2026 -> 2006, tape-rewind sounds); at 1.55 s the block swaps to Artamis around 2006. Walk into it again: back
to 2026 ("RETOUR EN 2026"). New game / quit / 1840 always return to today.
- Footprints: SITG CAD_BATIMENT_HISTO, outlines valid on 1 Jan 2007 (DATEDT <= 2007 < DATRAD), embedded in `FOOT` (LV95 -
  2499000/1117000). A383, the long building on the north edge, still stands and is not swapped. Heights, roof forms and
  colours (`LOOK`) are read from SWISSIMAGE 2006 (wmts.geo.admin.ch swissimage-product/default/2006) and photos; venue
  placement (`VENUES`: Galpon, Piment Rouge, L'Étage, K-Bar, Le Shark, Kinetik, Stargazer, Cyber-T, Pulp 68, ateliers,
  Lafosse, ARTAMIS on the quai side) is a best guess, the names are real.
- Roofs: gable / hip = eave + k * min(distance to the sides of the oriented bounding box), one planar piece per side
  (polygon clipped by half-planes), walls split where the roof line bends. Walls carry a 64 x 8 m procedural graffiti
  atlas (pieces, throw-ups, tags, characters, posters) mixed over the wall colour by alpha x per-building `graf`
  (MeshToon onBeforeCompile). Doors/windows are offset patches; props: L'Étage's red outside stair, the Shark's roof
  railing, Pulp 68's mini-ramp, L'Agora (low walls + barrels), planters, painted cars, the white scissors on the yard.
- view3d gameCtx `hideBlocks(test | null)`: swaps the geometry of the merged building meshes (full, crop copy, phone
  chunks) for one built without the matching blocks; the mesh objects stay, so the visibility rules are untouched.
  `cutTrees(test, true)` puts back only the matching trees. The walk grid is stamped through shooter `setCell`
  (today's cells saved and restored). The minimap is not repainted.
- Club kick drum through the walls within 45 m of K-Bar / Piment Rouge / L'Étage in 2006.
- Debug `?mode=shoot&debug` -> `__shoot.ar`: apply(bool) swaps without the cinematic, start(), at(t) freezes the glitch,
  look([x,y,z],[tx,ty,tz]) / look(null) free camera for screenshots, B, todays, tape, ramp(), agora().
## RHINO squat horn (2026-12-21, branch rhino-horn)
`web/rhino.js` draws the red papier-mâché horn of the RHINO squat (1988-2007, hung 28 Sept 1997) back on bd des Philosophes 24
in the drawn model: on the cut corner facing the crossing with bd de la Tour (scene 2147.2/2831.1, normal NW), base 5.5 m up,
sticks out ~2.5 m and curls up ~4 m (photo: Commons "RHINO (Geneva) 01.JPG"). Tube along a cubic Bézier, toon red with a little
emissive so it stays red in the shade. Hidden in 1840 (`setEra`).
Tag "ZAPPELLI, FILS DE ZAPPELLI" (Seb's text; the procureur who had it evicted) + squat sign: canvas texture on a plane 6 cm
in front of the Philosophes façade (`RHINO_TAG`, 11 x 3 m, 0.9 m up), MeshToon with emissiveMap so it reads in the shade.
Seb couldn't find the 4 m horn, so it is drawn x2.2 (`RHINO.k`, ~9 m, base 6 m up), in both 3D styles (block after the LITE
block in view3d.js; tag 0.6 m out in LiDAR), and the shooter's big map (M) has a red RHINO label.

## Sky-signal kung-fu allies (2026-12-21, branch sky-allies)
`web/allies.js` (shooter, hooks next to the Artamis ones). Four theatre searchlights with a "SIGNAL / APPEL AUX MAITRES" plate,
stood 0.7 m out from the nearest wall at run time: place de Cornavin 3, place du Bourg-de-Four 1, rue de Carouge 50, place des
Eaux-Vives 1 (SITG CAD_ADRESSE). Walk into one: mode "allies" (allies.js owns the camera, letterbox, HUD hidden by `.kfcine`):
the beam (additive cone, vertex-colour fade) throws an original emblem (honeycomb, bee, two crossed sabres; `drawEmblem`,
a Sprite 200 m wide, 330 m up and 150 m out from the wall; if web/data/emblem.png exists it replaces the bee (Seb supplied his own logo image, 2026-12-21), recoloured as a
shadow in the light) on the clouds; cut to the ground; a master drops out of the sign
(3 somersaults, decelerating = slow motion), three-point landing with a crack star and a ring (knocks back villains within 7 m),
a title card (red sun, name, subtitle), back to your eyes at 7.8 s. Then 60 s at your side (HUD "NAME 60"), then a leap back
into the sign; that light can call again 25 s later. Never the same master twice in a row.
Masters (fan-tribute names, original cartoon looks, Seb asked for the names): GZA (katana, arc slash 2.5 m), METHOD MAN (x1.32,
bare fists with knock-back, every 4th blow a ground pound r 6.5 m), ODB (wild hair, steel teeth, bites; jaw is its own pivot),
GHOSTFACE (ninja, dashes instead of leaps, a blow every 0.16 s). Run 17 / 15 / 17 / 22 m/s (Seb: skins were too fast), leaps
within 5 m and aim where the villain will be (`e.walk` x leap time towards you). They leap over roofs in arcs (no path finding), target the
nearest villain within 160 m of you, follow you when there's none, can't be hurt; kills score as yours via `damage()`.
Hidden in 1840 (the ally leaves at once). Debug `?mode=shoot&debug` -> `__shoot.al`: call(i, key), at(t), skip(), time(s),
teleport(i), A, lights. Black-on-yellow logo plates on the lights; the logo as an icon on the minimap and the M map (`AL.dots(dot, icon)`, `AL.big`).

## Terrace area 200 m further west (2026-12-21)
Seb asked for the Collège Rousseau (avenue du Bouchet 16A, LV95 2498398/1119335) to be inside the sun calculation.
`DEFAULT_BBOX` now starts at E 2'498'300 (was 2'498'500): 1292 terraces (+14, Servette / Saint-Jean side), 20 207 points.
The 3D scenes keep their own box (`Config.scene_bbox`, the old one), so `web/data/3d` and `3dlite` were not rebuilt and
their origin is unchanged. Only terraces3d.json (both folders), horizon(.bare).bin, terraces.json, graph.json, transit_*.json,
meta.json and bise.json (`tools/bise.py`) were regenerated. Sampling seeds are the terrace index (`seed=i` in build.py), so
inserting terraces reshuffles the sample points of every later terrace; this rebuild kept each existing terrace's old seed
(matched on name + representative point), and 1220 of 1278 old terraces have byte-identical horizons (the rest differ by
<= 0.5° in a few cells: the far-terrain raster grid moved with the box). Auberge Fédérale's pieces regrouped.

## Sound system at the Collège Rousseau (2026-12-21)
`web/soundsystem.js` (shooter, hooks next to the allies' / the Bâtie's): a sound called "RUDE BOYS" (renamed from "CONTRAT SOCIAL HI-FI" by Seb), in the
forecourt on the college's north-west façade (SITG outline face LV95 2498368.5/1119302.8 -> 2498419.4/1119359.5; frame u
along the face, v out of it, `W2`/`UV`). Two 3 x 3 walls of scoop bass bins + mids + horns (4.6 m, at u = ±5.3, v = 3.2),
a board on poles, a control tower (two turntables that spin, pre-amp, amp rack with VU lights, record crate), a selector
(tam, headphones, spliff) and an MC with a mic. 12 dancers (8 on touch) skank / stomp / rock / wind on the music's beat;
three are skinhead reggae fans, the antiracist kind, deliberately unlike the villain skin (porkpie + white tipped polo +
sta-prest + loafers; feathercut + navy gold-tipped polo + braces + cherry boots; gingham button-down + braces).
- Music: synthesised in WebAudio on the speakers' position (bus -> lowpass that opens as you get close -> panner -> master),
  scheduled 0.2 s ahead on the audio clock: one-drop drums at 76 BPM, sub bass (Am | Dm G), skank on 2 and 4 into a dub
  echo, organ bubble, dub siren; every 50-95 s when you are within 60 m the selector pulls up (rewind, cheers, horn) and
  restarts. Heard within 170 m. The dancers' beat is the same clock (`t0`).
- Smoke: soft sprites (Points, RGBA vertex colours, depthWrite false) from spliffs, a haze over the crowd and puffs out of
  the bass ports on every kick; the cones push on the kick and the camera shakes a little within 25 m.
- Nobody is a target: pistol / jet (`SS.shotAt`) and area blows (`noHarm` -> `SS.blast`) stop on them with a telling-off
  (skins: "PAS EUX! SKINHEADS ANTIRACISTES"). Standing in the dance heals 3 HP/s ("GOOD VIBES").
- Smoke wall (Seb): a ring of thick smoke round the dance (ellipse u/14, (v-11)/12 = 1, `smokeWall`). A villain that reaches it is put
  back on its edge and dazed for 5-8 s (`e.daze`: stun kept > 0 so the shooter's AI idles, kx/kz drive a stagger that homes on the
  nearest other dazed one, gold stars round the head). Two dazed ones within 0.85 m BONK: 1 damage each via `damage()` (kills
  score as yours), knock-back, birdie sound. `__shoot.ss.bonk(a, b)`.
- Dancers' torso (`up`) pivots at the hips and carries head and arms (they used to lean away from them). Stacks / tower / rack are stamped into the walk grid.
  Hidden in 1840. Big map label SOUND SYSTEM. Debug `?mode=shoot&debug` -> `__shoot.ss` (people, stacks, W2, UV, pull(), beat(), smoke()).

## Clouds: chance of sun (2026-12-22, branch cloud-chance)
`web/clouds.js` (no DOM, `node tests/test_clouds.mjs`): chance that clouds let the sun through, per minute, from Open-Meteo's
hourly low / mid / high cloud: (1-low)(1-0.7 mid)(1-0.2 high), so stratus = 0 and cirrus alone = 80 %. One value for the
whole city. Opacities set on the sunshine measured at Cointrin, 23 Sept - 22 Dec 2026 (572 h): 34 % vs 34 % measured, r 0.84;
Open-Meteo's own sunshine_duration is far too sunny there (54 %, r 0.68). `node tools/check_clouds.mjs` redoes the check
(needs both hosts; Open-Meteo's shared-address limits are often hit from the cloud container, best right after the hour). Around now it is blended with the sunshine measured at
Cointrin (SMN `sre000z0`, minutes in the last 10; fades out over 1 h, ignored with the sun below 8 degrees).
- app.js: `chance()` fills CH / CHSUM; each mode gets `chance` (at arrival, or when the sun comes back) and `exp` (expected
  minutes = sum of the chance over the unbroken sun after arrival). "Plus de soleil" and the best mode rank on `exp`, then on
  shadow-only `cont`. The "Soleil restant" filter stays shadow-only (else an overcast day empties the list); a separate slider
  "Chance de soleil a l'arrivee" filters on clouds. Map / 3D colours stay sun / shade.
- No forecast for the date (> ~16 days ahead, offline): shadows only, the header says so, the slider has no effect.

## Cloud shadows on the 3D city (2026-12-22, branch cloud-shadows)
`web/cloudshadow.js`: made-up clouds whose shadows drift over the normal 3D view (both styles), never in the games (`setGame` turns
them off). From the forecast come only the shaded share of the ground (1 - chance of sun, split into patches and an even veil for
high cloud), and the wind (10 m wind x1.8, run 12x faster than real time, at least 1.5 m/s). Not the position of real clouds; the
terrace dots and sun times do not use it.
- Field = two samples of one tileable, rank-equalised noise texture at different scales and speeds; `thresholdFor(cover)` solves
  the threshold so that the mean shade equals the cover (`node tests/test_cloudshadow.mjs`, within 4 points).
- `patch(material)` (called from view3d `assignLayers`) wraps every MeshToonMaterial's onBeforeCompile and dims only the
  directional light (20 % kept under a cloud), so building shade stays right; new lit materials must be MeshToon to get clouds.
- HUD chip "Nuages 45 %" shows the shaded share and hides / shows them (localStorage `clouds3d`); hidden without a forecast.
  Still with prefers-reduced-motion.

## Inside L'Usine (2026-12-22, branch usine-interior)
`web/usine.js` (shooter, hooks next to the sound system's as `US`): place des Volontaires 4 can be entered by two doors, the stone
arch on the place ("place": hall, stairs, 1st floor) and a red door on the river side ("rez"). The rooms are at their real place
in the city, in a local frame: u = metres in from the façade on the place, v = metres south of its middle, y above the ground
floor; 1st floor `F1` = 5.3 m (`W2`/`UV` convert). While you are inside, the drawn block is taken out with `hideBlocks` (the
wrapper in shooter.js keeps Artamis's hidden blocks too), so the Makhno's windows show the real street and daylight.
- Rooms: `hall` (stairs, corridor), `makhno` (bar along the façade + concert room at the south end; Moloko became La Makhno in 2013,
  closed 2023), `zoo` (glass roof, projections, DJ behind lit triangles), `rez` (airlock with
  ticket hatch, bar, stage). Exact: the Rez stage (7.86 x 5.70 x 0.92 m, 3.5 m clearance) from the venue's technical rider;
  room positions follow usine.ch/espaces and culture-accessible.ch. Room sizes, ceilings, the stairs' form and the Makhno's
  counter / partition are estimates.
- Walking inside is usine.js's own (`floors`, `solids`, `US.ok`, `feet`), not the shooter's grid. No villains, no weapons
  (class `indoors`); a bar gives +30 HP every 20 s. Crowds are instanced and step aside. Own lamps per room (MeshBasicMaterial
  patched in onBeforeCompile), WebAudio per room (Rez punk 172 BPM, Zoo techno 128, Makhno skank 92, hall = muffled Zoo).
- `web/graffiti.js` (2026-12-22, after photos on usine.ch): all paint, stickers, gig posters and menus on 2D canvases, written with pen
  strokes (`GLYPH`), not fonts. `wall(w, h, {black, density, k, say})` = tagged wall (`black` = share painted black, clear above),
  `menuMakhno` follows the photo of the real drinks board, `menuRez` / `menuZoo` are made up (no photo found). Tags are invented words.
  Seb: no club names over doors or behind bands, no labels or banners saying what a room is; the only text signs left are WC and SORTIE.
- Hidden in 1840. Debug `?mode=shoot&debug` -> `__shoot.us`: enter('place'|'rez'), leave(), put(u, v, h), at(), step(du, dv), DOORS.

## Granny mirror on the rue de Saint-Jean (2026-12-22, branch granny-mirror; moved from Bel-Air the same day)
`web/granny.js` (shooter, hooks next to the sound system's): a gilt mirror (glass 1.7 x 2.3 m) on a south-facing façade of the
rue de Saint-Jean (`SPOT`, scene 864.2/1821.9; snapped at run time to the nearest `X.blocks` edge with open ground in front).
It is a real mirror, except that you are an old granny in it (bun, thick glasses, shawl, slippers, cane, handbag).
- Reflection: the eye is mirrored behind the wall and `cam` looks out through the glass with an off-axis frustum fitted to
  the glass (near plane = the glass), rendered to `rt` with `renderer` (new in view3d's gameCtx), shadow map frozen. The glass
  shader flips u and redoes the ink outline from the target's depth. Only within 24 m, in front and on screen.
- Cost: v1 redrew the whole city (2.6 M triangles, 1.5 M of them LineSegments2 outlines) and crashed Seb's Mac (never
  reproduced headless). Now `listSkips()` leaves out every LineSegments2, the merged city meshes (`X.isCity`; a local
  `prisms` copy of the blocks within 260 m stands in) and meshes > 150 m away; no MSAA; 30 Hz at most, halved whenever
  the game averages > 40 ms a frame; an exception turns the glass grey instead of stopping the game.
- The granny is visible only during that pass (the first-person weapon is hidden in it). `pose()` copies yaw, pitch, walking,
  recoil and melee swings; she holds `vm`'s geometry, except the Les Paul, worn across the apron without cane or bag.
- Looking at yourself within 4.5 m pops a line (`LINES`) with a quavering voice. Hidden in 1840. Map label MIROIR.
- Debug: `?mode=shoot&debug` -> `__shoot.mi` (teleport(distance, side), granny, reflect, wall, skips(), pace()).
