// Appliance Usage, homeowner Appliances page: every monitored appliance of a real home, then one at a time.
// Plain SVG and DOM, no libraries; reads data/homes.json, data/appliances_<home>.json and
// data/appliance_types.json (built by usage/appliances.py).

import { $, el, h, revealChecked } from '../lib/dom.js';
import { showTip, hideTip } from '../lib/tooltip.js';
import { energyWh, hh, pct, pounds } from '../lib/format.js';
import { fmt } from '../lib/dates.js';
import { niceMax, widthOf, onWidthChange, NARROW } from '../lib/chart.js';
import { homeButtons } from '../lib/homes.js';
import { photo } from '../lib/photos.js';
import { price, setPrice, cost, DEFAULT_P, DEFAULT_SOURCE } from '../lib/price.js';
import '../components/app-header.js';
import '../components/app-footer.js';

const YEAR = 365;
const IDLE_MIN_W = 1; // idle draw below this is not worth a mention
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const WEEKDAYS_LONG = ['Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays', 'Sundays'];
const SHIFTABLE = ['Washing machine', 'Washer-dryer', 'Tumble dryer', 'Dishwasher'];

const S = { homes: [], home: null, data: null, kinds: null, pick: null };

const kwhYear = a => a.kwh_day * YEAR;
const perDay = x => energyWh(x * 1000); // kWh a day as "554 Wh" or "1.4 kWh"
const kwhText = x => `${x >= 100 ? Math.round(x) : x.toFixed(1)} kWh`;
const idleYearKwh = a => a.idle_w * 24 * YEAR / 1000;
const hasIdle = a => !a.background && a.idle_w >= IDLE_MIN_W;
const slug = name => name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
const link = a => `?home=${S.home}&appliance=${slug(a.name)}`;

/** Its average day as 24 hourly Wh values, over all weekdays. */
const dayShape = a => Array.from({ length: 24 }, (_, hr) => a.week.reduce((t, row) => t + (row[hr] ?? 0), 0) / 7);

/** "1.3–1.5 kWh" rather than "1.3 kWh–1.5 kWh" when both ends share a unit. */
function range(lo, hi) {
  const a = energyWh(lo), b = energyWh(hi), unit = b.split(' ')[1];
  return a.endsWith(` ${unit}`) ? `${a.split(' ')[0]}–${b}` : `${a}–${b}`;
}

/** One line on how it is used. */
function usage(a) {
  if (a.background) return `always on · ${Math.round(a.kwh_day * 1000 / 24)} W on average`;
  if (!a.runs_week || a.runs_week < 0.5) return hasIdle(a) ? `hardly ever switched on · ${a.idle_w} W on standby` : 'hardly ever switched on';
  return `${a.runs_week < 10 ? a.runs_week.toFixed(1) : Math.round(a.runs_week)} uses a week · ${energyWh(a.wh_per_run[1])} a use`;
}

// ---------- all appliances ----------

function renderList() {
  const apps = [...S.data.appliances].sort((x, y) => y.kwh_day - x.kwh_day);
  const total = apps.reduce((t, a) => t + kwhYear(a), 0);
  $('t-total').textContent = `${pounds(cost(total))} a year`;
  $('t-total-note').textContent = `${apps.length} appliances · ${kwhText(total)} a year`;
  $('t-top').textContent = apps[0].name;
  $('t-top-note').textContent = `${pounds(cost(kwhYear(apps[0])))} a year · ${pct(kwhYear(apps[0]) / total)} of the total`;
  const idle = apps.filter(hasIdle);
  const idleKwh = idle.reduce((t, a) => t + idleYearKwh(a), 0);
  $('t-idle').textContent = idle.length ? `${pounds(cost(idleKwh))} a year` : 'Nothing';
  $('t-idle-note').textContent = idle.length ? idle.map(a => `${a.name} ${a.idle_w} W`).join(' · ') : 'everything switches fully off between uses';
  const peakKwh = apps.reduce((t, a) => t + a.kwh_day * (a.peak_share ?? 0), 0) / apps.reduce((t, a) => t + a.kwh_day, 0);
  $('t-peak').textContent = pct(peakKwh);
  $('t-peak-note').textContent = `of their energy, between ${hh(S.data.peak[0])} and ${hh(S.data.peak[1])}, when the grid is busiest`;
  $('list-title').textContent = `Home ${S.home}'s appliances`;

  const max = kwhYear(apps[0]);
  $('apps').replaceChildren(...apps.map(a => {
    const shape = dayShape(a), top = Math.max(...shape) || 1;
    return h('li', {}, h('a', { class: 'app-row', href: link(a) },
      photo(a.name, 48),
      h('span', { class: 'app-main' },
        h('b', {}, a.name),
        h('small', {}, usage(a)),
        h('span', { class: 'app-strip', 'aria-hidden': 'true' }, ...shape.map(v => h('i', { style: `opacity:${(0.08 + 0.92 * v / top).toFixed(2)}` })))),
      h('span', { class: 'app-cost' },
        h('b', {}, pounds(cost(kwhYear(a)))),
        h('small', {}, `${kwhText(kwhYear(a))} a year`),
        h('span', { class: 'app-share', 'aria-hidden': 'true' }, h('i', { class: a.background ? 'bg' : '', style: `width:${Math.max(2, kwhYear(a) / max * 100)}%` }))),
      h('span', { class: 'chev', 'aria-hidden': 'true' }, h('span', { class: 'chev-text' }, 'Details'), ' ›')));
  }));
}

