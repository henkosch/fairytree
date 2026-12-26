/* What plays on the screen, and with it on the real tree (frontend/shell/current-show.js,
 * screen-owner.js), with a made-up 3D tree and server. */
import assert from 'node:assert/strict';
import test from 'node:test';
import livingRoom from '../shared/trees/living_room.js';
import { useTree } from '../effects/engine/draw.js';
import { element, fakePage } from './help/fake-page.js';
import { settled } from './help/wait.js';

globalThis.localStorage = { getItem: () => null, setItem() {} };
const { FIRST, find, setOwn, shows } = await import('../effects/engine/catalogue/catalogue.js');
const { announcer } = await import('../frontend/data/announcer.js');
const { openScreenOwner } = await import('../frontend/shell/screen-owner.js');
const { openCurrentShow } = await import('../frontend/shell/current-show.js');
const { memory } = await import('../frontend/data/storage.js');
const i18n = await import('../frontend/ui/i18n.js');
const tuning = await import('../frontend/panels/tune/tune.js');
useTree(livingRoom);

/** A page with a tree: `played` is what the 3D tree was told, `sent` what went to the real one. */
function openPage({ flashing = true, isReal = true } = {}) {
  memory.set({ onlyHere: false, tuned: {} });
  const page = { played: [], sent: [], said: [], heard: [], isOwn: true, isStill: false, refuses: null };
  const view = { play: (effect, params, options) => page.played.push([effect.id, params, options]), seconds: () => 5 };
  const connection = {
    can: { tree: isReal },
    async show(id, params) {
      if (page.refuses) throw Object.assign(new Error('refused'), { reason: page.refuses });
      page.sent.push([id, params]);
    },
  };
  page.state = { show: { id: null, params: {}, seconds: 0, fade_s: 1 }, flashing };
  const realTree = {
    connection,
    going: null,
    plays: () => connection.can.tree,
    mustNotFlash: () => page.state.flashing === false,
    get state() {
      return page.state;
    },
  };
  const news = (page.news = announcer());
  const picture = { isOwn: () => page.isOwn };
  news.listen((what, { show, why } = {}) => page.heard.push([what, show?.id, why]));
  page.screenOwner = openScreenOwner({ news, current: () => page.current });
  page.current = openCurrentShow({
    view,
    realTree,
    picture,
    news,
    say: key => page.said.push(key),
    screenOwner: () => page.screenOwner,
    isStill: () => page.isStill,
  });
  /** The connection's news. */
  page.follow = changes => {
    const before = page.state;
    page.state = { ...before, ...changes, show: { ...before.show, params: {}, ...changes.show } };
    page.current.follow(page.state, before);
  };
  return page;
}

test('what is chosen plays on the screen and on the real tree', async () => {
  const page = openPage();
  assert.equal(await page.current.choose('candles'), true);
  assert.equal(page.current.show.id, 'candles');
  assert.equal(page.played.at(-1)[0], 'candles');
  assert.deepEqual(page.sent, [['candles', {}]]);
  page.current.change({ count: 9 });
  assert.deepEqual(page.sent.at(-1), ['candles', { count: 9 }]);
  await page.current.choose('aurora_3d');
  await page.current.choose('candles');
  assert.deepEqual(page.current.show.params, { count: 9 }, 'the changes last made to it come along');
  assert.equal(await page.current.play('nothing_like_it', {}), false);
  assert.equal(page.current.show.id, 'candles');
});

test('only here: the real tree is left alone, and not followed', async () => {
  const page = openPage();
  await page.current.choose('candles');
  page.current.together(false);
  assert.equal(page.current.isInStep(), false);
  await page.current.choose('aurora_3d');
  page.follow({ show: { id: 'velvet' } });
  assert.equal(page.sent.length, 1);
  assert.equal(page.current.show.id, 'aurora_3d');
  page.current.together(true);
  page.follow({ show: { id: 'velvet' } });
  assert.equal(page.current.show.id, 'velvet');
  assert.deepEqual(page.heard.at(-1), ['plays', 'velvet', 'followed']);
});

test('a link plays on the screen only, and keeps the name it came with', async () => {
  const page = openPage();
  await page.current.playLinked('aurora_3d', { fold_s: 4.2 }, { name: 'Ice', blend: 0 });
  assert.equal(page.current.show.name, 'Ice');
  assert.equal(page.current.isInStep(), false);
  assert.equal(page.sent.length, 0);
  assert.equal(memory.get('onlyHere'), false, 'the next visit is not about that link');
});

test('the screen does not follow while it stands still, and a visit begins with something to see', () => {
  const page = openPage();
  page.current.follow(page.state, null);
  assert.equal(page.current.show.id, FIRST);
  page.isStill = true;
  page.follow({ show: { id: 'velvet' } });
  assert.equal(page.current.show.id, FIRST);
  page.isStill = false;
  page.follow({ show: { id: 'velvet' } });
  assert.equal(page.current.show.id, 'velvet');
  page.follow({ show: { id: null } });
  assert.equal(page.current.show.id, null);
});

