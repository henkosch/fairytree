# The phone scan

How the scan works is in [scanning.md](../scanning.md); this is what the page asks of the server for it.

The files of `server/scan/`, in the order in which they work:

| File | What it does | Method |
|---|---|---|
| `server/scan/worker/job.js` | reads a video or works out the map, in a process of its own | |
| `server/scan/worker/decode.js` | from a video to the numbers of the LEDs in it; `server/scan/worker/frames.js` has the pictures from ffmpeg | each LED blinks its number, with a parity bit; those that always show one colour blink one together |
| `server/scan/worker/dots.js` | finds the bright dots in a picture | |
| `server/scan/worker/camera-motion.js` | takes the shaking of the hand out | lights vote for a shift, then a similarity transform is fitted |
| `server/scan/worker/solve.js` | from several videos to the layout | |
| `server/scan/worker/first-guess.js` | the first guess: how high, and which way round | isotonic regression for the heights, the Viterbi algorithm for the way round |
| `server/scan/worker/bundle-adjustment.js` | moves LEDs and phones until all fits; `server/scan/worker/camera.js` is a phone, `server/scan/worker/least-squares.js` the arithmetic | damped bundle adjustment with a banded Cholesky decomposition |
| `server/scan/shared-colours.js` | lays LEDs that blink one number together along the wire, once their middle is known | |
| `server/scan/scan-advice.js` | what to do better, and where to film from next | |

The requests, all under `/api/scan/`, and the state of the scan are in [openapi.json](../api/openapi.json) (`npm run api-docs` shows it). Everything but the map and the sending of a video answers with that state. In which order they come:

1. `pattern` shows the blinking pattern. If the layout is not for the strings there are, a generated one takes its place, marked `guessed: true`.
2. `video` announces a video, and `upload` brings it in pieces, one after the other. A phone that locks its screen stops sending: the same `name` and `size` announced again say how much is there (`have`), and it goes on from that byte. After a day it is given up.
3. `settle` tells a map from its mirror image, if `map.mirror` is `ask`, and corrects it later. The layout's `wound` keeps it. A finished map follows a direction corrected in the setup, too.
4. `use` puts the map on the tree, `back` the layout before; a second time, forth again.

Or by hand: `point` lets one LED burn brightly, with the marks so far, and `by_hand` puts the layout of `markedTree` on the tree. In `point` the strings count from 1, as an effect counts them; everywhere else from 0.

A video is read, and the map worked out again, without being asked for: `server/scan/scan.js` knows what is next, and `server/scan/scan-jobs.js` does one thing at a time for all trees. Asking for the state changes nothing. Both run in a process of their own (`server/scan/worker/job.js`) at the lowest priority, one at a time; reading takes about 350 MB of memory for a minute.
