# For an AI that works on Magic Fairy Tree

People are welcome to read it too. It covers three jobs: [an effect](#make-an-effect) (the usual one), [a driver for other lights](#make-a-driver), and [work on the project itself](#work-on-the-project).

## What this is

Magic Fairy Tree plays light effects on the LED strings of a real Christmas tree. It knows where in space every single LED hangs, so an effect paints a picture in three dimensions, not a pattern along a wire. A small server (Node, and [Fastify](https://fastify.dev) to answer the page) runs at somebody's home and sends 30 pictures a second to the lights. A web page shows the same picture on a tree in 3D; it is the remote control, and without a server it is the online demo.

An effect is a pure function: the time goes in, one colour for each LED comes out. The same file runs in several processes and in every browser, and all of them have to draw exactly the same.

| Where | What |
|---|---|
| `data/effects/` | effects somebody wrote for their own tree: **your file goes here**; make the folder if it is missing, it does not come with the program. If the program runs as an app of Home Assistant, it is `effects` in [the app's own folder](docs/install.md#updates-backups-and-your-files) |
| `effects/` | the effects that come with the program, a folder for each mood or family: good ones to learn from are named below. `effects/engine/` is what they are made with |
| `effects/recipes/index.js` | effects made of layers, as data |
| `effects/helpers.js` | what `import ... from 'magic-fairy-tree'` gives you |
| `player/drivers/` | one file for each kind of lights |
| `frontend/`, `server/`, `player/`, `shared/` | the page, what decides, what brings it to the lights, and what they have in common. Each has a `README.md` |
| `landing/` | the first page of fairytree.app, three static pages built alike; `npm run site` shows it with the demo beside it |
| `docs/architecture.md` | the map of the code, on one page |
| `docs/contracts/` | what the parts have agreed on |
| `docs/api/openapi.json` | every request of the web API, made from `server/api/schemas/` by `npm run api-docs` |

You need Node 22.15 or newer and this repository; the server also needs `npm ci --ignore-scripts` once, the tools for effects do not. Without them you can still write an effect. Give the person the whole code to paste into the effect editor: <https://fairytree.app/play/>, "My effects", "As code". It runs there at once on a tree in 3D, says on which line a mistake is, and its "Check" tells the numbers explained [below](#check-it-and-look-at-it). Ask them what they see and for these numbers, for you cannot look yourself. From there they save the file for their own tree.

## Make an effect

1. **Find the picture.** Ask yourself what a person standing in front of the tree would tell somebody else about it: "a bell rings in the treetop, and the windows light up one after the other". One scene, one main event, two or three colours. If the wish is vague, choose, and say what you chose.
2. **Choose the way.** If the picture can be laid together from bands, rings, falling snow, candles, moving lights and so on, write [a recipe](#a-recipe): it is quick, it cannot go wrong, and the person can change it on the page. If something has to *happen* that no block does, write [a program](#a-program).
3. **Write it**, with the [lessons](#what-the-real-tree-taught-us) in mind. Do not skip them: nearly everything that looks good on a screen and bad on a tree is in there.
4. **[Check it and look at it](#check-it-and-look-at-it).** Look at the pictures yourself, change what is weak, look again. Two or three rounds are normal.
5. **[Tell the person](#what-to-tell-the-person)** how to see it.

### A recipe

Plain data in a `.json` file. The first layer lies at the bottom. What a layer leaves out has its usual value.

```json
{
  "id": "r-lake", "name": "Rain on the Lake", "mood": "calm",
  "layers": [
    { "block": "background", "colors": ["#001e78", "#005064"], "strength": 0.25 },
    { "block": "rings", "colors": ["#28a0ff", "#00d2be", "#6e5aff"], "rims": 2, "fill": 0, "amount": 0.6 },
    { "block": "sparkle", "colors": ["#c8f0ff"], "gather": 0.5 }
  ]
}
```

- `id` begins with `r-`; small letters, digits, `_`, `-`. `mood` is `calm`, `party`, `night` or left out; `night` keeps everything dim.
- Every layer may have `blend`: `add` (its light is added), `cover` (hides what is below where it shines), `multiply` (coloured glass), `mask` (what is below shows only where this one shines); `strength` 0 to 1; `seed` 1 to 9999 for another arrangement.
- At most 8 layers, and only one `beat`. Two to four layers look best.
- Start dark: a `background` of strength 0.2 to 0.35 or none, then one layer that carries the picture, then few bright points. A `waves` or `beat` layer as `mask` gives a rhythm: what is below flares up and sinks back.

The blocks and their settings, each with its range and (its usual value); the last column is the usual blend and strength:

| Block | Settings | |
|---|---|---|
| `background` | `colors` 1–6, `speed` 0.2–2 (1), `size` 0.4–3 (1), `contrast` 0–1 (0.8) | `add`, 0.35 |
| `shimmer` | `colors` 1–6, `speed` 0.2–2 (1), `amount` 0–1 (0.5), `contrast` 0.3–1 (1) | `add`, 0.8 |
| `bands` | `colors` 1–6, `speed` 0.2–2 (1), `count` 1–8 (3), `width` 0.15–0.8 (0.4), `waviness` 0–1 (0.5), `direction` sway / up / down / swing / clockwise / anticlockwise | `add`, 0.9 |
| `ribbon` | `colors` 1–6, `speed` 0.2–2 (1), `count` 1–4 (2), `turns` 0.5–5 (2), `width` 0.15–0.8 (0.4), `direction` up / down / sway | `add`, 0.9 |
| `curtains` | `colors` 1–3, `speed` 0.2–2 (1), `size` 0.4–3 (1), `rays` 0–1 (0.6) | `add`, 0.9 |
| `rings` | `colors` 1–6, `speed` 0.2–2 (1), `size` 0.4–3 (1), `amount` 0–1 (0.5), `rims` 1–3 (1), `fill` 0–1 (0.3) | `add`, 0.9 |
| `waves` | `colors` 1–6, `speed` 0.2–2 (1), `amount` 0–1 (0.5), `linger` 0.3–4 (1.5), `front` 0–1 (0.6), `direction` point / around / any / up / down | `add`, 0.9 |
| `lights` | `colors` 1–6, `speed` 0.2–2 (1), `size` 0.4–3 (1), `count` 1–12 (3), `tail` 0–4 (2), `direction` wander / up / down / around | `cover`, 1 |
| `candles` | `colors` 1–6, `amount` 0–1 (0.5), `size` 0.4–3 (1), `draught` 0–1 (0.5) | `cover`, 1 |
| `windows` | `colors` 1–6, `speed` 0.2–2 (1), `size` 0.4–3 (1), `count` 1–30 (9), `flicker` 0–1 (0.6), `asleep` 0–0.9 (0.3) | `cover`, 1 |
| `fire` | `colors` 1–6, `speed` 0.2–2 (1), `size` 0.4–3 (1), `height` 0.2–1.2 (0.6) | `add`, 0.9 |
| `snow` | `colors` 1–6, `speed` 0.2–2 (1), `size` 0.4–3 (1), `amount` 0–1 (0.5), `direction` down / up | `cover`, 1 |
| `stars` | `colors` 1–6, `speed` 0.2–2 (1), `amount` 0–1 (0.45), `falling` 0–1 (0.4) | `add`, 0.9 |
| `sparkle` | `colors` 1–6, `speed` 0.2–2 (1), `amount` 0–1 (0.5), `gather` 0–1 (0.3) | `add`, 1 |
| `beat` | `colors` 1–6, `bpm` 50–116 (108), `shape` whole / up / out / sides, `linger` 0–1 (0.4) | `mask`, 0.8 |

What they look like is said in `shared/locales/en/lab.js`. Only `windows` stays in one place: with `count` 1 and `asleep` 0 it is a single lamp, and another `seed` puts it elsewhere. `candles` are always at least ten. Values of 1 for `speed` and `size` are how a block looks best.

Save it anywhere, for example as `data/my-lake.json`: nothing looks for it there. The person opens it on the page ("My effects", "From layers", "Open a file") and saves it under a name; from then on it has a card. The file is not needed any more.

### A program

A file in `data/effects/`, for example `data/effects/two_sparrows.js`. Its name (small letters, digits, `_`, `-`) becomes the id: `own-two_sparrows`. The server notices it within seconds, tries it, and shows it as a card. It runs locked in, with nothing but the language itself and the helpers: no files, no network, no timers, no `import(...)`. If it does not work, the card list says why and on which line, and the tree goes on with what it played. Saving a better version changes the running effect where it is.

```js
import { placesOf, settle } from 'magic-fairy-tree';

export default {
  title: { en: 'Two Sparrows', hu: 'Két veréb' },   // or just one text
  story: { en: 'They have found the tree.' },        // a sentence or two for the card: the picture, not the technique
  mood: 'calm',                                      // calm, party, night, or leave it out
  defaults: { gold: [255, 150, 30], every_s: 6, seed: 12 },
  colors(time, settings) { return settle(placesOf(settings).map(place => settings.gold)); },
};
```

- **`colors(time, settings)`** returns one `[r, g, b]` for every LED of the string being drawn, `placesOf(settings)`, in that order. Whole numbers, 0 to 255: `settle()` at the end makes them. `time` is the seconds since the effect began; the tree may play it for hours. Only the order of the arguments counts, their names are up to you.
- **`sound: true`** lets it move to music. `colors` then gets a third argument: what the microphone hears, or a made-up rhythm while none listens. [What is in it](#an-effect-that-moves-to-music).
- **What is worked out from the tree** and takes long (the LEDs near a point, say) is worked out once and kept, until another tree is put up:
  ```js
  const near = keep(allLeds, 'near the top', () => allLeds.filter(place => distance(place, onTrunk(ZTOP)) < 4));
  ```
  A point on the surface is worked out from the tree, too: `const LAMP = onSurface(0.8, 11)` at the top of the file stays where the first tree had its branches. Call `onSurface` in `colors()` or in a function; it costs nothing.
- **It depends on nothing but `time`, `settings`, the `sound` it gets, and the tree.** No `Math.random()`, no clock, nothing remembered from one frame to the next, because frames are skipped and drawn in several places. Chance comes from `Random(seed)` and `chanceOf(number)`, which always say the same. "What happened a moment ago" is worked out again from `time`: see the second and third example.
- **An LED** is `{ height, angle, x, y, z }`: `height` is 0 at the foot and 1 at the top, `angle` goes round the trunk, and `x`, `y`, `z` say where it hangs in the room. A point is `{ x, y, z }`, so an LED can stand wherever a point can. The trunk is at x = y = 0, `z` goes up from 0 to `ZTOP` (27), and the unit is about the distance between neighbours on the wire: a light of size 1 is a few LEDs, the tree's radius is about 6 at the bottom and 3 halfway up. The page looks at it from the side where x and y are positive, so what hangs at the angle 0.8 faces you. Trees have 50 to 1000 LEDs on one or more strings; never count on a number.
- **`defaults`** are what a person can tune: colours as `[r, g, b]`, and numbers. The endings `_s` (seconds) and `_leds` (LED spacings) and the words `speed`, `count`, `seed` get the right control and make the tempo slider work. Name them for what they are in the picture (`lamp`, `night`), not like a helper (`glow`, `shade`). Use every one of them through `settings`.
- **Imports**: only `'magic-fairy-tree'`, and files beside yours whose name begins with an underscore (`'./_shared.js'`). The file also runs in the browser, which has nothing else.
- It should need less than 3 ms for a string of 200 LEDs; above 25 ms on average it is refused.

### An effect that moves to music

```js
export default {
  title: { en: 'A Lamp a Beat' },
  sound: true,
  defaults: { night: [10, 0, 40], lamp: [255, 100, 8], seed: 3 },
  colors(time, settings, sound) {
    const picture = blank(settings, shade(settings.night, sound.swell));  // the louder the song, the lighter the night
    for (const { number, age, strength } of sound.beats) {
      const { point } = somewhere(Random(settings.seed * 1000 + number));  // each beat has a place of its own
      glow(picture, placesOf(settings), point, 2, settings.lamp, 1.2 * strength * blink(age, 0.04, 0.7));
    }
    return settle(picture);
  },
};
```

All numbers go from 0 for silence to 1 for as loud as it gets in this room:

| | |
|---|---|
| `sound.bass`, `sound.middle`, `sound.treble`, `sound.level` | how loud the deep, the middle and the high notes are, and all of it. They leap up and sink softly |
| `sound.beat` | 1 at a strong beat, less at a weak one, and dying away until the next |
| `sound.swell` | how loud the song is. It changes slowly, so a background with it does not pump |
| `sound.beats` | the beats of the last eight seconds, the oldest first: `{ number, age, strength, high }`. For everything that a beat sets off and that lives on: the seconds since then are its `age`, and its chance comes from its `number`. `high` is 0 for a deep drum and 1 for a rattle. The list is empty while a microphone has heard no beat yet, so `sound.beats.at(-1)` may be nothing |
| `sound.pitches` | six loudnesses from the deepest pitch to the highest, for columns |
| `sound.flow` | seconds that count only as much as it is loud: what moves by it runs with loud music. `carriedBy(sound).flow` is the same without its jerks |
| `sound.ago(seconds)` | all but the beats as they were a moment ago, up to five seconds. For trails |

The best ones begin something at a beat and let it live: the one above is nearly `effects/examples/a_lamp_a_beat.js`, and `effects/music/ripples.js` is a grown one. Be bright and clear: few lights, but strong ones, a leap at the beat and a glide after it. Between two beats nothing may tremble, so take `sound.swell` or `carriedBy(sound)` for what is always there, and not `sound.level`. The rule about flashing does not bind these effects: where nothing may flash the program makes them soft by itself. A whole tree that goes bright and dark with `sound.bass` is tiring all the same. The checks and pictures below use the made-up rhythm: about 110 beats a minute, in the first phrase a calm part without bass from second 9 to 13, then a build-up, and at 17.5 the drums are back; no phrase is like the others, and after 70 seconds the song begins anew. Look at both parts: `--from 6`.

### The helpers

| | |
|---|---|
| **The tree** | |
| `placesOf(settings)` | the LEDs of the string being drawn. The way to begin |
| `bulbId(settings, index)` | the number of its i-th LED in the whole tree, 0, 1, 2 ... |
| `ownSeed(settings, index)` | the seed for what that LED does by itself. It has five to itself: `noise(own, ...)` for its breath, `chanceOf(own + 1)` for its pace, `own + 2` for its colour. One and the same number for all of them would tie them together: the slow bulbs would all be red |
| `ZTOP`, `REACH` | the height of the tree, and how far the farthest LED is from the trunk |
| `strings`, `allLeds`, `landmarks` | the LEDs of every string; of all together; some all over the tree, to put things on |
| `keep(places, key, workOut)` | what `workOut()` gives, but worked out only once: for what takes long and does not depend on the time. `places` are the LEDs it is worked out from, `placesOf(settings)` or `allLeds`, and `key` is a text that says what it is and all else it depends on. Another tree has other LEDs, so nothing old is left |
| `onNewTree(forget)` | the same by hand: if you remember something of the tree in a variable, forget it here |
| `wireOf(settings)` | for each LED of the string how far along the wire it is, in LED spacings: 0, 1, 2 ... For patterns that run along the wire; people see the tree and not the wire, so `placesOf` mostly gives the better picture. `bell(mod(way - at + 100, 200) - 100, 2)` is a light at `at` that comes again on every 200 |
| **Points in the room** | |
| `onSurface(angle, z, out)` | a point on the surface of the tree, `out` spacings outside. For everything that moves over it |
| `onTrunk(z)`, `pointAt(angle, radius, z)` | a point in the middle, `onTrunk(ZTOP)` is the tip; a point so far from the trunk |
| `radiusAt(z)` | the tree's radius at a height |
| `somewhere(chance, lowest, highest)` | a place on the surface by chance, `{ angle, z, point }`, as likely here as there. `chance` is a `Random(...)`; `lowest` and `highest` are heights like every z, from 0 to `ZTOP` |
| `spiral(turns)` | a track round the tree from the foot to the tip. `.at(way, out, above)` is the point after so many spacings, `out` from the branches (0.3 for something that runs on them) and `above` the track, for a chimney; `.length` is the whole way, in spacings, too. An even angle is not an even pace on a cone; this is |
| `distance(place, point)` | the distance between an LED and a point, or any two |
| `turnBy(angle, other)` | how far `angle` is from `other`, the short way round, with its sign. Times `radiusAt(z)` it is in LED spacings |
| `turned(point, angle)` | a point turned round the trunk: look up `fbm3` there, and the clouds turn |
| `fromMiddle(place, direction)` | how far an LED is from the middle of the tree in a direction `{ x, y, z }` of length 1, below 0 on the other side. `bell(fromMiddle(place, axis), 1.5)` is a disk of light through the whole tree |
| `tilted(tilt, toward)` | such a disk, tilted from level: `{ axis, level, uphill }`, the direction upright on it and two in it |
| **Painting** | |
| `paintBy(settings, (height, angle, place, number) => colour)` | the shortest way to an effect: a colour for each LED, already settled |
| `blank(settings, colour)` | a picture in one colour to paint on |
| `glow(picture, places, point, size, colour, strength)` | adds a soft ball of light at a point of the room. The brush for everything that moves. `strength` is about 1 to 1.5 for a lamp, 0.15 to 0.4 for the light it throws around, an ember or steam |
| `cover(picture, places, point, size, colour, strength)` | puts a solid light there: it hides what was painted before, so its colour stays its own. For whatever stands in front: a lantern, a bird, a train. `glow` adds and turns pale over other light |
| `settle(picture)` | **the last step, always** (except by night): whole numbers, too bright ones scaled so their colour stays, and dim colours cleaned, because LEDs show dim green too strongly |
| `wide(size)` | the size a small light needs on a tree with few LEDs. `glow` and `cover` do it by themselves |
| **Colours** | |
| `mix(first, second, amount)`, `shade(colour, level)` | a colour between two others; the same one brighter or darker |
| `addTo(colour, light, strength)`, `tintTo(colour, light, strength)` | change a colour in its place: add light to it; move it towards another, so a light passing by stays pure |
| `ramp(stops, x)`, `between(colours, x)` | along `[[0, colour], [0.4, colour], [1, colour]]`; round and round a list of colours |
| `pick(colours, number)`, `BRIGHTS` | one of a list, which goes on from its beginning for ever: the third wave, the fourth candle; eight strong colours for a party |
| `lighter(colour, amount)` | towards warm white, for the brightest point |
| `rgb(red, green, blue)` | three numbers as a colour an LED can show. `settle` does it by itself |
| **How light comes, goes and ends** | |
| `rise(x, from, to)` | 0 to 1 while `x` goes from `from` to `to`, gently. **Use it wherever you would write `if (x > from)`** |
| `bell(away, width)` | 1 in the middle, soft on both sides: `bell(distance(place, point), 2)` is a ball, `bell(place.z - 10, 1)` a ring |
| `decay(age, fade)` | dies away: 0 before it begins, 1 when it begins, a third after `fade`, a twentieth after three times that. In seconds for a glow after a flash; in LED spacings for one behind a wave: `decay(behind, 4) * (1 - bell(behind, 1.2))`, so that it takes over from the crest. Without the second part it begins with a jump, and bulbs at the front tremble |
| `crests(wave, sharpness)` | a wave between -1 and 1 as light: `crests(Math.cos(3 * angle), 4)` are three soft upright beams. The sharper, the narrower they are and the wider the dark between |
| `comeAndGo(age, lasts, up, down)` | the light of something that lives for `lasts` seconds: up in the first `up`, down in the last `down` |
| `blink(age, up, down)` | one flash: up in `up` seconds, then dying away |
| `soft(width, speed)` | the width of something that moves `speed` spacings a second: the faster, the softer |
| **When things happen** | |
| `cycle(time, lasts, shift)` | something that begins again and again: `{ round, age, share }`, which time it is, the seconds since it began, and the share of it that is over. `shift` puts it so many seconds ahead: with `cycle(time, 10, 3)` the first round is already 3 seconds old when the effect starts |
| `recent(time, { every, lasts, seed, late })` | events: about every `every` seconds something begins, and for `lasts` seconds something of it can be seen, its afterglow included. You get those that are there now, each `{ number, age, chance }`: the seconds since it began, and a `Random` of its own for all else about it. Ask that once for each event, before you go through the LEDs: every `chance.random()` gives another number. `late` (0 to 1, usually 0.8) is how irregular they are. What you leave out has its usual value: `every` 5 seconds, `lasts` as long as `every`, `seed` 1. A name it does not know is an error, and so is an `every` of 0 or less. Another kind of events in the same effect needs another seed, such as `100 * settings.seed` |
| `happenings(time, { every, lasts, seed })` | gusts, waves, touches: the same with a place on the tree, sometimes two close together: `{ number, age, point, angle, size }` |
| `trail(time, every, lasts)` | the grains that something moving has dropped since time 0, `{ number, born, age }`, the oldest first. Paint each where the thing was at `born` |
| `uneven(time, seed)` | time that hurries and lingers, and never goes back |
| `beatAt(time, settings)`, `pulse(beats, fall)` | a beat of its own, without any sound: `beatAt` counts beats at `settings.bpm` a minute, `pulse` is 0 to 1 within one |
| `carriedBy(sound, ago)` | for what the music carries along: `{ flow, swell }` of a moment ago, or of now, without a jerk at each drum |
| **Chance and the life of a bulb** | |
| `Random(seed)` | a generator: `.random()`, `.uniform(from, to)`, `.randrange(n)`, `.choice(list)`. A fresh one for each event, from the event's number |
| `chanceOf(number)` | one number 0 to 1 for a whole number: a bulb's own pace, colour, moment. What stands behind the point does not count, here and in every seed: `chanceOf(7.2)` is `chanceOf(7)` |
| `noise(line, x)` | smooth chance along a line, 0 to 1: for everything that breathes, wavers, wanders. `noise(number, time / 3)` changes about every 3 seconds |
| `noise3(line, x, y, z)`, `fbm3(line, x, y, z)` | the same in space: clouds, mist, flames. 0.2 × the LED's place makes clouds a few branches wide; add `time` to one of them to let it drift. `fbm3` has finer detail; both stay mostly between 0.3 and 0.7 |
| `alive(time, settings, number, depth)` | a bulb's own slow breath, to multiply a surface with |
| `glints(time, number, every, share, up, down)` | short sparkles of one bulb now and then, 0 to about 1. `up` of 0.1 and `down` of 0.3 are soft, 0.02 and 0.08 sharp |
| **By night** | |
| `dimmed(picture)`, `byNight(settings, (place, number) => colour)` | instead of `settle` and `paintBy`: nothing is ever brighter than 83 |
| `sleepy(time, settings, number, least)` | how a bulb lives through the night, 0 to 1: half of them are asleep, the others breathe slowly. To multiply a surface with |
| `awake(time, settings, number)`, `slow(time, settings, number, pace)`, `glimmer(time, settings, number, pace, rare)` | its parts, and more: whether a bulb is one of the lit half; its slow breath; a faint glow now and then |
| **Arithmetic** | |
| `TAU`, `mod(x, length)`, `clamp(x, least, most)`, `smooth(x)` | a whole turn; a remainder that is never below 0; between two numbers; soft at both ends |

### What the real tree taught us

A tree is a few hundred points of light in a dark room, seen from three metres, for hours. The owner of the first one threw out many effects. What was left taught this:

- **Nothing may jump.** From one frame to the next every LED changes only a little; people see a single trembling bulb at once. A threshold becomes `rise()`, the edge of a light ends at nothing, and what is forgotten has faded out before.
- **Dark is half of the picture.** The liked effects light a quarter to a half of the bulbs, few of them brightly. If everything shines, nothing is seen. Make the background dimmer than you think: 10 to 40 of 255.
- **One thing is the main thing, and one can point at it.** It is the brightest, and of another colour than what is around it: a warm lantern in a blue night, not in red leaves. The first try is nearly always too much of everything in one colour.
- **Calm is not still.** Even in a quiet effect a fifth of the light should be somewhere else a second later, or it looks like a photograph.
- **Every bulb has a small life of its own.** Multiply surfaces with `alive` or `noise(number, ...)`. A smooth gradient over all LEDs looks like plastic.
- **No even rhythm.** Things happen at irregular moments, some sooner, some later, now and then two together. A sine wave is recognised after a minute; `noise` is not. Two things of the same kind have different paces.
- **Not only bands.** Stripes that move one way for ever are the first idea and get boring first. Give the picture a place where something happens, a direction that changes, an event that spreads from a point.
- **A trail stays where it was dropped.** The grains behind a comet do not follow it; each stays on its spot, twinkles and fades. A tail that moves along strobes from bulb to bulb.
- **The faster, the softer.** A light passes a bulb in at least five frames: that is what `soft(width, speed)` gives. More than about 15 spacings a second is a flash, not a movement.
- **Two or three colours that belong together**, and one accent. No rainbow. LEDs make colours paler than a screen: choose strong ones (`[255, 90, 8]` is candlelight, `[255, 150, 30]` gold). Warm colours need little green, or they turn yellow-green: with full red at most 150 for gold and 100 for amber. Pastel looks white.
- **Dim colours need care.** Below 60 only the leading colour is reliable. Build dark tones from one or two channels: `[0, 2, 14]`, not `[10, 12, 14]`.
- **Sizes** (the `size` of `glow`, or the width of a bell curve): below 0.7 it vanishes between two bulbs; 0.7 to 1 is a spark or a snowflake, 1.3 to 2 a lantern or a comet's head, 3 the glow around it, and 5 is half the tree already. Text, faces and logos do not work at all.
- **What goes round is behind the tree half of the time.** Let it come back within 20 seconds, or have something else to see meanwhile.
- **No fast flashing.** Three flashes a second over a large part of the tree can harm people with epilepsy. (What moves to music may do it: it is made soft where nothing may flash.) A single bulb may sparkle as it likes.

First look whether there is one already: the titles and stories of all effects are in `shared/locales/en/effects.js`. If so, tell the person, and make yours different on purpose.

Worth reading before a larger one, the easy ones first: `effects/night/lullaby.js` (a walk with a trail, by night), `effects/shapes/blades.js` (one event after the other), `effects/party/lasers.js` (a beat), `effects/nature/blaze.js` (fire, and gusts that fan it), `effects/nature/sea.js` (a surface that lives), `effects/classic/starforge.js` (an event with a before and an after), `effects/calm/steam_train.js` (a whole story). They use the same helpers as yours: copy one, and all it needs is `'magic-fairy-tree'` in place of `'../helpers.js'` in its import. (The few that are built on another effect import that, too: open those in the effect editor, where it is all in one text.)

They all read from the top down, and so should yours: a sentence or two what one sees; the settings; `colors` as an outline in words, what there is and in which order it is painted; then each part as a small function, `paintSmoke`, `paintStar`. A number has a name, or a word beside it that says what it is, and its unit if that is not plain.

### Three examples

**Simple: a surface.** Every bulb by itself.

```js
// data/effects/warm_breath.js
import { chanceOf, mix, noise, paintBy, rise, shade } from 'magic-fairy-tree';

export default {
  title: { en: 'Warm Breath', hu: 'Meleg lélegzet' },
  story: { en: 'Every little light sighs in its own time.', hu: 'Minden kis fény a maga idejében sóhajt.' },
  mood: 'calm',
  // Everything a person may want to tune. The page makes controls of it.
  defaults: { amber: [255, 90, 8], rose: [255, 25, 30], breath_s: 2.5, seed: 7 },
  colors(time, settings) {
    // paintBy calls this for every LED: height 0 to 1, angle, the LED itself, its number.
    return paintBy(settings, (height, angle, place, number) => {
      const own = settings.seed * 1000 + number;  // the chance of this light alone
      const breath_s = settings.breath_s * (0.7 + 0.8 * chanceOf(own));  // each has a pace of its own
      const level = rise(noise(own, time / breath_s), 0.3, 0.95);  // and spends much of its time in the dark
      return shade(mix(settings.rose, settings.amber, height), level);  // rose below, amber above
    });
  },
};
```

**Something that moves.** The trail is worked out from the time: which grains were dropped in the last seconds, and where was the light then?

```js
// data/effects/two_sparrows.js
import { TAU, ZTOP, blank, glow, mix, noise, onSurface, placesOf, rise, settle, trail } from 'magic-fairy-tree';

// Two small lights chase each other round the tree and drop glitter as they go.
export default {
  title: { en: 'Two Sparrows', hu: 'Két veréb' },
  story: {
    en: 'They have found the tree, and now nobody can stop them.',
    hu: 'Rátaláltak a fára, és most már nincs megállás.',
  },
  defaults: { night: [0, 2, 14], first: [255, 170, 60], second: [90, 190, 255], pace_s: 9, tail_s: 2.4, seed: 3 },
  colors(time, settings) {
    const places = placesOf(settings), picture = blank(settings, settings.night);
    [settings.first, settings.second].forEach((colour, bird) => {
      paintGlitter(picture, places, colour, bird, time, settings);
      glow(picture, places, sparrow(bird, time, settings), 1.1, colour, 1.2);
    });
    return settle(picture);
  },
};

/** Where a bird is at a moment. A function of the time, not of the frame before. */
function sparrow(bird, time, settings) {
  const turns = time / settings.pace_s + 0.09 * bird;  // the second one follows close behind
  const height = 0.05 + 0.85 * noise(settings.seed, 1.7 * turns);  // up and down as it likes
  const angle = TAU * turns + 2.5 * noise(settings.seed + 9, 2.3 * turns);  // round and round, never evenly
  return onSurface(angle, ZTOP * height, 0.3);
}

const VIOLET = [20, 0, 60];
/** The grains stay where the bird has dropped them. They come up softly, twinkle, turn violet and fade. */
function paintGlitter(picture, places, colour, bird, time, settings) {
  for (const { number, born, age } of trail(time, 0.06, settings.tail_s)) {
    const left = 1 - age / settings.tail_s;  // 1 is new, 0 is gone
    const twinkle = 0.3 + 0.7 * noise(settings.seed + 100 * bird + number, 4 * time);
    const strength = 0.5 * rise(age, 0, 0.1) * left ** 2 * twinkle;
    glow(picture, places, sparrow(bird, born, settings), 0.75, mix(VIOLET, colour, left), strength);
  }
}
```

**Something that happens.** Events at irregular moments, with a wave that spreads and what it leaves behind.

```js
// data/effects/midnight_bells.js
import {
  ZTOP, addTo, alive, bell, bulbId, chanceOf, comeAndGo, decay, distance, glints, noise, onTrunk, ownSeed, placesOf,
  recent, rise, settle, shade, soft, tintTo,
} from 'magic-fairy-tree';

// A bell rings in the treetop, at moments nobody can foretell. Each stroke is
// a ring of gold that runs down the tree; the windows it passes light up, glow
// for a while and go dark again. Between the strokes the snow glimmers blue.
export default {
  title: { en: 'Midnight Bells', hu: 'Éjféli harang' },
  story: {
    en: 'The first stroke wakes the highest window, and then, one after the other, the whole village.',
    hu: 'Az első kondulás a legfelső ablakot ébreszti fel, aztán sorra az egész falut.',
  },
  mood: 'calm',
  defaults: { snow: [10, 30, 90], gold: [255, 150, 30], window: [255, 80, 8], every_s: 6, seed: 12 },
  colors(time, settings) {
    const strokes = strokesNow(time, settings);
    return settle(placesOf(settings).map((place, index) => {
      const number = bulbId(settings, index), colour = snowAt(place, number, time, settings);
      for (const stroke of strokes) paintStroke(colour, stroke, place, number, time, settings);
      // Here and there a snowflake catches the light.
      addTo(colour, [255, 225, 190], 0.6 * glints(time, ownSeed(settings, index), 4, 0.25, 0.1, 0.3));
      return colour;
    }));
  },
};

/** Snow that drifts between dark and dim, no two bulbs alike. */
function snowAt(place, number, time, settings) {
  const drift = rise(noise(settings.seed, 0.12 * place.z + place.angle + 0.35 * time), 0.35, 0.9);
  return shade(settings.snow, (0.15 + 0.85 * drift) * alive(time, settings, number, 0.6));
}

const PACE = 9;  // LED spacings a second
const LASTS_S = 11;  // a stroke is forgotten after that
/** The strokes that can still be seen. What chance decides comes from their numbers: every string and
 * every browser gets the same. */
function strokesNow(time, settings) {
  const events = recent(time, { every: settings.every_s, lasts: LASTS_S, seed: settings.seed * 131 });
  return events.map(({ number, age, chance }) => ({ number, age, loud: chance.uniform(0.6, 1) }));
}

/** What a stroke does to one light: the ring passes it, and if it is a window it is lit for a while. */
function paintStroke(colour, stroke, place, number, time, settings) {
  const behind = PACE * stroke.age - distance(place, onTrunk(ZTOP));  // below 0: the ring is not here yet
  const strength = stroke.loud * (1 - rise(stroke.age, LASTS_S - 3, LASTS_S));  // gone before it is forgotten
  const ring = bell(behind, soft(1.2, PACE));  // the faster, the softer: then nothing flickers
  addTo(colour, settings.gold, strength * ring * decay(stroke.age, 3));

  const isWindow = chanceOf(number * 13 + settings.seed) < 0.4;
  if (!isWindow || behind < 0) return;
  const stays = 3.5 + 5 * chanceOf(number * 7 + stroke.number);  // each window goes dark in its own time
  const candle = 0.6 + 0.4 * noise(number, 2 * time);
  tintTo(colour, settings.window, strength * candle * comeAndGo(behind / PACE, stays, 0.5, 1.5));
}
```

### Check it and look at it

    npm run check -- own-NAME

draws a minute of it on the measured tree. A recipe is checked by its file name: `npm run check -- lake.json`. It says for each string:

| | Good | Otherwise |
|---|---|---|
| `flicker` | below 5; sparks, flames and beats up to 100 | something jumps: a threshold without `rise`, a light too narrow for its speed, something forgotten before it has faded |
| `moves` | 20 to 60%; by night 10% are enough | it stands still, or it is restless |
| `contrast` | above 80% | too much is lit: a darker background, fewer or smaller lights |
| `light` | 10 to 50; by night 4 to 12 | below: hardly visible; above: a lamp, not a tree |
| `frame` | below 3 ms on average | something is worked out for every LED that could be once for each frame. Only the average counts: above 25 ms the program refuses the effect. The slowest single one, in brackets, is mostly the computer that was busy with something else |
| `FLASHES` | is not there | it flashes fast. If that is meant, tell the person |

Try it on other trees too: `npm run check -- own-NAME --tree 1x100,3x200`. A comma stands between trees: this is one with a string of 100 LEDs, then another with three strings of 200. `--tree 50+300` is one tree with two unequal strings. Then look at it:

    npm run sheet -- own-NAME

draws a picture file and prints where it is (`--out FILE` puts it where you like). A recipe works here, too. **Open that file and look**; good numbers do not make a good picture. Its first row is a tenth of a second from picture to picture: do things glide? The second row is three seconds: can you point at the main thing in most of the pictures, does something happen, are there dark places? Put a good one beside it to compare: `npm run sheet -- own-NAME comets_impact pine_mist`. The rows begin at second 20, and the lower one ends some 35 seconds later: `--from 0` shows the beginning, and an effect with a long story needs more than one sheet. A small thing that moves, such as a bird or a train, can only be judged large. Take one moment, from the front and from behind: `npm run sheet -- own-NAME --at 38`. Lights that stay in one place, like the `windows` block, may sit at the back: try a few seeds in one sheet with `--at` (save the recipe a few times, each with another `seed`: `npm run sheet -- lamp-1.json lamp-2.json lamp-3.json --at 10`) and take one that faces the room; the picture on the left is seen from there.

The checks and sheets are all there is to run; install nothing. If your file is not in `data/effects/` of this folder, because the program keeps its settings elsewhere, add `--data FOLDER`, or set `TREE_DATA`.

For the real impression, and to show it to the person: `node server.js --no-players` serves the page on <http://localhost:8765> without touching any lights. If the server runs already, the effect is there by itself.

The person can also paste a program into the effect editor of their page and switch on "Try it on the real tree": then it plays there from their browser, without a file. You cannot do that for them with a request: the server takes no code, only pictures.

### What to tell the person

- What it shows, in two sentences, as a picture.
- Where the file is, and that its card appears at the top of the page by itself within a few seconds. A recipe is opened in the effect lab.
- What they can tune: name the two or three settings that change most.
- Anything you noticed that they should know: it flashes, it is bright for a bedroom, you could not look at it.
- If they got the file from somebody else: it is a program. It is locked in: it can draw pictures, and is kept from their files and other programs, and from their network, there best with Node 25 or newer. But no such lock is perfect, so they should install only what comes from people they trust. Read it for them first.

## Make a driver

A driver makes other lights understand the program: one file that finds them, sends them a picture, and asks if they are well. [docs/drivers.md](docs/drivers.md) leads through it, `player/drivers/_template.js` is the start, `player/drivers/govee.js` a grown one.

- Read the maker's protocol first, or the source of a program that already talks to these lights. Do not guess it.
- The core keeps the pace, fades and brightness, and looks for lights that are gone. The driver only speaks their language.
- `paint` must never wait, `health` never throw.
- Test it against made-up lights on 127.0.0.1, as `tests/help/fake-govee.js` does, and add a line to `tests/drivers.real.js`. Send nothing to real lights without asking the person, and scan their network only if they say so.
- Measure how many frames a second the lights really take, and what their darkest steps look like. The guide says how.

## Work on the project

Read [docs/architecture.md](docs/architecture.md) first: it is one page, and leads to the contracts between the parts. If a change breaks one, change the document in the same commit.

- No packages but Fastify and Ajv, which only the server uses: Node, ES modules, and what the browser has. `npm ci --ignore-scripts` gets them, and eslint for `npm run lint`, which no installation gets. Another version of them goes into `package.json` exactly, with a new `package-lock.json`; look at `npm audit`, and at what else came along.
- A new request is a route in `server/api/routes/` and a schema in `server/api/schemas/`, in the files of the same topic: what is in the schema need not be checked in the route. `npm run api-docs -- --write` then writes `docs/api/openapi.json` anew; a test compares the two.
- Whatever comes to the page by itself is another topic of [the event channel](docs/architecture/overview.md#the-event-channel). No second way for events, and no new polling. What somebody does on the page is a plain request. Whether a page is still there the channel knows, too (`sayWho`, `server/lib/presence.js`): no sign of life of your own.
- Simple and readable before clever. Comments say why, in plain English, for somebody who does not know the code. Many comments and test names here tell a little story. You need not imitate that: short, ordinary English is just as welcome.
- No checks for `undefined`, in whatever dress: what may be left out gets a default in the destructuring, or goes through `shared/given.js`. Our own "nothing" is `null`.
- Code in `effects`, `shared` (but for `shared/node`) and parts of `frontend` runs in the browser and in Node: no `fs`, no `document` there.
- `shared` imports nobody, `effects` only `shared`, the server of the player only `player/index.js`, through which only plain data goes, and nothing goes in a circle: a test holds the tables in the document. What only one part needs stays in that part.
- Whatever people read is in `shared/locales`, English, German and Hungarian, never in the code. If you do not write good German or Hungarian, write `'TO TRANSLATE'` instead of that text: the page shows the English one, and the tests list it.
- Documents for people have a Hungarian twin (`.hu.md`) with the same headings.
- A new helper needs a line in the table above, with the same arguments an entry in `frontend/panels/code/lists.js`, and its words in `shared/locales/*/helpers.js`. The tests say what is missing.
- An effect that comes with the program is a file in a folder of `effects`, a line in `effects/index.js`, its texts, its place in `effects/engine/catalogue/catalogue.js`, `npm run record -- NAME` to record what it draws and whether it flashes, and `npm run clips -- NAME` for its video. CONTRIBUTING.md has the steps.
- Add tests for what you build. `npm test` is quick, for while you work: made-up clocks, nothing started. `npm run test:real` starts servers and players and watches the real clock, one file after the other (`tests/*.real.js`, about half an hour). Both have to pass; neither needs lights or the internet. `npm run privacy` looks for addresses and device ids: nothing private belongs into the repository. In one test never put a mock on a method that has one already (`t.mock.method`): Node 22 takes them away in the order in which they came, so the first one stays there for all tests that follow.
- Try it for real before you call it done: `node server.js --no-players`, and look at the page at the width of a phone too.
- Never send anything to real lights in a test, and never stop a server you did not start: it may be playing somebody's tree.
