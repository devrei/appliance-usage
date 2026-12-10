"""Read the hourly files written by usage.hourly (data/hourly/house_<n>.csv.gz).

Each row is one hour: how many seconds of readings it holds, then the energy (Wh)
of the whole home and of each of its 9 plugs. Kept apart from usage.hourly, which
writes these files, because usage.days needs the readers and usage.hourly already
imports from usage.days.
"""

from __future__ import annotations

import csv
import gzip
from collections import defaultdict

PLUGS = range(1, 10)


def read_hourly(path):
    """Yield (hour "YYYY-MM-DD HH", seconds, whole-home Wh, [Wh of plug 1..9])."""
    with gzip.open(path, "rt", newline="") as f:
        for row in csv.DictReader(f):
            yield (row["hour"], float(row["seconds"]), float(row["aggregate_wh"]),
                   [float(row[f"appliance{i}_wh"]) for i in PLUGS])


def daily_totals(path):
    """{day "YYYY-MM-DD": (seconds recorded, [Wh by channel])} for every day in the file.

    The Wh list is indexed by channel: 0 is the whole home, 1..9 are the plugs, so
    totals[day][1][plug] reads naturally.
    """
    secs = defaultdict(float)
    wh = defaultdict(lambda: [0.0] * 10)
    for hour, seconds, whole, plugs in read_hourly(path):
        day = hour[:10]
        secs[day] += seconds
        wh[day][0] += whole
        for i, v in zip(PLUGS, plugs):
            wh[day][i] += v
    return {d: (secs[d], wh[d]) for d in secs}
