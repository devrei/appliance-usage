import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startConversation } from '../../web/js/lib/ask/providers.js';

const tools = [];
const valid = { provider: 'openai', key: 'key', model: 'model' };

test('provider inputs have runtime length limits', () => {
  assert.throws(() => startConversation(valid, '', 'q'.repeat(601), tools), /600/);
  assert.throws(() => startConversation({ ...valid, key: 'k'.repeat(257) }, '', 'Question?', tools), /256/);
  assert.throws(() => startConversation({ ...valid, model: 'm'.repeat(129) }, '', 'Question?', tools), /128/);
  assert.doesNotThrow(() => startConversation(valid, '', 'Question?', tools));
});
