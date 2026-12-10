"""Per-appliance summaries for the homeowner's Appliances page.

    python3 -m usage.appliances

For each replay home, reads its full 8-second file and its report file
(web/data/report_<home>.json, from usage.report) and writes
web/data/appliances_<home>.json: for every appliance its energy a day, uses a
week, energy per use, idle draw, share in the evening peak, when in the week it
runs, and its average day week by week.

Also writes web/data/appliance_types.json from the hourly files of all 20 homes
(data/hourly, from usage.hourly): each kind of appliance (kettle, washing
machine, ...) with the energy a day of every home that has one, so a home can
see where it sits.

Only complete days (at least 90% recorded) count; frozen readings are missing data.
"""

from __future__ import annotations

import argparse
import json
import re
from collections import defaultdict
from concurrent.futures import ProcessPoolExecutor
from datetime import date, timedelta
from pathlib import Path

from .days import is_background, uses_by_day
from .homes import APPLIANCES, REPLAY_HOMES
from .hourly_files import daily_totals
from .readings import MAX_GAP, drop_frozen, read_days
from .rules import FULL

PEAK = (16, 19)  # the evening peak, as on the supplier page
MIN_DAYS = 30  # complete days a home needs before its appliance joins the comparison
WEEK_DAYS = 4  # complete days a week needs before it gets a point

# Kinds of appliance, so the same thing compares across homes whatever each home called it.
# First match wins; order matters (washer-dryer before washing machine, fridge-freezer before fridge).
TYPES = [
    ("Washer-dryer", ("washer-dryer",)),
    ("Washing machine", ("washing machine",)),
    ("Tumble dryer", ("tumble dryer",)),
    ("Dishwasher", ("dishwasher",)),
    ("Fridge-freezer", ("fridge-freezer",)),
    ("Fridge", ("fridge",)),
    ("Freezer", ("freezer",)),
    ("Kettle", ("kettle",)),
    ("Toaster", ("toaster",)),
    ("Microwave", ("microwave",)),
    ("TV", ("tv",)),
    ("Computer", ("computer",)),
    ("Hi-fi", ("hi-fi",)),
    ("Electric heater", ("electric heater",)),
]


def kind(name):
    """The kind of appliance a plug's name describes ("Garage fridge" is a Fridge), or None."""
    low = name.lower()
    for k, words in TYPES:
        if any(w in low for w in words):
            return k
    return None


def quartiles(values):
    """(lower quartile, median, upper quartile) of a list, or None when it is empty."""
    v = sorted(values)
    if not v:
        return None
    at = lambda q: v[min(len(v) - 1, int(q * len(v)))]
    return at(0.25), at(0.5), at(0.75)


def monday(d):
    return d - timedelta(days=d.weekday())


# ---------- one replay home ----------

def from_report(report):
    """Energy a day, uses a week and the weekly series per appliance, from a report file's complete days."""
    n = len(report["appliances"])
    full = [d for d in report["days"] if d[1] >= FULL]
    weeks = defaultdict(list)
    for d in full:
        weeks[monday(date.fromisoformat(d[0]))].append(d)
    out = []
    for i, a in enumerate(report["appliances"]):
        kwh_day = sum(d[3][i] for d in full) / len(full)
        runs = None if a["background"] else sum(d[4][i] or 0 for d in full) / len(full) * 7
        weekly = [[w.isoformat(), round(sum(d[3][i] for d in ds) / len(ds), 3) if len(ds) >= WEEK_DAYS else None]
                  for w, ds in sorted(weeks.items())]
        out.append({"kwh_day": round(kwh_day, 3), "runs_week": None if runs is None else round(runs, 1), "weekly": weekly})
    return len(full), out, n


