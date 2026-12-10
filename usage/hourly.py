"""Turn REFIT's 8-second power readings into hourly energy per appliance.

    python3 -m usage.hourly --src path/to/CLEAN_REFIT_081116

Writes data/hourly/house_<n>.csv.gz: one row per hour with how many seconds
of readings it holds and the energy (Wh) of the whole house and each plug.
Frozen readings (every channel stuck for 10 minutes or more) count as missing.
Standard library only; homes are processed in parallel.
"""

from __future__ import annotations

import argparse
import csv
import gzip
import re
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from .readings import frozen_free

MAX_GAP = 120  # seconds; a longer gap between readings counts as missing data
CHANNELS = 10  # Aggregate + Appliance1..9


def hourly(rows):
    """Integrate power over time, hour by hour.

    rows yields (local_time "YYYY-MM-DD HH:MM:SS", unix seconds, [10 powers in W], issue flag).
    Each reading's power is held until the next reading (at most MAX_GAP s) and
    counted in the hour the reading was taken. Returns {hour: [seconds, issues, Wh x10]}.
    """
    out = {}
    prev = None
    for local, unix, watts, issue in rows:
        if prev is not None:
            p_local, p_unix, p_watts, p_issue = prev
            dt = unix - p_unix
            if 0 < dt <= MAX_GAP:
                cell = out.setdefault(p_local[:13], [0.0, 0] + [0.0] * CHANNELS)
                cell[0] += dt
                cell[1] += p_issue
                for c in range(CHANNELS):
                    cell[2 + c] += p_watts[c] * dt / 3600
        prev = (local, unix, watts, issue)
    return out


def read_refit(path):
    with open(path, newline="") as f:
        r = csv.reader(f)
        next(r)  # header
        for row in r:
            yield row[0], int(row[1]), [float(x) for x in row[2:12]], int(row[12] or 0)


def process(path: Path, out_dir: Path) -> tuple[int, str, str, float, float]:
    house = int(re.search(r"House(\d+)", path.name).group(1))
    hours = hourly(frozen_free(read_refit(path)))
    out = out_dir / f"house_{house}.csv.gz"
    with gzip.open(out, "wt", newline="") as f:
        w = csv.writer(f)
        w.writerow(["hour", "seconds", "issues", "aggregate_wh"] + [f"appliance{i}_wh" for i in range(1, 10)])
        for hour in sorted(hours):
            s, iss, *wh = hours[hour]
            w.writerow([hour, round(s), iss] + [round(x, 2) for x in wh])
    keys = sorted(hours)
    total_kwh = sum(v[2] for v in hours.values()) / 1000
    covered_days = sum(v[0] for v in hours.values()) / 86400
    return house, keys[0], keys[-1], total_kwh, covered_days


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    p.add_argument("--src", required=True, help="folder holding CLEAN_House*.csv")
    p.add_argument("--out", default="data/hourly")
    p.add_argument("--workers", type=int, default=6)
    a = p.parse_args(argv)
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    files = sorted(Path(a.src).glob("CLEAN_House*.csv"), key=lambda f: int(re.search(r"\d+", f.name).group()))
    with ProcessPoolExecutor(a.workers) as ex:
        for house, first, last, kwh, days in ex.map(process, files, [out] * len(files)):
            print(f"house {house:>2}  {first} → {last}  {days:6.0f} days of readings  {kwh:8.0f} kWh", flush=True)


if __name__ == "__main__":
    main()
