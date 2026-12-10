import { test } from 'node:test';
import assert from 'node:assert/strict';
import { periodStart, periodDays, shiftPeriod, summarisePeriod } from '../../web/js/lib/periods.js';

test('weeks start on Monday and months on the 1st', () => {
  assert.equal(periodStart('week', '2015-01-07'), '2015-01-05'); // a Wednesday
  assert.equal(periodStart('week', '2015-01-11'), '2015-01-05'); // a Sunday
  assert.equal(periodStart('month', '2015-02-17'), '2015-02-01');
});

test('a period has its own days, across a month end and in February', () => {
  assert.deepEqual(periodDays('week', '2014-12-29'), ['2014-12-29', '2014-12-30', '2014-12-31', '2015-01-01', '2015-01-02', '2015-01-03', '2015-01-04']);
  assert.equal(periodDays('month', '2015-02-01').length, 28);
  assert.equal(periodDays('month', '2016-02-01').length, 29);
});

test('shifting moves whole weeks and months, across a year end', () => {
  assert.equal(shiftPeriod('week', '2014-12-29', 1), '2015-01-05');
  assert.equal(shiftPeriod('month', '2015-01-01', -1), '2014-12-01');
});

test('a period sums every recorded day but averages complete days only', () => {
  const byDate = new Map([
    ['2015-01-05', ['2015-01-05', 1.0, 10, [2, 1], [null, 3], [null, 0.3]]],
    ['2015-01-06', ['2015-01-06', 0.5, 4, [1, 0.5], [null, 1], [null, 0.1]]], // half a day recorded
    ['2015-01-07', ['2015-01-07', 0.95, 14, [2, 2], [null, 2], [null, 0.4]]],
  ]);
  const p = summarisePeriod(periodDays('week', '2015-01-05'), byDate, 2);
  assert.equal(p.recorded.length, 3);
  assert.equal(p.full.length, 2);
  assert.equal(p.total, 28);
  assert.equal(p.avg, 12);
  assert.equal(p.top.date, '2015-01-07');
  assert.deepEqual(p.apps[1], { kwh: 3.5, runs: 6, runKwh: 0.8 });
  assert.equal(p.apps[0].runs, 0); // an always-on appliance has no uses
});
