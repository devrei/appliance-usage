"""Pick a real week in each replay home and write each day for the page.

    python3 -m usage.days

For each home in homes.REPLAY_HOMES this chooses the 7 consecutive days with
complete readings and the most appliances in use (from data/hourly), then reads
the full 8-second file and writes web/data/day_<home>_<date>.json with:
whole-home and per-appliance power (only the readings where it changed), and
the on/off events found in each appliance. web/data/homes.json lists them all.
"""

from __future__ import annotations

import argparse
import csv
import gzip
import json
from datetime import date, timedelta
from itertools import chain
from pathlib import Path

from .homes import APPLIANCES, REPLAY_HOMES
from .hourly_files import daily_totals

MAX_GAP = 120  # s; longer gaps are missing data
STEP_W = 5  # W; smaller changes are not worth sending to the page

# Appliances that switch themselves on and off all day. They get a lane on the
# timeline but stay out of the history log.
BACKGROUND = ("fridge", "freezer", "vivarium", "pond pump", "router", "network", "dehumidifier")

# Appliances whose programme pauses between phases (filling, heating, spinning):
# gaps shorter than this inside one run are joined into one event.
LONG_RUNS = ("washing", "washer", "dryer", "dishwasher", "bread maker")
# A programme on one of those uses far more than this; a shorter run is the door, a pump or the
# end-of-programme fan (a dishwasher in home 2 shows a 1-2 Wh blip about 25 minutes after each cycle).
MIN_PROGRAMME_WH = 50


def is_background(name):
    return any(k in name.lower() for k in BACKGROUND)


def join_gap(name):
    return 20 * 60 if any(k in name.lower() for k in LONG_RUNS) else 90


# ---------- choosing the week ----------

def daily_from_hourly(path):
    """{date: (coverage 0–1, [Wh by channel, 1..9 the plugs])} from an hourly summary file."""
    return {d: (secs / 86400, wh) for d, (secs, wh) in daily_totals(path).items()}


def best_week(daily, names, min_coverage=0.97):
    """The 7 consecutive days, all nearly complete, with the most appliances in use."""
    days = sorted(date.fromisoformat(d) for d in daily)
    best, best_score = None, -1
    for start in days:
        week = [start + timedelta(n) for n in range(7)]
        keys = [d.isoformat() for d in week]
        if not all(k in daily and daily[k][0] >= min_coverage for k in keys):
            continue
        score = sum(
            1 for k in keys for i, name in enumerate(names, 1)
            if name and not is_background(name) and daily[k][1][i] > 20
        )
        if score > best_score:
            best, best_score = keys, score
    return best


# ---------- one day ----------

def read_days(path, wanted):
    """Yield (day, [(seconds since midnight, unix, [10 powers])]) for the wanted days (None: every day)."""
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


def changes(rows, c):
    """Readings of channel c where the power moved by STEP_W or more; None marks a gap."""
    t_out, w_out = [], []
    last, prev = None, None
    for t, unix, w in rows:
        if prev is not None and unix - prev[1] > MAX_GAP:
            # Nothing was measured between the last reading and this one.
            t_out.append(prev[0] + 8); w_out.append(None); last = None
        if last is None or abs(w[c] - last) >= STEP_W:
            t_out.append(t); w_out.append(w[c]); last = w[c]
        prev = (t, unix)
    if rows:
        t_out.append(rows[-1][0]); w_out.append(rows[-1][2][c])
    return t_out, w_out


DAY = 86400  # s


