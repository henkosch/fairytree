# Measuring your tree with a phone

[Magyarul](scanning.hu.md)

The effects need to know where each light is. Without measuring they play on a made-up tree with as many lights as yours, and that looks fine already. Once your own tree is measured, a flame really climbs, a comet really goes round, and rings are round.

It takes about ten minutes. You need a phone that can film, and [ffmpeg](https://ffmpeg.org) on the computer that runs the tree (it reads the videos). Nothing leaves your home, and no AI is involved. A video is deleted as soon as it is read.

The strings have to go round the tree; strings that hang up and down cannot be measured this way. They need about 15 lights together; below that, mark the turns by hand.

The app for Home Assistant and the Docker image have ffmpeg already. If it is missing, the page says so. To install it: `winget install ffmpeg` on Windows, `brew install ffmpeg` on a Mac, `sudo apt install ffmpeg` on a Raspberry Pi or other Linux.

## Step by step

1. Open the tree's page on your phone, and choose **Settings → Measure your tree**.
2. Turn off the lights in the room. The darker, the better.
3. **Start blinking.** Every light now blinks its own number.
4. Film the tree from three or four places, about 20 seconds from each. First from the front, then from the left and from the right.

   ![The phone in front of the tree, then to its left, then to its right](../frontend/panels/scan/where.svg)

5. **Add videos.** They may be uploaded one by one or all at once. If the phone locks its screen meanwhile, it goes on when you unlock it.
6. A map appears after the first video and gets better with each. The page tells where to film from next, until it says that is enough.
7. Look around the map on the 3D tree. Green lights were seen from two sides or more, so they are right where they are shown. Orange ones were seen from one side only, red ones not at all: those are placed by their neighbours on the string.
8. **Put it on the tree.** If you do not like it, **Back to the earlier map** is one tap away.

## How to film well

![Three phones: the tree cut off, just right, and too small](pictures/scan-frame.svg)

- The whole tree is in the picture, as large as it fits. Do not zoom.
- Hold the phone upright and still. Leaning it on a chair or a shelf is best. A little shaking of the hand is taken out, walking is not.
- From each place at least 20 seconds. With 500 lights or more 30 is better, for the numbers are longer.
- The farther apart the places, the better the depth. There is no need to get behind the tree.
- Draw the curtains. The tree's reflection in a dark window blinks too, and can be taken for the tree.
- Do not move the tree, the strings or the branches between the videos.

## When something is wrong

| It says | What helps |
|---|---|
| Too shaky | Lean the phone on something, and film again |
| The room is too bright | Turn off the lamps and the television, close the curtains, or wait for the evening |
| Part of the tree is cut off | Step back, or hold the phone upright |
| The tree is small in the picture | Step closer |
| Too short | Film for at least 20 seconds |
| No blinking lights in it | Start the blinking first, and keep it on while you film |
| The lights are blinding white | Tick **Dimmer**, and film again |
| The videos do not fit together well | Something moved between them, or a window or mirror showed a second tree. **Start over** with new videos |
| Few lights were clear | Try another place: a branch may be in the way. If the lights look like white blobs on the video, tick **Dimmer** |
| It could be its mirror image | The videos fit two trees, one the mirror image of the other. Look at your tree from the front, follow the string from its first light, and tell which way it goes. If you tapped the wrong one, you can take it back |

One poor video does no harm: what does not fit the others is left out. You can also remove it.

If you change the strings, measure again: the old videos do not count any more. If you only moved a few branches, the map is still good.

## Without a phone

At the bottom of the same page you can mark the turns by hand. One white light burns on the tree. Stand in front, and move it along the string to where the wire passes the middle of the tree, in front. Mark it, go on to the next turn, and so on up to the end of the string. It takes a few minutes for a string. The lights will be a hand's breadth or two from where they really are, which is enough for most effects.

## How it works

Every light shows its number in the binary system, a bit in a quarter of a second, after four flashes that mark the beginning. Each bit is followed by its opposite, so a phone that keeps adjusting to the light does not matter, and a last bit tells most mistakes.

The computer first lays all frames of a video over each other, so a shaking hand does not blur the lights, and reads the numbers. From one video it is not clear how far a light is. But all videos show the same tree, the wire between two lights has a certain length, and it goes round and round. The program winds many trees, with more and fewer turns, one way and the other, looks at them from everywhere, and picks those that would look like your videos. Then it moves all lights and all phones a little, over and over, until everything fits. With good videos most lights end up closer to their real place than half the distance between two lights.

On some strings two or three lights next to each other always show one colour, such as on Govee strings of more than 255 lights. They blink one number together. The program finds the middle between them, and lays them along the wire.

The code is in `server/scan/`. `node tools/check-scan.js` films trees that exist only in the computer, measures them, and prints how far it was off.
