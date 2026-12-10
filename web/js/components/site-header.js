// <site-header>: the public header on the landing page. Brand, section links and the way into the app.
//
//   <site-header></site-header>

import { h } from '../lib/dom.js';
import { brand } from './parts.js';

class SiteHeader extends HTMLElement {
  connectedCallback() {
    if (this.drawn) return;
    this.drawn = true;
    this.replaceChildren(h('header', { class: 'site-header' },
      brand(),
      h('nav', { 'aria-label': 'On this page' },
        h('a', { href: '#views' }, 'The views'),
        h('a', { href: '#data' }, 'The data'),
        h('a', { href: '#built' }, 'How it is built'),
        h('a', { class: 'button', href: 'replay.html' }, 'Open the app'))));
  }
}

customElements.define('site-header', SiteHeader);
