// @ts-check
// Appliance Usage, homeowner Overview: one home at a glance. Reads data/homes.json, data/supplier.json
// (every home's average day), data/report_<home>.json (each recorded day), data/appliances_<home>.json
// and data/appliance_types.json. Every sentence is worked out from those files.

import { $, el, h } from '../lib/dom.js';
import { loadData } from '../lib/data.js';
import { YEAR, applianceHref, kwhYear, perDay, standbyKwhYear } from '../lib/appliance.js';
import { showTip, hideTip } from '../lib/tooltip.js';
import { hh, kwh, pct, pounds } from '../lib/format.js';
import { fmt } from '../lib/dates.js';
import { niceMax, widthOf, onWidthChange, NARROW } from '../lib/chart.js';
import { homeButtons, markHome } from '../lib/homes.js';
import { FULL, MIN_FULL_DAYS, MIN_HOMES, SHIFTABLE } from '../lib/rules.js';
import { median } from '../lib/stats.js';
import { photo } from '../lib/photos.js';
import { price, cost, priceNote, wirePriceInput } from '../lib/price.js';
import { howLink } from '../lib/how.js';
import '../components/app-header.js';
import '../components/app-footer.js';

const STANDBY_WORTH = 1; // £ a year below which standby is not worth a mention
const FAR_ABOVE = 1.5; // times the middle home's use that counts as far above

/**
 * @typedef {import('../lib/data-types.js').ReplayHome} ReplayHome
 * @typedef {import('../lib/data-types.js').Supplier} Supplier
 * @typedef {import('../lib/data-types.js').KindsFile} KindsFile
 * @typedef {import('../lib/data-types.js').Report} Report
 * @typedef {import('../lib/data-types.js').ApplianceFile} ApplianceFile
 * @typedef {import('../lib/data-types.js').Appliance} Appliance
 * @typedef {{ month: string, n: number, avg: number | null }} Month  avg: null with too few complete days
 */

/**
 * The page's state. main and loadHome fill it before anything is drawn, so it is typed as always there.
 * @type {{ homes: ReplayHome[], sup: Supplier, kinds: KindsFile, home: number, report: Report, apps: ApplianceFile }}
 */
const S = { homes: [], sup: /** @type {any} */ (null), kinds: /** @type {any} */ (null), home: 0, report: /** @type {any} */ (null), apps: /** @type {any} */ (null) };

const appLink = name => applianceHref(S.home, name);
const ordinal = n => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
const lower = name => name.charAt(0).toLowerCase() + name.slice(1);

/**
 * The whole home's average complete day, from the day-by-day report (the days the appliance figures use).
 * The headline uses supplier.json's figure instead, which is worked out the same way for all 20 homes so
 * they can be ranked; the two differ slightly (home 2: 11.08 against 10.93 kWh). Shares of the home's
 * energy use this one, so an appliance and its home are measured over the same days.
 */
function reportAverage() {
  const full = S.report.days.filter(d => d[1] >= FULL);
  return full.reduce((t, d) => t + d[2], 0) / full.length;
}

// ---------- the summary ----------

function renderSummary() {
  const all = S.sup.seasons.all.homes;
  const me = all.find(x => x.home === S.home);
  if (!me) throw new Error(`home ${S.home} is not in supplier.json`);
  const day = me.kwh_day;
  const ranked = [...all].sort((a, b) => b.kwh_day - a.kwh_day);
  const rank = ranked.indexOf(me) + 1;
  const mid = median(all.map(x => x.kwh_day));
  const ratio = day / mid;
  const versus = ratio > 1.1 ? 'more than' : ratio < 0.9 ? 'less than' : 'about the same as';

  $('headline').textContent = `Home ${S.home} used ${kwh(day)} on an average day: about ${pounds(cost(day))} a day, or ${pounds(cost(day * YEAR))} a year. That is ${versus} the middle of the 20 homes, at ${kwh(mid)} a day.`;
  $('t-day').textContent = kwh(day);
  $('t-day-note').textContent = `${pounds(cost(day))} a day`;
  $('t-year').textContent = pounds(cost(day * YEAR));
  $('t-year-note').textContent = `${kwh(day * YEAR)} at ${price()}p per kWh`;
  $('t-rank').textContent = rank === 1 ? 'Uses the most' : rank === ranked.length ? 'Uses the least' : `${ordinal(rank)} highest`;
  $('t-rank-note').textContent = `the middle home used ${kwh(mid)} a day`;
  $('t-peak').textContent = pct(me.peak_share);
  $('t-peak-note').textContent = `of its energy, between ${hh(S.sup.peak[0])} and ${hh(S.sup.peak[1])}`;
}

