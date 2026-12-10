"""Answers about the homes, from the small files the pages use (web/data).

Plain functions returning plain dicts, so they can back the MCP server, tests
or anything else. Nothing here needs the raw REFIT download.

Three homes (the replay homes) have every recorded day; the other seventeen
appear only in the all-homes summaries. A day counts as complete when at least
90% of it was recorded; averages use complete days only.
"""

from __future__ import annotations

import json
from datetime import date, timedelta
from functools import lru_cache
from pathlib import Path

DATA = Path(__file__).resolve().parents[1] / "web" / "data"
FULL = 0.9


class QueryError(ValueError):
    """A question the data cannot answer as asked (unknown home, bad date, ...)."""


# ---------- loading ----------

@lru_cache(maxsize=None)
def _json(name):
    return json.loads((DATA / name).read_text())


def _replay_index():
    return {h["home"]: h for h in _json("homes.json")}


@lru_cache(maxsize=None)
def _report(home):
    if home not in _replay_index():
        raise QueryError(f"home {home} has no day-by-day data; homes with it: {sorted(_replay_index())}")
    r = _json(f"report_{home}.json")
    names = [a["name"] for a in r["appliances"]]
    days = {}
    for d, cov, kwh, apps, runs in r["days"]:
        days[d] = {"date": d, "recorded_share": cov, "complete": cov >= FULL, "kwh": kwh, "apps": apps, "runs": runs}
    return names, [a["background"] for a in r["appliances"]], days


def _day(value, what="date"):
    try:
        return date.fromisoformat(value)
    except (TypeError, ValueError):
        raise QueryError(f"{what} must be a date like 2015-01-07, not {value!r}") from None


def _appliance(home, name):
    names = _report(home)[0]
    low = name.lower()
    exact = [i for i, n in enumerate(names) if n.lower() == low]
    # Otherwise match from the start of a word, so "washer" never finds "Dishwasher".
    words = lambda n: n.lower().replace("-", " ").split()
    hits = exact or [i for i, n in enumerate(names) if n.lower().startswith(low) or any(w.startswith(low) for w in words(n))]
    if len(hits) != 1:
        raise QueryError(f"appliance {name!r} {'is ambiguous' if hits else 'not found'} in home {home}; its appliances: {names}")
    return hits[0]


# ---------- periods ----------

def period_bounds(period, any_day):
    """(first, last) date of the week (Monday to Sunday) or calendar month holding any_day."""
    d = _day(any_day) if isinstance(any_day, str) else any_day
    if period == "week":
        start = d - timedelta(days=d.weekday())
        return start, start + timedelta(days=6)
    if period == "month":
        start = d.replace(day=1)
        nxt = (start + timedelta(days=32)).replace(day=1)
        return start, nxt - timedelta(days=1)
    raise QueryError(f"period must be 'week' or 'month', not {period!r}")


def _span(first, last):
    return [first + timedelta(days=i) for i in range((last - first).days + 1)]


def _summarise(home, first, last):
    names, background, days = _report(home)
    rows = [days.get(d.isoformat()) for d in _span(first, last)]
    recorded = [r for r in rows if r]
    complete = [r for r in recorded if r["complete"]]
    apps = []
    for i, n in enumerate(names):
        kwh = sum(r["apps"][i] for r in recorded)
        runs = None if background[i] else sum(r["runs"][i] for r in recorded)
        apps.append({"name": n, "kwh": round(kwh, 2), "runs": runs, "background": background[i],
                     "wh_per_run": round(kwh * 1000 / runs) if runs else None})
    total = sum(r["kwh"] for r in recorded)
    return {
        "first": first.isoformat(), "last": last.isoformat(),
        "days_in_period": len(rows), "recorded_days": len(recorded), "complete_days": len(complete),
        "total_kwh": round(total, 2),
        "average_complete_day_kwh": round(sum(r["kwh"] for r in complete) / len(complete), 2) if complete else None,
        "busiest_complete_day": max(complete, key=lambda r: r["kwh"])["date"] if complete else None,
        "appliances": sorted(apps, key=lambda a: -a["kwh"]),
        "everything_else_kwh": round(max(0.0, total - sum(a["kwh"] for a in apps)), 2),
        "_rows": rows,
    }


