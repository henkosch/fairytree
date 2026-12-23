/* The line on the picture that says what is wrong (web/app/shell/trouble.js). */
import assert from 'node:assert/strict';
import test from 'node:test';
import { need } from '../web/app/ui/i18n.js';
import { troubleText } from '../web/app/shell/trouble.js';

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

test('the worst comes first: no server, then what was stopped, then strings, then trees', () => {
  const state = {
    answers: false,
    stopped: 'candles',
    strings: [{ name: 'Lower', ok: false }],
    trees: [
      { id: '1', name: 'Hall' },
      { id: '2', name: 'Porch', failed: true },
    ],
  };
  const said = [];
  // One after the other is put right.
  for (const better of [{}, { answers: true }, { stopped: null }, { strings: [] }]) {
    said.push(troubleText(Object.assign(state, better)));
  }
  assert.equal(new Set(said).size, 4);
  assert.match(said[2], /Lower/);
  assert.match(said[3], /Porch/);
});
