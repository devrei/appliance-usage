// Weeks and months of the day-by-day report: where one starts, its days, the one before or after,
// and its totals. period is 'week' (Monday to Sunday, as in the UK) or 'month' (calendar month).

import { toDate, iso, addDays } from './dates.js';
import { FULL } from './rules.js';

/** The first day of the week or month holding the ISO date s. */
export const periodStart = (period, s) => period === 'week' ? addDays(s, -((toDate(s).getUTCDay() + 6) % 7)) : `${s.slice(0, 7)}-01`;

/** Every date of the period that begins on start. */
export function periodDays(period, start) {
  if (period === 'week') return Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const out = [];
  for (let d = start; d.slice(0, 7) === start.slice(0, 7); d = addDays(d, 1)) out.push(d);
  return out;
}

/** The start of the period n periods after (or, n < 0, before) the one that begins on start. */
export function shiftPeriod(period, start, n) {
  if (period === 'week') return addDays(start, 7 * n);
  const d = toDate(start); d.setUTCMonth(d.getUTCMonth() + n); return iso(d);
}

/**
 * The totals of one period. dates: its days; byDate: date -> a report row
 * [date, share recorded, kWh, [kWh per appliance], [uses or null], [kWh in those uses or null]];
 * n: how many appliances the home has. Averages and the top day use complete days only.
 */
export function summarisePeriod(dates, byDate, n) {
  const days = dates.map(date => ({ date, rec: byDate.get(date) }));
  const recorded = days.filter(d => d.rec);
  const full = recorded.filter(d => d.rec[1] >= FULL);
  const apps = Array.from({ length: n }, () => ({ kwh: 0, runs: 0, runKwh: 0 }));
  for (const { rec } of recorded) {
    rec[3].forEach((x, i) => { apps[i].kwh += x; });
    rec[4].forEach((x, i) => { if (x != null) apps[i].runs += x; });
    rec[5].forEach((x, i) => { if (x != null) apps[i].runKwh += x; });
  }
  const total = recorded.reduce((t, d) => t + d.rec[2], 0);
  return {
    days, recorded, full, apps, total,
    avg: full.length ? full.reduce((t, d) => t + d.rec[2], 0) / full.length : null,
    top: full.reduce((b, d) => (!b || d.rec[2] > b.rec[2] ? d : b), null),
  };
}
