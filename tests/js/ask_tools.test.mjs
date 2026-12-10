// The assistant's tools, run over the real data files.  node --test tests/js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { TOOLS, runTool, findAppliance } from '../../web/js/lib/ask/tools.js';

const DATA = new URL('../../web/data/', import.meta.url);
const env = { price: 33, load: async f => JSON.parse(await readFile(new URL(f, DATA), 'utf8')) };
const run = (name, args = {}) => runTool(name, args, env);

test('every tool has a runner and a schema', async () => {
  for (const t of TOOLS) {
    assert.equal(t.parameters.type, 'object');
    assert.notEqual((await run(t.name, { home: 2, appliance: 'Kettle', from: '2015-01-01', to: '2015-01-31', date: '2015-01-09' })).result, `there is no tool called ${t.name}`);
  }
});

test('unknown tools and bad homes are refused in words', async () => {
  assert.deepEqual(await run('delete_everything'), { ok: false, result: 'there is no tool called delete_everything' });
  const r = await run('appliance_costs', { home: 4 });
  assert.equal(r.ok, false);
  assert.match(r.result, /2, 19, 9/);
});

test('appliance names match loosely, and a wrong one lists the choices', () => {
  const apps = [{ name: 'Washing machine' }, { name: 'TV site' }, { name: 'Kettle' }];
  assert.equal(findAppliance('washing-machine', apps).name, 'Washing machine');
  assert.equal(findAppliance('tv', apps).name, 'TV site');
  assert.throws(() => findAppliance('toaster', apps), /Washing machine, TV site, Kettle/);
});

test('costs follow the price, and a price can be asked for', async () => {
  const at33 = (await run('appliance_costs', { home: 2 })).result;
  const at25 = (await run('appliance_costs', { home: 2, price_p: 25 })).result;
  assert.equal(at33.appliances[0].name, 'Dishwasher');
  assert.equal(at33.price_p, 33);
  assert.ok(Math.abs(at25.monitored_cost_year_gbp - at33.monitored_cost_year_gbp * 25 / 33) < 0.05);
  assert.equal((await run('appliance_costs', { home: 2, price_p: -3 })).ok, false);
});

test('always-on appliances have no uses or idle draw', async () => {
  const fridge = (await run('appliance_costs', { home: 2 })).result.appliances.find(a => a.name === 'Fridge-freezer');
  assert.equal(fridge.always_on, true);
  assert.equal(fridge.uses_week, null);
  assert.equal(fridge.idle_w, null);
});

test('timing adds up to the average day', async () => {
  const t = (await run('appliance_timing', { home: 2, appliance: 'dishwasher' })).result;
  assert.equal(t.average_day_wh_by_hour.length, 24);
  const day = t.average_day_wh_by_hour.reduce((s, x) => s + x, 0) / 1000;
  assert.ok(Math.abs(day - 1.384) < 0.1, `average day ${day}`);
  assert.equal(t.usual_start_hours.length, 3);
  const shares = Object.values(t.uses_starting);
  assert.ok(Math.abs(shares.reduce((s, x) => s + x, 0) - 1) < 0.02);
  assert.ok(t.uses_starting['before 16:00'] > 0.3, 'the dishwasher often ran in the morning');
});

test('comparison ranks this home among homes with the same kind', async () => {
  const c = (await run('compare_appliance', { home: 2, appliance: 'Dishwasher' })).result;
  assert.equal(c.homes_with_one, c.homes.length);
  assert.equal(c.homes[c.rank_from_highest - 1].home, 2);
  const none = (await run('compare_appliance', { home: 19, appliance: 'Bread maker' })).result;
  assert.match(none.note, /nothing to compare/);
});

test('periods use complete days and refuse dates outside the recording', async () => {
  const p = (await run('home_period', { home: 2, from: '2015-01-01', to: '2015-01-31' })).result;
  assert.ok(p.complete_days > 0 && p.complete_days <= 31);
  assert.ok(p.highest_day.kwh >= p.whole_home.kwh_per_day);
  assert.equal((await run('home_period', { home: 2, from: '2020-01-01', to: '2020-01-31' })).ok, false);
  assert.equal((await run('home_period', { home: 2, from: '2015-01-31', to: '2015-01-01' })).ok, false);
  assert.equal((await run('home_period', { home: 2, from: '2015-02-30', to: '2015-03-01' })).ok, false);
});

test('a replay day lists each use with its start time', async () => {
  const d = (await run('get_day', { home: 2, date: '2015-01-09' })).result;
  const dish = d.appliances.find(a => a.name === 'Dishwasher');
  assert.deepEqual(dish.each_use[0], { start: '17:58', minutes: 118, wh: 1369.6 });
  assert.equal(d.appliances.find(a => a.name === 'Fridge-freezer').each_use, undefined);
});

test('all homes are compared', async () => {
  const c = (await run('compare_homes')).result;
  assert.equal(c.homes.length, c.homes_count);
});