// ---------- one appliance ----------

function renderDetail(a) {
  const year = kwhYear(a);
  // Every appliance in the home, to jump between them without going back to the list.
  $('app-chips').replaceChildren(...[...S.data.appliances].sort((x, y) => y.kwh_day - x.kwh_day).map(x =>
    h('a', { class: 'app-chip', href: link(x), ...(x === a ? { 'aria-current': 'page' } : {}) }, photo(x.name, 28), x.name)));
  $('app-chips').querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  $('d-photo').replaceChildren(photo(a.name, 160));
  $('d-story').textContent = story(a);
  drawClock(a);
  drawSpectrum(a);
  $('d-name').textContent = a.name;
  $('d-sub').textContent = `Home ${S.home} · recorded on ${S.data.complete_days} full days, ${fmt(S.data.first, { month: 'short', year: 'numeric' })} to ${fmt(S.data.last, { month: 'short', year: 'numeric' })}`;
  $('d-peak').textContent = pct(a.peak_share ?? 0);
  $('d-peak-note').textContent = `of its energy, ${pounds(cost(year * (a.peak_share ?? 0)))} a year, between ${hh(S.data.peak[0])} and ${hh(S.data.peak[1])}`;
  $('d-day').textContent = perDay(a.kwh_day);
  $('d-day-note').textContent = a.background ? `${Math.round(a.kwh_day * 1000 / 24)} W on average, all day` : `${pounds(cost(a.kwh_day))} a day`;
  if (a.background) {
    $('d-uses-label').textContent = 'Runs';
    $('d-uses').textContent = 'All the time';
    $('d-uses-note').textContent = 'switches itself on and off';
  } else {
    $('d-uses-label').textContent = 'Uses a week';
    $('d-uses').textContent = a.runs_week ? (a.runs_week < 10 ? a.runs_week.toFixed(1) : String(Math.round(a.runs_week))) : '–';
    $('d-uses-note').textContent = a.wh_per_run
      ? `${energyWh(a.wh_per_run[1])} (${pounds(cost(a.wh_per_run[1] / 1000))}) a use, usually ${range(a.wh_per_run[0], a.wh_per_run[2])}`
      : 'no runs found';
  }
  $('d-idle').textContent = a.background ? '–' : hasIdle(a) ? `${a.idle_w} W` : `Under ${IDLE_MIN_W} W`;
  $('d-idle-note').textContent = a.background ? 'always on, so it has no standby' : hasIdle(a)
    ? `${pounds(cost(idleYearKwh(a)))} a year while not in use` : 'switches fully off between uses';

  const share = a.peak_share ?? 0;
  const later = SHIFTABLE.includes(a.kind) ? ` A ${a.kind.toLowerCase()} can usually start later: on a tariff that charges more at these hours, that is where it would save.` : '';
  $('peak-note').textContent = `${pct(share)} of its energy is used between ${hh(S.data.peak[0])} and ${hh(S.data.peak[1])}, when the grid is busiest.${later}`;
  $('week-hint').textContent = a.background
    ? 'Average energy in each hour of each weekday. The stronger the colour, the more energy; an even colour means it runs all day by itself.'
    : 'Average energy in each hour of each weekday. The stronger the colour, the more energy.';
  drawWeek(a);
  drawWeeks(a);
  drawCompare(a);
}