test('when nothing may flash, a flashing one is refused, by the page and by the real tree', async () => {
  const flashing = shows().find(show => show.flashes).id;
  const page = openPage({ flashing: false });
  await page.current.choose('candles');
  assert.equal(await page.current.choose(flashing), false);
  assert.equal(page.current.show.id, 'candles');
  assert.equal(page.said.at(-1), 'ui.no_flashing');
  // The real tree says no as well, and that is told like that.
  page.refuses = 'flashing';
  await page.current.tellTree();
  assert.equal(page.said.at(-1), 'ui.no_flashing');
  page.refuses = 'elsewhere';
  await page.current.tellTree();
  assert.equal(page.said.at(-1), 'ui.tree_refused');
});

test('a change that flashes is taken back, and whoever holds the slider keeps it', async () => {
  fakePage();
  await i18n.need('tuning');
  const page = openPage({ flashing: false });
  await page.current.choose('fireflies_3d');
  // The panel with the colours and the tempo, as it hears of the current show on the page (shell/panel-api.js).
  const watchers = announcer();
  page.news.listen((what, { show, why } = {}) => {
    if (what === 'plays' || what === 'saved') watchers.tell(show, why);
  });
  const show = { now: () => page.current.show, change: page.current.change, watch: watchers.listen };
  const box = element('div');
  tuning.open(box, { connection: { can: {} }, page: { show }, t: i18n.t });
  const tempo = () => box.querySelectorAll('input').find(input => input.type === 'range');

  const held = tempo();
  held.focus();
  held.value = '2';
  held.oninput();
  assert.ok(Object.keys(page.current.show.params).length, 'the panel shows it at once');
  const sentBefore = page.sent.length;
  while (page.heard.at(-1)[2] !== 'flashing') await settled();
  assert.deepEqual([page.current.show.params, page.said.at(-1)], [{}, 'ui.no_flashing']);
  assert.equal(page.sent.length, sentBefore, 'the real tree has heard nothing of it');
  assert.equal(Number(tempo().value), 1);
  assert.notEqual(tempo(), held, 'the controls were made anew');
  assert.equal(document.activeElement, tempo());
});

test('of two that are chosen one after the other the later one counts', async () => {
  const page = openPage({ flashing: false });
  setOwn({ profiles: [{ id: 'p-1', name: 'Not measured', effect: 'velvet', params: { turns: 3 } }] });
  const first = page.current.play('p-1', {});
  const second = page.current.choose('candles');
  assert.equal(await first, false);
  assert.equal(await second, true);
  assert.equal(page.current.show.id, 'candles');
  setOwn({});
});

test('a profile that is removed goes on as its effect, with the same settings', async () => {
  const page = openPage();
  setOwn({ profiles: [{ id: 'p-1', name: 'Mine', effect: 'velvet', params: { turns: 3 }, flashes: false }] });
  await page.current.play('p-1', {});
  setOwn({});
  assert.equal(find('p-1'), null);
  page.follow({ show: { id: 'velvet', params: { turns: 3 } } });
  assert.equal(page.current.show.id, 'velvet');
  assert.deepEqual(page.current.show.params, { turns: 3 });
  assert.deepEqual(page.heard.at(-1), ['plays', 'velvet', 'renewed'], 'nobody chose that');
});

test('a tool that borrows the screen covers what is chosen elsewhere, and gives it back', async () => {
  const page = openPage();
  const told = [];
  const guest = { name: () => 'Map', left: () => told.push('left') };
  await page.current.choose('candles');
  page.screenOwner.borrow(guest);
  const before = page.played.length;
  page.follow({ show: { id: 'velvet' } });
  // The map stays on the screen.
  assert.equal(page.current.show.id, 'velvet');
  assert.equal(page.played.length, before);
  page.screenOwner.borrow(null);
  assert.equal(page.played.at(-1)[0], 'velvet');
  assert.deepEqual(told, ['left']);
  assert.equal(page.heard.at(-1)[0], 'returned');
});

test('a tool makes room for what is chosen, but stands aside until it is closed', async () => {
  const page = openPage();
  const tool = { name: () => 'Editor' };
  const closed = [];
  const program = { name: () => 'Program', passing: true, close: () => closed.push('program') };
  page.screenOwner.borrow(tool);
  await page.current.choose('candles');
  assert.equal(page.screenOwner.guest, null);
  assert.equal(page.screenOwner.aside, tool);
  assert.equal(page.played.at(-1)[0], 'candles');
  page.screenOwner.borrow(program);
  assert.equal(page.screenOwner.guest, program);
  assert.equal(page.screenOwner.aside, tool);
  await page.current.choose('velvet');
  assert.equal(page.screenOwner.guest, null);
  assert.equal(page.screenOwner.aside, tool);
  assert.deepEqual(closed, ['program'], 'nobody else would end it');
  page.screenOwner.borrow(null);
  assert.equal(page.screenOwner.aside, null);
  await settled();
});
