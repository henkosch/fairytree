/* Back and forward among what was on the screen. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { minutes, openPast } from '../web/app/past.js';

const step = (key, more = {}) => ({ key, ...more }), any = () => true;
const walked = (...keys) => { const past = openPast(null); for (const key of keys) past.record(step(key)); return past; };
const back = (past, usable = any) => { const i = past.look(-1, usable); if (i >= 0) past.go(i); return past.now?.key; };
const ahead = (past, usable = any) => { const i = past.look(1, usable); if (i >= 0) past.go(i); return past.now?.key; };

test('back and forward, and a new step takes the place of those one went back from', () => {
  const past = walked('a', 'b', 'c');
  assert.deepEqual([back(past), back(past), back(past), ahead(past), ahead(past), ahead(past)], ['b', 'a', 'a', 'b', 'c', 'c']);
  back(past); back(past);
  past.record(step('d'));
  assert.deepEqual([past.length, ahead(past), back(past)], [2, 'd', 'a']);
  // The one that comes next anyway is no new way.
  const same = walked('a', 'b', 'c');
  back(same); back(same); same.record(step('b'));
  assert.deepEqual([same.length, ahead(same)], [3, 'c']);
  assert.deepEqual([openPast(null).now, openPast(null).look(-1, any)], [null, -1]);
});

test('whatever is changed in a piece of work, it is one step', () => {
  const past = walked('candles');
  for (let i = 0; i < 100; i++) past.record(step('code 1', { text: `version ${i}` }));
  past.record(step('aurora', { params: {} })); past.record(step('aurora', { params: { mint_s: 5 } }));
  assert.equal(past.length, 3);
  assert.deepEqual(past.now.params, { mint_s: 5 });
  back(past);
  assert.equal(past.now.text, 'version 99', 'as it was last');
});

test('what is gone or not allowed is skipped, both ways', () => {
  const past = walked('a', 'gone', 'gone too', 'b'), usable = s => !s.key.startsWith('gone');
  assert.deepEqual([back(past, usable), ahead(past, usable)], ['a', 'b']);
  assert.equal(walked('gone', 'b').look(-1, usable), -1);
});

test('saved under a name it is the same step, and the same thing twice in a row is one', () => {
  const past = walked('candles', 'new Mine');
  past.rename(step('r-1'));
  assert.deepEqual([past.length, back(past), ahead(past)], [2, 'candles', 'r-1']);
  const removed = walked('aurora', 'p-1', 'aurora', 'b');
  back(removed); back(removed); removed.rename(step('aurora'));
  assert.deepEqual([removed.length, removed.at, ahead(removed)], [2, 0, 'b']);
  const empty = openPast(null); empty.rename(step('x'));
  assert.equal(empty.now.key, 'x');
});

test('a closed editor gives the screen back: that is a step back, and forward leads to the program again', () => {
  const past = walked('candles', 'code 1');
  past.returned(step('candles'));
  assert.deepEqual([past.length, past.at, ahead(past)], [2, 0, 'code 1']);
  past.returned(step('aurora'));                         // the tree went on to something else meanwhile
  assert.deepEqual([past.length, past.now.key], [3, 'aurora']);
});

test('fifty steps are kept, also over a reload, and nothing damaged does harm', () => {
  let kept;
  const past = openPast(null, now => { kept = JSON.parse(JSON.stringify(now)); });
  for (let i = 0; i < 70; i++) past.record(step('s' + i));
  back(past);
  const again = openPast(kept);
  assert.deepEqual([again.length, again.now.key, ahead(again)], [50, 's68', 's69']);
  for (const bad of ['x', 5, [], { list: 'x' }, { list: [null, {}, 5], at: 2 }, { list: [step('a')], at: 'x' }, { list: [step('a')], at: 99 }, { list: [step('a')], at: -4 }]) {
    const one = openPast(bad);
    one.record(step('b'));
    assert.equal(one.now.key, 'b', JSON.stringify(bad));
  }
});

test('minutes', () => assert.deepEqual([100, 59.6, 5, 0, -3, 3600].map(minutes), ['1:40', '1:00', '0:05', '0:00', '0:00', '60:00']));

// ------------------------------------------------------- what counts as one step
globalThis.localStorage ??= { getItem: () => null, setItem() {} };
globalThis.document ??= { hidden: false, addEventListener() {}, documentElement: {} };
globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} });
const { isSaved, stepOf } = await import('../web/app/playing.js');
const { find, setOwn } = await import('../web/app/catalogue.js'), { NEW } = await import('../web/app/recipes.js');

test('a recipe that is being written is one step by its name, a show by its id', () => {
  const recipe = (name, strength) => ({ id: NEW, params: { recipe: { id: NEW, name, layers: [{ block: 'background', strength }] } } });
  assert.equal(stepOf(recipe('Lake', 0.5)).key, stepOf(recipe('Lake', 0.9)).key);
  assert.notEqual(stepOf(recipe('Lake', 0.5)).key, stepOf(recipe('Fire', 0.5)).key);
  assert.deepEqual(stepOf({ id: 'candles', params: { count: 9 } }), { key: 'candles', id: 'candles', params: { count: 9 } });
});

test('what was tuned and then saved is the same picture, and another one is not', () => {
  const { effect } = find('candles'), step = stepOf({ id: 'candles', params: { count: 9 } });
  setOwn({ profiles: [{ id: 'p-1', name: 'Nine', effect: 'candles', params: { count: 9 } }, { id: 'p-2', name: 'Ten', effect: 'candles', params: { count: 10 } }] });
  const show = id => ({ id, effect, base: find(id).params, params: {} });
  assert.ok(isSaved(step, show('p-1')) && !isSaved(step, show('p-2')) && !isSaved(step, show('candles')));
  assert.equal(isSaved(step, { id: 'aurora', effect: find('aurora').effect, base: {}, params: {} }), false);
  setOwn({});
  assert.equal(isSaved(stepOf({ id: 'p-1', params: {} }), show('candles')), false, 'one that is gone');
});
