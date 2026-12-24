import assert from 'node:assert/strict';
import test from 'node:test';
import { proper, treeOf } from '../tools/lib/measure.js';
import { drawer, strings, useTree } from '../effects/engine/draw.js';
import { fromTable } from '../effects/engine/table.js';
import parker, { numbered } from '../shared/trees/matt_parker_2021.js';

const header = leds => ['FRAME_ID', ...Array.from({ length: leds }, (_, i) => `R_${i},G_${i},B_${i}`)].join();
/** A table for a tree: colour(place, frame) gives each LED's [r, g, b]. */
const write = (layout, frames, colour) => {
  const points = layout.strings.flatMap(s => s.points);
  return [
    header(points.length),
    ...Array.from({ length: frames }, (_, f) => [f, ...points.flatMap(P => colour(P, f))].join()),
  ].join('\n');
};
const small = {
  strings: [
    {
      points: [
        [0, 0, 0],
        [1, 0, 1],
        [0, 1, 2],
      ],
    },
  ],
};

test('on its own tree a table shows its own colours', () => {
  useTree(numbered);
  const colour = ([x, y, z], f) => [Math.round(60 * (x + 1)), Math.round(60 * (y + 1)), (Math.round(70 * z) + f) % 256];
  const draw = drawer(fromTable(write(numbered, 3, colour), numbered), {}, 1);
  numbered.strings[0].points.forEach((P, i) =>
    draw(1 / 30)[i].forEach((v, c) => assert.ok(Math.abs(v - colour(P, 1)[c]) <= 1, `LED ${i + 1}`)),
  );
});

test('a picture keeps its place on any other tree', () => {
  // Red below, green above, blue on one side.
  const table = fromTable(
    write(numbered, 1, ([, y, z]) => [z < 1.6 ? 255 : 0, z < 1.6 ? 0 : 255, y > 0 ? 200 : 0]),
    numbered,
  );
  for (const name of ['living', '1x50', '3x100', '1x1000']) {
    useTree(treeOf(name));
    let right = 0;
    let asked = 0;
    strings().forEach((leds, k) => {
      const frame = drawer(table, {}, k + 1)(0);
      assert.ok(proper(frame.flat(), leds.length));
      leds.forEach(({ height: h, y }, i) => {
        if (Math.abs(h - 0.5) < 0.1 || Math.abs(y) < 1) return;
        asked += 2;
        right +=
          (h < 0.5 ? frame[i][0] > frame[i][1] : frame[i][1] > frame[i][0]) +
          (y > 0 ? frame[i][2] > 100 : frame[i][2] < 100);
      });
    });
    assert.ok(right > 0.95 * asked, `${name}: ${right} of ${asked}`);
  }
});

test('it blends between frames, loops, and turns', () => {
  useTree(small);
  const table = fromTable(`${header(3)}\n0,0,0,0,0,0,0,0,0,0\n1,100,0,0,100,0,0,100,0,0\n`, small);
  const draw = drawer(table, { fps: 10 }, 1);
  assert.deepEqual(
    [0, 0.05, 0.1, 0.15, 0.2, 7.05].map(t => draw(t)[0][0]),
    [0, 50, 100, 50, 0, 50],
  );
  const one = fromTable(`${header(4)}\n0,255,0,0,0,0,0,0,0,0,0,0,0`, {
    strings: [
      {
        points: [
          [1, 0, 0],
          [0, 1, 0],
          [-1, 0, 0],
          [0, -1, 1],
        ],
      },
    ],
  });
  useTree({
    strings: [
      {
        points: [
          [1, 0, 0],
          [0, 1, 0],
          [-1, 0, 0],
          [0, -1, 1],
        ],
      },
    ],
  });
  const brightest = deg => {
    const reds = drawer(one, { turn_deg: deg }, 1)(0).map(px => px[0]);
    return reds.indexOf(Math.max(...reds));
  };
  assert.deepEqual([0, 90, 180].map(brightest), [0, 1, 2]);
});

test('it follows a new tree', () => {
  const table = fromTable(
    write(numbered, 1, () => [10, 20, 30]),
    numbered,
  );
  for (const name of ['1x50', '2x250']) {
    useTree(treeOf(name));
    strings().forEach((leds, k) =>
      assert.deepEqual(
        drawer(table, {}, k + 1)(4),
        leds.map(() => [10, 20, 30]),
      ),
    );
  }
});

test('tables are read as people write them', () => {
  useTree(small);
  const values = '255,0,7,1,2,3,4,5,6';
  const shown = csv => drawer(fromTable(csv, small), {}, 1)(0);
  const usual = shown(`${header(3)}\n0,${values}`);
  const files = {
    'mark, CRLF, empty lines at the end': `\uFEFF${header(3)}\r\n0,${values}\r\n\r\n`,
    'spaces and decimals': `${header(3)}\n0, 255.0 ,0.0,7.2,1,2,3,4,5,6.4999\n`,
    'out of range': `${header(3)}\n0,300,-4,7,1,2,3,4,5,6`,
    'another name for the frame number': `${header(3).replace('FRAME_ID', 'FRAME')}\n0,${values}`,
    'no frame number, other order': `B_0,G_0,R_0,${header(3).split(',').slice(4).join()}\n7,0,255,1,2,3,4,5,6`,
  };
  for (const [name, csv] of Object.entries(files)) assert.deepEqual(shown(csv), usual, name);
  assert.deepEqual(shown(new TextEncoder().encode(files['mark, CRLF, empty lines at the end'])), usual);
});

test('a bad table is refused, and the message says where', () => {
  const refused = [
    ['', /not an animation table/],
    ['1,2,3\n4,5,6', /not an animation table/],
    [header(3), /no frames/],
    [`${header(3)}\n0,1,2`, /line 2.*only 3 of 10/],
    [`${header(3)}\n0,1,2,3,4,5,6,7,8,9\n1,1,2,x,4,5,6,7,8,9`, /line 3.*B_0.*"x"/],
    [`${header(3)}\n0,1,2,,4,5,6,7,8,9`, /line 2/],
    [`${header(3)}\n0,1,2,3,4,5,6,7,8,9,10`, /line 2.*more than 10/],
    [`${header(2)}\n0,1,2,3,4,5,6`, /2 LEDs.*has 3/],
    ['FRAME_ID,R_0,G_0\n0,1,2', /R, G and B/],
    ['FRAME_ID,R_0,G_0,B_0,R_0\n0,1,2,3,4', /R, G and B/],
  ];
  for (const [csv, message] of refused) assert.throws(() => fromTable(csv, small), message, csv);
});

test("Matt Parker's tree is there with and without the LEDs that were not found", () => {
  assert.equal(numbered.strings[0].points.length, 500);
  const places = parker.strings[0].points.map(P => P.join());
  assert.equal(places.length, 482);
  assert.notEqual(places[0], places[1]);
});
