# Lights that follow music

Either the page listens to the microphone of the device it is open on, draws the pictures itself, and sends them to the real tree; or a small device in the home listens and says what it hears, and the server draws. The effects that follow music are no shows: a show is a function of time and looks the same everywhere, and what one microphone hears is known only there. So they are not in the catalogue, and no group, favourite or timetable knows of them.

```
the page:    microphone -> ear.js -> hearing.js -> effect -> screen
                                                     |-> quick-feed.js -> server/live.js -> quick-way.js -> player/received.js
the server:  device -> sound-port.js -> values.js -> effect (music-mode.js) -------------> quick-way.js -> player/received.js
```

| Where | What |
|---|---|
| `effects/engine/hearing/moments.js`, `beats.js`, `restlessness.js` | the ear: how strong each band of pitches is goes in, a *sound* comes out |
| `effects/engine/hearing/strengths.js` | how strong the sound is on a fixed scale, for [the meter](#the-meter) |
| `effects/engine/hearing/pitches.js` | which pitches are really there, for effects that give each a place of its own |
| `effects/engine/hearing/resting.js` | what an effect gets from a microphone device while it is quiet |
| `effects/engine/hearing/hearing.js`, `spectrum.js` | the bands from the samples of a microphone. No microphone and no clock, so the tests hear made-up songs (`tools/lib/made-up-song.js`) |
| `effects/engine/hearing/values.js` | the bands from what a microphone device says |
| `effects/music/playing.js` | one effect blending into another |
| `effects/music/`, its `index.js` | the effects, and `drawMusic(effect, time, sound)`: a picture of the tree in use |
| `effects/engine/hearing/calming.js` | makes any pictures so soft that they do not flash |
| `frontend/panels/music/` | the place on the page: `session.js` from start to stop, `tree-side.js` its real tree, `band.js` what plays, `microphone.js` and `ear.js` the sound, `quick-feed.js` the way to the real tree. `music.js` asks who listens: `here.js` or `device.js` |
| `server/sound-port.js`, `server/music-mode.js` | a [microphone device](#a-separate-microphone-device) |
| `packaging/voice-pe/` | what makes such a device of a Home Assistant Voice PE |

## The sound of a moment

`openHearing({ rate })` takes samples with `hear(samples)`, any number at a time; time is counted in samples. `openValues({ isOurs })` takes the 16 bytes of a device with `hear(bytes, now)`, on the clock of whoever calls. Of both `now()` is what an effect gets:

| | |
|---|---|
| `level`, `bass`, `middle`, `treble` | how loud it is, all of it and the three parts, 0 to 1 in the measure of this room: a scale that follows the loudest and the quietest of the last seconds. A sound that never changes, such as a fan, is taken for silence after some seconds; so is one that is only restless, as a cooker hood or rain are: from moment to moment noise differs much more than music, and only what stands out of that counts. They rise at once and sink softly |
| `bands` | the same for eight bands, from the deepest notes to the highest |
| `pitches` | the same for six places that only the pitches share which are really there, the deepest first. Music from a phone's loudspeaker has no bass, and then the first place is that of the deepest pitch it has. What is there is learnt within some seconds, and the shares glide (`effects/engine/hearing/pitches.js`) |
| `swell` | the same as `level`, but slow: it goes with the song and not with the beat. For backgrounds, which must not pump |
| `flow` | seconds that count only as much as it is loud. What moves by it runs with loud music and stands still in silence |
| `beats` | those of the last eight seconds, the oldest first: `{ number, age, strength, high }`. `number` counts on for ever, `strength` is 0 to 1 beside the others of the last seconds, `high` is 0 for a deep drum and 1 for a rattle. A beat is told at once; in the next hundredths of a second it may still turn out stronger |
| `ago(seconds)` | `{ level, bass, middle, treble, bands, pitches, swell, flow }` of so long ago, up to five seconds |

`quiet_s` says for how long there has been no music: neither loud enough for a song nor five beats in ten seconds. `still_s` says it sooner, and of any sound: for how long nothing has stood out of the quiet. `loudness` is the `swell` of what is really heard. `setSensitivity(-1 to 1)` moves what counts as silence by 20 dB to each side.

## An effect

```js
export default { id, defaults, colors(time, settings, sound) };
```

As an ordinary effect, with the sound of the moment besides ([effects.md](effects.md#effect)); it uses the same helpers. `time` is the seconds since the listening began. What the music carries along moves by `carriedBy(sound)` (`effects/engine/hearing/carried.js`), the flow without its jerks. `equalizer`, `bass_drop`, `disco` and `swinging_planes` are music's versions of `equalizer`, `bass_drop`, `disco` and `planes` of the catalogue; the music's own `planes` is another one, *Sheets of Light*. It keeps nothing: what a beat did a moment ago is worked out from its `age`, and chance comes from its `number`. The texts are in `shared/locales/<language>/music.js`, under `effects`. The tests ask of each:

- dark in silence (from a microphone device it never gets silence, see below);
- few bright lights, and an average below that of a lamp;
- below the rule of `effects/engine/flashing.js` at 130 and at 174 beats a minute, although flashing may be allowed: hits are local, and they fade slowly.

`npm run check -- music-NAME` and `npm run sheet -- music-NAME` show one with a made-up song, `music-NAME@phone` with the same song as the small loudspeaker of a phone plays it, without bass.

## On the page

- The microphone is asked for when somebody presses start, without the echo, noise and gain corrections of the browser, which take music for noise. It is let go when the music ends, the place is left, the page is closed, or another language opens the panel anew (there it goes on by itself); also while the sound is still starting, which may take ten seconds at most. After three minutes without music all of it ends: otherwise the tree would stay dark for as long as the page is open. Nothing of the sound leaves the page, and nothing is kept.
- A browser gives the microphone only to a page from https or localhost. Otherwise the place says why, and what works instead.
- The sound is the clock: each hundredth of a second of it may lead to a picture. The screen gets 30 a second, the real tree as many as its lights show (`fps` in the state), both one at once when there is a beat.
- If there are several microphones, one can be chosen, and that is kept in this browser (`microphone` with its `id` and `label` in `music` of `frontend/data/storage.js`). Browsers tell their names only when the page may listen, and Safari changes the ids, so it is looked for by its name, too. If it is gone, the usual one listens, and the page says so.
- If nothing may flash, all pictures go through `calming.js`: those of the screen in the page, those of the tree in the server. Nobody can measure beforehand what will be played.
- It borrows the screen (`borrow`, [page.md](page.md)) and follows the switch between the real tree and the screen. If another page has the real tree, it goes on on the screen and says so. When the real tree ends it, by a choice, the lights or anything else in [code.md](code.md#pictures-that-follow-music), all of it ends, and the page says why.

## A separate microphone device

A tree can follow a device by itself, with no page open. It is off until somebody switches it on (`POST /api/music`), is kept for each tree, and survives a restart.

**What comes.** UDP at port 11988, sent straight to us or to the group 239.0.0.1: WLED's "UDP Sound Sync", version 2, 44 bytes, little-endian. `struct audioSyncPacket` in [WLED](https://github.com/wled/WLED/blob/main/usermods/audioreactive_v1/audio_reactive.cpp):

| Byte | | |
|---|---|---|
| 0 | `char[6]` | `00002` and a zero |
| 8, 12 | `float` | volume now and smoothed. Read over |
| 16 | `uint8` | a peak. Read over: WLED means by it that much is going on in one band, not that a beat is there |
| 17 | `uint8` | counts the packets, if it is one of ours; WLED leaves it at 0 |
| 18 | `uint8[16]` | how strong 16 bands from 43 to 9259 Hz are |
| 34 | 2 bytes | `MT`: it is one of ours. WLED has nothing there |
| 36, 40 | `float` | the strongest pitch. Read over. In ours the last six digits of its MAC address are there, three characters and a zero in each: `0a1`, 0, `b2c`, 0. A Voice PE has the same six at the end of its name in Home Assistant. The first ones of ours had the pitch there, which is never taken for a name |

- The bytes of WLED are a square root with 6 taken off before, and are turned back (`values.js`); whoever sets another *frequency scale* there is still understood, but less well. Ours are 254 times the root of the amplitude, so what is quiet is finer.
- The port is open only while some tree wants to hear it, or somebody looks at [the meter](#the-meter). Only addresses that exist at home are heard, only packets of just this form, and nothing is answered. Up to eight devices are told apart, by their names or, if they say none, by their addresses; of each 200 packets a second count. A packet that comes twice, by two networks, or was overtaken is left out (ours only, for the count).
- Each tree may have a `device` of its own. Without one it takes whichever there is: for the whole home the first that speaks, until it is silent for 3 s. If the chosen one is silent, no other takes its place, and the page says so. The choice is kept by the name, for addresses change. For the page, those that were heard in the last ten minutes are in `devices`; from one to another the pictures blend for a second.
- `SOUND_AT=127.0.0.1:PORT` hears only this computer, at that port: for tests and trials. `node tests/help/pretended-device.js PORT` is a device; with `ours 120 1b2c3d 127.0.0.9` after that it is a second one.

**When it is seen** (`server/music-mode.js`). As long as it is switched on and the device speaks, the tree shows the effect for music, whatever is to be heard. Music and speech are not told apart: that was tried, and it lost the music again and again. In silence the ear makes up something soft (`resting.js`), so the effect goes on calmly and the next sound takes its place within a moment. If the device has not spoken for 3 s, the show comes back. The show, the timetable and the brightness go on below.

- **Who wins:** whoever chooses a show, a group or the timetable switches the mode off, and the state says so (`ended`). Lights that are off, a pattern that measures the tree, code on trial, a page that sends pictures and another light program only interrupt it. The last two go to the players the same way, so theirs simply take the place of ours. The music never cuts into a fade: it waits until nothing is left of what was there before, and 5 s more if a picture would have flashed.
- **How:** the server draws the whole tree, as many pictures a second as the lights get, and one at once at a beat. They go on as the quick ones of a page do (`server/quick-way.js`): shown at once, soft where nothing may flash, and looked at.
- **What it costs**, in milliseconds of one processor in every second, listening and drawing, on average of all effects, on a PC of 2014 with 3.3 GHz: 400 LEDs 8 at 20 pictures a second and 12 at 30, 1000 LEDs 16 and 24. About twice as much where nothing may flash. A small computer such as a Raspberry Pi may need several times that.
- **On the page** the 3D tree shows the same pictures ([http.md](http.md#what-comes-by-itself)).
- **How soon:** measured by `tests/sound-device.real.js` from the packet to that for the lights, on one PC with pretended lights: half of the beats within about 25 ms and 90% within 35 to 50; if one packet in twenty is lost and one in ten 30 to 80 ms late, half within about 45. A device adds 20 to 30 ms until it has heard enough of a beat, and the Wi-Fi what it needs.

### The meter

Eight bars, from deep to high, show what a microphone gives, so that one can tell a microphone that does not work from an effect that does. It is the raw strength on a fixed scale in dB (`effects/engine/hearing/strengths.js`): not measured by what is usual in the room, not changed by the sensitivity, and nothing of what the ear makes up in silence. The page works it out: for its own microphone from the samples, for a device from its bytes.

- Three states (`panels/music/bars.js`): nothing has arrived for a second, flat and grey; it arrives and is quiet, low and still to be seen; it hears something, which is what the ear counts with this sensitivity. While the page has no connection for it, it says that it waits. They also stand there as words, without a role, so a screen reader does not say every change.
- A mark on each bar is where the ear begins to count (`quiet_db` in `moments.js`), and the sensitivity moves it. WLED sends only the upper third of the scale and has a measure for each band; that part is taken for the whole. It has no marks, because the ear goes rather by its bands together; whether it hears something is worked out from those.
- In the panel there is one for each device that speaks, also before the tree follows any: so one finds out which is which. On the picture there is a tiny one while the lights follow a microphone. Of what another phone or another light program hears nothing is known, so there is none.
- With less motion the bars follow slowly.

**The addition to the Voice PE** (`packaging/voice-pe/`) is a remote ESPHome package that fetches a component from this repository, so nobody needs files beside it. `packaging/voice-pe/voice-pe-music.yaml` puts it together, `packaging/voice-pe/esphome/tree_music/` is the component: `tree_music.cpp` copies the samples in the microphone's own task and works them out in `loop()`, and `bands.h` is the arithmetic, plain C++ that `tests/device-arithmetic.real.js` compiles with whatever compiler is there and holds against the pretended device. It listens only while the microphone runs anyway, and while its switch is off nothing is worked out and nothing is sent. The samples are still converted for it, though, and once it has been on, 8 KB stay taken.

- Its 18 KB of memory are taken only when it is switched on and the network is there, from PSRAM if there is any. A restored switch would otherwise do that in the middle of the start, and a lack of memory would come back with every start. If there is not enough, the log says so and the switch goes back to off.
- The official firmware comes in two variants, for 16 and for 8 MB of flash, and the wrong one would most likely not start. So its line is written by the ESPHome Builder and never given by us. The one for 8 MB brings the factory parts along: Bluetooth for the first setup, which is switched off five seconds after the Wi-Fi is there and may come back when that is lost, and the updates of the maker. Nothing of ours has a name or a port of either.
- `tree_music_source` may be a folder instead of the repository, for trials; `packaging/voice-pe/voice-pe-music.yaml` says how. Compiled with ESPHome 2026.12 on Windows, and run on one Voice PE with 8 MB.
