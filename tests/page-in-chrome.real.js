/* The page in a real browser: that it starts, and that what people do first
 * works. The other tests know its parts; whether they fit together only a browser
 * tells. In a hidden Chrome, on simulated strings. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import test from 'node:test';
import { hasChrome, withChrome } from '../tools/lib/chrome.js';
import { PAGE_IS_READY, answerInstead, click, copyInsteadOfSharing, openPlace, openTool } from '../tools/lib/in-page.js';
import { HAS_LIGHTS } from '../tools/lib/made-up-answers.js';
import * as panels from '../frontend/panels/index.js';
import { LANGUAGES } from '../frontend/ui/i18n.js';
import { without3D } from './help/graphics.js';
import { DATA, start, stop } from './help/run-server.js';
import { eventually } from './help/wait.js';

const ROOT = path.join(import.meta.dirname, '..');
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

/** Presses a button as a keyboard does: it has the focus before. The text is the key of what stands on it. */
const press = (selector, key) => `(async () => {
  const { t } = await import('./frontend/ui/i18n.js');
  const all = [...document.querySelectorAll('${selector}')];
  const button = all.find(one => one.checkVisibility() && (!'${key}' || one.textContent === t('${key}')));
  button.focus();
  button.click();
})()`;
const LIT_PLACE = `document.querySelector('#places [aria-current]')?.value`;
const HAS_FOCUS = selector => `!!document.activeElement?.matches('${selector}')`;

test('who uses a keyboard does not lose the place: the focus goes on after something was pressed', HOW, async () => {
  const tree = await start();
  await tree.playing();
  await tree.post('tree', { name: 'Porch' });
  await withChrome(
    async open => {
      const page = await open('./');
      await page.wait(PAGE_IS_READY);

      await page.run(openPlace('plan'));
      await page.wait(`!!document.querySelector('#toolBox .lead')`);
      await page.run(press('#toolBox button', 'timetable.add'));
      await page.wait(`!!document.querySelector('#toolBox form.entry') && ${HAS_FOCUS('#toolTitle')}`);
      await page.run(press('#toolBox button', 'timetable.cancel'));
      await page.wait(`!document.querySelector('#toolBox form.entry')`);

      await page.run(press('#toolBox .to-groups', ''));
      await page.wait(`!!document.querySelector('#toolBox .rows') && ${HAS_FOCUS('#toolTitle')}`);
      assert.equal(await page.run(LIT_PLACE), 'effects', 'the groups are at home among the effects');
      await page.run(press('#toolBox button.item', ''));
      await page.wait(`!!document.querySelector('#toolBox .pickable') && ${HAS_FOCUS('#toolTitle')}`);
      // Up through the list to the cards, and back to where one came from.
      await page.run(click('#toolBack'));
      await page.wait(`!!document.querySelector('#toolBox .rows .item')`);
      await page.run('history.back()');
      await page.wait(`${LIT_PLACE} === 'plan' && !!document.querySelector('#toolBox .to-groups')`);

      await page.run(openPlace('effects'));
      await page.wait(`document.querySelector('#favourites').checkVisibility()`);
      await page.run(click('#favourites'));
      await page.run(click('#groups .new'));
      await page.wait(HAS_FOCUS('#toolBox form.name input'));

      await page.run(openPlace('settings'));
      await page.wait(`document.querySelectorAll('#toolBox .home li').length === 2`);
      await page.run(press('#toolBox .home li:last-child button', 'preferences.rename'));
      await page.wait(HAS_FOCUS('.home input'));
      await page.run(`document.querySelector('.home input').value = 'Garden'`);
      await page.run(press('#toolBox .home button', 'preferences.name_save'));
      await page.wait(`document.querySelector('#toolBox .home').textContent.includes('Garden')`);
      await page.wait(HAS_FOCUS('#toolBox .home li:last-child button'));
      for (let taps = 0; taps < 2; taps++) await page.run(press('#toolBox .home li:last-child button:last-child', ''));
      await page.wait(`document.querySelectorAll('#toolBox .home li').length === 1`);
      await page.wait(HAS_FOCUS('#toolBox button'));
      await assertNoErrors(page);
    },
    { home: tree.url },
  );
  await stop(tree.server);
});

const PHONE = { width: 390, height: 844, phone: true };
test('the setup that cannot be saved says so, and not that nobody answers', HOW, async () => {
  const tree = await start();
  await tree.playing();
  const strings = [{ driver: 'simulated', leds: 20 }];
  const { revision } = await tree.get('setup');
  assert.equal((await tree.post('setup', { revision, strings })).status, 200);
  // Nothing can be written over a folder, just as on a full disk.
  const inTheWay = path.join(DATA, 'strings.json.next');
  fs.mkdirSync(inTheWay);
  await withChrome(
    async open => {
      const page = await open('./');
      await page.wait(PAGE_IS_READY);
      await page.run(openPlace('settings'));
      await page.wait(`!!document.querySelector('#toolBox .home button')`);
      await page.run(`document.querySelector('#toolBox .home button').click()`);
      await page.wait(`!!document.querySelector('.setup-end .main')`);
      await page.run(click('.setup-end .main'));
      await page.wait(`!!document.querySelector('.setup-warning')?.textContent`);
      assert.match(await page.run(`document.querySelector('.setup-warning').textContent`), /could not be saved/);
    },
    { home: tree.url },
  );
  fs.rmdirSync(inTheWay);
  await stop(tree.server);
  fs.rmSync(DATA, { recursive: true });
});

