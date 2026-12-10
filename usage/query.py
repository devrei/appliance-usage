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

from .rules import FULL, MIN_FULL_DAYS, MIN_HOMES

DATA = Path(__file__).resolve().parents[1] / "web" / "data"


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
    for d, cov, kwh, apps, runs, run_kwh in r["days"]:
        days[d] = {"date": d, "recorded_share": cov, "complete": cov >= FULL, "kwh": kwh, "apps": apps,
                   "runs": runs, "run_kwh": run_kwh}
    return names, [a["background"] for a in r["appliances"]], days


def _per_run(rows, i, runs):
    """Average Wh of appliance i's runs over these days: the runs' own energy, without standby."""
    return round(sum(r["run_kwh"][i] for r in rows) * 1000 / runs) if runs else None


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
                     "wh_per_run": _per_run(recorded, i, runs)})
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
    if period not in MIN_FULL_DAYS:
        raise QueryError(f"period must be 'week' or 'month', not {period!r}")
    need = MIN_FULL_DAYS[period]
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
        "wh_per_run": _per_run(rows, i, runs),
        "days_used": sum(1 for r in rows if (r["runs"][i] or 0) > 0) if runs is not None else None,
        "busiest_days": [{"date": r["date"], "kwh": r["apps"][i], "runs": r["runs"][i]} for r in busiest if r["apps"][i] > 0],
    }


# ---------- appliances (the Appliances page's data) ----------

DEFAULT_P = 33
PRICE_SOURCE = "Ofgem's average price-cap unit rate from 1 January 2027 (Great Britain, Direct Debit), rounded"
YEAR = 365
PEAK = (16, 19)


def _price(price_p):
    if price_p is None:
        return DEFAULT_P
    if isinstance(price_p, bool) or not isinstance(price_p, (int, float)) or not 0 < price_p < 500:
        raise QueryError("price_p must be a price in pence per kWh, more than 0 and under 500")
    return price_p


def _gbp(kwh, p):
    return round(kwh * p / 100, 2)


def _appliances(home, appliance=None):
    """A replay home's appliance summaries, and the one asked for (by the same name rules as the other tools)."""
    _report(home)  # refuses a home without day-by-day data, naming the ones with it
    data = _json(f"appliances_{home}.json")
    return data, (data["appliances"][_appliance(home, appliance)] if appliance is not None else None)


def appliance_costs(home, price_p=None):
    """Every appliance of a replay home, most expensive first, at a price in pence per kWh."""
    p = _price(price_p)
    data, _ = _appliances(home)
    rows = []
    for a in sorted(data["appliances"], key=lambda a: -a["kwh_day"]):
        year = a["kwh_day"] * YEAR
        use = None if a["background"] or not a["wh_per_run"] else a["wh_per_run"][1] / 1000
        idle = None if a["background"] else a["idle_w"]
        rows.append({
            "name": a["name"], "always_on": a["background"], "kwh_year": round(year, 1), "cost_year_gbp": _gbp(year, p),
            "uses_week": None if a["background"] else a["runs_week"],
            "kwh_per_use": None if use is None else round(use, 3), "cost_per_use_gbp": None if use is None else _gbp(use, p),
            "idle_w": idle, "idle_cost_year_gbp": None if idle is None else _gbp(idle * 24 * YEAR / 1000, p),
            "evening_peak_share": a["peak_share"],
        })
    total = sum(a["kwh_day"] for a in data["appliances"]) * YEAR
    return {
        "home": home, "price_p": p, "price_note": PRICE_SOURCE if price_p is None else "price given",
        "monitored_kwh_year": round(total, 1), "monitored_cost_year_gbp": _gbp(total, p), "appliances": rows,
        "rule": f"averages over {data['complete_days']} complete days, {data['first']} to {data['last']}; "
                "costs leave out the standing charge; always-on appliances have no uses or idle draw",
    }


def appliance_timing(home, appliance):
    """When one appliance of a replay home uses energy, and when its uses start."""
    data, a = _appliances(home, appliance)
    by_hour = [sum((row[h] or 0) for row in a["week"]) / 7 for h in range(24)]
    starts = sum(a["starts"])
    share = lambda lo, hi: round(sum(a["starts"][lo:hi]) / starts, 2)
    peak_year = a["kwh_day"] * (a["peak_share"] or 0) * YEAR
    return {
        "home": home, "appliance": a["name"], "always_on": a["background"],
        "whole_year_kwh": round(a["kwh_day"] * YEAR, 1),
        "average_day_wh_by_hour": [round(x, 1) for x in by_hour],
        "busiest_hours": [{"hour": f"{h:02d}:00-{(h + 1) % 24:02d}:00", "wh": round(by_hour[h], 1)}
                          for h in sorted(range(24), key=lambda h: -by_hour[h])[:3]],
        "kwh_by_weekday": {d: round(sum(v or 0 for v in row) / 1000, 3) for d, row in zip(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"], a["week"])},
        "uses_starting": None if a["background"] or not starts else {
            "before 16:00": share(0, PEAK[0]), "16:00-19:00": share(*PEAK), "from 19:00": share(PEAK[1], 24)},
        "per_use_kwh": None if a["background"] or not a["wh_per_run"] else
            dict(zip(["most_from", "typical", "most_to"], [round(x / 1000, 3) for x in a["wh_per_run"]])),
        "evening_peak": {"hours": "16:00-19:00", "share_of_its_energy": a["peak_share"], "kwh_a_year_in_peak": round(peak_year, 1)},
    }


def compare_appliance(home, appliance):
    """One appliance of a replay home against the same kind in every home that had one monitored."""
    _, a = _appliances(home, appliance)
    types = _json("appliance_types.json")
    rows = sorted(types["kinds"].get(a["kind"], []) if a["kind"] else [], key=lambda r: -r["kwh_day"])
    mine = next((r for r in rows if r["home"] == home), None)
    if mine is None or len(rows) < MIN_HOMES:
        return {"home": home, "appliance": a["name"], "kind": a["kind"],
                "note": f"fewer than {MIN_HOMES} homes had this kind of appliance monitored, so there is nothing to compare it with"}
    v = sorted(r["kwh_day"] for r in rows)
    n = len(v)
    middle = v[n // 2] if n % 2 else (v[n // 2 - 1] + v[n // 2]) / 2
    return {"home": home, "appliance": a["name"], "kind": a["kind"], "homes_with_one": n,
            "this_home_kwh_day": mine["kwh_day"], "middle_home_kwh_day": round(middle, 3),
            "rank_from_highest": rows.index(mine) + 1, "homes": rows, "rule": types["rule"]}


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
        "caveat": "groups count monitored plugs only, so they are a lower bound",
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
