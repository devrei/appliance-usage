// Appliance Usage: replays one real day of one real home (REFIT data).
// Plain SVG and DOM, no libraries; reads data/homes.json and data/day_<home>_<date>.json.

const NS = 'http://www.w3.org/2000/svg';
const DAY = 86400;

// What stands out in each home, taken only from its list of monitored appliances.
const HOME_NOTES = {
  2: 'Kettle, toaster, microwave, dishwasher',
  19: 'Games console, bread maker, hi-fi',
  9: 'Electric heater, washer-dryer, dishwasher',
};

const S = {
  homes: [], home: null, day: null, data: null,
  pos: 0, playing: false, speed: 900, last: 0,
  historyKey: '',
  view: null, // handles to the drawn charts for quick per-frame updates
};

// ---------- helpers ----------

function el(tag, attrs = {}, parent) {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (parent) parent.appendChild(n);
  return n;
}
function h(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v);
  }
  for (const k of kids) if (k != null) n.append(k);
  return n;
}
const $ = id => document.getElementById(id);
const hm = s => `${String(Math.floor(s / 3600) % 24).padStart(2, '0')}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}`;
const watts = w => w == null ? 'no reading' : w >= 1000 ? `${(w / 1000).toFixed(2)} kW` : `${Math.round(w)} W`;
const kwh = wh => wh >= 1000 ? `${(wh / 1000).toFixed(1)} kWh` : `${Math.round(wh)} Wh`;
const mins = s => s < 90 ? '1 min' : s < 3600 ? `${Math.round(s / 60)} min` : `${Math.floor(s / 3600)} h ${String(Math.round(s % 3600 / 60)).padStart(2, '0')} min`;
const longDate = d => new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const shortDate = d => new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

// Series are change points: t (seconds since midnight) and w (watts, null = no reading).
function indexAt(t, pos) {
  let lo = 0, hi = t.length - 1;
  if (pos < t[0]) return -1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (t[m] <= pos) lo = m; else hi = m - 1; }
  return lo;
}
const valueAt = (s, pos) => { const k = indexAt(s.t, pos); return k < 0 ? null : s.w[k]; };

// Cumulative energy (Wh) at each change point, for "used so far".
function prepare(s) {
  s.cum = [0];
  for (let k = 1; k < s.t.length; k++) s.cum.push(s.cum[k - 1] + (s.w[k - 1] ?? 0) * (s.t[k] - s.t[k - 1]) / 3600);
}
function energyTo(s, pos) {
  const k = indexAt(s.t, pos);
  if (k < 0) return 0;
  return s.cum[k] + (s.w[k] ?? 0) * (Math.min(pos, DAY) - s.t[k]) / 3600;
}

const tip = $('tooltip');
function showTip(evt, html) {
  tip.innerHTML = html; tip.hidden = false;
  const w = tip.offsetWidth;
  tip.style.left = `${Math.min(innerWidth - w - 8, Math.max(8, evt.clientX - w / 2))}px`;
  tip.style.top = `${evt.clientY - tip.offsetHeight - 14}px`;
}
function hideTip() { tip.hidden = true; }
function svgX(svg, evt) {
  const p = svg.createSVGPoint(); p.x = evt.clientX; p.y = evt.clientY;
  return p.matrixTransform(svg.getScreenCTM().inverse()).x;
}
function niceMax(v) {
  const mag = 10 ** Math.floor(Math.log10(v || 1));
  return [1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].map(m => m * mag).find(m => m >= v);
}

// ---------- drawing (once per day) ----------

const W = 900, L = 150, R = 12; // chart width, label column, right pad
const xOf = s => L + s / DAY * (W - L - R);

function hourGrid(svg, top, bottom) {
  for (let hr = 0; hr <= 24; hr += 3) {
    el('line', { class: 'grid', x1: xOf(hr * 3600), x2: xOf(hr * 3600), y1: top, y2: bottom }, svg);
  }
}

