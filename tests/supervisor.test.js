/* When the supervisor asks, looks, waits and gives up, to the second, in a
 * pretended world. With real processes and sockets: supervisor.real.js and
 * resilience.real.js.
 */
import assert from 'node:assert/strict';
import test, { beforeEach } from 'node:test';
import { driver, pass, world } from './help/pretended-world.js';
import { withFound } from '../shared/same-lights.js';

const { withTimeouts } = await import('../player/drivers/_timeouts.js');
const { openSupervisor } = await import('../player/supervisor/supervisor.js');
const drivers = withTimeouts([driver]);

const ENTRIES = [
  { name: '', driver: 'pretended', id: 'one', address: '192.0.2.1', leds: 100 },
  { name: '', driver: 'pretended', id: 'two', address: '192.0.2.2', leds: 100 },
];
let entries; // as whoever keeps them has them: with what was found out
let one;
let began; // when everything was well
beforeEach(() => {
  one = { id: 'one', address: '192.0.2.1', isOn: true, showsFrames: true, loses: 0 };
  Object.assign(world, { heard: [], players: [], lamps: [one, { ...one, id: 'two', address: '192.0.2.2' }] });
  Object.assign(world, { namesLost: 0, users: {} });
});
/** A supervisor that has everything well, and nothing written down yet. */
async function started(options = {}, strings = ENTRIES) {
  entries = strings;
  const supervisor = openSupervisor(strings, {
    drivers,
    show: { id: 'candles', start: 1 },
    found(what) {
      entries = withFound(entries, what);
    },
    ...options,
  });
  await pass(12);
  assert.ok(supervisor.state().every(string => string.playing));
  began = world.time;
  world.heard = [];
  return supervisor;
}
const addresses = () => entries.map(({ address }) => address);
/** When something happened, in seconds since everything was well. */
const timesOf = what =>
  world.heard.filter(event => event.what.includes(what)).map(({ at }) => Number((at - began).toFixed(1)));
const isWell = supervisor => supervisor.state().map(({ ok }) => ok);
async function closed(supervisor) {
  const done = supervisor.close();
  await pass(5);
  await done;
}
const latest = n => world.players.filter(player => player.n === n).at(-1);

test('a power cut: given up on after three questions, looked for after growing pauses, and back at once', async () => {
  const supervisor = await started();
  Object.assign(one, { isOn: false, showsFrames: false });
  await pass(60);
  assert.deepEqual(timesOf('no answer'), [10.9]);
  assert.deepEqual(timesOf('looks everywhere'), [10.9, 17.9, 28.9, 41.9, 54.9]);
  assert.deepEqual(isWell(supervisor), [false, true], 'the other one goes on');

  one.isOn = true;
  await pass(15);
  const [back] = timesOf('back');
  assert.ok(back > 60 && back < 70, `${back}`);
  const [told] = timesOf('lights started');
  assert.ok(told - back < 0.4, `${told}: it is told soon to show our frames`);
  assert.deepEqual(latest(1).news.at(-1), { start: true }, 'and its player hears of it');
  assert.deepEqual([isWell(supervisor), timesOf('player started')], [[true, true], []]);
  await closed(supervisor);
});

test('lights that answer and never show the picture: started a few times, then it is said, until they do', async () => {
  const supervisor = await started();
  const seen = () => [supervisor.state()[0]].map(({ ok, detail }) => [ok, detail])[0];
  Object.assign(one, { showsFrames: false, refuses: true });
  await pass(12);
  assert.deepEqual(seen(), [true, ''], 'once is no reason to say anything');
  await pass(60);
  assert.deepEqual(seen(), [true, 'not shown']);
  assert.ok(timesOf('lights started').length > 3, 'it is tried again all the same');
  one.refuses = false;
  await pass(30);
  assert.deepEqual(seen(), [true, '']);
  await closed(supervisor);
});

