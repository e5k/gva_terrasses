"""Horizon profiles: for every sample point and azimuth, the elevation angle of the skyline.

near field : LiDAR DSM (buildings, trees) up to cfg.near_radius
far field  : coarse DEM with earth curvature + refraction (Jura, Saleve, Alps), per terrace
A point is sunlit when sun_elevation > horizon[azimuth].
"""
from __future__ import annotations

import math

import numpy as np
from numba import njit, prange

from .common import log

EARTH_R = 6371000.0
REFRACTION_K = 0.13


@njit(parallel=True, fastmath=True, cache=True)
def _near(px, py, pz, skip, dsm, x0, y0, res, az, R, zmax, out):
    H, W = dsm.shape
    for i in prange(px.shape[0]):
        for a in range(az.shape[0]):
            th = az[a] * math.pi / 180.0
            sx, sy = math.sin(th), math.cos(th)
            best = -10.0
            d = 0.5
            while d <= R:
                c = int((px[i] + sx * d - x0) / res)
                r = int((y0 - (py[i] + sy * d)) / res)
                if c < 0 or r < 0 or c >= W or r >= H:
                    break
                h = dsm[r, c]
                if d <= skip[i] and h - pz[i] > 2.0:
                    h = np.nan    # roof edge right above the point (2.5D overhang): rays pass under it
                if h == h:
                    t = (h - pz[i]) / d
                    if t > best:
                        best = t
                if (zmax - pz[i]) / d <= best:
                    break
                if d < 20.0:
                    d += 0.5
                elif d < 100.0:
                    d += 1.0
                else:
                    d += 2.0
            out[i, a] = best


@njit(parallel=True, fastmath=True, cache=True)
def _far(px, py, pz, dem, x0, y0, res, az, r0, R, zmax, out):
    H, W = dem.shape
    k = (1.0 - REFRACTION_K) / (2.0 * EARTH_R)
    for i in prange(px.shape[0]):
        for a in range(az.shape[0]):
            th = az[a] * math.pi / 180.0
            sx, sy = math.sin(th), math.cos(th)
            best = -10.0
            d = r0
            while d <= R:
                c = int((px[i] + sx * d - x0) / res)
                r = int((y0 - (py[i] + sy * d)) / res)
                if c < 0 or r < 0 or c >= W or r >= H:
                    break
                h = dem[r, c]
                if h == h:
                    t = (h - d * d * k - pz[i]) / d
                    if t > best:
                        best = t
                if (zmax - pz[i]) / d <= best:
                    break
                d += res
            out[i, a] = best


def sample_points(poly, spacing, max_pts, obstacles=None, seed=0):
    """Grid points inside a terrace polygon (LV95), minus building footprints."""
    import shapely
    minx, miny, maxx, maxy = poly.bounds
    xs = np.arange(minx + spacing / 2, maxx, spacing)
    ys = np.arange(miny + spacing / 2, maxy, spacing)
    X, Y = np.meshgrid(xs, ys)
    X, Y = X.ravel(), Y.ravel()
    m = shapely.contains_xy(poly, X, Y)
    if obstacles is not None and not obstacles.is_empty:
        m &= ~shapely.contains_xy(obstacles, X, Y)
    X, Y = X[m], Y[m]
    if len(X) == 0:
        p = poly.representative_point()
        return np.array([p.x]), np.array([p.y])
    if len(X) > max_pts:  # farthest-point subsample -> even spread
        rng = np.random.default_rng(seed)
        sel = [int(rng.integers(len(X)))]
        dmin = np.hypot(X - X[sel[0]], Y - Y[sel[0]])
        for _ in range(max_pts - 1):
            j = int(dmin.argmax())
            sel.append(j)
            dmin = np.minimum(dmin, np.hypot(X - X[j], Y - Y[j]))
        X, Y = X[sel], Y[sel]
    return X, Y


def compute(px, py, pz, cx, cy, cz, owner, dsm, far, cfg, skip=None):
    """Return uint8 array (n_points, n_az): horizon angle in half-degrees (0..180).

    skip: per point, horizontal distance (m) within which high DSM cells are ignored. A 2.5D DSM
    can't represent overhangs: a terrace strip under the eaves of a 20 m façade sits "inside" the
    roof column and would be in shade all day, although any sun below ~80° passes under the eave."""
    az = np.arange(cfg.az_min, cfg.az_max + 1, dtype=np.float64)
    n = len(px)
    near = np.empty((n, len(az)), np.float64)
    zmax = float(np.nanmax(dsm.a))
    log(f"horizon: {n} points x {len(az)} azimuths (near field, R={cfg.near_radius:.0f} m) ...")
    if skip is None:
        skip = np.zeros(n)
    _near(px.astype(np.float64), py.astype(np.float64), pz.astype(np.float64), skip.astype(np.float64),
          dsm.a, dsm.x0, dsm.y0, dsm.res, az, cfg.near_radius, zmax, near)
    tan = near
    if far is not None:
        log(f"horizon: far field for {len(cx)} terraces (R={cfg.far_radius / 1000:.0f} km) ...")
        ft = np.empty((len(cx), len(az)), np.float64)
        _far(cx.astype(np.float64), cy.astype(np.float64), cz.astype(np.float64),
             far.a, far.x0, far.y0, far.res, az, float(cfg.near_radius), cfg.far_radius,
             float(np.nanmax(far.a)), ft)
        tan = np.maximum(near, ft[owner])
    ang = np.degrees(np.arctan(tan))
    q = np.clip(np.round(ang * 2), 0, 180).astype(np.uint8)
    return q
