# The phone scan

How the scan works is in [scanning.md](../scanning.md); this is what the page asks of the server for it.

The files of `scan/`, in the order in which they work:

| File | What it does | Method |
|---|---|---|
| `job.js` | reads a video or works out the map, in a process of its own | |
| `decode.js` | from a video to the numbers of the LEDs in it; `frames.js` has the pictures from ffmpeg | each LED blinks its number, with a parity bit |
| `lights.js` | finds the bright dots in a picture | |
| `motion.js` | takes the shaking of the hand out | lights vote for a shift, then a similarity transform is fitted |
| `solve.js` | from several videos to the layout | |
| `start.js` | the first guess: how high, and which way round | isotonic regression for the heights, the Viterbi algorithm for the way round |
| `adjust.js` | moves LEDs and phones until all fits; `camera.js` is a phone, `least-squares.js` the arithmetic | damped bundle adjustment with a banded Cholesky decomposition |
| `advice.js` | what to do better, and where to film from next | |

All under `/api/scan/`. Everything but `map`, `video` and `upload` answers with the scan's state.

| Request | Body | What it does |
|---|---|---|
| `GET state` | | the state, below |
| `GET map` | | the last result: `{ layout, seen, sides }`. `seen`: from how many directions each LED was seen; `sides`: the angles the videos were taken from |
| `POST pattern` | `{ on, dim }` | shows the blinking pattern, or what was on before. If the layout is not for the strings there are, a generated one takes its place, marked `guessed: true` |
| `POST video` | `{ name, size }` | announces a video. Answer: `{ id, have, piece }`; `have` is how many bytes are there already (the same video, stopped halfway), `piece` the most to send at once |
| `POST upload?id=...&at=...` | bytes of the video from `at` on | Answer: `{ have }`. 409 with `{ error, have }` if `at` is not where the file ends: go on from `have` |
| `POST remove` | `{ id }` or `{ all: true }` | deletes a video and what was read from it |
| `POST settle` | `{ clockwise }` | tells a map from its mirror image, if `map.mirror` is `ask`; again to correct it. The layout's `wound` keeps it. A finished map follows a direction corrected in the setup too |
| `POST use` | | puts the map on the tree |
| `POST back` | | back to the layout before; a second time, forth again |
| `POST point` | `{ string, at, marks }` | marking by hand: string 0, 1, ... burns with one bright LED and the marks so far |
| `POST by_hand` | `{ strings: [[marks]], clockwise, stacked, width }` | puts the layout of `markedTree` on the tree |

A video is read, and the map worked out again, without being asked for: `server/scan.js` knows what is next, and `server/scan-jobs.js` does one thing at a time for all trees. Asking for the state changes nothing. Both run in a process of their own (`scan/job.js`) at the lowest priority, one at a time; reading takes about 350 MB of memory for a minute.

```js
{
  ffmpeg: true, system: 'linux',       // false: it is missing (null: not looked yet)
  leds: [200, 200], cycle_s: 6,        // LEDs on each string, and how long the pattern takes
  wound: { from: 'top' },              // what the owner said when setting up the lights, or null: not asked again here
  pattern: false,                      // whether it is on
  videos: [{
    id, name, size, have,
    state: 'ready',                    // 'sending', 'waiting', 'reading', 'ready', 'failed'
    progress: 0,                       // while it is read, 0 to 1
    read: 214,                         // LEDs read from it
    problem: null,                     // what was wrong with it, one of the words below
  }],
  solving: null,                       // while the map is worked out, 0 to 1
  unsolved: null,                      // no map came out of these videos: 'few' lights read, or it 'failed'. An earlier map stays
  map: {                               // null: none yet
    id, old: false, used: false,       // old: a better one is on its way; used: it is on the tree
    mirror: null,                      // 'ask': it may as well be its mirror image; 'told': somebody said which one it is
    poor: false,                       // the videos do not fit together: only a rough guess
    well: 280, once: 90, guessed: 30,  // LEDs seen from two directions or more, from one, from none
    turns: 7.6, clockwise: false,
  },
  next: 'left',                        // where to film from: 'front', 'left', 'right', 'between', or 'enough'
  before: true,                        // there is a layout to go back to
}
```

`problem` of a video is `shaky`, `bright_room`, `too_bright` (the lights are white blobs), `too_close`, `too_far`, `short`, `few`, `other_lights` (the strings have changed since), `no_lights`, `no_video`, `no_space` or `failed`. A refused video has `no_video`, `too_large` (1 GB), `too_many` (12) or `no_space` as its `error`.
