// @ts-check
// Appliance Usage: replays one real day of one real home (REFIT data).
// Plain SVG and DOM, no libraries; reads data/homes.json and data/day_<home>_<date>.json.

import { $, el, h, revealChecked } from '../lib/dom.js';
import { loadData } from '../lib/data.js';
import { showTip, hideTip } from '../lib/tooltip.js';
import { DAY, hm, watts, energyWh, mins } from '../lib/format.js';
import { longDate, shortDate } from '../lib/dates.js';
import { homeButtons, markHome } from '../lib/homes.js';
import { photo } from '../lib/photos.js';
import { dialArc, niceMax, onDial, svgX, widthOf, onWidthChange, NARROW } from '../lib/chart.js';
import { energyTo, prepare, valueAt } from '../lib/series.js';
import '../components/app-header.js';
import '../components/app-footer.js';

/**
 * @typedef {import('../lib/data-types.js').ReplayHome} ReplayHome
 * @typedef {import('../lib/data-types.js').Day} Day
 * @typedef {import('../lib/data-types.js').DayAppliance} DayAppliance
 * @typedef {import('../lib/data-types.js').Series} Series
 * @typedef {import('../lib/data-types.js').Prepared} Prepared
 * @typedef {'dial' | 'lanes'} Mode
 */

/**
 * A day as the replay holds it: every series prepared, the whole home with its total and highest reading.
 * @typedef {{ home: number, date: string, whole: Series & { kwh: number } & Prepared, appliances: (DayAppliance & Prepared)[] }} LoadedDay
 * @typedef {{ whole: ReturnType<typeof drawWhole>, lanes: ReturnType<typeof drawLanes>, dial: ReturnType<typeof drawDial> }} Views
 */

/**
 * The page's state. loadDay sets home, day, data and view before anything is drawn, so they are typed as always there.
 * @type {{ homes: ReplayHome[], home: number, day: string, data: LoadedDay, pos: number, playing: boolean, speed: number,
 *   last: number, mode: Mode, showRings: boolean, historyKey: string, view: Views }}
 */
const S = {
  homes: [], home: 0, day: '', data: /** @type {any} */ (null),
  pos: 0, playing: false, speed: 900, last: 0,
  mode: 'dial', // dial | lanes
  showRings: false, // the ring list beside the dial, hidden until asked for
  historyKey: '',
  view: /** @type {any} */ (null), // handles to the drawn charts for quick per-frame updates
};

/** The dial / lanes switch. */
const viewButtons = () => /** @type {NodeListOf<HTMLButtonElement>} */ (document.querySelectorAll('.view-switch button'));

// ---------- drawing (once per day) ----------

// Chart width, label column and right pad, set by fit() from the real width. The whole-home chart and the
// lanes share them, so one time axis lines up in both. Narrow: no label column; labels sit inside the plot.
let W = 900, L = 150, R = 12, narrow = false;
function fit() {
  W = widthOf($('whole'));
  narrow = W < NARROW;
  L = narrow ? 0 : 150;
  R = narrow ? 4 : 12;
}
const xOf = s => L + s / DAY * (W - L - R);

function hourGrid(svg, top, bottom) {
  for (let hr = 0; hr <= 24; hr += 3) {
    el('line', { class: 'grid', x1: xOf(hr * 3600), x2: xOf(hr * 3600), y1: top, y2: bottom }, svg);
  }
}

