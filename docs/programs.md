# Other light programs

[Magyarul](programs.hu.md)

LedFx, xLights and other light programs can play on your tree, with any lights that this program has a driver for. LedFx turns music into light; xLights plays shows that somebody has drawn to a song. To them the tree looks like a controller that understands DDP, as WLED does.

**Nobody has tried it with the real programs yet.** It was tested with a sender written from the [specification of DDP](http://www.3waylabs.com/ddp/), and the steps below follow the documentation and the source code of the two programs. If something is different on your screen, or if it works, please [tell us](https://github.com/henkosch/magic-fairy-tree/issues/new/choose).

## Switch it on

1. Open **Settings → Other light programs** and switch on **Let other programs play on this tree**. It is off until somebody does that.
2. The page shows what to enter in the other program: the IP address, the port, and the **number of LEDs**. That is the number of all strings of the tree together, for example 400 for two strings of 200.
3. If the other program runs on another computer, the firewall of the computer that runs the tree has to let UDP port 4048 in. On Windows it is enough that Node.js is allowed on private networks.

Every device in your home network can then light this tree, without a password: the protocol has none. More about that is in [Security](security.md#other-light-programs).

## LedFx: light to music

These are the names in LedFx 3; older versions have another page.

1. In LedFx open **Devices** and press **Add a device**.
2. Under **Choose a type** press **DDP**. LedFx cannot find the tree by itself.
3. Enter the **IP address** and the **Number of LEDs** from our page. Leave the port at 4048 and the destination ID at 1, unless our page shows another port.
4. Press **Add device**, open the new light and choose an effect. Take one that needs no sound first, such as **Rainbow**.
5. If it shows on the tree, choose the sound that LedFx listens to under **Audio**, and an effect that follows it.

## xLights: shows drawn to a song

1. Open the **Controllers** tab, press **Add Ethernet**, and select the new line.
2. Set **Protocol** to **DDP** and **IP Address** to the one from our page. Leave vendor and model empty.
3. Switch off **Keep Channel Numbers**. Otherwise xLights counts on from your other controllers, and the tree stays dark or begins in the middle.
4. **Channels** has to be three times the number of LEDs: 1200 for 400 LEDs. If **Auto Size** is on, xLights takes the number from the models that are connected to this controller.
5. Press **Save**.
6. In the **Layout** tab make a model with as many lights as the tree has, in the colour order RGB, and put it on this controller.
7. Switch on **Output To Lights**. **Tools → Test** shows whether the colours arrive.

xLights always uses port 4048. With several trees only the one with this port can be reached from it; each tree has a port of its own, and you can change them on the page.

## In which order the LEDs are

The first LED of the first string is number 1, then comes the rest of that string along the wire, then the second string, and so on, in the order of **Set up your lights**. The other program knows nothing of where they hang on the tree. It sees one long line.

## Who has the tree

- While pictures come in, they cover your show. Below it everything goes on: the timetable, and a group that takes turns. Three seconds after the last picture your show comes back softly.
- One program plays at a time, the one that came first.
- Whoever chooses an effect on the page gets it. The other program has to pause for some seconds before it plays again, or you press **Let it play now** in **Settings → Other light programs**.
- Lights that are switched off stay off, whether you did that or the timetable.
- The brightness of the page counts, too.
- If you chose that nothing may flash, received pictures are watched as well: before the third flash in a second, or a sudden rise of the whole tree, your show comes back. Much of what is made for music flashes.
- The 3D picture on the page goes on with your show. It says that another program is playing and from which address, but cannot show its pictures.

## If nothing happens

**Settings → Other light programs** says what is coming in just now.

| It says | What to do |
|---|---|
| Nothing just now | Check the address and the port in the other program, whether it is playing at all, and the firewall. |
| It sends fewer LEDs than the tree has, or more | Enter the number of LEDs from the page. |
| It leaves out the beginning of the tree | In xLights switch off **Keep Channel Numbers**. |
| Another program already uses this port | Two programs on one computer cannot listen at the same port. Enter another one here and in the light program. |

The music is a little ahead of the light? From the arrival of a picture until it is sent to the lights it takes 10 to 20 ms, seldom more than 40, but the Wi-Fi and the lights themselves add to that. Many music programs can delay the sound a little.
