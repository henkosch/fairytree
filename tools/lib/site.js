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

// ------------------------------------------------------------------------------- what others give (online.js)
/** A landing page as it is published: with the films that have an id. Of one without, only the picture is there. */
export function withVideos(html, { day, ids } = VIDEOS) {
  const [, language] = /<html lang="(\w+)">/.exec(html);
  const idOf = film => ids[film][language] ?? ids[film].en;
  const linked = html.replace(/\n *<a [^>]*data-video="(\w+)"[^]*?<\/a>/g, (link, film) => (
    idOf(film) ? link.replace('watch?v=', `watch?v=${idOf(film)}`) : ''));
  const hasFilms = Object.keys(ids).some(idOf);
  return withLine(linked, 'films', hasFilms).replace(/(<script type="application\/ld\+json">)([^]+?)(?=<\/script>)/, (all, tag, json) => {
    const { '@graph': things, ...context } = JSON.parse(json);
    const [program, ...films] = things;
    const told = films.map(film => ({ ...film, id: idOf(film['@id'].split('#')[1]) })).filter(({ id }) => id);
    const videos = told.map(({ id, ...film }) => ({ ...film, embedUrl: `${PLAYER}${id}`, uploadDate: day }));
    return `${tag}\n${JSON.stringify({ ...context, '@graph': [program, ...videos] }, null, 2)}\n`;
  });
}
const PLAYER = 'https://www.youtube-nocookie.com/embed/';

/** A page of the site with the counter of Cloudflare, which begins only at the site's own address: not at home, and not
 * where somebody publishes a copy. It counts pages opened (`spa: false`), and leaves the history of the browser alone. */
export function withCounter(html, token = COUNTER_TOKEN) {
  const counted = withLine(html, 'counted', Boolean(token));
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
/** The foot of a landing page says what is so, and only that. */
function withLine(html, what, isSo) {
  return html.replace(new RegExp(`\\n *<p data-if="${what}">[^]*?</p>`), line => (isSo ? line.replace(/ data-if="\w+"/, '') : ''));
}

/** What the site has at an address in place of the file in the repository. */
export function asPublished(place, text) {
  if (place === `${DEMO}/index.html`) return withCounter(text);
  return LANDING_PAGES.includes(place) ? withCounter(withVideos(text)) : text;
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
