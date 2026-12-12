// @ts-check
// Talking to the visitor's chosen AI, straight from the browser with the visitor's own key (or a model
// running on their own computer). Nothing here runs until the visitor asks a question. Two wire formats
// cover every provider offered: Anthropic's Messages API, and the OpenAI-style chat API (OpenAI,
// OpenRouter, and Ollama).

export const PROVIDERS = {
  anthropic: { name: 'Anthropic (Claude)', baseUrl: 'https://api.anthropic.com/v1', model: 'claude-haiku-5-5', needsKey: true },
  openai: { name: 'OpenAI', baseUrl: 'https://api.openai.com/v1', model: '', needsKey: true },
  openrouter: { name: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', model: '', needsKey: true },
  ollama: { name: 'Ollama (on this computer)', baseUrl: 'http://localhost:11434/v1', model: 'gpt-oss:20b', needsKey: false },
};

export const MAX_QUESTION_LENGTH = 600;
export const MAX_KEY_LENGTH = 256;
export const MAX_MODEL_LENGTH = 128;
const MAX_TOKENS = 1024;

async function post(url, headers, body) {
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`${res.status} ${data?.error?.message ?? res.statusText}`);
  return data;
}

/** Anthropic's Messages API. */
function anthropic(s, system, question, tools) {
  const messages = [{ role: 'user', content: question }];
  return {
    async next() {
      const data = await post(`${PROVIDERS.anthropic.baseUrl}/messages`, {
        'x-api-key': s.key,
        'anthropic-version': '2023-06-01',
        // Anthropic asks browser callers to opt in: the key is the visitor's own.
        'anthropic-dangerous-direct-browser-access': 'true',
      }, {
        model: s.model, max_tokens: MAX_TOKENS, system, messages,
        tools: tools.map(t => ({ name: t.name, description: t.description, input_schema: t.parameters })),
      });
      messages.push({ role: 'assistant', content: data.content });
      return {
        text: data.content.filter(b => b.type === 'text').map(b => b.text).join('\n'),
        calls: data.content.filter(b => b.type === 'tool_use').map(b => ({ id: b.id, name: b.name, args: b.input ?? {} })),
      };
    },
    addResults(results) {
      messages.push({ role: 'user', content: results.map(r => ({ type: 'tool_result', tool_use_id: r.id, content: r.content, is_error: !r.ok })) });
    },
  };
}

/** The OpenAI-style chat API: OpenAI, OpenRouter and Ollama. */
function openaiStyle(s, system, question, tools) {
  const p = PROVIDERS[s.provider];
  const messages = [{ role: 'system', content: system }, { role: 'user', content: question }];
  return {
    async next() {
      const data = await post(`${p.baseUrl}/chat/completions`, s.key ? { authorization: `Bearer ${s.key}` } : {}, {
        model: s.model, messages,
        tools: tools.map(t => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.parameters } })),
      });
      const msg = data.choices[0].message;
      messages.push({ role: 'assistant', content: msg.content ?? null, tool_calls: msg.tool_calls });
      return {
        text: msg.content ?? '',
        calls: (msg.tool_calls ?? []).map(c => {
          let args;
          try { args = JSON.parse(c.function.arguments || '{}'); } catch { args = { __unparsable: c.function.arguments }; }
          return { id: c.id, name: c.function.name, args };
        }),
      };
    },
    addResults(results) {
      for (const r of results) messages.push({ role: 'tool', tool_call_id: r.id, content: r.ok ? r.content : `Error: ${r.content}` });
    },
  };
}

/**
 * One conversation with a provider: next() asks for the model's next turn ({ text, calls }),
 * addResults() hands back what the tools returned. Hides the two wire formats from the agent loop.
 * settings: { provider, key, model }.
 */
export function startConversation(settings, system, question, tools) {
  const provider = PROVIDERS[settings.provider];
  if (!provider) throw new Error('Choose a supported provider.');
  if (!question.trim()) throw new Error('Enter a question.');
  if (question.length > MAX_QUESTION_LENGTH) throw new Error(`Questions can be at most ${MAX_QUESTION_LENGTH} characters.`);
  if (!settings.model.trim()) throw new Error('Enter a model name.');
  if (settings.model.length > MAX_MODEL_LENGTH) throw new Error(`Model names can be at most ${MAX_MODEL_LENGTH} characters.`);
  if (provider.needsKey && !settings.key) throw new Error('Enter an API key.');
  if (settings.key.length > MAX_KEY_LENGTH) throw new Error(`API keys can be at most ${MAX_KEY_LENGTH} characters.`);
  if (/\s/u.test(settings.key)) throw new Error('API keys cannot contain whitespace.');
  return settings.provider === 'anthropic' ? anthropic(settings, system, question, tools) : openaiStyle(settings, system, question, tools);
}
