import assert from 'node:assert/strict';
import test from 'node:test';
import { strings, useTree } from '../effects/engine/draw.js';
import { fromGift, fromPixelblaze, readMap, toGift, toPixelblaze } from '../shared/trees/formats.js';
import livingRoom from '../shared/trees/living_room.js';

test('GIFT coordinates lie between -1 and 1, and go up from 0', () => {
  const lines = toGift(livingRoom)
    .split('\n')
    .map(line => line.split(',').map(Number));
  assert.equal(lines.length, 400);
  const range = c => [Math.min(...lines.map(P => P[c])), Math.max(...lines.map(P => P[c]))];
  assert.ok(lines.flat().every(Number.isFinite));
  assert.equal(Math.max(...[range(0), range(1)].flat().map(Math.abs)), 1);
  assert.equal(range(2)[0], 0);
  assert.ok(range(2)[1] > 2 && range(2)[1] < 5);
});

test('a map written and read again is the same tree', () => {
  useTree(livingRoom);
  const before = strings()
    .flat()
    .flatMap(led => Object.values(led));
  for (const again of [
    fromGift(toGift(livingRoom), [200, 200]),
    fromPixelblaze(toPixelblaze(livingRoom), [200, 200]),
    readMap(toGift(livingRoom), [200, 200]),
    readMap(toPixelblaze(livingRoom), [200, 200]),
  ]) {
    useTree(again);
    assert.deepEqual(
      strings().map(s => s.length),
      [200, 200],
    );
    strings()
      .flat()
      .flatMap(led => Object.values(led))
      .forEach((v, i) => assert.ok(Math.abs(v - before[i]) < 1e-3));
  }
});

test('files from other programs are read', () => {
  const wanted = [
    { points: [[0.5, -1, 0]] },
    {
      points: [
        [1, 0.25, 1.5],
        [-1, 0, 3],
      ],
    },
  ];
  const files = {
    plain: '0.5,-1,0\n1,0.25,1.5\n-1,0,3',
    'mark at the start, CRLF, empty lines': '\uFEFF0.5,-1,0\r\n\r\n1,0.25,1.5\r\n-1,0,3\r\n\r\n',
    'spaces and comments': '# my tree\n// as measured\n  0.5 , -1 ,0 \n1\t0.25\t1.5\n-1 0  3\n',
    'named columns': 'ID,X,Y,Z\n0,0.5,-1,0\n1,1,0.25,1.5\n2,-1,0,3\n',
    'names in another order': 'z,"x",y\n0,0.5,-1\n1.5,1,0.25\n3,-1,0\n',
    'decimal commas': '0,5;-1;0\n1;0,25;1,5\n-1;0;3\n',
    brackets: '[0.5, -1, 0]\n[1, 0.25, 1.5]\n[-1, 0, 3]\n',
    exponents: '5e-1,-1,0\n1,2.5E-1,1.5\n-1,0,3',
    Pixelblaze: '\uFEFF[\n  // the first string\n  [0.5, -1, 0],\n  [1, 0.25, 1.5],\n  [-1, 0, 3],\n]\n',
  };
  for (const [name, text] of Object.entries(files)) assert.deepEqual(readMap(text, [1, 2]).strings, wanted, name);
  assert.equal(readMap(files.plain).strings.length, 1);
});

test('junk is refused, and the message says where it is', () => {
  const refused = [
    ['', /no LEDs/],
    ['# nothing\n', /no LEDs/],
    ['1,2,3\n1,2\n', /line 2/],
    ['1,2,3\n1,2,3,4', /line 2/],
    ['1,2,3\n1,x,3', /line 2.*1,x,3/],
    ['1,2,NaN', /line 1/],
    ['1,2,Infinity', /line 1/],
    ['1,,3', /line 1/],
    ['<html><body>', /line 1/],
    ['FRAME_ID,R_0,G_0,B_0\n0,1,2,3', /line 1/],
    ['x,y,z\n1,2,zebra', /line 2/],
    ['[[1,2,3],[1,2]]', /entry 2/],
    ['[[1,2,3],[1,2,"3"]]', /entry 2/],
    ['[[1,2,3],null]', /entry 2/],
    ['[[1,2,3]', /Pixelblaze/],
  ];
  for (const [text, message] of refused) assert.throws(() => readMap(text), message, text);
  assert.throws(() => fromPixelblaze('function (pixelCount) { return [] }'), /program/);
  assert.throws(() => fromPixelblaze('{"a": 1}'), /Pixelblaze/);
  assert.throws(() => fromGift('1,2,3\n4,5,6', [1]), /strings have 1 LEDs together.*file has 2/);
  for (const lengths of [[], [2, 0], [1.5, 0.5], [3, -1]])
    assert.throws(() => fromGift('1,2,3\n4,5,6', lengths), /length of every string/);
});

test('a file made to be slow is read quickly', () => {
  const blanks = ' '.repeat(200000);
  const from = performance.now();
  assert.throws(() => fromGift(`1,2${blanks}x`), /line 1/);
  assert.equal(fromGift(`(1,2,${blanks}3)`).strings[0].points.length, 1);
  assert.equal(fromPixelblaze(`[[1,2,3]${'\n'.repeat(200000)}]`).strings[0].points.length, 1);
  assert.throws(() => fromPixelblaze(`[${',\t'.repeat(100000)}`), /Pixelblaze/);
  assert.ok(performance.now() - from < 2000);
});
