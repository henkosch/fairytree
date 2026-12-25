# Driver: one kind of lights

How to write one: [drivers.md](../drivers.md). A file in `player/drivers/` with this default export:

```js
export default {
  id: 'example',
  name: 'Example lights',
  settings: [{ key: 'address', label: 'IP address', required: true }],
  help: { en: ['Open their app.', 'Allow local control.'] },
  async discover({ timeout, address }) { return [{ id, name, address, leds }]; },
  async open(config) { return string; },
};
```

and the opened string:

| Member | Meaning |
|---|---|
| `leds` | how many LEDs it has |
| `fps` | the most frames a second it can take, a whole number. It may be another one after `adopt`, for lights that say it only then |
| `sharing` | optional, for lights that take fewer colours than they have LEDs: so many LEDs next to each other always show one colour, counted from the first. The measuring with a phone lets them blink one number together. `paint` gets a colour for each LED all the same |
| `start()` | get ready to show frames, also if they are switched off; safe to call again, at any time |
| `paint(frame)` | show a frame: a `Uint8Array` of `r, g, b` for each LED. Does not wait for the lights |
| `stop()` | give the lights back to their own mode: that is what they show when nothing comes from us |
| `setOwnColour(colour)` | optional, for lights that can be given one: from now on that own mode is this `[r, g, b]` on all LEDs, also after a power cut. Called once after `open()`, before the first `start()`, perhaps hours later if the tree is dark until then, and never in the middle of a show. It must not switch the lights on. See below |
| `switchOff()` | optional: switch the lights off at the lights themselves, whatever they show. Nothing is painted from then on, until `start()` switches them on again. Drivers without it get black frames while the lights are off |
| `stopWith(colour)` | optional: the same, but all lights are left with this `[r, g, b]`. Called in place of `stop` when a player ends, with the average of its last pictures: after that comes a restart, or the program is not running, and the lights' own mode may be far brighter |
| `health({ timeout, wasOff })` | resolves to `{ ok, detail }`; never throws. `session`: see below. `ready: false` with it: the lights answer but do not show the frames, so `start()` is needed. It is asked 0.8 s after `start()`: lights that need longer than that to show the frames say `ready: true` until then. `hold: true`: somebody else is using them, send nothing. `unsure: true` with `ok: true`: nobody can ask these lights; they are played on, and nobody claims that they are well. `on`, with `switchOff`: whether they shine or would, `false` if they are switched off; in the middle of a show that counts like `ready: false`. `wasOff` is said to a driver: `switchOff()` was called, and nobody has asked since they are on again. |
| `close()` | free sockets and timers |
| `adopt(session)` | optional, with `session`: takes over what the supervisor's string got from the lights |
| `correct(frame, dimmed)` | optional: colour correction for this kind of LED; returns a new frame. `dimmed`: the brightness is below 100%, and every colour keeps to its step: what is 1 is meant to be seen |
| `points()` | optional, for lights that know where their LEDs are because somebody measured them with the maker's app: resolves to `[[x, y, z], ...]` in the order of the wire, or null if nobody did. See below |

