# Player API

**State: built on 24 December 2026.** · [Architecture](overview.md) · [Magyarul](player-api.hu.md)

The server reaches the player through this one door: `player/index.js`. Only copies of plain data go through it, what JSON can hold (`player/plain-copy.js`): never a function or an object that both hold. So it can go over a network one day. A test compares the names in these tables with the door.

```js
const player = openPlayer({ onEvent, drivers });
```

`onEvent` hears [the events](#events). `drivers` is the folder with drivers of the owner's own, if there is one: the server knows where that is, and the player tells the processes of the strings.

`tree` is always the id of a tree. A *string* is its entry in `strings.json` ([data.md](../contracts/data.md)): `{ name, driver, address, id, leds, ... }`.

## Commands

They return at once, without an answer. If something is wrong, an event says so. What is said of a tree that is not open is not heard.

| Command | What it does |
|---|---|
| `openTree(tree, { label, layout })` | From now on there is this tree. Nothing is played yet. One that is open already goes on, and is told everything anew. `label` stands before its strings in the log |
| `setLayout(tree, layout)` | Where the LEDs are; `null`: the ready-made tree |
| `setShow(tree, show)` | This plays on the tree: [see below](#a-show) |
| `setBrightness(tree, { level, over_s })` | The brightness, 0 to 1, reached in so many seconds |
| `setFrameRate(tree, fps)` | So many pictures a second at most |
| `setSound(tree, pieces)` | What a microphone hears, for effects that move to sound: the next pieces of it, each `{ at, level, bass, middle, treble, swell, pitches, flow, beat }` ([music.md](../contracts/music.md#a-piece-of-sound)), `at` on the common clock. `null`: nobody listens any more. Until some come, and a second and a half after the last, such an effect has a made-up rhythm |
| `showPictures(tree, { parts })` | Finished pictures over the effect, to be seen at once: another program. `parts` has one for each string: `{ rgb, eased }`, the colours in base64; `eased`: they are made even. `null` for a string without one |
| `showPictures(tree, { start, from, parts })` | The same ahead of their time, of code on trial: 30 for each second since `start`, the first of these is number `from`; `parts` with `{ rgb, leds }`. From `from` on they take the place of what is still waiting |
| `endPictures(tree, { rest_s, fade_s })` | Back to the effect: the last one stands still for `rest_s`, and then fades. With `start` those are meant that came ahead of their time |

## Requests

The server waits for the answer. What can be wrong with an effect or with a string is part of the answer. If the request itself fails, it is an error.

| Request | Answer |
|---|---|
| `setStrings({ tree: [string] })` | The trees that this changes play on their strings, and have let go of everything else. Each string waits only for whoever had its lights, also on another tree |
| `closeTree(tree)` | Its lights are free |
| `listDrivers()` | Which kinds there are, and what each has to be told: `[{ id, name, settings, silent, expert, help }]` ([driver.md](../contracts/driver.md)) |
| `availableDrivers()` | Which of them this computer can have: `{ id: true, false, or what is missing }`. It may take some seconds |
| `searchLights({ address })` | The lights that answer on the network, or only at this address: `{ found: [{ driver, id, name, address, leds }], port_taken }` |
| `checkString(string)` | What is wrong with its settings, `{ key, message }`; `null` if its driver can use them |
| `findOverlaps([string])` | For each of these strings the numbers of the others, from 0, that cannot be played together with it: they are the same lights, or use a part of the same controller. None of them is opened for that |
| `blink(tree, string)` | `true`, or `false` if it does not answer. It may hang on this tree, on another one, or nowhere yet |
| `measuredPoints(tree)` | For each string where its LEDs are, if the lights themselves know, or `null` |
| `tryEffect(code, layouts)` | Whether an own effect works on all these trees, tried in the sandbox: `{ good: { mood, defaults, titles, stories, flashes } }`, or `{ problem, passing }`; `passing`: it may be better another time |
| `drawLightShow(show, layout)` | All pictures of a [light show](../contracts/light-shows.md) on this tree: `{ leds, count, rgb, flashes_at }`, `rgb` in base64, `flashes_at` the first second in which it flashes, or `null`; or `{ scene, problem }` if the effect of that scene makes a mistake. `show` is `{ seconds, opening_s, ending_s, scenes, sounds }`, `sounds` being what a microphone would have heard, by their names. A scene without an effect may have `pictures`, finished ones like `rgb`: so the server gives it films. Only one is drawn at a time: another one ends it with a `problem`. Nothing is played |
| `checkFlashing(tree, { effect, code, params, seconds, rest_ms })` | Whether the first `seconds` of it flash on this tree: `{ flashes }`; or `{ problem }` if an own effect made a mistake; or `null` if the tree was closed or opened anew meanwhile |

## Events

The player sends them and waits for nothing: `onEvent({ type, ... })`. If whoever listens fails, that is noted in the log, and the player goes on.

| Event | When |
|---|---|
| `strings` | `{ tree, strings }`: the state of a string has changed: whether it answers, how many pictures go out, what is wrong. Once a second at most; besides, when a tree is opened again, and at the beginning and the end of `setStrings`. `seen`, when it answered last, is a moment of the common clock |
| `stringFound` | `{ tree, was, id, address }`: the string that `was` like this has another address now, or has said its id for the first time. The server keeps it |
| `effectFailed` | `{ id, version, problem }`: an own effect has made a mistake: which, in what line, and what it is |
| `effectBlocked` | `{ id, version }`: an own effect has made its process hang or end twice. The server takes it off |
| `flashes` | `{ tree, id, params }`: what plays would flash in some seconds. The server takes it off before anybody sees it |

## A show

`{ id, effect, params, start, fade_s, blend_s, code, covers, mayFlash }`

- `id: null` is dark. `effect` with all its settings, `params`, is what is drawn; `id` is what the card is called.
- `start` is when it began, on the common clock. The same start with other settings, or another `id`, goes on where it is.
- `fade_s`: how long the show before takes to fade into it; `blend_s`: how long other settings of the same show take.
- `code` is the text of an own effect: `{ id, file, version, files }`.
- `covers: { id }`: it is there for a moment only, over that show, which counts if the lights are given back meanwhile.
- `mayFlash: false`: the player draws it some seconds ahead, looks whether it flashes, and says so (`flashes`). While it follows a microphone it is made soft instead.

## Rules

- Every tree has an id; one player serves several trees. If two strings are in each other's way, the one on the tree that was opened earlier plays, and the other one is told as `overlaps`.
- **The log:** both write into the same one today. Each keeps the addresses and ids of the lights that it is told of out of it by itself.
- **Coming back:** the server may tell everything from the beginning at any time. The state is not the player's; it knows only what it was told. Lights that are the same before and after just go on.
- **Time:** the start of an effect is meant by one common clock, so all strings and the 3D tree show the same picture.
- **Own code:** effects run in the sandbox, in processes of their own. Own drivers run in the player: in the process that asks the lights, and in that of each string.
- If the server is gone, the player lets go of the lights and ends. Today the part that watches over the strings is in the server's process, and each string has one of its own.