def from_readings(path, names):
    """When each appliance runs, its runs' energy, idle draw and evening-peak share, from the 8-second file.

    names: [(plug, name)]. Returns one dict per appliance.
    """
    k = len(names)
    week = [[[0.0] * 24 for _ in range(7)] for _ in range(k)]  # Wh by weekday and hour
    weekdays = [0] * 7
    starts = [[0] * 24 for _ in range(k)]
    run_wh = [[] for _ in range(k)]
    idle = [[] for _ in range(k)]
    peak = [0.0] * k
    total = [0.0] * k
    clean = ((day, drop_frozen(rows)) for day, rows in read_days(path, None))
    for day, rows, uses in uses_by_day(clean, [(c, n) for c, n in names if not is_background(n)]):
        secs = sum(b[1] - a[1] for a, b in zip(rows, rows[1:]) if 0 < b[1] - a[1] <= MAX_GAP)
        if secs < FULL * 86400:
            continue
        wd = date.fromisoformat(day).weekday()
        weekdays[wd] += 1
        for a, b in zip(rows, rows[1:]):
            dt = b[1] - a[1]
            if not 0 < dt <= MAX_GAP:
                continue
            hr = min(23, a[0] // 3600)
            for i, (c, _) in enumerate(names):
                wh = a[2][c] * dt / 3600
                week[i][wd][hr] += wh
                total[i] += wh
                if PEAK[0] <= hr < PEAK[1]:
                    peak[i] += wh
        for i, (c, n) in enumerate(names):
            powers = sorted(r[2][c] for r in rows)
            idle[i].append(powers[len(powers) // 10])  # the same standby level the run finder uses
            if not is_background(n):
                for ev in uses[c]:
                    starts[i][min(23, ev["start"] // 3600)] += 1
                    run_wh[i].append(ev["wh"])
    out = []
    for i in range(k):
        q = quartiles(run_wh[i])
        out.append({
            "week": [[round(week[i][wd][h] / weekdays[wd], 1) if weekdays[wd] else None for h in range(24)] for wd in range(7)],
            "starts": starts[i],
            "wh_per_run": None if q is None else [round(x) for x in q],
            "idle_w": quartiles(idle[i])[1] if idle[i] else None,
            "peak_share": round(peak[i] / total[i], 3) if total[i] else None,
        })
    return sum(weekdays), out


def build_home(home, raw, data):
    names = [(c, n) for c, n in enumerate(APPLIANCES[home], 1) if n]
    report = json.loads((Path(data) / f"report_{home}.json").read_text())
    assert [a["name"] for a in report["appliances"]] == [n for _, n in names], "report and homes.py disagree"
    full, by_report, _ = from_report(report)
    full_readings, by_readings = from_readings(Path(raw) / f"CLEAN_House{home}.csv.gz", names)
    apps = [{"name": n, "kind": kind(n), "background": is_background(n), **r, **x}
            for (_, n), r, x in zip(names, by_report, by_readings)]
    payload = {"home": home, "complete_days": full, "first": report["days"][0][0], "last": report["days"][-1][0],
               "peak": list(PEAK), "appliances": apps}
    f = Path(data) / f"appliances_{home}.json"
    f.write_text(json.dumps(payload, separators=(",", ":")))
    return home, full, full_readings, f.stat().st_size // 1024


# ---------- every home, by kind of appliance ----------

def home_kwh_day(path, names):
    """{plug: average kWh on complete days} and the number of complete days, from an hourly file."""
    totals = daily_totals(path)
    full = [wh for secs, wh in totals.values() if secs >= FULL * 86400]
    if not full:
        return {}, 0
    return {c: sum(wh[c] for wh in full) / len(full) / 1000 for c, _ in names}, len(full)


def one_row_per_kind(home, names, per_plug, days):
    """A home's plugs grouped by kind, so a home with two freezers is one home with 'plugs': 2."""
    rows = {}
    for c, n in names:
        r = rows.setdefault(kind(n), {"home": home, "names": [], "plugs": 0, "kwh_day": 0.0, "days": days})
        r["names"].append(n)
        r["plugs"] += 1
        r["kwh_day"] += per_plug[c]
    for r in rows.values():
        r["name"] = " + ".join(r.pop("names"))
        r["kwh_day"] = round(r["kwh_day"], 3)
    return rows


def build_kinds(hourly, data):
    kinds = defaultdict(list)
    for path in sorted(Path(hourly).glob("house_*.csv.gz"), key=lambda p: int(re.search(r"\d+", p.name).group())):
        home = int(re.search(r"\d+", path.name).group())
        names = [(c, n) for c, n in enumerate(APPLIANCES[home], 1) if n and kind(n)]
        per_plug, days = home_kwh_day(path, names)
        if days < MIN_DAYS:
            continue
        for k, row in one_row_per_kind(home, names, per_plug, days).items():
            kinds[k].append(row)
    payload = {"rule": f"homes with at least {MIN_DAYS} complete days; complete = at least {int(FULL * 100)}% recorded; "
                       "a home with two of a kind counts once, their energy added",
               "kinds": {k: sorted(v, key=lambda x: x["kwh_day"]) for k, v in kinds.items()}}
    f = Path(data) / "appliance_types.json"
    f.write_text(json.dumps(payload, separators=(",", ":")))
    return {k: len(v) for k, v in payload["kinds"].items()}


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    p.add_argument("--raw", default="data/raw")
    p.add_argument("--hourly", default="data/hourly")
    p.add_argument("--out", default="web/data")
    a = p.parse_args(argv)
    print("kinds:", build_kinds(a.hourly, a.out))
    with ProcessPoolExecutor(len(REPLAY_HOMES)) as ex:
        for home, full, full_readings, kb in ex.map(build_home, REPLAY_HOMES, [a.raw] * 3, [a.out] * 3):
            print(f"house {home}: {full} complete days in the report, {full_readings} from the readings, {kb} KB")


if __name__ == "__main__":
    main()
