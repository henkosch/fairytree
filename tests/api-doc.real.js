/* The server answers as the description of the web API says (docs/api/openapi.json). Every request in it is sent as
 * its example there, only with addresses and ids of this test, and whatever comes back is compared: the status, the
 * kind of answer, and every field, those that nobody has described, too. */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { examplesOf, meant, mistakesIn, requests } from './help/api-doc.js';
import { made } from './help/made-up-tree.js';
import { DATA, start, stop } from './help/run-server.js';
import { eventually } from './help/wait.js';
import { phonesAround, viewOf } from '../tools/lib/made-up-scan.js';
import { shows } from '../effects/engine/catalogue/catalogue.js';
import { KINDS, openMessages } from '../shared/event-messages.js';
import naturalTree from '../shared/trees/natural.js';

const HOW = { timeout: 120000 };
/** Their good answer is not seen here, and why. */
const NOT_TRIED = {
  sendClip: 'it needs ffmpeg: clips.real.js',
  useLightMaps: 'it needs lights that somebody measured with their own app: twinkly.real.js',
};
/** What the document says once for all requests, under `default`. */
const FOR_ALL = ['400', '403', '404', '405', '411', '413', '415', '500', '503'];
const BYTES = 'application/octet-stream';

const lamps = [made(1), made(2)];
const entryOf = (lamp, name) => ({ name, driver: 'govee', address: lamp.address, id: lamp.id, leds: 200 });
const strings = [entryOf(lamps[0], 'Lower string'), entryOf(lamps[1], 'Upper string')];
/** The requests that had their good answer. */
const answered = new Set();
let server = null;
let cookie = '';

/** What a request sends: its example with these `fields`, or this `body`. The addresses of the examples are nobody's,
 * but they are not on this computer, so nothing may go there. */
function bodyOf({ requestBody }, { fields, body }) {
  if (!requestBody && !fields && !body) return {};
  const [type, about] = Object.entries(requestBody?.content ?? { 'application/json': {} })[0];
  if (body !== undefined) return { type, body };
  const [example] = [...examplesOf(about), ...(about.schema ? (meant(about.schema).examples ?? []) : [])];
  const sent = { ...example, ...fields };
  assert.doesNotMatch(JSON.stringify(sent), /192\.0\.2\./, 'an address of this test is missing');
  return { type, body: type === 'application/json' ? JSON.stringify(sent) : new URLSearchParams(sent) };
}
/** Sends the request with this `operationId`, and resolves to its answer, which has to be as the document says. */
async function ask(id, { status = 200, query = {}, headers = {}, type: otherType, ...what } = {}) {
  const { method, address, about } = requests.find(one => one.about.operationId === id);
  const { type, body } = bodyOf(about, what);
  const url = new URL(address.slice(1), server.url);
  for (const [name, value] of Object.entries(query)) url.searchParams.set(name, value);
  const answer = await fetch(url, {
    method,
    redirect: 'manual',
    headers: { ...(type && { 'Content-Type': otherType ?? type }), ...(cookie && { Cookie: cookie }), ...headers },
    body,
  });
  const text = answer.headers.get('content-type') === BYTES ? null : await answer.text();
  assert.equal(answer.status, status, `${id}: ${text?.slice(0, 300)}`);
  const said = about.responses[status] ?? (FOR_ALL.includes(String(status)) && about.responses.default);
  assert.ok(said, `${id}: the document has no ${status}`);
  if (status === 200 || status === 303) answered.add(id);
  return contentOf(answer, text, meant(said), id);
}
function contentOf(answer, text, said, id) {
  const kind = answer.headers.get('content-type')?.split(';')[0];
  assert.deepEqual(kind ? [kind] : [], Object.keys(said.content ?? {}), id);
  for (const [name, { example }] of Object.entries(said.headers ?? {}).map(([key, header]) => [key, meant(header)])) {
    // The same as in the example, but for who it is, and until when.
    const formOf = header => header?.replace(/(tree|Max-Age)=[^;]*/g, '$1');
    if (answer.headers.has(name)) assert.equal(formOf(answer.headers.get(name)), formOf(example), `${id}: ${name}`);
  }
  if (kind === BYTES) return answer.body;
  if (kind !== 'application/json') return text;
  const value = JSON.parse(text);
  assert.deepEqual(mistakesIn(value, said.content[kind].schema), [], id);
  return value;
}

