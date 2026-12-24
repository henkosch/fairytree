/* The whole server with a pretended MQTT broker (help/strict-broker.js), and behind it a pretended Home Assistant
 * (help/strict-home-assistant.js). One home, from the first switching on to the last switching off. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { DATA, kept, start, stop } from './help/run-server.js';
import { StrictBroker } from './help/strict-broker.js';
import { StrictHomeAssistant } from './help/strict-home-assistant.js';
import { eventually, pause } from './help/wait.js';

const SECRET = 'három manó & 7 tündér';
const SOON = 20000;
const CANDLES = 'Candles';
let broker;
let ha;
let tree;

before(async () => {
  broker = await new StrictBroker({ users: { fairy: SECRET } }).start();
  ha = new StrictHomeAssistant(broker);
  tree = await start();
  await tree.playing();
});
after(() => broker.stop());

const soon = (what, ask) => eventually(what, ask, SOON, () => JSON.stringify(ha.device()?.parts.light.state));
const partOf = (id, name) => ha.device(name)?.parts[id];
const light = name => partOf('light', name)?.state;
const nobodyComplains = () => {
  assert.deepEqual(ha.problems, []);
  assert.deepEqual(broker.faults, []);
};
/** The settings that lead to the pretended broker. */
const there = () => ({ address: broker.address, port: broker.port, name: 'fairy', password: SECRET });
const connected = () => soon('it is connected', async () => (await tree.get('mqtt')).connected);

test('it is off until somebody switches it on, and nobody is asked before', async () => {
  const now = await tree.get('mqtt');
  assert.deepEqual([now.on, now.address, now.port, now.has_password, now.connected], [false, '', 1883, false, false]);
  await pause(300);
  assert.equal(broker.connects.length, 0);
  assert.ok(!fs.existsSync(path.join(DATA, 'mqtt.json')));
});

test('what cannot be is refused with the name of the setting', async () => {
  const wrong = {
    address: { on: true },
    port: { port: 70000 },
    tls: { tls: 'yes' },
    name: { address: 'broker.lan', password: SECRET },
    language: { language: '../en' },
    on: { on: 1 },
    password: { password: 5 },
  };
  for (const [error, body] of Object.entries(wrong)) {
    const answer = await tree.post('mqtt', body);
    assert.deepEqual([answer.status, answer.error], [400, error]);
  }
  assert.equal((await tree.post('mqtt', { address: 'http://broker.lan/' })).error, 'address');
});

test('switched on, the tree appears by itself', async () => {
  const answer = await tree.post('mqtt', { on: true, ...there(), language: 'en' });
  assert.equal(answer.status, 200);
  assert.equal(answer.has_password, true);
  await connected();
  await soon('the tree is there', () => light());
  nobodyComplains();
  const device = ha.device();
  assert.equal(device.name, 'Christmas tree');
  assert.deepEqual(Object.keys(device.parts), ['light', 'playing', 'picture', 'group', 'next', 'timetable', 'follow', 'lights']);
  assert.ok(partOf('light').config.effect_list.length > 60);
  assert.ok(partOf('light').config.effect_list.includes(CANDLES));
  assert.deepEqual(partOf('group').config.options, [
    'No group',
    'Favourites',
    'Quiet hours',
    'Party time',
    'Good night',
  ]);
  assert.deepEqual([light().on, light().brightness, partOf('group').state], [true, 100, 'No group']);
  await soon('the lights answer', () => partOf('lights').state === 'ON');
  assert.ok(ha.isAvailable(device, 'light'));
  assert.ok(!ha.isAvailable(device, 'timetable'), 'without a timetable there is nothing to switch');
});

test('the password is kept in the data folder and told to nobody', async () => {
  assert.equal(kept('mqtt').password, SECRET);
  const places = ['mqtt', 'state', 'setup'].map(what => tree.get(what).then(JSON.stringify));
  const said = [...(await Promise.all(places)), tree.said(), await (await fetch(`${tree.url}api/log`)).text()];
  for (const text of said) {
    assert.ok(!text.includes(SECRET) && !text.includes('manó'), text);
  }
  assert.ok(!tree.said().includes(`${broker.address}:${broker.port}`));
});