// ---------- worth a look ----------

/** Short findings from this home's data, each pointing at the page with the detail. */
function insights() {
  const apps = S.apps.appliances;
  const out = [];
  const byCost = [...apps].sort((a, b) => b.kwh_day - a.kwh_day);
  const total = apps.reduce((t, a) => t + a.kwh_day, 0);
  const top = byCost[0];
  out.push({ tag: 'Biggest cost', href: appLink(top.name),
    text: `The ${lower(top.name)} costs ${pounds(cost(kwhYear(top)))} a year, ${pct(top.kwh_day / total)} of what the measured appliances cost.` });

  const later = apps.filter(/** @returns {a is Appliance & { peak_share: number }} */ a => SHIFTABLE.includes(a.kind ?? '') && !!a.peak_share)
    .sort((a, b) => b.kwh_day * b.peak_share - a.kwh_day * a.peak_share)[0];
  if (later) {
    const peakYear = later.kwh_day * later.peak_share * YEAR;
    out.push({ tag: 'Could run later', href: appLink(later.name),
      text: `${pct(later.peak_share)} of the ${lower(later.name)}'s energy (${pounds(cost(peakYear))} a year) is used between ${hh(S.sup.peak[0])} and ${hh(S.sup.peak[1])}, when the grid is busiest. Starting it later would move that out of peak time.` });
  }

  const standby = apps.filter(/** @returns {a is Appliance & { idle_w: number }} */ a => !a.background && a.idle_w != null && a.idle_w >= 1);
  const standbyCost = cost(standby.reduce((t, a) => t + standbyKwhYear(a.idle_w), 0));
  out.push(standbyCost >= STANDBY_WORTH
    ? { tag: 'Standby', href: appLink(standby.sort((a, b) => b.idle_w - a.idle_w)[0].name),
        text: `${standby.map(a => a.name).join(' and ')} ${standby.length > 1 ? 'cost' : 'costs'} ${pounds(standbyCost)} a year on standby, while not in use.` }
    : { tag: 'Standby', good: true, href: 'appliances.html?home=' + S.home,
        text: 'Nothing here wastes money on standby: every appliance switches fully off between uses.' });

  const far = apps.flatMap(a => {
    const rows = a.kind ? S.kinds.kinds[a.kind] ?? [] : [];
    const mine = rows.find(r => r.home === S.home);
    return a.kind && rows.length >= MIN_HOMES && mine ? [{ a, kind: a.kind, mine: mine.kwh_day, mid: median(rows.map(r => r.kwh_day)), n: rows.length }] : [];
  }).sort((x, y) => y.mine / y.mid - x.mine / x.mid)[0];
  out.push(far && far.mine / far.mid >= FAR_ABOVE
    ? { tag: 'Compared with others', href: appLink(far.a.name),
        text: `The ${lower(far.a.name)} uses ${(far.mine / far.mid).toFixed(1)} times what the middle home's ${far.kind.toLowerCase()} uses: ${perDay(far.mine)} a day against ${perDay(far.mid)}, among the ${far.n} homes that had one measured.` }
    : { tag: 'Compared with others', good: true, href: 'appliances.html?home=' + S.home,
        text: 'No appliance here uses far more than the same kind of appliance in other homes.' });
  return out;
}

