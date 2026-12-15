"""Mosaic DSM / DTM / far-field DEM into in-memory grids (LV95)."""
from __future__ import annotations

import glob
import os
from dataclasses import dataclass

import numpy as np
import rasterio
from rasterio.enums import Resampling
from rasterio.merge import merge
from rasterio.transform import from_origin
from rasterio.warp import reproject

from .common import RAW, Config, log


@dataclass
class Grid:
    a: np.ndarray      # float32, nan = nodata, row 0 = north
    x0: float          # west edge
    y0: float          # north edge
    res: float

    def sample(self, x, y):
        """Nearest-pixel lookup, nan outside."""
        x = np.asarray(x, float)
        y = np.asarray(y, float)
        c = np.floor((x - self.x0) / self.res).astype(np.int64)
        r = np.floor((self.y0 - y) / self.res).astype(np.int64)
        H, W = self.a.shape
        ok = (c >= 0) & (r >= 0) & (c < W) & (r < H)
        out = np.full(x.shape, np.nan, np.float32)
        out[ok] = self.a[r[ok], c[ok]]
        return out


def _files(folder):
    fs = sorted(glob.glob(os.path.join(folder, "**", "*.tif"), recursive=True))
    fs += sorted(glob.glob(os.path.join(folder, "**", "*.tiff"), recursive=True))
    if not fs:
        raise FileNotFoundError(f"no GeoTIFFs in {folder}")
    return fs


def mosaic_lv95(folder, bounds, res):
    """Merge LV95 GeoTIFF tiles, cropped to bounds, resampled to res (max for DSM-safe downsampling)."""
    srcs = [rasterio.open(f) for f in _files(folder)]
    try:
        crs = srcs[0].crs
        if crs is not None and crs.to_epsg() not in (2056, None):
            log(f"  warning: {folder} CRS is {crs}, expected EPSG:2056")
        nat = abs(srcs[0].res[0])
        arr, tr = merge(srcs, bounds=bounds, res=nat, nodata=np.nan, dtype="float32")
    finally:
        for s in srcs:
            s.close()
    a = arr[0].astype(np.float32)
    a[a < -100] = np.nan
    g = Grid(a, tr.c, tr.f, abs(tr.a))
    if g.res < res - 1e-6:  # block-max downsample (keeps thin obstacles)
        k = int(round(res / g.res))
        H, W = (a.shape[0] // k) * k, (a.shape[1] // k) * k
        a2 = np.nanmax(a[:H, :W].reshape(H // k, k, W // k, k), axis=(1, 3))
        g = Grid(a2.astype(np.float32), g.x0, g.y0, g.res * k)
    return g


def load_dsm(cfg: Config, res=0.5):
    folder = cfg.dsm_dir or str(RAW / "dsm")
    g = mosaic_lv95(folder, cfg.dsm_bounds, res)
    log(f"DSM {g.a.shape} @ {g.res} m, nan={np.isnan(g.a).mean():.1%}")
    return g


def load_dtm(cfg: Config, res=2.0):
    folder = cfg.dtm_dir or str(RAW / "dtm")
    g = mosaic_lv95(folder, cfg.net_bounds, res)
    log(f"DTM {g.a.shape} @ {g.res} m")
    return g


def load_far(cfg: Config):
    """Reproject Copernicus (EPSG:4326) tiles onto an LV95 grid around the area."""
    files = _files(RAW / "far")
    e1, n1, e2, n2 = cfg.bbox
    r, res = cfg.far_radius, cfg.far_res
    x0, y1 = e1 - r, n2 + r
    W = int((e2 - e1 + 2 * r) / res)
    H = int((n2 - n1 + 2 * r) / res)
    dst = np.full((H, W), np.nan, np.float32)
    srcs = [rasterio.open(f) for f in files]
    try:
        arr, tr = merge(srcs, nodata=np.nan, dtype="float32")
        reproject(arr[0], dst, src_transform=tr, src_crs=srcs[0].crs or "EPSG:4326",
                  dst_transform=from_origin(x0, y1, res, res), dst_crs="EPSG:2056",
                  src_nodata=np.nan, dst_nodata=np.nan, resampling=Resampling.bilinear)
    finally:
        for s in srcs:
            s.close()
    log(f"far DEM {dst.shape} @ {res} m, coverage={(~np.isnan(dst)).mean():.0%}")
    return Grid(dst, x0, y1, res)