// Parts of the day, for saying when an appliance is usually started.
const PARTS = [['at night', 0, 6], ['in the morning', 6, 12], ['in the afternoon', 12, 17], ['in the evening', 17, 22], ['at night', 22, 24]];

/** One plain sentence about the appliance, from its numbers. */
function story(a) {
  const w = Math.round(a.kwh_day * 1000 / 24);
  if (a.background) return `Always on: it draws ${w} W on average, day and night, which comes to ${pounds(cost(a.kwh_day))} a day.`;
  if (!a.runs_week || a.runs_week < 0.5) return hasIdle(a) ? `Hardly ever switched on, but it draws ${a.idle_w} W on standby the rest of the time.` : 'Hardly ever switched on.';
  const perDayUses = a.runs_week / 7;
  const often = perDayUses >= 1.5 ? `about ${Math.round(perDayUses)} times a day` : a.runs_week >= 6 ? 'about once a day'
    : `about ${Math.round(a.runs_week)} ${Math.round(a.runs_week) === 1 ? 'time' : 'times'} a week`;
  const starts = a.starts.reduce((t, n) => t + n, 0);
  const shares = new Map();
  for (const [name, lo, hi] of PARTS) shares.set(name, (shares.get(name) ?? 0) + a.starts.slice(lo, hi).reduce((t, n) => t + n, 0) / (starts || 1));
  const [part, share] = [...shares].sort((x, y) => y[1] - x[1])[0];
  const when = share >= 0.4 ? `mostly ${part}` : 'throughout the day';
  return `Used ${often}, ${when}, at ${pounds(cost(a.wh_per_run[1] / 1000))} a go.`;
}

/** Its average day as a 24-hour clock: a bar out from the centre for each hour, peak time marked, the yearly cost inside. */
function drawClock(a) {
  const SIZE = 320, C = SIZE / 2, R0 = 60, R1 = 108;
  const shape = dayShape(a), max = Math.max(...shape) || 1;
  const svg = el('svg', { viewBox: `0 0 ${SIZE} ${SIZE}`, role: 'img', 'aria-label': `The ${a.name.toLowerCase()}'s average day by hour` });
  const at = (hr, r) => { const t = hr / 24 * 2 * Math.PI - Math.PI / 2; return [C + r * Math.cos(t), C + r * Math.sin(t)]; };
  const arc = (h0, h1, r) => { const [x0, y0] = at(h0, r), [x1, y1] = at(h1, r); return `M${x0},${y0}A${r},${r} 0 0 1 ${x1},${y1}`; };
  el('path', { class: 'clock-peak', d: arc(S.data.peak[0], S.data.peak[1], R1 + 8) }, svg);
  el('circle', { class: 'clock-face', cx: C, cy: C, r: R0 - 4 }, svg);
  shape.forEach((v, hr) => {
    const r = R0 + (R1 - R0) * Math.max(0.03, v / max);
    const [x0, y0] = at(hr + 0.5, R0), [x1, y1] = at(hr + 0.5, r);
    const bar = el('line', { class: 'clock-bar', x1: x0, y1: y0, x2: x1, y2: y1 }, svg);
    bar.addEventListener('mousemove', e => showTip(e, `<b>${hh(hr)}–${hh(hr + 1)}</b><br>${energyWh(v)} on an average day`));
    bar.addEventListener('mouseleave', hideTip);
  });
  for (const hr of [0, 6, 12, 18]) {
    // Sideways labels sit outside the peak arc, reading away from the ring.
    const [x, y] = at(hr, R1 + (hr % 12 ? 18 : 22));
    el('text', { x, y: y + 4, 'text-anchor': hr === 6 ? 'start' : hr === 18 ? 'end' : 'middle' }, svg).textContent = hh(hr);
  }
  el('text', { class: 'clock-money', x: C, y: C + 6, 'text-anchor': 'middle' }, svg).textContent = pounds(cost(kwhYear(a)));
  el('text', { class: 'clock-unit', x: C, y: C + 26, 'text-anchor': 'middle' }, svg).textContent = 'a year';
  $('d-clock').replaceChildren(svg);
}

