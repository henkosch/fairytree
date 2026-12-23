# Driver: one kind of lights

How to write one: [drivers.md](../drivers.md). A file in `drivers/` with this default export:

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
| `start()` | get ready to show frames; safe to call again, at any time |
| `paint(frame)` | show a frame: a `Uint8Array` of `r, g, b` for each LED. Does not wait for the lights |
| `stop()` | give the lights back to their own mode |
| `health({ timeout })` | resolves to `{ ok, detail }`; never throws. `session`: see below. `ready: false` with it: the lights answer but do not show the frames, so `start()` is needed. `hold: true`: somebody else is using them, send nothing |
| `close()` | free sockets and timers |
| `adopt(session)` | optional, with `session`: takes over what the supervisor's string got from the lights |
| `correct(frame, dimmed)` | optional: colour correction for this kind of LED; returns a new frame. `dimmed`: the brightness is below 100%, and every colour keeps to its step: what is 1 is meant to be seen |
| `points()` | optional, for lights that know where their LEDs are because somebody measured them with the maker's app: resolves to `[[x, y, z], ...]` in the order of the wire, or null if nobody did. See below |

- `discover` with an `address` asks only there. `leds` is null if the lights do not say.
- Two settings have a meaning for the core: `address`, and `id`. When a string stops answering, it is looked for with `discover` by its `id`, and its new `address` is kept. A string without an `id` gets the one `discover` tells for its address.
- Every string is opened in two processes. The supervisor calls `discover` and `health`; the player calls `paint` and `stop`; both call `start` and `close`. A player that was killed or hangs cannot say goodbye: then the supervisor calls `stop` in its place. The setup page also lets a string blink that nobody plays on yet: then the server's process does everything, in the order `open`, `health`, `start`, `paint`, `stop`, `close`. So a driver may keep something shared for `discover` and `health` (a port only one process can listen on), and never needs to know why.
- Some lights know only the newest login, so two processes would log each other out. Then only `health` logs in, and returns the login as `session` (anything that fits into JSON). The core passes it to the player's string with `adopt(session)`: at its start, and whenever it changed. It is never saved, logged or shown.
- Drivers of your own can stay outside the program, in `drivers/` in the data folder, or in another folder that `TREE_DRIVERS` names.
- `points()` gives a shape, nothing more: `z` goes up; seen from the side it was measured from `x` goes to the right and `y` away. The unit does not matter, and that of `z` may be another one than that of `x` and `y`. If it was measured from one side only, every `y` is 0. It is asked of the supervisor's string when it has a login, and may be an error. Positions that the lights or their app only made up are no answer: then it is null. The core fits the shape into the room of the string (`server/lights-map.js`) if its owner wants that.
- `help` is optional: the steps that make these lights ready to be found, a list for each language. The setup page shows them under the driver's name, in the page's language or else in English. The page itself knows no kind of lights.
- `settings` lists everything `open` takes: the setup keeps nothing else.
- An entry with `raw: true` in `strings.json` gets its frames without `correct`, for measuring the LEDs with the levels pattern.

The core keeps the pace, fades, brightness, retries and logging. The brightness (`web/shared/dimmer.js`) is applied before `correct`, so an LED keeps its colour; measuring patterns and strings with `raw` get their frames undimmed. A driver only speaks the language of its lights.
