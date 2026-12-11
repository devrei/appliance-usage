"""Read the cleaned 8-second REFIT files (data/raw/CLEAN_House<n>.csv.gz) and leave out bad stretches.

Each reading has the time, the unix time, the whole home's power and the power on each of 9 plugs.
The times are UK clock time: the files skip an hour when the clocks go forward and hold two when
they go back. Shared by every builder that works from the 8-second readings.
"""

from __future__ import annotations

import csv
import gzip

MAX_GAP = 120  # s; a longer gap between readings is missing data, not a reading held that long


def read_days(path, wanted):
    """Yield (day, [(seconds since midnight, unix, [10 powers])]) for the wanted days (None: every day).

    A row of the file is: time, unix time, then 10 powers in watts, the whole home first and the 9 plugs
    after it. The file is in time order, so each day is yielded as soon as the next one starts.
    """
    wanted = None if wanted is None else set(wanted)
    cur, rows = None, []
    with gzip.open(path, "rt", newline="") as f:
        r = csv.reader(f)
        next(r)
        for row in r:
            day = row[0][:10]
            if wanted is not None and day not in wanted:
                if cur:
                    yield cur, rows
                    cur, rows = None, []
                continue
            if day != cur:
                if cur:
                    yield cur, rows
                cur, rows = day, []
            hh, mm, ss = row[0][11:19].split(":")
            rows.append((int(hh) * 3600 + int(mm) * 60 + int(ss), int(row[1]), [round(float(x)) for x in row[2:12]]))
    if cur:
        yield cur, rows


FROZEN = 600  # s; every channel repeating the exact same watts this long is a stuck recording


def frozen_free(rows, min_seconds=FROZEN):
    """Yield rows without the stretches where every channel repeats exactly for min_seconds or more.

    A real meter never holds a reading to the watt for long; the cleaned data does
    when the recording froze. Only the first reading of such a stretch is kept, so
    the stretch reads as missing data (a gap) everywhere downstream. Rows are
    (anything, unix seconds, [powers], ...); works on a stream, holding one stretch at a time.
    """
    run = []
    for r in rows:
        if run and r[2] == run[0][2] and r[1] - run[-1][1] <= MAX_GAP:
            run.append(r)
            continue
        if run:
            yield from (run if run[-1][1] - run[0][1] < min_seconds else run[:1])
        run = [r]
    if run:
        yield from (run if run[-1][1] - run[0][1] < min_seconds else run[:1])


def drop_frozen(rows, min_seconds=FROZEN):
    """frozen_free as a list."""
    return list(frozen_free(rows, min_seconds))
