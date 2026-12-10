import { test } from 'node:test';
import assert from 'node:assert/strict';
import { indexAt, valueAt, prepare, energyTo } from '../../web/js/lib/series.js';

// 100 W from midnight, 1000 W from 01:00, no reading from 02:00, 50 W from 03:00.
const s = () => { const x = { t: [0, 3600, 7200, 10800], w: [100, 1000, null, 50] }; prepare(x); return x; };

test('the change point at or before a moment', () => {
  assert.equal(indexAt([10, 20, 30], 5), -1);
  assert.equal(indexAt([10, 20, 30], 20), 1);
  assert.equal(indexAt([10, 20, 30], 25), 1);
  assert.equal(indexAt([10, 20, 30], 99), 2);
});

test('the power at a moment, with gaps as null', () => {
  assert.equal(valueAt(s(), 1800), 100);
  assert.equal(valueAt(s(), 9000), null);
});

test('energy so far adds each stretch and counts a gap as nothing', () => {
  assert.equal(energyTo(s(), 1800), 50);
  assert.equal(energyTo(s(), 7200), 1100);
  assert.equal(energyTo(s(), 9000), 1100);
  assert.equal(energyTo(s(), 14400), 1150);
});

test('at the end of the day the total comes from the file', () => {
  const x = s(); x.totalWh = 1234;
  assert.equal(energyTo(x, 86400), 1234);
});