test('what keeps lights dark that are well is said, and once in the log', async () => {
  const supervisor = await started();
  one.says = { detail: 'switched off' };
  await pass(30);
  assert.deepEqual([supervisor.state()[0].detail, isWell(supervisor)], ['switched off', [true, true]]);
  assert.equal(timesOf('switched off').length, 1);
  one.says = undefined;
  await pass(10);
  assert.equal(supervisor.state()[0].detail, '');
  await closed(supervisor);
});

test('lights that never answer play, and nobody pretends to know that they are well', async () => {
  one.says = { ready: undefined, unsure: true };
  const supervisor = await started();
  const [silent, other] = supervisor.state();
  assert.deepEqual([silent.ok, silent.unsure, silent.seen], [true, true, null]);
  assert.equal(silent.playing, true);
  assert.equal('unsure' in other, false);
  await closed(supervisor);
});

test('two answers that get lost are nothing', async () => {
  const supervisor = await started();
  one.loses = 2;
  await pass(30);
  const said = world.heard.filter(({ what }) => what.startsWith('[string'));
  assert.deepEqual([said, isWell(supervisor), supervisor.state()[0].lost], [[], [true, true], 2]);
  await closed(supervisor);
});

test('a new address is told, once', async () => {
  const supervisor = await started();
  one.address = '192.0.2.9';
  await pass(30);
  assert.equal(timesOf('found at a new address').length, 1);
  assert.equal(latest(1).news.at(-1).config.address, '192.0.2.9', 'its player goes there, too');
  assert.deepEqual([isWell(supervisor), addresses()], [[true, true], ['192.0.2.9', '192.0.2.2']]);
  await closed(supervisor);
});

test('two strings that swapped their addresses: nothing is sent to the wrong one', async () => {
  const supervisor = await started();
  const [, two] = world.lamps;
  [one.address, two.address] = [two.address, one.address];
  await pass(100);
  const [noticed] = timesOf('another string');
  assert.ok(noticed <= 60, `noticed after ${noticed} s: once a minute it is asked who is there`);
  const { news } = latest(1);
  const heldAt = news.findIndex(({ hold }) => hold === true);
  assert.ok(heldAt >= 0 && heldAt < news.findIndex(({ config }, i) => i > 0 && config));
  assert.deepEqual(addresses(), ['192.0.2.2', '192.0.2.1']);
  assert.deepEqual(isWell(supervisor), [true, true]);
  await closed(supervisor);
});

test('swapped just after the set-up, and nobody could say who is who: soon no two play on one string', async () => {
  const [, two] = world.lamps;
  [one.address, two.address] = [two.address, one.address];
  const supervisor = openSupervisor(ENTRIES, { drivers, show: { id: 'candles', start: 1 } });
  // Those of the first string all get lost, so what is there is taken for it; the second one then hears the truth.
  world.namesLost = 5;
  const places = () => world.players.map(({ news }) => news.findLast(({ config }) => config)?.config.address);
  await pass(25);
  assert.deepEqual(places(), ['192.0.2.2', '192.0.2.1']);
  assert.deepEqual(isWell(supervisor), [true, true]);
  await closed(supervisor);
});

test('a player that crashes again and again waits longer every time, until it has played for a while', async () => {
  const supervisor = await started();
  const crash = async () => {
    latest(1).end(1);
    await pass(9);
  };
  for (let i = 0; i < 4; i++) await crash();
  await pass(30);
  await crash();
  const pauses = world.heard.map(({ what }) => /starting again in (\d+) s/.exec(what)?.[1]).filter(Boolean);
  assert.deepEqual(pauses, ['1', '2', '4', '8', '1']);
  assert.equal(world.players.filter(({ n }) => n === 2).length, 1, 'the other one is left alone');
  await closed(supervisor);
});

