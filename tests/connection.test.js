/* The page's connection in its two forms, with a made-up browser around it. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { storageIn } from './help/fake-page.js';
import { eventually, pause, settled } from './help/wait.js';

const stored = new Map();
globalThis.localStorage = storageIn(stored);
globalThis.document = {
  hidden: false,
  addEventListener(what, then) {
    this.look = then;
  },
};
const { connect } = await import('../frontend/data/connection.js');
const { find, shows } = await import('../effects/engine/catalogue/catalogue.js');

const METHODS = [
  'backup',
  'broker',
  'can',
  'endMoment',
  'favourite',
  'layout',
  'lights',
  'live',
  'next',
  'remove',
  'rotate',
  'saveClip',
  'saveGroup',
  'saveMicrophone',
  'saveProfile',
  'saveRecipe',
  'scan',
  'setPassword',
  'show',
  'signOut',
  'timetable',
  'watch',
];
const at = address => {
  globalThis.location = new URL(address);
};
const noFetch = () => {
  throw new Error('asked for something');
};

test('on GitHub Pages it works without asking anybody', async () => {
  globalThis.fetch = noFetch;
  at('https://someone.github.io/fairytree/');
  assert.equal((await connect()).can.tree, false);
  at('https://fairytree.app/play/');
  const connection = await connect();
  const heard = [];
  assert.deepEqual(Object.keys(connection).sort(), METHODS);
  assert.equal(connection.can.tree, false);
  connection.watch(s => heard.push(s));
  assert.equal(heard[0].show.id, 'blades', 'a visit starts with something to see');
  await connection.show('candles', {});
  await pause(30);
  await connection.show('candles', { count: 20 });
  assert.deepEqual(heard.at(-1).show.params, { count: 20 });
  assert.ok(heard.at(-1).show.seconds >= 0.02, 'tuning does not start the effect over');
  await connection.favourite('candles', true);
  assert.deepEqual(heard.at(-1).favourites, ['candles']);
  await connection.favourite('candles', false);
  assert.deepEqual(heard.at(-1).favourites, []);
  assert.equal(heard.length, 5);
});

test('the browser remembers, and rotation goes on to another favourite', async () => {
  const connection = await connect();
  let state;
  connection.watch(s => {
    state = s;
  });
  assert.equal(state.show.id, 'candles');
  await connection.favourite('aurora', true);
  await connection.favourite('galaxy', true);
  await connection.rotate(true); // candles is no favourite: it gives way at once
  await pause(30);
  assert.ok(['aurora', 'galaxy'].includes(state.show.id));
  assert.ok(state.next_s >= 119);
  await connection.rotate(false);
});

test('in the browser: profiles, groups and brightness, without a server', async () => {
  const connection = await connect();
  let state;
  connection.watch(s => {
    state = s;
  });
  assert.deepEqual(
    state.groups.map(g => g.id),
    ['favourites', 'g-calm', 'g-party', 'g-night'],
  );
  await connection.show('candles', { count: 20 });
  const settings = { ...find('candles').effect.defaults, count: 20 };
  const saved = await connection.saveProfile({ name: ' Many  candles ', effect: 'candles', params: settings });
  // It goes on as the profile.
  assert.equal(state.show.id, saved);
  assert.deepEqual(state.show.params, {});
  assert.equal(find(saved).name, 'Many candles');
  assert.deepEqual(find(saved).params, { count: 20 });
  assert.ok(shows().findIndex(s => s.id === saved) === shows().findIndex(s => s.id === 'candles') + 1);
  await connection.show(saved, { count: 9 });
  await connection.saveProfile({ id: saved, params: { ...settings, count: 9 } });
  assert.deepEqual(find(saved).params, { count: 9 });
  assert.deepEqual(state.show.params, {});
  const group = await connection.saveGroup({ name: 'Ours', shows: ['aurora', saved] });
  await connection.favourite(saved, true);
  await connection.remove(saved);
  // The picture stays.
  assert.equal(state.show.id, 'candles');
  assert.deepEqual(state.show.params, { count: 9 });
  assert.equal(find(saved), null);
  assert.deepEqual(state.groups.at(-1), { id: group, name: 'Ours', shows: ['aurora'] });
  assert.ok(!state.favourites.includes(saved));
  await assert.rejects(connection.remove('favourites'));
  await assert.rejects(connection.saveProfile({ name: '', effect: 'candles', params: {} }));
  await assert.rejects(connection.saveProfile({ name: 'x', effect: 'nonsense', params: {} }));
  await connection.lights({ brightness: 40 });
  assert.equal(state.brightness, 40);
  await connection.lights({ on: false });
  assert.equal(state.show.id, null);
  await connection.lights({ on: true });
  assert.deepEqual(state.show.params, { count: 9 });
  await connection.lights({ flashing: false });
  await assert.rejects(connection.show('disco', {}), { reason: 'flashing' });
  await connection.lights({ flashing: true });
  await connection.show('disco', {});
  await connection.lights({ flashing: false });
  assert.notEqual(state.show.id, 'disco');
  await connection.lights({ on: false });
  (await connect()).watch(s => {
    state = s;
  });
  assert.notEqual(state.show.id, null, 'a visit starts with something to see');
});

test('in the browser: if nothing may flash, what was tuned until it flashes does not come back', async () => {
  const wild = { cross_s: 1.125 };
  const states = [];
  const connection = await connect();
  connection.watch(s => states.push(s));
  await connection.lights({ flashing: true });
  await connection.show('blades', wild);
  await connection.lights({ on: false });
  await connection.lights({ flashing: false });
  states.length = 0;
  await connection.lights({ on: true });
  await eventually('it is taken off', () => states.at(-1).stopped === 'blades');
  // The same after a reload.
  await connection.lights({ flashing: true });
  await connection.show('blades', wild);
  const again = await connect();
  await connection.lights({ flashing: false });
  (await connect()).watch(s => states.push(s));
  again.watch(s => states.push(s));
  await eventually('it is looked at', () => states.at(-1).stopped === 'blades');
  assert.ok(states.filter(s => !s.flashing).every(s => s.show.id !== 'blades' || !s.show.params.cross_s));
  await connection.lights({ flashing: true });
});

test('in the browser: an effect of the lab is played, saved, changed and removed', async () => {
  const connection = await connect();
  const recipe = { name: 'My lake', mood: 'calm', layers: [{ block: 'rings', size: 1.5 }] };
  let state;
  await connection.lights({ flashing: true });
  connection.watch(s => {
    state = s;
  });
  await connection.show('r-new', { recipe: { ...recipe, id: 'r-new' } });
  const saved = await connection.saveRecipe({ ...recipe, id: 'r-hearth' });
  assert.notEqual(saved, 'r-hearth', 'ours cannot be replaced');
  assert.equal(state.show.id, saved);
  assert.deepEqual(state.show.params, {});
  assert.equal(find(saved).name, 'My lake');
  assert.equal(find(saved).effect.mood, 'calm');
  assert.equal(shows()[0].id, saved);
  await connection.favourite(saved, true);
  assert.equal(await connection.saveRecipe({ ...recipe, id: saved, name: 'Pond' }), saved);
  assert.equal(find(saved).name, 'Pond');
  await assert.rejects(connection.saveRecipe({ name: 'x', layers: [] }));
  await connection.remove(saved);
  // The picture stays.
  assert.equal(state.show.id, 'r-new');
  assert.equal(state.show.params.recipe.layers[0].size, 1.5);
  assert.equal(find(saved), null);
  assert.equal(state.favourites.includes(saved), false);
});

test('in the browser: the next one of the group at once, with a full turn', async () => {
  const connection = await connect();
  let state;
  connection.watch(s => {
    state = s;
  });
  const { id } = state.show;
  await connection.next();
  assert.equal(state.show.id, id, 'nobody takes turns');
  await connection.rotate(true, 'g-calm');
  await pause(30);
  const first = state.show.id;
  await connection.next();
  assert.notEqual(state.show.id, first);
  assert.ok(state.groups.find(g => g.id === 'g-calm').shows.includes(state.show.id));
  assert.ok(state.next_s >= 119);
  assert.equal(state.by_timetable, false);
  await connection.rotate(false);
});

test('?demo leaves a server alone, and without a server it is the demo', async () => {
  at('http://localhost:1234/?demo');
  globalThis.fetch = noFetch;
  assert.equal((await connect()).can.tree, false);
  at('http://localhost:1234/');
  globalThis.fetch = async () => ({ ok: false, status: 404 });
  assert.equal((await connect()).can.tree, false);
});

// ------------------------------------------------------------ with a server
/** A server whose answers wait until the test lets them go, one by one. */
function madeUp() {
  at('http://localhost:1234/');
  const real = { driver: 'govee', ok: true };
  const server = {
    state: {
      show: { id: 'candles', params: {} },
      shown_s: 5,
      favourites: [],
      rotate: false,
      players: true,
      strings: [real],
    },
    asked: [],
    open: [],
    slow: false,
    down: false,
    status: 200,
  };
  globalThis.fetch = async (path, { method = 'GET', body } = {}) => {
    if (server.down) throw new TypeError('no network');
    server.asked.push(`${method} ${path.slice(4)}${body ? ' ' + body : ''}`);
    // It does what it is told when it is asked; only the answer takes its time.
    if (path === 'api/show') {
      const { id, params } = JSON.parse(body);
      if (id !== server.state.show.id) server.state.shown_s = 0;
      server.state.show = { id, params };
      server.state.moment = null;
    }
    if (path === 'api/favourite' && server.stars) server.state.favourites = [JSON.parse(body).id];
    const said =
      path === 'api/state' && server.stars && server.slow
        ? JSON.stringify({ ...server.state, favourites: [] })
        : JSON.stringify(server.state);
    const { status } = server;
    if (server.slow) await new Promise(go => server.open.push(go));
    return { ok: status === 200, status, json: async () => JSON.parse(said) };
  };
  return server;
}
async function joined() {
  const connection = await connect();
  const heard = [];
  connection.watch(s =>
    heard.push({
      id: s.show.id,
      params: s.show.params,
      seconds: s.show.seconds,
      answers: s.answers,
      favourites: s.favourites,
      moment: s.moment,
    }),
  );
  await settled();
  return { connection, heard };
}
// Its questions go on by themselves; the tests end when they are done.
const leave = () => {
  globalThis.document.hidden = true;
};
const arrive = () => {
  globalThis.document.hidden = false;
};