before(async () => {
  await Promise.all(lamps.map(lamp => lamp.power()));
  // One effect that works, and one that does not.
  fs.mkdirSync(path.join(DATA, 'effects'), { recursive: true });
  const effect = `import { paintBy } from 'magic-fairy-tree';
    export default { title: { en: 'Plain' }, story: 'All in one colour.', mood: 'calm', defaults: { gold: [255, 150, 30] },
      colors: (time, settings) => paintBy(settings, () => settings.gold) };`;
  fs.writeFileSync(path.join(DATA, 'effects', 'plain.js'), effect);
  fs.writeFileSync(path.join(DATA, 'effects', 'rain.js'), effect.replace('settings.gold)', 'drop)'));
  // And two light shows, one with a mistake in it. Nobody listens to the song.
  const { seconds, song } = { seconds: 20, song: Buffer.from('ID3 a song') };
  for (const [id, scene] of [['big-film', 'candles'], ['wrong', 'nothing']]) {
    const folder = path.join(DATA, 'shows', id);
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(path.join(folder, 'show.json'), JSON.stringify({ music: 'song.mp3', seconds, scenes: [{ at: 0, effect: scene }] }));
    fs.writeFileSync(path.join(folder, 'song.mp3'), song);
  }
  server = await start();
  await server.playing();
}, HOW);
after(() => Promise.all(lamps.map(lamp => lamp.power(false))));

test('the state, the log, and whether all is well', HOW, async () => {
  assert.deepEqual(await ask('getHealth'), { ok: true });
  assert.equal(await ask('getLayout'), null);
  await eventually('the effects were tried', async () => {
    const { effects, broken } = await ask('getState');
    return effects.length && broken.length;
  });
  assert.match(await ask('getLog'), /^version /);
  await ask('getState', { query: { tree: 9 }, status: 404 });
});

test('setting up lights', HOW, async () => {
  const { revision } = await ask('getSetup');
  assert.equal((await ask('searchLights')).found.length, 2);
  assert.equal((await ask('searchLights', { fields: { address: lamps[0].address } })).found.length, 1);
  await ask('searchLights', { fields: { address: 'no address' }, status: 400 });
  await ask('blinkString', { body: JSON.stringify(strings[0]) });
  await ask('blinkString', { body: '{"driver":"govee"}', status: 400 });
  await ask('blinkString', { body: JSON.stringify({ ...strings[0], address: '127.0.0.9' }), status: 409 });
  await ask('saveSetup', { fields: { revision, strings: [strings[0], strings[0]] }, status: 400 });
  await ask('saveSetup', { fields: { revision, strings: 5 }, status: 400 });
  await ask('saveSetup', { fields: { strings }, status: 409 });
  const setup = await ask('saveSetup', { fields: { revision, strings } });
  assert.deepEqual(setup.wound, { turns: 9, from: 'top', stacked: true, clockwise: true });
  assert.ok((await ask('getLayout')).guessed);
  await ask('getLightMaps');
  await ask('useLightMaps', { status: 409 });
  await ask('useLightMaps', { fields: { revision: setup.revision }, status: 409 });
  await eventually('they play', async () => (await ask('getState')).strings.every(string => string.playing));
});

