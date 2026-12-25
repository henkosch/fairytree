/* The landing page of fairytree.app: three static pages, one for each language, and the site they are put into. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { find } from '../effects/engine/catalogue/catalogue.js';
import { COUNTER_TOKEN, VIDEOS } from '../tools/lib/online.js';
import { DEMO, SITE, asPublished, fileAt, withCounter, withFilms } from '../tools/lib/site.js';

const ROOT = path.join(import.meta.dirname, '..');
const FOLDERS = { en: '', hu: 'hu/', de: 'de/' };
const PROJECT = 'https://github.com/henkosch/fairytree';
const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8');
const pages = Object.entries(FOLDERS).map(([language, folder]) => ({
  language,
  folder,
  address: SITE + folder,
  source: read(`landing/${folder}index.html`),
  text: asPublished(`${folder}index.html`, read(`landing/${folder}index.html`)),
}));
const matches = (text, pattern) => [...text.matchAll(pattern)].map(([, found]) => found);
const partsOf = text => matches(text.split('<body>')[1], /<(\/?[a-z][a-z0-9]*)/g);
/** Everything a page leads to or loads. */
const addressesIn = text => [
  ...matches(text, /\s(?:href|src|poster)="([^"]+)"/g),
  ...matches(text, /\ssrcset="([^"]+)"/g).flatMap(list => list.split(', ').map(one => one.split(' ')[0])),
];
const YOUTUBE = 'https://www.youtube.com/watch?v=';
/** What a page tells search engines: the program, and then its films. */
const toldIn = text => JSON.parse(/<script type="application\/ld\+json">([^]+?)<\/script>/.exec(text)[1])['@graph'];
const isThere = address => fileAt(new URL(address).pathname.slice(1)) !== '';

test('the three pages are built alike', () => {
  // German has one line more: its guides are in English.
  const [english, hungarian, german] = pages.map(page => partsOf(page.source.replace(/\n\s*<p class="hint">[^<]*<\/p>(?=\n {4}<\/div>\n {2}<\/section>)/, '')));
  assert.deepEqual(hungarian, english);
  assert.deepEqual(german, english);
});

test('every address on the landing page is a file of the site, or a page of the project', () => {
  for (const { address, text } of pages) {
    for (const link of addressesIn(text).filter(one => !one.startsWith('#'))) {
      const to = new URL(link, address);
      if (to.href.startsWith(YOUTUBE)) {
        assert.match(to.searchParams.get('v'), VIDEO_ID);
      } else if (to.href.startsWith(PROJECT)) {
        const file = decodeURIComponent(to.pathname.split('/blob/main/')[1] ?? 'README.md');
        assert.ok(fs.existsSync(path.join(ROOT, file)), link);
      } else {
        assert.ok(to.href.startsWith(SITE) && isThere(to.href), `${address}: ${link}`);
      }
      const show = new URLSearchParams(to.hash.slice(1)).get('show');
      if (show) assert.ok(find(show), link);
    }
  }
  const styles = read('landing/style.css');
  for (const file of matches(styles, /url\(([^)]+)\)/g)) assert.ok(fileAt(file), file);
});

test('the first page sends a reader on to their language, but not away from the one they chose', () => {
  const [, script] = /<script>([^]+?)<\/script>/.exec(read('landing/index.html'));
  const goes = (languages, getItem) => {
    let to = 'stays';
    const location = { search: '?a=1', hash: '#stories', replace: address => (to = address) };
    vm.runInNewContext(script, { navigator: { languages }, localStorage: { getItem }, location });
    return to;
  };
  const chose = language => () => language;
  assert.equal(goes(['hu-HU', 'hu', 'en'], chose(null)), 'hu/?a=1#stories');
  assert.equal(goes(['fr', 'de-AT', 'en'], chose(null)), 'de/?a=1#stories');
  assert.equal(goes(['en-US', 'hu'], chose(null)), 'stays');
  assert.equal(goes(['fr'], chose(null)), 'stays');
  assert.equal(goes(['hu'], chose('en')), 'stays');
  assert.equal(goes(['en'], chose('hu')), 'hu/?a=1#stories');
  assert.equal(goes(['hu'], () => {
    throw new Error('nothing is stored here');
  }), 'stays');
});

