"""Summarise every recorded day of each replay home for the homeowner report.

    python3 -m usage.report

Reads the full 8-second file of each home in homes.REPLAY_HOMES and writes
web/data/report_<home>.json: for every day, how much of it was recorded, the
whole home's energy, and each appliance's energy and number of runs (found the
same way as in the replay). Frozen readings count as missing. The page groups
the days into weeks and months.
"""

from __future__ import annotations

import argparse
import json
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from .days import events, is_background, uses_by_day
from .homes import APPLIANCES, REPLAY_HOMES
from .readings import MAX_GAP, drop_frozen, read_days


def day_summary(rows, names, uses=None):
    """(share recorded, whole-home kWh, [kWh per appliance], [runs or None], [kWh in those runs or None]).

    names lists the home's named appliances with their plug number: [(plug, name)].
    Runs are counted only for appliances people switch on; background ones get None.
    An appliance's kWh includes its standby; the last list holds only the energy of its
    runs, so "energy per use" is runs' kWh / runs and is not inflated by standby.
    uses: {plug: runs} from uses_by_day, so a use across midnight counts once; without it the
    day's runs are found from its own rows alone.
    """
    secs = 0.0
    wh = [0.0] * 10
    for a, b in zip(rows, rows[1:]):
        dt = b[1] - a[1]
        if 0 < dt <= MAX_GAP:
            secs += dt
            for c in range(10):
                wh[c] += a[2][c] * dt / 3600
    kwh = [round(wh[c] / 1000, 3) for c, _ in names]
    found = [None if is_background(n) else uses[c] if uses is not None else events(rows, c, n) for c, n in names]
    runs = [None if e is None else len(e) for e in found]
    run_kwh = [None if e is None else round(sum(r["wh"] for r in e) / 1000, 3) for e in found]
    return round(secs / 86400, 3), round(wh[0] / 1000, 3), kwh, runs, run_kwh


def build(home, raw, out):
    names = [(c, n) for c, n in enumerate(APPLIANCES[home], 1) if n]
    days = []
    clean = ((day, drop_frozen(rows)) for day, rows in read_days(Path(raw) / f"CLEAN_House{home}.csv.gz", None))
    for day, rows, uses in uses_by_day(clean, [(c, n) for c, n in names if not is_background(n)]):
        days.append([day, *day_summary(rows, names, uses)])
    payload = {
        "home": home,
        "appliances": [{"name": n, "background": is_background(n)} for _, n in names],
        "days": days,
    }
    f = Path(out) / f"report_{home}.json"
    f.write_text(json.dumps(payload, separators=(",", ":")))
    full = sum(1 for d in days if d[1] >= 0.9)
    return home, len(days), full, days[0][0], days[-1][0], f.stat().st_size // 1024


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    p.add_argument("--raw", default="data/raw")
    p.add_argument("--out", default="web/data")
    a = p.parse_args(argv)
    Path(a.out).mkdir(parents=True, exist_ok=True)
    with ProcessPoolExecutor(len(REPLAY_HOMES)) as ex:
        for home, n, full, first, last, kb in ex.map(build, REPLAY_HOMES, [a.raw] * 3, [a.out] * 3):
            print(f"house {home}: {n} days ({full} at least 90% recorded), {first} → {last}, {kb} KB")


if __name__ == "__main__":
    main()
