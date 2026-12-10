// The assistant's tools. The model can only act through these, over the same JSON files the pages
// draw from, so every number in its answer comes from the recordings rather than its memory.
// Every argument is checked first; anything wrong goes back to the model in words, so it can retry.
//
// env: { load(file) -> Promise<parsed JSON from web/data>, price: pence per kWh }.

import { YEAR, standbyKwhYear } from '../appliance.js';

const FULL = 0.9; // share of a day that must be recorded for it to count, as on the pages
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

const r1 = x => Math.round(x * 10) / 10;
const r2 = x => Math.round(x * 100) / 100;
const r3 = x => Math.round(x * 1000) / 1000;
const hh = h => `${String(h % 24).padStart(2, '0')}:00`;
const clock = s => `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor(s % 3600 / 60)).padStart(2, '0')}`;
const pounds = (kwh, p) => r2(kwh * p / 100);
const weekday = d => WEEKDAYS[(new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7];

/** A problem the model can fix: its message goes back to the model. */
class Refusal extends Error {}

const HOME = { type: 'integer', description: 'The home number: 2, 19 or 9.' };
const APPLIANCE = { type: 'string', description: "The appliance's name in that home, as list_homes gives it (e.g. \"Kettle\", \"Washing machine\")." };

export const TOOLS = [
  {
    name: 'list_homes',
    description: 'The three homes with full detail: their monitored appliances, the dates recorded, how many days are complete, and which days can be replayed minute by minute.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'appliance_costs',
    description: "Every monitored appliance in one home, most expensive first: energy and cost a year, uses a week, energy and cost per use, idle draw while not in use and its yearly cost, and the share used in the 16:00-19:00 evening peak. Costs use the visitor's electricity price unless price_p is given. Standing charges are left out.",
    parameters: {
      type: 'object',
      properties: { home: HOME, price_p: { type: 'number', description: "Optional price in pence per kWh, to answer \"what if my price were…\". Leave out to use the visitor's price." } },
      required: ['home'],
    },
  },
  {
    name: 'appliance_timing',
    description: 'When one appliance uses energy: its average day hour by hour, its busiest hours, energy by weekday, the three commonest start hours and the share of all uses starting before, during and after the evening peak, the energy and cost of a typical use, and how much falls in the 16:00-19:00 evening peak.',
    parameters: { type: 'object', properties: { home: HOME, appliance: APPLIANCE }, required: ['home', 'appliance'] },
  },
  {
    name: 'compare_appliance',
    description: "One appliance against the same kind of appliance (kettle, fridge-freezer, washing machine…) in every REFIT home that had one monitored for at least 30 complete days: each home's energy a day, the middle home, and this home's rank.",
    parameters: { type: 'object', properties: { home: HOME, appliance: APPLIANCE }, required: ['home', 'appliance'] },
  },
  {
    name: 'home_period',
    description: "One home between two dates (a week, a month, a season…): the whole home's average complete day, its highest and lowest days, and each appliance's energy and uses a day. Averages use complete days only (at least 90% recorded).",
    parameters: {
      type: 'object',
      properties: { home: HOME, from: { type: 'string', description: 'First day, YYYY-MM-DD.' }, to: { type: 'string', description: 'Last day, YYYY-MM-DD.' } },
      required: ['home', 'from', 'to'],
    },
  },
  {
    name: 'get_day',
    description: "One day in one home: how much of it was recorded, the whole home's energy, and each appliance's energy and number of uses. On replay days it also gives each use's start time, length and energy.",
    parameters: { type: 'object', properties: { home: HOME, date: { type: 'string', description: 'The day, YYYY-MM-DD.' } }, required: ['home', 'date'] },
  },
  {
    name: 'compare_homes',
    description: "All 20 REFIT homes' whole-home energy a day and the share each uses in the 16:00-19:00 evening peak, plus the average home's busiest hour and how much of its evening peak is washing and drying. Whole-home figures include everything, not only the monitored plugs.",
    parameters: { type: 'object', properties: {} },
  },
];

// ---------- checks ----------

async function homeOf(args, env) {
  const homes = await env.load('homes.json');
  const n = Number(args.home);
  const found = homes.find(h => h.home === n);
  if (!found) throw new Refusal(`home must be one of ${homes.map(h => h.home).join(', ')}`);
  return found;
}

/** The appliance a name means in a list of appliances (case and spacing ignored), or a refusal naming the choices. */
export function findAppliance(name, apps) {
  const norm = s => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const want = norm(name);
  const found = apps.find(a => norm(a.name) === want) ?? (want && apps.filter(a => norm(a.name).includes(want)).length === 1
    ? apps.find(a => norm(a.name).includes(want)) : undefined);
  if (!found) throw new Refusal(`"${name}" is not one of this home's appliances: ${apps.map(a => a.name).join(', ')}`);
  return found;
}

function day(value, key) {
  if (typeof value !== 'string' || !ISO_DAY.test(value)) throw new Refusal(`${key} must be a date written YYYY-MM-DD`);
  const d = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || !d.toISOString().startsWith(value)) throw new Refusal(`${key} is not a real date`);
  return value;
}