/** What has the focus: { where, text, isSeen }. Seen is a mark around it that lies in the window, with nothing on it at
 * its top, its middle and its bottom. */
const FOCUS = `(() => {
  const at = document.activeElement;
  const { left, width, top, bottom } = at.getBoundingClientRect();
  const isFree = y => {
    const found = document.elementFromPoint(left + width / 2, y);
    // A card has its star on it.
    return !!found && (at.contains(found) || found.contains(at) || (at.closest('.card')?.contains(found) ?? false));
  };
  const { outlineStyle, outlineWidth } = getComputedStyle(at);
  const isMarked = outlineStyle !== 'none' && parseFloat(outlineWidth) >= 2;
  return {
    where: at.id ? '#' + at.id : (at.closest('.card')?.dataset.id ?? at.value ?? ''),
    text: (at.getAttribute('aria-label') ?? at.textContent).trim(),
    isSeen: isMarked && [top + 3, (top + bottom) / 2, bottom - 3].every(isFree),
  };
})()`;
/** Walks through a page with real keys, and looks after each whether one still sees where one is. */
function walkerOn(page) {
  async function step(key, how) {
    await page.press(key, how);
    const now = await page.run(FOCUS);
    assert.ok(now.isSeen, `after ${how?.shift ? 'Shift+' : ''}${key}: ${JSON.stringify(now)}`);
    return now;
  }
  return {
    step,
    /** Until the focus is there; returns after how many times. */
    async until(isThere, key = 'Tab', how = {}) {
      for (let times = 1; times <= 60; times++) if (isThere(await step(key, how))) return times;
      throw new Error('60 times in vain');
    },
    /** After something opens or closes the focus goes there a moment later. */
    async opened(where) {
      await page.wait(`(${FOCUS}).where === '${where}'`);
      const now = await page.run(FOCUS);
      assert.ok(now.isSeen, JSON.stringify(now));
    },
  };
}

test('with real keys: to a card, play it, its colours, the timetable and back, and one always sees where one is', HOW, async () => {
  const tree = await start();
  const { show } = await tree.playing();
  await withChrome(
    async open => {
      for (const size of [{ width: 1280, height: 850 }, PHONE]) {
        const page = await open('./', size);
        await page.wait(PAGE_IS_READY);
        const { step, until, opened } = walkerOn(page);
        const back = { shift: true };
        const isCard = ({ where }) => /^[a-z_0-9]+$/.test(where) && !['effects', 'mine', 'plan', 'settings'].includes(where);

        const steps = await until(isCard);
        assert.ok(steps <= 30, `${steps} steps from the top to the first card`);
        const first = await page.run(FOCUS);
        const other = await page.run(`[...document.querySelectorAll('.card')].find(one => one.dataset.id !== '${show.id}'
          && one.dataset.id !== '${first.where}').dataset.id`);
        await until(({ where }) => where === other);
        await step('Enter');
        await page.wait(`document.querySelector('.card.here')?.dataset.id === '${other}'`);
        await eventually('the tree plays it, too', async () => (await tree.state()).show.id === other, 10000);
        assert.equal((await page.run(FOCUS)).where, other, 'the focus stays');

        // The pencil on the card opens its colours, and Escape goes back to it.
        await until(({ text }) => text.startsWith('Change '));
        const pencil = await page.run(FOCUS);
        await page.press(' ');
        await opened('#sheetTitle');
        await step('Tab');
        await step('Tab');
        await step('Tab', back);
        await page.press('Escape');
        await page.wait(`document.querySelector('#sheet').hidden && (${FOCUS}).text === ${JSON.stringify(pencil.text)}`);
        assert.ok((await page.run(FOCUS)).isSeen);

        await until(({ where }) => where === 'plan', 'Tab', back);
        await page.press('Enter');
        await opened('#toolTitle');
        await step('Tab');
        await until(({ where }) => where === 'effects', 'Tab', back);
        await page.press('Enter');
        await page.wait(`document.querySelector('.card').checkVisibility()`);
        assert.ok((await page.run(FOCUS)).isSeen);
        await assertNoErrors(page);
        await tree.post('show', { id: show.id });
      }
    },
    { home: tree.url },
  );
  await stop(tree.server);
});