test('a player that cannot start is told about, as long as it does not play', async () => {
  const supervisor = await started();
  const seen = () => [supervisor.state()[0]].map(({ ok, detail, playing }) => [ok, detail, playing])[0];
  latest(1).end(1);
  await pass(0.5);
  assert.deepEqual(seen(), [true, '', false], 'once may be an accident');
  await pass(0.8);
  latest(1).end(1);
  assert.deepEqual(seen(), [true, 'no player', false]);
  await pass(2.1);
  assert.deepEqual(seen(), [true, 'no player', false], 'it was started, but nobody knows yet whether it plays');
  await pass(2);
  assert.deepEqual(seen(), [true, '', true]);
  latest(1).end(1);
  one.isOn = false;
  await pass(20);
  assert.equal(seen()[1], 'no answer', 'without power that is what counts');
  await closed(supervisor);
});

test('a player that hangs is stopped after twenty seconds of silence', async () => {
  const supervisor = await started();
  latest(2).hangs = true;
  await pass(25);
  assert.deepEqual([timesOf('player hangs').map(Math.floor), timesOf('player started').map(Math.floor)], [[21], [22]]);
  const [greeting] = latest(2).news;
  assert.deepEqual([greeting.show.id, greeting.config.id, greeting.hold], ['candles', 'two', false]);
  await closed(supervisor);
});

test('a driver that never answers counts as lights that do not, and nothing waits for it', async () => {
  const supervisor = await started();
  one.never = true;
  await pass(100);
  assert.deepEqual(isWell(supervisor), [false, true]);
  assert.ok(timesOf('"pretended": health() did not come to an end in 30 s').length >= 3);
  one.never = false;
  await pass(45);
  assert.deepEqual(isWell(supervisor), [true, true]);
  one.never = true;
  await pass(6);
  let isClosed = false;
  const closing = supervisor.close().then(() => (isClosed = true));
  await pass(31);
  assert.ok(isClosed);
  await closing;
});

test('an effect that hangs twice is told about; after five good minutes it may hang once more', async () => {
  const told = [];
  const supervisor = await started({ stuck: code => told.push(code.version) });
  const hang = version => latest(1).emit('message', { stuck: { id: 'own-x', version } });
  hang('v1');
  await pass(301);
  hang('v1');
  assert.deepEqual(told, []);
  await pass(100);
  hang('v1');
  assert.deepEqual(told, ['v1']);
  hang('v2');
  assert.deepEqual(told, ['v1'], 'another version is another effect');
  await closed(supervisor);
});

test('the supervisor gives lights back for a player that hangs or is gone, if nobody wants them', async () => {
  const isGivenBack = () => timesOf('lights given back').length;
  // What becomes of the first string, and how often its lights are given back in its player's place.
  const ends = [
    ['both are taken away', supervisor => supervisor.configure([]), 1],
    ['the other one takes its place', supervisor => supervisor.configure([ENTRIES[1]]), 1],
    ['it only changes its place', supervisor => supervisor.configure([ENTRIES[1], ENTRIES[0]]), 0],
    ['it gets another name', supervisor => supervisor.configure([{ ...ENTRIES[0], name: 'x' }, ENTRIES[1]]), 0],
    ['everything ends', supervisor => closed(supervisor), 1],
  ];
  for (const [what, happens, times] of ends) {
    for (const trouble of ['hangs', 'is gone', 'plays']) {
      const supervisor = await started();
      if (trouble === 'hangs') latest(1).hangs = true;
      await pass(6);
      if (trouble === 'is gone') latest(1).end(1);
      const done = happens(supervisor);
      await pass(6);
      await done;
      assert.equal(isGivenBack(), trouble === 'plays' ? 0 : times, `${what}, its player ${trouble}`);
      await closed(supervisor);
    }
  }
});

/** From now on: what the player of string `n` is told, each with whether the `other` one has ended by then. */
function listen(n, other) {
  const told = [];
  const player = latest(n);
  const { send } = player;
  player.send = news => {
    told.push({ ...news, isFree: !!other.isOver });
    send(news);
  };
  return told;
}

