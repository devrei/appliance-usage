// Appliance Usage landing page. Every preview, number and fact on it comes from the same data files
// as the app; the costs use the visitor's electricity price (33p per kWh until they set their own).

import { $, el, h } from '../lib/dom.js';
import { DAY, hh, pounds } from '../lib/format.js';
import { fmt } from '../lib/dates.js';
import { photo } from '../lib/photos.js';
import { cost } from '../lib/price.js';
import { dayClock } from '../lib/clock.js';
import '../components/site-header.js';
import '../components/site-footer.js';

const HOME = 2, DAY_SHOWN = '2015-01-09', FEATURED = 'Dishwasher';
const YEAR = 365;
const json = f => fetch(`data/${f}`).then(r => r.json());

// The hero's game: three real pairs where the answer is not the obvious one. Which side wins is
// worked out from the data at the visitor's price, never written down here.
const ROUNDS = [[2, 'Fridge-freezer', 'Dishwasher'], [9, 'Kettle', 'Electric heater'], [19, 'Microwave', 'Bread maker']];
const slug = name => name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
const yearCost = a => cost(a.kwh_day * YEAR);
const lower = a => a.name.toLowerCase();

/** One line on why it cost what it did: always on, or so many uses at so much each. */
function why(a) {
  if (a.background || !a.runs_week) return `always on · ${pounds(cost(a.kwh_day))} a day`;
  const uses = a.runs_week < 10 ? a.runs_week.toFixed(1) : Math.round(a.runs_week);
  return `${uses} uses a week · ${pounds(cost(a.wh_per_run[1] / 1000))} a use`;
}

function guess(homes) {
  let round = 0, right = 0;
  const show = () => {
    const [home, ...names] = ROUNDS[round], data = homes[home];
    const pair = names.map(n => data.appliances.find(a => a.name === n));
    $('guess-home').textContent = `Home ${home}`;
    $('guess-round').textContent = `${round + 1} of ${ROUNDS.length}`;
    $('guess-verdict').textContent = '';
    $('guess-next').replaceChildren();
    $('guess-pair').replaceChildren(...pair.map(a => {
      const b = h('button', { type: 'button', class: 'guess-pick' }, photo(a.name, 96), h('b', {}, a.name));
      b.addEventListener('click', () => reveal(home, data, pair, a));
      return b;
    }));
  };
  const reveal = (home, data, pair, picked) => {
    const [win, lose] = yearCost(pair[0]) >= yearCost(pair[1]) ? pair : [pair[1], pair[0]];
    if (picked === win) right++;
    $('guess-pair').replaceChildren(...pair.map(a => h('div', { class: `guess-pick shown ${a === win ? 'win' : ''}` },
      dayClock(a, data.peak, pounds(yearCost(a))),
      h('small', { class: 'guess-tag' }, a === picked ? 'Your pick' : '\u00a0'),
      h('b', {}, a.name),
      h('span', { class: 'guess-why' }, why(a)))));
    const times = yearCost(win) / yearCost(lose);
    $('guess-verdict').replaceChildren(h('b', {}, picked === win ? 'Right. ' : 'Not this time. '),
      `The ${lower(win)} cost ${times < 10 ? times.toFixed(1) : Math.round(times)} times as much as the ${lower(lose)}.`);
    const last = round === ROUNDS.length - 1;
    const next = h('button', { type: 'button', class: 'button' }, last ? 'Play again' : 'Next pair ›');
    next.addEventListener('click', () => { if (last) { round = 0; right = 0; } else round++; show(); });
    if (last) $('guess-verdict').append(h('span', { class: 'guess-score' }, ` You got ${right} of ${ROUNDS.length}.`));
    $('guess-next').replaceChildren(next,
      h('a', { class: 'go', href: `appliances.html?home=${home}&appliance=${slug(win.name)}` }, `Open the ${lower(win)} ›`));
    next.focus({ preventScroll: true });
  };
  show();
}

