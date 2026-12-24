/* What the effect editor offers beside the code: the tutorial, the examples, and
 * the one list of all helpers. The cards at the cursor, the suggestions, the tab
 * with the functions and the tutorial are all made from it. The words for it
 * are in locales/LANGUAGE/helpers.js; tests/editor/helper-list.test.js holds it against the
 * real functions and against AGENTS.md. */

/** So many steps: effects/lessons/1.js and so on. */
export const LESSONS = 9;
/** From simple to rich; each is a file in effects/examples/. */
export const EXAMPLES = [
  'breathing_tree',
  'climbing_ring',
  'comet',
  'glitter_dust',
  'pebble',
  'warm_breath',
  'a_lamp_a_beat',
  'two_sparrows',
  'winter_evening',
  'midnight_bells',
  'lost_star',
];

/** A helper: the names of its arguments, what stands in their place at first when it is put into
 * the code, and an example; `fields` are what the object called `events` can hold. No arguments: it is a value. */
const f = (args, fill, example, fields = []) => ({ args, fill, example, fields });
const value = example => ({ example });
const lines = (...all) => all.join('\n');
const COLOUR = '[255, 150, 30]';
export const HELPERS = {
  paint: {
    paintBy: f(
      ['settings', 'colourOf'],
      ['settings', '(height, angle, place, number) => [255, 90, 8]'],
      'return paintBy(settings, (height) => [255 * height, 0, 0]);',
    ),
    blank: f(
      ['settings', 'colour'],
      ['settings', '[0, 2, 20]'],
      'const picture = blank(settings, [0, 2, 20]);\nreturn settle(picture);',
    ),
    glow: f(
      ['picture', 'places', 'point', 'size', 'colour', 'strength'],
      ['picture', 'placesOf(settings)', 'onSurface(0, 14)', '1.5', COLOUR, '1'],
      lines(
        'const picture = blank(settings, [0, 2, 20]);',
        'glow(picture, placesOf(settings), onSurface(0, 14), 1.5, [255, 150, 30], 1);',
      ),
    ),
    cover: f(
      ['picture', 'places', 'point', 'size', 'colour', 'strength'],
      ['picture', 'placesOf(settings)', 'onSurface(0, 14)', '1', COLOUR, '1'],
      lines(
        'const picture = blank(settings, [0, 2, 20]);',
        'cover(picture, placesOf(settings), onSurface(0, 14), 1, [255, 150, 30], 1);',
      ),
    ),
    addTo: f(
      ['colour', 'light', 'strength'],
      ['colour', COLOUR, '0.5'],
      'const colour = [0, 2, 20];\naddTo(colour, [255, 150, 30], 0.5);',
    ),
    tintTo: f(
      ['colour', 'light', 'strength'],
      ['colour', COLOUR, '0.5'],
      'const colour = [0, 2, 20];\ntintTo(colour, [255, 150, 30], 0.5);',
    ),
    settle: f(
      ['picture'],
      ['picture'],
      'const picture = placesOf(settings).map(() => [300, 90.5, 0]);\nreturn settle(picture);',
    ),
  },
  led: {
    placesOf: f(
      ['settings'],
      ['settings'],
      'const places = placesOf(settings);\nreturn settle(places.map((place) => [255 * place.height, 0, 0]));',
    ),
    bulbId: f(
      ['settings', 'index'],
      ['settings', 'index'],
      'return settle(placesOf(settings).map((place, index) =>\n  [255 * chanceOf(bulbId(settings, index)), 0, 0]));',
    ),
    ownSeed: f(
      ['settings', 'index'],
      ['settings', 'index'],
      lines(
        'return settle(placesOf(settings).map((place, index) => {',
        '  const own = ownSeed(settings, index);',
        '  return [255 * noise(own, (0.2 + chanceOf(own + 1)) * time), 0, 0]; }));',
      ),
    ),
    onSurface: f(
      ['angle', 'z', 'out'],
      ['0', '14', '0'],
      'const point = onSurface(time, 14, 0);\nconst away = distance(place, point);',
    ),
    onTrunk: f(['z'], ['ZTOP'], 'const top = onTrunk(ZTOP);\nconst away = distance(place, top);'),
    pointAt: f(
      ['angle', 'radius', 'z'],
      ['0', '2', '14'],
      'const inside = pointAt(time, 2, 14);\nconst away = distance(place, inside);',
    ),
    fromMiddle: f(
      ['place', 'direction'],
      ['place', '{ x: 1, y: 0, z: 0 }'],
      'const { axis } = tilted(0.4, time);\nconst level = bell(fromMiddle(place, axis), 1.5);',
    ),
    somewhere: f(
      ['chance', 'lowest', 'highest'],
      ['Random(settings.seed)', '2', '20'],
      'const { point } = somewhere(Random(7));\nconst away = distance(place, point);',
    ),
    distance: f(
      ['place', 'point'],
      ['place', 'point'],
      'const away = distance(place, onTrunk(ZTOP));\nconst near = away < 5;',
    ),
    radiusAt: f(['z'], ['14'], 'const foot = radiusAt(2);\nconst higher = radiusAt(20);'),
    ZTOP: value('const top = onTrunk(ZTOP);\nconst away = distance(place, top);'),
    REACH: value('const point = { x: REACH, y: 0, z: 5 };\nconst away = distance(place, point);'),
    landmarks: value('const chance = Random(1);\nconst start = chance.choice(landmarks);'),
    allLeds: value('const highest = Math.max(...allLeds.map((led) => led.z));'),
    strings: value('const second = strings[1];'),
    spiral: f(['turns'], ['3'], 'const track = spiral(3);\nconst point = track.at(5 * time % track.length);'),
    wide: f(['size'], ['1'], 'const size = wide(1);\nconst light = bell(distance(place, onTrunk(14)), size);'),
    wireOf: f(
      ['settings'],
      ['settings'],
      'return settle(wireOf(settings).map((way) =>\n  shade([255, 90, 8], bell(mod(way - 20 * time, 40) - 20, 3))));',
    ),
    keep: f(
      ['places', 'key', 'workOut'],
      ['placesOf(settings)', "'near the top'", '() => 1'],
      lines(
        "const near = keep(allLeds, 'near the top', () =>",
        '  allLeds.filter((led) => distance(led, onTrunk(ZTOP)) < 5));',
        'const lamp = Random(7).choice(near);',
      ),
    ),
    onNewTree: f(['forget'], ['() => { }'], 'let near = null;\nonNewTree(() => { near = null; });'),
  },
  chance: {
    noise: f(
      ['line', 'x'],
      ['number', 'time / 3'],
      'const level = noise(1, time / 3);\nreturn blank(settings, [Math.round(255 * level), 0, 0]);',
    ),
    chanceOf: f(
      ['number'],
      ['number'],
      'const pace = 0.5 + chanceOf(number);\nconst level = noise(number, pace * time);',
    ),
    Random: f(['seed'], ['settings.seed'], 'const chance = Random(7);\nconst angle = chance.uniform(0, TAU);'),
    glints: f(
      ['time', 'number', 'every', 'share', 'up', 'down'],
      ['time', 'number', '4', '0.3', '0.1', '0.3'],
      'const level = glints(time, number, 4, 0.3, 0.1, 0.3);\nconst colour = [255 * level, 200 * level, 120 * level];',
    ),
    noise3: f(
      ['line', 'x', 'y', 'z'],
      ['1', '0.2 * place.x', '0.2 * place.y', '0.2 * place.z + time / 3'],
      'const { x, y, z } = place;\nconst cloud = noise3(1, 0.2 * x, 0.2 * y, 0.2 * z + time / 3);',
    ),
    fbm3: f(
      ['line', 'x', 'y', 'z'],
      ['1', '0.2 * place.x', '0.2 * place.y', '0.2 * place.z + time / 3'],
      'const { x, y, z } = place;\nconst smoke = fbm3(1, 0.2 * x, 0.2 * y, 0.2 * z - time / 2);',
    ),
  },
  time: {
    rise: f(
      ['x', 'from', 'to'],
      ['time', '0', '2'],
      'const level = rise(time, 0, 2);\nconst colour = [255 * level, 0, 0];',
    ),
    bell: f(
      ['away', 'width'],
      ['distance(place, onSurface(0, 14))', '2'],
      'const away = distance(place, onTrunk(14));\nconst level = bell(away, 2);',
    ),
    crests: f(
      ['wave', 'sharpness'],
      ['Math.cos(3 * place.angle)', '4'],
      'const level = crests(Math.cos(3 * place.angle - time), 4);\nconst colour = [255 * level, 0, 0];',
    ),
    decay: f(['age', 'fade'], ['age', '1.5'], 'const age = time % 4;\nconst level = decay(age, 1.5);'),
    comeAndGo: f(
      ['age', 'lasts', 'up', 'down'],
      ['age', '5', '0.5', '2'],
      'const age = time % 6;\nconst level = comeAndGo(age, 5, 0.5, 2);',
    ),
    soft: f(['width', 'speed'], ['1.5', '5'], 'const width = soft(1.5, 5);\nconst level = bell(place.z - 10, width);'),
    alive: f(
      ['time', 'settings', 'number', 'depth'],
      ['time', 'settings', 'number', '0.6'],
      'const life = alive(time, settings, number, 0.6);\nconst colour = [0, 40 * life, 90 * life];',
    ),
    cycle: f(
      ['time', 'lasts', 'shift'],
      ['time', '5', '0'],
      'const { round, age, share } = cycle(time, 5);\nconst side = TAU * chanceOf(round);',
    ),
    recent: f(
      ['time', 'events'],
      ['time', '{ every: 5, lasts: 3, seed: settings.seed }'],
      lines(
        'const waves = recent(time, { every: 5, lasts: 3, seed: 1 });',
        'const lights = waves.map(({ age }) => decay(age, 1));',
      ),
      ['every', 'lasts', 'seed', 'late'],
    ),
    trail: f(
      ['time', 'every', 'lasts'],
      ['time', '0.1', '2'],
      'const grains = trail(time, 0.1, 2);\nconst points = grains.map(({ born }) => onSurface(born, 14));',
    ),
    happenings: f(
      ['time', 'events'],
      ['time', '{ every: 5, lasts: 6, seed: settings.seed }'],
      lines(
        'const waves = happenings(time, { every: 5, lasts: 6, seed: 1 });',
        'const ways = waves.map(({ age, point }) => distance(place, point) - 6 * age);',
      ),
      ['every', 'lasts', 'seed'],
    ),
    uneven: f(['time', 'seed'], ['time', '1'], 'const own = uneven(time, 1);\nconst point = onSurface(own, 14);'),
    blink: f(
      ['age', 'up', 'down'],
      ['age', '0.1', '0.5'],
      'const age = time % 4;\nconst level = blink(age, 0.1, 0.5);',
    ),
    beatAt: f(
      ['time', 'settings'],
      ['time', 'settings'],
      'const beats = beatAt(time, { ...settings, bpm: 100 });\nconst level = pulse(beats, 3);',
    ),
    pulse: f(
      ['beats', 'fall'],
      ['beatAt(time, settings)', '3'],
      'const beats = beatAt(time, { ...settings, bpm: 100 });\nconst level = pulse(beats, 3);',
    ),
    carriedBy: f(
      ['sound', 'ago'],
      ['sound', '0'],
      'const { flow } = carriedBy(sound);\nconst point = onSurface(flow, 14);',
    ),
  },
  colour: {
    mix: f(
      ['first', 'second', 'amount'],
      ['[0, 0, 80]', COLOUR, '0.5'],
      'const colour = mix([0, 0, 80], [255, 150, 30], place.height);',
    ),
    shade: f(
      ['colour', 'level'],
      [COLOUR, '0.5'],
      'const colour = shade([255, 150, 30], 0.5);\nconst same = [127.5, 75, 15];',
    ),
    ramp: f(
      ['stops', 'x'],
      ['[[0, [0, 0, 40]], [1, [255, 150, 30]]]', 'place.height'],
      'const colour = ramp([[0, [0, 0, 40]], [0.5, [200, 0, 60]], [1, [255, 150, 30]]],\n  place.height);',
    ),
    pick: f(
      ['colours', 'number'],
      ['[[255, 0, 0], [0, 0, 255]]', 'number'],
      'const colour = pick([[255, 90, 0], [200, 0, 60], [0, 80, 255]], number);',
    ),
    BRIGHTS: value('const colour = Random(7).choice(BRIGHTS);'),
    between: f(
      ['colours', 'x'],
      ['[[255, 0, 0], [0, 0, 255]]', 'time / 5'],
      'const colour = between([[255, 0, 0], [0, 90, 0], [0, 0, 255]], time / 5);',
    ),
    lighter: f(['colour', 'amount'], [COLOUR, '0.4'], 'const colour = lighter([255, 90, 8], 0.4);'),
    rgb: f(
      ['red', 'green', 'blue'],
      ['255', '90', '8'],
      'const colour = rgb(300, 90.5, -4);\nconst same = [255, 91, 0];',
    ),
  },
  night: {
    byNight: f(
      ['settings', 'colourOf'],
      ['settings', '(place, number) => [40, 10, 0]'],
      'return byNight(settings, (place, number) => [40, 10, 0]);',
    ),
    dimmed: f(['picture'], ['picture'], 'const picture = blank(settings, [200, 60, 0]);\nreturn dimmed(picture);'),
    awake: f(
      ['time', 'settings', 'number'],
      ['time', 'settings', 'number'],
      'const level = awake(time, settings, number);\nconst colour = [60 * level, 15 * level, 0];',
    ),
    slow: f(
      ['time', 'settings', 'number', 'pace'],
      ['time', 'settings', 'number', '5'],
      'const level = slow(time, settings, number, 5);\nconst colour = [60 * level, 15 * level, 0];',
    ),
    sleepy: f(
      ['time', 'settings', 'number', 'least'],
      ['time', 'settings', 'number', '0.35'],
      'return byNight(settings, (place, number) =>\n  shade([40, 10, 0], sleepy(time, settings, number)));',
    ),
    glimmer: f(
      ['time', 'settings', 'number', 'pace', 'rare'],
      ['time', 'settings', 'number', '4', '0.7'],
      'const level = glimmer(time, settings, number, 4, 0.7);\nconst colour = [0, 20 * level, 60 * level];',
    ),
  },
  number: {
    TAU: value('const angle = TAU * time / 10;\nconst point = onSurface(angle, 14);'),
    mod: f(['x', 'length'], ['time', '10'], 'const above = mod(place.z - 5 * time, 18);'),
    clamp: f(['x', 'least', 'most'], ['x', '0', '1'], 'const level = clamp(2 - place.height * 4, 0, 1);'),
    smooth: f(['x'], ['x'], 'const level = smooth(place.height);'),
    turnBy: f(
      ['angle', 'other'],
      ['angle', '0'],
      'const off = turnBy(place.angle, time);\nconst level = bell(off, 0.4);',
    ),
    turned: f(
      ['point', 'angle'],
      ['place', 'time / 5'],
      'const { x, y, z } = turned(place, time / 5);\nconst cloud = noise3(1, 0.2 * x, 0.2 * y, 0.2 * z);',
    ),
    tilted: f(
      ['tilt', 'toward'],
      ['0.4', '0'],
      'const { axis } = tilted(0.4, time);\nconst above = fromMiddle(place, axis);',
    ),
  },
};
export const ALL = Object.assign({}, ...Object.values(HELPERS));
export const NAMES = Object.keys(ALL);
/** How many of the last arguments can be left out. */
export const OPTIONAL = {
  onSurface: 1,
  glow: 1,
  cover: 1,
  glints: 2,
  alive: 1,
  slow: 1,
  sleepy: 1,
  glimmer: 2,
  cycle: 1,
  somewhere: 2,
  carriedBy: 1,
};
/** What has to stand in the place of an argument, by its name; all others are numbers. */
const NEEDS = {
  settings: 'settings',
  sound: 'sound',
  colourOf: 'function',
  forget: 'function',
  workOut: 'function',
  key: 'text',
  colour: 'colour',
  light: 'colour',
  picture: 'picture',
  places: 'places',
  place: 'place',
  point: 'point',
  chance: 'chance',
  direction: 'point',
  events: 'events',
  stops: 'list',
  colours: 'list',
};
export const needOf = (name, arg) => (['first', 'second'].includes(arg) ? 'colour' : (NEEDS[arg] ?? 'number'));
/** What a helper gives, if it is not a number. */
export const GIVES = {
  paintBy: 'picture',
  blank: 'picture',
  settle: 'picture',
  byNight: 'picture',
  dimmed: 'picture',
  placesOf: 'places',
  onSurface: 'point',
  onTrunk: 'point',
  pointAt: 'point',
  turned: 'point',
  somewhere: 'object',
  cycle: 'object',
  carriedBy: 'object',
  recent: 'list',
  trail: 'list',
  shade: 'colour',
  mix: 'colour',
  ramp: 'colour',
  pick: 'colour',
  BRIGHTS: 'list',
  wireOf: 'list',
  keep: 'anything',
  between: 'colour',
  lighter: 'colour',
  rgb: 'colour',
  Random: 'object',
  spiral: 'object',
  tilted: 'object',
  happenings: 'list',
  landmarks: 'list',
  allLeds: 'places',
  strings: 'list',
  tintTo: 'nothing',
  addTo: 'nothing',
  glow: 'nothing',
  cover: 'nothing',
  onNewTree: 'nothing',
};