test('a link leads the keyboard past the picture, and Escape puts a shared link away', HOW, async t => {
  const { url } = await serveFiles(t);
  await withChrome(
    async open => {
      for (const size of [{ width: 1280, height: 850 }, PHONE]) {
        const page = await open('?demo#show=candles', { ...size, before: copyInsteadOfSharing() });
        await page.wait(PAGE_IS_READY);
        const { step } = walkerOn(page);
        await step('Tab');
        await page.press('Enter');
        await page.wait(HAS_FOCUS('#side'));
        assert.equal(await page.run('location.hash'), '#show=candles', 'the address still says what plays');
        await step('Tab');
        assert.equal(await page.run(`document.querySelector('#side').contains(document.activeElement)`), true);

        const button = size.phone ? '#more' : '#share';
        if (size.phone) await page.run(click('#more'));
        await page.run(`document.querySelector('#share').focus()`);
        await page.press('Enter');
        await page.wait(HAS_FOCUS('#sharedLink'));
        await page.press('Escape');
        await page.wait(`document.querySelector('#shared').hidden && ${HAS_FOCUS(button)}`);
        await assertNoErrors(page);
      }
    },
    { home: url },
  );
});

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
/** Files and nothing else, as on GitHub Pages: { url, asked, held }. What is in `held` never comes. */
async function serveFiles(t) {
  const asked = [];
  const held = new Set();
  const server = http.createServer((request, response) => {
    const { pathname } = new URL(request.url, 'http://localhost');
    asked.push(pathname);
    if (held.has(pathname)) return;
    const file = path.join(ROOT, pathname === '/' ? 'frontend/index.html' : pathname);
    if (!fs.existsSync(file)) return response.writeHead(404).end();
    response.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
    response.end(fs.readFileSync(file));
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  t.after(() => {
    server.close();
    server.closeAllConnections();
  });
  return { url: `http://127.0.0.1:${server.address().port}/`, asked, held };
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

/** Programs with a mistake, and two files beside them, in the closed box: what is said of each, and what they could
 * tell the page if they ran in the frame, where the browser is asked for the line. */
const READ_WITH_A_MISTAKE = `(async () => {
  const { openBox } = await import('./frontend/sandbox/box.js');
  const { default: layout } = await import('./shared/trees/living_room.js');
  const heard = [];
  addEventListener('message', ({ data }) => heard.push(data));
  const tell = name => "if (typeof document === 'object') parent.postMessage('" + name + " runs', '*');";
  async function read(last, mistake) {
    const beside = [
      { name: '_b.js', text: tell('b') + 'export const b = 1;' },
      { name: '_a.js', text: "import { b } from './_b.js';" + tell('a') + mistake + 'export const a = b;' },
    ];
    const code = "import { a } from './_a.js';\\n" + tell('the program') + '\\n' + last;
    const box = openBox(code, layout, { leds: [200, 200], beside });
    const { line = null, message } = await box.ready.then(() => ({}), e => e.problem);
    await new Promise(done => setTimeout(done, 500));
    box.close();
    return { line, message };
  }
  // One that cannot be read, and one that only says so when it already runs.
  const answers = [await read('const = a;', ''), await read('export default {};', "throw new SyntaxError('made up');")];
  return { answers, heard };
})()`;

test('a program with a mistake is read in the frame of the closed box, and nothing of it runs there', HOW, async t => {
  const { url } = await serveFiles(t);
  await withChrome(
    async open => {
      const page = await open('?demo');
      await page.wait(PAGE_IS_READY);
      const { answers, heard } = await page.run(READ_WITH_A_MISTAKE);
      assert.deepEqual(heard, []);
      assert.equal(answers[0].line, 3, answers[0].message);
      assert.match(answers[1].message, /made up/);
    },
    { home: url },
  );
});

test('loaded again, the page shows the place its menu names, whatever else is still on its way', HOW, async t => {
  const { url, held } = await serveFiles(t);
  await withChrome(
    async open => {
      const page = await open('?demo');
      await assertStarted(page);
      await page.run(openPlace('mine'));
      await page.wait(`document.querySelector('#toolBox').childElementCount > 0`);
      const isMarked = `document.querySelector('#places [value=mine]')?.hasAttribute('aria-current')`;
      const areCardsThere = `!document.querySelector('#chooser').hidden`;
      held.add('/frontend/panels/mine/mine.js');
      await page.run(`location.reload()`);
      await page.wait(`!!document.body && !document.body.classList.contains('ready') && ${isMarked}`);
      assert.equal(await page.run(areCardsThere), false, 'no cards while its own page is on its way');

      held.clear();
      held.add('/frontend/panels/lab/lab.js');
      await page.run(`location.reload()`);
      const isShown = `document.querySelector('#chooser')?.hidden && document.querySelector('#toolBox').childElementCount > 0`;
      const isLoading = `!!document.body && !document.body.classList.contains('ready')`;
      await page.wait(`${isLoading} && ${isMarked} && ${isShown}`);
    },
    { home: url },
  );
});

/** Before the page begins: it is loaded again at this place, and writes down every key of a text that is seen, for
 * however short a time. `files` are those of shared/locales. */
const reloadedAt = (where, files) => `{
  history.replaceState(${JSON.stringify({ sheet: null, ...where })}, '');
  window.rawKeys = [];
  const RAW = /(?:^|[\\s:(])((?:${files.join('|')})\\.[a-z][\\w.]*)/g;
  const read = text => {
    for (const [, key] of (text ?? '').matchAll(RAW)) if (!/[.](js|local)$/.test(key)) rawKeys.push(key);
  };
  const readAll = node => {
    if (node.nodeType === 3) return node.parentNode?.closest('script, style') || read(node.data);
    if (node.nodeType !== 1) return;
    for (const { name, value } of node.attributes) if (/^(aria-label|title|placeholder|alt)$/.test(name)) read(value);
    node.childNodes.forEach(readAll);
  };
  new MutationObserver(changes => {
    for (const { target, addedNodes } of changes) for (const node of [target, ...addedNodes]) readAll(node);
  }).observe(document, { subtree: true, childList: true, characterData: true, attributes: true });
}`;

test('loaded again at any place or tool, no text is missing there, in no language', { ...HOW, timeout: 600000 }, async () => {
  const files = fs.readdirSync(path.join(ROOT, 'shared', 'locales', 'en')).map(name => name.slice(0, -3));
  const everything = new Proxy({}, { get: () => true });
  const spots = [
    ...panels.places(everything).map(({ id }) => ({ place: id, open: null })),
    ...panels.tools(everything).map(({ id, of }) => ({ place: of, open: id })),
  ];
  const tree = await start();
  await withChrome(
    async open => {
      for (const language of Object.keys(LANGUAGES)) {
        const { default: texts } = await import(`../shared/locales/${language}/ui.js`);
        for (const spot of spots) {
          const before = `${answerInstead({}, { ...HAS_LIGHTS, password: true })};${reloadedAt(spot, files)}`;
          const page = await open('./', { language, before });
          await page.wait(PAGE_IS_READY);
          const name = `${language}: ${spot.open ?? spot.place}`;
          const seen = `({ title: document.querySelector('#toolTitle').textContent, keys: [...new Set(rawKeys)],
            isCards: !document.querySelector('#chooser').hidden, bar: document.querySelector('#places').textContent })`;
          const { title, keys, isCards, bar } = await page.run(seen);
          assert.deepEqual(keys, [], name);
          assert.equal(isCards, spot.place === 'effects' && !spot.open, name);
          assert.ok(isCards || title, name);
          assert.ok(bar.includes(texts.place_settings), name);
          await page.close();
        }
      }
    },
    { home: tree.url },
  );
  await stop(tree.server);
});

const HEIGHT_OF_PICTURE = `Math.max(0, document.querySelector('#tree').getBoundingClientRect().bottom)`;

test('the picture scrolls away everywhere on a phone, and who puts it away does not get it back', HOW, async t => {
  const { url } = await serveFiles(t);
  await withChrome(
    async open => {
      const phone = await open('?demo', PHONE);
      await phone.wait(PAGE_IS_READY);
      assert.ok((await phone.run(HEIGHT_OF_PICTURE)) > 200);
      await phone.run(click('#full'));
      await phone.run(`new Promise(done => setTimeout(done, 500))`);
      assert.equal(await phone.run(`document.querySelector('#stage').offsetHeight === innerHeight`), true);
      await phone.run(click('#full'));
      await phone.run(`document.scrollingElement.scrollTop = 900`);
      await phone.wait(`${HEIGHT_OF_PICTURE} === 0 && document.querySelector('#nowInBar').checkVisibility()`);

      // Once it is out of the way it stays so from place to place, also above a short page, until it is asked for.
      for (const place of ['settings', 'mine']) {
        // Until the next one is there: what is asked for before that is undone when it comes.
        const title = `document.querySelector('#toolTitle').textContent`;
        const before = await phone.run(title);
        await phone.run(openPlace(place));
        await phone.wait(`${title} !== ${JSON.stringify(before)} && ${HEIGHT_OF_PICTURE} === 0`);
      }
      await phone.run(click('#nowInBar'));
      await phone.wait(`${HEIGHT_OF_PICTURE} > 200`);
      // Where one works on it, it does not go away.
      for (const step of openTool('mine', 'mine.by_layers')) await phone.run(step);
      await phone.wait(`document.body.classList.contains('keeps-picture')`);
      await phone.run(`document.scrollingElement.scrollTop = 900`);
      assert.ok((await phone.run(HEIGHT_OF_PICTURE)) > 150);
      await phone.run(openPlace('settings'));
      await phone.wait(`!!document.querySelector('#toolBox .rows')`);
      await phone.run(click('#hide'));
      await phone.wait(`!document.querySelector('#tree').checkVisibility()`);

      // Each page here begins with an empty memory, so the next one gets what this one kept.
      const kept = await phone.run(`localStorage.getItem('magic-fairy-tree')`);
      const before = `localStorage.setItem('magic-fairy-tree', ${JSON.stringify(kept)})`;
      const wide = await open('?demo', { width: 1400, height: 900, before });
      await wide.wait(PAGE_IS_READY);
      assert.equal(await wide.run(`document.querySelector('#tree').checkVisibility()`), false, 'it stays away');
      await wide.run(click('#hide'));
      assert.ok((await wide.run(HEIGHT_OF_PICTURE)) > 400);
      await assertNoErrors(phone);
      await assertNoErrors(wide);
    },
    { home: url },
  );
});

test('who has a real tree looks at that: then the picture scrolls away in the effect lab, too', HOW, async () => {
  const tree = await start();
  await withChrome(
    async open => {
      const phone = await open('./', { ...PHONE, before: answerInstead({}, HAS_LIGHTS) });
      await phone.wait(PAGE_IS_READY);
      for (const step of openTool('mine', 'mine.by_layers')) await phone.run(step);
      await phone.wait(`!!document.querySelector('#toolBox .labtop')`);
      // The page is not that long at once.
      await phone.wait(`(document.scrollingElement.scrollTop = 900, ${HEIGHT_OF_PICTURE} === 0)`);
    },
    { home: tree.url },
  );
  await stop(tree.server);
});

test('a button in the bar pulls the picture out over what one is reading, and puts it back', HOW, async t => {
  const { url } = await serveFiles(t);
  await withChrome(
    async open => {
      const phone = await open('?demo', PHONE);
      await phone.wait(PAGE_IS_READY);
      const pull = click('#pull');
      const isThere = `document.querySelector('#pull').checkVisibility()`;
      const scrolled = `document.scrollingElement.scrollTop`;
      assert.equal(await phone.run(isThere), false, 'there is nothing to pull out');
      await phone.run(`${scrolled} = 900`);
      await phone.wait(`${HEIGHT_OF_PICTURE} === 0 && ${isThere}`);
      await phone.run(pull);
      await phone.wait(`${HEIGHT_OF_PICTURE} > 200`);
      assert.equal(await phone.run(scrolled), 900, 'the cards stay where they are');
      assert.equal(await phone.run(isThere), true);

      await phone.run(openPlace('settings'));
      await phone.wait(`!!document.querySelector('#toolBox .rows') && ${HEIGHT_OF_PICTURE} > 200`);
      const isCovered = `document.querySelector('#toolTitle').getBoundingClientRect().top < ${HEIGHT_OF_PICTURE}`;
      assert.equal(await phone.run(isCovered), false, 'one sees where one is');
      await phone.run(pull);
      await phone.wait(`${HEIGHT_OF_PICTURE} === 0`);
      await assertNoErrors(phone);
    },
    { home: url },
  );
});

test('on a phone the lights can be switched and dimmed from the bar, wherever one is', HOW, async t => {
  const { url } = await serveFiles(t);
  const isSeen = selector => `document.querySelector('${selector}').checkVisibility()`;
  const kept = `JSON.parse(localStorage.getItem('magic-fairy-tree-demo'))?.brightness`;
  await withChrome(
    async open => {
      const phone = await open('?demo', PHONE);
      await phone.wait(PAGE_IS_READY);
      await phone.wait(isSeen('#barPower'));
      assert.equal(await phone.run(isSeen('.lights')), false, 'without a real tree they are in the bar at once');
      await phone.run(`document.scrollingElement.scrollTop = 900`);
      await phone.wait(isSeen('#nowInBar'));
      assert.equal(await phone.run(isSeen('#barPower')), true);
      assert.ok((await phone.run(`document.querySelector('#bar').offsetHeight`)) < 60, 'it takes no more room');
      await phone.run(click('#barPower'));
      await phone.wait(`document.querySelector('.lights .power').getAttribute('aria-checked') === 'false'`);

      await phone.run(openPlace('settings'));
      await phone.wait(`!!document.querySelector('#toolBox > *') && ${isSeen('#barDim')}`);
      await phone.run(click('#barDim'));
      await phone.run(`{
        const slider = document.querySelector('#barFlap input');
        slider.value = 40;
        slider.dispatchEvent(new Event('input', { bubbles: true }));
      }`);
      await phone.wait(`${kept} === 40 && document.querySelector('#barDim').textContent.includes('40')`);
      await phone.run(openPlace('effects'));
      await phone.wait(`document.querySelector('.lights input')?.value === '40'`);
      await assertNoErrors(phone);
    },
    { home: url },
  );
});

/** Scrolls pixel by pixel over where the switch goes behind the bar; how often the bar changes its mind while
 * nobody scrolls. */
const TURNS_OF_THE_BAR = `(async () => {
  const rest = ms => new Promise(done => setTimeout(done, ms));
  let turns = 0;
  const count = new MutationObserver(changes => (turns += changes.length));
  const { top, height } = document.querySelector('.lights .power').getBoundingClientRect();
  const half = Math.round(top + height / 2 + scrollY - document.querySelector('#bar').offsetHeight);
  let most = 0;
  for (let y = half - 4; y <= half + 4; y++) {
    document.scrollingElement.scrollTop = y;
    await rest(150);
    turns = 0;
    count.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    await rest(300);
    count.disconnect();
    most = Math.max(most, turns);
  }
  return most;
})()`;

test('the bar takes the lights over once, and does not go to and fro where the switch is half in sight', HOW, async () => {
  const tree = await start();
  await withChrome(
    async open => {
      // Only with real lights the bar has the choice where to play, and another height without it.
      const phone = await open('./', { ...PHONE, before: answerInstead({}, HAS_LIGHTS) });
      await phone.wait(`${PAGE_IS_READY} && document.querySelector('#where').checkVisibility()`);
      const isInBar = `document.querySelector('#barPower').checkVisibility()`;
      assert.equal(await phone.run(isInBar), false, 'the row above the cards is in sight');
      assert.equal(await phone.run(TURNS_OF_THE_BAR), 0);
      assert.equal(await phone.run(`document.body.classList.contains('lights-in-bar')`), true);
    },
    { home: tree.url },
  );
  await stop(tree.server);
});

test('a phone on its side has the brightness in sight, also without the picture', HOW, async t => {
  const { url } = await serveFiles(t);
  const inSight = `(({ top, bottom, left, width }) => top >= 0 && bottom <= innerHeight &&
    document.elementFromPoint(left + width / 2, (top + bottom) / 2)?.type === 'range')(
      document.querySelector('#barFlap input').getBoundingClientRect())`;
  await withChrome(
    async open => {
      const phone = await open('?demo', { ...PHONE, width: PHONE.height, height: PHONE.width });
      await phone.wait(PAGE_IS_READY);
      await phone.run(openPlace('settings'));
      await phone.wait(`document.querySelector('#barDim').checkVisibility()`);
      await phone.run(click('#barDim'));
      assert.equal(await phone.run(inSight), true, 'above the bar, which is at the bottom');
      await phone.run(click('#hide'));
      await phone.wait(`document.querySelector('#barFlap').hidden`);
      await phone.run(click('#barDim'));
      assert.equal(await phone.run(inSight), true, 'below the bar, which is at the top');
      // Whoever uses a keyboard comes from the button to the slider, and not past it: that would close it.
      assert.equal(await phone.run(`document.querySelector('#whereInBar').nextElementSibling.id`), 'barFlap');
      await assertNoErrors(phone);
    },
    { home: url },
  );
});

/** Types into the search, and says how many cards are left. */
const look = text => `{
  const field = document.querySelector('#searchText');
  field.value = '${text}';
  field.dispatchEvent(new Event('input'));
}
document.querySelectorAll('.card:not([hidden])').length`;

test('the search leaves the cards that have the words, and gives the others back', HOW, async t => {
  const { url } = await serveFiles(t);
  await withChrome(
    async open => {
      const phone = await open('?demo', PHONE);
      await phone.wait(PAGE_IS_READY);
      const all = await phone.run(`document.querySelectorAll('.card:not([hidden])').length`);
      await phone.run(click('#moods [data-mood=night]'));
      await phone.run(click('#find'));
      await phone.wait(HAS_FOCUS('#searchText'));
      const found = await phone.run(look('candle'));
      assert.ok(found > 2 && found < all / 2, `${found} of ${all}`);
      assert.match(await phone.run(`document.querySelector('.card:not([hidden]) b').textContent`), /Candle/);
      assert.equal(await phone.run(look('zebra')), 0);
      // The keyboard of a phone would cover the lower half: the field stays at the top.
      assert.ok((await phone.run(`document.querySelector('#search').getBoundingClientRect().top`)) < 100);
      await phone.run(click('#searchClear'));
      assert.equal(await phone.run(`document.querySelectorAll('.card:not([hidden])').length`), all);
      await phone.run(click('#searchClose'));
      assert.equal(await phone.run(`document.querySelector('#moods [aria-pressed=true]').dataset.mood`), 'night');
      await assertNoErrors(phone);
    },
    { home: url },
  );
});

/** In a frame that does not begin at the top, as below the title of Home Assistant: whether the bar takes over when
 * the switch is behind it. */
const TAKES_OVER_IN_A_FRAME = `(async () => {
  const rest = ms => new Promise(done => setTimeout(done, ms));
  const frame = document.createElement('iframe');
  frame.src = location.href;
  frame.style.cssText = 'position:fixed;inset:60px 0 0;width:100%;height:700px;z-index:9';
  document.body.append(frame);
  while (!frame.contentDocument?.body?.classList.contains('ready')) await rest(100);
  const inside = frame.contentDocument;
  const { top } = inside.querySelector('.lights .power').getBoundingClientRect();
  inside.scrollingElement.scrollTop = top;
  await rest(500);
  return inside.body.classList.contains('lights-in-bar');
})()`;

/** What the page keeps clear at the top, in a frame that is laid into this one. */
const IN_A_FRAME = `new Promise(done => {
  const frame = document.createElement('iframe');
  frame.src = location.href;
  frame.onload = () => {
    const root = frame.contentDocument.documentElement;
    done([root.className, frame.contentWindow.getComputedStyle(root).getPropertyValue('--safe-top')]);
  };
  document.body.append(frame);
})`;

/** Home Assistant answers a page that asks for the whole screen with what is covered of it. Below a line of its own
 * the top is free. */
const ASKS_FOR_THE_SCREEN = `(async () => {
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;top:60px;left:0;width:100%;height:600px';
  const asked = new Promise(done => addEventListener('message', ({ data, source }) => {
    if (data.type !== 'home-assistant/subscribe-properties' || source !== frame.contentWindow) return;
    const safeAreaInsets = { top: '47px', right: '0px', bottom: '34px', left: 'evil' };
    source.postMessage({ type: 'home-assistant/properties', safeAreaInsets }, '*');
    done(data.handleSafeArea);
  }));
  frame.src = location.href;
  document.body.append(frame);
  const isAsked = await asked;
  await new Promise(done => setTimeout(done, 200));
  const styles = frame.contentWindow.getComputedStyle(frame.contentDocument.documentElement);
  return [isAsked, ...['top', 'bottom', 'left'].map(side => styles.getPropertyValue('--safe-' + side))];
})()`;

/** Types both, presses the button, and resolves to what is said then. */
const setPassword = (password, again) => `(async () => {
  const [first, second] = document.querySelectorAll('#toolBox input[type=password]');
  first.value = ${JSON.stringify(password)};
  second.value = ${JSON.stringify(again)};
  document.querySelector('#toolBox form').requestSubmit();
  const said = document.querySelector('#toolBox [role=status]');
  for (let i = 0; i < 100 && !said.textContent; i++) await new Promise(done => setTimeout(done, 50));
  return said.textContent;
})()`;
const BUTTONS = `[...document.querySelectorAll('#toolBox button')].map(button => button.textContent)`;

test('a password is set and removed in the settings: who sets it stays in, everybody else is asked', HOW, async () => {
  const tree = await start('--no-players');
  await withChrome(
    async open => {
      const page = await open('./');
      await page.wait(PAGE_IS_READY);
      for (const step of openTool('settings', 'password.title')) await page.run(step);
      await page.wait(`!!document.querySelector('#toolBox input[type=password]')`);
      assert.match(await page.run(setPassword('short', 'short')), /At least 8/);
      assert.match(await page.run(setPassword('long enough', 'long enuogh')), /not the same/);
      assert.equal((await tree.state()).password, false);

      assert.match(await page.run(setPassword('long enough', 'long enough')), /Saved/);
      await page.wait(`${BUTTONS}.includes('Remove password')`);
      assert.equal((await fetch(tree.url + 'api/state')).status, 401, 'another device');
      assert.equal(await page.run(`fetch('api/state').then(answer => answer.status)`), 200, 'this one');

      const remove = click('#toolBox [data-removes]');
      await page.run(remove);
      assert.equal((await fetch(tree.url + 'api/state')).status, 401, 'it asks once more');
      await page.run(remove);
      await page.wait(`!${BUTTONS}.includes('Remove password')`);
      assert.equal((await tree.state()).password, false);
      await assertNoErrors(page);
    },
    { home: tree.url },
  );
  await stop(tree.server);
});

test('in a frame, as in Home Assistant, the page keeps no room for the edges of a phone', HOW, async t => {
  const { url } = await serveFiles(t);
  await withChrome(
    async open => {
      const page = await open('?demo', PHONE);
      await page.wait(PAGE_IS_READY);
      assert.equal(await page.run(`document.documentElement.className`), '', 'by itself it is in no frame');
      assert.deepEqual(await page.run(IN_A_FRAME), ['framed', '0px']);
      assert.equal(await page.run(TAKES_OVER_IN_A_FRAME), true);
      assert.deepEqual(await page.run(ASKS_FOR_THE_SCREEN), [true, '0px', '34px', '0px']);
    },
    { home: url },
  );
});

test('a new group, made with the + above the cards, is the one the cards show afterwards', HOW, async t => {
  const { url } = await serveFiles(t);
  await withChrome(
    async open => {
      const phone = await open('?demo', PHONE);
      await phone.wait(PAGE_IS_READY);
      await phone.run(click('#favourites'));
      await phone.run(click('#groups .new'));
      await phone.wait(HAS_FOCUS('#toolBox form.name input'));
      await phone.run(`{
        const field = document.querySelector('#toolBox form.name input');
        field.value = 'Porch lights';
        field.form.requestSubmit();
      }`);
      await phone.wait(`!!document.querySelector('#toolBox .pickable')`);
      await phone.run(click('#toolBack'));
      await phone.run(click('#toolBack'));
      await phone.wait(`document.querySelector('#groups [aria-pressed=true]')?.textContent === 'Porch lights'`);
      assert.equal(await phone.run(`document.querySelector('#none').textContent.length > 0`), true, 'empty, ready to be filled');
      await assertNoErrors(phone);
    },
    { home: url },
  );
});

/** Whether the magnifier stands in the row of the mood buttons: all of them have the same top. */
const FILTERS_IN_ONE_ROW = `new Set(
  [...document.querySelectorAll('#moods button, #find')].map(button => Math.round(button.getBoundingClientRect().top)),
).size === 1`;

test('what moves to music stands among all cards, with a mark, and has a filter that leads to the microphone', HOW, async t => {
  const { url } = await serveFiles(t);
  await withChrome(
    async open => {
      const page = await open('?demo', PHONE);
      await page.wait(PAGE_IS_READY);
      const seen = `[...document.querySelectorAll('#cards > .card:not([hidden])')]`;
      const marked = `${seen}.filter(card => !card.querySelector('.sounds').hidden).length`;
      const line = () => page.run(`document.querySelector('#followMusic').checkVisibility()`);
      const [all, toMusic] = [await page.run(`${seen}.length`), await page.run(marked)];
      assert.ok(toMusic >= 10 && toMusic < all / 2, `${toMusic} of ${all}`);
      assert.equal(await line(), false);
      await page.run(click('#moods [data-mood=sound]'));
      assert.deepEqual([await page.run(`${seen}.length`), await page.run(marked), await line()], [toMusic, toMusic, true]);
      await page.run(click('#moods [data-mood=party]'));
      assert.equal(await line(), false);
      await page.run(click('#moods [data-mood=sound]'));
      await page.run(click('#followMusic'));
      await page.wait(`document.querySelectorAll('#toolBox [data-show]').length === ${toMusic}`);
      await assertNoErrors(page);
    },
    { home: url },
  );
});

test('the magnifier stays in the row of the filters, in every language and where the side is narrow', HOW, async t => {
  const { url } = await serveFiles(t);
  await withChrome(
    async open => {
      for (const language of Object.keys(LANGUAGES)) {
        for (const width of [860, 870, 900, 949]) {
          const page = await open('?demo', { width, height: 900, language });
          await page.wait(PAGE_IS_READY);
          assert.equal(await page.run(FILTERS_IN_ONE_ROW), true, `${language} at ${width} pixels`);
        }
      }
    },
    { home: url },
  );
});

test('on a phone the button that stops a video is on the picture, not behind the three dots', { ...HOW, skip: without3D }, async t => {
  const { url } = await serveFiles(t);
  const isOn = place => `document.querySelector('#film').parentElement.matches('${place}')`;
  await withChrome(
    async open => {
      const phone = await open('?demo', PHONE);
      await phone.wait(PAGE_IS_READY);
      assert.equal(await phone.run(isOn('#moreMenu')), true, 'before, it waits in the menu');
      await phone.run(click('#more'));
      await phone.run(click('#film'));
      await phone.wait(`document.body.classList.contains('filming')`);
      await phone.wait(`${isOn('.controls')} && document.querySelector('#film').checkVisibility()`);
      await phone.run(click('#film'));
      await phone.wait(`!document.body.classList.contains('filming') && ${isOn('#moreMenu')}`);
      await assertNoErrors(phone);
    },
    { home: url },
  );
});

test('on a phone the bar says which tree is controlled, but only if there are several', HOW, async () => {
  const tree = await start();
  const inBar = `document.querySelector('#nowInBar small').textContent`;
  const scrolled = async page => {
    await page.wait(PAGE_IS_READY);
    await page.run(`document.scrollingElement.scrollTop = 900`);
    await page.wait(`document.querySelector('#nowInBar').checkVisibility()`);
  };
  await withChrome(
    async open => {
      const alone = await open('./', PHONE);
      await scrolled(alone);
      assert.equal(await alone.run(inBar), '', 'one tree: nothing to tell apart');

      await tree.post('tree', { name: 'Porch' });
      const several = await open('./', PHONE);
      await scrolled(several);
      assert.equal(await several.run(inBar), 'Tree 1');
      await several.run(`{
        const choice = document.querySelector('#trees');
        choice.value = 'all';
        choice.dispatchEvent(new Event('change'));
      }`);
      await several.wait(`${inBar} === 'All trees'`);
      await assertNoErrors(several);
    },
    { home: tree.url },
  );
  await stop(tree.server);
});