test('what is asked there happens, and is answered once', async () => {
  ha.ask(ha.device(), 'light', { state: 'ON', effect: CANDLES, brightness: 40 });
  await soon('it plays', () => light().effect === CANDLES && light().brightness === 40);
  const { show, brightness } = await tree.state();
  assert.deepEqual([show.id, brightness], ['candles', 40]);
  await pause(1500);
  const already = broker.heard.length;
  await pause(2500);
  assert.equal(broker.heard.length, already, 'nothing goes round in circles');

  ha.ask(ha.device(), 'light', { state: 'OFF' });
  await soon('it is dark', () => !light().on);
  ha.ask(ha.device(), 'light', { state: 'ON' });
  await soon('what was on comes back', () => light().on && light().effect === CANDLES);
  ha.ask(ha.device(), 'light', { state: 'ON', brightness: 1 });
  await soon('it is never quite dark', () => light().brightness === 5);
  ha.ask(ha.device(), 'light', 'off');
  await soon('a word is enough', () => !light().on);
  ha.ask(ha.device(), 'light', { effect: 'aurora' });
  await soon('an id is as good as a name', async () => (await tree.state()).show.id === 'aurora');
  nobodyComplains();
});

test('a brightness from there does not end what somebody just chose', async () => {
  await tree.post('show', { id: 'candles', params: { pace: 1.5 } });
  const { show } = await tree.state();
  ha.ask(ha.device(), 'light', { state: 'ON', brightness: 70 });
  await soon('it is brighter', () => light().brightness === 70);
  const now = (await tree.state()).show;
  assert.deepEqual([now.id, now.since, now.params], ['candles', show.since, show.params]);
});

test('it says what plays, and who decided that', async () => {
  const now = () => [partOf('playing').state, partOf('playing').attributes.chosen_by, partOf('playing').attributes.by];
  await soon('the effect', () => now().join() === `${CANDLES},Chosen by hand,hand`);
  assert.equal(partOf('playing').attributes.show, 'candles');
  const { written } = partOf('playing');
  await tree.post('lights', { brightness: 65 });
  await soon('it is darker', () => light().brightness === 65);
  assert.equal(partOf('playing').written, written, 'a brightness is nothing new for it');
  ha.ask(ha.device(), 'group', 'Quiet hours');
  await soon('the group', () => now()[2] === 'group');
  assert.equal(now()[0], light().effect);
  await tree.post('lights', { on: false });
  await soon('nothing', () => now().join() === 'Off,Chosen by hand,hand');
  await tree.post('lights', { on: true });
  ha.ask(ha.device(), 'group', 'No group');
  ha.ask(ha.device(), 'light', { effect: CANDLES });
  await soon('as before', () => now().join() === `${CANDLES},Chosen by hand,hand`);
  nobodyComplains();
});

test('what cannot be done is answered with how things are, and told once in the log', async () => {
  const { states } = ha;
  for (let i = 0; i < 3; i++) ha.ask(ha.device(), 'light', { state: 'ON', effect: 'No such thing' });
  await soon('an answer', () => ha.states > states);
  ha.ask(ha.device(), 'light', 'something else');
  ha.ask(ha.device(), 'group', 'No such group');
  await soon('that is told', () => tree.said().includes('unknown group'));
  assert.equal(tree.said().split('unknown effect').length, 2);
  assert.equal(light().effect, CANDLES);
  // Kept by somebody by mistake: that was meant for another time.
  broker.publish(partOf('light').config.command_topic, 'OFF', { retain: true });
  await soon('it hears it now', () => !light().on);
  nobodyComplains();
});

test('groups take turns, and "next" is the next one', async () => {
  await tree.post('lights', { on: true });
  ha.ask(ha.device(), 'group', 'Good night');
  await soon('it takes turns', () => partOf('group').state === 'Good night');
  const { rotate, group, groups, show } = await tree.state();
  assert.deepEqual([rotate, group], [true, 'g-night']);
  assert.ok(groups.find(one => one.id === 'g-night').shows.includes(show.id));
  ha.ask(ha.device(), 'next');
  await soon('another one', async () => (await tree.state()).show.id !== show.id);
  ha.ask(ha.device(), 'group', 'No group');
  await soon('it ends', () => partOf('group').state === 'No group');
  assert.equal((await tree.state()).rotate, false);
  nobodyComplains();
});

