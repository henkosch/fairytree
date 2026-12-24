# Effects that move to sound

An effect with `sound: true` is one like all others ([effects.md](effects.md#effect)): it is in the catalogue, with a clip, in groups and the timetable, tuned and saved. Besides the time and its settings it gets the sound of the moment, `colors(time, settings, sound)`. That is what a microphone hears, or while none listens a made-up rhythm.

```
microphone of a page:    ear.js -> page-ear.js --+-> the screen
                                                 +-> POST api/sound ------+
                                                                          +-> tree-sound.js --+-> setSound -> the process of each string
microphone device:       microphone-devices.js -> device-ear.js ----------+                   +-> api/stream -> the 3D tree of the pages

none of them:            rhythm.js, in every process and every page by itself
```

Only values go over all these ways: how loud it is, and the beats. Whoever shows the effect draws it.

| Where | What |
|---|---|
| `effects/engine/hearing/sound.js` | **what an effect gets**, and what a piece of sound is |
| `effects/engine/hearing/rhythm.js` | the made-up rhythm |
| `effects/engine/hearing/heard.js` | the pieces of the last seconds, and how much of the microphone there is in a moment |
| `effects/engine/hearing/to-sound.js` | draws an effect to the one or the other, and from one to the other |
| `effects/engine/hearing/on-demand.js` | the same for an effect in a sandbox |
| `effects/engine/hearing/calming.js` | makes any pictures so soft that they do not flash |
| `effects/engine/hearing/continuous-sound.js` | makes one line of the pieces of several listeners |
| `effects/engine/hearing/sound-features.js`, `beats.js` | what both ears have in common: how strong each band of pitches is goes in, pieces of sound come out |
| `effects/engine/hearing/scale.js`, `restlessness.js` | [the measure of the room](#the-measure-of-the-room), which the ear learns |
| `effects/engine/hearing/pitches.js` | which pitches are really there, for effects that give each a place of its own |
| `effects/engine/hearing/idle-sound.js` | what is made up while a microphone hears nothing |
| `effects/engine/hearing/page-ear.js`, `spectrum.js` | the ear of a page: the bands from the samples of a microphone. No microphone and no clock, so the tests hear made-up songs (`tools/lib/made-up-song.js`) |
| `effects/engine/hearing/device-ear.js` | the ear for a microphone device: the bands from what a microphone device says |
| `effects/engine/hearing/meter-scale.js` | how strong the sound is on a fixed scale, for [the meter](#the-meter) |
| `effects/music/` | the effects |
| `server/inputs/microphone-devices.js` | what microphone devices say |
| `server/inputs/tree-sound.js` | whom a tree follows |
| `frontend/shell/sound.js` | what the screen follows |
| `frontend/panels/music/` | the place on the page: `listening.js` from start to stop, `microphone.js` and `ear.js` the sound, `sound-feed.js` the way to the real tree. `music.js` lists the effects and asks who listens: `here.js` or `device.js` |
| `packaging/voice-pe/` | what makes a microphone device of a Home Assistant Voice PE |

## The sound of a moment

All of it is in [the measure of the room](#the-measure-of-the-room): 0 is what is always there, or usually soft in this music, 1 what is usually loud in it.

| | |
|---|---|
| `level`, `bass`, `middle`, `treble` | how loud it is, all of it and the three parts, 0 to 1. They rise at once and sink softly |
| `beat` | 1 at a strong beat, less at a weak one, and dying away until the next |
| `swell` | how far the song stands out of the quiet of the room, and slow: it goes with the song and not with the beat. For backgrounds, which must not pump |
| `beats` | those of the last eight seconds, the oldest first: `{ number, age, strength, high }`. `number` counts on for ever, `strength` is 0 to 1 beside the others of the last seconds, `high` is 0 for a deep drum and 1 for a rattle. A beat is told at once; in the next hundredths of a second it may still turn out stronger. While a microphone has heard none yet the list is empty, which the made-up rhythm never is: whoever tries an effect draws it to that, too (`JUST_BEGUN` in `sound.js`) |
| `pitches` | how loud it is at six places that only the pitches share which are really there, the deepest first. Music from a phone's loudspeaker has no bass, and then the first place is that of the deepest pitch it has. What is there is learnt within some seconds, and the shares glide |
| `flow` | seconds that count only as much as it is loud. What moves by it runs with loud music and stands still in silence. `carriedBy(sound)` is the same without its jerks |
| `ago(seconds)` | `{ level, bass, middle, treble, swell, pitches, flow }` of so long ago, up to five seconds |

An effect keeps nothing: what a beat did a moment ago is worked out from its `age`, and chance comes from its `number`. So it may be drawn at any pace, and whoever draws it at the same moment draws the same. The tests ask of each of ours:

- few bright lights, and an average below that of a lamp; never dark for long in silence;
- a clear leap at a beat and a glide after it, and nothing that trembles between two beats: what moves all the time goes by `carriedBy(sound)`, and what gets louder and softer by the average of the last third of a second;
- where nothing may flash, below the rule of `effects/engine/flashing.js` as it is seen there, made soft: on our own tree and on one with 50 LEDs, to the whole made-up rhythm and to songs of 130 and 174 beats a minute. Where flashing is allowed that rule does not hold them back. Those that then flash to the rhythm or to one of the songs of the tests, or come near it, carry the mark `flashes: true`, and the card says so.

## The measure of the room

No strength in dB is written down from which on a sound counts: one microphone gives a hundred times as much as another one, and a party a hundred times as much as a song in the background. `openScale` in `scale.js` learns two things from what it hears, for the whole sound, its three parts and each band of pitches by itself.

- **The quiet of the room**, below which nothing counts. It begins with what a silent room usually gives (`room` in `sound-features.js`), for nobody knows whether the first that is heard is a room or a song. It sinks within a tenth of a second to what is quieter, and comes up within some seconds to what goes on steadily: a fan or a cooker hood that is switched on is silence within 10 s. Steady is what goes up and down in four seconds by less than 0.9 dB on average of all pitches, more than its restlessness explains (`openSteadiness` in `restlessness.js`): machines were measured at 0.5 at most, music at 1.3 at the very least and mostly at 3 to 20. To music it never comes up, or after an evening of it the ear would be deaf.
- What counts stands out of the quiet by 5 dB and 1.8 times its own restlessness, that is how much it differs from one moment to the next: noise much, music little. A beat takes 7 dB more.
- **What this music does**: the scale goes from what was softer for a third of the last four seconds (`lately.js`), 0, to what was louder for a twelfth of them, 1. So dense and loud music, which never comes near the quiet of the room, moves the lights through all of their range, too, and some four seconds after it got much louder or softer it does so again. One loudest stroke does not press all others down. A verse 10 dB softer begins softer than the chorus was, and is as lively as that soon after.
- **The top is at least 31 dB above the quiet of the room** (10 with WLED, which knows only the upper part): slippers in a silent room do not make the lights leap, and a song that hardly stands out of the room only stirs them. These numbers were chosen at the real tree.
- Between the ends there are at least 8 dB, and 5 while there are beats, so a chord that is held is loud and does not tremble.
- `level`, `bass`, `middle`, `treble` and `pitches` go by the scale of the music, and `flow` with `level`. **`swell`** tells how far the music stands out of the quiet of the room: backgrounds stay light in loud music.
- **The sensitivity**, -1 to 1, doubles or halves what has to stand out and the least width. At 0 it is right for nearly everybody.
- What gives no sound at all, a microphone that has not begun or lost packets, says nothing of the room, and nothing is learnt from it. What is weaker than a microphone can tell is all the same: 90 dB below as loud as can be at a page, a byte of 3 of our device, whose least steps are 12 dB. WLED leaves out what is below its own bottom.

`tests/ear-learns.test.js` holds it to that: the same song 30 dB weaker, dense and loud music, ten minutes of it, jumps between loud and soft, starting in the middle or in silence, quiet rooms, slippers, machines.

## The made-up rhythm

`madeUpSound(second)` is a function of the time since the effect began and nothing else, so every string and every page has the same, and nothing is sent. A song of 70 seconds at 110 beats a minute, again and again: four phrases, each with drums and bass, soft bells without bass, a snare that drives it on, and a fill that leads to the next one. No two are alike: the drums play for four to thirteen seconds, the bells for two to eight, and the tempo breathes by a few hundredths. High and low strokes take turns, so that effects which send them different ways reach the whole tree. What is struck between two beats is weak: more than two strong strokes in a second would flash. It is worked out once, in about 40 ms.

It is what the clips are filmed to, what `npm run check` and `npm run sheet` use, and what the effect editor and the trial of an own effect hear. How much each flashes to it is measured as with every effect, also on small trees.

## A piece of sound

The ear works in pieces of 10 to 25 ms. Each is plain data: `{ at, level, bass, middle, treble, swell, pitches, flow, beat }`, `at` being when that was, and `beat` the latest one by then, `{ number, at, strength, high }`, or null. These go to the server, to the player (`setSound` in [player-api.md](../architecture/player-api.md)) and to the pages.

- **Everybody puts them together** with `openHeard()`, and asks for the sound of the moment that is drawn. Whoever comes later is told the last ten seconds (`player/supervisor/supervisor.js`).
- **On which clock:** a page has another one than the server. `shared/lateness.js` says how much later all of it is to be shown: over a cloud address one request takes 60 ms and the next 180, and shown like that the lights would stumble. So all of it is shown as late as nearly all of it comes, at most 0.15 s later than the quickest. At home, where they differ by less than 0.025 s, nothing waits. What was overtaken is left out.
- **One line:** when another microphone is followed, its numbers and its `flow` go on where those of the one before were (`continuous-sound.js`). What moves by them would jump. After ten seconds without anybody the next one keeps its own; and a page keeps those of the tree it shows, or it would show other planes and other places than the lights.
- **From the rhythm to the microphone** and back it glides in one second: both are drawn, and the pictures blend. If no piece comes for a quarter of a second it gets quiet, and after a second and a half the rhythm is back. `shareAt(moment)` says it, and all who have the same pieces say the same.
- **In silence** the ear makes up something soft (`idle-sound.js`), so the effect goes on calmly, and the next sound takes its place within a moment. Music and speech are not told apart: that was tried, and it lost the music again and again.
- **If nothing may flash**, whoever draws such an effect, to a microphone or to the rhythm, draws the whole tree and makes it soft with `calming.js`, before it takes what it shows. So none of them is held back or hidden, with the mark or without it, and none has to be checked: for the catalogue `flashes` is false, and `isMarked` says what the card says. `openToSound` does that for the lights and the 3D tree, `panels/code/feed.js` for what somebody tries on the real tree while writing it. The videos on the cards of the marked ones stand still then: they show the effect as it is where it may flash.
- **An own effect** in its sandbox gets the pieces, never sound. Its pictures to a microphone are asked for one at a time, so it follows by a picture or two later than ours.

## Whom a tree follows

`server/inputs/tree-sound.js`, for each tree: the microphone device somebody chose for it, while that speaks; or else a page that listens; or else whichever device there is. Nobody listens while the effect that is on does not move to sound. `microphone` in the state says who it is.

A page sends what it hears some thirty times a second, at once at a beat, with up to five requests on their way (`frontend/panels/music/sound-feed.js`). One page at a time: another one is heard when nothing has come for a second and a half, and is told `other page` until then.

**How soon:** measured by `tests/music.real.js`, from the sound at the page to the packet for the lights, on one PC with pretended lights: half of the beats within about 30 ms and 90% within 40. With a made-up way through the internet, 60 to 180 ms long, on which one request in thirty is lost and one in forty comes half a second late: half within about 180 ms and 90% within 190, and the lights change no more from frame to frame than at home. From the packet of a microphone device (`tests/sound-device.real.js`): half within about 20 ms and 90% within 35; if one packet in twenty is lost and one in ten 30 to 80 ms late, 90% within 45, seldom 100. The microphone, the Wi-Fi and the lights themselves come on top.

## On the page

- The microphone is asked for when somebody presses "Listen", without the echo, noise and gain corrections of the browser, which take music for noise. It listens until somebody stops it or the page is closed, whatever is open and whichever effect is on; a button on the picture shows it. Nothing of the sound leaves the page, and nothing is kept.
- A browser gives the microphone only to a page from https or localhost. Otherwise the place says why, and what works instead.
- If there are several microphones, one can be chosen, and that is kept in this browser (`microphone` with its `id` and `label` in `music` of `frontend/data/storage.js`). Browsers tell their names only when the page may listen, and Safari changes the ids, so it is looked for by its name, too. If it is gone, the usual one listens, and the page says so.
- The real tree is told only while it shows the same as the screen, and that moves to sound.

## A separate microphone device

A tree can follow a device by itself, with no page open. Which one is kept for each tree (`POST /api/microphone`).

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

- The bytes of WLED are a square root with 6 taken off before, and are turned back (`device-ear.js`); whoever sets another *frequency scale* there is still understood, but less well. Ours are 254 times the root of the amplitude, so what is quiet is finer.
- The port is open only while an effect is on somewhere that moves to sound, or somebody looks at [the meter](#the-meter). Only addresses that exist at home are heard, only packets of just this form, and nothing is answered. Up to eight devices are told apart, by their names or, if they say none, by their addresses; of each 200 packets a second count. A packet that comes twice, by two networks, or was overtaken is left out (ours only, for the count).
- Each tree may have a `device` of its own. Without one it takes whichever there is: for the whole home the first that speaks, until it is silent for 3 s. If the chosen one is silent, no other takes its place, and the page says so. The choice is kept by the name, for addresses change. For the page, those that were heard in the last ten minutes are in `devices`.
- `SOUND_AT=127.0.0.1:PORT` hears only this computer, at that port: for tests and trials. `node tests/help/pretended-device.js PORT` is a device; with `ours 120 1b2c3d 127.0.0.9` after that it is a second one.

### The meter

Eight bars, from deep to high, show what a microphone gives, so that one can tell a microphone that does not work from an effect that does. It is the raw strength on a fixed scale in dB (`effects/engine/hearing/meter-scale.js`): not measured by what is usual in the room, not changed by the sensitivity, and nothing of what the ear makes up in silence. The page works it out: for its own microphone from the samples, for a device from its bytes.

- Three states (`panels/music/bars.js`): nothing has arrived for a second, flat and grey; it arrives and is quiet, low and still to be seen; it hears something, which is when the lights follow. That only an ear can say, for it has to learn its room: the page has one for each device (`panels/music/device-sound.js`), which gets the same bytes as the meter and the sensitivity of the tree, and begins to learn when the meter opens. While the page has no connection for it, it says that it waits. They also stand there as words, without a role, so a screen reader does not say every change.
- WLED sends only the upper third of the scale and has a measure for each band; that part is taken for the whole.
- There is no mark from where on the ear counts: it differs from moment to moment, and only the ear of the tree would know it.
- In the panel there is one for each device that speaks, also before the tree follows any: so one finds out which is which. On the picture there is a tiny one while the lights follow a microphone. Of what another phone or another light program hears nothing is known, so there is none.
- With less motion the bars follow slowly.

**The addition to the Voice PE** (`packaging/voice-pe/`) is a remote ESPHome package that fetches a component from this repository, so nobody needs files beside it. `packaging/voice-pe/voice-pe-music.yaml` puts it together, `packaging/voice-pe/esphome/tree_music/` is the component: `tree_music.cpp` copies the samples in the microphone's own task and works them out in `loop()`, and `bands.h` is the arithmetic, plain C++ that `tests/device-arithmetic.real.js` compiles with whatever compiler is there and holds against the pretended device. It listens only while the microphone runs anyway, and while its switch is off nothing is worked out and nothing is sent. The samples are still converted for it, though, and once it has been on, 8 KB stay taken.

- **Two channels, taken in turns.** The chip in front of the ESP32 (XMOS, `voice_kit`) cleans the sound for speech in steps, and gives each of its two channels what comes out of one of them. Channel 1, after the noise suppression, is what the wake word hears: of music next to nothing is left there, and it is never changed. Channel 0, the last step, is the voice assistant's. It is free until that starts: Home Assistant gets nothing from before. So while the switch is on and the assistant is idle, `tree_music.cpp` puts channel 0 to the first step (`NONE`) and listens there. It goes back when a wake word is detected, before the maker's automations run, and whenever the assistant is not idle, whatever started it; the tree gets nothing then. After every change it is read whether the chip has done it, and the way back is tried until it has (`turns.h`, tried by `tests/device-turns.real.js`). All steps in the chip go on working whatever is chosen, so its automatic gain need not learn anew.
- With `wake_word_audio` wanted, Home Assistant checks the wake word itself and gets the second and a half before it, by either channel. Then channel 0 is never free, and the tree has channel 1. The same if there is no `voice_kit`, or it does not do as it is told. The other components are found whatever their ids are.
- The raw sound is a quiet one. By the usual sensitivity of such microphones (94 dB in the room are -26 dB of what fits in) and the gain of 500 with which the chip begins for speech, much of the range is never used at home. Measured on one Voice PE beside a loudspeaker, with music as it plays in the background: with a gain of 4 the loudest was -36 dB, with 16, which is preset, -11 to -14 dB, and nothing was cut off. The log says it every half minute.
- Its 18 KB of memory are taken only when it is switched on and the network is there, from PSRAM if there is any. A restored switch would otherwise do that in the middle of the start, and a lack of memory would come back with every start. If there is not enough, the log says so and the switch goes back to off.
- The official firmware comes in two variants, for 16 and for 8 MB of flash, and the wrong one would most likely not start. So its line is written by the ESPHome Builder and never given by us. The one for 8 MB brings the factory parts along: Bluetooth for the first setup, which is switched off five seconds after the Wi-Fi is there and may come back when that is lost, and the updates of the maker. Nothing of ours has a name or a port of either.
- `tree_music_source` may be a folder instead of the repository, for trials; `packaging/voice-pe/voice-pe-music.yaml` says how. Compiled with ESPHome 2026.12 on Windows, and run on one Voice PE with 8 MB, the turns with channel 0, too: the tree gets the untouched sound there. How the assistant does beside loud music was not looked at yet.
