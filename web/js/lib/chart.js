// @ts-check
// Helpers for the hand-drawn SVG charts.

import { DAY } from './format.js';

/** A round number at or above v for the top of an axis: 1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 8 or 10 times a power of ten. */
export function niceMax(v) {
  const mag = 10 ** Math.floor(Math.log10(v || 1));
  return [1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].map(m => m * mag).find(m => m >= v) ?? 10 * mag;
}

/** A point on a 24-hour dial centred at (c, c): t seconds after midnight (midnight at the top, clockwise), r out. */
export function onDial(c, t, r) {
  const a = t / DAY * 2 * Math.PI - Math.PI / 2;
  return [c + r * Math.cos(a), c + r * Math.sin(a)];
}

/** An SVG path along a 24-hour dial from t0 to t1 seconds, at least minLength seconds long so a short use still shows. */
export function dialArc(c, t0, t1, r, minLength) {
  t1 = Math.min(Math.max(t1, t0 + minLength), t0 + DAY - 1);
  const [x0, y0] = onDial(c, t0, r), [x1, y1] = onDial(c, t1, r);
  return `M${x0.toFixed(1)},${y0.toFixed(1)}A${r},${r} 0 ${t1 - t0 > DAY / 2 ? 1 : 0} 1 ${x1.toFixed(1)},${y1.toFixed(1)}`;
}

/** The pointer's x in the SVG's own coordinates. */
export function svgX(svg, evt) {
  const p = svg.createSVGPoint(); p.x = evt.clientX; p.y = evt.clientY;
  return p.matrixTransform(svg.getScreenCTM().inverse()).x;
}

/** Charts narrower than this lay their labels out for a phone (names above bars, fewer ticks). */
export const NARROW = 560;

/**
 * The width to draw a chart at: its container's real width in CSS pixels, so one SVG unit is one
 * pixel and text keeps its size on every screen. A hidden container (width 0) falls back to `fallback`.
 */
export function widthOf(node, fallback = 900) {
  const w = Math.floor(node?.clientWidth || 0);
  return w ? Math.max(280, w) : fallback;
}

/**
 * Calls redraw() when any of these containers changes width. Height changes are ignored, so a redraw that
 * makes a chart taller does not set off another. Watches the containers themselves (a panel opening beside
 * a chart) and the window (a phone turned on its side); both run the same check, so one change redraws once.
 */
export function onWidthChange(nodes, redraw) {
  const seen = new Map(nodes.map(n => [n, Math.floor(n.clientWidth)]));
  const check = () => {
    let changed = false;
    for (const n of nodes) {
      const w = Math.floor(n.clientWidth);
      if (seen.get(n) !== w) { seen.set(n, w); changed = true; }
    }
    if (changed) redraw();
  };
  const ro = new ResizeObserver(check);
  for (const n of nodes) ro.observe(n);
  addEventListener('resize', check);
}
