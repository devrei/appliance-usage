// @ts-check
// A day's power as change points, the shape of the replay files: t (seconds since midnight, rising)
// and w (watts from that moment until the next point; null = no reading). Used by the day replay.

import { DAY } from './format.js';

/**
 * @typedef {import('./data-types.js').Series} Series
 * @typedef {import('./data-types.js').Prepared} Prepared
 */

/**
 * The index of the last change point at or before pos, or -1 before the first.
 * @param {number[]} t
 * @param {number} pos  seconds after midnight
 * @returns {number}
 */
export function indexAt(t, pos) {
  let lo = 0, hi = t.length - 1;
  if (pos < t[0]) return -1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (t[m] <= pos) lo = m; else hi = m - 1; }
  return lo;
}

/** The power at pos, or null when there is no reading. @type {(s: Series, pos: number) => number | null} */
export const valueAt = (s, pos) => { const k = indexAt(s.t, pos); return k < 0 ? null : s.w[k]; };

/**
 * Adds s.cum: the energy (Wh) used up to each change point, so energyTo is quick for every frame.
 * @param {Series & Partial<Prepared>} s
 */
export function prepare(s) {
  s.cum = [0];
  for (let k = 1; k < s.t.length; k++) s.cum.push(s.cum[k - 1] + (s.w[k - 1] ?? 0) * (s.t[k] - s.t[k - 1]) / 3600);
}

/**
 * The energy (Wh) used from midnight to pos. At the day's end it is the file's total from every 8-second reading.
 * @param {Series & Prepared} s  after prepare()
 * @param {number} pos
 * @returns {number}
 */
export function energyTo(s, pos) {
  if (pos >= DAY && s.totalWh != null) return s.totalWh;
  const k = indexAt(s.t, pos);
  if (k < 0) return 0;
  return s.cum[k] + (s.w[k] ?? 0) * (Math.min(pos, DAY) - s.t[k]) / 3600;
}
