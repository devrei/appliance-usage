// Appliance Usage, energy supplier view: all 20 REFIT homes, averaged by hour of day.
// Plain SVG and DOM, no libraries; reads data/supplier.json (built by usage/supplier.py).

const NS = 'http://www.w3.org/2000/svg';

// Bottom to top on the stacked chart. Colours are --g-<key> in style.css.
const STACK = ['cold', 'screens', 'washing', 'cooking', 'heating', 'other', 'unmonitored'];

const S = { data: null, season: 'all' };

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
const hh = hr => `${String(hr % 24).padStart(2, '0')}:00`;
const watts = w => w >= 1000 ? `${(w / 1000).toFixed(2)} kW` : `${Math.round(w)} W`;
const pct = x => `${Math.round(x * 100)}%`;

const tip = $('tooltip');
function showTip(evt, html) {
  tip.innerHTML = html; tip.hidden = false;
  const w = tip.offsetWidth;
  tip.style.left = `${Math.min(innerWidth - w - 8, Math.max(8, evt.clientX - w / 2))}px`;
  tip.style.top = `${evt.clientY - tip.offsetHeight - 14}px`;
}
function hideTip() { tip.hidden = true; }
function niceMax(v) {
  const mag = 10 ** Math.floor(Math.log10(v || 1));
  for (const m of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (m * mag >= v) return m * mag;
  return 10 * mag;
}
const groupName = key => S.data.groups.find(g => g.key === key).name;

// ---------- headline numbers ----------

function renderTiles(s) {
  const [p0, p1] = S.data.peak;
  for (const n of document.querySelectorAll('.peak-label')) n.textContent = `${hh(p0)}–${hh(p1)}`;
  $('t-daily').textContent = `${s.daily_kwh.toFixed(1)} kWh`;
  $('t-peak-hour').textContent = `${hh(s.peak_hour)}–${hh(s.peak_hour + 1)}`;
  $('t-peak-hour-w').textContent = `${watts(s.hours[s.peak_hour].total)} on average`;
  $('t-peak-w').textContent = watts(s.peak_w);
  $('t-wash').textContent = `${watts(s.shift.washing_peak_w)} · ${pct(s.shift.share_of_peak)}`;
  $('t-wash-note').textContent = `of peak demand; ${pct(s.shift.share_of_washing_in_peak)} of all washing energy runs then`;
}

// ---------- stacked hours ----------

const W = 900, L = 56, R = 8, H = 316, TOP = 30, BOTTOM = H - 24;

function renderLegend() {
  $('legend').replaceChildren(...[...STACK].reverse().map(key =>
    h('span', {}, h('i', { class: `sw g-${key}` }), groupName(key))));
}

function drawProfile(s) {
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Average power per home by hour of day, split by appliance group' });
  const max = niceMax(Math.max(...s.hours.map(x => x.total)));
  const y = w => BOTTOM - w / max * (BOTTOM - TOP);
  const slot = (W - L - R) / 24, bw = slot - 6;
  const x = hr => L + hr * slot + 3;

  const [p0, p1] = S.data.peak;
  el('rect', { class: 'peak-band', x: L + p0 * slot, y: TOP - 26, width: (p1 - p0) * slot, height: BOTTOM - TOP + 26 }, svg);
  el('text', { class: 'peak-text', x: L + (p0 + p1) / 2 * slot, y: TOP - 12, 'text-anchor': 'middle' }, svg).textContent = 'evening peak';

  for (const t of [0, max / 2, max]) {
    el('line', { class: 'grid', x1: L, x2: W - R, y1: y(t), y2: y(t) }, svg);
    el('text', { x: L - 8, y: y(t) + 4, 'text-anchor': 'end' }, svg).textContent = t ? watts(t) : '0';
  }
  for (let hr = 0; hr <= 24; hr += 3) {
    el('text', { x: L + hr * slot, y: H - 6, 'text-anchor': 'middle' }, svg).textContent = hh(hr);
  }

  s.hours.forEach((row, hr) => {
    const g = el('g', { class: 'hour' }, svg);
    let acc = 0;
    for (const key of STACK) {
      const v = row[key];
      if (v <= 0) continue;
      const y1 = y(acc + v), y0 = y(acc);
      el('rect', { class: `seg-fill g-${key}`, x: x(hr), y: y1, width: bw, height: Math.max(0, y0 - y1) }, g);
      acc += v;
    }
    const hit = el('rect', { x: L + hr * slot, y: TOP, width: slot, height: BOTTOM - TOP, fill: 'transparent' }, g);
    hit.addEventListener('mousemove', e => {
      const lines = [...STACK].reverse().filter(k => row[k] > 0)
        .map(k => `<span class="tip-row"><i class="sw g-${k}"></i>${groupName(k)}<b>${watts(row[k])}</b></span>`);
      showTip(e, `<b>${hh(hr)}–${hh(hr + 1)}</b> · ${watts(row.total)} per home<br>${lines.join('')}`);
      g.classList.add('hover');
    });
    hit.addEventListener('mouseleave', () => { hideTip(); g.classList.remove('hover'); });
  });
  el('line', { class: 'axis', x1: L, x2: W - R, y1: BOTTOM, y2: BOTTOM }, svg);
  $('profile').replaceChildren(svg);
}

function drawTable(s) {
  const keys = [...STACK].reverse();
  const head = h('tr', {}, h('th', {}, 'Hour'), ...keys.map(k => h('th', {}, groupName(k))), h('th', {}, 'Whole home'));
  const rows = s.hours.map((row, hr) => h('tr', {},
    h('th', {}, `${hh(hr)}–${hh(hr + 1)}`), ...keys.map(k => h('td', {}, `${Math.round(row[k])}`)), h('td', {}, `${Math.round(row.total)}`)));
  $('profile-table').replaceChildren(
    h('table', {}, h('caption', {}, 'Average watts per home in each hour'), h('thead', {}, head), h('tbody', {}, ...rows)));
}

// ---------- each home ----------

const REPLAY = [2, 19, 9]; // homes with day files for the replay page

function drawHomes(s) {
  const rows = [...s.homes].sort((a, b) => b.kwh_day - a.kwh_day);
  const RH = 26, top = 22, HL = 74, HR = 230, HH = top + rows.length * RH + 24;
  const svg = el('svg', { viewBox: `0 0 ${W} ${HH}`, role: 'img', 'aria-label': 'Average daily energy of each home' });
  const max = niceMax(rows[0].kwh_day);
  const x = v => HL + v / max * (W - HL - HR);
  const sorted = rows.map(r => r.kwh_day).sort((a, b) => a - b);
  const mid = sorted.length % 2 ? sorted[(sorted.length - 1) / 2] : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2;

  for (const t of [0, max / 2, max]) {
    el('line', { class: 'grid', x1: x(t), x2: x(t), y1: top, y2: HH - 20 }, svg);
    el('text', { x: x(t), y: HH - 4, 'text-anchor': 'middle' }, svg).textContent = `${+t.toFixed(1)} kWh`;
  }
  el('line', { class: 'median', x1: x(mid), x2: x(mid), y1: top - 4, y2: HH - 20 }, svg);
  el('text', { x: x(mid), y: top - 8, 'text-anchor': 'middle' }, svg).textContent = `middle home ${mid.toFixed(1)} kWh`;
  rows.forEach((r, i) => {
    const y = top + i * RH;
    const g = el('g', { class: 'home-row' }, svg);
    el('text', { class: 'lane-name', x: 0, y: y + 17 }, g).textContent = `Home ${r.home}`;
    el('rect', { class: 'bar', x: HL, y: y + 6, width: Math.max(2, x(r.kwh_day) - HL), height: RH - 12, rx: 3 }, g);
    el('text', { class: 'lane-name halo', x: x(r.kwh_day) + 8, y: y + 17 }, g).textContent =
      `${r.kwh_day.toFixed(1)} kWh · ${pct(r.peak_share)} in peak`;
    if (REPLAY.includes(r.home)) {
      const a = el('a', { href: `replay.html?home=${r.home}` }, g);
      el('text', { class: 'replay-link', x: W - R, y: y + 17, 'text-anchor': 'end' }, a).textContent = 'Replay a day ›';
    }
    const hit = el('rect', { x: 0, y, width: W - HR + 150, height: RH, fill: 'transparent' }, g);
    hit.addEventListener('mousemove', e => showTip(e,
      `<b>Home ${r.home}</b> · ${r.kwh_day.toFixed(1)} kWh a day<br>${pct(r.peak_share)} of it between ${hh(S.data.peak[0])} and ${hh(S.data.peak[1])}` +
      `<br>${r.days} days recorded<br><span class="tip-muted">Monitored: ${S.data.appliances[r.home].join(', ')}</span>`));
    hit.addEventListener('mouseleave', hideTip);
  });
  el('line', { class: 'axis', x1: HL, x2: HL, y1: top, y2: HH - 20 }, svg);
  $('homes-chart').replaceChildren(svg);
}

// ---------- page ----------

function render() {
  const s = S.data.seasons[S.season];
  for (const b of document.querySelectorAll('#seasons button')) b.setAttribute('aria-checked', String(b.dataset.season === S.season));
  renderTiles(s);
  drawProfile(s);
  drawTable(s);
  drawHomes(s);
}

async function main() {
  S.data = await (await fetch('data/supplier.json')).json();
  // ?season=winter opens a given season.
  const q = new URLSearchParams(location.search);
  if (S.data.seasons[q.get('season')]) S.season = q.get('season');
  for (const b of document.querySelectorAll('#seasons button')) b.addEventListener('click', () => {
    S.season = b.dataset.season;
    const u = new URLSearchParams(location.search);
    if (S.season === 'all') u.delete('season'); else u.set('season', S.season);
    history.replaceState(null, '', `?${u}`.replace(/\?$/, location.pathname));
    render();
  });
  $('table-toggle').addEventListener('click', () => {
    const on = $('profile-table').hidden;
    $('profile-table').hidden = !on;
    $('table-toggle').setAttribute('aria-pressed', String(on));
    $('table-toggle').textContent = on ? 'Hide table' : 'Show as table';
  });
  renderLegend();
  render();
}

main();