function drawWhole(d) {
  const H = narrow ? 160 : 190, top = narrow ? 16 : 10, bottom = H - 22;
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Whole-home power through the day' });
  const max = niceMax(Math.max(...d.whole.w.filter(v => v != null)));
  const y = w => bottom - w / max * (bottom - top);
  hourGrid(svg, top, bottom);
  for (const t of [0, max / 2, max]) {
    el('line', { class: 'grid', x1: L, x2: W - R, y1: y(t), y2: y(t) }, svg);
    const label = t >= 1000 ? `${+(t / 1000).toFixed(2)} kW` : `${t} W`;
    if (narrow) { if (t) el('text', { x: 0, y: y(t) - 4 }, svg).textContent = label; }
    else el('text', { x: L - 8, y: y(t) + 4, 'text-anchor': 'end' }, svg).textContent = label;
  }
  el('line', { class: 'axis', x1: L, x2: W - R, y1: bottom, y2: bottom }, svg);
  for (let hr = 0; hr <= 24; hr += 6) {
    const anchor = narrow && hr === 0 ? 'start' : narrow && hr === 24 ? 'end' : 'middle';
    el('text', { x: xOf(hr * 3600), y: H - 6, 'text-anchor': anchor }, svg).textContent = `${String(hr).padStart(2, '0')}:00`;
  }

  // Step line: each reading holds until the next change; gaps break the line.
  let line = '', area = '', open = false, startX = '';
  const { t, w } = d.whole;
  for (let k = 0; k < t.length; k++) {
    const x = xOf(t[k]).toFixed(1);
    if (w[k] == null) {
      if (open) { line += `H${x}`; area += `H${x}V${bottom}H${startX}Z`; open = false; }
      continue;
    }
    const yy = y(w[k]).toFixed(1);
    if (!open) { line += `M${x},${yy}`; area += `M${x},${bottom}V${yy}`; startX = x; open = true; }
    else { line += `H${x}V${yy}`; area += `H${x}V${yy}`; }
  }
  if (open) { const x = xOf(DAY).toFixed(1); line += `H${x}`; area += `H${x}V${bottom}H${startX}Z`; }
  el('path', { class: 'area', d: area }, svg);
  el('path', { class: 'line', d: line }, svg);

  const veil = el('rect', { class: 'veil', y: top - 2, height: bottom - top + 2 }, svg);
  const head = el('line', { class: 'playhead', y1: top - 4, y2: bottom }, svg);
  const cross = el('line', { class: 'cross', y1: top, y2: bottom, visibility: 'hidden' }, svg);
  const hit = el('rect', { x: L, y: top, width: W - L - R, height: bottom - top, fill: 'transparent' }, svg);
  hit.addEventListener('mousemove', e => {
    const s = Math.max(0, Math.min(DAY, (svgX(svg, e) - L) / (W - L - R) * DAY));
    if (s > S.pos) { cross.setAttribute('visibility', 'hidden'); hideTip(); return; }
    cross.setAttribute('x1', xOf(s)); cross.setAttribute('x2', xOf(s)); cross.setAttribute('visibility', 'visible');
    showTip(e, `<b>${hm(s)}</b><br>whole home ${watts(valueAt(d.whole, s))}`);
  });
  hit.addEventListener('mouseleave', () => { cross.setAttribute('visibility', 'hidden'); hideTip(); });
  hit.addEventListener('click', e => seek((svgX(svg, e) - L) / (W - L - R) * DAY));
  return { svg, veil, head, bottom };
}

function drawLanes(d) {
  // Wide: name and what it is doing now in the label column. Narrow: both on a line above the bars.
  const rowH = narrow ? 40 : 34, top = 4, H = top + d.appliances.length * rowH + 4;
  const barY = narrow ? 18 : 9, barH = narrow ? 14 : 16;
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'When each appliance was on' });
  hourGrid(svg, top, H - 4);
  const nows = [];
  d.appliances.forEach((a, r) => {
    const y0 = top + r * rowH;
    if (r) el('line', { class: 'grid', x1: 0, x2: W - R, y1: y0, y2: y0 }, svg);
    el('text', { class: 'lane-name', x: 0, y: y0 + (narrow ? 13 : 15) }, svg).textContent = a.name;
    nows.push(el('text', narrow ? { class: 'lane-now', x: W - R, y: y0 + 13, 'text-anchor': 'end' } : { class: 'lane-now', x: 0, y: y0 + 28 }, svg));
    for (const ev of a.events) {
      const x = xOf(ev.start), wdt = Math.max(2, xOf(ev.end) - x);
      const bar = el('rect', { class: `bar${a.background ? ' bg' : ''}`, x, y: y0 + barY, width: wdt, height: barH, rx: 2 }, svg);
      bar.addEventListener('mousemove', e => {
        if (ev.start > S.pos) { hideTip(); return; }
        showTip(e, `<b>${a.name}</b><br>${hm(ev.start)}–${hm(ev.end)} · ${mins(ev.end - ev.start)}<br>${energyWh(ev.wh)} · up to ${watts(ev.peak)}`);
      });
      bar.addEventListener('mouseleave', hideTip);
      bar.addEventListener('click', () => seek(ev.start));
    }
  });
  const veil = el('rect', { class: 'veil', y: 0, height: H }, svg);
  const head = el('line', { class: 'playhead', y1: 0, y2: H }, svg);
  // Narrow lanes keep their labels inside the plot: lift them above the veil so they stay readable.
  if (narrow) for (const t of svg.querySelectorAll('text')) svg.append(t);
  return { svg, veil, head, nows };
}