function renderInsights() {
  $('insights').replaceChildren(...insights().map(i => h('li', {}, h('a', { href: i.href, class: i.good ? 'good' : '' },
    h('small', {}, i.tag), h('span', {}, i.text), h('span', { class: 'chev', 'aria-hidden': 'true' }, '›')))));
}

// ---------- where the energy goes ----------

function renderSplit() {
  const apps = [...S.apps.appliances].sort((a, b) => b.kwh_day - a.kwh_day);
  const home = reportAverage();
  const measured = apps.reduce((t, a) => t + a.kwh_day, 0);
  const share = Math.min(1, measured / home);
  $('split-hint').textContent = `Out of every 100 units this home used, its ${apps.length} measured appliances used ${Math.round(share * 100)}. The rest went on everything else in the home.`;
  $('split').replaceChildren(h('i', { style: `width:${share * 100}%` }), h('i', { class: 'rest' }));
  $('split-legend').replaceChildren(
    h('li', {}, h('span', { class: 'sw measured' }), `${apps.length} measured appliances · ${pct(share)}`),
    h('li', {}, h('span', { class: 'sw rest' }), `Everything else: lights, cooker, shower and more · ${pct(1 - share)}`));
  $('top-apps').replaceChildren(...apps.slice(0, 3).map(a => h('li', {}, h('a', { href: appLink(a.name) },
    photo(a.name, 40),
    h('span', {}, h('b', {}, a.name), h('small', {}, `${pct(a.kwh_day / home)} of the home's energy`)),
    h('b', { class: 'money' }, pounds(cost(kwhYear(a))), h('small', {}, ' a year'))))));
  $('all-apps').setAttribute('href', `appliances.html?home=${S.home}`);
}

// ---------- month by month ----------

/** @returns {Month[]} */
function months() {
  const by = new Map();
  for (const d of S.report.days) {
    if (d[1] < FULL) continue;
    const m = d[0].slice(0, 7);
    if (!by.has(m)) by.set(m, []);
    by.get(m).push(d[2]);
  }
  // Every calendar month from the first recorded day to the last, so gaps in the recording show as gaps.
  const first = S.report.days[0][0], last = S.report.days[S.report.days.length - 1][0];
  const out = [];
  for (let y = +first.slice(0, 4), m = +first.slice(5, 7); `${y}-${String(m).padStart(2, '0')}` <= last.slice(0, 7); m === 12 ? (y++, m = 1) : m++) {
    const key = `${y}-${String(m).padStart(2, '0')}`, v = by.get(key) ?? [];
    out.push({ month: key, n: v.length, avg: v.length >= MIN_FULL_DAYS.month ? v.reduce((t, x) => t + x, 0) / v.length : null });
  }
  return out;
}

