#!/usr/bin/env node
/* Takes the pictures of the documents again, from the page as it is now:
 *
 *   npm run pictures                 all of them
 *   npm run pictures -- NAME ...     only these: trees, page, phone, preview, guide-tuning, ...
 *
 * docs/pictures/trees.webp    four effects side by side, moving, from web/clips
 * docs/pictures/page.jpg      the page on a wide screen
 * docs/pictures/phone.jpg     and on a phone, the cards and the colours
 * docs/pictures/guide-*.jpg   the tools of the page, for the user guide
 * web/preview.jpg             what a link to the demo shows in a chat
 *
 * All but the first and the last also in Hungarian (.hu.jpg). Lights that are
 * found and a tree that is measured are made up: nothing here looks for real ones.
 *
 * Needs Chrome and ffmpeg (tools/lib/chrome.js).
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { RECIPES } from '../web/effects/recipes/index.js';
import livingRoom from '../web/trees/living_room.js';
import { FFMPEG, needHelpers, sleep, withChrome } from './lib/chrome.js';

const ROOT = path.join(import.meta.dirname, '..');
const PICTURES = path.join(ROOT, 'docs', 'pictures');
const asked = process.argv.slice(2);
const wanted = name => !asked.length || asked.includes(name);

function ffmpeg(...args) {
  const done = spawnSync(FFMPEG, ['-v', 'error', '-y', ...args]);
  if (done.status !== 0) throw new Error(String(done.stderr));
}
needHelpers();
fs.mkdirSync(PICTURES, { recursive: true });

// ---------------------------------------------------------- the moving one
/** Side by side, and from which second of its clip each begins: where it is full of light. */
const TREES = [
  ['blades', 1],
  ['blaze_gusty', 0.9],
  ['flood', 1],
  ['echoes_3d', 0.2],
];
// The end is blended into the beginning, so it goes round without a jump.
const LONG = 6;
const BLEND = 0.8;
const FPS = 14;
if (wanted('trees')) {
  const beside =
    TREES.map(
      ([, from], k) => `[${k}]trim=start=${from},setpts=PTS-STARTPTS,fps=${FPS},scale=276:-2,setsar=1[t${k}];`,
    ).join('') +
    TREES.map((_, k) => `[t${k}]`).join('') +
    `hstack=${TREES.length},split[a][b];`;
  ffmpeg(
    ...TREES.flatMap(([id]) => ['-i', path.join(ROOT, 'web', 'clips', id + '.mp4')]),
    '-filter_complex',
    `${beside}[a]trim=${BLEND}:${LONG},setpts=PTS-STARTPTS,fps=${FPS}[rest];[b]trim=0:${BLEND},setpts=PTS-STARTPTS,fps=${FPS}[start];[rest][start]xfade=duration=${BLEND}:offset=${LONG - 2 * BLEND}`,
    '-c:v',
    'libwebp_anim',
    '-lossless',
    '0',
    '-q:v',
    '85',
    '-compression_level',
    '3',
    '-loop',
    '0',
    path.join(PICTURES, 'trees.webp'),
  );
}

// ------------------------------------------------------------- made-up answers
/** Two strings on a network that belongs to nobody (192.0.2.x is kept for documents). */
const SETUP = {
  revision: 'made-up',
  strings: [],
  wound: null,
  measured: false,
  unmeasured: [],
  drivers: [{ id: 'govee', name: 'Govee (LAN)', settings: [{ key: 'address', label: 'IP address', required: true }] }],
};
const FOUND = {
  port_taken: false,
  found: [21, 22].map(n => ({
    driver: 'govee',
    id: 'made-up-' + n,
    name: 'Govee H80C4',
    address: '192.0.2.' + n,
    leds: 200,
  })),
};
/** Our own tree, as if three videos had shown most of it. */
const SEEN = livingRoom.strings
  .flatMap(s => s.points)
  .map((_, i) => {
    if (i % 37 === 5) return 0;
    return i % 11 === 3 || i % 53 === 20 ? 1 : 2;
  });