def events(rows, c, name, morning=()):
    """On/off runs of one appliance: on when above its standby level by 15 W or more.

    morning: the next day's rows with their times moved on by a day. A run still going at midnight
    is followed into them until it ends, so it ends after DAY; no run starts in them.
    """
    powers = sorted(w[c] for _, _, w in rows)
    if not powers:
        return []
    standby = powers[len(powers) // 10]
    on_level = standby + 15
    runs, cur = [], None
    prev = None
    for t, unix, w in chain(rows, morning):
        if t >= DAY and cur is None:
            break
        p = w[c]
        dt = (unix - prev[1]) if prev else 0
        if prev and 0 < dt <= MAX_GAP and cur:
            cur["wh"] += prev[2][c] * dt / 3600
        if p >= on_level:
            if cur is None:
                cur = {"start": t, "end": t, "wh": 0.0, "peak": p}
            cur["end"] = t
            cur["peak"] = max(cur["peak"], p)
        elif cur is not None and t - cur["end"] > join_gap(name):
            runs.append(cur); cur = None
        prev = (t, unix, w)
    if cur:
        runs.append(cur)
    # Drop blips shorter than two readings' worth of time, and on programme appliances anything too small to be a programme.
    programme = any(k in name.lower() for k in LONG_RUNS)
    return [
        {"start": r["start"], "end": r["end"], "wh": round(r["wh"], 1), "peak": r["peak"]}
        for r in runs if (r["end"] - r["start"] >= 16 or r["wh"] >= 1) and (not programme or r["wh"] >= MIN_PROGRAMME_WH)
    ]


def uses_by_day(days, names):
    """Yield (day, rows, {plug: runs}) for days given in order as (day, rows), counting each use once.

    A use still running at midnight belongs to the day it started: that day's run carries on into the
    next morning, and the next morning leaves out its part of it. names: [(plug, name)].
    """
    carry = {}  # plug -> when, after midnight, a use from the day before ended

    def finish(day, rows, morning):
        found = {}
        for c, n in names:
            runs = events(rows, c, n, morning)
            until = carry.pop(c, None)
            if until is not None:
                runs = [r for r in runs if r["start"] > until]
            if runs and runs[-1]["end"] >= DAY:
                carry[c] = runs[-1]["end"] - DAY
            found[c] = runs
        return day, rows, found

    held = None
    for day, rows in days:
        if held:
            follows = date.fromisoformat(day) - date.fromisoformat(held[0]) == timedelta(days=1)
            yield finish(*held, [(t + DAY, unix, w) for t, unix, w in rows] if follows else [])
        held = (day, rows)
    if held:
        yield finish(*held, [])


def day_payload(home, day, rows):
    names = APPLIANCES[home]
    appliances = []
    for i, name in enumerate(names, 1):
        if not name:
            continue
        t, w = changes(rows, i)
        evs = events(rows, i, name)
        appliances.append({
            "name": name, "background": is_background(name),
            "t": t, "w": w, "events": evs,
            "kwh": round(sum(e["wh"] for e in evs) / 1000, 3),
        })
    t, w = changes(rows, 0)
    total = 0.0
    for a, b in zip(rows, rows[1:]):
        dt = b[1] - a[1]
        if 0 < dt <= MAX_GAP:
            total += a[2][0] * dt / 3600
    return {"home": home, "date": day, "whole": {"t": t, "w": w, "kwh": round(total / 1000, 3)},
            "appliances": appliances}


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    p.add_argument("--raw", default="data/raw")
    p.add_argument("--hourly", default="data/hourly")
    p.add_argument("--out", default="web/data")
    a = p.parse_args(argv)
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)

    index = []
    for home in REPLAY_HOMES:
        names = APPLIANCES[home]
        week = best_week(daily_from_hourly(Path(a.hourly) / f"house_{home}.csv.gz"), names)
        if not week:
            print(f"house {home}: no complete week found"); continue
        written = []
        for day, rows in read_days(Path(a.raw) / f"CLEAN_House{home}.csv.gz", week):
            payload = day_payload(home, day, drop_frozen(rows))
            f = out / f"day_{home}_{day}.json"
            f.write_text(json.dumps(payload, separators=(",", ":")))
            used = [x["name"] for x in payload["appliances"] if x["events"] and not x["background"]]
            written.append({"date": day, "kwh": payload["whole"]["kwh"], "file": f.name})
            print(f"house {home} {day}: {payload['whole']['kwh']:5.1f} kWh, {f.stat().st_size // 1024:4d} KB, used: {', '.join(used)}")
        index.append({"home": home, "appliances": [n for n in names if n], "days": written})
    (out / "homes.json").write_text(json.dumps(index, indent=1))


if __name__ == "__main__":
    main()
