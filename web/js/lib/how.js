// @ts-check
// Links from a figure to the part of "How the numbers are worked out" that explains it.
// Sections are the page's ## headings as ids (see docs/visitors/how-the-numbers-work.md).

import { h } from './dom.js';

export const HOW_PAGE = 'how-the-numbers-work.html';

/** A small "How is this worked out?" link to one section, to sit at the end of a note. */
export const howLink = section => h('a', { class: 'how', href: `${HOW_PAGE}#${section}` }, 'How is this worked out?');
