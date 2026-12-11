// @ts-check
// <app-header>: the header inside the app. A bar with the brand and the "View as" switch,
// tabs for the view's pages when it has more than one, then the page's title and its own intro
// (and, on the homeowner pages, the "Ask about this home" button).
//
//   <app-header page="report"><p>A real home's weeks and months…</p></app-header>

import { h } from '../lib/dom.js';
import { VIEWS, viewOf, pageOf, brand, takeChildren } from './parts.js';
import './ask-drawer.js';

class AppHeader extends HTMLElement {
  connectedCallback() {
    if (this.drawn) return;
    this.drawn = true;
    const page = this.getAttribute('page');
    const view = viewOf(page), here = pageOf(page);
    if (!view || !here) throw new Error(`app-header: no page called "${page}"`);
    const current = on => (on ? { 'aria-current': 'page' } : {});
    const intro = takeChildren(this);

    const parts = [
      h('header', { class: 'app-bar' },
        brand(),
        h('nav', { class: 'role-switch', 'aria-label': 'View as' },
          h('span', {}, 'View as'),
          ...VIEWS.map(v => h('a', { href: v.pages[0].href, ...current(v === view) }, v.label)))),
      view.pages.length > 1
        ? h('nav', { class: 'app-tabs', 'aria-label': `${view.label} pages` },
            ...view.pages.map(p => h('a', { href: p.href, ...current(p === here) }, p.label)))
        : null,
      h('div', { class: 'page-intro' }, h('h1', {}, here.label), ...intro,
        // The homeowner pages can be asked about, with the visitor's own AI.
        view.key === 'homeowner' ? h('ask-drawer', { page }) : null),
    ];
    this.replaceChildren(...parts.filter(Boolean)); // replaceChildren would print a null as text
    this.classList.toggle('has-tabs', view.pages.length > 1);
  }
}

customElements.define('app-header', AppHeader);
