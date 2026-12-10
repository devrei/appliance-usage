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