# ---------- answers ----------

def list_homes():
    """Every home: what was monitored, and how much detail this project keeps for it."""
    sup = _json("supplier.json")
    replay = _replay_index()
    out = []
    for key, names in sorted(sup["appliances"].items(), key=lambda kv: int(kv[0])):
        home = int(key)
        h = {"home": home, "appliances": names, "detail": "all-homes summaries only"}
        if home in replay:
            days = _report(home)[2]
            keys = sorted(days)
            h.update(detail="every recorded day", first_day=keys[0], last_day=keys[-1], recorded_days=len(keys),
                     complete_days=sum(1 for d in days.values() if d["complete"]),
                     replay_days=[d["date"] for d in replay[home]["days"]])
        out.append(h)
    return {"homes": out, "complete_day_rule": f"a day is complete when at least {int(FULL * 100)}% of it was recorded"}


def get_day(home, day):
    """One day of one home: energy, how much was recorded, each appliance; on replay days also each run's times."""
    names, background, days = _report(home)
    d = _day(day).isoformat()
    r = days.get(d)
    if not r:
        raise QueryError(f"home {home} has no readings on {d}")
    out = {
        "home": home, "date": d, "weekday": _day(d).strftime("%A"),
        "kwh": r["kwh"], "recorded_share": r["recorded_share"], "complete": r["complete"],
        "appliances": [{"name": n, "kwh": r["apps"][i], "runs": r["runs"][i], "background": background[i]}
                       for i, n in enumerate(names)],
    }
    replay = {x["date"]: x["file"] for x in _replay_index()[home]["days"]}
    if d in replay:
        f = _json(replay[d])
        hm = lambda s: f"{s // 3600 % 24:02d}:{s // 60 % 60:02d}"
        out["runs_in_detail"] = [
            {"appliance": a["name"], "start": hm(e["start"]), "end": hm(e["end"]), "minutes": round((e["end"] - e["start"]) / 60, 1),
             "wh": e["wh"], "peak_w": e["peak"]}
            for a in f["appliances"] if not a["background"] for e in a["events"]]
        out["runs_in_detail"].sort(key=lambda e: e["start"])
    return out


def get_period(home, period, any_day):
    """A week or month of one home, with the period before it for comparison."""
    first, last = period_bounds(period, any_day)
    cur = _summarise(home, first, last)
    before = _summarise(home, *period_bounds(period, first - timedelta(days=1)))
    a, b = cur["average_complete_day_kwh"], before["average_complete_day_kwh"]
    cur["days"] = [{"date": d.isoformat(), "kwh": r["kwh"] if r else None,
                    "recorded_share": r["recorded_share"] if r else 0, "complete": bool(r and r["complete"])}
                   for d, r in zip(_span(first, last), cur.pop("_rows"))]
    before.pop("_rows")
    cur.update(home=home, period=period, previous={
        "first": before["first"], "last": before["last"], "complete_days": before["complete_days"],
        "average_complete_day_kwh": b,
    }, change_in_average_day_pct=round((a / b - 1) * 100, 1) if a and b else None)
    return cur


