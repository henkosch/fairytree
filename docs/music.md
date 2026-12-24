# A separate microphone device

[Magyar változat](music.hu.md)

The tree can follow music without a phone: a small device with a microphone stands near the loudspeakers and tells the tree what it hears. While it sends, the [effects that move to music](guide.md#effects-that-move-to-music) follow it. The device belongs near the loudspeakers; where the tree stands does not matter.

**You do not need any of this for the tree itself.** Without any microphone these effects move to a made-up rhythm, and to try them with music, the microphone of a phone or computer is enough: [Effects that move to music](guide.md#effects-that-move-to-music).

**How far this was tried:** on one evening with one Voice PE (the variant with 8 MB, ESPHome 2026.12), music from a phone's loudspeaker and a real tree. Since then the tree gets used to a room by itself, and the Voice PE listens to the untouched sound; both are hardly tried yet. How well the wake word works beside it was not looked at. An ESP32 with WLED was only pretended. If you try it, please [tell us how it went](https://github.com/henkosch/fairytree/issues/new/choose).

## Which devices

| Device | What it needs |
|---|---|
| [Home Assistant Voice Preview Edition](#home-assistant-voice-pe) (Voice PE) | our addition to its firmware, by ESPHome |
| [ESP32 with a microphone](#esp32-with-wled) | WLED, version 0.15 or newer; no addition of ours |
| [Other senders](#other-senders), such as Music Assistant | only their own settings; none tried yet |

The device and the computer that runs the tree have to be in the same home network. The best place is near a loudspeaker, but not touching it.

## Choose it

On the page press the button with the note above the cards and then **Music and microphone**, or go to **Settings → Music**. Choose one of the effects there, and then **A separate microphone device**. The page says whether a device can be heard, and whether it hears something. There is nothing to switch on: as long as a device sends, the effects that move to music follow it.

**Does it work?** Eight bars show live what the device hears, from the deep notes to the high ones. They move whichever effect is on, so you can try the device first:

- **Nothing arrives:** the bars are flat and grey. [What to do](#if-nothing-comes)
- **Quiet:** they stay low, but they are there: the device works.
- **Hears something:** they jump with the sound, and the lights follow it.

The tree gets used to your room by itself: it learns how quiet it is there and how loud your music is just now, wherever the device stands and whatever you play. A few seconds after the music got much louder or softer the lights use their whole range again. After some seconds a fan or a cooker hood is silence to it. The **sensitivity** in the middle is right for nearly everybody. Further up a sound has to stand out less from what is always there, further down more.

If several devices send, each has bars of its own: clap beside one, and you see which it is. While the lights follow a microphone, the picture of the tree has a button with tiny bars, too; it leads to the choice of the microphone.

- It belongs to the tree and not to your phone: it goes on when the page is closed, and after a power cut.
- The effect moves with everything the device hears, music or not, and in silence it goes on softly. If nothing comes from the device for a second and a half, the effect glides over to a made-up rhythm.
- All other effects do not care about the device. While one of them is on, the tree does not even listen.
- The 3D tree on the page shows the same as the real one meanwhile, about at the same moment.
- If you chose never to play flashing effects, the beats become soft swells.
- People who talk move it, too. If that is too much, lower the **sensitivity**.

**If you have several devices:** under **Which device?** choose the one that this tree is to follow. Every device that was heard in the last ten minutes is in the list. A Voice PE is called there as it came into Home Assistant, for example *Home Assistant Voice 0a1b2c*; an ESP32 with WLED is shown with its address. With **Whichever can be heard** the tree follows the first that sends, until nothing has come from it for three seconds; a phone or computer that listens goes first. If you chose one, that goes first, and if it is off, the tree does not go over to another one: the effect has its made-up rhythm, and the page says so. If you have several trees, each can follow another device.

**The microphone of a computer** can do it, too: open the page in a browser on that computer, choose **This device** there and leave the page open. Browsers allow that only over https, or on the very computer that runs the program: [what works](guide.md#effects-that-move-to-music). The program itself does not listen to the microphone of the computer it runs on.

**From Home Assistant:** if the tree is [connected with it](home-assistant.md), the effects that move to music are in the list of its light like all others. So an automation can choose one when your music player starts, and bring back the timetable when it stops.

## Home Assistant Voice PE

You need the ESPHome Device Builder, an app of Home Assistant, and a Voice PE with ESPHome 2026.12 or newer.

What to know before:

- Once you have taken control of the Voice PE, you install its updates in the ESPHome Device Builder, with **Update**. If Home Assistant offers one for the Voice PE all the same, that is the official firmware: installing it takes our addition out again. The wake word and everything else work as before. The way back is [below](#back-to-the-original-firmware).
- **There are two variants of the Voice PE**, with 16 MB and with 8 MB of memory for the firmware, and each needs its own. With the wrong one it would most likely not start any more. ESPHome Device Builder writes the right line into the configuration by itself, so **never change that line, and never copy one from elsewhere**. If the name of your Voice PE begins with `ha-voice-8mb`, the line has to end in `home-assistant-voice.8mb.yaml`.

1. In Home Assistant open **ESPHome Device Builder**. The Voice PE is shown there as discovered: press **Take control** and follow the questions.
2. Press **Edit** on its card and add the two marked parts. `192.0.2.10` stands for the address of the computer that runs the tree; if the tree runs as an app of Home Assistant, that is the address of Home Assistant.

   ```yaml
   substitutions:
     tree_address: 192.0.2.10        # add this

   packages:
     # The line that is there already stays exactly as it is, and this one comes below it:
     tree_music: github://henkosch/fairytree/packaging/voice-pe/voice-pe-music.yaml@main
   ```

   If there is a part `substitutions:` or `packages:` already, add only the line in it.
3. Press **Install**, then **Wirelessly**. The first time that takes some minutes.
4. In Home Assistant open the device of the Voice PE under **Settings → Devices & services → ESPHome** and switch on **Send music to the tree**. It is off until then, and off means that nothing is worked out and nothing is sent. If it goes back to off by itself, the Voice PE has too little free memory; its log says so.
5. On the page of the tree choose the device, as [above](#choose-it).

Good to know:

- **It sends no sound**, only how strong 16 bands of pitches are, fifty times a second.
- **The Voice PE cleans the sound for speech, and to that music is noise.** So while the switch is on and nobody speaks with it, the tree gets the sound as the microphone hears it, by the channel of the voice assistant. With the wake word or the button the assistant has its channel back at once, and until it has finished, the tree hears nothing. The wake word has a channel of its own, which stays as it was. This way is new and hardly tried yet.
- The tree hears everything the microphone hears: also what the Voice PE itself plays, and people who talk.
- If Home Assistant is set to check the wake word of the Voice PE once more, the assistant always needs its channel. Then the tree gets the cleaned sound, in which there is much less of the music.
- With the switch on its side, or muted, it hears nothing, and so the tree does not either.
- If loud music is never louder on the tree than soft music, add `tree_music_gain: "8"` to the substitutions; if quiet music is not heard, `"32"`. While the tree hears something, the log of the Voice PE says every half minute how loud the loudest was. If samples were cut off, it is too much.

### Back to the original firmware

The simplest way, for both variants: delete the two lines and install again. Then it is the official firmware, still under your control.

To give the control back, too:

1. **If the name begins with `ha-voice-8mb`:** in Home Assistant install the update that is offered for the Voice PE. Do not use the installer of the next line: it has only the firmware for 16 MB.

   **Otherwise:** connect the Voice PE to a computer with a USB-C cable that carries data, open [the installer of the Voice PE](https://esphome.github.io/home-assistant-voice-pe/) in Chrome or Edge and follow it.
2. In the ESPHome Device Builder delete the device, and if it is discovered again, choose **Ignore**. Then its updates come by themselves again.

## ESP32 with WLED

An ESP32 with a digital microphone, for example an INMP441, and [WLED](https://kno.wled.ge) listen just as well. It needs no lights of its own. WLED describes [the parts and the wiring](https://kno.wled.ge/advanced/audio-reactive/).

1. Install WLED and connect it to your Wi-Fi.
2. In WLED open **Config → Usermods → AudioReactive**: switch it on, choose your microphone and its pins, and set the automatic gain (**AGC**) to *Normal*. Restart the ESP32.
3. In the same place, under **Sync**, leave the port at 11988 and choose the mode **Send**.
4. On the page of the tree choose the device, as [above](#choose-it).

WLED calls to the whole network. If the computer of the tree is on another network than the ESP32, for example behind a guest Wi-Fi, that does not get through.

## Other senders

The tree follows whatever sends WLED's *UDP Sound Sync* at port 11988, and that need not be a device with a microphone. **We have tried none of these yet;** if you do, please [tell us how it went](https://github.com/henkosch/fairytree/issues/new/choose).

- **[Music Assistant](https://www.music-assistant.io/plugins/wled-audio-sync/)** has a plug-in called *WLED Audio Sync*, still experimental there. It sends what it plays, straight from the music, so nobody who talks disturbs the lights. Leave the port at 11988.
- **The [WLED app](https://github.com/Moustachauve/WLED-App) on Android** can send what the phone hears. In its settings switch on *Sound Sync (Beta)*, and choose *Multicast*.
- **[SR WLED audio server](https://github.com/Victoare/SR-WLED-audio-server-win)** sends what a Windows computer plays.

On the page of the tree they are in the list like an ESP32 with WLED, with their address.

## If nothing comes

| What the page says | What to do |
|---|---|
| Nothing comes from a microphone device | Is the device switched on, and its sending? A Voice PE has a switch for it, *Send music to the tree*. Is the address right? Has it changed? Give the computer of the tree a fixed address in your router. With Docker the computer's own network is needed (`network_mode: host`), as in our `compose.yml` |
| The chosen device cannot be heard just now | Is it switched on, and its sending? If you want another one, choose it from the list. A device with WLED that has got another address is a new one for the tree: give it a fixed address in your router |
| A Voice PE has only an address in the list, and no name | It has an older version of our addition: install it again in the ESPHome Device Builder |
| The device is there, and it is quiet, although music plays | If the bars stay low, put it nearer to the loudspeaker. If they move and the lights hardly do, raise the sensitivity |
| Another program listens to such devices already | On the computer of the tree another program uses the port 11988, such as LedFx. End it |
| The tree stirs although nothing plays | Lower the sensitivity. With WLED raise the *Squelch* |

Only devices in your own network are heard. More about that: [Security](security.md#a-separate-microphone-device).
