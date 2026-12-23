/* How the page is laid out just now: what the style sheet has decided. */
import { byId } from './dom.js';

/** On a phone, held either way: what is beside the tree stands under it, and a sheet covers that. */
const small = matchMedia('(max-width:859px),(max-height:500px)');
export const isSmall = () => small.matches;
/** Calls `tell()` when that has changed: the phone was turned, or the window got another size. */
export const watchSmall = tell => small.addEventListener('change', tell);

/** Whether what is beside the tree scrolls by itself, or the whole page does. */
export const sideScrolls = () => getComputedStyle(byId('side')).overflowY === 'auto';
/** What scrolls when somebody scrolls beside the tree. */
export const scroller = () => (sideScrolls() ? byId('side') : document.scrollingElement);