function drawWhole(d) {
  const H = 190, top = 10, bottom = H - 22;
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Whole-home power through the day' });
  const max = niceMax(Math.max(...d.whole.w.filter(v => v != null)));
  const y = w => bottom - w / max * (bottom - top);
  hourGrid(svg, top, bottom);
  for (const t of [0, max / 2, max]) {
    el('line', { class: 'grid', x1: L, x2: W - R, y1: y(t), y2: y(t) }, svg);
    el('text', { x: L - 8, y: y(t) + 4, 'text-anchor': 'end' }, svg).textContent = t >= 1000 ? `${+(t / 1000).toFixed(2)} kW` : `${t} W`;
  }
  el('line', { class: 'axis', x1: L, x2: W - R, y1: bottom, y2: bottom }, svg);
  for (let hr = 0; hr <= 24; hr += 6) {
    el('text', { x: xOf(hr * 3600), y: H - 6, 'text-anchor': 'middle' }, svg).textContent = `${String(hr).padStart(2, '0')}:00`;
  }

  // Step line: each reading holds until the next change; gaps break the line.
  let line = '', area = '', open = false, startX = 0;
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
  const rowH = 34, top = 4, H = top + d.appliances.length * rowH + 4;
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'When each appliance was on' });
  hourGrid(svg, top, H - 4);
  const nows = [];
  d.appliances.forEach((a, r) => {
    const y0 = top + r * rowH;
    if (r) el('line', { class: 'grid', x1: 0, x2: W - R, y1: y0, y2: y0 }, svg);
    el('text', { class: 'lane-name', x: 0, y: y0 + 15 }, svg).textContent = a.name;
    nows.push(el('text', { class: 'lane-now', x: 0, y: y0 + 28 }, svg));
    for (const ev of a.events) {
      const x = xOf(ev.start), wdt = Math.max(2, xOf(ev.end) - x);
      const bar = el('rect', { class: `bar${a.background ? ' bg' : ''}`, x, y: y0 + 9, width: wdt, height: 16, rx: 2 }, svg);
      bar.addEventListener('mousemove', e => {
        if (ev.start > S.pos) { hideTip(); return; }
        showTip(e, `<b>${a.name}</b><br>${hm(ev.start)}–${hm(ev.end)} · ${mins(ev.end - ev.start)}<br>${kwh(ev.wh)} · up to ${watts(ev.peak)}`);
      });
      bar.addEventListener('mouseleave', hideTip);
      bar.addEventListener('click', () => seek(ev.start));
    }
  });
  const veil = el('rect', { class: 'veil', y: 0, height: H }, svg);
  const head = el('line', { class: 'playhead', y1: 0, y2: H }, svg);
  return { svg, veil, head, nows };
}

function buildMarks(d) {
  $('marks').replaceChildren(...d.appliances.filter(a => !a.background).flatMap(a =>
    a.events.map(ev => h('i', { style: `left:${ev.start / DAY * 100}%` }))));
}

// ---------- per-frame updates ----------

function render() {
  const d = S.data, pos = S.pos;
  $('clock').textContent = hm(pos);
  $('played').style.width = `${pos / DAY * 100}%`;
  $('timeline').setAttribute('aria-valuenow', Math.round(pos / 60));
  $('timeline').setAttribute('aria-valuetext', hm(pos));

  for (const part of [S.view.whole, S.view.lanes]) {
    const x = xOf(pos);
    part.veil.setAttribute('x', x); part.veil.setAttribute('width', Math.max(0, W - R - x + 2));
    part.head.setAttribute('x1', x); part.head.setAttribute('x2', x);
  }

  $('now-w').textContent = watts(valueAt(d.whole, pos));
  $('today-kwh').textContent = kwh(energyTo(d.whole, pos));
  let top = null, topWh = 0;
  d.appliances.forEach((a, r) => {
    const w = valueAt(a, pos);
    const on = a.events.some(ev => ev.start <= pos && ev.end >= pos);
    S.view.lanes.nows[r].textContent = on ? `on · ${watts(w)}` : '';
    const e = energyTo(a, pos);
    if (e > topWh) { top = a; topWh = e; }
  });
  $('top-user').textContent = top ? `${top.name} · ${kwh(topWh)}` : '–';
  renderHistory();
}