test('choosing what is on', HOW, async () => {
  const { show } = await ask('playShow');
  assert.deepEqual([show.id, show.params], ['candles', { count: 9 }]);
  await ask('playShow', { fields: { id: 'nothing' }, status: 400 });
  await ask('playShow', { fields: { params: [1] }, status: 400 });
  assert.equal((await ask('setLights')).brightness, 70);
  await ask('setLights', { fields: { brightness: 3 }, status: 400 });
  await ask('setLights', { fields: { fps: 12 }, status: 400 });
  await ask('setLights', { fields: { flashing: false } });
  await ask('playShow', { fields: { id: shows().find(one => one.flashes).id, params: {} }, status: 403 });
  await ask('playForAMoment', { status: 403 });
  await ask('setLights', { fields: { flashing: true } });
  assert.deepEqual((await ask('playForAMoment')).moment, { left_s: 20, covers: true });
  assert.equal((await ask('getState')).show.id, 'disco');
  for (const fields of [{ id: 'nothing' }, { params: [1] }, { brightness: 3 }, { seconds: 3601 }]) {
    await ask('playForAMoment', { fields, status: 400 });
  }
  assert.equal((await ask('playForAMoment', { fields: { seconds: 0 } })).moment, null);
  assert.deepEqual((await ask('starShow')).favourites, ['candles']);
  await ask('starShow', { fields: { group: 'nobody' }, status: 400 });
  await ask('starShow', { fields: { id: 'aurora' } });
  assert.ok((await ask('takeTurns')).rotate);
  await ask('takeTurns', { fields: { group: 'nobody' }, status: 400 });
  assert.equal((await ask('nextShow')).show.id, 'aurora');
});

test('groups, own shows and the timetable', HOW, async () => {
  const { saved: group } = await ask('saveGroup');
  await ask('saveGroup', { fields: { id: 'nobody' }, status: 400 });
  const { saved: profile } = await ask('saveProfile');
  await ask('saveProfile', { fields: { effect: 'nothing' }, status: 400 });
  await ask('saveRecipe');
  await ask('saveRecipe', { fields: { layers: [] }, status: 400 });
  await eventually('they were measured', async () => {
    const { profiles, recipes } = await ask('getState');
    return [...profiles, ...recipes].every(one => 'flashes' in one);
  });
  const video = { body: new Uint8Array(100) };
  await ask('sendClip', { ...video, query: { id: 'nothing' }, status: 400 });
  await ask('sendClip', { ...video, query: { id: 'candles' }, status: 403 });
  await ask('sendClip', { ...video, query: { id: profile }, status: 415 });

  const { timetable } = await ask('changeTimetable');
  const [slot] = timetable.slots;
  assert.equal(timetable.now, slot.id);
  await ask('changeTimetable', { fields: { slot: { ...slot, start: '20:00' }, was: { ...slot, start: '19:00' } }, status: 409 });
  await ask('changeTimetable', { fields: { slot: { ...slot, days: [8] } }, status: 400 });
  await ask('changeTimetable', { body: '{"slots":[{"days":[1],"start":"08:00"}],"follow":true}' });
  await ask('changeTimetable', { body: '{"on":false}' });
  for (const id of [group, profile]) await ask('removeOwn', { fields: { id } });
  await ask('removeOwn', { fields: { id: 'nothing' }, status: 400 });
});

test('music, other programs and Home Assistant', HOW, async () => {
  assert.equal((await ask('chooseMicrophone')).microphone.sensitivity, 0.2);
  await ask('chooseMicrophone', { fields: { sensitivity: 5 }, status: 400 });
  assert.equal((await ask('receivePictures', { fields: { on: false, port: 5050 } })).received.port, 5050);
  await ask('receivePictures', { fields: { port: 1 }, status: 400 });

  // Nothing is at this port.
  assert.ok((await ask('setHomeAssistant', { fields: { address: '127.0.0.1', port: 1 } })).on);
  await eventually('it cannot connect', async () => (await ask('getHomeAssistant')).why === 'no_broker');
  await ask('setHomeAssistant', { body: '{"port":0}', status: 400 });
  await ask('setHomeAssistant', { body: '{"address":"127.0.0.2"}', status: 400 });
  await ask('setHomeAssistant', { body: '{"on":false}' });
});