// ---------- the 24-hour dial ----------

const DS = 520, DC = DS / 2, R0 = 214; // size, centre, outermost ring radius

const polar = (t, r) => onDial(DC, t, r);
const arcPath = (t0, t1, r) => dialArc(DC, t0, t1, r, 120);

function drawDial(d) {
  const n = d.appliances.length;
  const step = Math.min(21, 150 / n), sw = step - 6;
  const svg = el('svg', { viewBox: `0 0 ${DS} ${DS}`, role: 'img', 'aria-label': 'Each ring is one appliance; arcs show when it was on, around a 24-hour clock' });
  for (let hr = 0; hr < 24; hr++) {
    const [x0, y0] = polar(hr * 3600, R0 + 16), [x1, y1] = polar(hr * 3600, R0 + (hr % 6 ? 20 : 24));
    el('line', { class: 'tick', x1: x0, y1: y0, x2: x1, y2: y1 }, svg);
  }
  for (const hr of [0, 6, 12, 18]) {
    const [x, y] = polar(hr * 3600, R0 + 38);
    el('text', { x, y: y + 4, 'text-anchor': 'middle' }, svg).textContent = `${String(hr).padStart(2, '0')}:00`;
  }
  const radii = d.appliances.map((_, i) => R0 - i * step);
  radii.forEach((r, i) => {
    const track = el('circle', { class: 'track', cx: DC, cy: DC, r, 'stroke-width': sw }, svg);
    track.addEventListener('mousemove', e => showTip(e, `<b>${d.appliances[i].name}</b><br>ring ${i + 1} of ${n}`));
    track.addEventListener('mouseleave', hideTip);
  });
  const arcs = el('g', {}, svg);
  const progress = el('path', { class: 'progress' }, svg);
  const hand = el('line', { class: 'hand', x1: DC, y1: DC }, svg);
  const inner = radii[radii.length - 1] - sw / 2;
  const cy = DC - 18;
  const clock = el('text', { class: 'c-clock', x: DC, y: cy, 'text-anchor': 'middle' }, svg);
  const label = el('text', { class: 'c-small', x: DC, y: cy + 20, 'text-anchor': 'middle' }, svg);
  const now = el('text', { class: 'c-big', x: DC, y: cy + 44, 'text-anchor': 'middle' }, svg);
  const today = el('text', { class: 'c-small', x: DC, y: cy + 64, 'text-anchor': 'middle' }, svg);
  // Keep the centre clear of the hand.
  hand.dataset.inner = Math.max(inner - 6, 40);

  const rows = d.appliances.map((a, i) => {
    const state = h('span', { class: 'state' }), e = h('span', { class: 'e' });
    const li = h('li', {}, h('span', { class: `n${a.background ? ' bg' : ''}`, 'aria-hidden': 'true' }, String(i + 1)),
      h('span', { class: 'name' }, a.name), state, e);
    return { li, state, e };
  });
  $('rings').replaceChildren(...rows.map(r => r.li));
  // The dial scales with its box; --k grows its small labels back to a readable size when it is drawn small.
  svg.style.setProperty('--k', Math.min(1.8, Math.max(1, DS / widthOf($('dial'), DS))).toFixed(2));
  return { svg, arcs, progress, hand, clock, label, now, today, radii, sw, rows, minute: -1 };
}