/** Where this home sits among the homes with the same kind of appliance: one dot per home on a line. */
function drawSpectrum(a) {
  const rows = a.kind ? S.kinds.kinds[a.kind] ?? [] : [];
  const mine = rows.find(r => r.home === S.home && r.name === a.name);
  if (!mine || rows.length < 3) { $('d-spectrum').replaceChildren(); return; }
  const lo = Math.min(...rows.map(r => r.kwh_day)), hi = Math.max(...rows.map(r => r.kwh_day));
  const pos = v => (hi > lo ? (v - lo) / (hi - lo) : 0.5) * 100;
  $('d-spectrum').replaceChildren(
    h('p', { class: 'spectrum-label' }, `Among ${rows.length} homes with a ${a.kind.toLowerCase()}`),
    h('div', { class: 'spectrum-line' },
      ...rows.filter(r => r !== mine).map(r => h('i', { style: `left:${pos(r.kwh_day)}%`, title: `Home ${r.home}: ${perDay(r.kwh_day)} a day` })),
      h('b', { style: `left:${pos(mine.kwh_day)}%` })),
    h('p', { class: 'spectrum-ends' }, h('span', {}, `uses least · ${perDay(lo)} a day`), h('span', {}, `uses most · ${perDay(hi)} a day`)));
}

/** Weekday × hour heatmap: one hue, more energy is darker. */
function drawWeek(a) {
  const W = widthOf($('week-chart')), narrow = W < NARROW;
  const L = 36, top = 18, rowH = narrow ? 24 : 26, H = top + 7 * rowH;
  const cw = (W - L) / 24;
  const max = Math.max(1, ...a.week.flat().map(v => v ?? 0));
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `When the ${a.name.toLowerCase()} uses energy, by weekday and hour` });
  for (let hr = 0; hr <= 24; hr += narrow ? 6 : 3) {
    const anchor = hr === 24 ? 'end' : hr === 0 ? 'start' : 'middle';
    el('text', { x: L + hr * cw, y: 11, 'text-anchor': anchor }, svg).textContent = hh(hr);
  }
  a.week.forEach((row, wd) => {
    const y = top + wd * rowH;
    el('text', { x: 0, y: y + rowH / 2 + 4 }, svg).textContent = WEEKDAYS[wd];
    row.forEach((v, hr) => {
      const cell = el('rect', { class: 'heat', x: L + hr * cw + 1, y: y + 1, width: Math.max(1, cw - 2), height: rowH - 2, rx: 2, 'fill-opacity': v ? (0.06 + 0.94 * v / max).toFixed(2) : 0 }, svg);
      cell.addEventListener('mousemove', e => showTip(e, `<b>${WEEKDAYS_LONG[wd]} ${hh(hr)}–${hh(hr + 1)}</b><br>${v == null ? 'no readings' : `${energyWh(v)} on average`}`));
      cell.addEventListener('mouseleave', hideTip);
    });
  });
  $('week-chart').replaceChildren(svg);
}