test('it knows for how long the show has been on, whatever the clocks say', async () => {
  arrive();
  const server = madeUp();
  const { connection, heard } = await joined();
  assert.deepEqual(Object.keys(connection).sort(), [...METHODS, 'lightShows', 'setup', 'sendSound', 'watchHeard', 'watchPictures', 'watchSound'].sort());
  assert.ok(connection.can.tree);
  assert.ok(connection.can.password);
  assert.ok(Math.abs(heard.at(-1).seconds - 5) < 0.2);
  server.state.strings = [{ driver: 'simulated' }];
  await connection.favourite('sea', true);
  assert.equal(connection.can.tree, false, 'made-up strings are no real tree');
  leave();
});

test('a choice ends what is there for a moment, at once and whatever older answers say', async () => {
  arrive();
  const server = madeUp();
  server.state.moment = { left_s: 20, covers: true };
  const { connection, heard } = await joined();
  assert.ok(heard.at(-1).moment.left_s > 19);
  server.slow = true;
  const star = connection.favourite('sea', true);
  await eventually('an older answer waits', () => server.open.length === 1);
  heard.length = 0;
  const choice = connection.show('storm');
  server.open[0]();
  await star;
  assert.ok(heard.length > 0 && heard.every(({ moment }) => moment === null), JSON.stringify(heard));
  server.slow = false;
  await eventually('the choice waits', () => server.open.length === 2);
  server.open[1]();
  await choice;
  assert.equal(heard.at(-1).moment, null);
  leave();
});

