// Appliance Usage, design system page: token tables read from css/tokens.css, and live component specimens.

import { $, h } from '../lib/dom.js';
import { showTip, hideTip } from '../lib/tooltip.js';
import '../components/site-header.js';
import '../components/site-footer.js';

// ---------- tokens, read from the stylesheet itself ----------

/**
 * Every "--name: value; /* note *\/" line in tokens.css, grouped by the one-line comment above it.
 * Values inside the dark-mode block are kept as each colour's dark value.
 */
function parseTokens(css) {
  const groups = new Map(), dark = new Map();
  let group = 'other', inDark = false;
  for (const line of css.split('\n')) {
    if (line.includes('prefers-color-scheme: dark')) inDark = true;
    const heading = /^\s*\/\*\s*([^*]+?)\s*\*\/\s*$/.exec(line);
    if (heading && !inDark) { group = heading[1]; continue; }
    const t = /^\s*(--[\w-]+):\s*([^;]+);\s*(?:\/\*\s*(.*?)\s*\*\/)?/.exec(line);
    if (!t) continue;
    if (inDark) { dark.set(t[1], t[2]); continue; }
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push({ name: t[1], value: t[2], note: t[3] ?? '' });
  }
  return { groups, dark };
}

// How to show one token: a sample drawn with the token itself.
function sample(name) {
  const v = `var(${name})`;
  if (name.startsWith('--text-')) return h('span', { class: 'tk-text', style: `font-size:${v}` }, '2.95 kW');
  if (name === '--font') return h('span', { style: `font-family:${v}` }, 'System UI');
  if (name.startsWith('--leading')) return h('span', { class: 'tk-lines', style: `line-height:${v}` }, 'Two lines of text', h('br'), 'at this leading');
  if (name.startsWith('--weight')) return h('span', { style: `font-weight:${v}` }, 'Strong');
  if (name.startsWith('--space-') || name === '--gutter') return h('span', { class: 'tk-bar', style: `width:${v}` });
  if (name === '--content-max') return h('span', { class: 'hint' }, 'landing and footer width');
  if (name.startsWith('--radius')) return h('span', { class: 'tk-box', style: `border-radius:${v}` });
  if (name.startsWith('--shadow')) return h('span', { class: 'tk-box', style: `box-shadow:${v}` });
  if (name === '--tap') return h('span', { class: 'tk-box', style: `width:${v};height:${v}` });
  if (name === '--focus-ring') return h('span', { class: 'tk-box', style: `outline:${v};outline-offset:2px` });
  return h('span', { class: 'tk-swatch', style: `background:${v}` });
}

function renderTokens({ groups, dark }) {
  const root = getComputedStyle(document.documentElement);
  $('tokens').replaceChildren(...[...groups].map(([title, tokens]) => {
    const colour = tokens.some(t => dark.has(t.name));
    return h('div', { class: 'tk-group' },
      h('h3', {}, title[0].toUpperCase() + title.slice(1)),
      h('div', { class: 'tk-list' }, ...tokens.map(t => h('div', { class: 'tk-row' },
        h('div', { class: 'tk-sample' }, sample(t.name)),
        h('div', {},
          h('code', {}, t.name),
          h('small', {}, colour ? `light ${t.value} · dark ${dark.get(t.name) ?? t.value}` : t.value === root.getPropertyValue(t.name).trim() ? t.value : `${t.value} → ${root.getPropertyValue(t.name).trim()} here`),
          t.note ? h('small', { class: 'tk-note' }, t.note) : null)))));
  }));
}

// ---------- specimens ----------

function wireSpecimens() {
  for (const row of document.querySelectorAll('.demo-radio')) {
    for (const b of row.children) b.addEventListener('click', () => {
      for (const x of row.children) x.setAttribute('aria-checked', String(x === b));
    });
  }
  for (const sw of document.querySelectorAll('.specimen .view-switch')) {
    for (const b of sw.children) b.addEventListener('click', () => {
      for (const x of sw.children) x.setAttribute('aria-selected', String(x === b));
    });
  }
  for (const a of document.querySelectorAll('.specimen nav a')) a.addEventListener('click', e => {
    e.preventDefault();
    for (const x of a.parentElement.querySelectorAll('a')) x.toggleAttribute('aria-current', x === a);
    if (a.hasAttribute('aria-current')) a.setAttribute('aria-current', 'page');
  });
  const t = $('demo-toggle');
  t.addEventListener('click', () => t.setAttribute('aria-pressed', String(t.getAttribute('aria-pressed') !== 'true')));
  const tip = $('demo-tip');
  const show = e => showTip(e, '<b>18:00–19:00</b> · 943 W per home<br><span class="tip-muted">The tooltip every chart shares</span>');
  tip.addEventListener('mousemove', show);
  tip.addEventListener('click', show);
  tip.addEventListener('mouseleave', hideTip);
}

async function main() {
  wireSpecimens();
  const css = await (await fetch('css/tokens.css')).text();
  renderTokens(parseTokens(css));
}

main().catch(err => { $('tokens').replaceChildren(h('p', { class: 'hint' }, `Could not read the tokens: ${err.message}`)); });
