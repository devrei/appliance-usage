// Appliance Usage landing page: two small previews and a few facts, all from the real data files.

const NS = 'http://www.w3.org/2000/svg';
const DAY = 86400;
const $ = id => document.getElementById(id);
function el(tag, attrs = {}, parent) {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (parent) parent.appendChild(n);
  return n;
}
const hh = hr => `${String(hr % 24).padStart(2, '0')}:00`;

// A small dial of one real day: one ring per appliance, arcs where it was on.
function miniDial(d) {
  const S = 160, C = S / 2, R = 72;
  const svg = el('svg', { viewBox: `0 0 ${S} ${S}` });
  const step = Math.min(8, 52 / d.appliances.length), sw = step - 2;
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
  return svg;
}

// The average home's 24 hours as small bars, the evening peak in the accent colour.
function miniBars(s, peak) {
  const W = 240, H = 120, bw = W / 24;
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}` });
  const max = Math.max(...s.hours.map(x => x.total));
  s.hours.forEach((x, hr) => {
    const h = x.total / max * (H - 8);
    el('rect', { class: hr >= peak[0] && hr < peak[1] ? 'bar' : 'bar bg', x: hr * bw + 1.5, y: H - h, width: bw - 3, height: h, rx: 2 }, svg);
  });
  return svg;
}

async function main() {
  const [homes, sup] = await Promise.all([
    fetch('data/homes.json').then(r => r.json()),
    fetch('data/supplier.json').then(r => r.json()),
  ]);
  const first = homes[0], day = first.days[0];
  const d = await fetch(`data/${day.file}`).then(r => r.json());
  $('art-home').replaceChildren(miniDial(d));
  const days = homes.reduce((n, x) => n + x.days.length, 0);
  $('facts-home').textContent = `${homes.length} homes · ${days} real days · the preview is Home ${first.home} on ${new Date(day.date + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}`;

  const all = sup.seasons.all;
  $('art-supplier').replaceChildren(miniBars(all, sup.peak));
  $('facts-supplier').textContent = `${all.homes_count} homes · ${all.daily_kwh.toFixed(1)} kWh a day on average · busiest ${hh(all.peak_hour)}–${hh(all.peak_hour + 1)} · washing is ${Math.round(all.shift.share_of_peak * 100)}% of the evening peak`;
}

main().catch(() => {}); // the page still reads fine without the previews
