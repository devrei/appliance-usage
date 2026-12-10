// Helpers for the hand-drawn SVG charts.

/** A round number at or above v for the top of an axis: 1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 8 or 10 times a power of ten. */
export function niceMax(v) {
  const mag = 10 ** Math.floor(Math.log10(v || 1));
  return [1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].map(m => m * mag).find(m => m >= v);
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