/** What a function gets that is given to one of these: by place, whatever it is called there. */
export const CALLBACKS = {
  colors: ['time', 'settings', 'sound'],
  forString: ['settings', 'string'],
  paintBy: ['height', 'angle', 'place', 'number'],
  byNight: ['place', 'number'],
  map: ['place', 'index'],
  forEach: ['place', 'index'],
};
/** Words that mean the same in every effect. The others in locales/LANGUAGE/helpers.js belong to the tutorial. */
export const WORDS = [
  'import',
  'export default',
  'colors',
  'defaults',
  'title',
  'story',
  'mood',
  'time',
  'settings',
  'sound',
  'string',
  'height',
  'angle',
  'x',
  'y',
  'z',
  'place',
  'number',
  'index',
  'const',
  'let',
  'return',
  'if',
  'for',
  '=>',
  '**',
  '%',
  '...',
  'map',
  'push',
  'slice',
];
/** What the sound of a moment has (effects/engine/hearing/sound.js): `sound.bass`. */
export const SOUND = ['bass', 'middle', 'treble', 'level', 'beat', 'swell', 'beats', 'pitches', 'flow', 'ago'];
/** What a light knows about itself: its place in the room. */
export const LED = ['height', 'angle', 'x', 'y', 'z'];
/** Of Math, what effects are made of. */
export const MATH = ['sin', 'cos', 'floor', 'ceil', 'round', 'min', 'max', 'abs', 'exp', 'sqrt', 'hypot', 'PI'];