test('a group switches the lights on, and the word for none does not', async () => {
  await tree.post('lights', { on: false });
  await soon('dark', () => !light().on);
  const { states } = ha;
  ha.ask(ha.device(), 'group', 'No group');
  await soon('an answer', () => ha.states > states);
  assert.ok(!light().on);
  ha.ask(ha.device(), 'group', 'Good night');
  await soon('light', () => light().on && partOf('group').state === 'Good night');
  const { show, groups } = await tree.state();
  assert.ok(groups.find(one => one.id === 'g-night').shows.includes(show.id));
  ha.ask(ha.device(), 'group', 'No group');
  await soon('it ends', () => partOf('group').state === 'No group');
  assert.ok(light().on);
  nobodyComplains();
});

test('there is a picture of what is on, and only another one when that changes', async () => {
  const stillOf = id => fs.readFileSync(path.join(import.meta.dirname, '..', 'frontend', 'clips', `${id}.jpg`));
  const isPictureOf = bytes => partOf('picture').picture?.equals(bytes);
  await tree.post('show', { id: 'aurora' });
  await soon('the effect', () => isPictureOf(stillOf('aurora')));
  const { pictures } = partOf('picture');
  await tree.post('lights', { brightness: 50 });
  await tree.post('show', { id: 'aurora', params: { seed: 5 } });
  await soon('darker', () => light().brightness === 50);
  ha.ask(ha.device(), 'light', { state: 'ON' });
  await pause(1500);
  assert.equal(partOf('picture').pictures, pictures);
  await tree.post('lights', { on: false });
  await soon('a dark tree', () => partOf('picture').pictures === pictures + 1);
  const dark = partOf('picture').picture;
  // Own ones have a picture as soon as they were filmed.
  const { saved } = await tree.post('profile', { name: 'Mine', effect: 'candles', params: { flicker: 2 } });
  await tree.post('show', { id: saved });
  await soon('plain lights', () => light().on && !isPictureOf(dark));
  const clips = path.join(DATA, 'clips');
  fs.mkdirSync(clips, { recursive: true });
  for (const [from, to] of [['candles.jpg', '.jpg'], ['candles.mp4', '.mp4']])
    fs.copyFileSync(path.join(import.meta.dirname, '..', 'frontend', 'clips', from), path.join(clips, saved + to));
  await soon('its own', () => isPictureOf(stillOf('candles')));
  await tree.post('remove', { id: saved });
  await tree.post('show', { id: 'candles' });
  await soon('as before', () => light().effect === CANDLES);
  nobodyComplains();
});

test('for a moment, in one message, and then everything is as it was', async () => {
  const allOfIt = async () => {
    const { show, brightness, rotate, group, by } = await tree.state();
    return [show.id, show.params, brightness, rotate, group, by];
  };
  await tree.post('show', { id: 'candles', params: { flicker: 2 } });
  await tree.post('lights', { brightness: 35 });
  const { flash_time_short: short } = partOf('light').config;
  for (const isOn of [true, false]) {
    await tree.post('lights', { on: isOn });
    await soon('that shows', () => light().on === isOn && light().brightness === 35);
    const was = await allOfIt();
    // As light.turn_on with effect, brightness and "flash: short".
    ha.ask(ha.device(), 'light', { state: 'ON', effect: 'Ice Disco', brightness: 100, flash: 2 });
    await soon('the party', () => light().on && light().effect === 'Ice Disco' && light().brightness === 100);
    assert.deepEqual([partOf('playing').state, partOf('playing').attributes.by], ['Ice Disco', 'moment']);
    const { written } = partOf('playing');
    await soon('back', () => light().on === isOn && light().brightness === 35);
    assert.deepEqual(await allOfIt(), was);
    assert.equal(partOf('playing').written, written + 1, 'no countdown on the way');
  }
  assert.equal(short, 5);
  ha.ask(ha.device(), 'light', { state: 'ON', flash: 1 });
  await soon('without an effect what was on last', () => light().on && light().effect === CANDLES);
  await soon('and dark again', () => !light().on);
  await tree.post('lights', { on: true });
  await soon('light', () => light().on);
  nobodyComplains();
});