test('lights that move to another place: whoever had them has let go before somebody else plays on them', async () => {
  const supervisor = await started();
  const [first, second] = [listen(1, latest(2)), listen(2, latest(1))];
  const isPlaced = supervisor.configure([ENTRIES[1]]);
  await pass(3);
  await isPlaced;
  assert.deepEqual(second.map(({ hold }) => hold), [true], 'it holds still at once');
  const { config, hold, isFree } = first.find(news => news.config);
  assert.deepEqual([config.id, hold, isFree], ['two', false, true]);
  await closed(supervisor);

  // In a swap, or when one more comes before them, nobody goes. They hold still until they have their new lights.
  one.isOn = true;
  const other = await started();
  const swapped = [listen(1, latest(2)), listen(2, latest(1))];
  const done = other.configure([ENTRIES[1], ENTRIES[0]]);
  assert.deepEqual(swapped.map(([news]) => news?.hold), [true, true]);
  await pass(3);
  await done;
  assert.deepEqual(swapped.map(told => told.findLast(news => news.config).hold), [false, false]);
  await closed(other);
});

test('strings that are changed again right away: one change after the other, and the last one counts', async () => {
  const supervisor = await started();
  const [, two] = world.players;
  two.hangs = true;
  const steps = [[ENTRIES[0]], ENTRIES, [ENTRIES[1]], ENTRIES].map(next => supervisor.configure(next));
  world.lamps[0].address = '192.0.2.9'; // and one gets another address just now
  await pass(40);
  await Promise.all(steps);
  assert.deepEqual(supervisor.state().map(({ playing }) => playing), [true, true]);
  // The lights that went were given back before their next player began, and not in the middle of its show.
  const given = timesOf('lights given back');
  const [begun] = world.heard.filter(({ what, n }) => what === 'player started' && n === 2);
  assert.ok(given.length && begun && given[0] <= begun.at - began + 0.01, JSON.stringify([given, begun]));
  assert.deepEqual(addresses(), ['192.0.2.9', '192.0.2.2']);
  await closed(supervisor);
});

test('lights that are not ours just now are not given back', async () => {
  const supervisor = await started();
  one.id = 'somebody else';
  latest(1).hangs = true;
  await pass(6);
  await closed(supervisor);
  assert.deepEqual(timesOf('lights given back'), []);
});

test('strings can be changed and everything closed in the middle of a search', async () => {
  const supervisor = await started();
  one.isOn = false;
  await pass(11); // it is being looked for just now
  let isInPlace = false;
  const placed = supervisor.configure([ENTRIES[1]]).then(() => {
    isInPlace = true;
  });
  await pass(3);
  assert.ok(isInPlace);
  await placed;
  assert.deepEqual([supervisor.state().length, isWell(supervisor)], [1, [true]]);
  one.isOn = true;
  world.lamps.forEach(lamp => Object.assign(lamp, { isOn: false }));
  await pass(12);
  await closed(supervisor);
  const { length } = world.heard;
  await pass(60);
  assert.equal(world.heard.length, length, 'nobody asks and nobody starts any more');
  assert.ok(world.players.every(player => player.isOver));
});

test('new addresses are set while the search is just finding them: afterwards no string is told to wait', async () => {
  const moved = [{ ...ENTRIES[0], address: '192.0.2.5' }, { ...ENTRIES[1], address: '192.0.2.1' }];
  // Somewhere in here the search finds the first one, at the very moment at which it is set.
  for (let after = 9; after < 10.5; after += 0.02) {
    Object.assign(world, { players: [], lamps: ENTRIES.map(({ id, address }) => ({ id, address, isOn: true, showsFrames: true, loses: 0 })) });
    const supervisor = await started();
    const move = i => Object.assign(world.lamps[i], { address: moved[i].address, showsFrames: false });
    move(0);
    await pass(after);
    move(1);
    supervisor.configure(moved);
    await pass(60);
    for (const n of [1, 2]) {
      const holds = latest(n).news.filter(({ hold }) => hold !== undefined).map(({ hold }) => hold);
      assert.notEqual(holds.at(-1), true, `string ${n}, set after ${after.toFixed(2)} s`);
    }
    assert.deepEqual(isWell(supervisor), [true, true]);
    await closed(supervisor);
  }
});