test('two quick choices over a slow network: the screen never goes back', async () => {
  arrive();
  const server = madeUp();
  const { connection, heard } = await joined();
  server.slow = true;
  connection.show('galaxy');
  const second = connection.show('storm');
  heard.length = 0;
  const stars = connection.favourite('sea', true);
  await eventually('two answers wait', () => server.open.length === 2);
  server.open[1]();
  await settled(); // the star's answer still says galaxy
  server.open[0]();
  server.slow = false;
  await Promise.all([second, stars]);
  assert.deepEqual(
    server.asked.filter(a => a.includes('show')),
    ['POST show {"id":"galaxy","params":{}}', 'POST show {"id":"storm","params":{}}'],
  );
  assert.ok(heard.length, JSON.stringify(heard));
  assert.ok(
    heard.every(s => s.id === 'storm'),
    JSON.stringify(heard),
  );
  leave();
});

test('while tuning only the newest is sent, and nothing older is heard', async () => {
  arrive();
  const server = madeUp();
  const { connection, heard } = await joined();
  server.asked.length = 0;
  server.slow = true;
  const all = [1, 2, 3, 4, 5].map(count => connection.show('candles', { count }));
  heard.length = 0;
  await eventually('one answer waits', () => server.open.length === 1);
  server.slow = false;
  server.open[0]();
  await Promise.all(all);
  assert.deepEqual(server.asked, [
    'POST show {"id":"candles","params":{"count":1}}',
    'POST show {"id":"candles","params":{"count":5}}',
  ]);
  assert.ok(
    heard.every(s => s.params.count === 5 && s.seconds > 4.9),
    JSON.stringify(heard),
  );
  leave();
});

