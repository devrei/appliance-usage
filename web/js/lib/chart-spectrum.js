// @ts-check
// Where one home's appliance sits among every home with the same kind of appliance: one dot per
// home on a line from least to most energy a day, this home's dot larger and coloured. Styled by
// .spectrum in css/components/chart.css. Used on the appliance pages and the design system page.

import { h } from './dom.js';
import { perDay } from './appliance.js';
import { MIN_HOMES } from './rules.js';

/**
 * @typedef {import('./data-types.js').KindsFile} KindsFile
 * @typedef {import('./data-types.js').Appliance} Appliance
 */

/**
 * The line's parts for one appliance, or [] when it cannot be placed.
 * @param {KindsFile} kinds  appliance_types.json
 * @param {number} home
 * @param {Appliance} a  the appliance, from appliances_<home>.json
 * @returns {HTMLElement[]}
 */
export function placeAmongHomes(kinds, home, a) {
  if (!a.kind) return [];
  const rows = kinds.kinds[a.kind] ?? [];
  const mine = rows.find(r => r.home === home);
  if (!mine || rows.length < MIN_HOMES) return [];
  const lo = Math.min(...rows.map(r => r.kwh_day)), hi = Math.max(...rows.map(r => r.kwh_day));
  // Each dot's place along the line, 0% (uses least) to 100% (uses most); if every home uses the same, all sit in the middle.
  const pos = v => (hi > lo ? (v - lo) / (hi - lo) : 0.5) * 100;
  return [
    h('p', { class: 'spectrum-label' }, `Among ${rows.length} homes with a ${a.kind.toLowerCase()}`),
    h('div', { class: 'spectrum-line' },
      ...rows.filter(r => r !== mine).map(r => h('i', { style: `left:${pos(r.kwh_day)}%`, title: `Home ${r.home}${r.plugs > 1 ? ` · ${r.plugs} plugs` : ''}: ${perDay(r.kwh_day)} a day` })),
      h('b', { style: `left:${pos(mine.kwh_day)}%` })),
    h('p', { class: 'spectrum-ends' }, h('span', {}, `uses least · ${perDay(lo)} a day`), h('span', {}, `uses most · ${perDay(hi)} a day`)),
  ];
}
