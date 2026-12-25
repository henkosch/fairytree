# Support for your own lights

A driver is one file. It says how to find the lights, how to send them a picture, and how to ask if they are well. Everything else (pace, fades, colours of the effects, finding them again after a power cut) is done for you. A driver is a program with full access to the computer, so read somebody else's before you put it in.

1. Copy `player/drivers/_template.js` to `player/drivers/mylights.js` and give it an `id` and a `name`. Every file in `player/drivers/` is found at the next start, except those beginning with an underscore. If you do not want to touch the program's folder, make a folder `drivers` in your data folder and put it there (`data/drivers/mylights.js`); it is found the same way. In Docker, put it into a folder named `drivers` beside your `compose.yml`, then:

       docker compose cp drivers tree:/data/
       docker compose restart
2. Write `open`: it gets the string's entry from `data/strings.json` and returns the string. `paint` is the heart of it: a `Uint8Array` with red, green and blue for each LED, in the order of the wire.
   Everything `open` takes from the entry has to be in `settings`, with a `key` and a `label` for the page. What is not listed there is dropped when the lights are saved on the page. A setting can also have a range, choices, a preset, a note, and its texts in several languages: [the table](contracts/driver.md#a-setting).
   If the owner has to do something first so that the lights are found (allow local control in an app, for example), write it into `help`, step by step: `help: { en: ['Open the app.', 'Switch on local control.'], hu: [...] }`. The setup page shows it. English is enough.
3. Start the server and add your lights on the page: *Set up your lights*, *Add real lights by hand*. It asks for the `settings` of your driver. Or put them into `data/strings.json` yourself:
   ```json
   [{ "name": "Tree", "driver": "mylights", "address": "192.0.2.20", "leds": 150 }]
   ```
4. With the file in `player/drivers/`, add a line for it to `tests/drivers.real.js` and run `node --test tests/drivers.real.js`. The shared test checks everything the program relies on.
5. `http://localhost:8765/api/state` tells how the lights are, `http://localhost:8765/api/log` what happened. What your driver writes with `console.log` is there, too, but addresses and ids are replaced by `(address)`, `(device)` or `(hidden)`: people send their log to others.

The exact contract is in [contracts/driver.md](contracts/driver.md).

## What to measure

- **How many frames a second they really take.** Many lights accept more than they show, and drop the rest. Try 30, then watch a moving effect: if it stutters, set `fps` lower.
- **Their dark end.** Play the `levels` pattern: blocks of LEDs at 1, 2, 3, ... of each colour. If red is dark up to 2 while green already lights at 1, dim colours turn green. `correct` in `player/drivers/govee.js` shows a cure. Add `"raw": true` to the string's entry while you measure.
- **The colour order.** If red shows as green, swap the bytes in `paint`. Frames are always red, green, blue. Where it differs from string to string, make it a setting: `player/drivers/ddp.js` shows how.
- **What they do at the end.** Some go back to their own programs, others keep the last picture for ever. Those need a dark one in `stop`.
- **How bright they are by themselves.** If it is bright, a power cut at night is unpleasant. If they can be given a plain colour that they keep, add `setOwnColour`: they get a faint one before their first picture.
- **How they are switched off,** and whether they still answer then. If they do, add `switchOff` and tell `on` in `health`. If you added `setOwnColour`, find out whether a colour switches them on again: it must not. Then lights that are switched off on the page are off in their own app, too.
- **What a power cut does.** If the lights answer again but play their own programs, let `health` say `ready: false`; then `start` is called.

## The drivers there are

Govee is the only one that was tried on real lights. The others were written from the specification or the source code of the other side, and tried against pretended lights on one computer (`tests/help/fake-*.js`): strict ones, which refuse every packet that is not exactly as it is written there. Whole shows were sent to them, longer than one packet, and the colours that arrived were those of the page. What a real controller makes of it nobody knows yet. If you have one, [please tell us](https://github.com/henkosch/fairytree/issues/new/choose).

| Driver | How it finds them | How it sends | How it knows that they are well |
|---|---|---|---|
| `govee` | a call to everybody (LAN Control) | a packet for each frame, 255 colours at most; on [longer strings](#govee-strings-of-more-than-255-leds) neighbours share one | it asks whether they show our frames |
| `wled` | mDNS (`_wled._tcp`), then `/json/info`; the MAC address is the `id` | DDP, 480 LEDs in a packet | `/json/si`; `live` says whether it shows our frames |
| `artnet` | ArtPoll, a call to everybody; the MAC address is the `id` | ArtDmx, 170 LEDs in a universe | ArtPoll to that address. One that never answered is `unsure` |
| `ddp` | not at all | DDP | nobody can tell |
| `e131` | not at all | E1.31 (sACN), 170 LEDs in a universe, to an address or to the multicast group of the universe | nobody can tell |
| `raspberry` | offered only on a Raspberry Pi | through `player/drivers/lib/pi_leds.py` to the SPI pin | whether SPI and Python are there; the LEDs say nothing |

What was decided, and why:

- **WLED is left as it is.** Its brightness and whether it is on are not changed for a show, because nobody could put them back after a power cut in the middle of it. It lights up for our frames also when it was off, and is off again afterwards. Only when somebody switches the lights off here WLED is switched off, too, and stays that way until our next picture, and after the end of the program: otherwise its own effect would shine as soon as nothing comes from us. If its owner switches it off or turns it down during the show, or uses *Override*, the page says so.
- **WLED gets no colour of its own.** When the program ends it goes back to what it did, and after a power cut it does what its own settings say (*Turn LEDs on after power up/reset*, and a preset). Nothing that could be sent to it would last over a power cut without changing these, so whoever does not want a bright light at night sets it there.
- **Twinkly lights are switched off, too** (their mode `off`), but get no colour of their own: nobody has written down whether they keep it, and without pictures they go back to their movie anyway.
- **WLED strings with a white LED** (RGBW) get red, green and blue. WLED makes the white out of them itself, if it is set so there (*Auto-calculate white channel*).
- **DDP has a driver of its own** beside WLED, because for a Falcon or an ESPixelStick it needs the least: an address and a number of LEDs, and no universes to add up. Where a controller takes DDP, use that. The packets come from the same file, `player/drivers/lib/ddp.js`.
- **RGBW over E1.31, Art-Net or DDP** is not supported: every LED gets three channels.
- **Two strings cannot share a universe.** Each has a process of its own, and every packet holds the whole universe.
- **ArtSync is not sent.** It would have to go to the whole network, where other lights would obey it too.

## What a Govee string does with its messages

Measured on two H80C4 on 2026-12-23 and 24, with the state asked every 0.1 s, one to four times each and the colour 60 to 180 times. "DreamView" is their mode in which they show only the frames that are sent. `player/drivers/govee.js` goes by this, and `tests/help/fake-govee.js` behaves like it.

| What it is told | What it does |
|---|---|
| "DreamView on" while it is on already | It falls out of it for up to 0.2 s. Said every 60 ms for a second, it stayed out for that second. So it is said once and never repeated |
| "switch on", and at once "DreamView on" | It shows our picture after 0.15 to 0.5 s, always |
| the same, but 0.1 s apart, or 0.3 s | 0.3 to 0.9 s; 0.7 to 1 s, and once not at all |
| a colour of its own in the middle of a show, and "DreamView on" soon after it | It keeps the colour, and is out of DreamView in 1 of 3 tries or more: mostly for 0.15 s, but now and then until "DreamView on" is said once more. So it gets a colour only before the first picture |
| "DreamView on" when it is out of it, with frames before | It shows our picture after 0.5 s, with 0.1 s without frames before it mostly after 0.2 s |
| a colour while it is switched off | It keeps it and stays off. In the first moments after "switch off" it often lit up again, for 1 to 5 s |
| any order within 0.02 s after the question `devStatus` | Lost in 8 of 17 tries; otherwise in 2 of 79 |
| "DreamView on" while it is switched off | Nothing |
| "switch off" | It is off within 0.3 s, and out of DreamView |

Its answer to `devStatus` tells the colour it was given truthfully, also during DreamView and a night later. Before it had ever been given one it said black with 3700 K, and shone brightly.

## Govee strings of more than 255 LEDs

A frame says in one byte how many colours it has, so 255 is the most. On a string of 300 LEDs every two neighbours get one colour, 150 in all, and the string has to spread them over its length. That it does so was not tried by us: our H80C4 have 200 LEDs, and each gets a colour of its own. The phone cannot measure such a string, because it cannot tell the numbers of two LEDs apart that blink as one: [mark the turns by hand](scanning.md).

It also depends on the model how much of a string shows such frames at all. Another project, [Ha-Liday Show](https://github.com/gdeboos/ha-liday-show/blob/main/docs/govee-protocols.md), measured or was told in 2026:

| Model | What shows the frames |
|---|---|
| H70C5, 30 m, 300 LEDs | The first 44 LEDs only, and a frame of more than 44 colours is not shown at all. Nothing they tried got further |
| H70C9, 100 m | About a third of the string |
| H70D1, icicles, 10 m | About the first half, and it spreads the colours over that. 129 colours were shown, 255 were not |
| H6811, a net of 480 LEDs | About half |

Our program cannot light up more than that. If nothing of a long string lights up, or only noise, give a smaller number of LEDs in the setup: 188, then 128, then 44. If you have a long string, or any other than the H80C4, [please tell us](https://github.com/henkosch/fairytree/issues/new/choose) the model, the number of LEDs and how far it lights up.

## Does it fit other lights?

| | Twinkly |
|---|---|
| `discover` | a UDP broadcast, then `/xled/v1/gestalt` for the LED count and the `id` |
| `start` | switch to real-time mode, with the login |
| `paint` | UDP packets of 900 bytes, with the login that `adopt` got |
| `health` | log in if there is no valid login, return it as `session`, then read the mode; anything but real-time is `ready: false` |
| `switchOff` | switch to the mode `off` |
| `stop` | switch back to the mode it was in |
| `points` | the 3D layout measured with their own app |

The driver is `player/drivers/twinkly.js`. It was tested against pretended lights only (`tests/help/fake-twinkly.js`), never on real ones; if you have some, please tell us how it went. With Twinkly a new login ends the one before, and the program opens every string in two processes. So only `health` logs in; the core hands the login on through `adopt`. `tests/help/one-login/one_login.js` is a small driver of that kind.

What nobody could tell us about Twinkly, and what the driver does about it:

- Which byte of the lights with amber and two whites (`AWW`) is which. All three shine alike, as bright as the picture is there.
- Whether `z` of their map points towards whoever measured it or away. It is taken to be towards. If the owner said which way the wire goes round and the map disagrees, it is mirrored.
- Which packets the first generation wants with its newest firmware: the documentation says version 1, other programs offer version 2 as well.
