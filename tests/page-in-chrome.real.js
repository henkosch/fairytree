/* The page in a real browser: that it starts, and that what people do first
 * works. The other tests know its parts; whether they fit together only a browser
 * tells. In a hidden Chrome, on simulated strings. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import test from 'node:test';
import { hasChrome, withChrome } from '../tools/lib/chrome.js';
import { PAGE_IS_READY, click, openPlace, openTool } from '../tools/lib/in-page.js';
import { start, stop } from './help/run-server.js';
import { eventually } from './help/wait.js';

const WEB = path.join(import.meta.dirname, '..', 'web');
const HOW = { skip: !hasChrome && 'there is no Chrome here (CHROME names its place)', timeout: 120000 };

/** Without a graphics card there is no tree in 3D: the page says so, and everything else works. */
async function assertNoErrors(page) {
  const is3dMissing = await page.run(`!document.querySelector('#no3d').hidden`);
  const errors = page.errors.filter(error => !(is3dMissing && /3D|WebGL/.test(error)));
  assert.deepEqual(errors, []);
}
async function assertStarted(page) {
  await page.wait(PAGE_IS_READY);
  assert.ok((await page.run(`document.querySelectorAll('.card').length`)) > 60, 'there are the cards');
  const hasPicture = `!!document.querySelector('#tree canvas') || !document.querySelector('#no3d').hidden`;
  assert.equal(await page.run(hasPicture), true, 'there is the tree, or a word about it');
  assert.notEqual(await page.run(`document.querySelector('#now').textContent`), '', 'it says what plays');
  await assertNoErrors(page);
}

/** From now on the page keeps what the picture plays, as `playedLast`. */
const WATCH_PICTURE = `{
  const { play } = view3d;
  view3d.play = (effect, ...rest) => {
    window.playedLast = effect;
    return play(effect, ...rest);
  };
}`;
/** The text field lives in a shadow root. */
const CODE_IS_THERE = `!!document.querySelector('.code-host')?.shadowRoot?.textContent.includes('export default')`;
/** Whether what the picture plays has light in it just now. Asking also gets the next pictures made. */
const IS_LIT = `!!playedLast.colors(performance.now() / 1000, { string: 1, ...playedLast.defaults })?.flat().some(Boolean)`;

test('the page starts, a card plays, every place opens, and the editor runs its program', HOW, async () => {
  const tree = await start();
  const { show } = await tree.playing();
  const other = show.id === 'candles' ? 'aurora' : 'candles';
  await withChrome(
    async open => {
      const page = await open('./');
      await assertStarted(page);

      const before = await page.run(`document.querySelector('#now').textContent`);
      await page.run(click(`.card[data-id=${other}] .pick`));
      await page.wait(`document.querySelector('.card.here')?.dataset.id === '${other}'`);
      assert.notEqual(await page.run(`document.querySelector('#now').textContent`), before);
      await eventually('the tree plays it, too', async () => (await tree.state()).show.id === other, 10000);

      const places = await page.run(`[...document.querySelectorAll('#places button')].map(button => button.value)`);
      assert.deepEqual(places, ['effects', 'mine', 'plan', 'settings']);
      for (const place of places.toReversed()) {
        await page.run(openPlace(place));
        const content = place === 'effects' ? '#cards .card' : '#toolBox > *';
        await page.wait(`document.querySelector('#places [aria-current]')?.value === '${place}'
          && !!document.querySelector('${content}')?.checkVisibility()`);
      }

      await page.run(WATCH_PICTURE);
      for (const script of openTool('mine', 'mine.by_code')) await page.run(script);
      await page.wait(CODE_IS_THERE);
      await page.wait(`!!window.playedLast && ${IS_LIT}`);
      await assertNoErrors(page);
    },
    { home: tree.url },
  );
  await stop(tree.server);
});

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
/** Files and nothing else, as on GitHub Pages: { url, asked }. */
async function serveFiles(t) {
  const asked = [];
  const server = http.createServer((request, response) => {
    const { pathname } = new URL(request.url, 'http://localhost');
    asked.push(pathname);
    const file = path.join(WEB, pathname.endsWith('/') ? `${pathname}index.html` : pathname);
    if (!fs.existsSync(file)) return response.writeHead(404).end();
    response.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
    response.end(fs.readFileSync(file));
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  t.after(() => {
    server.close();
    server.closeAllConnections();
  });
  return { url: `http://127.0.0.1:${server.address().port}/`, asked };
}

test('the online demo starts without a server, and asks for none', HOW, async t => {
  const { url, asked } = await serveFiles(t);
  await withChrome(
    async open => {
      const page = await open('?demo');
      await assertStarted(page);
      await page.run(click('.card[data-id=candles] .pick'));
      await page.wait(`document.querySelector('.card.here')?.dataset.id === 'candles'`);
      await assertNoErrors(page);
    },
    { home: url },
  );
  const requests = asked.filter(address => address.startsWith('/api/'));
  assert.deepEqual(requests, []);
});
