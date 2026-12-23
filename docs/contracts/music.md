# Lights that follow music

The page listens to the microphone of the device it is open on, draws the pictures itself, and sends them to the real tree. The effects that follow music are no shows: a show is a function of time and looks the same everywhere, and what one microphone hears is known only there. So they are not in the catalogue, and no group, favourite or timetable knows of them.

```
microphone -> ear.js -> hearing.js -> effect -> screen
                                             -> quick-feed.js -> server/live.js -> player/received.js -> lights
```

| Where | What |
|---|---|
| `web/music/hearing.js`, `beats.js`, `spectrum.js`, `restlessness.js` | the ear: samples go in, a *sound* comes out. No microphone and no clock, so the tests hear made-up songs (`tools/lib/made-up-song.js`) |
| `web/music/index.js`, `effects/` | the effects, and `drawMusic(effect, time, sound)`: a picture of the tree in use |
| `web/music/calming.js` | makes any pictures so soft that they do not flash |
| `web/app/panels/music/` | the place on the page: `session.js` from start to stop, `tree-side.js` its real tree, `band.js` what plays, `microphone.js` and `ear.js` the sound, `quick-feed.js` the way to the real tree |

## The sound of a moment

`openHearing({ rate })` takes samples with `hear(samples)`, any number at a time; time is counted in samples. `now()` is what an effect gets:

| | |
|---|---|
| `level`, `bass`, `middle`, `treble` | how loud it is, all of it and the three parts, 0 to 1 in the measure of this room: a scale that follows the loudest and the quietest of the last seconds. A sound that never changes, such as a fan, is taken for silence after some seconds; so is one that is only restless, as a cooker hood or rain are: from moment to moment noise differs much more than music, and only what stands out of that counts. They rise at once and sink softly |
| `swell` | the same as `level`, but slow: it goes with the song and not with the beat. For backgrounds, which must not pump |
| `flow` | seconds that count only as much as it is loud. What moves by it runs with loud music and stands still in silence |
| `beats` | those of the last eight seconds, the oldest first: `{ number, age, strength, high }`. `number` counts on for ever, `strength` is 0 to 1 beside the others of the last seconds, `high` is 0 for a deep drum and 1 for a rattle. A beat is told at once; in the next hundredths of a second it may still turn out stronger |
| `ago(seconds)` | `{ level, bass, middle, treble, swell, flow }` of so long ago, up to five seconds |

`quiet_s` says for how long there has been no music: neither loud enough for a song nor five beats in ten seconds. `setSensitivity(-1 to 1)` moves what counts as silence by 20 dB to each side.

## An effect

```js
export default { id, defaults, colors(time, settings, sound) };
```

As an ordinary effect, with the sound of the moment besides ([effects.md](effects.md#effect)); it uses the same helpers. `time` is the seconds since the listening began. What the music carries along moves by `carriedBy(sound)` (`effects/lib/carried.js`), the flow without its jerks. `equalizer`, `bass_drop`, `disco` and `swinging_planes` are music's versions of `equalizer`, `bass_drop`, `disco` and `planes` of the catalogue; the music's own `planes` is another one, *Sheets of Light*. It keeps nothing: what a beat did a moment ago is worked out from its `age`, and chance comes from its `number`. The texts are in `web/locales/<language>/music.js`, under `effects`. The tests ask of each:

- dark in silence;
- few bright lights, and an average below that of a lamp;
- below the rule of `web/shared/flashing.js` at 130 and at 174 beats a minute, although flashing may be allowed: hits are local, and they fade slowly.

`npm run check -- music-NAME` and `npm run sheet -- music-NAME` show one with a made-up song.

## On the page

- The microphone is asked for when somebody presses start, without the echo, noise and gain corrections of the browser, which take music for noise. It is let go when the music ends, the place is left, the page is closed, or another language opens the panel anew (there it goes on by itself); also while the sound is still starting, which may take ten seconds at most. After three minutes without music all of it ends: otherwise the tree would stay dark for as long as the page is open. Nothing of the sound leaves the page, and nothing is kept.
- A browser gives the microphone only to a page from https or localhost. Otherwise the place says why, and what works instead.
- The sound is the clock: each hundredth of a second of it may lead to a picture. The screen gets 30 a second, the real tree as many as its lights show (`fps` in the state), both one at once when there is a beat.
- If nothing may flash, all pictures go through `calming.js`: those of the screen in the page, those of the tree in the server. Nobody can measure beforehand what will be played.
- It borrows the screen (`borrow`, [page.md](page.md)) and follows the switch between the real tree and the screen. If another page has the real tree, it goes on on the screen and says so. When the real tree ends it, by a choice, the lights or anything else in [code.md](code.md#pictures-that-follow-music), all of it ends, and the page says why.
