// The agent loop, with a scripted model in place of a real provider.  node --test 'tests/js/*.test.mjs'
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { askAgent, describePlace, systemPrompt } from '../../web/js/lib/ask/agent.js';

const DATA = new URL('../../web/data/', import.meta.url);
const env = { price: 33, load: async f => JSON.parse(await readFile(new URL(f, DATA), 'utf8')) };
const settings = { provider: 'anthropic', key: 'x', model: 'm' };

/** A model that plays back the given turns and records what it was sent. */
function scripted(turns) {
  const seen = { results: [] };
  const start = (s, system, question, tools) => {
    Object.assign(seen, { system, question, tools });
    let i = 0;
    return { next: async () => turns[i++], addResults: r => seen.results.push(r) };
  };
  return { start, seen };
}

test('runs the tools the model calls, then returns its answer', async () => {
  const { start, seen } = scripted([
    { text: '', calls: [{ id: 'a', name: 'appliance_costs', args: { home: 2 } }, { id: 'b', name: 'appliance_costs', args: { home: 4 } }] },
    { text: ' The dishwasher. ', calls: [] },
  ]);
  const steps = [];
  const out = await askAgent(settings, 'What costs most?', env, 'here', s => steps.push(s), start);
  assert.equal(out.answer, 'The dishwasher.');
  assert.deepEqual(steps.map(s => s.ok), [true, false]);
  assert.equal(seen.results[0][1].ok, false); // the refusal goes back to the model
  assert.equal(seen.tools.length, 7);
});

test('stops a model that never answers', async () => {
  const loop = { text: '', calls: [{ id: 'a', name: 'compare_homes', args: {} }] };
  const { start } = scripted(Array(10).fill(loop));
  await assert.rejects(askAgent(settings, 'q', env, 'here', undefined, start), /too many steps/);
});

test('the prompt says where the visitor is and what price applies', () => {
  const place = describePlace({ page: 'appliances', home: 2, appliance: 'washing-machine' });
  assert.equal(place, "The visitor is looking at home 2's washing machine.");
  const p = systemPrompt(place, 28.5);
  assert.match(p, /washing machine/);
  assert.match(p, /28.5p per kWh/);
  assert.match(p, /same at every hour/); // so it never claims a later start saves money
  assert.equal(describePlace({ page: 'report', home: 9, period: 'month', start: '2014-01-01' }), 'The visitor is looking at home 9, the month starting 2014-01-01.');
  assert.match(describePlace({ page: 'overview', home: 19 }), /overview of home 19/);
});
