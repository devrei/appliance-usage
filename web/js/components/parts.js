// @ts-check
// Pieces the headers and footers share: the brand, the app's pages, the data credit.

import { el, h } from '../lib/dom.js';

// The app's pages, grouped by who they are for. The first page of a view is where its switch leads.
export const VIEWS = [
  { key: 'homeowner', label: 'Homeowner', pages: [
    { key: 'overview', href: 'overview.html', label: 'Overview' },
    { key: 'appliances', href: 'appliances.html', label: 'Appliances' },
    { key: 'replay', href: 'replay.html', label: 'Day replay' },
    { key: 'report', href: 'report.html', label: 'Weeks and months' },
  ] },
  { key: 'supplier', label: 'Energy supplier', pages: [
    { key: 'supplier', href: 'supplier.html', label: 'When homes use power' },
  ] },
];

export const viewOf = page => VIEWS.find(v => v.pages.some(p => p.key === page));
export const pageOf = page => VIEWS.flatMap(v => v.pages).find(p => p.key === page);

// A small 24-hour dial with one stretch lit: the replay's dial, as a mark.
function mark() {
  const svg = el('svg', { class: 'brand-mark', viewBox: '0 0 24 24', 'aria-hidden': 'true' });
  el('circle', { cx: 12, cy: 12, r: 9, fill: 'none', stroke: 'currentColor', 'stroke-width': 2, opacity: 0.35 }, svg);
  el('path', { d: 'M12 3 A9 9 0 0 1 20.66 14.5', fill: 'none', stroke: 'var(--series-1)', 'stroke-width': 3, 'stroke-linecap': 'round' }, svg);
  el('circle', { cx: 12, cy: 12, r: 2, fill: 'currentColor' }, svg);
  return svg;
}

/** The name with its mark, linking to the landing page. */
export const brand = () => h('a', { class: 'brand', href: 'index.html' }, mark(), h('span', {}, 'Appliance Usage'));

/** The REFIT credit the licence asks for. */
export const credit = () => h('span', {},
  'Data: ',
  h('a', { href: 'https://doi.org/10.15129/9ab14b0e-19ac-4279-938f-27f643078cec' }, 'REFIT Electrical Load Measurements (cleaned)'),
  ', University of Strathclyde, by Murray, Stankovic and Stankovic, licensed ',
  h('a', { href: 'https://creativecommons.org/licenses/by/4.0/' }, 'CC BY 4.0'),
  '.');

/** Moves an element's own children out, so a component can place them inside what it draws. */
export function takeChildren(node) {
  const kids = [...node.childNodes];
  node.replaceChildren();
  return kids;
}
