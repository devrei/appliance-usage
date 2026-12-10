// Appliance Usage, design system page: live component examples with real data, the page's spacing
// measured from the real classes, and the token scales read from css/tokens.css.

import { $, h } from '../lib/dom.js';
import { showTip, hideTip } from '../lib/tooltip.js';
import { energyWh, pounds } from '../lib/format.js';
import { photo } from '../lib/photos.js';
import { cost } from '../lib/price.js';
import { dayClock } from '../lib/clock.js';
import '../components/site-header.js';
import '../components/site-footer.js';

const json = f => fetch(`data/${f}`).then(r => r.json());
const slug = name => name.toLowerCase().replace(/[^a-z0-9]+/g, '-');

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

const live = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const capital = s => s[0].toUpperCase() + s.slice(1);

/** Colour groups as swatch cards: the light value on the left half, the dark one on the right. */
function renderColours({ groups, dark }) {
  const colourGroups = [...groups].filter(([, ts]) => ts.some(t => dark.has(t.name)));
  $('colours').replaceChildren(...colourGroups.map(([title, tokens]) => h('div', { class: 'swatch-group' },
    h('h3', {}, title.startsWith('colour') ? 'Surfaces, text and data' : capital(title)),
    h('ul', { class: 'swatches' }, ...tokens.map(t => h('li', {},
      h('span', { class: 'swatch', 'aria-hidden': 'true' },
        h('i', { style: `background:${t.value}` }), h('i', { style: `background:${dark.get(t.name) ?? t.value}` })),
      h('code', {}, t.name),
      h('small', {}, `${t.value} · ${dark.get(t.name) ?? t.value}`),
      t.note ? h('small', { class: 'note' }, t.note) : null))))));
}

/** One row of a ladder: a sample drawn with the token, its name, value and note. */
const rung = (t, sampleEl) => h('li', {},
  h('div', { class: 'rung-sample' }, sampleEl),
  h('div', { class: 'rung-name' }, h('code', {}, t.name),
    h('small', {}, t.value === live(t.name) ? t.value : `${t.value} → ${live(t.name)} here`),
    t.note ? h('small', { class: 'note' }, t.note) : null));

function renderScales({ groups }) {
  const all = [...groups.values()].flat();
  const sizes = all.filter(t => t.name.startsWith('--text-')).reverse();
  $('type-scale').replaceChildren(h('ol', {}, ...sizes.map(t =>
    rung(t, h('span', { class: 'type-sample', style: `font-size:var(${t.name})` }, '£167 a year')))));
  const space = all.filter(t => t.name.startsWith('--space-') || t.name === '--gutter');
  $('space-scale').replaceChildren(h('ol', {}, ...space.map(t =>
    rung(t, h('span', { class: 'space-bar', style: `width:var(${t.name})` })))));
  const shapes = all.filter(t => /^--(radius|shadow|tap|focus-ring)/.test(t.name));
  $('shapes').replaceChildren(...shapes.map(t => {
    const v = `var(${t.name})`;
    const style = t.name.startsWith('--radius') ? `border-radius:${v}` : t.name.startsWith('--shadow') ? `box-shadow:${v}`
      : t.name === '--tap' ? `width:${v};height:${v}` : `outline:${v};outline-offset:2px`;
    return h('figure', { class: 'shape' }, h('span', { class: 'shape-box', style }),
      h('figcaption', {}, h('code', {}, t.name), h('small', {}, live(t.name) || t.value), t.note ? h('small', { class: 'note' }, t.note) : null));
  }));
}

// ---------- page anatomy, measured ----------

/** The real gaps in the mini page, measured at this width, listed and drawn as numbered marks. */
function measureAnatomy() {
  const page = $('anatomy-page');
  const [p1, p2] = page.querySelectorAll('.panel');
  const box = el => el.getBoundingClientRect();
  const title = p1.querySelector('.panel-title'), hint = p1.querySelector('.hint'), content = p1.querySelector('.anatomy-content');
  const r = Math.round;
  const gaps = [
    { what: 'Panel padding', css: '.panel', from: box(p1).top + p1.clientTop, to: box(title).top },
    { what: 'Title to hint', css: '.panel .hint', from: box(title).bottom, to: box(hint).top },
    { what: 'Hint to content', css: '.panel .hint + *', from: box(hint).bottom, to: box(content).top },
    { what: 'Between sections', css: '.stack', from: box(p1).bottom, to: box(p2).top },
  ];
  const top = box(page).top;
  page.querySelectorAll('.gap-mark').forEach(m => m.remove());
  gaps.forEach((g, i) => page.append(h('span', { class: 'gap-mark', style: `top:${g.from - top}px;height:${Math.max(2, g.to - g.from)}px` }, h('b', {}, String(i + 1)))));
  $('anatomy-notes').replaceChildren(...gaps.map(g => h('li', {}, h('b', {}, `${r(g.to - g.from)}px`), ` ${g.what} `, h('code', {}, g.css))));
}