/** Its average day in each week of the recording. */
function drawWeeks(a) {
  const W = widthOf($('weeks-chart')), narrow = W < NARROW;
  const L = narrow ? 48 : 56, R = 8, H = narrow ? 170 : 200, top = 10, bottom = H - 22;
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `Average day of the ${a.name.toLowerCase()} in each week` });
  const weeks = a.weekly, n = weeks.length;
  const max = niceMax(Math.max(0.001, ...weeks.map(w => w[1] ?? 0)));
  const y = v => bottom - v / max * (bottom - top);
  const slot = (W - L - R) / n, bw = Math.max(1, slot - Math.min(2, slot * 0.3));
  for (const t of [0, max / 2, max]) {
    el('line', { class: 'grid', x1: L, x2: W - R, y1: y(t), y2: y(t) }, svg);
    el('text', { x: L - 8, y: y(t) + 4, 'text-anchor': 'end' }, svg).textContent = t ? perDay(t) : '0';
  }
  // A label at the first week, then at each January and July (each January only on narrow charts),
  // skipping any that would crowd the first.
  const room = narrow ? 64 : 80;
  weeks.forEach(([start], i) => {
    const prev = weeks[i - 1]?.[0];
    const month = start.slice(5, 7);
    if (i === 0) {
      el('text', { x: L, y: H - 6, 'text-anchor': 'start' }, svg).textContent = fmt(start, { month: 'short', year: 'numeric' });
    } else if (i * slot >= room && prev.slice(5, 7) !== month && (month === '01' || (!narrow && month === '07'))) {
      el('line', { class: 'axis', x1: L + i * slot, x2: L + i * slot, y1: bottom, y2: bottom + 4 }, svg);
      el('text', { x: L + i * slot, y: H - 6, 'text-anchor': 'middle' }, svg).textContent = fmt(start, { month: 'short', year: 'numeric' });
    }
  });
  weeks.forEach(([start, v], i) => {
    if (v == null) return;
    const x = L + i * slot;
    el('rect', { class: 'bar', x, y: y(v), width: bw, height: Math.max(1, bottom - y(v)), rx: Math.min(2, bw / 2) }, svg);
    const hit = el('rect', { x, y: top, width: slot, height: bottom - top, fill: 'transparent' }, svg);
    hit.addEventListener('mousemove', e => showTip(e, `<b>Week of ${fmt(start, { day: 'numeric', month: 'short', year: 'numeric' })}</b><br>${perDay(v)} a day`));
    hit.addEventListener('mouseleave', hideTip);
  });
  el('line', { class: 'axis', x1: L, x2: W - R, y1: bottom, y2: bottom }, svg);
  $('weeks-chart').replaceChildren(svg);
}

/** The same kind of appliance in every home that has one, this home's highlighted. */
function drawCompare(a) {
  const rows = [...(S.kinds.kinds[a.kind] ?? [])].sort((x, y) => y.kwh_day - x.kwh_day);
  const mine = rows.find(r => r.home === S.home && r.name === a.name);
  if (!a.kind || rows.length < 2 || !mine) {
    $('compare-note').textContent = 'None of the other homes had one of these measured, so there is nothing to compare it with.';
    $('compare-chart').replaceChildren();
    return;
  }
  const sorted = rows.map(r => r.kwh_day).sort((x, y) => x - y);
  const mid = sorted.length % 2 ? sorted[(sorted.length - 1) / 2] : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2;
  const rank = rows.indexOf(mine) + 1;
  const ratio = mine.kwh_day / mid;
  const words = ratio > 1.25 ? `more than the middle home's ${perDay(mid)}` : ratio < 0.8 ? `less than the middle home's ${perDay(mid)}` : `close to the middle home's ${perDay(mid)}`;
  $('compare-note').textContent = `${rows.length} homes had a ${a.kind.toLowerCase()} measured. Home ${S.home}'s ${a.kind.toLowerCase()} uses ${perDay(mine.kwh_day)} a day, ${words}; it is ${rank === 1 ? 'the highest' : rank === rows.length ? 'the lowest' : `number ${rank} from the top`}.`;

  const W = widthOf($('compare-chart')), narrow = W < NARROW, R = 8;
  const RH = narrow ? 40 : 26, top = 22, HL = narrow ? 0 : 150, HR = narrow ? R : 120, HH = top + rows.length * RH + 24;
  const svg = el('svg', { viewBox: `0 0 ${W} ${HH}`, role: 'img', 'aria-label': `Energy a day of the ${a.kind.toLowerCase()} in each home` });
  const max = niceMax(rows[0].kwh_day);
  const x = v => HL + v / max * (W - HL - HR);
  for (const t of [0, max / 2, max]) {
    el('line', { class: 'grid', x1: x(t), x2: x(t), y1: top, y2: HH - 20 }, svg);
    el('text', { x: x(t), y: HH - 4, 'text-anchor': t === 0 && narrow ? 'start' : t === max && narrow ? 'end' : 'middle' }, svg).textContent = t ? perDay(t) : '0';
  }
  el('line', { class: 'median', x1: x(mid), x2: x(mid), y1: top - 4, y2: HH - 20 }, svg);
  el('text', { x: x(mid), y: top - 8, 'text-anchor': 'middle' }, svg).textContent = `middle home ${perDay(mid)}`;
  rows.forEach((r, i) => {
    const y = top + i * RH, me = r === mine;
    const label = r.name === a.kind ? `Home ${r.home}` : `Home ${r.home} · ${r.name}`;
    const g = el('g', { class: me ? 'compare-row me' : 'compare-row' }, svg);
    el('text', { class: 'lane-name halo', x: 0, y: y + 17 }, g).textContent = me ? `${label} (this home)` : label;
    if (narrow) {
      el('rect', { class: me ? 'bar' : 'bar bg', x: 0, y: y + 24, width: Math.max(2, x(r.kwh_day)), height: 10, rx: 3 }, g);
      el('text', { class: 'lane-name halo', x: W, y: y + 17, 'text-anchor': 'end' }, g).textContent = `${perDay(r.kwh_day)} a day`;
    } else {
      el('rect', { class: me ? 'bar' : 'bar bg', x: HL, y: y + 6, width: Math.max(2, x(r.kwh_day) - HL), height: RH - 12, rx: 3 }, g);
      el('text', { class: 'lane-name halo', x: x(r.kwh_day) + 8, y: y + 17 }, g).textContent = perDay(r.kwh_day);
    }
    const hit = el('rect', { x: 0, y, width: W, height: RH, fill: 'transparent' }, g);
    hit.addEventListener('mousemove', e => showTip(e, `<b>Home ${r.home}</b> · ${r.name}<br>${perDay(r.kwh_day)} a day · ${pounds(cost(r.kwh_day * YEAR))} a year<br><span class="tip-muted">${r.days} fully recorded days</span>`));
    hit.addEventListener('mouseleave', hideTip);
  });
  $('compare-chart').replaceChildren(svg);
}