function drawMonths() {
  const ms = months();
  const W = widthOf($('months-chart')), narrow = W < NARROW;
  const L = 52, R = 4, H = narrow ? 180 : 220, top = 22, bottom = H - 24;
  const shown = ms.filter(/** @returns {m is Month & { avg: number }} */ m => m.avg != null);
  const hi = shown.reduce((a, b) => (b.avg > a.avg ? b : a)), lo = shown.reduce((a, b) => (b.avg < a.avg ? b : a));
  const max = niceMax(hi.avg);
  const y = v => bottom - v / max * (bottom - top);
  const slot = (W - L - R) / ms.length, bw = Math.max(2, slot - Math.max(2, slot * 0.25));
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `Average day in each month in home ${S.home}` });
  for (const t of [0, max / 2, max]) {
    el('line', { class: 'grid', x1: L, x2: W - R, y1: y(t), y2: y(t) }, svg);
    el('text', { x: L - 8, y: y(t) + 4, 'text-anchor': 'end' }, svg).textContent = t ? kwh(t) : '0';
  }
  ms.forEach((m, i) => {
    const x = L + i * slot + (slot - bw) / 2;
    const label = fmt(`${m.month}-01`, { month: 'short', year: 'numeric' });
    if (m.month.endsWith('-01') || i === 0) {
      el('text', { x: x + bw / 2, y: H - 6, 'text-anchor': i === 0 ? 'start' : 'middle' }, svg).textContent = narrow && i !== 0 ? m.month.slice(0, 4) : label;
    }
    if (m.avg == null) return;
    const g = el('g', { class: 'month link' }, svg);
    el('rect', { class: m === hi || m === lo ? 'bar' : 'bar soft', x, y: y(m.avg), width: bw, height: bottom - y(m.avg), rx: Math.min(3, bw / 2) }, g);
    if (m === hi || m === lo) {
      el('text', { class: 'lane-name', x: x + bw / 2, y: y(m.avg) - 6, 'text-anchor': 'middle' }, g).textContent = m === hi ? 'highest' : 'lowest';
    }
    const hit = el('rect', { x: L + i * slot, y: top, width: slot, height: bottom - top, fill: 'transparent' }, g);
    hit.addEventListener('mousemove', e => showTip(e, `<b>${label}</b><br>${kwh(m.avg)} a day · ${pounds(cost(m.avg))}<br><span class="tip-muted">${m.n} days recorded in full · click for the month</span>`));
    hit.addEventListener('mouseleave', hideTip);
    g.addEventListener('click', () => { location.href = `report.html?home=${S.home}&period=month&start=${m.month}-01`; });
  });
  el('line', { class: 'axis', x1: L, x2: W - R, y1: bottom, y2: bottom }, svg);
  $('months-chart').replaceChildren(svg);
  const name = m => fmt(`${m.month}-01`, { month: 'long', year: 'numeric' });
  const gaps = ms.some(m => m.avg == null) ? ` Gaps are months with fewer than ${MIN_FULL_DAYS.month} days recorded in full.` : '';
  $('months-hint').textContent = `The average day in each month; click one to see it day by day. Highest: ${name(hi)}, ${kwh(hi.avg)} a day. Lowest: ${name(lo)}, ${kwh(lo.avg)} a day.${gaps}`;
}

// ---------- replay days ----------

function renderDays() {
  const info = S.homes.find(x => x.home === S.home);
  if (!info) throw new Error(`no replay home ${S.home}`);
  $('days').replaceChildren(...info.days.map(d => h('a', { href: `replay.html?home=${S.home}&day=${d.date}` },
    fmt(d.date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }), h('small', {}, kwh(d.kwh)))));
}

// ---------- page ----------

function render() {
  markHome($('homes'), S.home);
  renderSummary();
  renderInsights();
  renderSplit();
  drawMonths();
  renderDays();
  $('price-note').replaceChildren(priceNote(), ' ', howLink('what-it-costs'));
}

async function loadHome(home) {
  [S.report, S.apps] = await Promise.all([
    loadData(`report_${home}.json`),
    loadData(`appliances_${home}.json`),
  ]);
  S.home = home;
  history.replaceState(null, '', `?home=${home}`);
  document.title = `Home ${home} at a glance · Appliance Usage`;
  render();
}

async function main() {
  [S.homes, S.sup, S.kinds] = await Promise.all(['homes.json', 'supplier.json', 'appliance_types.json'].map(loadData));
  $('homes').replaceChildren(...homeButtons(S.homes, loadHome));
  wirePriceInput($('price'), render);
  onWidthChange([$('months-chart')], () => { if (S.report) drawMonths(); });
  const home = Number(new URLSearchParams(location.search).get('home'));
  await loadHome(S.homes.some(x => x.home === home) ? home : S.homes[0].home);
}

main().catch(err => { $('headline').textContent = `Could not load the data: ${err.message}`; });
