"""Write web/data/sky/skyline.json: the 360° terrain skyline seen from the 3D scene centre, in three
distance bands (near < 12 km: Salève; mid < 35 km: Jura, Voirons; far: Alps), from Copernicus GLO-30 tiles
N45-N46 E005-E007. Usage: python tools/skyline.py <folder of COP tifs> web/data/sky/skyline.json
Needs numpy, tifffile, imagecodecs."""
# 360° terrain skyline seen from the scene centre, from Copernicus GLO-30 tiles in argv[1].
import sys, json, math, glob, numpy as np, tifffile
src, out = sys.argv[1], sys.argv[2]
tiles = {}
for f in glob.glob(f"{src}/*.tif"):
    n = f.split("_10_")[1]; lat = int(n[1:3]); lon = int(n[8:11])
    tiles[(lat, lon)] = tifffile.imread(f).astype(np.float32)
def h(lat, lon):
    la, lo = math.floor(lat), math.floor(lon); a = tiles.get((la, lo))
    if a is None: return np.nan
    ny, nx = a.shape; y = (la + 1 - lat) * ny - 0.5; x = (lon - lo) * nx - 0.5
    i = min(max(int(y), 0), ny - 2); j = min(max(int(x), 0), nx - 2); v = y - i; u = x - j
    return (a[i, j] * (1 - u) + a[i, j + 1] * u) * (1 - v) + (a[i + 1, j] * (1 - u) + a[i + 1, j + 1] * u) * v
# scene centre (LV95 2500000/1118000) -> WGS (swisstopo approx)
E, N = 2500000, 1118000
y, x = (E - 2600000) / 1e6, (N - 1200000) / 1e6
lon = (2.6779094 + 4.728982 * y + 0.791484 * y * x + 0.1306 * y * x * x - 0.0436 * y ** 3) * 100 / 36
lat = (16.9023892 + 3.238272 * x - 0.270978 * y * y - 0.002528 * x * x - 0.0447 * y * y * x - 0.014 * x ** 3) * 100 / 36
h0 = h(lat, lon) + 25          # a viewer a few floors up
Re = 6371000 / 0.87            # earth curvature with standard refraction
ds = np.concatenate([np.arange(1500, 10000, 60), np.arange(10000, 150000, 150)])
far, near, mid = [], [], []
for k in range(720):
    az = math.radians(k / 2); best = bn = bm = -5.0
    for d in ds:
        la = lat + d * math.cos(az) / 111320; lo = lon + d * math.sin(az) / (111320 * math.cos(math.radians(lat)))
        z = h(la, lo)
        if not np.isfinite(z): break
        e = math.degrees(math.atan((z - h0 - d * d / (2 * Re)) / d))
        if d >= 35000: best = max(best, e)
        if d < 12000: bn = max(bn, e)
        elif d < 35000: bm = max(bm, e)
    far.append(round(best, 2)); mid.append(round(bm, 2)); near.append(round(bn, 2))
json.dump({"step": 0.5, "lat": round(lat, 5), "lon": round(lon, 5), "eye": round(float(h0), 1), "bands_m": [12000, 35000], "near": near, "mid": mid, "far": far}, open(out, "w"), separators=(",", ":"))
print(lat, lon, h0, max(far), far.index(max(far)) / 2, min(far))
