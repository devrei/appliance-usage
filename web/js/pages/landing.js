// Appliance Usage landing page: two small previews and a few facts, all from the real data files.
// The homeowner card previews the Appliances page, so its numbers use the visitor's price.

import { $, el } from '../lib/dom.js';
import { hh, pounds } from '../lib/format.js';
import { cost, price } from '../lib/price.js';
import '../components/site-header.js';
import '../components/site-footer.js';

// One home's appliances as bars, longest first: what each costs in a year (always-on ones in grey).
function miniRanking(apps) {
  const W = 160, rowH = 20, top = apps.slice(0, 6), H = top.length * rowH;
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}` });
  const max = top[0].kwh_day;
  top.forEach((a, i) => {
    el('rect', { class: a.background ? 'bar bg' : 'bar', x: 0, y: i * rowH + 4, width: Math.max(4, a.kwh_day / max * W), height: rowH - 8, rx: 3 }, svg);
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
  const first = homes[0].home;
  const apps = (await fetch(`data/appliances_${first}.json`).then(r => r.json())).appliances.sort((x, y) => y.kwh_day - x.kwh_day);
  $('art-home').replaceChildren(miniRanking(apps));
  $('facts-home').textContent = `${homes.length} homes · Home ${first}'s ${apps[0].name.toLowerCase()} costs ${pounds(cost(apps[0].kwh_day * 365))} a year at ${price()}p per kWh`;

  const all = sup.seasons.all;
  $('art-supplier').replaceChildren(miniBars(all, sup.peak));
  $('facts-supplier').textContent = `${all.homes_count} homes · ${all.daily_kwh.toFixed(1)} kWh a day on average · busiest ${hh(all.peak_hour)}–${hh(all.peak_hour + 1)} · washing is ${Math.round(all.shift.share_of_peak * 100)}% of the evening peak`;
}

main().catch(() => {}); // the page still reads fine without the previews