const count = n => SEEN.filter(v => v === n).length;
const SCAN = {
  ffmpeg: true,
  system: 'linux',
  leds: livingRoom.strings.map(s => s.points.length),
  wound: null,
  cycle_s: 5.5,
  pattern: true,
  before: false,
  solving: null,
  unsolved: null,
  videos: [361, 372, 355].map((read, i) => ({
    id: 'v' + i,
    name: `video-${i + 1}.mov`,
    size: 1,
    have: 1,
    state: 'ready',
    progress: 0,
    read,
    problem: null,
  })),
  map: {
    id: 'made-up',
    old: false,
    used: false,
    poor: false,
    mirror: null,
    well: count(2),
    once: count(1),
    guessed: count(0),
    turns: 9,
    clockwise: true,
  },
  next: 'enough',
};
/** Answers these requests in the page instead of the server. */
const faking = answers => `{
  const real = window.fetch, made = ${JSON.stringify(answers)};
  window.fetch = async (address, options) => {
    const what = String(address).replace(/^api\\//, '');
    if (made[what]) return new Response(JSON.stringify(made[what]), { headers: { 'Content-Type': 'application/json' } });
    const answer = await real(address, options);
    if (what !== 'state') return answer;
    return new Response(JSON.stringify({ ...await answer.json(), players: true, strings: [{ name: '', driver: 'simulated', ok: true }] }), { headers: { 'Content-Type': 'application/json' } });
  };
}`;

// ------------------------------------------------------------------ the stills
/** Waits until something is there. */
const thereIs = selector =>
  `new Promise(done => { const wait = setInterval(() => { if (document.querySelector('${selector}')) { clearInterval(wait); done(); } }, 100); })`;
const click = selector => `document.querySelector('${selector}').click()`;
/** One of the four places, and a tool in it by the key of its name. */
const place = id => click(`#places [value=${id}]`);
const openTool = (id, key) => [
  place(id),
  `(async () => { const { t } = await import('./app/i18n.js'); [...document.querySelectorAll('#toolBox .choice, #toolBox .home button')].find(b => (b.querySelector('b') ?? b).textContent === t('${key}')).click(); })()`,
];
const post = (what, body) =>
  `fetch('api/${what}', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: ${JSON.stringify(JSON.stringify(body))} })`;
const below = (
  selector,
  by = 0,
) => `{ const side = document.querySelector('#side'), box = getComputedStyle(side).overflowY === 'auto' ? side : document.scrollingElement;
  box.scrollTop += document.querySelector('${selector}').getBoundingClientRect().top - document.querySelector('#stage').getBoundingClientRect().bottom * (box === side ? 0 : 1) - ${by}; }`;
/** Where an effect is full of light, in seconds. */
const BEST = { blades: 6.9, blaze_gusty: 45.2, echoes_3d: 8.6, comets_impact: 9, 'r-hearth': 6, galaxy: 6 };
/** What plays, at its best moment: on the tree, and on the cards as well. */
const moment = `(async () => { const { find } = await import('./shared/catalogue.js'), { titleOf } = await import('./app/names.js'), now = document.querySelector('#now').textContent, best = ${JSON.stringify(BEST)};
  const id = Object.keys(best).find(id => titleOf(id) === now);
  if (id) view3d.play(find(id).effect, {}, { at: best[id], blend: 0 });
  for (const video of document.querySelectorAll('.card video')) { video.pause(); if (video.src) video.currentTime = 2.2; } })()`;