test('the slider during a party over lights that are off does not switch them on for good', async () => {
  await tree.post('show', { id: 'candles' });
  await tree.post('lights', { on: false });
  await soon('dark', () => !light().on);
  ha.ask(ha.device(), 'light', { state: 'ON', effect: 'Ice Disco', flash: 3 });
  await soon('the party', () => light().on);
  ha.ask(ha.device(), 'light', { state: 'ON', brightness: 70 });
  await soon('it is as bright as that', () => light().brightness === 70 && light().effect === 'Ice Disco');
  await soon('dark again', () => !light().on);
  await pause(300);
  assert.equal((await tree.state()).show.id, null);
  // ON alone says what it means.
  ha.ask(ha.device(), 'light', { state: 'ON', effect: 'Ice Disco', flash: 1 });
  await soon('another one', () => light().on);
  ha.ask(ha.device(), 'light', { state: 'ON' });
  await soon('what was on last', () => light().effect === CANDLES);
  assert.ok(light().on);
  nobodyComplains();
});

test('the film of the guide: only dimmer, and back when that is said', async () => {
  const { brightness } = light();
  ha.ask(ha.device(), 'light', { brightness: 10, flash: 3600 });
  await soon('dim', () => light().brightness === 10);
  assert.deepEqual([light().effect, partOf('playing').attributes.by], [CANDLES, 'hand']);
  ha.ask(ha.device(), 'light', { flash: 0 });
  await soon('as before', () => light().brightness === brightness);
  assert.ok(light().on);
  nobodyComplains();
});

test('a scene in which the light is off leaves it off, whichever of its orders comes first', async () => {
  const orders = [
    () => ha.ask(ha.device(), 'light', { state: 'OFF' }),
    () => ha.ask(ha.device(), 'group', 'Good night'),
  ];
  for (const isLightFirst of [true, false]) {
    ha.ask(ha.device(), 'light', { state: 'ON', effect: CANDLES });
    ha.ask(ha.device(), 'group', 'No group');
    await soon('light', () => light().on && partOf('group').state === 'No group');
    broker.inOnePiece(() => {
      for (const ask of isLightFirst ? orders : orders.toReversed()) ask();
    });
    await soon('the group', () => partOf('group').state === 'Good night');
    await pause(500);
    assert.ok(!light().on, isLightFirst ? 'the light first' : 'the group first');
  }
  await pause(2000);
  ha.ask(ha.device(), 'group', 'Quiet hours');
  await soon('later a group switches it on again', () => light().on);
  ha.ask(ha.device(), 'group', 'No group');
  await soon('it ends', () => partOf('group').state === 'No group');
  nobodyComplains();
});

test('back by a scene, as somebody may have it already, in whatever order that comes', async () => {
  const [bell, party] = ['Ice Disco', 'Good night'];
  await tree.post('lights', { brightness: 30 });
  ha.ask(ha.device(), 'group', party);
  await soon('a group takes turns', () => partOf('group').state === party && light().brightness === 30);
  for (const isLightFirst of [true, false]) {
    const { effect } = light(); // that is what "scene.create" notes
    ha.ask(ha.device(), 'light', { state: 'ON', effect: bell, brightness: 100 });
    await soon('the party', () => light().effect === bell && light().brightness === 100);
    const back = [
      () => ha.ask(ha.device(), 'light', { state: 'ON', effect, brightness: 30 }),
      () => ha.ask(ha.device(), 'group', party),
    ];
    broker.inOnePiece(() => {
      for (const ask of isLightFirst ? back : back.reverse()) ask();
    });
    await soon('back', () => light().effect === effect && light().brightness === 30);
    assert.equal(partOf('group').state, party, 'and the group goes on');
  }
  ha.ask(ha.device(), 'group', 'No group');
  await soon('it ends', () => partOf('group').state === 'No group');
  nobodyComplains();
});