test('a search engine and a chat learn what they need, in the language of the page', () => {
  for (const { language, address, text } of pages) {
    const said = name => new RegExp(`<meta (?:name|property)="${name}" content="([^"]+)"`).exec(text)?.[1];
    assert.match(text, new RegExp(`<html lang="${language}">`));
    assert.match(text, new RegExp(`<link rel="canonical" href="${address}">`));
    assert.ok(said('description').length <= 170, `${language}: ${said('description').length} letters`);
    assert.equal(said('og:url'), address);
    assert.equal(said('og:image'), `${SITE}pictures/share.${language}.jpg`);
    assert.ok(isThere(said('og:image')));
    for (const other of pages) assert.ok(text.includes(`hreflang="${other.language}" href="${other.address}"`));
    assert.ok(text.includes(`hreflang="x-default" href="${SITE}"`));
    const [program, ...films] = toldIn(text);
    assert.equal(program['@type'], 'SoftwareApplication');
    for (const film of films) assert.ok(isThere(film.thumbnailUrl), film.name);
  }
  const listed = matches(read('landing/sitemap.xml'), /<loc>([^<]+)<\/loc>/g);
  assert.deepEqual(listed, [...pages.map(page => page.address), `${SITE}${DEMO}/`]);
  const { icons, start_url: start } = JSON.parse(read('landing/site.webmanifest'));
  for (const one of [...icons.map(icon => icon.src), start]) assert.ok(isThere(SITE + one), one);
});

// ------------------------------------------------------------------------- what others give
const VIDEO_ID = /^[\w-]{11}$/;
const TOKEN = '0123456789abcdef0123456789abcdef';
const SOME = { day: '2026-12-31', ids: { cloud: { en: '', hu: '' }, train: { en: 'englishFilm', hu: 'magyar_film' }, fairy: { en: '', hu: '' }, real: { en: '', hu: '' } } };
const NONE = { day: '', ids: { cloud: { en: '', hu: '' }, train: { en: '', hu: '' }, fairy: { en: '', hu: '' }, real: { en: '', hu: '' } } };

test('the ids of the films and the token of the counter are what they should be, or empty', () => {
  const ids = Object.values(VIDEOS.ids).flatMap(film => Object.values(film)).filter(Boolean);
  for (const id of ids) assert.match(id, VIDEO_ID);
  assert.match(VIDEOS.day, /^(\d{4}-\d\d-\d\d)?$/);
  assert.match(COUNTER_TOKEN, /^([0-9a-f]{32})?$/);
});

