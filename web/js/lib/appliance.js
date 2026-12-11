// @ts-check
// Small facts about appliances that several pages and the Ask tools share: its average day by hour,
// how a daily average or a standby draw becomes a year, how an amount a day is written, and the
// address of an appliance's own page.

import { energyWh } from './format.js';

/** @typedef {import('./data-types.js').Appliance} Appliance */

/** Days in the year every yearly figure uses. */
export const YEAR = 365;

/** An appliance's energy in a year (kWh), from its average kWh a day. @type {(a: Appliance) => number} */
export const kwhYear = a => a.kwh_day * YEAR;

/** Its average energy in each hour of the day (Wh), from the weekday × hour grid. @type {(a: Appliance) => number[]} */
export const dayShape = a => Array.from({ length: 24 }, (_, hr) => a.week.reduce((t, row) => t + (row[hr] ?? 0), 0) / 7);

/** A constant standby draw in watts as kWh in a year. @type {(watts: number) => number} */
export const standbyKwhYear = watts => watts * 24 * YEAR / 1000;

/** kWh a day written as "554 Wh" or "1.4 kWh". @type {(kwhDay: number) => string} */
export const perDay = kwhDay => energyWh(kwhDay * 1000);

/** An appliance name as it appears in addresses: "Washing machine" -> "washing-machine". @type {(name: string) => string} */
export const slug = name => name.toLowerCase().replace(/[^a-z0-9]+/g, '-');

/** The address of one appliance's own page. @type {(home: number, name: string) => string} */
export const applianceHref = (home, name) => `appliances.html?home=${home}&appliance=${slug(name)}`;
