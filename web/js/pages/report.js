// Appliance Usage, homeowner report: one real home's weeks and months.
// Plain SVG and DOM, no libraries; reads data/homes.json and data/report_<home>.json (built by usage/report.py).

const NS = 'http://www.w3.org/2000/svg';
const FULL = 0.9; // a day with at least this share recorded counts as complete

// What stands out in each home, taken only from its list of monitored appliances.
const HOME_NOTES = {
  2: 'Kettle, toaster, microwave, dishwasher',
  19: 'Games console, bread maker, hi-fi',
  9: 'Electric heater, washer-dryer, dishwasher',
};

const S = { homes: [], home: null, data: null, byDate: new Map(), replay: new Set(), period: 'week', start: null };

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
const kwh = x => x >= 100 ? `${Math.round(x)} kWh` : `${x.toFixed(1)} kWh`;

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

// Dates are ISO strings; arithmetic in UTC so clock changes never shift a day.
const toDate = iso => new Date(`${iso}T00:00:00Z`);
const iso = d => d.toISOString().slice(0, 10);
const addDays = (s, n) => { const d = toDate(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
const fmt = (s, o) => toDate(s).toLocaleDateString('en-GB', { timeZone: 'UTC', ...o });
const weekStart = s => addDays(s, -((toDate(s).getUTCDay() + 6) % 7));
const monthStart = s => `${s.slice(0, 7)}-01`;
const startOf = s => S.period === 'week' ? weekStart(s) : monthStart(s);
function periodDays(start) {
  if (S.period === 'week') return Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const out = [];
  for (let d = start; d.slice(0, 7) === start.slice(0, 7); d = addDays(d, 1)) out.push(d);
  return out;
}
function shift(start, n) {
  if (S.period === 'week') return addDays(start, 7 * n);
  const d = toDate(start); d.setUTCMonth(d.getUTCMonth() + n); return iso(d);
}
const periodName = () => S.period === 'week' ? 'week' : 'month';

// ---------- numbers for one period ----------

function summarise(start) {
  const days = periodDays(start).map(date => ({ date, rec: S.byDate.get(date) }));
  const recorded = days.filter(d => d.rec);
  const full = recorded.filter(d => d.rec[1] >= FULL);
  const n = S.data.appliances.length;
  const apps = Array.from({ length: n }, () => ({ kwh: 0, runs: 0 }));
  for (const { rec } of recorded) {
    rec[3].forEach((x, i) => { apps[i].kwh += x; });
    rec[4].forEach((x, i) => { if (x != null) apps[i].runs += x; });
  }
  const total = recorded.reduce((t, d) => t + d.rec[2], 0);
  return {
    days, recorded, full, apps, total,
    avg: full.length ? full.reduce((t, d) => t + d.rec[2], 0) / full.length : null,
    top: full.reduce((b, d) => (!b || d.rec[2] > b.rec[2] ? d : b), null),
  };
}

// ---------- drawing ----------

function renderTiles(p, before) {
  const name = periodName();
  $('t-total-label').textContent = `Used this ${name}`;
  $('t-total').textContent = p.recorded.length ? kwh(p.total) : '–';
  $('t-total-note').textContent = `${p.full.length} of ${p.days.length} days fully recorded`;
  $('t-avg').textContent = p.avg != null ? kwh(p.avg) : '–';
  $('t-change-label').textContent = `Compared with the ${name} before`;
  if (p.avg != null && before.avg != null) {
    const ch = p.avg / before.avg - 1;
    $('t-change').textContent = Math.abs(ch) < 0.03 ? 'About the same' : `${ch > 0 ? '+' : '−'}${Math.round(Math.abs(ch) * 100)}%`;
    $('t-change-note').textContent = `average day ${kwh(p.avg)} vs ${kwh(before.avg)}`;
  } else {
    $('t-change').textContent = '–';
    $('t-change-note').textContent = `not enough recorded days to compare`;
  }
  $('t-top').textContent = p.top ? fmt(p.top.date, { weekday: 'short', day: 'numeric', month: 'short' }) : '–';
  $('t-top-note').textContent = p.top ? kwh(p.top.rec[2]) : '';
}

function drawDays(p) {
  const W = 900, L = 56, R = 8, H = 250, top = 12, bottom = H - 40;
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `Energy used each day of the ${periodName()}` });
  const max = niceMax(Math.max(1, ...p.recorded.map(d => d.rec[2])));
  const y = v => bottom - v / max * (bottom - top);
  const slot = (W - L - R) / p.days.length, bw = Math.min(56, slot - (p.days.length > 7 ? 4 : 16));
  for (const t of [0, max / 2, max]) {
    el('line', { class: 'grid', x1: L, x2: W - R, y1: y(t), y2: y(t) }, svg);
    el('text', { x: L - 8, y: y(t) + 4, 'text-anchor': 'end' }, svg).textContent = t ? `${+t.toFixed(1)} kWh` : '0';
  }
  p.days.forEach(({ date, rec }, i) => {
    const cx = L + (i + 0.5) * slot;
    const label = p.days.length > 7
      ? ((i === 0 || (i + 1) % 5 === 0) ? fmt(date, { day: 'numeric' }) : '')
      : fmt(date, { weekday: 'short', day: 'numeric' });
    if (label) el('text', { x: cx, y: bottom + 16, 'text-anchor': 'middle' }, svg).textContent = label;
    const canReplay = S.replay.has(date);
    if (canReplay) el('circle', { class: 'replay-dot', cx, cy: bottom + 28, r: 3.5 }, svg);
    const g = el('g', { class: `day${canReplay ? ' link' : ''}` }, svg);
    if (rec) {
      const full = rec[1] >= FULL;
      el('rect', { class: full ? 'bar' : 'bar bg', x: cx - bw / 2, y: y(rec[2]), width: bw, height: Math.max(1, bottom - y(rec[2])), rx: 3 }, g);
    } else {
      el('text', { class: 'no-data', x: cx, y: bottom - 6, 'text-anchor': 'middle' }, g).textContent = p.days.length > 7 ? '·' : 'no data';
    }
    const hit = el('rect', { x: cx - slot / 2, y: top, width: slot, height: bottom - top + 34, fill: 'transparent' }, g);
    hit.addEventListener('mousemove', e => {
      const head = `<b>${fmt(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</b>`;
      if (!rec) { showTip(e, `${head}<br>no readings`); return; }
      const named = S.data.appliances.map((a, k) => ({ a, x: rec[3][k] })).filter(x => !x.a.background && x.x > 0.05)
        .sort((m, n) => n.x - m.x).slice(0, 3).map(x => `${x.a.name} ${kwh(x.x)}`);
      showTip(e, `${head}<br>${kwh(rec[2])}${rec[1] < FULL ? ` · only ${Math.round(rec[1] * 100)}% recorded` : ''}` +
        (named.length ? `<br><span class="tip-muted">${named.join(' · ')}</span>` : '') +
        (canReplay ? '<br>Click to replay this day' : ''));
    });
    hit.addEventListener('mouseleave', hideTip);
    if (canReplay) hit.addEventListener('click', () => { location.href = `replay.html?home=${S.home}&day=${date}`; });
  });
  el('line', { class: 'axis', x1: L, x2: W - R, y1: bottom, y2: bottom }, svg);
  $('days-chart').replaceChildren(svg);
}

