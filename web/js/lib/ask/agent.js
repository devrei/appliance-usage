// @ts-check
// The agent loop: ask the model, run the tools it calls, hand back the results, repeat until it
// answers in words (or runs out of rounds).

import { startConversation } from './providers.js';
import { runTool, TOOLS } from './tools.js';

const MAX_ROUNDS = 6;

/** Where the visitor is, in words, from the page and its address (?home=2&appliance=kettle…). */
export function describePlace({ page, home, appliance, date, period, start }) {
  if (!home) return 'The visitor has not picked a home yet.';
  if (page === 'appliances') return appliance ? `The visitor is looking at home ${home}'s ${appliance.replace(/-/g, ' ')}.` : `The visitor is looking at home ${home}'s appliances, ranked by yearly cost.`;
  if (page === 'replay') return `The visitor is replaying home ${home}${date ? ` on ${date}` : ''}.`;
  if (page === 'overview') return `The visitor is looking at an overview of home ${home}: its average day, yearly cost, rank among 20 homes, and its biggest costs.`;
  if (page === 'report') return `The visitor is looking at home ${home}${start ? `, the ${period === 'month' ? 'month' : 'week'} starting ${start}` : ''}.`;
  return `The visitor is looking at home ${home}.`;
}

export function systemPrompt(place, price) {
  return [
    'You answer a homeowner\'s questions about electricity use in real UK homes, using tools over the REFIT recordings',
    '(power read every 8 seconds, 2013-2015). Three homes (2, 19 and 9) have full detail; comparisons use up to 20 homes.',
    place,
    'Rules:',
    '- Get every number from a tool. Never answer from memory or estimate; if the tools cannot answer, say so plainly.',
    '- When the question says "this", "here" or "my", it means what the visitor is looking at, above.',
    `- Money is in pounds at the visitor's price of ${price}p per kWh, leaving out the standing charge. Say so when you give a cost.`,
    '- That price is the same at every hour, so moving a use to another time does not change its cost here or the energy it uses.',
    '  Peak time (16:00-19:00) matters because the grid is busiest then; it would only save money on a tariff that charges more at peak, which these pages do not model.',
    '- The recordings are from 2013-2015; say "used", not "uses", for what happened then.',
    '- Answer in 2 to 4 short, plain sentences. No tables, lists or markdown.',
  ].join('\n');
}

/**
 * Answers one question. settings: { provider, key, model }; env: the tools' env; place: describePlace(...)
 * output; onStep(step) is called after each tool runs. Returns { answer, steps }.
 * @param {(step: { tool: string, args: object, ok: boolean, result: string }) => void} [onStep]
 */
export async function askAgent(settings, question, env, place, onStep = () => {}, start = startConversation) {
  const convo = start(settings, systemPrompt(place, env.price), question, TOOLS);
  const steps = [];
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const turn = await convo.next();
    if (!turn.calls.length) return { answer: turn.text.trim(), steps };
    const results = [];
    for (const call of turn.calls) {
      const outcome = await runTool(call.name, call.args, env);
      const content = JSON.stringify(outcome.result);
      const step = { tool: call.name, args: call.args, ok: outcome.ok, result: content };
      steps.push(step);
      onStep(step);
      results.push({ id: call.id, ok: outcome.ok, content });
    }
    convo.addResults(results);
  }
  throw new Error('the assistant used too many steps without answering');
}