def rank_periods(home, period, appliance=None, order="most", top=5):
    """Weeks or months ranked by average complete-day energy, for the whole home or one appliance."""
    names, _, days = _report(home)
    idx = _appliance(home, appliance) if appliance else None
    if order not in ("most", "least"):
        raise QueryError("order must be 'most' or 'least'")
    top = max(1, min(int(top), 20))
    need = 4 if period == "week" else 20
    seen, ranked = set(), []
    for key in sorted(days):
        first, last = period_bounds(period, key)
        if first in seen:
            continue
        seen.add(first)
        complete = [days[d.isoformat()] for d in _span(first, last) if days.get(d.isoformat(), {}).get("complete")]
        if len(complete) < need:
            continue
        value = sum((r["apps"][idx] if idx is not None else r["kwh"]) for r in complete) / len(complete)
        ranked.append({"first": first.isoformat(), "last": last.isoformat(), "complete_days": len(complete),
                       "average_complete_day_kwh": round(value, 3)})
    ranked.sort(key=lambda x: x["average_complete_day_kwh"], reverse=(order == "most"))
    return {"home": home, "period": period, "measure": names[idx] if idx is not None else "whole home",
            "order": order, "rule": f"only {period}s with at least {need} complete days are ranked",
            "ranked": ranked[:top], "periods_ranked": len(ranked)}


def appliance_usage(home, appliance, first, last):
    """One appliance between two dates: energy, runs, and the days it used most."""
    names, background, days = _report(home)
    i = _appliance(home, appliance)
    a, b = _day(first, "first"), _day(last, "last")
    if b < a:
        raise QueryError("last must not be before first")
    rows = [days[d.isoformat()] for d in _span(a, b) if d.isoformat() in days]
    kwh = sum(r["apps"][i] for r in rows)
    runs = None if background[i] else sum(r["runs"][i] for r in rows)
    busiest = sorted(rows, key=lambda r: -r["apps"][i])[:5]
    return {
        "home": home, "appliance": names[i], "first": a.isoformat(), "last": b.isoformat(),
        "recorded_days": len(rows), "kwh": round(kwh, 2), "runs": runs,
        "wh_per_run": round(kwh * 1000 / runs) if runs else None,
        "days_used": sum(1 for r in rows if (r["runs"][i] or 0) > 0) if runs is not None else None,
        "busiest_days": [{"date": r["date"], "kwh": r["apps"][i], "runs": r["runs"][i]} for r in busiest if r["apps"][i] > 0],
    }


def _season(season):
    sup = _json("supplier.json")
    if season not in sup["seasons"]:
        raise QueryError(f"season must be one of {list(sup['seasons'])}")
    return sup, sup["seasons"][season]


def all_homes_by_hour(season="all"):
    """All 20 homes: the average home's power in each hour, split into appliance groups."""
    sup, s = _season(season)
    names = {g["key"]: g["name"] for g in sup["groups"]}
    return {
        "season": season, "homes": s["homes_count"], "unit": "average watts per home",
        "groups": names, "evening_peak": f"{sup['peak'][0]:02d}:00-{sup['peak'][1]:02d}:00",
        "hours": [{"hour": f"{h:02d}:00", **{k: v for k, v in row.items()}} for h, row in enumerate(s["hours"])],
        "daily_kwh_per_home": s["daily_kwh"], "busiest_hour": f"{s['peak_hour']:02d}:00",
        "evening_peak_w": s["peak_w"], "washing_in_evening_peak": s["shift"],
        "caveat": "groups count monitored plugs only; these hourly summaries still include some frozen readings",
    }


def compare_homes(season="all"):
    """All 20 homes side by side: average daily energy and the share used in the evening peak."""
    sup, s = _season(season)
    rows = sorted(s["homes"], key=lambda h: -h["kwh_day"])
    mid = sorted(h["kwh_day"] for h in rows)
    n = len(mid)
    median = mid[n // 2] if n % 2 else (mid[n // 2 - 1] + mid[n // 2]) / 2
    return {"season": season, "median_kwh_day": round(median, 2),
            "evening_peak": f"{sup['peak'][0]:02d}:00-{sup['peak'][1]:02d}:00",
            "homes": [{"home": h["home"], "kwh_day": h["kwh_day"], "evening_peak_share": h["peak_share"],
                       "days_recorded": h["days"], "appliances": sup["appliances"][str(h["home"])]} for h in rows]}
