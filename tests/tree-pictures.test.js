/* What covers the show on the real tree, on its way to the 3D tree of the page: what the
 * server says of it, and when the page asks for it. With a made-up clock; through a real server
 * and a browser: tree-pictures.real.js. How it gets there: event-channel-server.test.js and
 * event-channel.test.js.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { openHeardTopic, openPictureTopic } from '../server/inputs/tree-topics.js';
import { announcer } from '../frontend/data/announcer.js';
import { KINDS, messageOf, openMessages } from '../shared/event-messages.js';

test('byte for byte they are those of version 1.1.0: a page that is open for long meets a newer server', () => {
  const pictures = openPictureTopic({ clock: () => 2.5 }), heard = openHeardTopic({ clock: () => 2.5 });
  const hex = topic => Buffer.from(topic.ask()).toString('hex');
  const AT = '0000000000000440'; // 2.5
  assert.equal(hex(pictures), `0200000008000000${AT}000000000000c03f`, 'it rests 0 s, and fades in 1.5');
  pictures.hear({ parts: [{ rgb: Buffer.of(1, 2, 3).toString('base64') }, { rgb: Buffer.of(4, 5, 6).toString('base64') }] });
  assert.equal(hex(pictures), `0100000006000000${AT}010203040506`);
  heard.hear([{ at: 2.5 }]);
  assert.equal(hex(heard), `040000000c000000${AT}${Buffer.from('[{"at":2.5}]').toString('hex')}`);
  assert.equal(Buffer.from(messageOf({ kind: KINDS.alive, made_s: 2.5 })).toString('hex'), `0000000000000000${AT}`);
  assert.deepEqual([KINDS.sound, KINDS.lightShow], [3, 5]);
});

test('a page that comes when nothing covers the show hears so: it may still show the last picture of before', () => {
  const pictures = openPictureTopic({ clock: () => 100 });
  const heardFirst = () => {
    const heard = [];
    pictures.watch(message => heard.push(...openMessages()(message)))();
    return heard;
  };
  assert.deepEqual(heardFirst().map(({ kind }) => kind), [KINDS.end]);
  const parts = [Buffer.of(1, 0, 0), Buffer.of(0, 1, 0)].map(rgb => ({ rgb: rgb.toString('base64') }));
  pictures.hear({ parts });
  assert.deepEqual(heardFirst().map(({ kind, bytes }) => [kind, ...bytes]), [[KINDS.picture, 1, 0, 0, 0, 1, 0]], 'string after string');
  pictures.hear({ end: { rest_s: 0, fade_s: 1 } });
  assert.deepEqual(heardFirst().map(({ kind }) => kind), [KINDS.end]);
});

/** The page around it, as far as it matters. */
async function pageAround() {
  const listeners = [];
  globalThis.document = { hidden: false, addEventListener: (_, tell) => listeners.push(tell) };
  const { openTreePictures } = await import('../frontend/shell/tree-pictures.js');
  const now = { seen: [], see: null, asked: 0, isStill: false, isInStep: true };
  const news = announcer();
  const states = announcer();
  const connection = {
    watchPictures(see) {
      now.asked++;
      now.see = see;
      return () => (now.see = null);
    },
  };
  const realTree = { connection, state: { received: { shown: false } }, going: null, plays: () => true, listen: states.listen };
  const view = {
    isInSight: true,
    watchSight: tell => (now.sight = tell),
    cover: bytes => now.seen.push(bytes) > 0,
    uncover: how => now.seen.push(how),
  };
  const screenOwner = { guest: null };
  const pictures = openTreePictures({
    view, realTree, news, screenOwner, current: { isInStep: () => now.isInStep }, isStill: () => now.isStill,
  });
  return Object.assign(now, {
    news, view, screenOwner, pictures,
    say(state) {
      realTree.state = { ...realTree.state, ...state };
      states.tell();
    },
    hide(isHidden) {
      globalThis.document.hidden = isHidden;
      for (const tell of listeners) tell();
    },
  });
}

test('the page asks only while there may be something to see, and somebody looks', async () => {
  const page = await pageAround();
  const isAsking = () => page.see !== null;
  assert.equal(isAsking(), false);
  page.say({ received: { shown: true } });
  assert.equal(isAsking(), true);
  page.say({ received: { shown: false } });
  assert.equal(isAsking(), false);
  page.say({ received: { shown: true } });
  const { asked } = page;
  page.say({});
  assert.equal(page.asked, asked, 'one question is enough');
  const changes = [
    [() => page.hide(true), () => page.hide(false)],
    [() => (page.view.isInSight = false), () => (page.view.isInSight = true)],
    [() => (page.isStill = true), () => (page.isStill = false)],
    [() => (page.isInStep = false), () => (page.isInStep = true)],
    [() => (page.screenOwner.guest = {}), () => (page.screenOwner.guest = null)],
  ];
  for (const [away, back] of changes) {
    away();
    page.pictures.follow();
    assert.equal(isAsking(), false);
    back();
    page.pictures.follow();
    assert.equal(isAsking(), true);
  }
});

test('they end as softly as on the lights, and what is chosen here is seen at once', async () => {
  const page = await pageAround();
  page.say({ received: { shown: true } });
  const picture = { bytes: Uint8Array.of(1) };
  page.see(picture);
  page.see({ rest_s: 0.8, fade_s: 2 });
  page.see({ rest_s: 0, fade_s: 1.5 });
  assert.deepEqual(page.seen, [picture.bytes, { rest_s: 0.8, fade_s: 2 }]);
  page.see(picture);
  page.seen.length = 0;
  page.news.tell('chosen');
  page.see(picture); // it was on its way
  assert.deepEqual(page.seen, [{ rest_s: 0, fade_s: 1 }]);
});
