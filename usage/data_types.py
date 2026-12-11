"""The shapes of the JSON files this package writes to web/data, as Python types.

web/js/lib/data-types.js describes the same shapes for the site, with the same names. Nothing
here is checked while the files are written; tests/test_data_types.py checks the committed
files against these types, so a field added, renamed or dropped on one side shows up there.

A number is float even when the files hold whole numbers: JSON does not tell them apart.
Lists that JSON writes for a fixed set of values (a report day, a quartile triple) are lists
here too, with their order in the comment.
"""

from __future__ import annotations

from typing import TypedDict

# ---------- homes.json: the three replay homes ----------


class ReplayDayLink(TypedDict):
    date: str  # "2015-01-07"
    kwh: float  # the whole home's energy that day
    file: str  # "day_2_2015-01-07.json"


class ReplayHome(TypedDict):
    home: int
    appliances: list[str]  # the names on its plugs
    days: list[ReplayDayLink]  # its seven replay days


# ---------- day_<home>_<date>.json: one replay day ----------


class Use(TypedDict):
    """One use, in seconds after midnight; a use from the evening before can end after 86400."""

    start: float
    end: float
    wh: float  # the energy of the use itself
    peak: float  # its highest reading, in watts


class WholeSeries(TypedDict):
    """Power as change points: w[k] watts from t[k] seconds after midnight until t[k + 1]."""

    t: list[int]
    w: list[float | None]  # None: no reading
    kwh: float


class DayAppliance(WholeSeries):
    name: str
    background: bool  # switches itself on and off (fridges, freezers); its events are not uses
    events: list[Use]


class Day(TypedDict):
    home: int
    date: str
    whole: WholeSeries
    appliances: list[DayAppliance]


# ---------- report_<home>.json: every recorded day of a replay home ----------

# One day as a row: [date, share of the day recorded (0-1), whole-home kWh, kWh per appliance,
# uses per appliance (None for background ones), kWh in those uses (None likewise)].
ReportDay = list[str | float | list[float] | list[float | None]]


class ReportAppliance(TypedDict):
    name: str
    background: bool


class Report(TypedDict):
    home: int
    appliances: list[ReportAppliance]
    days: list[ReportDay]  # in date order


# ---------- appliances_<home>.json: each appliance's averages ----------


class Appliance(TypedDict):
    name: str
    kind: str | None  # the kind it is compared as ("Fridge-freezer"); None when there is none
    background: bool
    kwh_day: float  # over complete days
    runs_week: float | None  # None for background appliances
    weekly: list[list[str | float | None]]  # [Monday, average kWh a day or None for too few complete days]
    week: list[list[float | None]]  # Wh by weekday (Monday first) and hour; None for a weekday never complete
    starts: list[int]  # uses starting in each hour of the day
    wh_per_run: list[float] | None  # quartiles of the energy per use (Wh); None without uses
    idle_w: float | None  # typical standby draw
    peak_share: float | None  # share of its energy in the evening peak


class ApplianceFile(TypedDict):
    home: int
    complete_days: int
    first: str  # first recorded day
    last: str
    peak: list[int]  # the evening peak's start and end hour, the end not included
    appliances: list[Appliance]


# ---------- appliance_types.json: one kind of appliance across homes ----------


class KindRow(TypedDict):
    """One home's appliances of one kind; two of a kind in a home are one row, their energy added."""

    home: int
    name: str  # "Freezer 1 + Freezer 2" when there are two
    plugs: int
    kwh_day: float
    days: int  # complete days behind it


class KindsFile(TypedDict):
    rule: str  # which homes count, in words
    kinds: dict[str, list[KindRow]]  # by kind, least energy first


# ---------- supplier.json: all 20 homes ----------

# Average power per home (W) in one hour of the day: one value per group key, plus "total".
HourGroups = dict[str, float]


class Shift(TypedDict):
    washing_peak_w: float
    washing_peak_kwh: float
    washing_day_kwh: float
    share_of_washing_in_peak: float
    share_of_peak: float


class SupplierHome(TypedDict):
    home: int
    kwh_day: float  # from complete hours, the same way for every home
    peak_share: float
    days: float  # complete hours divided by 24


class Season(TypedDict):
    homes_count: int
    hours: list[HourGroups]  # 24, from midnight
    daily_kwh: float  # the average home
    peak_hour: int  # its busiest hour
    peak_w: float  # its average power in the evening peak
    shift: Shift
    homes: list[SupplierHome]


class Group(TypedDict):
    key: str
    name: str


class Seasons(TypedDict):
    all: Season
    winter: Season
    summer: Season


class Supplier(TypedDict):
    peak: list[int]  # the evening peak's start and end hour, the end not included
    groups: list[Group]  # appliance groups, in drawing order
    shiftable: str  # the group key of washing and drying
    appliances: dict[str, list[str]]  # each home's plug names, by home number
    seasons: Seasons
