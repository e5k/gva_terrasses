"""Swiss GTFS -> compact connection lists for the area (one file per day type)."""
from __future__ import annotations

import datetime as dt
import io
import zipfile

import numpy as np
import pandas as pd
import pyarrow as pa
import pyarrow.compute as pc
import pyarrow.csv as pv
from scipy.spatial import cKDTree

from .common import TO_LV95, log


def _read_small(zf, name, cols=None):
    with zf.open(name) as f:
        df = pd.read_csv(f, dtype=str, keep_default_na=False, encoding="utf-8-sig")
    df.columns = [c.strip().lstrip("﻿") for c in df.columns]
    return df[cols] if cols else df


def _secs(s):
    p = s.str.split(":", expand=True).astype(int)
    return p[0] * 3600 + p[1] * 60 + p[2]


def mode_of(rt):
    rt = int(rt)
    if rt in (0,) or 900 <= rt < 1000:
        return "tram"
    if rt in (1,) or rt == 401 or rt == 402:
        return "metro"
    if rt in (2,) or 100 <= rt < 200 or rt in (400, 403, 404, 405):
        return "train"
    if rt in (4,) or 1000 <= rt < 1300:
        return "boat"
    if rt in (5, 6, 7, 12) or 1300 <= rt < 1500:
        return "cable"
    return "bus"


def active_services(zf, d: dt.date):
    names = set(zf.namelist())
    on = set()
    ymd = d.strftime("%Y%m%d")
    if "calendar.txt" in names:
        cal = _read_small(zf, "calendar.txt")
        day = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"][d.weekday()]
        m = (cal[day] == "1") & (cal["start_date"] <= ymd) & (cal["end_date"] >= ymd)
        on |= set(cal.loc[m, "service_id"])
    if "calendar_dates.txt" in names:
        cd = _read_small(zf, "calendar_dates.txt")
        cd = cd[cd["date"] == ymd]
        on |= set(cd.loc[cd["exception_type"] == "1", "service_id"])
        on -= set(cd.loc[cd["exception_type"] == "2", "service_id"])
    return on


def service_range(zf):
    names = set(zf.namelist())
    lo, hi = [], []
    if "calendar.txt" in names:
        cal = _read_small(zf, "calendar.txt")
        lo += list(cal["start_date"])
        hi += list(cal["end_date"])
    if "calendar_dates.txt" in names:
        cd = _read_small(zf, "calendar_dates.txt")
        lo += list(cd["date"])
        hi += list(cd["date"])
    p = lambda s: dt.datetime.strptime(s, "%Y%m%d").date()  # noqa: E731
    return p(min(lo)), p(max(hi))


def pick_dates(zf, today: dt.date, explicit=None):
    """A representative weekday (Tue-Thu), Saturday and Sunday inside the feed's validity."""
    if explicit:
        out = {}
        for s in explicit:
            d = dt.date.fromisoformat(s)
            k = "sat" if d.weekday() == 5 else "sun" if d.weekday() == 6 else "wd"
            out[k] = d
        return out
    lo, hi = service_range(zf)
    start = min(max(today, lo), hi)
    out = {}
    for i in range(0, 21):
        d = start + dt.timedelta(days=i)
        if d > hi:
            break
        k = "sat" if d.weekday() == 5 else "sun" if d.weekday() == 6 else ("wd" if d.weekday() in (1, 2, 3) else None)
        if k and k not in out:
            out[k] = d
    return out