test('pictures to the lights, and from them', HOW, async () => {
  const { token, leds } = await ask('beginPictures');
  await ask('beginPictures', { status: 409 });
  const size = 3 * leds.reduce((sum, count) => sum + count, 0);
  const pictures = { body: new Uint8Array(10 * size).fill(40), headers: { 'Live-Token': token }, query: { from: 0 } };
  await ask('sendPictures', pictures);
  assert.ok((await ask('getState')).live);
  await ask('sendPictures', { ...pictures, query: { from: 900 }, status: 429 });
  await ask('sendPictures', { ...pictures, body: new Uint8Array(5), status: 400 });
  await ask('sendPictures', { ...pictures, type: 'text/plain', status: 415 });
  await ask('stopPictures', { fields: { token } });
  assert.equal((await ask('sendPictures', { ...pictures, status: 410 })).why, 'stopped');

  // What a page hears goes to the other pages, too, if an effect moves to it.
  await ask('playShow', { fields: { id: 'ripples' } });
  assert.equal((await ask('sendSound')).by, 'page');
  await ask('sendSound', { fields: { pieces: [] }, status: 400 });
  const messages = async body => openMessages()(new Uint8Array(await new Response(body).arrayBuffer()));
  const all = await messages(await ask('watch', { query: { what: 'pictures,sound,heard', one: '' } }));
  assert.deepEqual(all.map(({ kind }) => kind).sort(), [KINDS.alive, KINDS.end, KINDS.sound, KINDS.heard]);
  const [{ level }] = JSON.parse(new TextDecoder().decode(all.find(({ kind }) => kind === KINDS.heard).bytes));
  assert.equal(level, 0.6);
  assert.equal((await ask('sendSound', { body: '{"listener":"another","over":true}' })).by, null);
  await ask('watch', { query: { what: 'pictures', fps: 99 }, status: 400 });
  await ask('watch', { query: { what: 'noise' }, status: 400 });
  await ask('watch', { query: { what: 'heard', who: 'no name', one: '' }, status: 400 });
  await ask('watch', { query: { what: 'heard', who: 'b2d1', one: '' } });
  assert.ok((await ask('sayHere')).sent_s > 0);
  await ask('sayHere', { fields: { who: '' }, status: 400 });
  // The one without an end begins at once.
  const reader = (await ask('watch', { query: { what: 'pictures', fps: 30 } })).getReader();
  const [first] = openMessages()((await reader.read()).value);
  assert.equal(first.kind, KINDS.alive);
  await reader.cancel();
});

test('light shows', HOW, async () => {
  const { shows: all } = await ask('listLightShows');
  assert.deepEqual(all.map(({ id, mistake }) => [id, mistake?.place ?? null]), [['big-film', null], ['wrong', 'scenes[0].effect']]);
  await ask('playLightShow', { fields: { id: 'nobody' }, status: 404 });
  assert.equal((await ask('playLightShow', { fields: { id: 'wrong' }, status: 422 })).place, 'scenes[0].effect');
  await ask('letDevicesBeep', { status: 409 });
  const { received_s, sent_s } = await ask('listenToLightShows');
  assert.ok(sent_s >= received_s);
  await ask('listenToLightShows', { fields: { delay_s: 99 }, status: 400 });
  await ask('setListeners');
  await ask('setListeners', { body: '{"listeners":[{"id":"kitchen","volume":2}]}', status: 400 });
  await ask('sayHere', { body: '{"who":"kitchen","over":true}' });
  const { light_show: now } = await ask('playLightShow');
  assert.deepEqual([now.id, now.phase], ['big-film', 'playing']);
  const reader = (await ask('watch', { query: { what: 'light_show' } })).getReader();
  const take = openMessages();
  let told = null;
  while (!told) told = take((await reader.read()).value).find(({ kind }) => kind === KINDS.lightShow);
  const { show } = JSON.parse(new TextDecoder().decode(told.bytes));
  await reader.cancel();
  assert.equal((await ask('pauseLightShow')).light_show.phase, 'paused');
  assert.deepEqual(await ask('showStill', { fields: { at_s: 1 } }), { ok: true });
  await ask('showStill', { fields: { at_s: 999 }, status: 400 });
  await ask('showStill', { fields: { id: 'nobody' }, status: 404 });
  assert.equal((await ask('playLightShow', { fields: { from_s: 2 } })).light_show.phase, 'playing');
  assert.match(await ask('getStrip', { query: { id: show.id } }), /PNG/);
  await ask('getStrip', { query: { id: 'nobody' }, status: 404 });
  assert.equal((await ask('getStrip', { query: { id: 'wrong' }, status: 422 })).place, 'scenes[0].effect');
  assert.match(await ask('getSong', { query: { id: show.id } }), /^ID3/);
  await ask('getSong', { query: { id: 'nobody' }, status: 404 });
  assert.equal((await ask('stopLightShow')).light_show, null);
  await ask('listenToLightShows');
  assert.deepEqual((await ask('letDevicesBeep')).order, ['kitchen', 'kitchen', 'kitchen']);
  await ask('playLightShow', { status: 409 });
});

