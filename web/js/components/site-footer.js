// @ts-check
// <site-footer>: the public footer on the landing page. What the project is, every page, and the full credit.
//
//   <site-footer></site-footer>

import { h } from '../lib/dom.js';
import { VIEWS, brand, credit } from './parts.js';

class SiteFooter extends HTMLElement {
  connectedCallback() {
    if (this.drawn) return;
    this.drawn = true;
    this.replaceChildren(h('footer', { class: 'site-footer' },
      h('div', {},
        brand(),
        h('p', {}, 'Real readings from 20 UK homes, 2013–2015. No accounts, no tracking, no outside calls unless you connect your own AI.')),
      ...VIEWS.map(v => h('nav', { 'aria-label': v.label },
        h('b', {}, v.label),
        ...v.pages.map(p => h('a', { href: p.href }, p.label)))),
      h('nav', { 'aria-label': 'Project' },
        h('b', {}, 'Project'),
        h('a', { href: 'index.html' }, 'About'),
        h('a', { href: 'how-the-numbers-work.html' }, 'How the numbers work'),
        h('a', { href: 'design.html' }, 'Design system')),
      h('p', { class: 'site-credit' }, credit(),
        ' Readings are shown as recorded. The homes are anonymous; no location beyond the Loughborough area is known.')));
  }
}

customElements.define('site-footer', SiteFooter);