- `discover` with an `address` asks only there. Without one it calls to everybody, and anybody may answer: only what comes from an address at home counts (`isHomeAddress` in `shared/node/home-addresses.js`), and no more than `MOST_FOUND` (`player/drivers/lib/network.js`). `leds` is null if the lights do not say.
- Four settings have a meaning for the core. `address`: only one of a home network is taken, in the setup as in a file with settings (`shared/node/home-addresses.js`): private and link-local ones, names without a dot or with an ending for home networks. Not this computer itself, unless `TREE_LOOPBACK=1` says so, for pretended lights. And `id`: when a string stops answering, it is looked for with `discover` by its `id`, and its new `address` is kept. A string without an `id` gets the one `discover` tells for its address. `universe` and `first` tell apart several strings at the same address.
- Every string is opened in two processes. The supervisor, which is in the server's process, calls `discover` and `health`; the player calls `paint` and `stop`; both call `start` and `close`. `setOwnColour` and `switchOff` are for the player, too. A player that was killed or hangs cannot say goodbye: then the supervisor calls `stop` in its place, but not if the lights are off. The setup page also lets a string blink that nobody plays on yet: then the server's process does everything, in the order `open`, `health`, `start`, `paint`, `stop`, `close`, with `switchOff` instead of `stop` if they were off. So a driver may keep something shared for `discover` and `health` (a port only one process can listen on), and never needs to know why.
- Every call has to come to an end by itself. If one does not, it counts as an error: `open`, `start`, `stop`, `setOwnColour` and `switchOff` after 15 s, `discover`, `health`, `points` and `available` after 30 (`player/drivers/_timeouts.js`; time in which the computer sleeps does not count). A player ends with that and is started again, and the log names the driver and the call.
- Why lights get a colour of their own: many show the brightest white, or a scene, when they are left alone, and that happens in the middle of the night, too: after a power cut, when our computer freezes, when the program is started again. So the player gives them a faint candlelight (`FAINT` in `player/string/string-program.js`). It must not touch the brightness if that would dim our frames, too.
- Some lights know only the newest login, so two processes would log each other out. Then only `health` logs in, and returns the login as `session` (anything that fits into JSON). The core passes it to the player's string with `adopt(session)`: at its start, and whenever it changed. It is never saved, logged or shown.
- Drivers of your own can stay outside the program, in `drivers/` in the data folder, or in another folder that `TREE_DRIVERS` names.
- `points()` gives a shape, nothing more: `z` goes up; seen from the side it was measured from `x` goes to the right and `y` away. The unit does not matter, and that of `z` may be another one than that of `x` and `y`. If it was measured from one side only, every `y` is 0. It is asked of the supervisor's string when it has a login, and may be an error. Positions that the lights or their app only made up are no answer: then it is null. The core fits the shape into the room of the string (`server/trees/map-from-lights.js`) if its owner wants that.
- `help` is optional: the steps that make these lights ready to be found, a list for each language. The setup page shows them under the driver's name, in the page's language or else in English. The page itself knows no kind of lights.
- `settings` lists everything `open` takes: the setup keeps nothing else. How a setting is described is below.
- `detail` with `ok: true` says why lights that answer are dark or faint all the same. The page has texts for `taken over` (their owner shows something else on them), `switched off` and `turned down`, both in their own app. The core itself says `not shown` when `start()` was called three times and `ready` is still false.
- `silent: true` at the driver: these lights never answer. The setup does not wait for them, and says so beside each. `discover` returns `[]`.
- `expert: true`: one has to know something of the protocol to set them up. The page lists them last.
- `available()` is optional, for lights that not every computer can have. It resolves to `true`, to `false` (the setup does not mention them), or to what is missing, as a text for each language, `{ en, de, hu }`: the setup says it instead of its questions.
- `occupies(entry)` is optional, for controllers that carry several strings: a list of texts, one for each part that a string uses up. The setup refuses two strings that have one in common, also on different trees. If the files say so all the same, the later one is not played (`player/supervisor/overlaps.js`).
- An entry with `raw: true` in `strings.json` gets its frames without `correct`, for measuring the LEDs with the levels pattern.

The core keeps the pace, fades, brightness, retries and logging. The brightness (`shared/dimmer.js`) is applied before `correct`, so an LED keeps its colour; measuring patterns and strings with `raw` get their frames undimmed. A driver only speaks the language of its lights.

## A setting

`{ key, label }` is enough. The rest makes it easier to fill in:

| Field | Meaning |
|---|---|
| `required` | it cannot be left empty |
| `from`, `to` | it is a whole number in this range |
| `choices` | it is one of these |
| `preset` | what it is if nothing is said. Shown in the empty field, and saved |
| `note` | a sentence below the field: where to find it, or when to change it |
| `rare` | nearly nobody needs it: it is under *More settings* |

`label`, `note` and the driver's `name` are a text, or one for each language: `{ en: 'First channel', de: 'Erster Kanal', hu: 'Első csatorna' }`. English has to be there. For `address` and `leds` the page has words of its own.

What several drivers need is in `player/drivers/lib/`: checking an entry against this table (`settings.js`), the order of colours, a question by HTTP (`http.js`), DDP, DMX universes, mDNS, and sockets. Files there are no drivers.

`TREE_EVERYBODY` is a list of addresses. If it is set, drivers that call to the whole network ask only these: for networks where such a call does not get through, and for the tests. A driver that calls to everybody has to respect it, and lets its ports be set from outside, too.