function updateDial(pos) {
  const v = S.view.dial, d = S.data, all = pos >= DAY;
  v.clock.textContent = all ? 'All day' : hm(pos);
  v.label.textContent = all ? 'highest reading' : 'using now';
  v.now.textContent = watts(all ? d.whole.max : valueAt(d.whole, pos));
  v.today.textContent = `${energyWh(energyTo(d.whole, pos))} ${all ? 'in total' : 'so far'}`;
  v.hand.setAttribute('visibility', all ? 'hidden' : 'visible');
  const [hx, hy] = polar(pos, R0 + 12), [ix, iy] = polar(pos, +v.hand.dataset.inner);
  v.hand.setAttribute('x1', ix); v.hand.setAttribute('y1', iy);
  v.hand.setAttribute('x2', hx); v.hand.setAttribute('y2', hy);
  v.progress.setAttribute('d', pos > 60 ? arcPath(0, pos, R0 + 12) : '');

  if (S.showRings) d.appliances.forEach((a, i) => {
    const on = !all && a.events.some(ev => ev.start <= pos && ev.end >= pos);
    const used = a.events.filter(ev => ev.start <= pos).length;
    const row = v.rows[i];
    row.li.classList.toggle('on', on);
    row.state.textContent = on ? `on · ${watts(valueAt(a, pos))}` : used ? (a.background ? `${used} cycles` : `used ${used}×`) : 'not used yet';
    row.e.textContent = energyWh(energyTo(a, pos));
  });

  // Arcs only change shape once a minute.
  const minute = Math.floor(pos / 60);
  if (minute === v.minute) return;
  v.minute = minute;
  const paths = [];
  d.appliances.forEach((a, i) => {
    for (const ev of a.events) {
      if (ev.start > pos) continue;
      const p = el('path', { class: `arc${a.background ? ' bg' : ''}`, d: arcPath(ev.start, Math.min(ev.end, pos), v.radii[i]), 'stroke-width': v.sw });
      p.addEventListener('mousemove', e => showTip(e, `<b>${a.name}</b><br>${hm(ev.start)}–${hm(Math.min(ev.end, pos))} · ${mins(Math.min(ev.end, pos) - ev.start)}<br>${ev.end > pos ? 'on now' : `${energyWh(ev.wh)} · up to ${watts(ev.peak)}`}`));
      p.addEventListener('mouseleave', hideTip);
      p.addEventListener('click', () => seek(ev.start));
      paths.push(p);
    }
  });
  v.arcs.replaceChildren(...paths);
}

/** @param {Mode} mode */
function setMode(mode) {
  S.mode = mode;
  for (const b of viewButtons()) b.setAttribute('aria-selected', String(b.dataset.mode === mode));
  $('dial-view').hidden = mode !== 'dial';
  $('ring-toggle').hidden = mode !== 'dial';
  $('lanes-view').hidden = mode !== 'lanes';
  const q = new URLSearchParams(location.search);
  if (mode === 'dial') q.delete('view'); else q.set('view', mode);
  history.replaceState(null, '', `?${q}`);
  if (S.data) render();
}

// The three drawings of one day, at the width they have now.
function buildViews(d) {
  fit();
  const whole = drawWhole(d), lanes = drawLanes(d), dial = drawDial(d);
  $('whole').replaceChildren(whole.svg); $('lanes').replaceChildren(lanes.svg); $('dial').replaceChildren(dial.svg);
  S.view = { whole, lanes, dial };
}

function buildMarks(d) {
  $('marks').replaceChildren(...d.appliances.filter(a => !a.background).flatMap(a =>
    a.events.map(ev => h('i', { style: `left:${ev.start / DAY * 100}%` }))));
}

// ---------- per-frame updates ----------