const PHONE = { width: 390, height: 844, sharp: 2, phone: true };
const WIDE = { width: 1360, height: 800 };
const FAVOURITES = ['blades', 'blaze_gusty', 'echoes_3d', 'comets_impact', 'r-hearth'];
const slot = (start, play, brightness, every_min = 10) => ({
  days: [1, 2, 3, 4, 5, 6, 7],
  start,
  play,
  every_min,
  brightness,
});
/** The server as it is for a picture: that effect, and nothing that changes it. The page starts anew with it. */
const playing = (id, ...more) => [
  post('timetable', { on: false, slots: [] }),
  post('show', { id }),
  ...more,
  'location.reload()',
];
/** Somebody who has made a few effects, in every way there is. */
const MINE = `{
  const kept = JSON.parse(localStorage.getItem('magic-fairy-tree')), called = kept.language === 'hu' ? ['Lampionok', 'Téli este', 'Szilveszter', 'Vörös galaxis', 'Kék ég'] : ['Lantern walk', 'Winter evening', 'New Year', 'Red galaxy', 'Blue sky'];
  const [draft, evening, party] = ${JSON.stringify(['r-lanterns', 'r-polar_night', 'r-ice_disco'].map(id => RECIPES.find(r => r.id === id)))};
  localStorage.setItem('magic-fairy-tree', JSON.stringify({ ...kept, drafts: [{ key: 'made-up', recipe: { ...draft, id: 'r-new', name: called[0] } }] }));
  localStorage.setItem('magic-fairy-tree-demo', JSON.stringify({ recipes: [{ ...party, id: 'r-made-up-1', name: called[2], flashes: false }, { ...evening, id: 'r-made-up-2', name: called[1], flashes: false }],
    profiles: [{ id: 'p-made-up', name: called[3], effect: 'galaxy', params: { core: [255, 70, 20], arm: [255, 0, 60], dust: [200, 0, 40] }, flashes: false }] }));
  localStorage.setItem('magic-fairy-tree-code', JSON.stringify({ works: [{ key: 'made-up-2', name: called[4], mine: true, text: "import { paintBy } from 'magic-fairy-tree';\\nexport default { title: '" + called[4] + "', colors(t, p) { return paintBy(p, h => [30 * h, 90 * h, 60 + 195 * h]); } };" }] }));
}`;
/** name, address, size, and what to do one after the other. */
const STILLS = [
  { name: 'page', address: '?demo#show=blades', size: WIDE },
  { name: 'phone', half: 'cards', address: '?demo#show=echoes_3d', size: PHONE },
  { name: 'phone', half: 'colours', address: '?demo#show=comets_impact', size: PHONE, act: [click('#tune')] },
  {
    name: 'guide-tuning',
    address: '?demo#show=galaxy',
    size: WIDE,
    act: [
      click('.card[data-id=galaxy] .pencil'),
      `{ const colour = (k, value) => { const input = document.querySelectorAll('#sheet .colour input')[k]; input.value = value; input.dispatchEvent(new Event('input')); }; colour(0, '#ff8c28'); colour(1, '#ff2850'); document.querySelector('#side').scrollTop -= 60; }`,
    ],
    live: true,
  },
  {
    name: 'guide-tree',
    half: 'row',
    address: '?demo#show=blaze_gusty&tree=wide',
    size: PHONE,
    act: [click('#shape'), 'view3d.ready()'],
  },
  {
    name: 'guide-tree',
    half: 'details',
    address: '?demo#show=blaze_gusty&tree=small',
    size: PHONE,
    act: [click('#shape'), 'view3d.ready()', click('#sheet .new'), 'document.activeElement.blur()', 'view3d.ready()'],
  },
  {
    name: 'guide-mine',
    address: '?demo#show=blaze_gusty',
    size: { ...PHONE, height: 1040 },
    before: MINE,
    act: [place('mine')],
  },
  {
    name: 'guide-lab',
    half: 'start',
    address: '?demo#show=blaze_gusty',
    size: PHONE,
    act: openTool('mine', 'mine.by_layers'),
  },
  {
    name: 'guide-lab',
    half: 'layers',
    address: '?demo#show=r-hearth',
    size: PHONE,
    act: [click('#tune'), below('.labtop', 0)],
  },
  {
    name: 'guide-code',
    address: '?demo',
    size: WIDE,
    act: [
      ...openTool('mine', 'mine.by_code'),
      thereIs('.code-host'),
      click('.code-tabs button:nth-child(2)'),
      click('.code-list button:last-child'),
      'new Promise(done => { const wait = setInterval(() => { if (view3d.seconds() > 14.5 && view3d.seconds() < 20) { clearInterval(wait); done(); } }, 100); })',
    ],
    live: true,
  },
  {
    name: 'guide-groups',
    address: './',
    size: PHONE,
    act: [
      ...playing('echoes_3d', ...FAVOURITES.map(id => post('favourite', { id, on: true }))),
      place('plan'),
      below('.part', -6),
    ],
  },
  {
    name: 'guide-timetable',
    address: './',
    size: PHONE,
    act: [
      ...FAVOURITES.map(id => post('favourite', { id, on: true })),
      post('timetable', {
        on: true,
        slots: [
          slot('07:00', { group: 'g-calm' }, 70),
          slot('16:00', { group: 'favourites' }, 100, 3),
          slot('22:00', { group: 'g-night' }, 40, 30),
          slot('23:30', null, 100),
        ],
      }),
      'location.reload()',
      place('plan'),
      below('#toolTitle', 14),
    ],
  },
  {
    name: 'guide-setup',
    address: './',
    size: PHONE,
    before: faking({ setup: SETUP, 'setup/search': FOUND }),
    act: [
      ...playing('blades'),
      ...openTool('settings', 'setup.title'),
      click('[data-key=search]'),
      below('.heading', 4),
    ],
  },
  {
    name: 'guide-scan',
    half: 'steps',
    address: './',
    size: PHONE,
    before: faking({ 'scan/state': { ...SCAN, map: null, videos: [], pattern: false, next: 'front' } }),
    act: [...playing('blaze_gusty'), ...openTool('settings', 'scan.title'), below('#toolBox section', 10)],
  },
  {
    name: 'guide-scan',
    half: 'map',
    address: './',
    size: PHONE,
    before: faking({ 'scan/state': SCAN, 'scan/map': { layout: livingRoom, seen: SEEN } }),
    act: [...openTool('settings', 'scan.title'), 'view3d.ready()', below('.scan-videos li:last-child', 10)],
    live: true,
  },
  {
    name: 'guide-flashing',
    address: '?demo#show=comets_impact',
    size: { ...PHONE, height: 680 },
    act: [...openTool('settings', 'flashing.title')],
  },
  {
    name: 'guide-share',
    address: './',
    size: PHONE,
    before: `navigator.share = undefined; Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => {} } });`,
    act: [...playing('blaze_gusty'), click('#share')],
  },
];
/** Only the tree and the name, for a link in a chat. The page allows no styles from outside, but these are its own elements. */
const BARE = `document.querySelector('#full').click();
  for (const e of document.querySelectorAll('.controls, .corner, .playing-now, #elsewhere')) e.style.display = 'none';
  Object.assign(document.querySelector('.title').style, { left: '610px', top: '195px', right: '20px' });
  Object.assign(document.querySelector('h1').style, { fontSize: '96px', maxWidth: '500px', lineHeight: 1.05 });
  view3d.lookFrom([3.75, 1.25, 2.65], [1.55, 0.98, 0.45])`;

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'tree-stills-'));
const png = name => path.join(work, name + '.png');
const jobs = STILLS.filter(s => wanted(s.name));
const preview = wanted('preview');
if (jobs.length || preview)
  await withChrome(async open => {
    const ready = async page => {
      await page.wait(`document.body?.classList.contains('ready')`);
      await page.run('view3d.ready()');
    };
    async function shoot({ address, size, before, act = [], live }, file) {
      // What one picture made up must not be in the next one.
      const page = await open(address, {
        ...size,
        before: `localStorage.removeItem('magic-fairy-tree-demo'); localStorage.removeItem('magic-fairy-tree-code');\n${before ?? ''}`,
      });
      await ready(page);
      for (const one of act) {
        await page.run(one);
        await sleep(one === 'location.reload()' ? 1500 : 700);
        if (one === 'location.reload()') await ready(page);
      }
      await sleep(4000); // blends are over, and the cards' videos are there
      if (!live) {
        await page.run(moment);
        await sleep(450);
      }
      await page.shot(png(file));
      await page.close();
    }
    for (const language of ['en', 'hu'])
      for (const s of jobs)
        await shoot({ ...s, size: { ...s.size, language } }, [s.name, s.half, language].filter(Boolean).join('.'));
    if (preview)
      await shoot({ address: '?demo#show=blaze_gusty', size: { width: 1200, height: 630 }, act: [BARE] }, 'preview');
  });
for (const [language, ending] of [
  ['en', '.jpg'],
  ['hu', '.hu.jpg'],
])
  for (const name of new Set(jobs.map(s => s.name))) {
    const [one, two] = jobs.filter(s => s.name === name);
    const to = path.join(PICTURES, name + ending);
    const from = s => png([name, s.half, language].filter(Boolean).join('.'));
    if (two)
      ffmpeg(
        '-i',
        from(one),
        '-i',
        from(two),
        '-filter_complex',
        '[0]pad=iw+40:ih:0:0:0x0d1511[a];[a][1]hstack,scale=-2:1000',
        '-q:v',
        '4',
        to,
      );
    else ffmpeg('-i', from(one), ...(one.size.phone ? ['-vf', 'scale=600:-2'] : []), '-q:v', '4', to);
  }
if (preview) ffmpeg('-i', png('preview'), '-q:v', '3', path.join(ROOT, 'web', 'preview.jpg'));
fs.rmSync(work, { recursive: true, force: true });
for (const name of fs.readdirSync(PICTURES))
  console.log(name, Math.round(fs.statSync(path.join(PICTURES, name)).size / 1024) + ' kB');
