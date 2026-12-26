# Light shows

A light show is written to one song: which effect, or which film of your own, is seen from which moment on. What is written is a small text file; the program makes finished pictures of it for the tree one has, and plays them, picture by picture, with the song on any number of devices. For people: [light-shows.md](../light-shows.md).

## The folder of a show

`data/shows/NAME/`. NAME may have spaces and accents, but not begin with a dot, and none of `\\ / : * ? " < > |`; 100 characters at most. The same holds for the song and the films.

| File | What it is |
|---|---|
| `show.json` | the project, as below |
| the song | mp3, m4a, wav, flac or ogg, by the name that stands in the project. Every browser can play an mp3 |
| films | pictures of your own for the LEDs, by the names that stand in the project: [below](#a-film-of-your-own) |
| `finished/tree-ID.pictures` | made by the program: the finished pictures for that tree. It can be deleted at any time |
| `finished/tree-ID.png` | made by the program, too: the whole show as one picture, as the page shows it |

The folder is read anew whenever somebody asks, so nothing has to be started again after a change.

## show.json

```json
{
  "name": { "en": "Two winters", "hu": "Két tél" },
  "music": "song.mp3",
  "seconds": 42.5,
  "opening_s": 1,
  "ending_s": 2,
  "scenes": [
    { "at": 0, "effect": "fairy", "second": 1.5 },
    { "at": 12.4, "melt_s": 0.8, "effect": "aurora", "second": 60, "settings": { "low": [0, 60, 200] } },
    { "at": 25.07, "effect": "bass_drop_music", "sound": "music" },
    { "at": 33, "melt_s": 0.5, "film": "eye.mkv" },
    { "at": 40, "melt_s": 1, "effect": null }
  ]
}
```

| Word | What it says |
|---|---|
| `name` | a text, or one for each language: `en`, `hu`, `de`. Without it the name of the folder |
| `music` | the name of the song's file. Without it, or `null`: a show without music |
| `seconds` | how long the show is, 1 to 1200. A song that is longer is faded out there |
| `opening_s`, `ending_s` | 0 to 30: so long it comes out of the dark at the beginning (0), and goes back into it at the end (1) |
| `scenes` | the scenes in their order, 1 to 500 of them |

And of each scene:

| Word | What it says |
|---|---|
| `at` | the second of the show, and of the song, at which it begins. The first one begins at 0, each later than the one before, and before the end of the show |
| `film` | instead of `effect`: the name of a film beside `show.json`, [as below](#a-film-of-your-own). It has no `settings` and no `sound` |
| `effect` | the id of an effect, a recipe, a profile, or an own effect (`own-NAME`); `null` for the dark. Ours are in [the list of effects](effects-list.md) |
| `melt_s` | 0 to 30, and no longer than the scene itself: so long the scene before melts into this one, from `at` on. 0, if it is left out: a cut |
| `second` | 0 to 86400: which second of the effect is seen at `at`. 0 if it is left out: an effect looks somehow there, but its best moment may be another one. Of a film, too, there up to 1200 |
| `settings` | settings of the effect, as under *Colours and tempo*: numbers, and colours as `[255, 150, 30]`. What is left out is as usual. A number may be from a quarter of the usual value to three times that, and what is below 1 seldom more than 1; what is out of range is put at its end. The names are in [the list of effects](effects-list.md) |
| `sound` | only for effects that move to sound: `"music"`, they hear the song at this very place; `"rhythm"`, the made-up one they have without a microphone; `"silence"`. Without it the song, if there is one |

Seconds may have as many decimals as you like; pictures come 30 times a second, so a scene begins at the nearest one.

**It is read strictly.** A word that nobody knows here is a mistake, and so is an effect that does not exist. The first one is said with its place, for example `scenes[2].at: it has to begin after the one before, which begins at 12.4` (`server/light-shows/project.js`). What is wrong with the file of a film is only known when the pictures are made; that it is missing the list says at once.

## A film of your own

`{ "at": 33, "film": "eye.mkv", "melt_s": 0.5, "second": 0 }` shows pictures that somebody made, by hand or with a program. Such a scene melts like any other, before and after effects, the dark and other films (`server/light-shows/films.js`).

- **It is wrapped round the tree.** The width of the picture goes once round it. Its middle faces the room: the side from which the page looks at the tree, 45 degrees between `x` and `y` in [the layout](layout.md). What is right in the picture is right for whoever stands there, and its left and right edge meet at the back, without a seam. The first row is at the highest LED, the last one at the lowest. From the front one sees the middle half of it at most.
- **64 x 96 pixels and 30 pictures a second** are what to make. Every film is brought to that: a larger one is averaged, whatever its proportions, and of 60 pictures a second every other one is left out. Each LED gets the colour at its place, between the four pixels around it. Hardly any tree has LEDs so close that finer things could be seen: draw large and simple shapes.
- **The numbers of the picture are those of the LED,** as with an effect: `[255, 90, 8]` is the same light in both, black is dark, and nothing is made brighter or darker. At 128 most LEDs give half their light, a screen only about a fifth. So an ordinary video looks paler and brighter on the tree than on a screen. Make the middle tones darker there, for example with `-vf "lutrgb=r=gammaval(2.2):g=gammaval(2.2):b=gammaval(2.2)"` of ffmpeg; pictures made for the tree need nothing.
- **Kinds of files:** mkv, webm, mp4, mov, avi and gif; a png or jpg is a single picture. Best is one without loss, for the others smear the colours of such small pictures, and their black may glow a little: `ffmpeg -framerate 30 -i %04d.png -c:v ffv1 -pix_fmt bgr0 eye.mkv`. Sound in it is ignored, and nothing in it is transparent.
- **Shorter than its scene:** its last picture stays. `second` says where in the film the scene begins; if the film is over before that, it is a mistake.
- **Not more than** 500 MB, 3840 x 2160 pixels, and three minutes of work to read it. `ffmpeg` has to be there for it.

## Writing one, also with an AI

1. Know the song: at which seconds something happens in it. A program that shows its wave says that, and so does ffmpeg.
2. Look for effects in [the list](effects-list.md): it says what one sees and what can be set. `npm run sheet -- NAME` draws one into a picture file, `--from` and `--at` say from which second on. That second is what `second` needs.
3. Write `show.json`.
4. `npm run light-show -- FOLDER` says what is wrong with it, or whether it flashes, and draws the whole show into one picture: the time from left to right, the tree from the bottom to the top, a red mark where a scene begins.
5. Look at it on the tree, with the song. Say what to change, and go on with 3.

Leave the effects room: a scene of less than two or three seconds hardly tells anything, except a cut on a beat.

## The finished pictures

- 30 for each second, r, g, b of every LED, string after string, before a line of JSON: `{ key, flashes_at, leds, count }`. 400 LEDs and three minutes are 6.5 MB; more than 60 MB are refused: that is 20 minutes with 550 LEDs, or 11 with 1000. While they are made the computer needs about four times as much memory, or six times with films.
- The same project gives the same bytes on the same tree, always (`player/drawing/light-show.js`).
- They are made when they are needed for the first time, and once more when anything is another one that can be seen in them: the scenes, the song if an effect hears it, what is in a film (it is read for that once, and again only when its size or its time has changed), an own effect, the layout, the version of the program. `key` says it. Only one show is made at a time; who asks for the same one again waits for the same pictures. One that somebody wants to play goes before one that is only made for the list. If nobody waits for them any more, making them ends.
- The page shows each show as one picture, `GET /api/light-shows/strip`: the time from left to right, the tree from the bottom to the top, in each spot the brightest colour (`server/light-shows/strip.js`; `npm run light-show` draws with it, too). For that the finished pictures are made, so it can be played at once afterwards. It is kept beside them, with their `key` in it as a comment.
- An effect that moves to sound gets the song through the same ear as from a microphone, `effects/engine/hearing/page-ear.js`. For that `ffmpeg` has to be there.
- The whole show is looked at for flashing, films as well, by the rule for everything else. If nothing may flash, one that flashes is not played at all, and one that plays ends when somebody forbids flashing.

## On the tree

`server/light-shows/on-tree.js` hands them to the players as finished pictures ahead of their time ([player.md](player.md#on-the-real-tree)): each string has them a second before they are due, and all show the same one at the same moment, also one that was gone and comes back.

- **It lies over what is on**, as a [moment](player.md#for-a-moment) does, and changes nothing of it: afterwards the same is seen again. Nothing is kept of a light show, so after a restart it is over, too.
- **A group that takes turns stands still below it,** also while the show is paused, and has the rest of its turn afterwards. The timetable goes on: a slot that begins meanwhile is on below, and its brightness holds at once, for the light show, too. If it says lights off, they go off, and the show is over.
- **The state of the tree** has it as `light_show`: `{ id, name, phase, seconds, at_s }`. `at_s` is where it is just now; the page needs that to come back to it with its button "back" ([page.md](page.md#back-and-forward)).
- **Whoever plays it from another place, or lets it stand still,** does so for all trees and all devices: `POST /api/light-shows/play` with another `from_s`, or `pause`. It happens 0.4 s later, so that everybody hears of it in time. The players get the pictures from that moment on anew, and these take the place of the ones they have already; within 0.4 s the old picture melts into the new one, or within 1.5 s if nothing may flash. A tree that has gone on to something else is left alone. If somebody has changed the show or its song meanwhile, or wants it on a tree that does not play it, `play` begins it anew instead. While it is still being made ready, the new place is where it begins. After ten minutes of standing still it is over.
- **Whoever moves through it sees every place at once:** `POST /api/light-shows/still` puts one picture on the lights, and the show stands there, paused.
  - A show that has begun is there within 0.1 s, in two steps; if nothing may flash it melts for 1.5 s all the same, however many places come one after the other. It is not read from the disk for this, so what somebody has changed in it is seen when it is played the next time.
  - One that is not on needs the word `begins` with it, and begins standing: its pictures are made if need be, nobody waits for the devices with the music, and it is not dark before. What was on fades into the picture within a second. Another light show, or code from the editor, has to fade away completely first, which takes one to three seconds. When it is over what was on is seen again, as always.
  - One that is just being made ready to be played begins at that place, and plays.
  - Where a show stands at second 0 the lights show the first picture after its opening (after `opening_s`, or the `melt_s` of the first scene), for a tree that has gone dark looks like a fault. Its place stays 0, and from there it is played out of the dark as always.
  - `play` goes on from there. If the devices had no time for the song yet they get it now, 15 s at most. Meanwhile the show stands on the lights, so `phase` stays `paused`; `gets_song` tells the pages why it does not play yet. Whoever goes somewhere else in between ends that: `play` is answered with 409 `changed meanwhile`.
  - Whatever somebody else chooses meanwhile stays. The page says `begins: true` only with the first picture, and only if the show was not on; when the line is let go on a show that played, it says `begins: false` with `play`. If the show is not on any more both are answered with 409 `changed meanwhile`, and the page sends nothing until the line is moved anew.
  - Nobody waits long for a picture that got lost on the way: the page gives one up after 5 s and sends the newest. Only one that `begins` may take as long as making the pictures does.
- **The page** sends the newest place, one request at a time and no more a second than `fps` in the state, and the last one in any case (`frontend/data/sampler.js`). A show that was playing stands meanwhile, without music, and plays on from where the line is let go. A finger counts only when it has gone 6 pixels to the side, or is lifted: before that it may just want to scroll the page.
- **Whoever chooses something ends it:** a show, a group, the timetable by hand, lights off or on, another light show, code tried from the editor, other lights or another layout. A brightness changes only the brightness. What the timetable begins, begins below, except lights off.
- **One in the home at a time**, on one tree or on all. When it is over on the last one, the music ends as well.
- Pictures of other light programs come back afterwards. While a pattern measures the tree none can be played.

## What the devices are told

Everything goes by the clock of the server, in seconds. A page that is switched to playing the music (`frontend/panels/light-shows/receiver.js`) does this:

1. It says how it is: `POST /api/light-shows/listener`, with a name for itself, the song that it has loaded (`ready`), its delay and its volume; at first, when one of them is new, and when the list does not have it like that. That it is still there it says to [the event channel](http.md#what-comes-by-itself), with its `id` as `who`. Whoever is gone there is gone from the list. Both answers say when the question came and when the answer went, so the page knows what time it is on the server: at first it asks eight times in a row, then every 4 s or so. The quickest answers count (`server-clock.js`). The answer to `measure` says it, too: whoever only measures does not get into the list.
2. It listens to `light_show` of `GET /api/stream`. Each message is all there is to know, as JSON:

```json
{
  "show": {
    "id": "two-winters", "name": { "en": "Two winters" }, "seconds": 42.5, "song": "two-winters-3kq2-mfz1",
    "phase": "playing", "starts_s": 2114.5, "from_s": 0, "gets_song": false, "trees": ["1"]
  },
  "listeners": [{ "id": "kitchen", "name": "Kitchen", "ready": "two-winters-3kq2-mfz1", "delay_s": 0.18, "volume": 0.6, "wanted": null }],
  "measuring": null
}
```

3. `phase` is `making` while the pictures are made, `loading` while the devices get the song (15 s at most; one that has not been heard of for 12 s is not waited for) and nothing of the show is seen yet, then `playing`, and `paused` while it stands still at second `from_s`: `starts_s` is `null` then, and the loudspeakers are silent. While somebody moves through it, `from_s` changes many times a second. As soon as the page hears of a `song` that it does not have, it loads it: `GET /api/light-shows/song?id=two-winters`, by the id of the show. Another file has another word in `song`.
4. At `starts_s` the lights show the picture of second `from_s`, and the loudspeaker is to sound second `from_s` of the song. So the page begins `delay_s` earlier. Whoever comes later comes in at the right place. When somebody goes to another place both numbers change, and that holds from the new `starts_s` on.
5. Every 200 ms it compares where the song is with where it should be. Up to 50 ms it makes up for by playing 0.2% slower or faster, which nobody hears; beyond that it jumps.

`wanted` is a delay and a volume that somebody else has set: the device takes it over, keeps it, and says its `number` back as `seen`. The numbers begin anywhere, so after a restart of the server none comes twice.

## Measuring delay and volume

Nobody has to. Loudspeakers on a wire are in step without it; those without one are 0.1 to 0.4 s late, some more, and no browser says how much.

- Whoever wants it presses a button on a page that may use a microphone. `POST /api/light-shows/measure` has every device beep three times, one after the other, 1.5 s apart: a tone that rises from 1200 to 4800 Hz in 0.12 s, without its delay and always equally loud (`beeps.js`).
- The page finds the beeps in what the microphone hears by comparing it with that tone. The first one that is nearly as loud as the loudest counts, since an echo comes later. With two of three that agree to within 10 ms the device was heard; otherwise it keeps what it has, and the page names it.
- **Delay:** how long the sound takes through the microphone nobody knows, but it is the same for all. So the quickest device gets 0, and the others what they are later. That is why at least one should have a loudspeaker of its own or on a wire: if all are late, all are late together, and are to be set by hand against the lights.
- **Volume:** the louder ones are turned down until all are as loud where the microphone is, but never to less than a quarter, or one weak telephone would silence the hi-fi. The device that listens is left out, for it stands right beside its own microphone.
- The tests have made-up rooms with noise and echoes: there each delay is right to within 5 ms (`tests/light-show-music.test.js`). In a real room it was not tried yet.
