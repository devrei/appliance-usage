// @ts-check
// Tiny DOM helpers shared by every page.

export const NS = 'http://www.w3.org/2000/svg';

/** An SVG element with attributes, optionally appended to a parent. */
export function el(tag, attrs = {}, parent) {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (parent) parent.appendChild(n);
  return n;
}

/** An HTML element with attributes (on* become listeners) and children. */
export function h(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v);
  }
  for (const k of kids) if (k != null) n.append(k);
  return n;
}

/**
 * The element with this id. Pages only ask for ids in their own HTML, so it is always there.
 * @type {(id: string) => HTMLElement}
 */
export const $ = id => /** @type {HTMLElement} */ (document.getElementById(id));

/** In a sideways-scrolling picker row, scroll (the row only, never the page) so the chosen button shows. */
export function revealChecked(row) {
  const b = row.querySelector('[aria-checked="true"]');
  if (!b || row.scrollWidth <= row.clientWidth) return;
  const r = row.getBoundingClientRect(), x = b.getBoundingClientRect();
  const pad = parseFloat(getComputedStyle(row).paddingLeft) || 0;
  if (x.left < r.left + pad || x.right > r.right - pad) row.scrollLeft += x.left - r.left - pad;
}