function drawApps(p) {
  const named = S.data.appliances.map((a, i) => ({ ...a, ...p.apps[i] })).filter(a => a.kwh > 0.005);
  const rest = Math.max(0, p.total - named.reduce((t, a) => t + a.kwh, 0));
  const rows = [...named.sort((a, b) => b.kwh - a.kwh), { name: 'Everything else', kwh: rest, rest: true }];
  if (!p.recorded.length) { $('apps-chart').replaceChildren(h('p', { class: 'hint' }, 'No readings in this period.')); return; }
  const W = 900, RH = 30, top = 4, HL = 150, HR = 250, H = top + rows.length * RH + 4;
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Energy used by each appliance in the period' });
  const max = Math.max(...rows.map(r => r.kwh));
  const x = v => HL + v / max * (W - HL - HR);
  rows.forEach((r, i) => {
    const yy = top + i * RH;
    el('text', { class: 'lane-name', x: 0, y: yy + 19 }, svg).textContent = r.name;
    el('rect', { class: r.rest ? 'bar bg' : r.background ? 'bar bg' : 'bar', x: HL, y: yy + 7, width: Math.max(2, x(r.kwh) - HL), height: RH - 14, rx: 3 }, svg);
    const pc = p.total ? r.kwh / p.total * 100 : 0;
    const share = p.total ? ` · ${pc < 1 ? 'under 1' : Math.round(pc)}%` : '';
    const runs = r.rest ? '' : r.background ? ' · runs by itself' : r.runs ? ` · ran ${r.runs}× · about ${Math.round(r.kwh * 1000 / r.runs)} Wh a run` : ' · no runs found, standby-level power only';
    el('text', { class: 'lane-name', x: x(r.kwh) + 8, y: yy + 19 }, svg).textContent = `${kwh(r.kwh)}${share}${runs}`;
  });
  $('apps-chart').replaceChildren(svg);
}