/** One appliance's week as a weekday × hour grid, darker for more energy. */
function miniWeek(week) {
  const L = 30, top = 16, cw = 14, rh = 16, W = L + 24 * cw, H = top + 7 * rh;
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}` });
  const max = Math.max(1, ...week.flat().map(v => v ?? 0));
  for (const hr of [0, 6, 12, 18, 24]) {
    el('text', { x: L + hr * cw, y: 10, 'text-anchor': hr === 0 ? 'start' : hr === 24 ? 'end' : 'middle' }, svg).textContent = hh(hr);
  }
  week.forEach((row, d) => {
    if (d === 0 || d === 6) el('text', { x: 0, y: top + d * rh + 12 }, svg).textContent = d ? 'Sun' : 'Mon';
    row.forEach((v, hr) => el('rect', { class: 'heat', x: L + hr * cw + 1, y: top + d * rh + 1, width: cw - 2, height: rh - 2, rx: 2,
      'fill-opacity': v ? (0.06 + 0.94 * v / max).toFixed(2) : 0 }, svg));
  });
  return svg;
}

/** One real day as a dial: a ring per appliance, arcs where it was on. */
function miniDial(d) {
  const S = 240, C = S / 2, R = 100; // room outside the rings for the hour labels
  const svg = el('svg', { viewBox: `0 0 ${S} ${S}` });
  const step = Math.min(10, 70 / d.appliances.length), sw = step - 2;
  const polar = (t, r) => { const a = t / DAY * 2 * Math.PI - Math.PI / 2; return [C + r * Math.cos(a), C + r * Math.sin(a)]; };
  d.appliances.forEach((a, i) => {
    const r = R - i * step;
    el('circle', { class: 'track', cx: C, cy: C, r, 'stroke-width': sw }, svg);
    for (const ev of a.events) {
      const t1 = Math.min(Math.max(ev.end, ev.start + 300), ev.start + DAY - 1);
      const [x0, y0] = polar(ev.start, r), [x1, y1] = polar(t1, r);
      el('path', { class: `arc${a.background ? ' bg' : ''}`, 'stroke-width': sw,
        d: `M${x0},${y0}A${r},${r} 0 ${t1 - ev.start > DAY / 2 ? 1 : 0} 1 ${x1},${y1}` }, svg);
    }
  });
  for (const [t, label] of [[0, '00:00'], [DAY / 2, '12:00']]) {
    el('text', { x: C, y: t ? S - 4 : 11, 'text-anchor': 'middle' }, svg).textContent = label;
  }
  return svg;
}

/** The average home through the day, the evening peak in colour, with an hour axis. */
function dayBars(s, peak) {
  const W = 480, H = 170, bottom = H - 20, slot = W / 24;
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}` });
  const max = Math.max(...s.hours.map(x => x.total));
  s.hours.forEach((x, hr) => {
    const bh = x.total / max * (bottom - 8);
    el('rect', { class: hr >= peak[0] && hr < peak[1] ? 'bar' : 'bar bg', x: hr * slot + 2, y: bottom - bh, width: slot - 4, height: bh, rx: 3 }, svg);
  });
  el('line', { class: 'axis', x1: 0, x2: W, y1: bottom, y2: bottom }, svg);
  for (const hr of [0, 6, 12, 18, 24]) {
    el('text', { x: hr * slot, y: H - 4, 'text-anchor': hr === 0 ? 'start' : hr === 24 ? 'end' : 'middle' }, svg).textContent = hh(hr);
  }
  return svg;
}

const minutes = m => (m >= 60 ? `${Math.floor(m / 60)} h ${Math.round(m % 60)} min` : `${Math.round(m)} min`);

async function main() {
  const [apps, kinds, day, sup, apps9, apps19] = await Promise.all([
    json(`appliances_${HOME}.json`), json('appliance_types.json'), json(`day_${HOME}_${DAY_SHOWN}.json`), json('supplier.json'),
    json('appliances_9.json'), json('appliances_19.json'),
  ]);

  guess({ 2: apps, 9: apps9, 19: apps19 });

  const dish = apps.appliances.find(a => a.name === FEATURED);
  $('art-week').replaceChildren(miniWeek(dish.week));
  const rows = [...kinds.kinds[dish.kind]].sort((x, y) => y.kwh_day - x.kwh_day);
  const rank = rows.findIndex(r => r.home === HOME && r.name === dish.name) + 1;
  const place = ['the highest', 'the second highest', 'the third highest'][rank - 1] ?? `number ${rank}`;
  $('fact-week').textContent = `It cost ${pounds(cost(dish.kwh_day * YEAR))} a year, ${place} of the ${rows.length} homes that had a dishwasher monitored.`;

  $('art-day').replaceChildren(miniDial(day));
  $('cap-day').textContent = `Home ${HOME} on ${fmt(DAY_SHOWN, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}: one ring per appliance, the arcs are when each was on.`;
  const kettle = day.appliances.find(a => a.name === 'Kettle');
  const dishDay = day.appliances.find(a => a.name === FEATURED);
  const longest = Math.max(...dishDay.events.map(e => e.end - e.start)) / 60;
  $('fact-day').textContent = `That day the kettle went on ${kettle.events.length} times and the dishwasher ran for ${minutes(longest)}.`;

  const all = sup.seasons.all;
  $('art-supplier').replaceChildren(dayBars(all, sup.peak));
  $('supplier-numbers').replaceChildren(
    h('div', {}, h('dt', {}, 'The average home'), h('dd', {}, `${all.daily_kwh.toFixed(1)} kWh`, h('small', {}, 'a day'))),
    h('div', {}, h('dt', {}, 'Busiest hour'), h('dd', {}, `${hh(all.peak_hour)}–${hh(all.peak_hour + 1)}`)),
    h('div', {}, h('dt', {}, 'Washing and drying'), h('dd', {}, `${Math.round(all.shift.share_of_peak * 100)}%`, h('small', {}, 'of the evening peak'))));
}

main().catch(() => {}); // the page still reads fine without the previews
