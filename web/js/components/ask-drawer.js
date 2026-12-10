// <ask-drawer>: "Ask about this home", a question box answered by the visitor's own AI (their key,
// or Ollama on their own computer). A button that opens a side drawer (a sheet from the bottom on
// phones). Nothing is sent anywhere until the visitor connects an AI and asks.
//
//   <ask-drawer page="appliances"></ask-drawer>   (app-header adds it on the homeowner pages)

import { h } from '../lib/dom.js';
import { price } from '../lib/price.js';
import { PROVIDERS } from '../lib/ask/providers.js';
import { askAgent, describePlace } from '../lib/ask/agent.js';

const STORE = 'appliance-usage.ask';

// The settings live in this tab only, unless the visitor ticks "remember".
function loadSettings() {
  try {
    const s = JSON.parse(localStorage.getItem(STORE) ?? 'null');
    if (s && PROVIDERS[s.provider]) return { ...s, remember: true };
  } catch { /* storage blocked or unreadable */ }
  return { provider: 'anthropic', key: '', model: PROVIDERS.anthropic.model, remember: false };
}

function saveSettings(s) {
  try {
    if (s.remember) localStorage.setItem(STORE, JSON.stringify({ provider: s.provider, key: s.key, model: s.model }));
    else localStorage.removeItem(STORE);
  } catch { /* storage blocked: the settings still last until the tab closes */ }
}

// The data files, fetched once each.
const files = new Map();
const load = f => {
  if (!files.has(f)) files.set(f, fetch(`data/${f}`).then(r => { if (!r.ok) throw new Error(`${f}: ${r.status}`); return r.json(); }));
  return files.get(f);
};

/** What the visitor is looking at, from the page and its address. */
function place(page) {
  const q = new URLSearchParams(location.search);
  const home = +q.get('home') || null;
  return { page, home, appliance: q.get('appliance'), date: q.get('day'), period: q.get('period') ?? 'week', start: q.get('start') };
}

/** Questions to start from, fitting the page. */
function suggestions(p) {
  const thing = p.appliance?.replace(/-/g, ' ');
  if (p.page === 'appliances' && thing) return [`Could the ${thing} run at a cheaper time?`, `Does this ${thing} use more than in other homes?`, 'What does one use cost?'];
  if (p.page === 'appliances') return ['Which appliance costs the most, and when does it run?', 'What do appliances left on standby cost here?', 'How would these costs change at 25p per kWh?'];
  if (p.page === 'replay') return ['What used the most energy on this day?', 'When was each appliance used?', "How does this day compare with the home's usual day?"];
  if (p.page === 'overview') return ['Where could this home save the most?', 'Why did this home use more in winter?', 'How does this home compare with the others?'];
  if (p.page === 'report') return ['Which day in this period used the most, and on what?', 'How did this period compare with the one before?', 'Which appliance changed the most?'];
  return [];
}

/** A failed request in words a visitor can act on. */
function explain(err, s) {
  const msg = String(err?.message ?? err);
  if (s.provider === 'ollama' && /fetch|network|load failed/i.test(msg)) return `Could not reach Ollama at ${PROVIDERS.ollama.baseUrl}. Is it running on this computer, with the model "${s.model}" pulled?`;
  if (/^401|^403/.test(msg)) return `${PROVIDERS[s.provider].name} turned the key down (${msg}). Check the key in the settings.`;
  if (/fetch|network|load failed/i.test(msg)) return `Could not reach ${PROVIDERS[s.provider].name}. Check your connection, or try another provider.`;
  return `Something went wrong: ${msg}`;
}

const describeArgs = args => Object.entries(args ?? {}).map(([k, v]) => `${k} ${v}`).join(', ');

class AskDrawer extends HTMLElement {
  connectedCallback() {
    if (this.drawn) return;
    this.drawn = true;
    this.page = this.getAttribute('page');
    this.settings = loadSettings();
    this.busy = false;

    const open = h('button', { type: 'button', class: 'ask-open', 'aria-haspopup': 'dialog' }, h('span', { 'aria-hidden': 'true' }, '✦'), 'Ask about this home');
    this.dialog = h('dialog', { class: 'ask', 'aria-labelledby': 'ask-title' });
    open.addEventListener('click', () => this.open());
    this.dialog.addEventListener('click', e => { if (e.target === this.dialog) this.dialog.close(); }); // a click on the backdrop
    this.replaceChildren(open);
    document.body.append(this.dialog); // outside the page intro, so none of its styles reach the drawer
    this.draw();
  }

  open() {
    this.refreshSuggestions();
    this.dialog.showModal();
    (this.ready() ? this.dialog.querySelector('#ask-q') : this.dialog.querySelector('#ask-provider')).focus();
  }

  ready() {
    const s = this.settings;
    return s.model.trim() !== '' && (!PROVIDERS[s.provider].needsKey || s.key.trim() !== '');
  }