test('a server that went away: it says so, keeps what it knew, and gets the newest choice when it is back', async () => {
  arrive();
  const server = madeUp();
  const { connection, heard } = await joined();
  await connection.favourite('sea', true);
  server.down = true;
  connection.show('galaxy');
  const last = connection.show('storm');
  await eventually('it says that nobody answers', () => heard.at(-1).answers === false);
  assert.equal(heard.at(-1).id, 'storm');
  assert.deepEqual(heard.at(-1).favourites, []);
  await assert.rejects(connection.rotate(true));
  server.asked.length = 0;
  server.down = false;
  await last;
  assert.ok(heard.at(-1).answers);
  assert.deepEqual(
    server.asked.filter(a => a.includes('show')),
    ['POST show {"id":"storm","params":{}}'],
  );
  assert.equal(server.state.show.id, 'storm');
  leave();
});

test('a profile is saved after the choice that is still on its way', async () => {
  arrive();
  const server = madeUp();
  const { connection } = await joined();
  server.state.saved = 'p-1';
  server.slow = true;
  connection.show('candles', { count: 9 });
  const saved = connection.saveProfile({ name: 'Mine', effect: 'candles', params: { count: 9 } });
  await eventually('one answer waits', () => server.open.length === 1);
  assert.ok(!server.asked.some(a => a.includes('profile')));
  server.slow = false;
  server.open[0]();
  assert.equal(await saved, 'p-1');
  leave();
});

test('what was changed is known at once, also if a question overtook it', async () => {
  arrive();
  const server = madeUp();
  const { connection, heard } = await joined();
  server.stars = server.slow = true;
  const star = connection.favourite('sea', true);
  document.hidden = false;
  globalThis.document.look(); // the page asks again
  await eventually('two answers wait', () => server.open.length === 2);
  server.state.favourites = [];
  server.open[1]();
  await settled();
  server.slow = false;
  server.open[0]();
  await star;
  assert.deepEqual(heard.at(-1).favourites, ['sea']);
  leave();
});

test('one step back while a group takes turns says so, and the time left runs on between two answers', async () => {
  arrive();
  const server = madeUp();
  server.state.rotate = true;
  server.state.next_s = 100;
  const connection = await connect();
  let state;
  connection.watch(s => {
    state = s;
  });
  await pause(150);
  assert.ok(state.next_s < 100 && state.next_s > 95);
  await connection.show('galaxy', {}, { goOn: true });
  assert.ok(server.asked.includes('POST show {"id":"galaxy","params":{},"go_on":true}'));
  server.asked.length = 0;
  server.slow = true;
  const chosen = connection.show('storm');
  const next = connection.next();
  await eventually('one answer waits', () => server.open.length === 1);
  assert.ok(!server.asked.some(a => a.includes('next')), 'the choice comes first');
  server.slow = false;
  server.open[0]();
  await chosen;
  await next;
  assert.equal(server.asked.at(-1), 'POST next {}');
  leave();
});

test('a refused choice is given up, and the tree has the last word', async () => {
  arrive();
  const server = madeUp();
  const { connection, heard } = await joined();
  server.status = 400;
  const refused = assert.rejects(connection.show('nonsense'));
  await refused;
  server.status = 200;
  server.state.show = { id: 'candles', params: {} };
  await eventually('the tree has the last word', () => heard.at(-1).id === 'candles');
  leave();
});

test('when a password was set meanwhile, the page makes room for the sign-in page', async () => {
  arrive();
  const server = madeUp();
  const { connection } = await joined();
  let reloaded = 0;
  globalThis.location = {
    pathname: '/',
    reload() {
      reloaded++;
    },
  };
  server.status = 401;
  connection.show('storm');
  await eventually('the page is loaded again', () => reloaded > 0);
  leave();
});

test('in Home Assistant the page stays when it is shut out, and goes on when it is let in again', async () => {
  arrive();
  const server = madeUp();
  const { connection } = await joined();
  let state;
  connection.watch(now => {
    state = now;
  });
  let reloaded = 0;
  globalThis.location = {
    pathname: '/api/hassio_ingress/made-up/',
    reload() {
      reloaded++;
    },
  };
  server.status = 401;
  const chosen = connection.show('storm');
  await eventually('it says so', () => state.isShutOut && !state.answers);
  server.status = 200;
  await chosen;
  assert.equal(server.state.show.id, 'storm', 'what was tapped meanwhile is not lost');
  assert.deepEqual([state.answers, state.isShutOut], [true, false]);
  assert.equal(reloaded, 0);
  leave();
});