test('a film is a picture, with a button if we have it and a link if YouTube has it', () => {
  const idIn = { en: 'englishFilm', hu: 'magyar_film', de: 'englishFilm' };
  const only = film => file => file.startsWith(`films/${film}.`);
  for (const { language, folder, source } of pages) {
    const bare = withFilms(source, NONE, () => false);
    assert.doesNotMatch(bare, /youtube|data-film|films\//i);
    assert.deepEqual(toldIn(bare).map(thing => thing['@type']), ['SoftwareApplication']);

    const page = withFilms(source, SOME, only('fairy'));
    assert.deepEqual(matches(page, /data-film="(\w+)"/g), ['fairy']);
    assert.deepEqual(matches(page, /data-youtube="(\w+)"/g), ['train']);
    const file = `films/fairy.${language === 'hu' ? 'hu' : 'en'}.mp4`;
    assert.ok(page.includes(`href="${folder ? '../' : ''}${file}"`));
    assert.ok(page.includes(`href="${YOUTUBE}${idIn[language]}"`), language);
    const [, train, fairy, ...more] = toldIn(page);
    assert.deepEqual(more, []);
    assert.equal(train.embedUrl, `https://www.youtube-nocookie.com/embed/${idIn[language]}`);
    assert.equal(fairy.contentUrl, SITE + file);
    for (const film of [train, fairy]) assert.equal(film.uploadDate, SOME.day);
    assert.equal(toldIn(withFilms(source, NONE, only('fairy'))).length, 1, 'without a day nobody hears of a film');
  }
});

test('visits are counted at fairytree.app only, and the page says so', () => {
  for (const { source } of pages) {
    assert.doesNotMatch(withCounter(source, ''), /cloudflare/i);
    const page = withCounter(source, TOKEN);
    assert.match(page, /<p>[^<]*Cloudflare/);
    const [script] = matches(page.split('<body>')[1], /<script>([^]+?)<\/script>\n<\/body>/g);
    const loadedAt = hostname => {
      const loaded = [];
      const document = { createElement: () => ({ dataset: {} }), head: { append: one => loaded.push(one) } };
      new Function('location', 'document', script)({ hostname }, document);
      return loaded;
    };
    assert.deepEqual(['localhost', 'somebody.github.io', 'example.org'].flatMap(loadedAt), []);
    const [{ dataset, ...counter }] = loadedAt('fairytree.app');
    assert.deepEqual(counter, { defer: true, src: 'https://static.cloudflareinsights.com/beacon.min.js' });
    assert.equal(JSON.parse(dataset.cfBeacon).token, TOKEN);
  }
  assert.ok(withCounter(read('frontend/index.html'), TOKEN).includes(TOKEN), 'the online demo is counted, too');
});

test('the program itself knows neither YouTube nor a counter', () => {
  const PROGRAM = ['server', 'player', 'effects', 'shared', 'frontend', 'packaging'];
  const within = folder => fs.readdirSync(path.join(ROOT, folder), { recursive: true }).map(name => path.join(folder, name));
  const files = ['server.js', ...PROGRAM.flatMap(within)].filter(file => /\.(js|mjs|html|css|json|py|ya?ml)$/.test(file));
  assert.ok(files.length > 300);
  for (const file of files) assert.doesNotMatch(read(file), /youtu\.?be|cloudflare|cf-?beacon/i, file);
});

test('nothing of a film slows the page, and what moves can be stopped', () => {
  for (const { source } of pages) {
    for (const clip of source.match(/<video[^>]*>/g)) {
      assert.match(clip, /preload="none"/);
      assert.doesNotMatch(clip, /autoplay/, 'the script waits for the page, and asks whether somebody wants less motion');
    }
    for (const seen of source.match(/<(video|img)[^>]*>/g)) assert.match(seen, /\swidth="\d+" height="\d+"/, 'its place is kept');
    for (const picture of source.match(/<img[^>]*>/g)) assert.match(picture, /\salt="/);
  }
  const bytes = file => fs.statSync(path.join(ROOT, 'landing', file)).size;
  for (const clip of fs.globSync('landing/pictures/*.mp4', { cwd: ROOT })) assert.ok(bytes(`pictures/${path.basename(clip)}`) < 1e6, clip);
  if (!fs.existsSync(path.join(ROOT, 'landing', 'films'))) return; // "Source code (zip)" comes without them (.gitattributes)
  for (const film of Object.keys(VIDEOS.ids)) {
    for (const language of ['en', 'hu']) {
      const file = `films/${film}.${language}.mp4`;
      assert.ok(bytes(file) < 6e6, file);
      const start = fs.readFileSync(path.join(ROOT, 'landing', file)).subarray(0, 64).toString('latin1');
      assert.ok(start.includes('moov'), `${file} can be played while it still comes`);
    }
  }
});

test('a phone can play everything that moves', () => {
  // An iPhone shows nothing of a film whose level is higher than it knows. The level is the fourth byte of the avcC box.
  const files = fs.globSync('landing/{films,pictures}/*.mp4', { cwd: ROOT });
  assert.ok(files.length > 4);
  for (const file of files) {
    const bytes = fs.readFileSync(path.join(ROOT, file));
    const level = bytes[bytes.indexOf('avcC', 0, 'latin1') + 7];
    assert.ok(level >= 10 && level <= 42, `${file}: level ${level / 10}`);
  }
});

test('the demo has the pages and folders it has in the server', () => {
  for (const file of ['', 'effects/index.js', 'shared/trees/living_room.js', 'frontend/main.js', 'LICENSE']) {
    assert.ok(fileAt(`${DEMO}/${file}`), file);
  }
  assert.equal(fileAt('server.js'), '');
  assert.equal(fileAt(`${DEMO}/../package.json`), '');
});

test('everybody who links to the site knows where it is', () => {
  const within = folder => fs.readdirSync(path.join(ROOT, folder), { recursive: true }).map(name => path.join(folder, name));
  // The landing page has a folder for each language but English.
  const folders = [DEMO, 'hu', 'de'];
  const files = [...fs.readdirSync(ROOT), ...['docs', 'frontend', 'packaging'].flatMap(within)];
  const texts = files.filter(file => /\.(md|js|html)$/.test(file));
  assert.ok(texts.some(file => read(file).includes(`${SITE}${DEMO}/`)));
  for (const file of texts) {
    for (const folder of matches(read(file), /https:\/\/fairytree\.app\/([a-z]+)\//g)) assert.ok(folders.includes(folder), `${file}: ${folder}`);
  }
});