// ---------- page ----------

function render() {
  const first = S.data.days[0][0], last = S.data.days[S.data.days.length - 1][0];
  S.start = startOf(S.start < first ? first : S.start > last ? last : S.start);
  const p = summarise(S.start);
  const before = summarise(shift(S.start, -1));
  const end = p.days[p.days.length - 1].date;
  $('period-label').textContent = S.period === 'week'
    ? `${fmt(S.start, { day: 'numeric', month: 'short' })} – ${fmt(end, { day: 'numeric', month: 'short', year: 'numeric' })}`
    : fmt(S.start, { month: 'long', year: 'numeric' });
  $('prev').disabled = S.start <= startOf(first);
  $('next').disabled = shift(S.start, 1) > last;
  for (const b of $('homes').children) b.setAttribute('aria-checked', String(+b.dataset.home === S.home));
  for (const b of $('periods').children) b.setAttribute('aria-checked', String(b.dataset.period === S.period));
  history.replaceState(null, '', `?home=${S.home}&period=${S.period}&start=${S.start}`);
  renderTiles(p, before);
  drawDays(p);
  drawApps(p);
}

async function loadHome(home, start) {
  const info = S.homes.find(x => x.home === home);
  S.data = await (await fetch(`data/report_${home}.json`)).json();
  S.home = home;
  S.byDate = new Map(S.data.days.map(d => [d[0], d]));
  S.replay = new Set(info.days.map(d => d.date));
  // Open on the week (or month) that has the replay days, unless asked for another.
  S.start = start ?? info.days[0].date;
  render();
}

async function main() {
  S.homes = await (await fetch('data/homes.json')).json();
  $('homes').replaceChildren(...S.homes.map(x => h('button', {
    role: 'radio', 'data-home': x.home, 'aria-checked': 'false', onclick: () => loadHome(x.home),
  }, `Home ${x.home}`, h('small', {}, HOME_NOTES[x.home] ?? `${x.appliances.length} appliances`))));
  for (const b of $('periods').children) b.addEventListener('click', () => { S.period = b.dataset.period; render(); });
  $('prev').addEventListener('click', () => { S.start = shift(S.start, -1); render(); });
  $('next').addEventListener('click', () => { S.start = shift(S.start, 1); render(); });
  document.addEventListener('keydown', e => {
    if (e.target.closest('select, input')) return;
    if (e.key === 'ArrowLeft' && !$('prev').disabled) $('prev').click();
    else if (e.key === 'ArrowRight' && !$('next').disabled) $('next').click();
  });

  // ?home=2&period=month&start=2015-01-01 opens a given period.
  const q = new URLSearchParams(location.search);
  if (q.get('period') === 'month') S.period = 'month';
  const home = +q.get('home');
  const start = /^\d{4}-\d\d-\d\d$/.test(q.get('start') ?? '') ? q.get('start') : undefined;
  await loadHome(S.homes.some(x => x.home === home) ? home : S.homes[0].home, start);
}

main().catch(err => { $('period-label').textContent = `Could not load the data: ${err.message}`; });
