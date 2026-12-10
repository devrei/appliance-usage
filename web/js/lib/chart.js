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

/** Calls redraw() when any of these containers changes width (height changes are ignored), at most once a frame. */
export function onWidthChange(nodes, redraw) {
  const seen = new Map();
  let queued = false;
  const ro = new ResizeObserver(entries => {
    let changed = false;
    for (const e of entries) {
      const w = Math.floor(e.contentRect.width);
      if (seen.has(e.target) && seen.get(e.target) !== w) changed = true;
      seen.set(e.target, w);
    }
    if (changed && !queued) {
      queued = true;
      requestAnimationFrame(() => { queued = false; redraw(); });
    }
  });
  for (const n of nodes) ro.observe(n);
}
