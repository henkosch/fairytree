# Magic Fairy Tree

[Magyarul](README.hu.md)

Candles that flicker, burn down, and are lit again somewhere else. Northern lights that fold around the branches. A small dragon asleep at the foot of the tree, its belly glowing with every breath. Magic Fairy Tree plays more than seventy such scenes on the LED strings of a real Christmas tree. It knows where every single light hangs, so a flame climbs, a comet goes round, and snow falls from the top to the bottom.

![Four trees side by side: a waltz of red, cream and green ribbons, northern lights, fireworks, and a red lava lamp](docs/pictures/trees.webp)

## [Try it now in your browser](https://henkosch.github.io/magic-fairy-tree/)

A tree in 3D to play with: every effect, every colour. No lights needed, nothing to install, nothing to sign up for.

![The page: the tree in 3D on the left, cards with effects on the right](docs/pictures/page.jpg)

## What it does

- **Tap a card, and the tree changes.** Quiet ones for breakfast, some with a beat for the party, very dim ones to fall asleep by. Each has its little story.
- **Every phone in the house is a remote control.** The page shows what the tree plays, in step with it, and nobody has to install an app.
- **Make it yours.** Change colours and tempo, and save what you like under a name. Favourites can take turns, and a timetable switches from the calm morning to the evening and to the night by itself.
- **It takes care of itself.** After a power cut or a Wi-Fi drop the lights are found again and go on where the others are.
- **It stays at home.** It runs on your own computer and sends nothing to the internet. No account, no cloud.

![The page on a phone: the tree stays on top while the cards scroll; next to it the panel for colours and tempo](docs/pictures/phone.jpg)

A few effects flash. If that is not good for somebody in your home, switch them off for everybody in the menu.

## Start in five minutes

You need a computer that stays on while the tree shines (a PC, a Mac, a Raspberry Pi) and [Node.js](https://nodejs.org) 22.15 or newer on it. Then:

    git clone https://github.com/henkosch/magic-fairy-tree.git
    cd magic-fairy-tree
    node server.js

Windows asks whether Node.js may use the network: allow it on private networks, or no phone and no lights get through. Then open <http://localhost:8765>. It plays on a simulated tree, so you can look around first. When you are ready, the page searches your network for the lights, lets them blink so you see which is which, and asks how they are wound.

The [installation guide](docs/install.md) goes step by step, also without git and also with Docker, and shows how to let it start by itself. Real lights have been played from Windows so far; on a Raspberry Pi and a Mac at home you may be the first, and we would love to hear how it went. To put a password on it, read [Safe at home](docs/security.md).

## Which lights work

| Lights | How well tried |
|---|---|
| **Govee H80C4** | Two strings of 200 LEDs, run from a Windows computer, on the tree this was made for. |
| Other Govee strings that offer *LAN control* in the Govee app | They should understand the same language. Nobody has told us yet. |
| WLED, Twinkly and others | Not yet. The place for them is ready: a driver is one file, and [this guide](docs/drivers.md) helps to write it. |

Do yours work, or not? Either is worth [a short note](https://github.com/henkosch/magic-fairy-tree/issues/new/choose): this table grows only from that.

## Show it your own tree

At first the effects play on a made-up tree with strings wound roughly like yours, and that is already pretty. But the lights hang on yours in their own way. Film the blinking tree with your phone from three or four places, and the program works out where each light is. About ten minutes, no special equipment, no AI; the computer needs a free program, [ffmpeg](https://ffmpeg.org), to read the videos: [Measuring your tree](docs/scanning.md). The tree in the demo is a real one, measured like this.

## Make your own effect

- **Without code:** in the effect lab on the page you lay bands, ribbons, falling snow and sparkles over each other, each with its own colours and pace, and see it on the tree at once. "Surprise me" makes the start for you. The [demo](https://henkosch.github.io/magic-fairy-tree/) has the lab too.
- **In the browser, with code:** the effect editor shows what you write on the tree while you type. A tutorial begins with a single colour, and you can look into the code of every effect. The demo has it, too.
- **With an AI, or by hand:** an effect is a small function: the time goes in, a colour for each light comes out. Tell an AI what you would like to see; a guide written for it does the rest. [Your own effects](docs/effects.md) shows how.
- **From other trees:** the program can read the coordinates and animation tables that people make for [Matt Parker's tree](https://github.com/standupmaths/xmastree2021), and Pixelblaze maps. So far only from code, not from a button on the page.

How it all fits together is in [the map of the code](docs/architecture.md).

## Lend a hand

A sentence about your lights, a better translation, a new effect, a driver: all of it is welcome. [How to contribute](CONTRIBUTING.md) is short. What changed in which version is in the [changelog](CHANGELOG.md).

## Thanks, and the small print

- The 3D tree is drawn with [three.js](https://threejs.org) (MIT licence). The effect editor uses [CodeMirror](https://codemirror.net) (MIT licence). The letters are [Inter](https://rsms.me/inter/) and [Fraunces](https://github.com/undercasetype/Fraunces) (SIL Open Font License). All of them are shipped with the program, their licences beside them in [web/vendor](web/vendor).
- One of the ready-made trees is Matt Parker's of 2021; its coordinates come from [his repository](https://github.com/standupmaths/xmastree2021) (MIT licence).
- This is a hobby project. It is not made, checked or supported by Govee or by any other maker of lights; their names belong to them.
- The program itself is under the [MIT licence](LICENSE): use it, change it, pass it on.