test('several trees', HOW, async () => {
  const { saved, trees } = await ask('saveTree');
  assert.equal(trees.length, 2);
  assert.equal((await ask('getState', { query: { tree: saved } })).tree, saved);
  assert.equal((await ask('playShow', { fields: { id: 'aurora' }, query: { all: '' } })).show.id, 'aurora');
  await ask('saveTree', { fields: { id: '9' }, status: 400 });
  await ask('saveTree', { fields: { id: '1' }, status: 409 });
  await ask('changeTimetable', { body: JSON.stringify({ copy: '1' }), query: { tree: saved } });
  await ask('removeTree', { fields: { id: '1' }, status: 400 });
  await ask('removeTree', { fields: { id: saved } });
  assert.equal((await ask('setLook')).look.fir, 'spruce');
  await ask('setLook', { body: '{}', status: 400 });
});

test('the scan', HOW, async () => {
  assert.ok((await ask('setScanPattern')).pattern);
  await ask('beginPictures', { status: 409 });
  await ask('setScanPattern', { fields: { on: false } });
  await ask('getScanMap', { status: 404 });
  const { id } = await ask('announceVideo');
  await ask('announceVideo', { fields: { size: 0 }, status: 400 });
  await ask('announceVideo', { fields: { size: 2e9 }, status: 413 });
  const piece = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypmp42'), Buffer.alloc(988)]);
  const { have } = await ask('sendVideoPiece', { body: piece, query: { id, at: 0 } });
  assert.equal(have, 1000);
  assert.deepEqual(await ask('sendVideoPiece', { body: piece, query: { id, at: 0 }, status: 409 }), { error: 'at', have });
  await ask('sendVideoPiece', { body: piece, query: { id: 'nobody', at: 0 }, status: 404 });
  await ask('sendVideoPiece', { body: Buffer.alloc(99500), query: { id, at: have }, status: 413 });
  const other = await ask('announceVideo', { fields: { name: 'other.mp4' } });
  await ask('sendVideoPiece', { body: Buffer.alloc(1000, 'x'), query: { id: other.id, at: 0 }, status: 415 });
  assert.equal((await ask('getScan')).videos.length, 1);
  await ask('showMark');
  await ask('useMarks');
  await ask('useMarks', { fields: { strings: [[1]] }, status: 400 });
  await ask('tellDirection');
  assert.deepEqual((await ask('removeVideos')).videos, []);
});

test('all settings as one file', HOW, async () => {
  await ask('undoSettings', { status: 409 });
  assert.equal(await ask('getSettingsBefore'), null);
  const file = await ask('saveSettings');
  assert.equal(file.trees[0].strings.length, 2);
  const { trees } = file;
  assert.equal((await ask('checkSettings', { fields: { trees } })).no_way_back, null);
  await ask('checkSettings', { body: '{}', status: 400 });
  await ask('checkSettings', { fields: { trees, format: 99 }, status: 400 });
  await ask('restoreSettings', { fields: { trees: [{ id: '1', brightness: 1 }] }, status: 400 });
  assert.equal((await ask('restoreSettings', { fields: { trees } })).profiles, 1);
  const former = await ask('getSettingsBefore');
  assert.equal(former.strings, 2);
  await ask('undoSettings', { status: 409 });
  await ask('undoSettings', { fields: { saved: former.saved } });
  // No string of its own, and still the places of the ones before.
  const { revision } = await ask('getSetup');
  await ask('saveSetup', { fields: { revision, strings: [], wound: undefined } });
  assert.ok((await ask('getLayout')).strings[0].of);
  assert.ok((await ask('saveSettings')).trees[0].layout.strings[0].of);
});

