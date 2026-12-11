// @ts-check
// Dates as ISO strings ("2015-01-07"). Arithmetic is in UTC so clock changes never shift a day.

export const toDate = iso => new Date(`${iso}T00:00:00Z`);
export const iso = d => d.toISOString().slice(0, 10);
export const addDays = (s, n) => { const d = toDate(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
/** Format an ISO date with toLocaleDateString options, in British English. */
export const fmt = (s, o) => toDate(s).toLocaleDateString('en-GB', { timeZone: 'UTC', ...o });
/** "Wednesday, 7 January 2015" */
export const longDate = d => fmt(d, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
/** "Wed 7 Jan" */
export const shortDate = d => fmt(d, { weekday: 'short', day: 'numeric', month: 'short' });