test('what is changed on the page shows there', async () => {
  await tree.post('show', { id: 'aurora' });
  await soon('the effect', () => light().effect === 'Northern Lights');
  await tree.post('lights', { brightness: 55 });
  await soon('the brightness', () => light().brightness === 55);
  await tree.post('rotate', { on: true, group: 'g-calm' });
  await soon('the group', () => partOf('group').state === 'Quiet hours');
  const { pictures } = partOf('picture');
  await tree.post('group', { id: 'g-calm', name: 'Morning' });
  await soon('its new name', () => partOf('group').state === 'Morning');
  assert.ok(!partOf('group').config.options.includes('Quiet hours'));
  await soon('the picture comes again after a new description', () => partOf('picture').pictures > pictures);
  await tree.post('rotate', { on: false, group: 'g-calm' });
  await tree.post('group', { id: 'g-calm', name: 'none' });
  await soon('a name that would mean nothing there', () => partOf('group').config.options.includes('none 2'));
  await tree.post('remove', { id: 'g-calm' });
  await soon('a group that is gone', () => partOf('group').config.options.length === 4);
  nobodyComplains();
});

test('own effects are there under their names, and two of the same name can be told apart', async () => {
  const { saved } = await tree.post('profile', { name: CANDLES, effect: 'candles', params: { pace: 2 } });
  await soon('it is in the list', () => partOf('light').config.effect_list.includes(`${CANDLES} 2`));
  assert.ok(partOf('light').config.effect_list.includes(CANDLES), 'ours keeps its name');
  ha.ask(ha.device(), 'light', { state: 'ON', effect: `${CANDLES} 2` });
  await soon('it plays', async () => (await tree.state()).show.id === saved);
  await tree.post('remove', { id: saved });
  await soon('it is gone', () => !partOf('light').config.effect_list.includes(`${CANDLES} 2`));
  nobodyComplains();
});

test('while nothing may flash, nothing that flashes is offered or played', async () => {
  const flashing = 'Disco Ball';
  assert.ok(partOf('light').config.effect_list.includes(flashing));
  await tree.post('show', { id: 'candles' });
  await tree.post('lights', { flashing: false });
  await soon('it is not in the list', () => !partOf('light').config.effect_list.includes(flashing));
  ha.ask(ha.device(), 'light', { state: 'ON', effect: flashing });
  await soon('that is told', () => tree.said().includes('mqtt: tree 1, set: flashing'));
  assert.equal((await tree.state()).show.id, 'candles');
  ha.ask(ha.device(), 'light', { state: 'ON', effect: flashing, flash: 20 });
  await pause(300);
  const { show, moment } = await tree.state();
  assert.deepEqual([show.id, moment], ['candles', null], 'nor for a moment');
  ha.ask(ha.device(), 'light', { state: 'ON', effect: 'aurora', flash: 1 });
  await soon('what does not flash is fine', () => partOf('playing').attributes.by === 'moment');
  await soon('back', () => light().effect === CANDLES);
  await tree.post('lights', { flashing: true });
  await soon('it is back', () => partOf('light').config.effect_list.includes(flashing));
  nobodyComplains();
});

test('for the timetable it is "chosen by hand", and there is a way back', async () => {
  const slot = { days: [1, 2, 3, 4, 5, 6, 7], start: '00:00', play: { show: 'candles' }, every_min: 0, brightness: 60 };
  await tree.post('timetable', { on: true, slots: [slot] });
  await soon('it can be switched', () => ha.isAvailable(ha.device(), 'timetable') && partOf('timetable').state === 'ON');
  await soon('it plays', () => light().effect === CANDLES);
  ha.ask(ha.device(), 'group', 'No group');
  await pause(300);
  assert.equal((await tree.state()).timetable.by_hand, false, 'nothing took turns, so nothing ends');
  ha.ask(ha.device(), 'light', { state: 'ON', effect: 'aurora' });
  await soon('by hand', async () => (await tree.state()).timetable.by_hand);
  ha.ask(ha.device(), 'follow');
  await soon('back', async () => !(await tree.state()).timetable.by_hand);
  await soon('that shows', () => light().effect === CANDLES);
  assert.equal(partOf('playing').attributes.chosen_by, 'By the timetable');
  ha.ask(ha.device(), 'timetable', 'OFF');
  await soon('switched off', () => partOf('timetable').state === 'OFF');
  assert.equal((await tree.state()).timetable.on, false);
  await tree.post('timetable', { slots: [] });
  await soon('grey again', () => !ha.isAvailable(ha.device(), 'timetable'));
  nobodyComplains();
});