test('the password, and whoever has none', HOW, async () => {
  await ask('showSignIn', { status: 303 });
  await ask('setPassword', { fields: { password: 'short' }, status: 400 });
  await ask('setPassword');
  await ask('getState', { status: 401 });
  await ask('getHealth');
  await ask('showSignIn', { status: 401 });
  await ask('signIn', { fields: { password: 'wrong' }, status: 401 });
  await ask('signIn', { status: 303 });
  const { url } = server;
  const form = new URLSearchParams({ password: 'a sample password' });
  const answer = await fetch(`${url}sign-in`, { method: 'POST', body: form, redirect: 'manual' });
  cookie = answer.headers.get('set-cookie').split(';')[0];
  assert.ok((await ask('getState')).password);
  await ask('signOut');
  await ask('setPassword', { fields: { password: null } });
  cookie = '';
});

test('what is refused before anybody looks at it', HOW, async () => {
  await ask('playShow', { body: 'no JSON', status: 400 });
  await ask('playShow', { type: 'text/plain', status: 415 });
  await ask('playShow', { body: `"${'x'.repeat(2e5)}"`, status: 413 });
  await ask('playShow', { headers: { Origin: 'http://example.com' }, status: 403 });
  await stop(server.server);
});

test('a map of real videos, on a server that plays no lights', HOW, async () => {
  fs.rmSync(DATA, { recursive: true, maxRetries: 10 });
  const leds = [60, 40], truth = naturalTree({ leds, turns: 4, seed: 9 });
  const scans = path.join(DATA, 'scans');
  fs.mkdirSync(scans, { recursive: true });
  const keep = (file, value) => fs.writeFileSync(file, JSON.stringify(value));
  keep(path.join(DATA, 'layout.json'), { ...naturalTree({ leds }), wound: { from: 'top' }, guessed: true });
  const phones = phonesAround(truth, [-50, 0, 50]);
  phones.forEach((phone, k) => {
    const view = viewOf(truth, phone, { seed: k });
    keep(path.join(scans, `v${k}.json`), { id: `v${k}`, name: `${k}.mov`, size: 1, leds, state: 'ready', view });
  });
  keep(path.join(scans, 'list.json'), { ids: phones.map((_, k) => `v${k}`) });
  server = await start('--no-players');
  await eventually('there is a map', async () => (await ask('getScan')).map);
  assert.equal((await ask('getScanMap')).seen.length, 100);
  assert.ok((await ask('useScanMap')).map.used);
  assert.ok((await ask('getSetup')).measured);
  await ask('takeBackLayout');
  for (const id of ['getLightMaps', 'searchLights', 'setHomeAssistant'])
    await ask(id, { ...(id === 'setHomeAssistant' && { fields: { address: '127.0.0.1' } }), status: 409 });
  await ask('beginPictures', { status: 409 });
  await ask('watch', { query: { what: 'sound', one: '' }, status: 409 });
});

test('the page of the description hands requests on, but only its own', HOW, async t => {
  const tool = spawn(process.execPath, [path.join(import.meta.dirname, '..', 'tools', 'api-docs.js'), server.url, '--port', '0']);
  t.after(() => tool.kill());
  let said = '';
  tool.stdout.on('data', text => {
    said += text;
  });
  const [url] = await eventually('it listens', () => /http:\/\/127\.0\.0\.1:\d+/.exec(said));
  assert.match(await (await fetch(url)).text(), /openapi\.json/);
  const show = headers => fetch(`${url}/api/show`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: '{"id":"candles"}',
  });
  assert.equal((await (await show({ Origin: url })).json()).show.id, 'candles');
  assert.equal((await show({ Origin: 'http://example.com' })).status, 403);
  assert.equal((await fetch(`${url}/api/scan/state?tree=9`)).status, 404, 'as the server says it');
});

test('every request had its good answer', () => {
  const all = requests.map(({ about }) => about.operationId);
  const missing = all.filter(id => !answered.has(id) && !NOT_TRIED[id]);
  assert.deepEqual(missing, []);
});