/** Ours are off from now on: the player of string `n` has switched `lamp` off, and does it again when it is told to. */
function switchedOff(n, lamp) {
  const player = latest(n);
  player.says = { fps: 0, late: 0, points: 100, on: false, off: true };
  const switchOff = () => Object.assign(lamp, { showsFrames: false, says: { on: false } });
  player.hears = ({ start }) => {
    if (!start) return;
    world.heard.push({ at: world.time, what: 'told to be off' });
    switchOff();
  };
  switchOff();
  player.emit('message', { ...player.says });
}

test('lights that are off as they should be are left alone, and count as playing', async () => {
  const supervisor = await started();
  switchedOff(1, one);
  await pass(120);
  assert.deepEqual([timesOf('lights started'), timesOf('told to be off'), timesOf('does not show')], [[], [], []]);
  const [{ ok, detail, playing, fps }] = supervisor.state();
  assert.deepEqual([ok, detail, playing, fps], [true, '', true, 0]);
  const { length } = timesOf('how are you?');
  assert.ok(length <= 52, `asked ${length} times: at the usual pace, not again and again`);
  await closed(supervisor);
});

test('lights that shine although ours are off are switched off again within a check, not started', async () => {
  const supervisor = await started();
  switchedOff(1, one);
  await pass(30);
  one.says = { on: true }; // somebody has done it in their own app
  await pass(6);
  assert.equal(timesOf('told to be off').length, 1);
  assert.ok(timesOf('told to be off')[0] <= 35.1, `${timesOf('told to be off')}`);

  // A power cut, and it comes back shining.
  Object.assign(one, { isOn: false });
  await pass(60);
  Object.assign(one, { isOn: true, says: { on: true } });
  const back = world.time - began;
  await pass(15);
  const [, again] = timesOf('told to be off');
  assert.ok(again - back < 14, `${again - back} s`);
  assert.deepEqual(timesOf('lights started'), []);
  await closed(supervisor);
  assert.deepEqual(timesOf('lights given back'), []);
});

test('a player that dies while the lights are off: they are left off, also at the end', async () => {
  const supervisor = await started();
  switchedOff(1, one);
  await pass(3);
  latest(1).end(null, 'SIGKILL');
  await pass(0.5);
  await closed(supervisor);
  assert.deepEqual([timesOf('lights given back'), timesOf('lights started')], [[], []]);
});

test('lights that change their place are never in two hands, however busy who had them is, and nobody waits long', async () => {
  const THREE = [...ENTRIES, { ...ENTRIES[0], id: 'three', address: '192.0.2.3' }];
  const NEW = { ...ENTRIES[0], id: 'four', address: '192.0.2.4' };
  const [A, B, C] = THREE;
  const moves = {
    'a swap': [[A, B], [B, A]],
    'one more before the others': [[A, B], [NEW, A, B]],
    'one more before the only one': [[A], [NEW, A]],
    'all move on': [THREE, [C, A, B]],
    'the first one goes': [THREE, [B, C]],
    'a swap and a new one': [THREE, [B, A, NEW]],
  };
  for (const [what, [from, to]] of Object.entries(moves)) {
    for (const trouble of ['plays', 'is asking', 'hangs', 'has just died']) {
      world.lamps = [...THREE, NEW].map(({ id, address }) => ({ id, address, isOn: true, showsFrames: true, loses: 0 }));
      const supervisor = await started({}, from);
      if (trouble === 'is asking') world.lamps.forEach(lamp => Object.assign(lamp, { loses: 1 }));
      if (trouble !== 'plays') await pass(4.9);
      if (trouble === 'hangs') latest(1).hangs = true;
      if (trouble === 'has just died') latest(1).end(1);
      const asked = world.time;
      let took = null;
      const done = supervisor.configure(to).then(() => {
        took = world.time - asked;
      });
      await pass(12);
      await done;
      const name = `${what}, the first player ${trouble}`;
      assert.deepEqual(timesOf('two have the same lights'), [], name);
      // One that hangs is waited for: it might be only slow.
      assert.ok(took < (trouble === 'hangs' ? 3.5 : 1.5), `${name}: ${took} s`);
      const places = to.map((_, i) => latest(i + 1).news.findLast(({ config }) => config).config.address);
      assert.deepEqual(places, to.map(({ address }) => address), name);
      const holds = to.map((_, i) => latest(i + 1).news.findLast(({ hold }) => hold !== undefined).hold);
      assert.deepEqual([holds, supervisor.state().map(({ playing }) => playing)], [to.map(() => false), to.map(() => true)], name);
      await closed(supervisor);
    }
  }
});

