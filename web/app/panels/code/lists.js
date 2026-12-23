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
    glow: f(['picture', 'places', 'point', 'size', 'colour', 'strength'], ['picture', 'placesOf(settings)', 'onSurface(0, 14)', '1.5', COLOUR, '1'], 'const picture = blank(settings, [0, 2, 20]);\nglow(picture, placesOf(settings), onSurface(0, 14), 1.5, [255, 150, 30], 1);'),
    cover: f(['picture', 'places', 'point', 'size', 'colour', 'strength'], ['picture', 'placesOf(settings)', 'onSurface(0, 14)', '1', COLOUR, '1'], 'const picture = blank(settings, [0, 2, 20]);\ncover(picture, placesOf(settings), onSurface(0, 14), 1, [255, 150, 30], 1);'),
    addTo: f(['colour', 'light', 'strength'], ['colour', COLOUR, '0.5'], 'const colour = [0, 2, 20];\naddTo(colour, [255, 150, 30], 0.5);'),
    tintTo: f(['colour', 'light', 'strength'], ['colour', COLOUR, '0.5'], 'const colour = [0, 2, 20];\ntintTo(colour, [255, 150, 30], 0.5);'),
    settle: f(['picture'], ['picture'], 'const picture = placesOf(settings).map(() => [300, 90.5, 0]);\nreturn settle(picture);'),
    spot: f(['picture', 'step', 'center', 'width', 'colour', 'strength', 'wraps'], ['picture', '1', '50', '4', COLOUR, '1', 'true'], 'const picture = blank(settings, [0, 2, 20]);\nspot(picture, 1, 50, 4, [255, 150, 30], 1, true);'),
  },
  led: {
    placesOf: f(['settings'], ['settings'], 'const places = placesOf(settings);\nreturn settle(places.map((place) => [255 * place.height, 0, 0]));'),
    bulbId: f(['settings', 'index'], ['settings', 'index'], 'return settle(placesOf(settings).map((place, index) =>\n  [255 * chanceOf(bulbId(settings, index)), 0, 0]));'),
    onSurface: f(['angle', 'z', 'out'], ['0', '14', '0'], 'const point = onSurface(time, 14, 0);\nconst away = distance(place, point);'),
    onTrunk: f(['z'], ['ZTOP'], 'const top = onTrunk(ZTOP);\nconst away = distance(place, top);'),
    pointAt: f(['angle', 'radius', 'z'], ['0', '2', '14'], 'const inside = pointAt(time, 2, 14);\nconst away = distance(place, inside);'),
    somewhere: f(['chance', 'top', 'foot'], ['Random(settings.seed)', '0.05', '0.9'], 'const { point } = somewhere(Random(7));\nconst away = distance(place, point);'),
    distance: f(['place', 'point'], ['place', 'point'], 'const away = distance(place, onTrunk(ZTOP));\nconst near = away < 5;'),
    radiusAt: f(['z'], ['14'], 'const foot = radiusAt(2);\nconst higher = radiusAt(20);'),
    ZTOP: value('const top = onTrunk(ZTOP);\nconst away = distance(place, top);'),
    REACH: value('const point = { x: REACH, y: 0, z: 5 };\nconst away = distance(place, point);'),
    landmarks: value('const chance = Random(1);\nconst start = chance.choice(landmarks);'),
    allLeds: value('const highest = Math.max(...allLeds.map((led) => led.z));'),
    strings: value('const second = strings[1];'),
    spiral: f(['turns'], ['3'], 'const track = spiral(3);\nconst point = track.at(5 * time % track.length);'),
    wide: f(['size'], ['1'], 'const size = wide(1);\nconst light = bell(distance(place, onTrunk(14)), size);'),
    likeFirst: f(['settings'], ['settings'], 'const places = likeFirst(settings);\nreturn settle(places.map((place) => [255 * place.height, 0, 0]));'),
    wire: f(['settings'], ['settings'], 'const { size, step } = wire(settings);\nconst middle = size / 2;'),
    repeat: f(['settings', 'pattern'], ['settings', '[[255, 0, 0], [0, 80, 0]]'], 'return repeat(settings, [[255, 0, 0], [0, 80, 0]]);'),
    onNewTree: f(['forget'], ['() => { }'], 'let near = null;\nonNewTree(() => { near = null; });'),
  },
  chance: {
    noise: f(['line', 'x'], ['number', 'time / 3'], 'const level = noise(1, time / 3);\nreturn blank(settings, [Math.round(255 * level), 0, 0]);'),
    chanceOf: f(['number'], ['number'], 'const pace = 0.5 + chanceOf(number);\nconst level = noise(number, pace * time);'),
    Random: f(['seed'], ['settings.seed'], 'const chance = Random(7);\nconst angle = chance.uniform(0, TAU);'),
    glints: f(['time', 'number', 'every', 'share', 'up', 'down'], ['time', 'number', '4', '0.3', '0.1', '0.3'], 'const level = glints(time, number, 4, 0.3, 0.1, 0.3);\nconst colour = [255 * level, 200 * level, 120 * level];'),
    noise3: f(['line', 'x', 'y', 'z'], ['1', '0.2 * place.x', '0.2 * place.y', '0.2 * place.z + time / 3'], 'const { x, y, z } = place;\nconst cloud = noise3(1, 0.2 * x, 0.2 * y, 0.2 * z + time / 3);'),
    fbm3: f(['line', 'x', 'y', 'z'], ['1', '0.2 * place.x', '0.2 * place.y', '0.2 * place.z + time / 3'], 'const { x, y, z } = place;\nconst smoke = fbm3(1, 0.2 * x, 0.2 * y, 0.2 * z - time / 2);'),
  },
  time: {
    rise: f(['x', 'from', 'to'], ['time', '0', '2'], 'const level = rise(time, 0, 2);\nconst colour = [255 * level, 0, 0];'),
    bell: f(['away', 'width'], ['distance(place, onSurface(0, 14))', '2'], 'const away = distance(place, onTrunk(14));\nconst level = bell(away, 2);'),
    decay: f(['age', 'time'], ['age', '1.5'], 'const age = time % 4;\nconst level = decay(age, 1.5);'),
    comeAndGo: f(['age', 'lasts', 'up', 'down'], ['age', '5', '0.5', '2'], 'const age = time % 6;\nconst level = comeAndGo(age, 5, 0.5, 2);'),
    soft: f(['width', 'speed'], ['1.5', '5'], 'const width = soft(1.5, 5);\nconst level = bell(place.z - 10, width);'),
    alive: f(['time', 'settings', 'number', 'depth'], ['time', 'settings', 'number', '0.6'], 'const life = alive(time, { ...settings, seed: 1 }, number, 0.6);\nconst colour = [0, 40 * life, 90 * life];'),
    cycle: f(['time', 'lasts', 'shift'], ['time', '5', '0'], 'const { round, age, share } = cycle(time, 5);\nconst side = TAU * chanceOf(round);'),
    recent: f(['time', 'every', 'lasts'], ['time', '5', '3'], 'const numbers = recent(time, 5, 3);\nconst ages = numbers.map((number) => time - 5 * (number + chanceOf(number)));'),
    trail: f(['time', 'every', 'lasts'], ['time', '0.1', '2'], 'const grains = trail(time, 0.1, 2);\nconst points = grains.map(({ born }) => onSurface(born, 14));'),
    happenings: f(['time', 'every', 'seed', 'lasts'], ['time', '5', 'settings.seed', '6'], 'const events = happenings(time, 5, 1, 6);\nconst ages = events.map((event) => time - event.at);'),
    uneven: f(['time', 'seed'], ['time', '1'], 'const own = uneven(time, 1);\nconst point = onSurface(own, 14);'),
    blink: f(['age', 'up', 'down'], ['age', '0.1', '0.5'], 'const age = time % 4;\nconst level = blink(age, 0.1, 0.5);'),
    beatAt: f(['time', 'settings'], ['time', 'settings'], 'const beats = beatAt(time, { ...settings, bpm: 100 });\nconst level = pulse(beats, 3);'),
    pulse: f(['beats', 'fall'], ['beatAt(time, settings)', '3'], 'const beats = beatAt(time, { ...settings, bpm: 100 });\nconst level = pulse(beats, 3);'),
  },
  colour: {
    mix: f(['first', 'second', 'amount'], ['[0, 0, 80]', COLOUR, '0.5'], 'const colour = mix([0, 0, 80], [255, 150, 30], place.height);'),
    shade: f(['colour', 'level'], [COLOUR, '0.5'], 'const colour = shade([255, 150, 30], 0.5);\nconst same = [127.5, 75, 15];'),
    ramp: f(['stops', 'x'], ['[[0, [0, 0, 40]], [1, [255, 150, 30]]]', 'place.height'], 'const colour = ramp([[0, [0, 0, 40]], [0.5, [200, 0, 60]], [1, [255, 150, 30]]],\n  place.height);'),
    between: f(['colours', 'x'], ['[[255, 0, 0], [0, 0, 255]]', 'time / 5'], 'const colour = between([[255, 0, 0], [0, 90, 0], [0, 0, 255]], time / 5);'),
    lighter: f(['colour', 'amount'], [COLOUR, '0.4'], 'const colour = lighter([255, 90, 8], 0.4);'),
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
    mod: f(['x', 'length'], ['time', '10'], 'const above = mod(place.z - 5 * time, 18);'),
    clamp: f(['x', 'least', 'most'], ['x', '0', '1'], 'const level = clamp(2 - place.height * 4, 0, 1);'),
    smooth: f(['x'], ['x'], 'const level = smooth(place.height);'),
    turnBy: f(['angle', 'other'], ['angle', '0'], 'const off = turnBy(place.angle, time);\nconst level = bell(off, 0.4);'),
    turned: f(['point', 'angle'], ['place', 'time / 5'], 'const { x, y, z } = turned(place, time / 5);\nconst cloud = noise3(1, 0.2 * x, 0.2 * y, 0.2 * z);'),
    dot: f(['first', 'second'], ['{ x: 1, y: 0, z: 0 }', 'place'], 'const east = { x: 1, y: 0, z: 0 };\nconst ahead = dot(east, place);'),
    tilted: f(['tilt', 'toward'], ['0.4', '0'], 'const { n } = tilted(0.4, time);\nconst above = dot(n, place);'),
  },
};
export const ALL = Object.assign({}, ...Object.values(HELPERS));
export const NAMES = Object.keys(ALL);
/** How many of the last arguments can be left out. */
export const OPTIONAL = { onSurface: 1, glow: 1, cover: 1, spot: 2, glints: 2, alive: 1, slow: 1, glimmer: 2, cycle: 1, somewhere: 2 };
/** What has to stand in the place of an argument, by its name; all others are numbers. */
const NEEDS = { settings: 'settings', colourOf: 'function', forget: 'function', colour: 'colour', light: 'colour', picture: 'picture', places: 'places', place: 'place', point: 'point', chance: 'chance', pattern: 'list', stops: 'list', colours: 'list' };
export const needOf = (name, arg) => (['first', 'second'].includes(arg) ? { mix: 'colour', dot: 'point' }[name] : NEEDS[arg] ?? 'number');
/** What a helper gives, if it is not a number. */
export const GIVES = { paintBy: 'picture', blank: 'picture', settle: 'picture', repeat: 'picture', byNight: 'picture', dimmed: 'picture', placesOf: 'places', likeFirst: 'places', onSurface: 'point', onTrunk: 'point', pointAt: 'point', turned: 'point', somewhere: 'object', cycle: 'object', recent: 'list', trail: 'list', shade: 'colour', mix: 'colour', ramp: 'colour', between: 'colour', lighter: 'colour', rgb: 'colour', Random: 'object', spiral: 'object', wire: 'object', tilted: 'object', happenings: 'list', landmarks: 'list', allLeds: 'places', strings: 'list', tintTo: 'nothing', addTo: 'nothing', glow: 'nothing', cover: 'nothing', spot: 'nothing', onNewTree: 'nothing' };

/** What a function gets that is given to one of these: by place, whatever it is called there. */
export const CALLBACKS = { colors: ['time', 'settings'], forString: ['settings', 'string'], paintBy: ['height', 'angle', 'place', 'number'], byNight: ['place', 'number'], map: ['place', 'index'], forEach: ['place', 'index'] };
/** Words that mean the same in every effect. The others in locales/LANGUAGE/helpers.js belong to the tutorial. */
export const WORDS = ['import', 'export default', 'colors', 'defaults', 'title', 'story', 'mood', 'time', 'settings', 'string', 'height', 'angle', 'x', 'y', 'z', 'place', 'number', 'index', 'const', 'let', 'return', 'if', 'for', '=>', '**', '%', '...', 'map', 'push', 'slice'];
/** What a light knows about itself: its place in the room. */
export const LED = ['height', 'angle', 'x', 'y', 'z'];
/** Of Math, what effects are made of. */
export const MATH = ['sin', 'cos', 'floor', 'ceil', 'round', 'min', 'max', 'abs', 'exp', 'sqrt', 'hypot', 'PI'];
