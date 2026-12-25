/* The scan on trees whose LEDs are known. The solver is told what a video would
 * tell, so no video is needed; the one test that films is left out without ffmpeg.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { aboutVideo, whereNext } from '../server/scan/scan-advice.js';
import { decode } from '../server/scan/worker/decode.js';
import { haveFfmpeg } from '../server/lib/ffmpeg.js';
import { TREES, compare, phonesAround, viewOf } from '../tools/lib/made-up-scan.js';
import { solve } from '../server/scan/worker/solve.js';
import { forEachLed, togetherOf } from '../server/scan/shared-colours.js';
import { groupsOf } from '../effects/measuring/scan.js';
import { film } from '../tools/lib/made-up-film.js';
import markedTree from '../shared/trees/marked.js';
import naturalTree from '../shared/trees/natural.js';

const viewsOf = (truth, sides, see) =>
  phonesAround(truth, sides, { seed: 3 }).map((cam, k) => viewOf(truth, cam, { seed: k, ...see }));

for (const name of ['1x100, few turns', '3x100 from the top', '1x500, dense', '2x150 stacked', '1x50, wide'])
  test(`finds the LEDs of ${name}`, () => {
    const { tree, sides } = TREES[name];
    const truth = naturalTree(tree);
    const found = solve(viewsOf(truth, sides), { sizes: tree.leds });
    const { median, most } = compare(found.layout, truth);
    assert.ok(median < 0.5, `median ${median.toFixed(2)}, 90% ${most.toFixed(2)}`);
    assert.ok(most < 1, `median ${median.toFixed(2)}, 90% ${most.toFixed(2)}`);
    assert.equal(found.other, null);
    assert.equal(found.poor, false);
    assert.equal(found.clockwise, !!tree.clockwise);
    assert.deepEqual(
      found.layout.strings.map(s => s.points.length),
      tree.leds,
    );
  });

test('finds the LEDs of strings on which some share a colour', () => {
  const leds = [375, 100];
  const sharing = [2, 1];
  const truth = naturalTree({ leds, turns: 8, seed: 31 });
  const middles = {
    strings: truth.strings.map(({ points }, s) => ({
      points: Array.from({ length: Math.ceil(leds[s] / sharing[s]) }, (_, group) => {
        const own = points.slice(group * sharing[s], (group + 1) * sharing[s]);
        return [0, 1, 2].map(axis => own.reduce((sum, point) => sum + point[axis], 0) / own.length);
      }),
    })),
  };
  const sizes = groupsOf(leds, sharing);
  assert.deepEqual(sizes, [188, 100]);
  assert.equal(togetherOf(leds, sharing).length, 288);
  const groups = solve(viewsOf(middles, [-60, -20, 25, 60]), { sizes });
  const found = forEachLed(groups, leds, sharing);
  assert.deepEqual(
    found.layout.strings.map(string => string.points.length),
    leds,
  );
  assert.equal(found.seen.length, 475);
  assert.equal(found.seen[374], groups.seen[187], 'the last one is alone');
  assert.equal(found.seen[375], groups.seen[188], 'the next string');
  assert.deepEqual(found.layout.strings[1], groups.layout.strings[1], 'nothing changes where each has its own');
  const { median, most } = compare(found.layout, truth);
  assert.ok(median < 0.6 && most < 1.2, `median ${median.toFixed(2)}, 90% ${most.toFixed(2)}`);
});

test('a mirrored result is never handed out silently', () => {
  // A tree one can see through, and two videos from nearly the same side: nothing tells it from its mirror image.
  for (const clockwise of [false, true]) {
    const truth = naturalTree({ leds: [100], turns: 5, seed: 61, clockwise });
    const views = viewsOf(truth, [-20, 20], { front: 0.8, behind: 0.8 });
    const found = solve(views, { sizes: [100] });
    assert.ok(found.other || found.clockwise === clockwise);
    if (found.other)
      for (const said of [clockwise, !clockwise])
        assert.equal(solve(views, { sizes: [100], hints: { clockwise: said } }).clockwise, said);
  }
});

test('short strings work, and a weak video among good ones does no harm', () => {
  for (const leds of [20, 25, 30, 40]) {
    const truth = naturalTree({ leds: [leds], turns: 3, seed: leds, clockwise: leds === 25 });
    const found = solve(viewsOf(truth, [-50, 0, 50]), { sizes: [leds] });
    assert.ok(compare(found.layout, truth).median < 0.6, `${leds} LEDs`);
    assert.equal(found.poor, false);
    assert.ok(found.other || found.clockwise === (leds === 25), `${leds} LEDs, the other way round`);
  }
  const truth = naturalTree({ leds: [100], turns: 5 });
  const good = viewsOf(truth, [-50, 0, 50]);
  const [weak] = viewsOf(truth, [20]);
  for (const few of [3, 9, 13]) {
    const found = solve([...good, { ...weak, points: weak.points.filter((_, i) => i % 4 === 0).slice(0, few) }], {
      sizes: [100],
    });
    assert.ok(compare(found.layout, truth).median < 0.5, `${few} lights in the weak one`);
  }
  assert.equal(solve([good[0]], { sizes: [100] }).poor, false, 'one video alone is no reason to complain');
});

test('the same video twice is not two sides', () => {
  const truth = naturalTree({ leds: [100], turns: 5 });
  const [one, other] = viewsOf(truth, [-30, 30]);
  assert.ok(solve([one, one, one], { sizes: [100] }).seen.every(n => n < 2));
  assert.ok(solve([one, other], { sizes: [100] }).seen.filter(n => n > 1).length > 20);
});

test('a string that hangs up and down is a poor map, and is called so', () => {
  const hung = {
    strings: [
      {
        points: Array.from({ length: 100 }, (_, i) => {
          const part = (i / 100) * 8;
          const up = Math.floor(part);
          const h = up % 2 ? 1 - part + up : part - up;
          const r = 6 * (1 - 0.9 * h);
          return [r * Math.cos((up * Math.PI) / 4), r * Math.sin((up * Math.PI) / 4), 25 * h];
        }),
      },
    ],
  };
  assert.equal(solve(viewsOf(hung, [-50, 0, 50]), { sizes: [100] }).poor, true);
});

test('whatever the videos hold, the solver does not break', () => {
  const nothing = { width: 540, height: 960, points: [], maybe: [] };
  const heap = { ...nothing, points: Array.from({ length: 20 }, (_, id) => ({ id, u: 100, v: 100 })) };
  assert.equal(solve([], { sizes: [50] }), null);
  assert.equal(solve([nothing], { sizes: [50] }), null);
  for (const views of [[heap], [heap, nothing, heap]]) {
    const found = solve(views, { sizes: [20, 1, 5] });
    if (found)
      assert.ok(
        found.layout.strings
          .flatMap(s => s.points)
          .flat()
          .every(Number.isFinite),
      );
  }
});

test('says what would help', () => {
  const truth = naturalTree({ leds: [200] });
  const view = viewsOf(truth, [0])[0];
  assert.equal(aboutVideo(view), null);
  assert.equal(aboutVideo({ ...view, lost: 0.5 }), 'shaky');
  assert.equal(aboutVideo({ ...view, room: 120 }), 'bright_room');
  assert.equal(aboutVideo({ ...view, lost: 0.5, glare: 80 }), 'too_bright');
  assert.equal(aboutVideo({ ...view, points: view.points.filter(p => p.id % 9 === 0) }), 'few');
  assert.equal(
    aboutVideo({
      ...view,
      points: view.points
        .map(p => ({ ...p, u: 2.4 * (p.u - 270) + 270, v: 2.4 * (p.v - 480) + 480 }))
        .filter(p => p.u > 0 && p.u < 540 && p.v > 0 && p.v < 960),
    }),
    'too_close',
  );
  assert.equal(
    aboutVideo({ ...view, points: view.points.slice(0, 90).map(p => ({ ...p, u: 0.4 * p.u, v: 0.4 * p.v })) }),
    'too_far',
  );

  const seenFrom = sides => {
    const found = solve(viewsOf(truth, sides), { sizes: [200] });
    return whereNext(found.sides, found.layout, found.seen);
  };
  assert.equal(whereNext([], truth, []), 'front');
  assert.ok(['left', 'right'].includes(seenFrom([0])));
  assert.equal(seenFrom([-50, 0, 50]), 'enough', 'three places well apart');
  assert.notEqual(seenFrom([0, 0, 2]), 'enough');
});

test('more to the left is really the left of who faces the tree', () => {
  // All LEDs on one side of the trunk are seen well, the others not: seen from the front the first are on the right.
  const layout = naturalTree({ leds: [200] });
  const front = Math.PI / 4;
  const right = layout.strings[0].points.map(([x, y]) => (Math.sin(Math.atan2(y, x) - front) > 0 ? 3 : 0));
  assert.equal(whereNext([front], layout, right), 'left');
  assert.equal(
    whereNext(
      [front],
      layout,
      right.map(n => 3 - n),
    ),
    'right',
  );
});

test('the turns marked by hand give a usable tree', () => {
  for (const settings of [
    { leds: [200, 200], turns: 7.5 },
    { leds: [150], turns: 6, from: 'top', clockwise: true },
    { leds: [100, 100], stacked: true, turns: 9 },
  ]) {
    const truth = naturalTree({ ...settings, seed: 5 });
    // The LEDs nearest to the front, one for each time the wire passes there.
    const marks = truth.strings.map(({ points }) => {
      const side = points.map(([x, y]) => {
        const a = Math.atan2(y, x) - Math.PI / 4;
        return Math.atan2(Math.sin(a), Math.cos(a));
      });
      return side
        .map((_, i) => i)
        .filter(i => i && side[i] * side[i - 1] <= 0 && Math.abs(side[i]) < 1.5 && Math.abs(side[i - 1]) < 1.5)
        .filter((i, k, all) => !k || i - all[k - 1] > 4);
    });
    const { median } = compare(
      markedTree({ leds: settings.leds, marks, clockwise: !!settings.clockwise, stacked: !!settings.stacked }),
      truth,
    );
    assert.ok(median < 2.5, `${JSON.stringify(settings)}: ${median.toFixed(2)}`);
  }
  for (const marks of [
    [[], []],
    [[5], [0, 1]],
    [[0, 1, 2], [49]],
  ]) {
    const points = markedTree({ leds: [50, 50], marks }).strings.flatMap(s => s.points);
    assert.equal(points.length, 100);
    assert.ok(points.flat().every(Number.isFinite));
  }
});

test('reads the middle of LEDs that blink together', { skip: !(await haveFfmpeg()) && 'no ffmpeg here' }, async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'tree-film-'));
  const file = path.join(folder, 'film.mp4');
  try {
    const truth = naturalTree({ leds: [60], turns: 3 });
    const [cam] = phonesAround(truth, [0]);
    await film(truth, cam, file, { seconds: 9, sharing: [2] });
    const view = await decode(file, 30, () => {}, togetherOf([60], [2]));
    assert.ok(view.points.length > 12, `${view.points.length} read`);
    const { points } = viewOf(truth, cam, { noise: 0, wrong: 0, front: 1, behind: 1 });
    // Either their middle, or the one that can be seen.
    const ways = view.points.map(({ id, u, v }) => {
      const [a, b] = points.slice(2 * id, 2 * id + 2);
      return [{ u: (a.u + b.u) / 2, v: (a.v + b.v) / 2 }, a, b].map(place => [u - place.u, v - place.v]);
    });
    // The hand sways, so all are off by the same few pixels.
    const [byU, byV] = [0, 1].map(axis => ways.map(([middle]) => middle[axis]).sort((a, b) => a - b)[ways.length >> 1]);
    const off = ways.map(three => Math.min(...three.map(([u, v]) => Math.hypot(u - byU, v - byV))));
    assert.ok(off.filter(away => away > 5).length <= 1, off.map(away => away.toFixed(0)).join(' '));
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});

test('reads a film held by hand', { skip: !(await haveFfmpeg()) && 'no ffmpeg here' }, async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'tree-film-'));
  const file = path.join(folder, 'film.mp4');
  try {
    const truth = naturalTree({ leds: [40], turns: 3 });
    const [cam] = phonesAround(truth, [0]);
    await film(truth, cam, file, { seconds: 9 });
    const view = await decode(file, 40);
    const would = viewOf(truth, cam, { noise: 0, wrong: 0, front: 1, behind: 1 });
    assert.ok(view.points.length > 15, `${view.points.length} read`);
    // The hand sways, so all are off by the same few pixels.
    const off = view.points.map(p => {
      const w = would.points.find(q => q.id === p.id);
      return [p.u - w.u, p.v - w.v];
    });
    const middle = k => off.map(o => o[k]).sort((a, b) => a - b)[off.length >> 1];
    const wrong = off.filter(([u, v]) => Math.hypot(u - middle(0), v - middle(1)) > 5).length;
    assert.ok(wrong <= 1, `${wrong} misread`);
    // Files that only name another file to read, dressed up as a video.
    for (const words of [
      'not a film',
      `<!--free--><MPD xmlns="urn:mpeg:dash:schema:mpd:2011"><Period><AdaptationSet><Representation id="0"><BaseURL>film.mp4</BaseURL></Representation></AdaptationSet></Period></MPD>`,
      `#EXTM3U\n#EXTINF:9,\nfilm.mp4\n`,
      "ffconcat version 1.0\nfile 'film.mp4'\n",
    ]) {
      fs.writeFileSync(path.join(folder, 'fake.mp4'), words);
      await assert.rejects(decode(path.join(folder, 'fake.mp4'), 40), { word: 'no_video' }, words.slice(0, 20));
    }
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});