test('an effect that moves to music is one of the list, like all others', async () => {
  const names = partOf('light').config.effect_list;
  for (const name of ['Marble Run', 'Swinging Planes', 'Equalizer', 'Columns of Sound']) assert.ok(names.includes(name), name);
  ha.ask(ha.device(), 'light', { state: 'ON', effect: 'Marble Run' });
  await soon('that shows', () => light().effect === 'Marble Run');
  assert.equal((await tree.state()).show.id, 'marbles');
  ha.ask(ha.device(), 'light', { state: 'ON', effect: CANDLES });
  await soon('and candles again', () => light().effect === CANDLES);
  nobodyComplains();
});

test('two trees are two devices, and one that is renamed or removed is so there, too', async () => {
  const { saved } = await tree.post('tree', { name: 'Hall' });
  await soon('it is there', () => light('Hall'));
  assert.equal(ha.devices.size, 2);
  assert.ok(ha.device('Tree 1'), 'with two of them the first has a number');
  ha.ask(ha.device('Hall'), 'light', { state: 'ON', effect: 'aurora' });
  await soon('it plays', () => light('Hall').effect === 'Northern Lights');
  assert.equal(light('Tree 1').effect, CANDLES, 'and the other one goes on');
  ha.ask(ha.device('Hall'), 'light', { state: 'ON', effect: 'Ice Disco', flash: 2 });
  await soon('a moment there', () => partOf('playing', 'Hall').attributes.by === 'moment');
  assert.equal(partOf('playing', 'Tree 1').attributes.by, 'hand', 'and only there');
  await soon('each has its picture', () => {
    const [one, other] = ['Hall', 'Tree 1'].map(name => partOf('picture', name).picture);
    return one && other && !one.equals(other);
  });
  await soon('back', () => light('Hall').effect === 'Northern Lights');
  await tree.post('tree', { id: saved, name: 'Attic' });
  await soon('renamed', () => ha.device('Attic') && ha.devices.size === 2);
  await tree.post('tree/remove', { id: saved });
  await soon('removed', () => ha.devices.size === 1 && ha.device('Christmas tree'));
  assert.ok(![...broker.retained.keys()].some(topic => topic.includes(`/${saved}/`)), 'nothing is left of it');
  nobodyComplains();
});

test('a broker that starts anew and has forgotten everything hears it all again, and the tree plays on', async () => {
  const said = tree.said().length;
  await broker.stop({ keeps: false });
  ha.devices.clear();
  await soon('the page knows', async () => !(await tree.get('mqtt')).connected);
  await soon('and why', async () => (await tree.get('mqtt')).why === 'no_broker');
  await tree.post('show', { id: 'aurora' });
  const { strings, show } = await tree.state();
  assert.equal(show.id, 'aurora');
  assert.ok(strings.every(string => string.playing));
  await broker.start();
  await soon('it is there again', () => light()?.effect === 'Northern Lights');
  assert.equal(broker.retained.get([...broker.retained.keys()].find(topic => topic.endsWith('/status'))), 'online');
  const lines = tree.said().slice(said).split('\n');
  assert.ok(lines.filter(line => line.includes('mqtt:')).length <= 3, lines.join('\n'));
  nobodyComplains();
});

test('when Home Assistant starts it is told everything again', async () => {
  await pause(1500);
  const { length } = broker.heard;
  const saidOf = part => broker.heard.slice(length).filter(({ topic }) => topic.endsWith(part)).length;
  for (let i = 0; i < 5; i++) ha.sayStarted();
  await soon('the device', () => saidOf('/config'));
  await soon('and its state', () => saidOf('/state'));
  assert.equal(saidOf('/config'), 1, 'once, however often it says so');
  nobodyComplains();
});

test('when the computer fails the tree is greyed out, and afterwards it is the same device', async () => {
  const { topic } = ha.device();
  await stop(tree.server);
  await soon('it is not available', () => !ha.isAvailable(ha.device(), 'light'));
  // Meanwhile somebody asks for something, and has the broker keep it.
  broker.publish(partOf('light').config.command_topic, 'OFF', { retain: true });
  tree = await start();
  await connected();
  await soon('it is back', () => ha.isAvailable(ha.device(), 'light'));
  await pause(500);
  assert.equal((await tree.state()).show.id, 'aurora', 'what was kept there does not count');
  assert.equal(ha.device().topic, topic);
  assert.equal(ha.devices.size, 1);
  nobodyComplains();
});