def build_transit(zip_path, net_bounds, graph, csr, today, terr_nodes, terr_snap, explicit_dates=None,
                  t_min=4 * 3600, t_max=26 * 3600):
    """Return (transit_meta, {daytype: conns_dict}, egress per terrace)."""
    zf = zipfile.ZipFile(zip_path)
    stops = _read_small(zf, "stops.txt")
    for c in ("location_type", "parent_station"):
        if c not in stops:
            stops[c] = ""
    stops["stop_lat"] = stops["stop_lat"].astype(float)
    stops["stop_lon"] = stops["stop_lon"].astype(float)
    x, y = TO_LV95.transform(stops["stop_lon"].values, stops["stop_lat"].values)
    stops["x"], stops["y"] = x, y
    e1, n1, e2, n2 = net_bounds
    inside = (stops.x >= e1) & (stops.x <= e2) & (stops.y >= n1) & (stops.y <= n2)
    area = stops[inside].copy()
    # collapse platforms onto their parent station
    area["key"] = np.where(area["parent_station"] != "", area["parent_station"], area["stop_id"])
    st_by_id = stops.set_index("stop_id")
    keys = sorted(set(area["key"]))
    key_rows = []
    for k in keys:
        if k in st_by_id.index:
            r = st_by_id.loc[k]
            if isinstance(r, pd.DataFrame):
                r = r.iloc[0]
            key_rows.append((k, r["stop_name"], r["x"], r["y"]))
        else:
            r = area[area.key == k].iloc[0]
            key_rows.append((k, r["stop_name"], r["x"], r["y"]))
    S = pd.DataFrame(key_rows, columns=["key", "name", "x", "y"])
    # snap stops to the street graph
    tree = cKDTree(np.c_[graph["x"], graph["y"]])
    d, node = tree.query(np.c_[S.x, S.y])
    S["node"], S["snap"] = node, d
    S = S[S.snap < 300].reset_index(drop=True)
    kidx = {k: i for i, k in enumerate(S.key)}
    plat2idx = {sid: kidx[k] for sid, k in zip(area.stop_id, area.key) if k in kidx}
    log(f"transit: {len(S)} stops in area")

    # ---- walking: stops <-> terraces, stop <-> stop footpaths
    from scipy.sparse.csgraph import dijkstra
    uniq = np.unique(S.node.values)
    pos = {n: i for i, n in enumerate(uniq)}
    egress = [[] for _ in terr_nodes]
    foot = []
    terr_nodes = np.asarray(terr_nodes)
    for c0 in range(0, len(uniq), 64):
        chunk = uniq[c0:c0 + 64]
        D = dijkstra(csr, directed=False, indices=chunk, limit=800.0)
        for si, row in S.iterrows():
            j = pos[row.node] - c0
            if not (0 <= j < len(chunk)):
                continue
            dd = D[j]
            # stop -> terrace
            dt_ = dd[terr_nodes] + row.snap + np.asarray(terr_snap)
            for ti in np.nonzero(dt_ < 750)[0]:
                egress[ti].append((si, int(round(dt_[ti] / 1.33))))
            # stop -> stop
            dstop = dd[S.node.values] + row.snap + S.snap.values
            for sj in np.nonzero(dstop < 400)[0]:
                if sj != si:
                    foot.append((si, int(sj), int(round(dstop[sj] / 1.33))))
    egress = [sorted(e, key=lambda t: t[1])[:12] for e in egress]

    # ---- timetable
    trips = _read_small(zf, "trips.txt", ["route_id", "service_id", "trip_id"])
    routes = _read_small(zf, "routes.txt")
    if "route_short_name" not in routes:
        routes["route_short_name"] = ""
    dates = pick_dates(zf, today, explicit_dates)
    log(f"transit dates: { {k: str(v) for k, v in dates.items()} }")
    act = {k: active_services(zf, d) for k, d in dates.items()}
    all_act = set().union(*act.values()) if act else set()
    trip_ok = trips[trips.service_id.isin(all_act)]
    want_trips = pa.array(trip_ok.trip_id.values, pa.string())
    want_stops = pa.array(list(plat2idx.keys()), pa.string())

    with zf.open("stop_times.txt") as f:
        header = f.readline().decode("utf-8-sig").strip().split(",")
    header = [h.strip().strip('"') for h in header]
    need = ["trip_id", "arrival_time", "departure_time", "stop_id", "stop_sequence"]
    parts = []
    with zf.open("stop_times.txt") as f:
        rd = pv.open_csv(f,
                         read_options=pv.ReadOptions(column_names=header, skip_rows=1, block_size=1 << 26),
                         convert_options=pv.ConvertOptions(include_columns=need,
                                                           column_types={c: pa.string() for c in header}))
        for batch in rd:
            t = pa.Table.from_batches([batch])
            m = pc.and_(pc.is_in(t["stop_id"], value_set=want_stops),
                        pc.is_in(t["trip_id"], value_set=want_trips))
            t = t.filter(m)
            if t.num_rows:
                parts.append(t.to_pandas())
    st = pd.concat(parts, ignore_index=True) if parts else pd.DataFrame(columns=need)
    log(f"transit: {len(st)} stop_times in area")
    st["s"] = st.stop_id.map(plat2idx)
    st["seq"] = st.stop_sequence.astype(int)
    st["arr"] = _secs(st.arrival_time)
    st["dep"] = _secs(st.departure_time)
    st = st.sort_values(["trip_id", "seq"])
    nxt = st.shift(-1)
    same = nxt.trip_id == st.trip_id
    con = pd.DataFrame({"trip_id": st.trip_id[same], "a": st.s[same], "b": nxt.s[same].astype(int),
                        "dep": st.dep[same], "arr": nxt.arr[same].astype(int)})
    con = con[(con.a != con.b) & (con.dep >= t_min) & (con.dep <= t_max) & (con.arr >= con.dep)]
    con = con.merge(trips, on="trip_id")
    ridx = {r: i for i, r in enumerate(routes.route_id)}
    route_list = [[str(n or ""), mode_of(t or 3)] for n, t in zip(routes.route_short_name, routes.route_type)]

    days = {}
    used_routes = set()
    for k, d in dates.items():
        c = con[con.service_id.isin(act[k])].sort_values(["dep", "arr"])
        tid = pd.factorize(c.trip_id)[0]
        rr = c.route_id.map(ridx).astype(int).values
        used_routes |= set(rr.tolist())
        flat = np.c_[c.a.values.astype(int), c.b.values, c.dep.values, c.arr.values, tid, rr].ravel()
        days[k] = {"date": str(d), "n": int(len(c)), "c": flat.astype(np.int64).tolist()}
        log(f"transit {k} {d}: {len(c)} connections, {tid.max() + 1 if len(c) else 0} trips")

    meta = {
        "stops": [{"name": r.name, "lon": round(lo, 6), "lat": round(la, 6), "node": int(r.node),
                   "snap": round(float(r.snap), 1)}
                  for r, lo, la in zip(S.itertuples(), *_wgs(S.x.values, S.y.values))],
        "routes": route_list,
        "foot": [v for t in foot for v in t],
        "days": {k: {"date": v["date"], "file": f"transit_{k}.json", "n": v["n"]} for k, v in days.items()},
    }
    return meta, days, egress


def _wgs(x, y):
    from .common import TO_WGS
    lon, lat = TO_WGS.transform(x, y)
    return np.asarray(lon), np.asarray(lat)