test('a string whose driver never answers keeps nobody dark who does not want its lights', async () => {
  const third = { ...ENTRIES[0], id: 'three', address: '192.0.2.3' }, fourth = { ...third, id: 'four', address: '192.0.2.4' };
  for (const { id, address } of [third, fourth]) world.lamps.push({ ...one, id, address });
  const supervisor = await started({}, [...ENTRIES, third]);
  world.lamps[2].never = true;
  await pass(6);
  const done = supervisor.configure([ENTRIES[1], ENTRIES[0], fourth]);
  await pass(1);
  assert.deepEqual([1, 2].map(n => latest(n).news.findLast(({ config }) => config).config.id), ['two', 'one']);
  await pass(40);
  await done;
  await closed(supervisor);
});

test('everything ends in the middle of a swap: it does end, and nobody begins anew', async () => {
  const supervisor = await started();
  world.lamps[1].never = true;
  await pass(6);
  const swapped = supervisor.configure([ENTRIES[1], ENTRIES[0]]);
  await pass(1);
  const closing = supervisor.close();
  await pass(32);
  await Promise.all([swapped, closing]);
  const { length } = world.heard;
  await pass(60);
  assert.equal(world.heard.length, length);
});

test('everything ends just as lights are to be started again: they are not', async () => {
  const supervisor = await started();
  Object.assign(one, { isOn: false, showsFrames: false });
  await pass(20);
  one.isOn = true;
  for (let i = 0; i < 200 && !timesOf('starting it again').length; i++) await pass(0.1);
  assert.equal(timesOf('starting it again').length, 1);
  await closed(supervisor);
  assert.deepEqual(timesOf('lights started'), [], 'its player has given them back already');
});

test('a string that is taken off the tree while somebody lets it blink', async () => {
  const supervisor = await started();
  const changed = supervisor.configure([ENTRIES[0]]), blinked = supervisor.blink(1);
  await pass(5);
  await changed;
  assert.equal(await blinked, false);
  await closed(supervisor);
});

/** Ours are on again from now on, and the player of string `n` has told its lights so. */
function switchedOn(n) {
  const player = latest(n);
  Object.assign(player, { says: { fps: 0, late: 0, points: 100, on: true, off: false, begun: 2 }, hears: undefined });
  player.emit('message', { ...player.says });
}

test('a string that is off during a show is switched on, whatever else it says', async () => {
  for (const ready of [true, false, undefined]) {
    const supervisor = await started();
    one.says = { ready, on: false };
    await pass(8);
    assert.equal(timesOf('lights started').length, 1, `ready: ${ready}`);
    assert.ok(latest(1).news.some(({ start }) => start));
    await pass(20);
    assert.equal(timesOf('lights started').length, 1);
    await closed(supervisor);
  }
});

