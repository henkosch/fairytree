/* The still pictures of the documents: for each its address, its size, and what
 * is done on the page before it is taken (in-page.js).
 */
import { RECIPES } from '../../web/effects/recipes/index.js';
import livingRoom from '../../web/trees/living_room.js';
import {
  RELOAD,
  TREE_IS_READY,
  answerInstead,
  click,
  copyInsteadOfSharing,
  madeSomeEffects,
  openPlace,
  openTool,
  post,
  scrollTo,
  showOnlyTree,
  tuneColours,
  waitForElement,
  waitForSecond,
} from './in-page.js';
import { FOUND, HAS_LIGHTS, SCAN, SEEN, SETUP } from './made-up-answers.js';

/** Where an effect is full of light, in seconds. */
export const BEST_SECONDS = {
  blades: 6.9,
  blaze_gusty: 45.2,
  echoes_3d: 8.6,
  comets_impact: 9,
  'r-hearth': 6,
  galaxy: 6,
};

const PHONE = { width: 390, height: 844, sharp: 2, phone: true };
const WIDE = { width: 1360, height: 800 };

const FAVOURITES = ['blades', 'blaze_gusty', 'echoes_3d', 'comets_impact', 'r-hearth'];
const addFavourites = FAVOURITES.map(id => post('favourite', { id, on: true }));
const slot = (start, play, brightness, every_min = 10) => ({
  days: [1, 2, 3, 4, 5, 6, 7],
  start,
  play,
  every_min,
  brightness,
});
/** The server as it is for a picture: that effect, and nothing that changes it. The page starts anew with it. */
const playing = (id, ...more) => [post('timetable', { on: false, slots: [] }), post('show', { id }), ...more, RELOAD];

const recipe = id => RECIPES.find(one => one.id === id);
const OWN_RECIPES = { draft: recipe('r-lanterns'), evening: recipe('r-polar_night'), party: recipe('r-ice_disco') };
const OWN_NAMES = {
  en: {
    draft: 'Lantern walk',
    evening: 'Winter evening',
    party: 'New Year',
    profile: 'Red galaxy',
    code: 'Blue sky',
  },
  hu: { draft: 'Lampionok', evening: 'Téli este', party: 'Szilveszter', profile: 'Vörös galaxis', code: 'Kék ég' },
};

/**
 * name      of its file. Two of the same name are the halves of one picture, and `half` tells them apart
 * address, size
 * before    a script that runs before those of the page
 * act       what to do then, one after the other
 * live      as it is after that; otherwise what plays is shown at its best moment
 */
export const STILLS = [
  { name: 'page', address: '?demo#show=blades', size: WIDE },
  { name: 'phone', half: 'cards', address: '?demo#show=echoes_3d', size: PHONE },
  { name: 'phone', half: 'colours', address: '?demo#show=comets_impact', size: PHONE, act: [click('#tune')] },
  {
    name: 'guide-tuning',
    address: '?demo#show=galaxy',
    size: WIDE,
    act: [click('.card[data-id=galaxy] .pencil'), tuneColours(['#ff8c28', '#ff2850'])],
    live: true,
  },
  {
    name: 'guide-tree',
    half: 'row',
    address: '?demo#show=blaze_gusty&tree=wide',
    size: PHONE,
    act: [click('#shape'), TREE_IS_READY],
  },
  {
    name: 'guide-tree',
    half: 'details',
    address: '?demo#show=blaze_gusty&tree=small',
    size: PHONE,
    act: [click('#shape'), TREE_IS_READY, click('#sheet .new'), 'document.activeElement.blur()', TREE_IS_READY],
  },
  {
    name: 'guide-mine',
    address: '?demo#show=blaze_gusty',
    size: { ...PHONE, height: 1040 },
    before: madeSomeEffects(OWN_RECIPES, OWN_NAMES),
    act: [openPlace('mine')],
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
    act: [click('#tune'), scrollTo('.labtop')],
  },
  {
    name: 'guide-code',
    address: '?demo',
    size: WIDE,
    act: [
      ...openTool('mine', 'mine.by_code'),
      waitForElement('.code-host'),
      click('.code-tabs button:nth-child(2)'),
      click('.code-list button:last-child'),
      waitForSecond(14.5, 20),
    ],
    live: true,
  },
  {
    name: 'guide-groups',
    address: './',
    size: PHONE,
    act: [...playing('echoes_3d', ...addFavourites), click('#favourites'), scrollTo('#moods button', 12)],
  },
  {
    name: 'guide-timetable',
    address: './',
    size: PHONE,
    act: [
      ...addFavourites,
      post('timetable', {
        on: true,
        slots: [
          slot('07:00', { group: 'g-calm' }, 70),
          slot('16:00', { group: 'favourites' }, 100, 3),
          slot('22:00', { group: 'g-night' }, 40, 30),
          slot('23:30', null, 100),
        ],
      }),
      RELOAD,
      openPlace('plan'),
      scrollTo('#toolTitle', 14),
    ],
  },
  {
    name: 'guide-setup',
    address: './',
    size: { ...PHONE, height: 1040 },
    before: answerInstead({ setup: SETUP, 'setup/search': FOUND }),
    act: [
      ...playing('blades'),
      ...openTool('settings', 'setup.title'),
      click('[data-key=search]'),
      scrollTo('[data-key=search]', 120),
    ],
  },
  {
    name: 'guide-scan',
    half: 'steps',
    address: './',
    size: PHONE,
    before: answerInstead(
      { 'scan/state': { ...SCAN, map: null, videos: [], pattern: false, next: 'front' } },
      HAS_LIGHTS,
    ),
    act: [...playing('blaze_gusty'), ...openTool('settings', 'scan.title'), scrollTo('#toolBox section', 10)],
  },
  {
    name: 'guide-scan',
    half: 'map',
    address: './',
    size: PHONE,
    before: answerInstead({ 'scan/state': SCAN, 'scan/map': { layout: livingRoom, seen: SEEN } }, HAS_LIGHTS),
    act: [...openTool('settings', 'scan.title'), TREE_IS_READY, scrollTo('.scan-videos li:last-child', 10)],
    live: true,
  },
  {
    name: 'guide-flashing',
    address: '?demo#show=comets_impact',
    size: { ...PHONE, height: 680 },
    act: openTool('settings', 'flashing.title'),
  },
  {
    name: 'guide-share',
    address: './',
    size: PHONE,
    before: copyInsteadOfSharing(),
    act: [...playing('blaze_gusty'), click('#share')],
  },
];

/** What a link to the demo shows in a chat. */
export const PREVIEW = {
  name: 'preview',
  address: '?demo#show=blaze_gusty',
  size: { width: 1200, height: 630 },
  act: [showOnlyTree()],
};
