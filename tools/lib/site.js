/* What the site on GitHub Pages is put together from: the landing page at the top, and the online demo, which is
 * the page itself without a server, in a folder of its own. */
import fs from 'node:fs';
import path from 'node:path';
import { PAGE, PAGE_FOLDERS } from '../../server/api/guard.js';
import { COUNTER_TOKEN, VIDEOS } from './online.js';

const ROOT = path.join(import.meta.dirname, '..', '..');
export const SITE = 'https://fairytree.app/';
/** Where the online demo is. All links to it say so, and a test compares them. */
export const DEMO = 'play';

const LANDING_PAGES = ['index.html', 'hu/index.html', 'de/index.html'];

/** [what of the repository, where it lies on the site], a later one over an earlier one. The demo has the same places
 * as in the server (server/api/guard.js). Whoever gets the page gets the licence, too. */
export const PLACES = [
  ['landing', ''],
  ['LICENSE', 'LICENSE'],
  ['frontend/vendor/fonts', 'fonts'],
  ['frontend/icons/icon.svg', 'icons/icon.svg'],
  ['frontend/icons/icon.png', 'icons/icon-96.png'],
  ['frontend/icons/touch-icon.png', 'apple-touch-icon.png'],
  ['LICENSE', `${DEMO}/LICENSE`],
  ...PAGE_FOLDERS.map(folder => [folder, `${DEMO}/${folder}`]),
  [PAGE.slice(1), `${DEMO}/index.html`],
];

// ------------------------------------------------------------------------------- the pages as they are published
const isOnDisk = file => fs.existsSync(path.join(ROOT, 'landing', file));
/** A landing page with the films that are there: a button for one in landing/films/, a link for one on YouTube
 * (online.js). Without either there is only the picture. */
export function withFilms(html, { day, ids } = VIDEOS, isThere = isOnDisk) {
  const [, language] = /<html lang="(\w+)">/.exec(html);
  const idOf = film => ids[film][language] ?? ids[film].en;
  /** Its file is the one the button of the page leads to. */
  const fileOf = film => new RegExp(`films/${film}\\.\\w+\\.mp4`).exec(html)[0];
  /** What search engines hear of a film. */
  const told = ({ '@id': address, ...film }) => {
    const name = address.split('#')[1];
    const file = fileOf(name), id = idOf(name);
    const places = { ...(isThere(file) && { contentUrl: SITE + file }), ...(id && { embedUrl: PLAYER + id }) };
    return day && Object.keys(places).length ? [{ '@id': address, ...film, ...places, uploadDate: day }] : [];
  };
  return html
    .replace(/\n *<a [^>]*data-film="(\w+)"[^]*?<\/a>/g, (link, film) => (isThere(fileOf(film)) ? link : ''))
    .replace(/\n *<p [^>]*data-youtube="(\w+)"[^]*?<\/p>/g, (line, film) => (
      idOf(film) ? line.replace('watch?v=', `watch?v=${idOf(film)}`) : ''))
    .replace(/(<script type="application\/ld\+json">)([^]+?)(?=<\/script>)/, (all, tag, json) => {
      const { '@graph': [program, ...films], ...context } = JSON.parse(json);
      return `${tag}\n${JSON.stringify({ ...context, '@graph': [program, ...films.flatMap(told)] }, null, 2)}\n`;
    });
}
const PLAYER = 'https://www.youtube-nocookie.com/embed/';

/** A page of the site with the counter of Cloudflare, which begins only at the site's own address: not at home, and not
 * where somebody publishes a copy. It counts pages opened (`spa: false`), and leaves the history of the browser alone. */
export function withCounter(html, token = COUNTER_TOKEN) {
  // The foot of a landing page says what is so, and only that.
  const counted = html.replace(/\n *<p data-if="counted">[^]*?<\/p>/, line => (token ? line.replace(' data-if="counted"', '') : ''));
  if (!token) return counted;
  const script = `<script>
if (location.hostname === '${new URL(SITE).hostname}') {
  const counter = document.createElement('script');
  counter.defer = true;
  counter.dataset.cfBeacon = '${JSON.stringify({ token, spa: false })}';
  counter.src = 'https://static.cloudflareinsights.com/beacon.min.js';
  document.head.append(counter);
}
</script>
`;
  return counted.replace('</body>', () => `${script}</body>`);
}
/** What the site has at an address in place of the file in the repository. */
export function asPublished(place, text) {
  if (place === `${DEMO}/index.html`) return withCounter(text);
  return LANDING_PAGES.includes(place) ? withCounter(withFilms(text)) : text;
}
export const CHANGED_PAGES = [...LANDING_PAGES, `${DEMO}/index.html`];

// ------------------------------------------------------------------------------- all together
/** Puts all of it into an empty folder. */
export function putTogether(folder) {
  for (const [from, to] of PLACES) fs.cpSync(path.join(ROOT, from), path.join(folder, to), { recursive: true });
  fs.rmSync(path.join(folder, DEMO, PAGE)); // it is at the top of the demo now
  for (const page of CHANGED_PAGES) {
    const file = path.join(folder, page);
    fs.writeFileSync(file, asPublished(page, fs.readFileSync(file, 'utf8')));
  }
}

/** The file of the repository behind an address of the site, counted from its top, or '' if there is none. */
export function fileAt(address) {
  const wanted = address === '' || address.endsWith('/') ? `${address}index.html` : address;
  const isBelow = place => place === '' || wanted === place || wanted.startsWith(`${place}/`);
  const files = PLACES.filter(([, to]) => isBelow(to)).map(([from, to]) => path.join(ROOT, from, wanted.slice(to.length)));
  return files.findLast(file => fs.existsSync(file) && fs.statSync(file).isFile()) ?? '';
}
