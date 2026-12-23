# Player API

**State: a proposal, waiting for approval.** · [Architecture](overview.md) · [Magyarul](player-api.hu.md)

The server reaches the player through this one door: `player/index.js`. Only plain data goes through it, never a function or an object that both hold, so it can go over a network one day.

```js
const player = openPlayer({ onEvent });
```

## Commands

They return at once, without an answer. If something is wrong, an event says so.

| Command | What it does | Today |
|---|---|---|
| `setShow(tree, show)` | This plays on the tree: the effect, its settings, its start, how long it blends in. `null`: dark | `supervisor.setShow` |
| `setBrightness(tree, { level, over_s })` | The brightness, 0 to 1, reached in so many seconds | `setLight` |
| `setFrameRate(tree, fps)` | So many pictures a second at most | `setFps` |
| `setLayout(tree, layout)` | Where the LEDs are | `setLayout` |
| `showPictures(tree, pictures)` | Finished pictures over the effect: music, another program, code on trial | `receive`, `addPictures`, `setLive` |
| `endPictures(tree, { rest_s, fade_s })` | Back to the effect | `endReceived` |

## Requests

The server waits for the answer.

| Request | Answer | Today |
|---|---|---|
| `openTree(tree, { strings, layout, show, brightness, fps })` | It has begun | `openSupervisor` |
| `setStrings(tree, strings)` | The new strings are in place, the old ones are free | `configure` |
| `closeTree(tree)` | The lights are free | `close` |
| `listDrivers()` | Which kinds there are, and what each has to be told | the server asks the drivers itself |
| `searchLights({ address })` | The strings found on the network | the same |
| `checkString(string)` | Whether these settings can be used, and whether another string is in the way | the same |
| `blink(tree, number)` | `true`, or `false` if the string does not answer | `blink` |
| `measuredPoints(tree, number)` | Where its LEDs are, if the string itself knows | `pointsOf` |
| `tryEffect(file)` | Whether an own effect works, tried behind the fence | the server calls the inside of the player |
| `checkFlashing(show, layout)` | Whether it flashes on this tree | the same |

## Events

The player sends them and waits for nothing.

| Event | When |
|---|---|
| `strings` | The state of a string has changed: whether it answers, how many pictures go out, what is wrong. Once a second at most |
| `addressChanged` | A string was found at a new address. The server keeps it |
| `effectFailed` | An own effect has made a mistake: which, in what line, and what it is |
| `effectBlocked` | An own effect has made its process hang twice, so it is not run any more |

## Rules

- Every tree has an id; one player serves several trees.
- **Coming back:** the server may tell everything from the beginning at any time. The state is not the player's; it knows only what it was told.
- **Time:** the start of an effect is meant by one common clock, so all strings and the 3D tree show the same picture.
- If the server is gone, the player lets go of the lights and ends, as today.