// ---------- live examples with real data ----------

async function realExamples() {
  const [apps, kinds] = await Promise.all([json('appliances_2.json'), json('appliance_types.json')]);
  const list = [...apps.appliances].sort((x, y) => y.kwh_day - x.kwh_day);
  const kettle = list.find(a => a.name === 'Kettle');
  $('spec-chips').replaceChildren(...list.slice(0, 5).map(a =>
    h('a', { class: 'app-chip', href: `appliances.html?home=2&appliance=${slug(a.name)}`, ...(a === kettle ? { 'aria-current': 'page' } : {}) }, photo(a.name, 28), a.name)));
  $('spec-photos').replaceChildren(...[96, 48, 28].map(s => h('span', { class: `photo-size s${s}` }, photo('Kettle', s), h('small', {}, `${s}px`))));
  $('spec-clock').replaceChildren(dayClock(kettle, pounds(cost(kettle.kwh_day * 365))));
  const rows = kinds.kinds[kettle.kind], mine = rows.find(r => r.home === 2 && r.name === kettle.name);
  const lo = Math.min(...rows.map(r => r.kwh_day)), hi = Math.max(...rows.map(r => r.kwh_day));
  const pos = v => (v - lo) / (hi - lo) * 100, perDay = x => energyWh(x * 1000);
  $('spec-spectrum').replaceChildren(
    h('p', { class: 'spectrum-label' }, `Among ${rows.length} homes with a kettle`),
    h('div', { class: 'spectrum-line' },
      ...rows.filter(r => r !== mine).map(r => h('i', { style: `left:${pos(r.kwh_day)}%`, title: `Home ${r.home}: ${perDay(r.kwh_day)} a day` })),
      h('b', { style: `left:${pos(mine.kwh_day)}%` })),
    h('p', { class: 'spectrum-ends' }, h('span', {}, `uses least · ${perDay(lo)} a day`), h('span', {}, `uses most · ${perDay(hi)} a day`)));
}

function wireExamples() {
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
  for (const a of document.querySelectorAll('.specimen nav:not(.app-chips) a, .insights a, .stage > a.button')) a.addEventListener('click', e => {
    e.preventDefault();
    if (!a.closest('nav')) return;
    for (const x of a.parentElement.querySelectorAll('a')) x.removeAttribute('aria-current');
    a.setAttribute('aria-current', 'page');
  });
  const t = $('demo-toggle');
  t.addEventListener('click', () => t.setAttribute('aria-pressed', String(t.getAttribute('aria-pressed') !== 'true')));
  const tip = $('demo-tip');
  const show = e => showTip(e, '<b>18:00–19:00</b> · 943 W per home<br><span class="tip-muted">The tooltip every chart shares</span>');
  tip.addEventListener('mousemove', show);
  tip.addEventListener('click', show);
  tip.addEventListener('mouseleave', hideTip);
}

// ---------- contents and breakpoint marker ----------

/** Marks the contents link for the section in view. */
function trackContents() {
  const links = new Map([...document.querySelectorAll('.ds-nav a')].map(a => [a.hash.slice(1), a]));
  const seen = new IntersectionObserver(entries => {
    for (const e of entries) if (e.isIntersecting) {
      for (const a of links.values()) a.removeAttribute('aria-current');
      const a = links.get(e.target.id);
      a?.setAttribute('aria-current', 'true');
      a?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }, { rootMargin: '-20% 0px -70% 0px' });
  for (const id of links.keys()) seen.observe($(id));
}

/** The "you are here" marker on the breakpoint ruler: 0–1400px across the track. */
function placeMarker() {
  const w = window.innerWidth, max = 1400;
  $('ruler-here').style.left = `${Math.min(w, max) / max * 100}%`;
  $('ruler-here').classList.toggle('end', w > max * 0.85);
  $('ruler-here').textContent = `this window · ${w}px`;
}

async function main() {
  wireExamples();
  trackContents();
  placeMarker();
  measureAnatomy();
  let frame;
  addEventListener('resize', () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => { placeMarker(); measureAnatomy(); }); });
  realExamples().catch(err => console.error(err));
  const tokens = parseTokens(await (await fetch('css/tokens.css')).text());
  renderColours(tokens);
  renderScales(tokens);
}

main().catch(err => { $('colours').replaceChildren(h('p', { class: 'hint' }, `Could not read the tokens: ${err.message}`)); });