  draw() {
    const s = this.settings;
    const provider = h('select', { id: 'ask-provider' }, ...Object.entries(PROVIDERS).map(([id, p]) => {
      const o = h('option', { value: id }, p.name);
      o.selected = id === s.provider;
      return o;
    }));
    const key = h('input', { id: 'ask-key', type: 'password', autocomplete: 'off', spellcheck: 'false', placeholder: 'Paste your API key' });
    key.value = s.key;
    const model = h('input', { id: 'ask-model', type: 'text', autocomplete: 'off', spellcheck: 'false', placeholder: 'Model name' });
    model.value = s.model;
    const remember = h('input', { id: 'ask-remember', type: 'checkbox' });
    remember.checked = s.remember;
    const keyRow = h('label', { class: 'ask-field' }, 'API key', key);
    const privacy = h('p', { class: 'ask-privacy' });

    const sync = () => {
      const p = PROVIDERS[s.provider];
      keyRow.hidden = !p.needsKey;
      privacy.textContent = p.needsKey
        ? `Your question and the figures the tools look up go to ${p.name}, using your key and billed to you. The key goes only there, and is kept in this tab unless you tick "remember".`
        : 'Start Ollama on this computer first. Your question and the figures stay on this computer.';
      this.settingsBox.open = !this.ready();
      this.status();
    };
    provider.addEventListener('change', () => { s.provider = provider.value; s.model = model.value = PROVIDERS[s.provider].model; s.key = key.value = ''; saveSettings(s); sync(); });
    key.addEventListener('input', () => { s.key = key.value.trim(); saveSettings(s); this.status(); });
    model.addEventListener('input', () => { s.model = model.value.trim(); saveSettings(s); this.status(); });
    remember.addEventListener('change', () => { s.remember = remember.checked; saveSettings(s); });

    this.settingsBox = h('details', { class: 'ask-settings' },
      h('summary', {}, 'Your AI ', h('span', { id: 'ask-status' })),
      h('label', { class: 'ask-field' }, 'Provider', provider),
      keyRow,
      h('label', { class: 'ask-field' }, 'Model', model),
      h('label', { class: 'ask-check' }, remember, 'Remember on this device'),
      privacy);

    const q = h('textarea', { id: 'ask-q', rows: 2, placeholder: 'Ask about this home…', 'aria-label': 'Your question' });
    q.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); this.ask(q.value); } });
    this.askButton = h('button', { type: 'submit', class: 'button' }, 'Ask');
    const form = h('form', { class: 'ask-form' }, q, this.askButton);
    form.addEventListener('submit', e => { e.preventDefault(); this.ask(q.value); });

    this.chips = h('div', { class: 'ask-suggest' });
    this.log = h('ol', { class: 'ask-log', 'aria-live': 'polite' });

    this.dialog.replaceChildren(
      h('div', { class: 'ask-head' },
        h('h2', { id: 'ask-title' }, 'Ask about this home'),
        h('button', { type: 'button', class: 'ask-close', 'aria-label': 'Close', onclick: () => this.dialog.close() }, '×')),
      h('p', { class: 'ask-intro' }, 'Answered by an AI you connect: your own key, or Ollama on this computer. It looks up the same recordings as these pages, and every lookup is shown under its answer.'),
      this.settingsBox, this.chips, this.log, form);
    sync();
  }

  status() {
    const el = this.dialog.querySelector('#ask-status');
    if (el) el.textContent = this.ready() ? `· ${PROVIDERS[this.settings.provider].name}, ${this.settings.model}` : '· not connected';
    if (this.askButton) this.askButton.disabled = this.busy;
  }

  refreshSuggestions() {
    this.chips.replaceChildren(...suggestions(place(this.page)).map(text =>
      h('button', { type: 'button', onclick: () => this.ask(text) }, text)));
  }

  async ask(text) {
    const question = text.trim();
    if (!question || this.busy) return;
    if (!this.ready()) {
      this.settingsBox.open = true;
      this.dialog.querySelector(PROVIDERS[this.settings.provider].needsKey && !this.settings.key ? '#ask-key' : '#ask-model').focus();
      return;
    }
    this.busy = true;
    this.settingsBox.open = false;
    this.status();
    this.dialog.querySelector('#ask-q').value = '';

    const steps = h('ul', { class: 'ask-steps' });
    const answer = h('p', { class: 'ask-answer pending' }, 'Looking it up…');
    const shown = h('details', { class: 'ask-shown' }, h('summary', {}, 'What it looked up'), steps);
    shown.hidden = true;
    const entry = h('li', {}, h('p', { class: 'ask-question' }, question), answer, shown);
    this.log.append(entry);
    entry.scrollIntoView({ block: 'nearest' });

    const env = { load, price: price() };
    try {
      const out = await askAgent(this.settings, question, env, describePlace(place(this.page)), step => {
        shown.hidden = false;
        steps.append(h('li', { class: step.ok ? '' : 'refused' },
          h('b', {}, step.tool.replace(/_/g, ' ')), step.args && Object.keys(step.args).length ? ` (${describeArgs(step.args)})` : '',
          step.ok ? '' : ` — turned down: ${JSON.parse(step.result)}`));
        shown.querySelector('summary').textContent = `What it looked up (${steps.children.length})`;
      });
      answer.textContent = out.answer || 'The AI gave no answer in words. Try asking again, or more simply.';
    } catch (err) {
      answer.textContent = explain(err, this.settings);
      answer.classList.add('error');
    } finally {
      answer.classList.remove('pending');
      this.busy = false;
      this.status();
      this.dialog.scrollTop = this.dialog.scrollHeight; // the answer and its lookups, above the question box
    }
  }
}

customElements.define('ask-drawer', AskDrawer);