test('"on" that got lost on the way is mended within a second, "off" at once', async () => {
  const supervisor = await started();
  switchedOff(1, one);
  await pass(1);
  assert.ok(timesOf('how are you?').some(at => at > 0.7 && at < 0.9), 'asked soon, but not on the heels of the order');
  await pass(2);
  await pass(30);
  const before = world.time - began;
  switchedOn(1); // the string has not heard it
  await pass(2);
  const [started_] = timesOf('lights started');
  assert.ok(started_ - before < 1.2, `${started_ - before} s`);
  await pass(10);
  assert.equal(timesOf('lights started').length, 1);
  await closed(supervisor);
});

test('one odd answer after hours of show does not switch it off, though it once shone while ours were off', async () => {
  const supervisor = await started();
  switchedOff(1, one);
  await pass(6);
  one.says = { on: true }; // once, and then a show begins
  await pass(5);
  const { length } = timesOf('told to be off');
  one.showsFrames = true;
  switchedOn(1);
  await pass(60);
  switchedOff(1, one);
  one.says = { on: true };
  await pass(0.2);
  assert.equal(timesOf('told to be off').length, length, 'it is just on its way');
  await closed(supervisor);
});

test('a driver hears that its lights were switched off meanwhile, until it has answered during a show', async () => {
  const supervisor = await started();
  const asked = () => world.heard.filter(({ what, address }) => what === 'how are you?' && address === one.address).at(-1).wasOff;
  await pass(6);
  assert.equal(asked(), false);
  switchedOff(1, one);
  await pass(0.3);
  one.says = { on: true };
  one.showsFrames = true;
  switchedOn(1);
  await pass(0.6);
  assert.equal(asked(), true);
  await pass(12);
  assert.equal(asked(), false);
  await closed(supervisor);
});

/** The player of string `n` has told its lights once more to show our pictures, as after it gave them a colour. */
function toldToShow(n) {
  const player = latest(n);
  player.says = { ...player.says, begun: player.says.begun + 1 };
  player.emit('message', { ...player.says });
}

test('they need a moment: what they say before that is not held against them', async () => {
  const supervisor = await started();
  await pass(0.4);
  const { length } = timesOf('how are you?');
  while (timesOf('how are you?').length === length) await pass(0.1);
  await pass(4.7); // the next question comes a moment after this
  toldToShow(1);
  one.showsFrames = false;
  await pass(0.75);
  assert.ok(timesOf('how are you?').length >= length + 2);
  one.showsFrames = true;
  await pass(30);
  assert.deepEqual(timesOf('lights started'), []);
  await closed(supervisor);
});

test('told once more at once, and if that is in vain again and again, but less and less often', async () => {
  const supervisor = await started();
  Object.assign(one, { refuses: true, showsFrames: false });
  const before = world.time - began;
  toldToShow(1);
  await pass(60);
  const times = timesOf('lights started').map(at => Number((at - before).toFixed(1)));
  assert.equal(times[0], 1.1);
  assert.ok(times[1] > 2 && times[1] < 4, `${times}`);
  assert.ok(times.length < 9, `${times}`);
  assert.equal(supervisor.state()[0].detail, 'not shown');
  await closed(supervisor);
});

test('in the middle of a show one odd answer is nothing; back after a power cut it is asked soon', async () => {
  const supervisor = await started();
  one.showsFrames = false;
  while (!world.heard.some(({ what, address }) => what === 'how are you?' && address === one.address)) await pass(0.05);
  await pass(0.1);
  one.showsFrames = true;
  await pass(20);
  assert.deepEqual(timesOf('lights started'), []);
  Object.assign(one, { isOn: false, showsFrames: false });
  await pass(30);
  Object.assign(one, { isOn: true, refuses: true });
  await pass(12);
  const [first, second] = timesOf('lights started');
  assert.ok(second - first < 1.3, `${first} ${second}`);
  await closed(supervisor);
});
