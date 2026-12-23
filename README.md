# Magic Fairy Tree

[Magyarul](README.hu.md)

Open-source light effects for the addressable LED strings on your Christmas tree. The program knows where every light hangs, so an effect moves through the whole tree: flames leap up from the bottom, sheets of light cut through it, a comet races around it.

![Four effects side by side: blades of light, flames in the wind, high tide and ice chimes](docs/pictures/trees.webp)

**[Try it in your browser](https://henkosch.github.io/magic-fairy-tree/)**: every effect on a tree in 3D, no lights and no installation needed.

## What it does

![The page: the tree in 3D on the left, the effects as cards on the right](docs/pictures/page.jpg)

### Effects

- **More than seventy built-in effects**: fire, thunderstorm, northern lights, fireworks, blades of light, comet impacts and many more. Filter them by mood: calm, party, night.
- **Your own colours and tempo.** Every effect can be tuned, and your version saved under a new name.
- **Effect lab.** New effects without programming: fifteen building blocks such as bands, rings, snowfall and sparkles, stacked in layers.
- **Effect editor.** For those who would rather write JavaScript, in the browser. The result shows on the 3D tree while you type; examples and a tutorial help you start.
- **Effects by AI.** The project has a [guide written for AI assistants](AGENTS.md), so that a new effect can come from a single request.

### Control

- **From any phone.** It is a web page, no app to install. The 3D tree always shows what the real tree is playing.
- **Favourite groups.** Sort effects into groups, and let the effects of a group take turns.
- **Timetable.** A different group or effect for each part of the day and day of the week, with its own brightness: calm lights in the morning, favourites in the evening, a dim glow at night, dark in the small hours.
- **Brightness and off**, with soft fades.
- **Home Assistant.** The tree appears there by itself, as a light with all its effects, for your automations. Tried only with a pretended one so far.
- **Several trees.** One installation runs more than one tree, each with its own effect and timetable, or the same effect on all of them in step.
- **Flash filter.** Effects that flash fast are marked, and one switch turns them off for everybody. This matters to people with photosensitive epilepsy.

### Measuring the tree

The program works out from phone videos where every light is on the tree. It takes three or four videos from different sides, about ten minutes in all. The calculation runs on your own computer, without AI. You can also use the program without measuring: it then works with an estimated layout.

### Reliability and privacy

- It reconnects to the lights by itself after a power cut or a Wi-Fi failure.
- The settings survive a power cut.
- Everything runs on your own computer. No account, no cloud, and nothing is sent to the internet.
- The page can be protected by a password.

Every function in detail, with pictures: **[User guide](docs/guide.md)**.

## Quick start

You need a computer that stays on while the tree is lit, with [Node.js](https://nodejs.org) 22.15 or newer.

    git clone https://github.com/henkosch/magic-fairy-tree.git
    cd magic-fairy-tree
    node server.js

1. If Windows asks whether Node.js may use the network, allow it on private networks.
2. Open <http://localhost:8765>. The program starts on a simulated tree.
3. **Settings → Set up your lights** searches the network for your strings and guides you through the rest.

Step by step for Windows, Linux, Raspberry Pi, Mac and Docker, with automatic start: [Installation](docs/install.md).

## Supported lights

| Lights | Status |
|---|---|
| Govee H80C4 | Tried: two strings, 400 LEDs in all, driven from Windows |
| Other Govee strings with LAN Control | Should work, nobody has tried yet |
| WLED | Not tried on a real one yet. Found by the search |
| Controllers that take DDP, E1.31 (sACN) or Art-Net, such as Falcon or ESPixelStick | Not tried on a real one yet |
| WS2812 and APA102 LEDs wired to the Raspberry Pi that runs the program | Not tried on a real one yet |
| Twinkly | Not tried on a real one yet. Found by the search |

“Not tried yet” means: written from the specification, and tested against a pretended controller on one computer. If you have such lights, you would be the first; [tell us how it went](https://github.com/henkosch/magic-fairy-tree/issues/new/choose).

A new kind of lights takes a single file; there is a [template and a guide](docs/drivers.md).

So far the program has driven real lights only from Windows. On Linux, Mac and in Docker the installation was checked with simulated strings.

## Documentation

| | |
|---|---|
| [User guide](docs/guide.md) | Everything the page can do |
| [Installation](docs/install.md) | Windows, Linux, Raspberry Pi, Mac, Docker |
| [Measuring the tree](docs/scanning.md) | How to film, and what the messages mean |
| [Other light programs](docs/programs.md) | LedFx (music) and xLights on your tree |
| [Your own effects](docs/effects.md) | Recolouring, effect lab, effect editor, AI |
| [Home Assistant](docs/home-assistant.md) | Setting it up, example automations, MQTT |
| [Security](docs/security.md) | Password, access from outside |
| [Writing a driver](docs/drivers.md) | Support for another kind of lights |
| [Architecture](docs/architecture.md) | How the code is organised |

## Contributing

Bug reports, new effects, drivers and translations are welcome: [Contributing](CONTRIBUTING.md). What changed in each version is in the [changelog](CHANGELOG.md).

## Licence

[MIT](LICENSE). This project is not affiliated with Govee, Twinkly or WLED. Art-Net™ Designed by and Copyright Artistic Licence.

It uses [three.js](https://threejs.org) (MIT), the typefaces [Inter](https://rsms.me/inter/) and [Fraunces](https://github.com/undercasetype/Fraunces) (SIL Open Font License), and the [coordinates](https://github.com/standupmaths/xmastree2021) of Matt Parker's Christmas tree of 2021 (MIT). The licence texts are next to the files.
