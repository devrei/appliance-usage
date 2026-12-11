// @ts-check
// The three replay homes: a short note on each, and the picker buttons the replay and report share.

import { h, revealChecked } from './dom.js';

/** @typedef {import('./data-types.js').ReplayHome} ReplayHome */

// What stands out in each home, taken only from its list of monitored appliances.
export const HOME_NOTES = {
  2: 'Kettle, toaster, microwave, dishwasher',
  19: 'Games console, bread maker, hi-fi',
  9: 'Electric heater, washer-dryer, dishwasher',
};

/**
 * One radio button per home; onPick(home) runs when one is clicked.
 * @type {(homes: ReplayHome[], onPick: (home: number) => void) => HTMLElement[]}
 */
export const homeButtons = (homes, onPick) => homes.map(x => h('button', {
  role: 'radio', 'data-home': x.home, 'aria-checked': 'false', onclick: () => onPick(x.home),
}, `Home ${x.home}`, h('small', {}, HOME_NOTES[x.home] ?? `${x.appliances.length} appliances`)));

/**
 * Marks the button for this home as chosen in the picker row, and scrolls it into view if needed.
 * @param {HTMLElement} row
 * @param {number} home
 */
export function markHome(row, home) {
  for (const b of row.children) b.setAttribute('aria-checked', String(Number(b.getAttribute('data-home')) === home));
  revealChecked(row);
}
