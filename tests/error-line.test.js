/* The line on the picture that says what is wrong (frontend/shell/error-line.js). */
import assert from 'node:assert/strict';
import test from 'node:test';
import { need } from '../frontend/ui/i18n.js';
import { troubleText } from '../frontend/shell/error-line.js';

await need('ui');
await need('effects');
const well = {
  answers: true,
  stopped: null,
  strings: [
    { name: 'Lower', ok: true },
    { name: '', ok: null },
  ],
};

test('nothing is said while all is well, or before anything is known', () => {
  assert.equal(troubleText(null), '');
  assert.equal(troubleText(well), '');
  assert.equal(troubleText({ answers: true }), '');
});

test('strings that are gone are named, or numbered', () => {
  const strings = [
    { name: 'Lower', ok: false },
    { name: '', ok: false },
    { name: 'Top', ok: true },
  ];
  assert.match(troubleText({ ...well, strings }), /Lower, .*2/);
  assert.doesNotMatch(troubleText({ ...well, strings }), /Top/);
});

test('why a string is dark is said as it is', () => {
  const said = (ok, detail) => troubleText({ ...well, strings: [{ name: 'Lower', ok, detail }] });
  assert.match(said(false, 'no answer'), /^No answer from: Lower/);
  assert.match(said(false, "a driver's own words"), /^No answer from: Lower/);
  assert.match(said(false, 'port taken'), /^Another program .*Lower/);
  assert.match(said(false, 'another string'), /^Other lights .*Lower/);
  assert.match(said(false, 'overlaps'), /^Not played, .*Lower/);
  assert.match(said(false, 'settings'), /^The settings .*Lower/);
  assert.match(said(true, 'no player'), /^The program cannot play on: Lower/, 'the lights answer all the same');
  assert.match(said(true, 'switched off'), /^Switched off .*Lower/);
  assert.match(said(true, 'turned down'), /^Turned down .*Lower/);
  assert.match(said(true, 'taken over'), /own app: Lower/);
  assert.match(said(true, 'not shown'), /^They answer, .*Lower/);
  assert.match(said(false, 'not possible here'), /^This computer .*Lower/);
});

test('of two troubles the first is told, with the names of those that have it', () => {
  const strings = [
    { name: 'Lower', ok: false, detail: 'port taken' },
    { name: 'Middle', ok: false, detail: 'no answer' },
    { name: 'Top', ok: false, detail: 'port taken' },
  ];
  const text = troubleText({ ...well, strings });
  assert.match(text, /Lower, Top/);
  assert.doesNotMatch(text, /Middle/);
});

test('what cannot be saved is said, also if nobody waited for the answer', () => {
  assert.equal(troubleText({ ...well, unsaved: [] }), '');
  assert.match(troubleText({ ...well, unsaved: ['brightness'] }), /^The brightness cannot be saved/);
  assert.match(troubleText({ ...well, unsaved: ['show'] }), /^What is on the tree cannot be saved/);
});

test('that Home Assistant shut the page out is another trouble than a server that is gone', () => {
  assert.match(troubleText({ ...well, answers: false, isShutOut: true }), /^Home Assistant /);
  assert.doesNotMatch(troubleText({ ...well, answers: false, isShutOut: false }), /Home Assistant/);
});

test('the worst comes first: no server, then what was stopped, then strings, then trees, then what is not saved', () => {
  const state = {
    answers: false,
    stopped: 'candles',
    strings: [{ name: 'Lower', ok: false }],
    trees: [
      { id: '1', name: 'Hall' },
      { id: '2', name: 'Porch', failed: true },
    ],
    unsaved: ['brightness', 'show'],
  };
  const said = [];
  // One after the other is put right.
  for (const better of [{}, { answers: true }, { stopped: null }, { strings: [] }, { trees: [] }]) {
    said.push(troubleText(Object.assign(state, better)));
  }
  assert.equal(new Set(said).size, 5);
  assert.match(said[2], /Lower/);
  assert.match(said[3], /Porch/);
});
