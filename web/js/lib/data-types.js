// @ts-check
// The shapes of the JSON files in web/data, written as JSDoc types. Nothing here runs: other files
// refer to these names in their comments, e.g. /** @param {import('./data-types.js').Appliance} a */,
// and an editor that checks JSDoc (VS Code does) can then warn about a wrong field.
// usage/data_types.py describes the same shapes for the Python that writes the files, and
// tests/test_data_types.py checks the committed files against them.

// ---------- homes.json: the three replay homes ----------

/**
 * @typedef {object} ReplayHome
 * @property {number} home
 * @property {string[]} appliances  the names on its plugs
 * @property {ReplayDayLink[]} days  its seven replay days
 */

/**
 * @typedef {object} ReplayDayLink
 * @property {string} date  "2015-01-07"
 * @property {number} kwh  the whole home's energy that day
 * @property {string} file  "day_2_2015-01-07.json"
 */

// ---------- day_<home>_<date>.json: one replay day ----------

/**
 * Power over a day as change points: w[k] watts from t[k] seconds after midnight until t[k + 1].
 * @typedef {object} Series
 * @property {number[]} t
 * @property {(number | null)[]} w  null: no reading
 */

/**
 * One use of an appliance (seconds after midnight; a use from the evening before can end after 86400).
 * @typedef {object} Use
 * @property {number} start
 * @property {number} end
 * @property {number} wh  the energy of the use itself
 * @property {number} peak  its highest reading, in watts
 */

/**
 * @typedef {Series & { name: string, background: boolean, events: Use[], kwh: number }} DayAppliance
 * background: switches itself on and off (fridges, freezers); its events are not uses.
 */

/**
 * @typedef {object} Day
 * @property {number} home
 * @property {string} date
 * @property {Series & { kwh: number }} whole  the whole home
 * @property {DayAppliance[]} appliances
 */

/**
 * What the replay adds to a series after loading it (lib/series.js prepare(), pages/replay.js).
 * @typedef {object} Prepared
 * @property {number[]} cum  energy (Wh) used up to each change point
 * @property {number} [totalWh]  the day's total from every 8-second reading (the whole home only)
 * @property {number} [max]  the day's highest reading (the whole home only)
 */

// ---------- report_<home>.json: every recorded day of a replay home ----------

/**
 * One day as a row, to keep the file small:
 * [date, share of the day recorded (0-1), whole-home kWh, kWh per appliance,
 *  uses per appliance (null for background ones), kWh in those uses (null likewise)].
 * The appliance lists follow Report.appliances.
 * @typedef {[string, number, number, number[], (number | null)[], (number | null)[]]} ReportDay
 */

/**
 * @typedef {object} Report
 * @property {number} home
 * @property {{ name: string, background: boolean }[]} appliances
 * @property {ReportDay[]} days  in date order
 */

// ---------- appliances_<home>.json: each appliance's averages ----------

/**
 * @typedef {object} Appliance
 * @property {string} name
 * @property {string | null} kind  the kind it is compared as ("Fridge-freezer"); null when there is none
 * @property {boolean} background
 * @property {number} kwh_day  over complete days
 * @property {number | null} runs_week  null for background appliances
 * @property {[string, number | null][]} weekly  [Monday, average kWh a day]; null for a week with too few complete days
 * @property {(number | null)[][]} week  Wh by weekday (Monday first) and hour; null for a weekday never recorded in full
 * @property {number[]} starts  uses starting in each hour of the day
 * @property {[number, number, number] | null} wh_per_run  quartiles of the energy per use (Wh); null without uses
 * @property {number | null} idle_w  typical standby draw
 * @property {number | null} peak_share  share of its energy in the evening peak
 */

/**
 * @typedef {object} ApplianceFile
 * @property {number} home
 * @property {number} complete_days
 * @property {string} first  first recorded day
 * @property {string} last
 * @property {[number, number]} peak  the evening peak's start and end hour, the end not included
 * @property {Appliance[]} appliances
 */

// ---------- appliance_types.json: one kind of appliance across homes ----------

/**
 * One home's appliances of one kind; two of a kind in a home are one row, their energy added.
 * @typedef {object} KindRow
 * @property {number} home
 * @property {string} name  "Freezer 1 + Freezer 2" when there are two
 * @property {number} plugs
 * @property {number} kwh_day
 * @property {number} days  complete days behind it
 */

/**
 * @typedef {object} KindsFile
 * @property {string} rule  which homes count, in words
 * @property {Record<string, KindRow[]>} kinds  by kind, least energy first
 */

// ---------- supplier.json: all 20 homes ----------

/**
 * Average power per home (W) in one hour of the day: one value per group key, plus "total".
 * @typedef {Record<string, number>} HourGroups
 */

/**
 * @typedef {object} SupplierHome
 * @property {number} home
 * @property {number} kwh_day  from complete hours, the same way for every home
 * @property {number} peak_share
 * @property {number} days  complete hours divided by 24
 */

/**
 * @typedef {object} Season
 * @property {number} homes_count
 * @property {HourGroups[]} hours  24, from midnight
 * @property {number} daily_kwh  the average home
 * @property {number} peak_hour  its busiest hour
 * @property {number} peak_w  its average power in the evening peak
 * @property {{ washing_peak_w: number, washing_peak_kwh: number, washing_day_kwh: number, share_of_washing_in_peak: number, share_of_peak: number }} shift
 * @property {SupplierHome[]} homes
 */

/**
 * @typedef {object} Supplier
 * @property {[number, number]} peak  the evening peak's start and end hour, the end not included
 * @property {{ key: string, name: string }[]} groups  appliance groups, in drawing order
 * @property {string} shiftable  the group key of washing and drying
 * @property {Record<string, string[]>} appliances  each home's plug names, by home number
 * @property {{ all: Season, winter: Season, summer: Season }} seasons
 */

export {};