function render() {
  const d = S.data, pos = S.pos, all = pos >= DAY;
  $('clock').textContent = all ? 'Whole day' : hm(pos);
  $('whole-day').hidden = all;
  $('played').style.width = `${pos / DAY * 100}%`;
  $('timeline').setAttribute('aria-valuenow', String(Math.round(pos / 60)));
  $('timeline').setAttribute('aria-valuetext', hm(pos));

  for (const part of [S.view.whole, S.view.lanes]) {
    const x = xOf(pos);
    part.veil.setAttribute('x', x); part.veil.setAttribute('width', Math.max(0, W - R - x + 2));
    part.head.setAttribute('x1', x); part.head.setAttribute('x2', x);
    part.head.setAttribute('visibility', all ? 'hidden' : 'visible');
  }

  $('now-label').textContent = all ? 'Highest reading' : 'Using now';
  $('now-w').textContent = watts(all ? d.whole.max : valueAt(d.whole, pos));
  $('today-label').textContent = all ? 'Used that day' : 'Used today so far';
  $('today-kwh').textContent = energyWh(energyTo(d.whole, pos));
  $('top-label').textContent = all ? 'Biggest user' : 'Biggest user so far';
  let top = /** @type {DayAppliance | null} */ (null), topWh = 0;
  d.appliances.forEach((a, r) => {
    const w = valueAt(a, pos);
    const on = !all && a.events.some(ev => ev.start <= pos && ev.end >= pos);
    S.view.lanes.nows[r].textContent = on ? `on · ${watts(w)}` : '';
    const e = energyTo(a, pos);
    if (e > topWh) { top = a; topWh = e; }
  });
  $('top-user').textContent = top ? `${top.name} · ${energyWh(topWh)}` : '–';
  if (S.mode === 'dial') updateDial(pos);
  renderHistory();
}

function renderHistory() {
  const d = S.data, pos = S.pos, all = pos >= DAY;
  const started = [];
  for (const a of d.appliances) {
    if (a.background) continue;
    for (const ev of a.events) if (ev.start <= pos) started.push({ a, ev, on: !all && ev.end >= pos });
  }
  started.sort((x, y) => y.ev.start - x.ev.start);
  const key = started.map(s => `${s.ev.start}${s.on ? '*' : ''}`).join(',');
  if (key === S.historyKey) return;
  S.historyKey = key;
  $('history').replaceChildren(...started.map(({ a, ev, on }) => h('li', {},
    h('button', { onclick: () => seek(ev.start), 'aria-label': `${a.name} on at ${hm(ev.start)}` },
      h('span', { class: 'time' }, hm(ev.start)),
      photo(a.name),
      h('span', { class: 'what' }, a.name),
      on ? h('span', { class: 'badge' }, 'on now') : h('span', {}, ''),
      h('span', { class: 'meta' }, on ? `on for ${mins(pos - ev.start)} so far · up to ${watts(ev.peak)}`
        : `${mins(ev.end - ev.start)} · ${energyWh(ev.wh)} · up to ${watts(ev.peak)}`)))));
  if (!started.length) $('history').replaceChildren(h('li', { class: 'hint' }, 'Nothing switched on yet.'));
}

// ---------- playback ----------

function setPlaying(on) {
  S.playing = on;
  $('play').textContent = on ? 'Pause' : 'Play';
  $('play').setAttribute('aria-label', on ? 'Pause' : 'Play');
  if (on) { if (S.pos >= DAY) { S.pos = 0; render(); } S.last = performance.now(); requestAnimationFrame(tick); }
}
function tick(now) {
  if (!S.playing) return;
  S.pos = Math.min(DAY, S.pos + (now - S.last) / 1000 * S.speed);
  S.last = now;
  render();
  if (S.pos >= DAY) { setPlaying(false); return; }
  requestAnimationFrame(tick);
}
function seek(pos) { S.pos = Math.max(0, Math.min(DAY, pos)); render(); }

// ---------- choosing a home and day ----------

/**
 * @param {number} home
 * @param {string | null} [date]  one of its replay days; otherwise its first
 */
