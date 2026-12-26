# Light shows

[Magyar változat](light-shows.hu.md)

A light show is written to one song: every scene has its moment in the music. The tree plays it to within a thirtieth of a second, always the same, and phones, tablets and computers play the song, as many of them at once as you like.

**How far this was tried:** with made-up strings, and with pages on one computer. With real phones, wireless loudspeakers and in a real room nobody has tried it yet. If you do, please [tell us how it went](https://github.com/henkosch/fairytree/issues/new/choose).

## What you need

A folder for each show, in the folder `shows` of the [data folder](install.md#updates-backups-and-your-files): its name is that of the show, and in it are

- `show.json`, a small text file that says which effect is seen from when on,
- the song, best as an mp3, and
- films of your own, if you like.

There is no editor for it on the page yet. The file is simple enough for an AI to write: give it [the description of the format](contracts/light-shows.md), [the list of effects](contracts/effects-list.md) and the song's moments that matter to you, and tell it what you would like to see. Look at the result, say what should be different, and let it try again. If you have the program's own folder on your computer, the AI can check its work there itself, and look at it as a picture.

**Films of your own.** A scene can show a film instead of an effect: pictures you have drawn, or that a program or an AI has made. It is wrapped round the tree like paper round a pillar, and its middle faces the room. Small ones are enough, 64 x 96 pixels, with large and simple shapes. An ordinary video works, too, but not much of it can be recognised on a few hundred lights. For films, and for effects that move to the song, the computer needs [ffmpeg](install.md). [What else to know](contracts/light-shows.md#a-film-of-your-own)

Only use music that you may use. In your own living room that is nobody's business, but a film of it on the internet is.

## Play it

**My effects → To one song** lists all shows, each with a picture of the whole of it: the time goes from left to right, the tree from the bottom to the top. The first time that has to be made for your tree, and can take a minute or two; it is made again if you change the show or measure the tree anew. If there is a mistake in the file, the list says where.

The button beside the picture starts a show, and lets it stand still. A white line goes across the picture while it plays. Move it, or touch the picture anywhere, and the tree shows every place as you pass it. The music is silent meanwhile; when you let go, both go on from there, on all devices.

You can do the same with a show that is not playing: the tree shows the place where you leave the line, and waits. Press play to go on from there, or **Stop** to get back what was on. If you do neither, it comes back by itself after ten minutes.

It covers what is on, and afterwards the tree goes on with that. Whatever you choose meanwhile ends the show. A group whose effects take turns waits until then.

The arrows **‹** and **›** beside the name of what plays know light shows, too: **‹** leads back to what was on before the show. If you come back to a show with them, it stands still where you left it, so no music starts by surprise; the button beside its picture plays it.

If you chose never to play flashing effects, a show that flashes is not played, and the page says at which second it would.

## The music

On every device that is to play the music, open the same page and press **Play the music here**. Then start the show anywhere: they all begin together. One that comes later comes in at the right place.

- Keep the page open and the screen on. A phone that goes dark falls silent, and over plain http the page cannot keep it on.
- Bluetooth loudspeakers are connected to the phone or computer as usual.

## If the loudspeakers are not together

Loudspeakers on a wire are together by themselves. Wireless ones are often late, and then you hear an echo. For each device the page has two sliders, and you can set all of them from one place:

- **Late by:** so much earlier the device begins. Move it until the echo is gone.
- **Volume:** so that none drowns the others.

Each device remembers both.

**The page can measure both, too.** Lay a phone where you usually listen, turn the devices to their usual volume, and press **Measure delay and volume** there. They beep one after the other, and the phone listens. The quickest counts as on time, so at least one of them should play through a loudspeaker of its own or on a wire. For the microphone the page has to be open over https, as for [effects that move to music](guide.md#effects-that-move-to-music); without that the sliders remain.

If all of them play equally late, there is no echo, but the music comes behind the lights: then give every one of them the same delay by hand.
