"""Summarise all 20 homes for the energy supplier view.

    python3 -m usage.supplier

Reads data/hourly/house_*.csv.gz and writes web/data/supplier.json: for all
year, winter (Dec-Feb) and summer (Jun-Aug), the average home's demand by hour
of day split into appliance groups, each home's daily energy, and how much
washing runs in the evening peak. Every home counts the same, however long it
was recorded. Only complete hours (at least 54 minutes of readings) are used.
"""

from __future__ import annotations

import argparse
import csv
import gzip
import json
from pathlib import Path

from .homes import APPLIANCES, CATEGORIES, SHIFTABLE, category

MIN_SECONDS = 3240  # an hour with less than this is left out as incomplete
PEAK = range(16, 19)  # 16:00-19:00, the evening "red band" used by many UK network operators
SEASONS = {"all": None, "winter": {12, 1, 2}, "summer": {6, 7, 8}}
GROUPS = [key for key, _, _ in CATEGORIES] + ["unmonitored"]


def read_hourly(path):
    """Yield (hour "YYYY-MM-DD HH", seconds, whole-home Wh, [Wh of plug 1..9])."""
    with gzip.open(path, "rt", newline="") as f:
        for row in csv.DictReader(f):
            yield (row["hour"], float(row["seconds"]), float(row["aggregate_wh"]),
                   [float(row[f"appliance{i}_wh"]) for i in range(1, 10)])


def home_profile(rows, names, months=None):
    """Average power (W) by hour of day for one home, per group.

    names gives the appliance on each of the 9 plugs (None if unknown).
    Returns (complete hours used, [24 dicts of group -> W plus "total"]).
    Whatever the whole-home meter saw beyond the named plugs is "unmonitored".
    """
    plug_group = [category(n) if n else None for n in names]
    secs = [0.0] * 24
    wh = [dict.fromkeys(GROUPS + ["total"], 0.0) for _ in range(24)]
    used = 0
    for hour, seconds, whole, plugs in rows:
        if seconds < MIN_SECONDS or (months and int(hour[5:7]) not in months):
            continue
        h = int(hour[11:13])
        used += 1
        secs[h] += seconds
        wh[h]["total"] += whole
        named = 0.0
        for g, x in zip(plug_group, plugs):
            if g:
                wh[h][g] += x
                named += x
        wh[h]["unmonitored"] += max(whole - named, 0.0)
    profile = [{g: (wh[h][g] / (secs[h] / 3600) if secs[h] else 0.0) for g in wh[h]} for h in range(24)]
    return used, profile


def summarise(profiles):
    """Combine {home: (hours, profile)} into the page's numbers for one season."""
    homes = {k: p for k, (n, p) in profiles.items() if n >= 24 * 7}  # at least a week of hours
    n = len(homes)
    avg = [{g: sum(p[h][g] for p in homes.values()) / n for g in GROUPS + ["total"]} for h in range(24)]

    daily_kwh = sum(a["total"] for a in avg) / 1000
    peak_hour = max(range(24), key=lambda h: avg[h]["total"])
    peak_w = sum(avg[h]["total"] for h in PEAK) / len(PEAK)
    wash_peak_w = sum(avg[h][SHIFTABLE] for h in PEAK) / len(PEAK)
    wash_peak_kwh = sum(avg[h][SHIFTABLE] for h in PEAK) / 1000
    wash_day_kwh = sum(a[SHIFTABLE] for a in avg) / 1000

    rows = []
    for home, p in sorted(homes.items()):
        total = sum(x["total"] for x in p)
        rows.append({
            "home": home,
            "kwh_day": round(total / 1000, 2),
            "peak_share": round(sum(p[h]["total"] for h in PEAK) / total, 3) if total else 0,
            "days": round(profiles[home][0] / 24),
        })
    return {
        "homes_count": n,
        "hours": [{g: round(a[g], 1) for g in a} for a in avg],
        "daily_kwh": round(daily_kwh, 2),
        "peak_hour": peak_hour,
        "peak_w": round(peak_w),
        "shift": {
            "washing_peak_w": round(wash_peak_w),
            "washing_peak_kwh": round(wash_peak_kwh, 3),
            "washing_day_kwh": round(wash_day_kwh, 3),
            "share_of_washing_in_peak": round(wash_peak_kwh / wash_day_kwh, 3) if wash_day_kwh else 0,
            "share_of_peak": round(wash_peak_w / peak_w, 3) if peak_w else 0,
        },
        "homes": rows,
    }


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    p.add_argument("--hourly", default="data/hourly")
    p.add_argument("--out", default="web/data/supplier.json")
    a = p.parse_args(argv)

    rows = {home: list(read_hourly(Path(a.hourly) / f"house_{home}.csv.gz")) for home in APPLIANCES}
    out = {
        "peak": [PEAK.start, PEAK.stop],
        "groups": [{"key": k, "name": name} for k, name, _ in CATEGORIES]
                  + [{"key": "unmonitored", "name": "Not on a monitored plug"}],
        "shiftable": SHIFTABLE,
        "appliances": {str(h): [n for n in names if n] for h, names in APPLIANCES.items()},
        "seasons": {},
    }
    for season, months in SEASONS.items():
        s = summarise({h: home_profile(r, APPLIANCES[h], months) for h, r in rows.items()})
        out["seasons"][season] = s
        sh = s["shift"]
        print(f"{season:6s} {s['homes_count']} homes  {s['daily_kwh']:5.2f} kWh/day  peak {s['peak_hour']:02d}:00  "
              f"16-19 avg {s['peak_w']} W, washing {sh['washing_peak_w']} W ({sh['share_of_peak']:.1%} of it), "
              f"{sh['share_of_washing_in_peak']:.0%} of washing energy runs then")
    Path(a.out).write_text(json.dumps(out, separators=(",", ":")))
    print(f"wrote {a.out} ({Path(a.out).stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