async function loadDay(home, date) {
  const info = S.homes.find(x => x.home === home);
  if (!info) throw new Error(`no replay home ${home}`);
  const day = info.days.find(x => x.date === date) ?? info.days[0];
  const d = await loadData(day.file);
  prepare(d.whole); d.appliances.forEach(prepare);
  // A new home or day opens on the whole day; Play replays it from midnight.
  setPlaying(false); S.pos = DAY;
  d.whole.max = Math.max(...d.whole.w.filter(w => w != null));
  d.whole.totalWh = d.whole.kwh * 1000;
  S.home = home; S.day = day.date; S.data = d; S.historyKey = '';
  $('date').textContent = `${longDate(day.date)} · Home ${home}`;
  document.title = `Home ${home} on ${longDate(day.date)} · Appliance Usage`;
  markHome($('homes'), home);
  $('days').replaceChildren(...info.days.map(x => h('button', {
    role: 'radio', 'aria-checked': String(x.date === day.date),
    onclick: () => { loadDay(home, x.date); },
  }, shortDate(x.date), h('small', {}, energyWh(x.kwh * 1000)))));
  revealChecked($('days'));
  buildViews(d);
  buildMarks(d);
  history.replaceState(null, '', `?home=${home}&day=${day.date}${S.mode === 'dial' ? '' : `&view=${S.mode}`}`);
  render();
}

function wireTimeline() {
  const bar = $('timeline');
  const posAt = e => { const b = bar.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - b.left) / b.width)) * DAY; };
  let dragging = false;
  bar.addEventListener('pointerdown', e => { dragging = true; bar.setPointerCapture(e.pointerId); seek(posAt(e)); });
  bar.addEventListener('pointermove', e => { showTip(e, `<b>${hm(posAt(e))}</b>`); if (dragging) seek(posAt(e)); });
  bar.addEventListener('pointerup', () => { dragging = false; });
  bar.addEventListener('pointerleave', hideTip);
}

async function main() {
  S.homes = await loadData('homes.json');
  $('homes').replaceChildren(...homeButtons(S.homes, loadDay));

  $('play').addEventListener('click', () => setPlaying(!S.playing));
  $('whole-day').addEventListener('click', () => { setPlaying(false); seek(DAY); });
  const speed = /** @type {HTMLSelectElement} */ ($('speed'));
  speed.addEventListener('change', () => { S.speed = Number(speed.value); });
  wireTimeline();
  onWidthChange([$('whole'), $('dial')], () => { if (S.data) { buildViews(S.data); render(); } });
  document.addEventListener('keydown', e => {
    if (e.target instanceof Element && e.target.closest('select, input, textarea, button, dialog')) return; // typing, or inside the Ask drawer
    if (e.key === ' ') { e.preventDefault(); setPlaying(!S.playing); }
    else if (e.key === 'ArrowLeft') seek(S.pos - 900);
    else if (e.key === 'ArrowRight') seek(S.pos + 900);
  });

  // ?home=2&day=2015-01-09&t=07:30&view=lanes opens a given moment.
  const q = new URLSearchParams(location.search);
  for (const b of viewButtons()) b.addEventListener('click', () => setMode(b.dataset.mode === 'lanes' ? 'lanes' : 'dial'));
  $('ring-toggle').addEventListener('click', () => {
    S.showRings = !S.showRings;
    $('ring-toggle').setAttribute('aria-pressed', String(S.showRings));
    $('ring-toggle').textContent = S.showRings ? 'Hide ring list' : 'Show ring list';
    $('ring-list').hidden = !S.showRings;
    document.querySelector('.dial-grid')?.classList.toggle('with-list', S.showRings);
    render();
  });
  if (q.get('view') === 'lanes') setMode('lanes');
  if (q.get('rings') === '1') $('ring-toggle').click();
  const home = Number(q.get('home')) || S.homes[0].home;
  await loadDay(S.homes.some(x => x.home === home) ? home : S.homes[0].home, q.get('day'));
  const t = /^(\d\d):(\d\d)$/.exec(q.get('t') ?? '');
  if (t) seek(+t[1] * 3600 + +t[2] * 60);
}

main().catch(err => { $('date').textContent = `Could not load the data: ${err.message}`; });
