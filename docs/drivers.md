# Support for your own lights

A driver is one file. It says how to find the lights, how to send them a picture, and how to ask if they are well. Everything else (pace, fades, colours of the effects, finding them again after a power cut) is done for you. A driver is a program with full access to the computer, so read somebody else's before you put it in.

1. Copy `drivers/_template.js` to `drivers/mylights.js` and give it an `id` and a `name`. Every file in `drivers/` is found at the next start, except those beginning with an underscore. If you do not want to touch the program's folder, make a folder `drivers` in your data folder and put it there (`data/drivers/mylights.js`); it is found the same way. In Docker, put it into a folder named `drivers` beside your `compose.yml`, then:

       docker compose cp drivers tree:/data/
       docker compose restart
2. Write `open`: it gets the string's entry from `data/strings.json` and returns the string. `paint` is the heart of it: a `Uint8Array` with red, green and blue for each LED, in the order of the wire.
   Everything `open` takes from the entry has to be in `settings`, with a `key` and a `label` for the page. What is not listed there is dropped when the lights are saved on the page.
   If the owner has to do something first so that the lights are found (allow local control in an app, for example), write it into `help`, step by step: `help: { en: ['Open the app.', 'Switch on local control.'], hu: [...] }`. The setup page shows it. English is enough.
3. Start the server and add your lights on the page: *Set up your lights*, *Add real lights by address*. It asks for the `settings` of your driver. Or put them into `data/strings.json` yourself:
   ```json
   [{ "name": "Tree", "driver": "mylights", "address": "192.0.2.20", "leds": 150 }]
   ```
4. With the file in `drivers/`, add a line for it to `tests/drivers.real.js` and run `node --test tests/drivers.real.js`. The shared test checks everything the program relies on.
5. `http://localhost:8765/api/state` tells how the lights are, `http://localhost:8765/api/log` what happened.

The exact contract is in [contracts/driver.md](contracts/driver.md).

## What to measure

- **How many frames a second they really take.** Many lights accept more than they show, and drop the rest. Try 30, then watch a moving effect: if it stutters, set `fps` lower.
- **Their dark end.** Play the `levels` pattern: blocks of LEDs at 1, 2, 3, ... of each colour. If red is dark up to 2 while green already lights at 1, dim colours turn green. `correct` in `drivers/govee.js` shows a cure. Add `"raw": true` to the string's entry while you measure.
- **The colour order.** If red shows as green, swap the bytes in `paint`. Frames are always red, green, blue.
- **What a power cut does.** If the lights answer again but play their own programs, let `health` say `ready: false`; then `start` is called.

## Does it fit other lights?

Before the contract was settled it was held against two other kinds, on paper. For Twinkly there is a driver now, `drivers/twinkly.js`. It was tested against pretended lights only (`tests/help/fake-twinkly.js`), never on real ones; if you have some, please tell us how it went.

| | WLED | Twinkly |
|---|---|---|
| `discover` | mDNS (`_wled._tcp`), then `/json/info` for the LED count; the MAC address is the `id` | a UDP broadcast, then `/xled/v1/gestalt` for the LED count and the `id` |
| `start` | `POST /json/state` with `on` | switch to real-time mode, with the login |
| `paint` | DDP over UDP, 480 LEDs in a packet | UDP packets of 900 bytes, with the login that `adopt` got |
| `health` | `/json/info`; `live` says if it shows our frames, which is `ready` | log in if there is no valid login, return it as `session`, then read the mode; anything but real-time is `ready: false` |
| `stop` | nothing: it goes back by itself | switch back to the mode it was in |
| `points` | not known | the 3D layout measured with their own app |

With Twinkly a new login ends the one before, and the program opens every string in two processes. So only `health` logs in; the core hands the login on through `adopt`. `tests/help/one-login/one_login.js` is a small driver of that kind.

What nobody could tell us about Twinkly, and what the driver does about it:

- Which byte of the lights with amber and two whites (`AWW`) is which. All three shine alike, as bright as the picture is there.
- Whether `z` of their map points towards whoever measured it or away. It is taken to be towards. If the owner said which way the wire goes round and the map disagrees, it is mirrored.
- Which packets the first generation wants with its newest firmware: the documentation says version 1, other programs offer version 2 as well.
