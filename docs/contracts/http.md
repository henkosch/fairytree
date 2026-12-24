# What the server answers

The requests and the state. The phone scan has [a page of its own](scan.md).

Bodies and answers are JSON (a body needs `Content-Type: application/json` and at most 100 kB, a file with settings 10 MB); a refused request answers with a 4xx status and `{ error }`. 507 `not saved`: what somebody set could not be kept, because the disk is full or another program holds the file; then everything is as before, but for a darker brightness and "never flash", which hold until the next start; the state says that the brightness is not saved ([data.md](data.md#what-cannot-be-saved)). 409 `changed meanwhile`: all settings were restored from a file while the request was under way, so what it changed is gone. In the code a handler returns the answer or throws `Refused(status, error, more)` (`server/http.js`). Who may ask at all: [security.md](../security.md). With a password set, whoever has not signed in gets 401, and the sign-in page instead of the page.

| Request | Body | Answer |
|---|---|---|
| `GET /api/state` | | the state, below |
| `GET /api/health` | | `{ ok: true }`, or 503 and `{ ok: false }` if the settings cannot be read. It needs no password and says nothing else: for Docker, which asks whether the program is well. As an app of Home Assistant that is not opened to the home network this is all that anybody on the same computer gets; everything else is 403 there, and comes only by way of Home Assistant |
| `GET /api/layout` | | the layout the tree is played on: the stored one with a place for every string, or one made for the strings there are. `null`: the living-room tree |
| `POST /api/show` | `{ id, params, go_on }` | the state. With `go_on` a group that takes turns goes on after a full turn, also one of the timetable, which otherwise waits for its next slot when somebody chooses. `params` holds only what differs from the effect's own, and may be left out. What the effect does not have is left out, and numbers are kept within their range. The same `id` again changes the parameters where the effect is now, without starting it over: that is tuning. `{ id: null }` turns the lights off. An unknown `id` is refused with 400, and with 403 and `flashing` what flashes when that is not wanted |
| `POST /api/lights` | `{ on, brightness, flashing, fps }`, any of them | the state. `on` brings back what was on. `brightness` is a whole number from 5 to 100. `flashing: false`: nothing that flashes is played, whoever asks. `fps`: 10, 15, 20, 25 or 30, the most pictures a second that any string of the home gets |
| `POST /api/favourite` | `{ id, on, group }` | the state. Puts a show into a group or takes it out; without `group`: the favourites |
| `POST /api/rotate` | `{ on, group }` | the state. On: every 2-3 minutes another show of the group, never one of the last few |
| `POST /api/next` | | the state. The next one of the group that takes turns, at once and with a full turn; if none does, nothing happens |
| `POST /api/group` | `{ id, name, shows }` | the state, and `saved`: its id. Without `id` a new group; otherwise what is given is changed |
| `POST /api/profile` | `{ id, name, effect, params }` | the state, and `saved`: its id. Without `id` a new profile; otherwise what is given is changed. `params` counts from the effect's own settings. If the tree shows just this, it goes on as the profile |
| `POST /api/recipe` | `{ id, name, mood, layers }` | the state, and `saved`: its id. Without the `id` of an own recipe it is a new one. If the tree shows just these layers, it goes on as the recipe. 400 if `checkRecipe` refuses it |
| `POST /api/remove` | `{ id }` | the state. Removes a profile or recipe, also from all groups, or a group. A removed profile that plays goes on as its effect with the same settings, a recipe as `r-new` |
| `POST /api/timetable` | `{ on, slots, slot, remove, was, follow, copy }`, any of them | the state. `copy`: the slots of the tree with that id. `slot` adds one, or changes the one with its `id`; `remove` is the `id` of one to take away. Two people may be at the same one: `was` is the slot as it was when it was opened, and if it is another one by now, or gone, the answer is 409 `changed meanwhile`, with `now`, what it is, or null. If it is already as asked for, all is well; without `was` nobody compares. `slots` replaces them all, so it is only for the first ones. The slot of this moment starts at once if it is another one now. `follow: true`: back to the timetable |
| `POST /api/clip?id=...` | the recorded video, webm or mp4, at most 50 MB; what comes after 20 s is left out | `{ ok: true }`; 415 if it is neither, 501 without ffmpeg. The clip of a profile goes when the profile gets other settings. The clip of a profile or recipe is at `own-clips/ID.mp4` and `own-clips/ID.jpg`, relative to the page. Clips of the built-in effects go to `web/clips`, and only if the server was started with `--film` (`npm run clips`) |
| `POST /api/tree` | `{ id, name, sample }` | the state, and `saved`: its id. Without `id` a new tree, otherwise another name. `sample` (the shape of `web/shared/tree-choice.js`): it begins as a copy of that sample tree; 409 if there are strings on it, or if it was measured. 409 also if there are ten trees |
| `POST /api/look` | `{ fir, baubles, table, height, width }`, any of them | the state. How the tree looks in everybody's picture (`web/trees/look.js`). Numbers are kept within their range, the rest is left out; 400 if nothing is left |
| `POST /api/tree/remove` | `{ id }` | the state of the first tree. The lights get their own mode back; the folder stays. The first tree cannot be removed |
| `POST /api/password` | `{ password }`, or `null` for none | the state. Signs out everybody but who asked |
| `POST /api/sign-out` | | `{ ok: true }` |
| `GET /api/setup` | | `{ revision, strings, drivers, wound, measured, unmeasured }`: the entries of `strings.json` (empty before the first setup), the drivers that can be used here, with their `settings`, `help`, `silent`, `expert`, and `missing` if something is ([driver.md](driver.md)), the answers about the winding or `null`, whether the layout was measured, and which strings (from 0) were not |
| `POST /api/setup` | `{ revision, strings, wound, anew }` | the same. Puts the strings on the tree at once. With `wound` the layout is made anew from it, without it every string keeps its points. `{ error: 'string', string, key, reason }`: string number `string` (from 0) cannot be used, because of its setting `key`, or `twice`, or `overlaps` (another string writes to the same part of the controller: one of the list, or with `tree` one on that tree), or `elsewhere`: it is on `tree`, and `move: true` in the entry takes it from there. 409 with `now`: the strings or the layout have changed since that `revision`; `now` is what there is. A measured layout is only replaced with `anew: true`, otherwise 409 `measured` |
| `GET /api/setup/maps` | | `{ known, flat }`: the numbers of the strings (from 0) whose lights know themselves where their LEDs are, and of those that were only measured from one side, which does not help. The lights are asked, so it may take some seconds |
| `POST /api/setup/maps` | `{ revision, anew }` | as `GET /api/setup`. The strings that are `known` are from now on where their lights say; the others stay where they are. 409 `measured`: that would replace positions somebody measured, so it takes `anew: true`; 409 `no map`; 409 with `now`, as above |
| `POST /api/setup/search` | `{}` or `{ address }` | `{ found: [{ driver, id, name, address, leds }], port_taken }`, with other settings that the lights told (a `universe`), and with `tree` if another tree has it. `port_taken`: another program on this computer gets the answers |
| `POST /api/setup/blink` | an entry | `{ ok: true }`. It blinks for four seconds, also if it is not saved yet. 409: it does not answer |
| `/api/scan/...` | | the phone scan: [scan.md](scan.md) |
| `POST /api/live/begin` | `{}` or `{ quick: true }`: pictures that follow music, each shown at once ([code.md](code.md#pictures-that-follow-music)) | `{ token, leds, lead_s }`: this page may send pictures now. `leds`: how many each string has in the layout; `lead_s`: how long before its time a picture should come, 0 for quick ones. If the one before is still fading out, the answer waits for that. 409: `busy` (another page), `measuring`, `no players` |
| `POST /api/live/pictures?from=N` | `application/octet-stream`, with the token in the header `Live-Token`: at most 30 pictures, 450 kB; r, g, b of every LED, string after string | `{ due }`: the number of the picture that is due now, with a fraction, below 0 before the first. `from` is the number of the first picture sent, 0 at the beginning; what came before is left out. Quick ones come one at a time, with `&made=MS`, when it was made in milliseconds on any clock of the page; their number is always `due`. 429: more than 3 s too early. 403 `flashing`. 410 `over`, with `why`: `chosen`, `lights`, `measuring`, `setup`, `flashing`, `silent`, `stopped`, `long`, or `unknown` |
| `POST /api/live/stop` | `{ token }` | `{ ok: true }` |
| `GET /api/pictures?fps=30` | | [the pictures on the tree](#the-pictures-on-the-tree) while they cover the show, piece by piece without an end. `fps`: so many a second at most, 1 to 30. 429: 16 pages are watching already. With `one` instead of `fps`: only the newest message, as a whole answer |
| `GET /api/mqtt` | | the connection to Home Assistant: `{ on, automatic, can_be_automatic, address, port, tls, name, language, has_password, connected, why, topics }`. `automatic`: Home Assistant itself says where its broker is and lets us in, and nothing of the address up to the password is used; it can be so only if the program runs as an app of it. The password itself is never told. `why` there is no connection, null if there is one or nobody knows yet: `no_such_name`, `nobody`, `no_broker`, `strange`, `password`, `busy`, `refused`, `certificate`, `no_encryption`, `nowhere` (Home Assistant knows of no broker), `lost`, `short` (it ends at once, again and again); `deaf` with `connected`: the broker does not let us read. `topics`: what all topics of this home begin with, see [mqtt.md](mqtt.md) |
| `POST /api/mqtt` | `{ on, automatic, address, port, tls, name, password, language }`, any of them | the same, before the connection is there. `password: null` takes it away. 400 with the name of the setting that cannot be that, or `password again`: with another `address`, `port` or `tls` the password has to be given again. 409 if the lights are not played from here |
| `POST /api/received` | `{ on, port, resume }`, any of them | the state. Whether other light programs may play on this tree, and at which port (1024 to 65535) it hears them. `resume`: the one that sends plays again, although somebody chose a show |
| `POST /api/music` | `{ on, effect, sensitivity, device }`, any of them | the state. Whether the tree follows a microphone device in the home ([music.md](music.md#a-separate-microphone-device)). `effect` is one of those that follow music, `sensitivity` -1 to 1, `device` the name or address of the one it follows, or `null` for whichever there is |
| `GET /api/settings-backup` | | everything that is set, as [one file](settings-file.md). 409 `cannot be saved`, with `part` and `reason`: such a file could not be restored |
| `POST /api/settings-backup/check` | the file | `{ saved, version, trees, strings, leds, slots, groups, profiles, recipes, effects }`: when and by which version it was saved, and how many of each are in it, and `no_way_back`: null, or why the present settings could not be restored afterwards, `{ part, reason, tree, name }`. Nothing is changed. 400 `not ours`; 400 `newer`, with the `version` that wrote it; 400 `part`: this `part` of it cannot be that, `reason` says why in English, and `tree` and `name` which tree it is about |
| `POST /api/settings-backup/restore` | the file | the same, once all strings play. It takes the place of everything that is set. 409 `measuring`: a pattern that measures a tree is on; 409 `busy`: another one is being restored; 409 if the lights are not played from here |
| `GET /api/settings-backup/before` | | the same about what was set before the last time; null if there is nothing, or if it could not be restored |
| `POST /api/settings-backup/undo` | `{}` | the same. Goes back to that. 409 `nothing to undo` |
| `GET /api/log` | | the recent log as plain text, for a bug report: no addresses, no device ids. They are taken out when a line is written (`common/log.js`), so the console, a log file and the log in Home Assistant hold none either |

```js
{
  version: '1.0.0',
  page: '3f2a9c01b7',            // another one when the files of the page have changed: an open page loads itself anew then
  set_up: true,                  // false: no lights yet, it plays on simulated strings
  measured: true,                // somebody measured where its LEDs are; such a map is never given up for a sample
  look: { fir: 'spruce', baubles: true, table: false, height: 1.5, width: 0.46 },      // how the tree looks, as far as somebody said; null: nobody did
  drawn: '3f2a9c01',             // another one whenever the layout is another one, so the page asks for it
  show: { id: 'candles', params: {}, since: '2026-12-22T17:00:00.000Z', fade_s: 1 },   // as it is seen: if nothing may flash, what is not checked yet has its effect's own settings, or something else is in its place (player.md). id null: lights off. fade_s: how long it blended in
  shown_s: 754.2,                // for how long it has been on: the clocks of two devices rarely agree
  live: false,                   // true: a page sends pictures of code on trial, or to music, and that covers the show
  music: false,                  // true: they follow music
  received: {                    // pictures of other light programs, see player.md
    on: false, port: 4048,       // whether they may play on this tree, and where it hears them
    leds: 400,                   // so many LEDs the other program has to have
    trouble: null,               // 'port taken', 'flood' (far too much came: a pause of some seconds) or 'failed'
    from: null,                  // the address of the one that sends just now
    sent: null,                  // { first: 0, leds: 400 }: its first LED, and how many there are up to its last
    shown: false,                // its pictures cover the show
    why: null,                   // why not, although it sends: 'chosen', 'flashing', 'lights' (off), 'code', 'measuring'
  },
  music_device: {                // the tree follows a microphone device, see music.md
    on: false, effect: 'ripples', sensitivity: 0,
    device: null,                // the one it follows, by its id; null: whichever there is
    devices: [                   // those that were heard in the last ten minutes, while some tree listens
      { id: '0a1b2c', name: '0a1b2c', ours: true, address: '192.0.2.5', speaks: true },     // speaks: just now
      { id: '192.0.2.6', name: null, ours: false, address: '192.0.2.6', speaks: false },    // WLED says no name
    ],
    trouble: null,               // 'port taken', 'flood' or 'failed', as above
    from: null,                  // the address of the device that can be heard just now
    hears: false,                // it hears something, music or not
    shown: false,                // the effect for music covers the show: as long as the device speaks and nothing else has the lights
    why: null,                   // why it may not, although a device is there: 'lights' (off), 'measuring', 'code', 'page' (one that sends pictures to music), 'program'
    ended: null,                 // 'chosen': somebody chose an effect, and that switched it off
  },
  brightness: 100, flashing: true,
  unsaved: [],                   // what holds just now but could not be saved, and is tried again: 'brightness', 'show' (what is on, and its settings)
  fps: 30,                       // the most pictures a second for the lights; what a string gets just now is in `strings`
  marks: [],                     // effects that flash on this tree only
  favourites: ['candles', 'aurora'],     // the shows of the first group
  groups: [{ id: 'favourites', name: '', shows: ['candles', 'aurora'] }],   // no name: one of ours, the page has a text for it
  profiles: [{ id: 'p-1', name: 'Blue candles', effect: 'candles', params: {}, flashes: false }],
  effects: [{ id: 'own-snow', file: 'snow.js', version: '3f2a…', mood: 'calm', defaults: { pace: 2 }, titles: { en: 'Snow' }, stories: {}, flashes: false }],
  broken: [{ file: 'rain.js', line: 12, message: 'drop is not defined' }],     // files in data/effects that cannot be used
  recipes: [{ id: 'r-1', name: 'My lake', mood: 'calm', layers: [{ block: 'rings', size: 1.5 }], flashes: false }],
  rotate: true, group: 'favourites',     // whether a group takes turns now, and which
  next_s: 95,                    // seconds until the next one, or until the timetable's next slot; null when nothing takes turns, or there is no other in the group. The page's connection counts it down between two answers
  by_timetable: false,           // whether the timetable lets them take turns, and not somebody by hand
  stopped: null,                 // the show that was taken off because it flashes, for two minutes, until somebody chooses another, or until flashing is allowed again
  timetable: {                   // null in the browser form
    on: true,
    no_time: false,              // the clock is not to be believed yet: the timetable waits
    slots: [{
      id: 's-1', days: [1, 2, 3, 4, 5, 6, 7], start: '22:00',    // Monday is 1; local time of the server
      play: { group: 'g-night' },        // or { show: 'candles' }, or null: lights off
      every_min: 30,             // how often the group changes; 0: one of it, all the time
      brightness: 40,
    }],
    now: 's-1',                  // the slot of this moment, null if there is none
    by_hand: false,              // somebody chose something else since it started
    next: { id: 's-1', start: '22:00', day: 3, in_s: 5400 },
  },
  password: false,               // whether one is set
  home_assistant: null,          // as an app of Home Assistant: 'only' (the page opens nowhere else, so a password is of no use) or 'open' (at port 8765, too)
  tree: '1', trees: [{ id: '1', name: '', strings: 2, leds: 400, real: true, timetable: false }],      // only with several: which one this is about, and all of them. real: it has lights
  clips: { 'p-abc': 1766422800000 },   // own shows with a video of their own, and when it was made
  players: true,                 // false: this server only shows pages (--no-players), and strings is empty
  strings: [{
    name: 'Lower string',        // '' if it has none; then it is called by its number
    driver: 'simulated',
    leds: 200, points: 200,      // LEDs on the string, and in the layout: if they differ, what fits is played
    ok: true, detail: '',        // ok null: not asked yet. detail: why not, one of the words below
    playing: true, fps: 30,      // it answers and gets frames; frames a second just now, about 2 while the lights are off
    late: 0,                     // frames left out because they would have been late, also by a freeze of the computer
    unsure: true,                // only with lights that never answer: nobody can tell whether they shine
    lost: 0, seen_s: 2,          // questions without an answer, and seconds since the last answer (null: never)
  }],
}
```

`detail` is `no answer`, `port taken` (another program on this computer is using these lights), `another string` (something else answers at its address), `settings` (the driver cannot use what is in `strings.json`), `overlaps` (`strings.json` has another string before it, on this tree or on one before it, that writes to the same part of the controller, so nobody plays on this one until that is put right; the setup would have refused it), or a driver's own words. With `ok: true` it says why lights that answer are dark or faint: `taken over`, `switched off`, `turned down` (all three in their own app), or `not shown` (they were told several times to show our pictures, and do not). `no player` comes with `ok: true`: the lights answer, but the process that plays on them stops again and again; the log says why.

## The pictures on the tree

Pictures that follow a microphone, and those of another light program, can be drawn by nobody else. So that the page can show them, too, it gets them from the server: `server/picture-stream.js` sends what the players of the tree get, and `web/app/data/picture-stream.js` reads it. The pictures themselves are sent and not the values of the sound: a page that comes later would need everything the ear has learnt so far, where nothing may flash the server has softened them, and only so the same way serves other light programs.

- **A message** (`web/shared/picture-messages.js`), little-endian: `uint32` what it is, `uint32` how many bytes come after the first 16, `float64` when it was made, in seconds on the server's clock, and then what belongs to it. 0: nothing new, but the way is open; one comes at the beginning and after every four seconds. 1: a picture, r, g, b of every LED, string after string. 2: the end, `float32` how long the last picture stands still and how long it fades; also at the beginning if nothing covers the show, for the end may have got lost with a connection. 3, only with `one`: nothing covers the show.
- **When:** the page asks only while something covers the show or a microphone device may do so, the picture shows the real tree, and somebody can see it: not in another tab, scrolled away, paused or while a tool has the screen (`web/app/shell/tree-pictures.js`). Without a page nothing is made and nothing is sent.
- **On a slow way** a message waits until the one before is with the network, and only the newest waits. What piles up behind that, the page notices by the time in the messages: if they are more than 0.7 s later than the quickest for 1.5 s, it begins anew with 15, 8 and at last 4 pictures a second, and after a good minute with more again.
- **Through proxies:** the bytes are an `application/octet-stream` without a length. Home Assistant hands the pieces of such an answer on as they come, in its [core](https://github.com/home-assistant/core/blob/dev/homeassistant/components/hassio/ingress.py) and in its [supervisor](https://github.com/home-assistant/supervisor/blob/main/supervisor/api/ingress.py), and makes only texts smaller, which would hold them back. Its cloud passes the whole connection on. If nothing has come after four seconds, something on the way waits for the end of the answer: then the page asks for `one` after the other.
- It is behind the sign-in like everything else. A new password ends all of these answers.
- **What it costs:** 400 LEDs at 30 pictures a second are 36 kB a second for each page. The work of the server for them is less than 1 ms in every second for three pages, and the lights get their pictures as evenly as without a page. `tests/tree-pictures.real.js` measures how much later than the lights the page shows the same: on one PC less than 20 ms.
