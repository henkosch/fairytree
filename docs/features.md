# What the program can do

[Magyarul](features.hu.md)

The complete list, for the question "can it do this?". How each thing is done is in the [user guide](guide.md).

**What was tried:** all of it with simulated lights. On a real tree it ran with two Govee H80C4 strings, from Home Assistant and from Windows. Where an entry says *simulated only*, nobody has tried it with the real device yet; the [list of supported lights](../README.md#supported-lights) says the same for each kind. If you do, please [tell us](https://github.com/henkosch/fairytree/issues/new/choose).

**Contents:** [Watching and choosing](#watching-and-choosing) · [Colours and tempo](#colours-and-tempo) · [Favourites and groups](#favourites-and-groups) · [Timetable and night](#timetable-and-night) · [Music](#music) · [Own effects without programming](#own-effects-without-programming) · [Own effects with programming](#own-effects-with-programming) · [Setting up and measuring](#setting-up-and-measuring) · [Several strings and trees](#several-strings-and-trees) · [Home Assistant](#home-assistant) · [Phones, computers and languages](#phones-computers-and-languages) · [Safety and privacy](#safety-and-privacy) · [Running it](#running-it) · [Kinds of lights](#kinds-of-lights) · [What it cannot do](#what-it-cannot-do)

## Watching and choosing

- There are 86 effects: 45 calm ones, 35 for parties and 6 dim ones for the night.
- The effects are made for the shape of the tree: they know where each light hangs, not only its place along the wire.
- Every effect has a card with a short video and a story of a sentence or two.
- The cards can be filtered by mood: calm, party, night. One button shows those that move to music.
- The search looks through names and stories, also without accents and with one slip in a word.
- A tree in 3D shows what the real tree is playing; it can be turned and zoomed, and fills the screen if you like.
- The 3D picture can be paused or hidden while the real tree plays on.
- An effect can be looked at on the screen only, without changing the real tree.
- Two arrows lead back to what was on before, and forward again.
- The lights can be switched off and on, and dimmed from 100% down to 5%.
- One effect fades softly into the next.
- When somebody changes the effect on another phone, your page follows.
- There are 11 sample trees of other shapes and sizes to see an effect on, and you can make up to 20 of your own, each with up to 1000 lights.
- The light in the room around the 3D tree can be made stronger or weaker.
- A link shares an effect with its colours, its tempo and the sample tree; it opens in the online demo, and nobody can control your tree with it.
- The page records videos of 7 seconds of the 3D tree. Needs a recent browser.
- The [online demo](https://fairytree.app/play/) has the effects, the music, both ways to make your own, favourites and sample trees, without installing anything.

## Colours and tempo

- The colours, the tempo and the most useful numbers of an effect can be changed, and every change shows at once, also on the real tree.
- An effect can be started in another random arrangement.
- One button brings the original settings back.
- Your version can be saved under a name of its own; it gets a card, and the original stays as it was.
- A saved version can be changed, renamed, copied and deleted.
- A video you record of a saved version becomes the video of its card. Needs ffmpeg on the computer that runs the program.

## Favourites and groups

- A star on the card makes an effect a favourite.
- Besides the favourites there can be groups of your own; three are ready to begin with, for quiet hours, parties and the night.
- An effect can be in several groups, and effects of your own can be in them, too.
- The effects of a group can take turns by themselves, another one every 2 to 3 minutes in random order.
- While they take turns, the page shows how long it is until the next one, and a button brings it at once.
- An effect you choose yourself meanwhile gets a full turn, and then the group goes on.

## Timetable and night

- Each part of the day can have its own group, its own effect or darkness, on the days of the week you choose.
- Each entry has its own brightness, and for a group how often the effect changes, or that it stays the same.
- A ready example of a usual day can be filled in and changed.
- What you choose by hand stays until the next entry begins, or until you go back to the timetable with a button.
- The timetable can be switched off without losing it.
- Changes to dim light, and from one night effect to another, take about 15 seconds, so nobody is startled.
- Whoever switches the tree on at night, while the timetable keeps it dark, gets dim light and not full brightness.
- If two people change the same entry at the same time, the page says so, and neither entry is lost.
- The timetable goes by the clock and the time zone of the computer that runs the program.

## Music

- There are 10 effects that move to music: *Stones in the Water*, *Poking the Fire*, *Three in the Wind*, *Marble Run*, *Lantern Choir*, *Sheets of Light*, *Columns of Sound*, *The Bass Returns*, *Mirror Ball* and *Swinging Planes*.
- They are effects like all others: with favourites, groups and the timetable, in your own colours, in Home Assistant, and as code to look into and change.
- They follow what the microphone of a phone or computer hears, and while none listens, a made-up rhythm. The microphone needs a page over https, for example by Home Assistant Link, or a browser on the computer that runs the program; the page says what works for you.
- They get used to your room and to loud or soft music by themselves; the sensitivity shifts that a little.
- They can stay on the screen, or play on the real tree as well; that was tried with a phone and a real tree.
- A separate microphone device can take the place of the phone: a Home Assistant Voice PE with our addition to its firmware, or an ESP32 with WLED (the latter *simulated only*). It was tried with one Voice PE and a real tree. [How it is set up](music.md)
- With such a device they move with every sound while no page is open, and go on softly in silence.
- You can choose which microphone listens: one of those of the phone or computer, or for each tree one of the microphone devices in your home.
- Small bars show live what each microphone hears, in the music panel and on the picture of the tree, so you see whether it works.
- The 3D tree also shows what a microphone device or another light program is playing on the real tree.
- LedFx, xLights and other light programs can play on the tree by DDP (*simulated only*). It is off until you switch it on. [How it is done](programs.md)
- When the other program stops, your effect comes back by itself.
- **Light shows:** the tree plays a show written to one song, every scene at its moment, and phones, tablets and computers play the song together, as many as you like. The page shows each show as one picture, with a line on it that you can move to any place. One can be louder or begin earlier than another, for wireless loudspeakers are late; the page can measure that with beeps. The show is a small text file that an AI can write, too, and films of your own can be in it, wrapped round the tree (*simulated only*). [How it is done](light-shows.md)

## Own effects without programming

- The effect lab puts an effect together from layers, up to 8 of them.
- There are 15 building blocks: *Background*, *Shimmer*, *Bands*, *Ribbon*, *Northern lights*, *Rings*, *Waves*, *Travelling lights*, *Candles*, *Windows and lamps*, *Fire*, *Snow and lanterns*, *Stars*, *Sparkle* and *Beat*.
- Every layer has its own colours, speed, size and strength, and a way to mix with those below: added, covering, as coloured glass or as a mask.
- Layers can be moved, copied, hidden and deleted, and every step can be undone.
- You can begin empty, with one of 8 templates, or with a surprise put together by chance.
- One of 8 palettes gives the whole effect other colours at once.
- What you have not saved waits for you in the same browser.
- An effect made of layers can be passed on as a link or as a file; it holds settings only, no program.

## Own effects with programming

- The effect editor is for effects in JavaScript, and shows them on the 3D tree while you type.
- A tutorial leads through 9 steps with small tasks, and ticks each one when it is solved.
- There are 11 examples, and the program of every built-in effect can be opened as a copy.
- The editor completes and explains the helper functions, has a colour picker, and names the line of a mistake.
- A check measures whether an effect flashes, has enough dark places, moves and is fast enough.
- An effect can be tried on the real tree while you write it, and the tree goes back when you leave.
- A program can be passed on as a link or as a file.
- To keep it on the real tree, you copy the file into the folder `data/effects`; a few seconds later it has a card.
- If a file has a mistake, the page says which and on which line, and the tree goes on with what worked.
- A [guide for AI assistants](../AGENTS.md) lets an AI write an effect from a description in words, and two commands let it check and draw the result.

## Setting up and measuring

- The program runs without any lights, on a simulated tree.
- The page searches the network for lights; those it cannot find are added by hand, and it asks only for what their kind needs.
- A string can blink, so you see which one it is.
- You say roughly how the strings are wound, or choose the sample tree most like yours, and the effects fit the tree roughly.
- Phone videos from 3 or 4 sides measure where every light hangs, in about 10 minutes. Needs ffmpeg, a dark room, strings that go round the tree, and about 15 lights at least.
- The page judges each video, says where to film from next, and shows on the 3D tree which lights were seen well.
- Without a phone you can mark the turns of the strings by hand.
- The map from before can be brought back.
- Positions that were measured in 3D in the lights' own app can be taken over, as with Twinkly (*simulated only*).
- The look of the 3D tree can be made like yours: the kind of fir, baubles, height, and width until it is measured.

## Several strings and trees

- A tree can have up to 50 strings with up to 2000 lights each, and 5000 in all.
- The strings of a tree can be of different kinds, and play one picture together, in step.
- One installation runs up to 10 trees.
- Every tree has its own strings, map, look, effect, brightness and timetable; favourites, groups and effects of your own are shared.
- One choice can play the same effect on all trees in step.
- A string can be moved from one tree to another.
- A timetable can be copied from another tree.

## Home Assistant

- The whole program can run as an app of Home Assistant OS, with the page in its side bar and its sign-in. Needs a 64-bit processor.
- Every tree can appear there as a light with on and off, brightness and all its effects. Needs an MQTT broker and Home Assistant 2024.11 or newer; it is off until you switch it on, and works wherever the program runs.
- Home Assistant also shows what plays, who decided that, and a picture of the effect; and it has the favourite groups, the next effect, the timetable, and whether all strings answer. There is a [card for the dashboard](home-assistant.md#a-card-for-the-dashboard) to paste.
- An automation can ask for an effect or a brightness for a moment, from a second to an hour. Then everything is as it was, also colours that were not saved, a group, the timetable, or lights that are off. A blueprint does it without typing.
- Automations can use all of that; the [guide](home-assistant.md#example-automations) has examples for dusk, midnight, a door bell, a film, a music player and a string that is gone (*tried in tests only*).
- As an app, the backups of Home Assistant include your settings.
- The connection to the broker can be encrypted (*simulated only*).
- Other programs that speak MQTT, such as Node-RED, can control the tree the same way. [The topics](contracts/mqtt.md)

## Phones, computers and languages

- The page works in the browser of any phone, tablet or computer in your home network, and there is nothing to install on them.
- Several people can use it at the same time.
- On a phone the switch and the brightness stay at hand while you scroll.
- The page speaks 3 languages: English, German and Hungarian. In German the effect editor is still in English.
- The guides are in English and Hungarian.
- The page takes the language of your browser, and you can choose another one.
- The buttons and controls work with the keyboard, too.
- The videos on the cards stay still if your device asks for less motion.
- After an update an open page loads itself anew.

## Safety and privacy

- Effects that flash fast are marked on their cards; of the 86 these are 18.
- One switch keeps everything that flashes off the tree, whoever asks for it: by hand, by timetable, from Home Assistant, from other light programs, and in effects of your own. Those that move to music stay, with soft swells instead of beats. It is a help, not a medical guarantee.
- The page can have a password of at least 8 characters, set on the page or with a command, which also takes it away if you forget it.
- In Home Assistant only those who have signed in there can open the page, unless you open it to the home network.
- Everything runs at your home: there is no account and no cloud, and the program sends nothing to the internet.
- The sound of the microphone is worked out in the browser, not recorded and not sent on.
- An effect somebody else wrote as a program runs locked in, and one from a link does not start before you say so. No such lock is perfect. [What it keeps out](security.md#effects-written-by-others)
- The log holds no addresses and no ids of your lights, so you can send it to others.

## Running it

- It runs in Home Assistant OS, on Windows, Linux, Raspberry Pi and Mac, and in Docker on Linux. On Linux, Mac and in Docker it was only checked with simulated strings.
- Without Home Assistant or Docker it needs Node.js 22.15 or newer, and once the internet, for [the packages](install.md#good-to-know) of the server.
- One command makes it start with the computer and again after a crash; the same command shows how it is, and removes it. [Installation](install.md#good-to-know)
- After a power cut or a Wi-Fi failure it finds the lights again by itself, also at a new address.
- Settings survive a power cut, also one in the middle of saving.
- If a string does not answer or is dark for another reason, the page says which one and why.
- The number of pictures a second can be set between 10 and 30, for slow computers and weak Wi-Fi.
- Lights that are switched off here are switched off in their own app, too (Govee; WLED and Twinkly *simulated only*), also after a power cut. Whoever switches one on there sees it go off again after some seconds.
- When the program ends, Govee strings glow faintly, or stay off if the tree was off; WLED and Twinkly go back to what they do by themselves, or stay off, and the others go dark.
- After a power cut, or if the computer freezes, a Govee string glows faintly, not at its brightest: it gets such a colour when the program starts.
- All settings can be saved to one file and restored, also on another computer, and a restore can be undone; the page's password and the Home Assistant connection are not in it.
- Everything personal is in one folder, so a copy of it is a complete backup.
- `node tools/show.js` changes the effect from the command line, as long as the page has no password.
- Scripts can use the same HTTP requests as the page. All of them are described in [openapi.json](api/openapi.json), which programs can read, too; `npm run api-docs` shows it in a browser, where each can be tried out.
- It can stand behind a reverse proxy with a name of its own and encryption. [How](security.md#behind-a-reverse-proxy)

## Kinds of lights

Only Govee has been tried on real lights, with two H80C4 strings. All others: *simulated only*.

| Lights | How they are added | Good to know |
|---|---|---|
| Govee | The search finds them | Needs LAN Control in the Govee Home app. On a string of more than 255 lights neighbours share a colour. Of [some models](drivers.md#govee-strings-of-more-than-255-leds) only a part lights up |
| Twinkly | The search finds them | Set up in the Twinkly app first, which has to be closed while the tree plays |
| WLED | The search finds them | Its brightness is left as you set it there |
| Art-Net controller | The search finds those that answer | |
| DDP controller (Falcon, ESPixelStick, ...) | By hand | |
| E1.31 (sACN) controller | By hand | |
| LEDs wired to this Raspberry Pi | By hand | WS2812 or APA102, one string; not in Home Assistant or Docker |
| Simulated string | By hand | Shines on the screen only |

- The order of the colours can be changed for controllers and LEDs that show red as green.
- Another kind of lights takes one file, in your own data folder if you like; there is a [template and a guide](drivers.md).

## What it cannot do

- It cannot control lights that only have Bluetooth, a remote control or a cloud: they have to take pictures over the home network, or hang on the Raspberry Pi.
- It cannot give different effects to the strings of one tree; for that, make two trees of them.
- It cannot set the colour of a single light by hand, and Home Assistant has no colour wheel for the tree: colours belong to effects.
- It cannot light RGBW LEDs over Art-Net, DDP or E1.31, or wired to the Raspberry Pi: there every LED gets red, green and blue only.
- It cannot show readable text, photos or videos on the tree.
- It has no editor for [light shows](light-shows.md) to a song: they are written as a text file. xLights has one, and can play on the tree.
- A tree follows only one microphone at a time.
- The timetable knows days of the week and times, but no dates and no sunset; automations of Home Assistant do.
- It has one password for everybody, with no users and no different rights.
- It has no encryption of its own and must not be opened to the internet directly; from outside, use Home Assistant or a VPN.
- It cannot take in a single effect written as a program through the page: you put the file on the computer yourself. Such effects only come along when all settings are restored from a file.
- It is a web page, and there is no app in the app stores.
- It cannot measure strings that hang up and down.
