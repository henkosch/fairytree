# Code that somebody types

The effect editor: the closed box its code runs in, its help, and the way of its pictures to the real tree.

## Sandbox: code that runs in the page

The effect editor (`frontend/panels/code/code.js`) runs code that somebody typed, or got from a stranger. It must not reach the page, its storage, the server or the internet, and no request may bring it to the server. Files: `frontend/sandbox/`.

- `openBox(code, layout, { leds })` in `box.js` opens `frame.html` in a frame with `sandbox="allow-scripts"`: it belongs to no website. Its own policy (`default-src 'none'`, only scripts from `blob:`) is a line in the file, so it holds on GitHub Pages, too; the server sends the same one and `sandbox allow-scripts` with it. The hash of its script stands in the policy; `tests/sandbox.test.js` says what it has to be after a change.
- Without that wall the file does nothing: any website could open it in a frame of its own, and code would run as ours. It asks for its own origin first (`null`).
- In the frame a worker imports the code as a module. `'magic-fairy-tree'` is the same `helpers.js` as everywhere, read by the page and handed in (`effects/engine/library.js`). What answers for the code in there is `effects/engine/inside.js`, the same as on the server. Before the code comes, everything but the language itself is taken away from the worker.
- The page asks, the box answers, one answer to each question: `ready` resolves to what the code exports, `frames(from, count, params)` to `{ frames, ms }`, all LEDs of `count` pictures as bytes. The frame lets nothing else through, and `shared/answers.js` checks everything again. An answer nobody asked for ends the box.
- No answer for 2.5 seconds means an endless loop. Time in which the page is out of sight does not count, and little of that in which it is busy; and first the frame is asked how long an idle worker takes, for on a slow device the code may only wait its turn, and gets the same time once more. Then the frame is removed, and with it the worker. Then the code runs once more with every loop counted (`countingLoops` in `panels/code/loops.js`), to find the line; if it comes to an end now, it was only slow and is tried again.
- What leaves the box for the real tree are pictures, never the code: see [below](#trying-code-on-the-real-tree).
- Effects from `data/effects/` run in the same box in every page that shows them: `frontend/data/own-shows.js` makes shows of the server's list, and `fenced.js` an effect that opens its box when somebody wants a picture. The files they share (`_name.js`) are handed in `beside` them.
- `stream.js` makes an effect for `view.play` of a box, `recording.js` some seconds for measuring. Whether something flashes is measured on the pictures, never asked.
- Code from a link (`#code=`, packed by `frontend/own/code-links.js`) or a file is shown and does not run before its reader presses "Run".
- `node tests/sandbox-for-real.js` attacks the box in a real Chrome.

## Effect editor: what it is put together from

`frontend/panels/code/code.js` shows what is there at once and says what to begin with. As soon as everything is loaded `editor.js` puts the parts together.

| Part, in `frontend/panels/code/` | What it does |
|---|---|
| `writing.js` | what is being written; `frontend/own/works.js` keeps it in this browser. Only a `trusted` program may run by itself |
| `runner.js`, `trial.js` | runs it: a new version has to show what it can do before it takes the place of the one on the screen |
| `syntax.js` | a program as a tree, from the parser of the code editor (`frontend/vendor/codemirror`), which is large: `loadParser()` fetches it when the editor is opened, and nothing below works before |
| `meaning.js`, `source.js` | what stands where in a program; its imports, settings and title, and how to change them |
| `fitting.js`, `loops.js`, `problems.js` | what cannot be right in it, which loop never ends, and all that is wrong in plain words |
| `comments.js`, `standing-alone.js`, `new-lines.js` | our lessons in the language of the page, one of our effects as a program, what is new in a step |
| `bar.js`, `said.js`, `word-help.js` | the name and the buttons, what is said, the word at the cursor |
| `text-field.js`, `text-field-look.js`, `swatches.js` | the text field, and the colours in it |
| `tabs.js`, `tabs/` | the pages beside the text, a file for each |
| `tutorial.js`, `tasks.js` | the steps, and whether a task is solved |
| `ways.js`, `outside.js` | how something gets into the editor, and out of it |
| `on-tree.js`, `feed.js`, `timeline.js` | the switch for the real tree, see [below](#trying-code-on-the-real-tree) |

## Effect editor: one list for all help

`frontend/panels/code/lists.js` is the only list of the helpers: their arguments, what is put in, an example. `cards.js` makes the cards at the mouse, the line under the editor, the suggestions, the list of functions and the tutorial from it, with the words of `shared/locales/*/helpers.js`. The tests hold it against the real functions and the table in [AGENTS.md](../../AGENTS.md).

- One of our effects is opened as a program by `standing-alone.js`: its story, the import, the effect with its settings written out, its functions. What only the other effects in its file need is left out. If it is built on another effect, what it uses of that comes last, under a line that says from which. A program that was saved before stays as it is.
- `meaning.js` knows what stands where in a text: the first argument of `colors` is the time, whatever it is called there.
- A step of the tutorial is a file in `effects/lessons/`. What is new in it, and which words it has to explain, is worked out from the files. `tasks.js` looks at the pictures, never at the text, to see whether a task is solved.
- Comments in the lessons and examples are English. `shared/locales/hu/comments.js` has them in Hungarian, by the English sentence.

## Trying code on the real tree

With the switch in the effect editor the real tree shows what is being written, whatever that is: a step of the tutorial, an example, something nobody has saved. The code stays in the browser. The page sends finished pictures, and they cover the show like a sheet; below it the show, its turns and the timetable go on.

- `frontend/panels/code/feed.js` has a box of its own, on the layout of the real tree; the screen may show another tree. It makes pictures a little ahead of time, for the moment the screen will have reached then. A new version has to work in that box before it takes the place of the one before. Every change blends in over a second from the last picture that was sent: slowly enough not to count as a flash. While the code makes a mistake or does not answer, the last picture is sent again.
- `on-tree.js` is the switch. It stays on from one work to the next, and while the editor is opened again in another language. It goes off when the editor is left, after two hours in which nobody changed anything, and when somebody ended it on the server's side. The page says why, also after it was loaded again or somebody had to sign in anew.
- A program somebody else wrote reaches the real tree only once its reader has started it here, like everything that has not run on the screen yet. Until then the one before goes on there, and the page says so.
- `ticker.js` is its clock, in a worker: so it goes on while the page is behind another tab. A browser that puts the page to sleep, or a phone that locks its screen, sends nothing, and that ends it.
- `server/live.js`: one page at a time for each tree. It gets a token, and only pictures with that token count. They are numbered from 0, 30 a second. The first one is due 0.8 s after it came; from then on the clock alone says which is due, and every answer tells its number (`due`), so the page follows the server's clock. Without new pictures for 3 s it is over. The server looks at every picture with the rule of `effects/engine/flashing.js`, and ends it before the third flash when nothing may flash; and at once if that is forbidden while it flashes. After 12 hours it is over in any case.
- `player/live.js`: every player gets the pictures of its string, keeps them until they are due, and fades from the show to them and back in one second. If the show below has changed meanwhile, the way back takes as long as that change was meant to, or a second from the moment somebody chooses something, switches the lights off or begins another trial. At the end the picture that is seen stands still and fades; what was still waiting is thrown away. If nothing may flash, and the picture has just got dark, it stands for 0.8 s before that, so the end is not one flash more. When they are late the last picture stays on, and what comes then blends in within a second. The overall brightness holds for them, too.
- **Who wins:** whoever chooses a show, a group or the timetable, switches the lights on or off, sets up the strings, changes the layout or starts the scan. Of the timetable only a slot with the lights off ends it. Everything else changes below: another brightness, a show whose time has come.
- A string that comes back, or a player that starts again, is back in it with the next pictures. A server that starts again knows nothing of it: the switch goes off.

## Pictures that follow music

They go the same way ([music.md](music.md)), but nobody can send them ahead of their time. So a page may begin with `quick`:

- Each picture is sent alone, as soon as it is made, and shown as soon as it is there. `server/live.js` hands it to the players as it does with those of other light programs: the newest counts, and it comes as soon as the lights can take one (`player/received.js`). At most 60 a second are handed on.
- Up to five are on their way at a time, one of them kept free for a beat; of those that find no way only the newest waits (`frontend/panels/music/quick-feed.js`). One that was overtaken is left out, a number more than 300 ahead of the last is refused (400), and whoever only repeats old ones has fallen silent.
- Every picture says when it was made (`made`), on the page's own clock. Over a cloud address one takes 60 ms and the next 180, and shown like that the lights would stumble. So `shared/steady.js` lets the quick ones wait until nearly all are equally late, at most 0.15 s. At home, where they differ by less than 0.025 s, nothing waits.
- After a gap in which several are missing the next one blends in, in a quarter of a second at most.
- The token, one page at a time, who wins, the end after 3 s of silence or 12 hours and the way back to the show are as above.
- When nothing may flash, the server makes them so soft that they do not (`server/quick-way.js`, `effects/engine/hearing/calming.js`), going on from what is seen. The page sends them as they are: were they soft already, but some lost on the way, what comes after the gap would be a flash. What flashes at the moment when that is forbidden ends, as above.
- Measured by `tests/music.real.js`, from the sound at the page to the packet for the lights, on one PC with pretended lights: half of the beats within about 20 ms and 90% within 50. With a made-up way through the internet, 60 to 180 ms long, on which one picture in thirty is lost and one in forty comes half a second late: half within 220 to 250 ms, and the lights change no more from frame to frame than at home. The microphone, the Wi-Fi and the lights themselves come on top.
