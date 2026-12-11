// @ts-check
// Appliance pictures in img/appliances/, matched by words in the appliance name (first match wins).
// See img/appliances/PROMPTS.md for how they were made.

import { h } from './dom.js';

const PHOTO = [
  ['dishwasher', 'dishwasher'], ['wash', 'washing-machine'], ['fridge', 'fridge-freezer'], ['freezer', 'fridge-freezer'],
  ['tv', 'tv'], ['toaster', 'toaster'], ['kettle', 'kettle'], ['microwave', 'microwave'], ['hi-fi', 'hifi'],
  ['fan', 'fan'], ['bread maker', 'bread-maker'], ['console', 'games-console'], ['heater', 'heater'],
];

/** The picture for an appliance at size px, or an empty tile of the same size when there is none. */
export function photo(name, size = 36) {
  const low = name.toLowerCase();
  const f = PHOTO.find(([word]) => low.includes(word))?.[1];
  return f
    ? h('img', { class: 'photo', src: `img/appliances/${f}.jpg`, width: size, height: size, alt: '', loading: 'lazy' })
    : h('span', { class: 'photo', 'aria-hidden': 'true' });
}
