// @ts-check
// <app-footer>: the compact footer inside the app. The data credit, the page's own note, how the
// numbers are worked out, and a way back out.
//
//   <app-footer>The evening peak, 16:00–19:00, is the "red band"…</app-footer>

import { h } from '../lib/dom.js';
import { credit, takeChildren } from './parts.js';

class AppFooter extends HTMLElement {
  connectedCallback() {
    if (this.drawn) return;
    this.drawn = true;
    const note = takeChildren(this);
    this.replaceChildren(h('footer', { class: 'app-footer' },
      h('p', {}, credit(), ' ', ...note),
      h('nav', { 'aria-label': 'Project' },
        h('a', { href: 'how-the-numbers-work.html' }, 'How the numbers work'),
        h('a', { href: 'index.html' }, 'About this project'))));
  }
}

customElements.define('app-footer', AppFooter);
