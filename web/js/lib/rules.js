// @ts-check
// The counting rules every page and the Ask tools share, so a figure means the same thing everywhere.
// usage/rules.py holds the same values for the Python side. The evening peak is not here; the pages
// read the "peak" in supplier.json and appliances_<home>.json, which the builders copy from usage/rules.py.

/** A day with at least this share of it recorded counts as complete; averages use complete days only. */
export const FULL = 0.9;

/** Fewer homes than this with a kind of appliance and comparing across homes says nothing. */
export const MIN_HOMES = 3;

/** Complete days a week or a month needs before it gets an average, a bar or a comparison. */
export const MIN_FULL_DAYS = { week: 4, month: 10 };

/** Kinds of appliance that can usually start later (a delay timer, or loading them at night). */
export const SHIFTABLE = ['Washing machine', 'Washer-dryer', 'Tumble dryer', 'Dishwasher'];