test('what an older version had described is taken over: the same parts under better names, and none is left', async () => {
  await stop(tree.server);
  const { topic, parts } = ha.device();
  // As the version of 23 December 2026 said it.
  const older = JSON.parse(broker.retained.get(topic));
  delete older.components.playing;
  delete older.components.picture;
  older.components.group.name = 'Group taking turns';
  older.components.lights.name = 'Lights reachable';
  Object.assign(older.components.light, { flash: false, flash_time_short: undefined, flash_time_long: undefined });
  // Following music was a mode then, with two parts of its own.
  older.components.music = { ...older.components.timetable, unique_id: older.components.timetable.unique_id.replace('timetable', 'music'), name: 'Follow music' };
  delete older.components.music_effect;
  broker.retained.clear();
  broker.publish(topic, JSON.stringify(older), { retain: true });
  ha = new StrictHomeAssistant(broker);
  await soon('the older one is there', () => partOf('group')?.config.name === 'Group taking turns');
  tree = await start();
  await soon('the new one', () => partOf('group').config.name === 'Favourite group');
  assert.deepEqual(Object.keys(ha.device().parts), Object.keys(parts));
  await soon('it is complete', () => partOf('playing').state && partOf('picture').picture);
  assert.equal(ha.devices.size, 1);
  await connected();
  nobodyComplains();
});

test('the password goes to no other address than the one it was given for', async () => {
  const other = await new StrictBroker().start();
  try {
    for (const elsewhere of [{ port: other.port }, { address: 'localhost' }, { tls: true }]) {
      const answer = await tree.post('mqtt', elsewhere);
      assert.deepEqual([answer.status, answer.error], [400, 'password again']);
    }
    assert.equal((await tree.get('mqtt')).port, broker.port);
    assert.equal(other.connects.length, 0);
    const moved = await tree.post('mqtt', { port: other.port, name: '', password: null });
    assert.equal(moved.has_password, false);
    await soon('it is there', () => other.connects.length);
    assert.deepEqual([other.connects[0].name, other.connects[0].password], [null, null]);
    await tree.post('mqtt', there());
    await connected();
  } finally {
    await other.stop();
  }
  nobodyComplains();
});

test('a wrong password is told in words, and the right one helps at once', async () => {
  await tree.post('mqtt', { password: 'wrong' });
  await soon('it is known why', async () => (await tree.get('mqtt')).why === 'password');
  await tree.post('mqtt', { password: SECRET });
  await connected();
});

test('another language is another set of names', async () => {
  await tree.post('mqtt', { language: 'hu' });
  await soon('it speaks Hungarian', () => ha.device()?.name === 'Karácsonyfa');
  await soon('and the effect', () => light()?.effect === 'Sarki fény');
  assert.ok(partOf('light').config.effect_list.every(name => !name.includes('\u00ad')));
  assert.equal(partOf('playing').state, light().effect);
  assert.equal(partOf('playing').attributes.chosen_by, 'Kézzel választva');
  nobodyComplains();
});

test('behind the password of the page nobody sees or changes this', async () => {
  const JSON_TYPE = { 'content-type': 'application/json' };
  await tree.post('password', { password: 'a page password' });
  assert.equal((await tree.raw('GET', '/api/mqtt')).status, 401);
  assert.equal((await tree.raw('POST', '/api/mqtt', JSON_TYPE, '{"on":false}')).status, 401);
  const settings = kept('settings');
  delete settings.password;
  fs.writeFileSync(path.join(DATA, 'settings.json'), JSON.stringify(settings));
});

test('switched off, nothing of it stays at the broker', async () => {
  const answer = await tree.post('mqtt', { on: false });
  assert.deepEqual([answer.on, answer.connected, answer.has_password], [false, false, true]);
  await soon('the device is gone', () => !ha.devices.size);
  const ours = [...broker.retained.keys()].filter(topic => !topic.endsWith('/set'));
  assert.deepEqual(ours, []);
  await soon('nobody is connected', () => !broker.clients.size);
  assert.deepEqual(broker.faults, []);
});
