// An appliance's average day as a 24-hour clock: a bar out from the centre for each hour, the peak
// hours marked outside the ring, and a short label (its yearly cost) in the middle. Used on the
// appliance pages and on the landing page.

import { el } from './dom.js';
import { showTip, hideTip } from './tooltip.js';
import { energyWh, hh } from './format.js';

/** Its average energy in each hour of the day (Wh), from the weekday × hour grid. */
export const dayShape = a => Array.from({ length: 24 }, (_, hr) => a.week.reduce((t, row) => t + (row[hr] ?? 0), 0) / 7);

/** The clock as an <svg>. peak: [from, to] hours; middle: the big text; unit: the small line under it. */
export function dayClock(a, peak, middle, unit = 'a year') {
  const SIZE = 320, C = SIZE / 2, R0 = 60, R1 = 108;
  const shape = dayShape(a), max = Math.max(...shape) || 1;
  const svg = el('svg', { class: 'clock', viewBox: `0 0 ${SIZE} ${SIZE}`, role: 'img', 'aria-label': `The ${a.name.toLowerCase()}'s average day by hour` });
  const at = (hr, r) => { const t = hr / 24 * 2 * Math.PI - Math.PI / 2; return [C + r * Math.cos(t), C + r * Math.sin(t)]; };
  const arc = (h0, h1, r) => { const [x0, y0] = at(h0, r), [x1, y1] = at(h1, r); return `M${x0},${y0}A${r},${r} 0 0 1 ${x1},${y1}`; };
  el('path', { class: 'clock-peak', d: arc(peak[0], peak[1], R1 + 8) }, svg);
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
  el('text', { class: 'clock-money', x: C, y: C + 6, 'text-anchor': 'middle' }, svg).textContent = middle;
  el('text', { class: 'clock-unit', x: C, y: C + 26, 'text-anchor': 'middle' }, svg).textContent = unit;
  return svg;
}