// ---------- page ----------

function render() {
  for (const b of $('homes').children) b.setAttribute('aria-checked', String(+b.dataset.home === S.home));
  revealChecked($('homes'));
  const a = S.pick && S.data.appliances.find(x => slug(x.name) === S.pick);
  $('list-view').hidden = !!a;
  $('detail-view').hidden = !a;
  $('back').href = `?home=${S.home}`;
  document.title = a ? `Appliance Usage · ${a.name}, home ${S.home}` : 'Appliance Usage · appliances';
  if (a) renderDetail(a); else renderList();
  const p = price();
  $('price-note').textContent = p === DEFAULT_P
    ? `Costs use ${DEFAULT_P}p per kWh: ${DEFAULT_SOURCE}. Change it to your own rate above; it stays in this browser.`
    : `Costs use your price of ${p}p per kWh. Clear the box to go back to ${DEFAULT_P}p (${DEFAULT_SOURCE}).`;
}

async function loadHome(home, pick = null) {
  S.data = await (await fetch(`data/appliances_${home}.json`)).json();
  S.home = home;
  S.pick = S.data.appliances.some(x => slug(x.name) === pick) ? pick : null;
  history.replaceState(null, '', S.pick ? `?home=${home}&appliance=${S.pick}` : `?home=${home}`);
  render();
}

async function main() {
  const [homes, kinds] = await Promise.all([
    fetch('data/homes.json').then(r => r.json()),
    fetch('data/appliance_types.json').then(r => r.json()),
  ]);
  S.homes = homes; S.kinds = kinds;
  // A new home opens on its list of appliances.
  $('homes').replaceChildren(...homeButtons(S.homes, home => loadHome(home)));

  const input = $('price');
  input.value = price();
  input.addEventListener('change', () => { setPrice(parseFloat(input.value)); input.value = price(); render(); });

  // Opening an appliance or going back to the list changes the address, so Back in the browser works.
  document.addEventListener('click', e => {
    const a = e.target.closest('a.app-row, a.app-chip, a#back');
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    const q = new URLSearchParams(a.getAttribute('href'));
    S.pick = q.get('appliance');
    history.pushState(null, '', a.getAttribute('href'));
    render();
    scrollTo({ top: 0 });
  });
  addEventListener('popstate', () => { S.pick = new URLSearchParams(location.search).get('appliance'); render(); });
  onWidthChange([$('week-chart'), $('weeks-chart'), $('compare-chart')], () => { if (S.pick) render(); });

  // ?home=2&appliance=kettle opens one appliance.
  const q = new URLSearchParams(location.search);
  const home = +q.get('home');
  await loadHome(S.homes.some(x => x.home === home) ? home : S.homes[0].home, q.get('appliance'));
}

main().catch(err => { $('list-title').textContent = `Could not load the data: ${err.message}`; });
