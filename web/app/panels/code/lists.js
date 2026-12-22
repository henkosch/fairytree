/* What the effect editor offers beside the code: the tutorial, the examples, and
 * the one list of all helpers. The cards at the cursor, the suggestions, the tab
 * with the functions and the tutorial are all made from it. The words for it
 * are in locales/LANGUAGE/helpers.js; tests/code.test.js holds it against the
 * real functions and against AGENTS.md. */

/** So many steps: effects/lessons/1.js and so on. */
export const LESSONS = 9;
/** From simple to rich; each is a file in effects/examples/. */
export const EXAMPLES = ['breathing_tree', 'climbing_ring', 'comet', 'glitter_dust', 'pebble', 'warm_breath', 'two_sparrows', 'winter_evening', 'midnight_bells', 'lost_star'];

/** A helper: the names of its arguments, what stands in their place at first
 * when it is put into the code, and an example. No arguments: it is a value. */
const f = (args, fill, example) => ({ args, fill, example });
const value = example => ({ example });
const COLOUR = '[255, 150, 30]';
export const HELPERS = {
  paint: {
    paintBy: f(['settings', 'colourOf'], ['settings', '(height, angle, place, number) => [255, 90, 8]'], 'return paintBy(settings, (height) => [255 * height, 0, 0]);'),
    blank: f(['settings', 'colour'], ['settings', '[0, 2, 20]'], 'const picture = blank(settings, [0, 2, 20]);\nreturn settle(picture);'),
    glow: f(['picture', 'places', 'point', 'size', 'colour', 'strength'], ['picture', 'geo(settings)', 'onSurface(0, 14)', '1.5', COLOUR, '1'], 'const picture = blank(settings, [0, 2, 20]);\nglow(picture, geo(settings), onSurface(0, 14), 1.5, [255, 150, 30], 1);'),
    cover: f(['picture', 'places', 'point', 'size', 'colour', 'strength'], ['picture', 'geo(settings)', 'onSurface(0, 14)', '1', COLOUR, '1'], 'const picture = blank(settings, [0, 2, 20]);\ncover(picture, geo(settings), onSurface(0, 14), 1, [255, 150, 30], 1);'),
    addTo: f(['colour', 'light', 'strength'], ['colour', COLOUR, '0.5'], 'const colour = [0, 2, 20];\naddTo(colour, [255, 150, 30], 0.5);'),
    tintTo: f(['colour', 'light', 'strength'], ['colour', COLOUR, '0.5'], 'const colour = [0, 2, 20];\ntintTo(colour, [255, 150, 30], 0.5);'),
    settle: f(['picture'], ['picture'], 'const picture = geo(settings).map(() => [300, 90.5, 0]);\nreturn settle(picture);'),
    spot: f(['picture', 'step', 'center', 'width', 'colour', 'strength', 'wraps'], ['picture', '1', '50', '4', COLOUR, '1', 'true'], 'const picture = blank(settings, [0, 2, 20]);\nspot(picture, 1, 50, 4, [255, 150, 30], 1, true);'),
  },
  led: {
    geo: f(['settings'], ['settings'], 'const places = geo(settings);\nreturn settle(places.map((place) => [255 * heightOf(place), 0, 0]));'),
    bulbId: f(['settings', 'index'], ['settings', 'index'], 'return settle(geo(settings).map((place, index) =>\n  [255 * h01(bulbId(settings, index)), 0, 0]));'),
    heightOf: f(['place'], ['place'], 'return settle(geo(settings).map((place) =>\n  [255 * heightOf(place), 0, 0]));'),
    onSurface: f(['angle', 'z', 'out'], ['0', '14', '0'], 'const point = onSurface(time, 14, 0);\nconst away = dist3(place, point);'),
    onTrunk: f(['z'], ['ZTOP'], 'const top = onTrunk(ZTOP);\nconst away = dist3(place, top);'),
    pointAt: f(['angle', 'radius', 'z'], ['0', '2', '14'], 'const inside = pointAt(time, 2, 14);\nconst away = dist3(place, inside);'),
    dist3: f(['place', 'point'], ['place', 'point'], 'const away = dist3(place, onTrunk(ZTOP));\nconst near = away < 5;'),
    radiusAt: f(['z'], ['14'], 'const foot = radiusAt(2);\nconst higher = radiusAt(20);'),
    ZTOP: value('const top = onTrunk(ZTOP);\nconst away = dist3(place, top);'),
    REACH: value('const point = { x: REACH, y: 0, z: 5 };\nconst away = dist3(place, point);'),
    landmarks: value('const chance = Random(1);\nconst start = chance.choice(landmarks);'),
    allLeds: value('const highest = Math.max(...allLeds.map(heightOf));'),
    strings: value('const second = strings[1];'),
    spiral: f(['turns'], ['3'], 'const track = spiral(3);\nconst point = track.at(5 * time % track.length);'),
    wide: f(['size'], ['1'], 'const size = wide(1);\nconst light = Math.exp(-0.5 * (dist3(place, onTrunk(14)) / size) ** 2);'),
    likeFirst: f(['settings'], ['settings'], 'const places = likeFirst(settings);\nreturn settle(places.map((place) => [255 * heightOf(place), 0, 0]));'),
    wire: f(['settings'], ['settings'], 'const { size, step } = wire(settings);\nconst middle = size / 2;'),
    repeat: f(['settings', 'pattern'], ['settings', '[[255, 0, 0], [0, 80, 0]]'], 'return repeat(settings, [[255, 0, 0], [0, 80, 0]]);'),
    onNewTree: f(['forget'], ['() => { }'], 'let near = null;\nonNewTree(() => { near = null; });'),
  },
  chance: {
    noise: f(['line', 'x'], ['number', 'time / 3'], 'const level = noise(1, time / 3);\nreturn blank(settings, [Math.round(255 * level), 0, 0]);'),
    h01: f(['number'], ['number'], 'const pace = 0.5 + h01(number);\nconst level = noise(number, pace * time);'),
    Random: f(['seed'], ['settings.seed'], 'const chance = Random(7);\nconst angle = chance.uniform(0, TAU);'),
    glints: f(['time', 'number', 'every', 'share', 'up', 'down'], ['time', 'number', '4', '0.3', '0.1', '0.3'], 'const level = glints(time, number, 4, 0.3, 0.1, 0.3);\nconst colour = [255 * level, 200 * level, 120 * level];'),
    noise3: f(['line', 'x', 'y', 'z'], ['1', '0.2 * place.x', '0.2 * place.y', '0.2 * place.z + time / 3'], 'const { x, y, z } = place;\nconst cloud = noise3(1, 0.2 * x, 0.2 * y, 0.2 * z + time / 3);'),
    fbm3: f(['line', 'x', 'y', 'z'], ['1', '0.2 * place.x', '0.2 * place.y', '0.2 * place.z + time / 3'], 'const { x, y, z } = place;\nconst smoke = fbm3(1, 0.2 * x, 0.2 * y, 0.2 * z - time / 2);'),
  },
  time: {
    rise: f(['x', 'from', 'to'], ['time', '0', '2'], 'const level = rise(time, 0, 2);\nconst colour = [255 * level, 0, 0];'),
    soft: f(['width', 'speed'], ['1.5', '5'], 'const width = soft(1.5, 5);\nconst level = Math.exp(-0.5 * (heightOf(place) * ZTOP / width) ** 2);'),
    alive: f(['time', 'settings', 'number', 'depth'], ['time', 'settings', 'number', '0.6'], 'const life = alive(time, { ...settings, seed: 1 }, number, 0.6);\nconst colour = [0, 40 * life, 90 * life];'),
    happenings: f(['time', 'every', 'seed', 'lasts'], ['time', '5', 'settings.seed', '6'], 'const events = happenings(time, 5, 1, 6);\nconst ages = events.map((event) => time - event.at);'),
    uneven: f(['time', 'seed'], ['time', '1'], 'const own = uneven(time, 1);\nconst point = onSurface(own, 14);'),
    blink: f(['age', 'up', 'down'], ['age', '0.1', '0.5'], 'const age = time % 4;\nconst level = blink(age, 0.1, 0.5);'),
    hit: f(['age', 'fall'], ['age', '3'], 'const age = time % 2;\nconst level = hit(age, 3);'),
    beatAt: f(['time', 'settings'], ['time', 'settings'], 'const beats = beatAt(time, { ...settings, bpm: 100 });\nconst level = pulse(beats, 3);'),
    pulse: f(['beats', 'fall'], ['beatAt(time, settings)', '3'], 'const beats = beatAt(time, { ...settings, bpm: 100 });\nconst level = pulse(beats, 3);'),
  },
  colour: {
    lerp3: f(['first', 'second', 'mix'], ['[0, 0, 80]', COLOUR, '0.5'], 'const colour = lerp3([0, 0, 80], [255, 150, 30], heightOf(place));'),
    ramp: f(['stops', 'x'], ['[[0, [0, 0, 40]], [1, [255, 150, 30]]]', 'heightOf(place)'], 'const colour = ramp([[0, [0, 0, 40]], [0.5, [200, 0, 60]], [1, [255, 150, 30]]],\n  heightOf(place));'),
    between: f(['colours', 'x'], ['[[255, 0, 0], [0, 0, 255]]', 'time / 5'], 'const colour = between([[255, 0, 0], [0, 90, 0], [0, 0, 255]], time / 5);'),
    lighter: f(['colour', 'mix'], [COLOUR, '0.4'], 'const colour = lighter([255, 90, 8], 0.4);'),
    rgb: f(['red', 'green', 'blue'], ['255', '90', '8'], 'const colour = rgb(300, 90.5, -4);\nconst same = [255, 91, 0];'),
  },
  night: {
    byNight: f(['settings', 'colourOf'], ['settings', '(place, number) => [40, 10, 0]'], 'return byNight(settings, (place, number) => [40, 10, 0]);'),
    dimmed: f(['picture'], ['picture'], 'const picture = blank(settings, [200, 60, 0]);\nreturn dimmed(picture);'),
    awake: f(['time', 'settings', 'number'], ['time', 'settings', 'number'], 'const level = awake(time, { ...settings, seed: 1 }, number);\nconst colour = [60 * level, 15 * level, 0];'),
    slow: f(['time', 'settings', 'number', 'pace'], ['time', 'settings', 'number', '5'], 'const level = slow(time, { ...settings, seed: 1 }, number, 5);\nconst colour = [60 * level, 15 * level, 0];'),
    glimmer: f(['time', 'settings', 'number', 'pace', 'rare'], ['time', 'settings', 'number', '4', '0.7'], 'const level = glimmer(time, { ...settings, seed: 1 }, number, 4, 0.7);\nconst colour = [0, 20 * level, 60 * level];'),
  },
  number: {
    TAU: value('const angle = TAU * time / 10;\nconst point = onSurface(angle, 14);'),
    mod: f(['x', 'length'], ['time', '10'], 'const above = mod(heightOf(place) * ZTOP - 5 * time, 18);'),
    clamp: f(['x', 'least', 'most'], ['x', '0', '1'], 'const level = clamp(2 - heightOf(place) * 4, 0, 1);'),
    smooth: f(['x'], ['x'], 'const level = smooth(heightOf(place));'),
    turnBy: f(['angle', 'other'], ['angle', '0'], 'const off = turnBy(place.angle, time);\nconst level = Math.exp(-4 * off ** 2);'),
    dot3: f(['first', 'second'], ['{ x: 1, y: 0, z: 0 }', 'place'], 'const east = { x: 1, y: 0, z: 0 };\nconst ahead = dot3(east, place);'),
    tilted: f(['tilt', 'toward'], ['0.4', '0'], 'const { n } = tilted(0.4, time);\nconst above = dot3(n, place);'),
  },
};
export const ALL = Object.assign({}, ...Object.values(HELPERS));
export const NAMES = Object.keys(ALL);
/** How many of the last arguments can be left out. */
export const OPTIONAL = { onSurface: 1, glow: 1, cover: 1, spot: 2, glints: 2, alive: 1, slow: 1, glimmer: 2, hit: 1 };
/** What has to stand in the place of an argument, by its name; all others are numbers. */
const NEEDS = { settings: 'settings', colourOf: 'function', forget: 'function', colour: 'colour', light: 'colour', picture: 'picture', places: 'places', place: 'place', point: 'point', pattern: 'list', stops: 'list', colours: 'list' };
export const needOf = (name, arg) => (['first', 'second'].includes(arg) ? { lerp3: 'colour', dot3: 'point' }[name] : NEEDS[arg] ?? 'number');
/** What a helper gives, if it is not a number. */
export const GIVES = { paintBy: 'picture', blank: 'picture', settle: 'picture', repeat: 'picture', byNight: 'picture', dimmed: 'picture', geo: 'places', likeFirst: 'places', onSurface: 'point', onTrunk: 'point', pointAt: 'point', lerp3: 'colour', ramp: 'colour', between: 'colour', lighter: 'colour', rgb: 'colour', Random: 'object', spiral: 'object', wire: 'object', tilted: 'object', happenings: 'list', landmarks: 'list', allLeds: 'places', strings: 'list', tintTo: 'nothing', addTo: 'nothing', glow: 'nothing', cover: 'nothing', spot: 'nothing', onNewTree: 'nothing' };

/** What a function gets that is given to one of these: by place, whatever it is called there. */
export const CALLBACKS = { colors: ['time', 'settings'], forString: ['settings', 'string'], paintBy: ['height', 'angle', 'place', 'number'], byNight: ['place', 'number'], map: ['place', 'index'], forEach: ['place', 'index'] };
/** Words that mean the same in every effect. The others in locales/LANGUAGE/helpers.js belong to the tutorial. */
export const WORDS = ['import', 'export default', 'colors', 'defaults', 'title', 'story', 'mood', 'time', 'settings', 'string', 'height', 'angle', 'x', 'y', 'z', 'place', 'number', 'index', 'const', 'let', 'return', 'if', 'for', '=>', '**', '%', '...', 'map', 'push', 'slice'];
/** What a light knows about itself: its place in the room. */
export const LED = ['height', 'angle', 'x', 'y', 'z'];
/** Of Math, what effects are made of. */
export const MATH = ['sin', 'cos', 'floor', 'ceil', 'round', 'min', 'max', 'abs', 'exp', 'sqrt', 'hypot', 'PI'];
