/* Everything that can be put on the tree, by id. The page and the player ask
 * here, and never look inside an id.
 *
 *   candles     an effect
 *   p-...       a profile: an effect with settings and a name of its own
 *   r-...       a recipe, an effect made of layers: ours, or somebody's own (recipes.js)
 *   own-...     an effect somebody wrote, a file in data/effects/ (own-effects.js)
 *
 * The page and the server hand in the own ones with setOwn(). A new kind of own
 * show is a line in OWN.
 */
import { EFFECTS } from '../../index.js';
import { READY, STARTER, isMeasured, ownRecipe } from './recipes.js';
import { tidy } from './settings.js';

/** Whether it is one of our patterns that measure the tree: they can be played, but nobody chooses them for their
 * looks. */
export const isMeasuring = id => !!builtIn(id)?.measuring;

/** What a new visitor sees, and a tree that was never told what to play. It does not flash. */
export const FIRST = 'blades';
/** The order of the cards, put together by hand. The first screen has to say what
 * this can do, so it begins with the strongest pictures, mixed in colour and
 * mood. After them the rest, the best of each mood first, for the filters keep
 * this order. Last the first, flat versions of effects that have a better one in
 * space. What is not named here comes before those. */
const SHOWCASE = [
  'blades',
  'blaze_gusty',
  'echoes_3d',
  'comets_impact',
  'rings',
  'curious_tree',
  'candles_drafty',
  'flood',
  'aurora_surging',
  'fairy',
  'planes',
  'steam_train',
  'storm',
  'village',
  'lava',
  'galaxy',
  'ripples',
  'r-hearth',
  'swinging_planes',
  'vortex',
  'aurora_3d',
  'candles_3d',
  'disco',
  'silent_night',
  'sea',
  'lasers',
  'bass_drop_music',
  'smoke',
  'r-ice_disco',
  'moon_candle',
  'fireworks',
  'whirl',
  'starforge_3d',
  'old_lights',
  'lanterns',
  'glitter_wave',
  'bass_drop',
  'sparks',
  'r-polar_night',
  'candy_waltz_3d',
  'snow_3d',
  'equalizer',
  'marbles',
  'flask',
  'velvet',
  'equalizer_music',
  'aurora_stardust_3d',
  'r-lanterns',
  'sparkler',
  'sheets',
  'r-masquerade',
  'elves',
  'disco_music',
  'orbits',
  'honey',
  'night',
  'blaze',
  'r-sleigh',
  'canopy',
  'golden_comets_3d',
  'dusk',
  'r-rain_lake',
  'frost',
  'fireflies_3d',
  'pearl',
  'candy_wave',
  'smoke_puff',
  'pine_mist',
  'aurora_sparkle_3d',
  'glitter',
  'dragon',
  'embers',
  'lullaby',
  'deep_sea',
  'r-owl_light',
  'moon_wood',
];
const FLAT = [
  'candles',
  'aurora',
  'echoes',
  'snow',
  'fireflies',
  'candy_waltz',
  'starforge',
  'golden_comets',
  'aurora_sparkle',
  'aurora_stardust',
];
function placeOf({ id }) {
  if (SHOWCASE.includes(id)) return SHOWCASE.indexOf(id);
  return FLAT.includes(id) ? 1000 + FLAT.indexOf(id) : 500;
}
const OURS = [...EFFECTS, ...READY].sort((a, b) => placeOf(a) - placeOf(b));
const BUILT_IN = [...OURS, STARTER];
const played = id => builtIn(id) ?? own.effects?.find(e => e.id === id)?.effect;
const builtIn = id => BUILT_IN.find(e => e.id === id);
/** Whether one of ours flashes: always, or on the tree in use, which the server found out. */
const marked = effect => !!effect.flashes || !!own.marks?.includes(effect.id);
/** How each kind of own show becomes one: what find() returns, or null if it cannot be played. */
const OWN = {
  profiles(profile) {
    const { id, name, effect, params, flashes } = profile;
    const of = played(effect);
    if (!of) return null;
    // The effect may have changed since the profile was saved: what fits is used.
    const fits = tidy(params, of.defaults);
    return {
      id,
      effect: of,
      params: fits,
      name: String(name),
      flashes: flashes ?? marked(of),
      measured: isMeasured(profile),
    };
  },
  recipes: ownRecipe,
  effects: ({ id, effect, titles, stories, flashes }) => ({
    id,
    effect,
    params: {},
    name: titles.en ?? Object.values(titles)[0],
    titles,
    stories,
    flashes: !!flashes,
    measured: true,
  }),
};
let own = {};
/** The lists of own shows, by kind: { profiles: [...] }, and `marks`: the ids of
 * those of ours that flash on this tree only. On the server also `isUnchecked(id)`:
 * whether nobody knows that yet of one of ours. Other things in it do not matter. */
export function setOwn(lists) {
  own = lists;
}
/** Those that can be played. */
const ownShows = () =>
  Object.keys(OWN)
    .flatMap(kind => (own[kind] || []).map(OWN[kind]))
    .filter(Boolean)
    .map(withMark);

/** One that moves to sound is drawn softly where nothing may flash (hearing/to-sound.js). So nothing speaks against it
 * there, though it may carry the mark. */
function withMark(show) {
  const { flashes, effect } = show;
  return { ...show, isMarked: flashes, ...(effect.sound && { flashes: false, measured: true }) };
}

/** What an id stands for, or null if there is no such show:
 *   effect   what draws it
 *   params   the settings it changes of the effect's own
 *   name     what its owner called it. What has none is ours, and has its name in the texts
 *   titles, stories   of an effect somebody wrote, by language: { en: '...' }
 *   flashes  whether it would flash where nothing may: then it cannot be on there
 *   isMarked whether it flashes where that is allowed: its card says so
 *   measuring true for a pattern that measures the tree
 *   measured false if nobody has measured it yet (one's own, or any on a new tree): then `flashes` is a guess */
export function find(id) {
  const effect = builtIn(id);
  if (effect) {
    const isKnown = effect.measuring || effect.flashes || effect === STARTER || !own.isUnchecked?.(id);
    return withMark({
      id,
      effect,
      params: {},
      flashes: marked(effect),
      measured: !!isKnown,
      ...(effect.measuring && { measuring: true }),
    });
  }
  const kind = Object.keys(OWN).find(k => own[k]?.some(x => x.id === id));
  const mine = kind && OWN[kind](own[kind].find(x => x.id === id));
  return mine ? withMark(mine) : null;
}
/** All settings of a show, before anybody tunes it. */
export const settingsOf = ({ effect, params }) => ({ ...effect.defaults, ...params });

/** Everything to choose from, in the order the page shows it: first what somebody
 * made, the newest before the others, then ours, each with its profiles after it. */
export function shows() {
  const mine = ownShows();
  const ours = OURS.filter(e => !e.measuring);
  return [
    ...mine.filter(s => !OURS.includes(s.effect)).reverse(),
    ...ours.flatMap(e => [find(e.id), ...mine.filter(s => s.effect === e)]),
  ];
}
