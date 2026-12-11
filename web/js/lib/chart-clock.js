// @ts-check
// An appliance's average day as a 24-hour clock: a bar out from the centre for each hour, and a
// short label (its yearly cost) in the middle. Used on the appliance pages, the homepage game,
// the design system page and the link-preview card (og-card.html).

import { el } from './dom.js';
import { showTip, hideTip } from './tooltip.js';
import { energyWh, hh } from './format.js';
import { dayShape } from './appliance.js';
import { onDial } from './chart.js';

/** @typedef {import('./data-types.js').Appliance} Appliance */

/**
 * The clock as an <svg>.
 * @param {Appliance} a
 * @param {string} middle  the big text
 * @param {string} [unit]  the small line under it
 * @returns {SVGSVGElement}
 */
export function dayClock(a, middle, unit = 'a year') {
  // Drawn in a 320-unit square and scaled by CSS. Bars start at R0, just outside the middle label,
  // and the busiest hour reaches R1, leaving room outside for the hour labels.
  const SIZE = 320, C = SIZE / 2, R0 = 60, R1 = 108;
  const shape = dayShape(a), max = Math.max(...shape) || 1;
  const svg = el('svg', { class: 'clock', viewBox: `0 0 ${SIZE} ${SIZE}`, role: 'img', 'aria-label': `The ${a.name.toLowerCase()}'s average day by hour` });
  const at = (hr, r) => onDial(C, hr * 3600, r);
  el('circle', { class: 'clock-face', cx: C, cy: C, r: R0 - 4 }, svg);
  shape.forEach((v, hr) => {
    // A quiet hour still gets a stub, so every hour is there to hover; each bar sits at the middle of its hour.
    const r = R0 + (R1 - R0) * Math.max(0.03, v / max);
    const [x0, y0] = at(hr + 0.5, R0), [x1, y1] = at(hr + 0.5, r);
    const bar = el('line', { class: 'clock-bar', x1: x0, y1: y0, x2: x1, y2: y1 }, svg);
    bar.addEventListener('mousemove', e => showTip(e, `<b>${hh(hr)}–${hh(hr + 1)}</b><br>${energyWh(v)} on an average day`));
    bar.addEventListener('mouseleave', hideTip);
  });
  for (const hr of [0, 6, 12, 18]) {
    // Sideways labels read away from the ring.
    const [x, y] = at(hr, R1 + (hr % 12 ? 10 : 16));
    el('text', { x, y: y + 4, 'text-anchor': hr === 6 ? 'start' : hr === 18 ? 'end' : 'middle' }, svg).textContent = hh(hr);
  }
  el('text', { class: 'clock-money', x: C, y: C + 6, 'text-anchor': 'middle' }, svg).textContent = middle;
  el('text', { class: 'clock-unit', x: C, y: C + 26, 'text-anchor': 'middle' }, svg).textContent = unit;
  return svg;
}
