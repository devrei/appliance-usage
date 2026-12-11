// @ts-check
// Ranked bars: one row per item, highest first, with a dashed line at the middle value.
// Wide: name | bar | value. Narrow (a phone): name and value on one line, the bar under them.
// Used for the homes on the supplier page and for one kind of appliance across homes.

import { el } from './dom.js';
import { showTip, hideTip } from './tooltip.js';
import { niceMax, NARROW } from './chart.js';
import { median } from './stats.js';

/**
 * The chart as an <svg>, width CSS pixels wide.
 * rows: already sorted, highest first. o: {
 *   value(r), label(r), valueText(r, narrow): the number beside the bar, tickText(v), middleText(v): the middle line's label,
 *   ariaLabel, nameWidth and valueWidth: room for the label and the value in the wide layout,
 *   rowClass(r) and barClass(r): optional classes, tip(r): the hover text (HTML),
 *   extra(g, r, { y, narrow, W }): optional, draws more into a row (it sits above the hover area),
 *   axis: true for a line at zero.
 * }
 */
export function rankedBars(width, rows, o) {
  const W = width, narrow = W < NARROW, R = 8;
  const RH = narrow ? 40 : 26, top = 22, HL = narrow ? 0 : o.nameWidth, HR = narrow ? R : o.valueWidth;
  const HH = top + rows.length * RH + 24;
  const svg = el('svg', { viewBox: `0 0 ${W} ${HH}`, role: 'img', 'aria-label': o.ariaLabel });
  const max = niceMax(o.value(rows[0]));
  const x = v => HL + v / max * (W - HL - HR);
  const mid = median(rows.map(o.value));

  for (const t of [0, max / 2, max]) {
    el('line', { class: 'grid', x1: x(t), x2: x(t), y1: top, y2: HH - 20 }, svg);
    el('text', { x: x(t), y: HH - 4, 'text-anchor': t === 0 && narrow ? 'start' : t === max && narrow ? 'end' : 'middle' }, svg).textContent = o.tickText(t);
  }
  el('line', { class: 'median', x1: x(mid), x2: x(mid), y1: top - 4, y2: HH - 20 }, svg);
  el('text', { x: x(mid), y: top - 8, 'text-anchor': 'middle' }, svg).textContent = o.middleText(mid);

  rows.forEach((r, i) => {
    const y = top + i * RH, v = o.value(r), bar = o.barClass?.(r) ?? 'bar';
    const g = el('g', { class: o.rowClass?.(r) ?? '' }, svg);
    // The hover area goes first, so a link drawn into the row stays on top and can be clicked.
    el('rect', { x: 0, y, width: W, height: RH, fill: 'transparent' }, g);
    el('text', { class: 'lane-name halo', x: 0, y: y + 17 }, g).textContent = o.label(r);
    if (narrow) {
      el('rect', { class: bar, x: 0, y: y + 24, width: Math.max(2, x(v)), height: 10, rx: 3 }, g);
      el('text', { class: 'lane-name halo', x: W, y: y + 17, 'text-anchor': 'end' }, g).textContent = o.valueText(r, narrow);
    } else {
      el('rect', { class: bar, x: HL, y: y + 6, width: Math.max(2, x(v) - HL), height: RH - 12, rx: 3 }, g);
      el('text', { class: 'lane-name halo', x: x(v) + 8, y: y + 17 }, g).textContent = o.valueText(r, narrow);
    }
    o.extra?.(g, r, { y, narrow, W });
    g.addEventListener('mousemove', e => showTip(e, o.tip(r)));
    g.addEventListener('mouseleave', hideTip);
  });
  if (o.axis) el('line', { class: 'axis', x1: HL, x2: HL, y1: top, y2: HH - 20 }, svg);
  return svg;
}