function renderHistory() {
  const d = S.data, pos = S.pos;
  const started = [];
  for (const a of d.appliances) {
    if (a.background) continue;
    for (const ev of a.events) if (ev.start <= pos) started.push({ a, ev, on: ev.end >= pos });
  }
  started.sort((x, y) => y.ev.start - x.ev.start);
  const key = started.map(s => `${s.ev.start}${s.on ? '*' : ''}`).join(',');
  if (key === S.historyKey) return;
  S.historyKey = key;
  $('history').replaceChildren(...started.map(({ a, ev, on }) => h('li', {},
    h('button', { onclick: () => seek(ev.start), 'aria-label': `${a.name} on at ${hm(ev.start)}` },
      h('span', { class: 'time' }, hm(ev.start)),
      h('span', { class: 'what' }, a.name),
      on ? h('span', { class: 'badge' }, 'on now') : h('span', {}, ''),
      h('span', { class: 'meta' }, on ? `on for ${mins(pos - ev.start)} so far · up to ${watts(ev.peak)}`
        : `${mins(ev.end - ev.start)} · ${kwh(ev.wh)} · up to ${watts(ev.peak)}`)))));
  if (!started.length) $('history').replaceChildren(h('li', { class: 'hint' }, 'Nothing switched on yet.'));
}

// ---------- playback ----------

function setPlaying(on) {
  S.playing = on;
  $('play').textContent = on ? 'Pause' : 'Play';
  $('play').setAttribute('aria-label', on ? 'Pause' : 'Play');
  if (on) { if (S.pos >= DAY) S.pos = 0; S.last = performance.now(); requestAnimationFrame(tick); }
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

async function loadDay(home, date) {
  const info = S.homes.find(x => x.home === home);
  const day = info.days.find(x => x.date === date) ?? info.days[0];
  const d = await (await fetch(`data/${day.file}`)).json();
  prepare(d.whole); d.appliances.forEach(prepare);
  S.home = home; S.day = day.date; S.data = d; S.historyKey = '';
  $('date').textContent = `${longDate(day.date)} · Home ${home}`;
  for (const b of $('homes').children) b.setAttribute('aria-checked', String(+b.dataset.home === home));
  $('days').replaceChildren(...info.days.map(x => h('button', {
    role: 'radio', 'aria-checked': String(x.date === day.date),
    onclick: () => { loadDay(home, x.date); },
  }, shortDate(x.date), h('small', {}, kwh(x.kwh * 1000)))));
  const whole = drawWhole(d), lanes = drawLanes(d);
  $('whole').replaceChildren(whole.svg); $('lanes').replaceChildren(lanes.svg);
  S.view = { whole, lanes };
  buildMarks(d);
  history.replaceState(null, '', `?home=${home}&day=${day.date}`);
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
  S.homes = await (await fetch('data/homes.json')).json();
  $('homes').replaceChildren(...S.homes.map(x => h('button', {
    role: 'radio', 'data-home': x.home, 'aria-checked': 'false', onclick: () => loadDay(x.home),
  }, `Home ${x.home}`, h('small', {}, HOME_NOTES[x.home] ?? `${x.appliances.length} appliances`))));

  $('play').addEventListener('click', () => setPlaying(!S.playing));
  $('speed').addEventListener('change', e => { S.speed = +e.target.value; });
  wireTimeline();
  document.addEventListener('keydown', e => {
    if (e.target.closest('select, input, button')) return;
    if (e.key === ' ') { e.preventDefault(); setPlaying(!S.playing); }
    else if (e.key === 'ArrowLeft') seek(S.pos - 900);
    else if (e.key === 'ArrowRight') seek(S.pos + 900);
  });

  // ?home=2&day=2015-01-09&t=07:30 opens a given moment.
  const q = new URLSearchParams(location.search);
  const home = +q.get('home') || S.homes[0].home;
  await loadDay(S.homes.some(x => x.home === home) ? home : S.homes[0].home, q.get('day'));
  const t = /^(\d\d):(\d\d)$/.exec(q.get('t') ?? '');
  if (t) seek(+t[1] * 3600 + +t[2] * 60);
}

main().catch(err => { $('date').textContent = `Could not load the data: ${err.message}`; });