function priceOf(args, env) {
  if (args.price_p == null) return env.price;
  const p = Number(args.price_p);
  if (!Number.isFinite(p) || p <= 0 || p >= 500) throw new Refusal('price_p must be a price in pence per kWh, more than 0 and under 500');
  return p;
}

// ---------- tools ----------

async function listHomes(args, env) {
  const homes = await env.load('homes.json');
  return {
    homes: await Promise.all(homes.map(async h => {
      const a = await env.load(`appliances_${h.home}.json`);
      return { home: h.home, appliances: h.appliances, recorded_from: a.first, recorded_to: a.last, complete_days: a.complete_days, replay_days: h.days.map(d => d.date) };
    })),
    note: 'Only these three homes have this detail; compare_appliance and compare_homes also draw on the other REFIT homes.',
  };
}

async function applianceCosts(args, env) {
  const h = await homeOf(args, env);
  const p = priceOf(args, env);
  const data = await env.load(`appliances_${h.home}.json`);
  const apps = [...data.appliances].sort((x, y) => y.kwh_day - x.kwh_day).map(a => {
    const year = a.kwh_day * YEAR;
    const use = a.background || !a.wh_per_run ? null : a.wh_per_run[1] / 1000;
    const idle = a.background ? null : a.idle_w;
    return {
      name: a.name, always_on: a.background, kwh_year: r1(year), cost_year_gbp: pounds(year, p),
      uses_week: a.background ? null : a.runs_week, kwh_per_use: use == null ? null : r3(use), cost_per_use_gbp: use == null ? null : pounds(use, p),
      idle_w: idle, idle_cost_year_gbp: idle ? pounds(standbyKwhYear(idle), p) : idle === 0 ? 0 : null,
      evening_peak_share: a.peak_share,
    };
  });
  const total = data.appliances.reduce((t, a) => t + a.kwh_day * YEAR, 0);
  return {
    home: h.home, price_p: p, monitored_kwh_year: r1(total), monitored_cost_year_gbp: pounds(total, p), appliances: apps,
    note: `Averages over ${data.complete_days} complete days, ${data.first} to ${data.last}. Always-on appliances (fridges, freezers) switch themselves, so they have no uses or idle draw. Costs leave out the standing charge.`,
  };
}

