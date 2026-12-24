# Effects, shows and recipes

What draws a picture, and what can be put on the tree.

## Effect

```js
export default { id, mood, sound, flashes, measuring, defaults, colors, forString };
```

- `colors(time, settings)` returns one `[red, green, blue]` (whole numbers, 0 to 255) for every LED of string `settings.string` (1, 2, ...), `time` seconds after the effect started. It depends on nothing but `time`, `settings` and the tree (and the sound, below), so every process and every browser draws the same picture.
- `sound: true` marks an effect that moves to sound: it gets the sound of the moment as well, `colors(time, settings, sound)`. What is in it, and where it comes from: [music.md](music.md). Whoever draws without a sound gives it the made-up rhythm (`drawer` in `effects/engine/draw.js`), a function of the time like all else. So it is drawn on cards and in videos, and measured, like every other effect.
- `mood` is `calm`, `party` or `night`: the filters go by it, and the card says it. Every effect of ours has one, only the measuring patterns do not; for somebody's own it may be missing.
- `flashes: true` marks an effect that flashes fast. That is three flashes a second over a large part of the tree, strong red counted by itself, or a sudden flash of the whole tree such as lightning (`effects/engine/flashing.js`). It is measured, not judged: `npm run record -- NAME` says whether an effect needs it, and records that for the tests. An effect that draws other frames than before has to be measured again. One that moves to sound is measured to songs, too (`tests/music.test.js`), and keeps its place where nothing may flash, for there it is drawn softly ([music.md](music.md#a-piece-of-sound)). On few LEDs more effects flash: the server measures them once on its own layout, if it has one, and the state says which as `marks`. With several trees: on each. Measuring sees half a minute; when nothing may flash, the server also looks ahead while a show plays, and one that flashes later gets its mark then ([player.md](player.md)).
- `measuring: true` marks one of our patterns that measure the tree or the LEDs (`effects/measuring/`): it can be put on the tree, but it is not among the effects to choose from. While it is on, nothing comes between, and the brightness does not touch it. An own effect cannot say this of itself.
- `forString(settings, string)` is optional: the settings for one string, for effects that vary from string to string.
- `defaults` are the settings: colours as `[r, g, b]`, and numbers, whose ending says what they are (`_s`, `_leds`, `_deg`). A setting is named for what it is in the picture (`leaf`, `wax`, `night`), not for the colour it happens to have, and not like a helper (`shade`, `glow`); colours that are only counted are `colour_1`, `colour_2`. The names are in people's saved versions, links and on their trees: whoever renames one adds a line to `effects/engine/former-names.js`, and the old name works for ever.
- An LED is `{ height, angle, x, y, z }`, a point `{ x, y, z }` ([layout.md](layout.md)).
- The texts are in `shared/locales/<language>/effects.js`, under the effect's id.
- **People read our effects** in the effect editor, and learn from them. So an effect imports `'../helpers.js'` as anybody's does, nothing from `effects/engine/`, and besides that at most another effect it is built on (`starforge_wire.js` on `starforge.js`). What only one effect needs is a function of that effect; what several need and strangers would like, too, is a helper. In the editor it begins within 15 lines and has at most 100; the few that may be longer are named in `tests/editor/source.test.js`.

`fromTable(csv, layout)` in `effects/engine/table.js` (the file is read by `read-table.js`) turns an animation table (`FRAME_ID,R_0,G_0,B_0,R_1,...`, a line for each frame) into an ordinary effect for any tree. `layout` is the tree the table was made for, usually `numbered`. Its parameters are `fps` and `turn_deg`, to turn a picture towards the room. Tables belong to their authors: none in the repository.

## Show: anything that can be put on the tree

Everything playable has an id: a built-in effect (`candles`), a profile (`p-...`), a layer recipe (`r-...`), an own code effect (`own-...`). `effects/engine/catalogue/catalogue.js` turns an id into `{ effect, params, name, flashes, isMarked }`, for the page and the server alike; the own shows are handed to it with `setOwn()`, and a new kind of them is an entry in its `OWN`. A show with a `name` is the owner's, one without is built in. The effect of a show has to be the same object every time: that is how the 3D tree knows that it goes on. Favourites, groups and the timetable hold these ids and never look inside. An id may mean nothing any more: then it is left out wherever something is chosen by itself.

- Profile: `{ id, name, effect, params, flashes }`, with only the changed parameters. What does not fit the effect any more is ignored. `flashes` is measured after saving. Until then `find()` says `measured: false`: when nothing may flash, such a show is not chosen by itself, but it is not taken off the tree either.
- What is tuned on top of a show is told as changes to the show's own settings: for a profile, to the profile.
- `effects/engine/catalogue/book.js` has the rules for changing profiles, recipes and groups, for the server and the browser alike.
- Own code effect: a file in `data/effects/`. Its chapter is below.
- Recipe: `{ id, name, mood, layers: [...] }`. Data, not a program, so it is safe to take from anybody. Next chapter.

## Recipe: an effect made of layers

```js
{ id: 'r-lake', name: 'My lake', mood: 'calm', layers: [
  { block: 'background', colors: ['#001e78', '#005064'], strength: 0.3 },
  { block: 'rings', blend: 'add', rims: 2, size: 1.5 },
] }
```

The first layer is the lowest. A layer names a building block; what it leaves out has its usual value. Besides the block's own settings every layer has:

| Setting | Meaning |
|---|---|
| `blend` | how it meets the layers below: `add` its light, `cover` them where it shines, `multiply` them like coloured glass, or `mask`: they show only where it shines. The lowest layer in sight is always added |
| `strength` | 0 to 1 |
| `seed` | 1 to 9999: the same, arranged another way. Left out, it is the layer's place in the list |
| `hidden` | `true`: kept, but not drawn |

`mood: 'night'` keeps the whole effect dim, whatever the layers add up to.

- `name` is text somebody typed, perhaps a stranger. `cleanName` takes out what is invisible or turns the text around, but it is never HTML: show it with `textContent`.
- Only one layer can be a `beat`, at most 116 a minute, and what else comes and goes over the whole tree does so slowly enough: no recipe flashes more than three times a second. Those of ours that count as flashing all the same are named in `FLASHING` in `effects/recipes/index.js`; `npm run record` measures them with the effects. Whether an own one counts as flashing for somebody who wants none is measured after saving, as for a profile.

| Function | Where | What for |
|---|---|---|
| `checkRecipe(anything)` | `effects/engine/recipes/recipe.js` | returns `{ recipe, problems }`: a clean, complete copy, or null and what is wrong (texts: `lab.problems`). Takes an object or its JSON text. Everything that comes from outside goes through it |
| `fromRecipe(recipe)` | `effects/engine/recipes/layers.js` | an ordinary effect, ready to draw. Its only parameter is `recipe`, so the lab changes it while it plays. A bad recipe is an error here, never while drawing |
| `BLOCKS`, `settingsOf(block)`, `newLayer(block, seed)`, `MOODS`, `LIMITS` | `effects/engine/blocks/index.js`, `effects/engine/recipes/recipe.js` | what an editor needs: the blocks, and every setting of a layer as data (`effects/engine/blocks/settings.js`) to draw a control from |
| `RECIPES` | `effects/recipes/index.js` | the ready recipes. Texts: `shared/locales/<language>/effects.js`, under the id |
| `surprise(seed, name)` | `effects/engine/recipes/surprise.js` | a random recipe in good taste, always the same one for the same seed |

How recipes become shows (`effects/engine/catalogue/recipes.js`):

- A ready recipe is an effect like any other. An own one is played by the effect `r-new`, whose parameter `recipe` holds it; so a player needs to know nothing about own recipes. What the lab works on is `r-new`, or a saved recipe, tuned with another `recipe`. One of ours is never tuned: the first change makes it `r-new`. `ownWork()` in `frontend/own/drafts.js` is the list of all own ones, saved or not.
- `recipes.json` holds them in short form (`compactRecipe`): what is left out has its usual value. A new one gets its id from the server or the browser that keeps it, never from the file or link it came from, so ours cannot be replaced.
- In a link the recipe is one word: `#show=r-new&recipe=...`. It is checked like everything from outside.

A building block is a file in `effects/engine/blocks/`: `{ id, blend, strength, settings, paint(time, settings, canvas) }`. It paints the light of one layer on the canvas (`effects/engine/blocks/canvas.js`), and must stay smooth over the whole range of its settings. Its texts are in `shared/locales/<language>/lab.js`.

## Own code effect: a file in `data/effects/`

An effect module as above, without an `id`: `snow.js` is `own-snow`. It may also export `title` and `story`, a text or one for each language (`{ en, hu }`). How to write one: [AGENTS.md](../../AGENTS.md).

- **It is somebody's program.** It comes from that folder only. One request can put files there: restoring all settings from a file ([settings-file.md](settings-file.md)). They are treated like every other file there. It runs in a sandbox, in the player ([player.md](player.md#how-an-effect-is-run)) and in the page ([code.md](code.md)). That is strong, but no guarantee: the documents tell people to install only what they trust.
- It has the language itself, `console` (which says nothing) and `performance.now()`. No `process`, no timers, no `fetch`, no `eval`, no `import(...)`: the same as in the effect editor.
- It imports `'magic-fairy-tree'` (`effects/helpers.js`) and files beside it that begin with an underscore, nothing else. Whoever builds the sandbox hands these texts in (`effects/engine/sandbox-files.js`).
- `server/shows/own-effects.js` looks into the folder every second. What is new the player tries in the sandbox (`player/drawing/trial.js`): frames for a quarter of an hour, their time, whether it flashes. Only then does it get into the catalogue. The results are kept in `own_effects.json`, so nothing is tried twice.
- From then on everybody gets the text that was tried, by its version: the players with the show (`code`), the pages from `own-effects/VERSION/FILE`. A broken edit, a locked file, a restart or an update of the program changes nothing: the last good text is in `own_effects.json`, too, and goes on until the new one was tried.
- A verdict that may come from a busy computer (too slow, standing still, too much memory) is not kept; the file is tried again after ten minutes.
- What the trial could not see: the player tells of a mistake (`effectFailed`), and the page shows it for a while. An effect whose process hangs or ends twice on a string without five good minutes in between (`effectBlocked`) is taken off, something else plays, and it stays off until its file changes or the program starts again.
- The server and the page never run any of it themselves. They know its `mood` and `defaults` from the trial. When the way it is run changes, `RUNS` in `server/shows/own-effects.js` does too, and every file is tried again.
- In the state `effects` lists those that work, `broken` the rest, first what concerns the effect that plays or was taken off, then the newest: `{ file, line, message }`, for our own reasons also `reason` and `values`, which the page says in its language (`shared/locales/*/own.js`), with `playing: true` for one that makes mistakes on the tree. Settings that break an effect are refused with 400 and `broken settings`.
- `helpers.js` may grow, but nothing leaves it: somebody's effect may use it.