async function applianceTiming(args, env) {
  const h = await homeOf(args, env);
  const data = await env.load(`appliances_${h.home}.json`);
  const a = findAppliance(args.appliance, data.appliances);
  const byHour = Array.from({ length: 24 }, (_, hr) => a.week.reduce((t, row) => t + (row[hr] ?? 0), 0) / 7);
  const busiest = byHour.map((wh, hr) => ({ hour: `${hh(hr)}-${hh(hr + 1)}`, wh: r1(wh) })).sort((x, y) => y.wh - x.wh).slice(0, 3);
  const starts = a.starts.reduce((t, n) => t + n, 0);
  const peakYear = a.kwh_day * (a.peak_share ?? 0) * YEAR;
  return {
    home: h.home, appliance: a.name, always_on: a.background,
    whole_year: { kwh: r1(a.kwh_day * YEAR), cost_gbp: pounds(a.kwh_day * YEAR, env.price) },
    average_day_wh_by_hour: byHour.map(r1),
    busiest_hours: busiest,
    kwh_by_weekday: Object.fromEntries(a.week.map((row, i) => [WEEKDAYS[i], r3(row.reduce((t, v) => t + (v ?? 0), 0) / 1000)])),
    usual_start_hours: a.background || !starts ? null
      : a.starts.map((n, hr) => ({ hour: hh(hr), share_of_uses: r2(n / starts) })).sort((x, y) => y.share_of_uses - x.share_of_uses).slice(0, 3),
    // Every use counted once, so the model need not guess about the hours left out above.
    uses_starting: a.background || !starts ? null : {
      'before 16:00': r2(a.starts.slice(0, 16).reduce((t, n) => t + n, 0) / starts),
      '16:00-19:00': r2(a.starts.slice(16, 19).reduce((t, n) => t + n, 0) / starts),
      'from 19:00': r2(a.starts.slice(19).reduce((t, n) => t + n, 0) / starts),
    },
    per_use_kwh: a.background || !a.wh_per_run ? null : { typical: r3(a.wh_per_run[1] / 1000), most_from: r3(a.wh_per_run[0] / 1000), most_to: r3(a.wh_per_run[2] / 1000) },
    evening_peak: { hours: '16:00-19:00', share_of_its_energy: a.peak_share, kwh_a_year_in_peak: r1(peakYear), cost_a_year_in_peak_gbp: pounds(peakYear, env.price) },
    price_p: env.price,
  };
}

async function compareAppliance(args, env) {
  const h = await homeOf(args, env);
  const data = await env.load(`appliances_${h.home}.json`);
  const a = findAppliance(args.appliance, data.appliances);
  const types = await env.load('appliance_types.json');
  const rows = [...(a.kind ? types.kinds[a.kind] ?? [] : [])].sort((x, y) => y.kwh_day - x.kwh_day);
  const mine = rows.find(r => r.home === h.home);
  if (!mine || rows.length < 2) return { home: h.home, appliance: a.name, kind: a.kind, note: 'No other REFIT home had this kind of appliance monitored, so there is nothing to compare it with.' };
  const v = rows.map(r => r.kwh_day).sort((x, y) => x - y), n = v.length;
  const middle = n % 2 ? v[(n - 1) / 2] : (v[n / 2 - 1] + v[n / 2]) / 2;
  return {
    home: h.home, appliance: a.name, kind: a.kind, homes_with_one: n,
    this_home_kwh_day: mine.kwh_day, middle_home_kwh_day: r3(middle), rank_from_highest: rows.indexOf(mine) + 1,
    homes: rows.map(r => ({ home: r.home, name: r.name, kwh_day: r.kwh_day, cost_year_gbp: pounds(r.kwh_day * YEAR, env.price) })),
    price_p: env.price, rule: types.rule,
  };
}

async function homePeriod(args, env) {
  const h = await homeOf(args, env);
  const from = day(args.from, 'from'), to = day(args.to, 'to');
  if (from > to) throw new Refusal('from is after to');
  const r = await env.load(`report_${h.home}.json`);
  const first = r.days[0][0], last = r.days[r.days.length - 1][0];
  const days = r.days.filter(d => d[0] >= from && d[0] <= to);
  if (!days.length) throw new Refusal(`home ${h.home} was recorded from ${first} to ${last}; choose dates in that range`);
  const full = days.filter(d => d[1] >= FULL);
  const base = { home: h.home, from, to, recorded_from: first, recorded_to: last, days_with_readings: days.length, complete_days: full.length };
  if (!full.length) return { ...base, note: 'None of these days is complete (at least 90% recorded), so there are no averages.' };
  const avg = f => full.reduce((t, d) => t + f(d), 0) / full.length;
  const kwh = avg(d => d[2]);
  const sorted = [...full].sort((x, y) => y[2] - x[2]);
  return {
    ...base,
    whole_home: { kwh_per_day: r2(kwh), cost_per_day_gbp: pounds(kwh, env.price) },
    highest_day: { date: sorted[0][0], weekday: weekday(sorted[0][0]), kwh: r2(sorted[0][2]) },
    lowest_day: { date: sorted.at(-1)[0], weekday: weekday(sorted.at(-1)[0]), kwh: r2(sorted.at(-1)[2]) },
    appliances: r.appliances.map((a, i) => ({
      name: a.name, kwh_per_day: r3(avg(d => d[3][i])), uses_per_day: a.background ? null : r2(avg(d => d[4][i] ?? 0)),
    })).sort((x, y) => y.kwh_per_day - x.kwh_per_day),
    price_p: env.price,
    note: 'The whole home includes everything on the meter, not only the monitored plugs.',
  };
}

async function getDay(args, env) {
  const h = await homeOf(args, env);
  const date = day(args.date, 'date');
  const r = await env.load(`report_${h.home}.json`);
  const row = r.days.find(d => d[0] === date);
  if (!row) throw new Refusal(`there are no readings for home ${h.home} on ${date}; it was recorded from ${r.days[0][0]} to ${r.days.at(-1)[0]}, with gaps`);
  const out = {
    home: h.home, date, weekday: weekday(date), recorded_share: row[1], complete: row[1] >= FULL,
    whole_home_kwh: r2(row[2]), cost_gbp: pounds(row[2], env.price), price_p: env.price,
    appliances: r.appliances.map((a, i) => ({ name: a.name, kwh: r3(row[3][i]), uses: a.background ? null : row[4][i] })),
  };
  const replay = h.days.find(d => d.date === date);
  if (replay) {
    const d = await env.load(replay.file);
    for (const a of out.appliances) {
      const src = d.appliances.find(x => x.name === a.name);
      if (src && !src.background) a.each_use = src.events.map(e => ({ start: clock(e.start), minutes: Math.max(1, Math.round((e.end - e.start) / 60)), wh: e.wh }));
    }
    out.note = 'A replay day: each use is listed with its start time (local clock), length and energy.';
  } else if (!out.complete) out.note = 'Less than 90% of this day was recorded, so its totals are too low.';
  return out;
}

async function compareHomes(args, env) {
  const s = await env.load('supplier.json');
  const all = s.seasons.all;
  return {
    homes_count: all.homes_count,
    average_home: {
      kwh_day: all.daily_kwh, winter_kwh_day: s.seasons.winter?.daily_kwh, summer_kwh_day: s.seasons.summer?.daily_kwh,
      busiest_hour: `${hh(all.peak_hour)}-${hh(all.peak_hour + 1)}`,
      washing_share_of_evening_peak: all.shift.share_of_peak,
    },
    homes: all.homes.map(h => ({ home: h.home, kwh_day: h.kwh_day, evening_peak_share: h.peak_share, days_recorded: h.days })).sort((x, y) => y.kwh_day - x.kwh_day),
    note: 'Whole-home energy a day, from complete hours (at least 54 minutes recorded) averaged by hour of day, the same way for every home; days_recorded is those hours divided by 24. The evening peak is 16:00-19:00.',
  };
}

const RUN = {
  list_homes: listHomes, appliance_costs: applianceCosts, appliance_timing: applianceTiming,
  compare_appliance: compareAppliance, home_period: homePeriod, get_day: getDay, compare_homes: compareHomes,
};

/** Runs one tool call: { ok: true, result } or { ok: false, result: what to tell the model }. */
export async function runTool(name, args, env) {
  const fn = RUN[name];
  if (!fn) return { ok: false, result: `there is no tool called ${name}` };
  try {
    return { ok: true, result: await fn(args && typeof args === 'object' ? args : {}, env) };
  } catch (e) {
    if (e instanceof Refusal) return { ok: false, result: e.message };
    throw e;
  }
}
