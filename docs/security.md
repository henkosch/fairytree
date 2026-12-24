# Security

[Magyarul](security.hu.md)

The program is made for a home network. **Never open it to the internet directly**, with a port opened on the router: it is not built to stand up to everything that knocks there. To reach your tree from outside, use a VPN into your home (WireGuard, Tailscale, the one in your router).

**In Docker** the commands on this page run inside the container, from the folder with your `compose.yml`:

    docker compose exec tree node tools/password.js
    docker compose exec tree node tools/password.js --remove

## Without a password

Everybody on your network can open the page and change the lights. For most trees that is the fun of it. Other websites cannot, even while you have them open in a browser at home: requests from their pages are refused, and so are requests under a name that is not yours.

It also means that anybody on your Wi-Fi can set the first password and shut you out. That is quickly undone on the computer that runs the tree, in the program's folder:

    node tools/password.js --remove

If your guests are of that kind, set one yourself first.

Whoever can change the lights can also try code on the tree, from the effect editor. That code runs in their browser, in a box that can reach nothing. Only colours come to the computer that runs the tree, never a program, and they are not kept.

## Other light programs

**Settings → Other light programs** lets xLights, LedFx and others play on a tree. It is off until somebody switches it on, for each tree separately, and there is something to know about it: the protocol they use, DDP, has no password and no way to say who sends. While it is on, **every device in your network can light that tree, also if this page has a password.** It can do nothing else that way: only colours are taken, nothing is kept, and nothing is answered.

- Only addresses that exist at home are heard (`10.…`, `172.16.…` to `172.31.…`, `192.168.…`, `169.254.…`, and the computer itself). That is no protection if you open the port on the router, so do not: some routers hide where a packet comes from.
- If far more arrives than a light program sends, nobody listens for some seconds.
- If nothing may flash, that holds for these pictures too.

## A separate microphone device

**Settings → Music → A separate microphone device** says which [device with a microphone](music.md) an effect that moves to music follows. The program listens to such devices while such an effect is on, and for the bars that show what they hear, as long as somebody has that page open. As above, the protocol has no password: meanwhile every device in your network can make such an effect move as if there were music. It can do nothing else that way.

- No sound arrives, and none is kept: only how strong 16 bands of pitches are.
- Only addresses that exist at home are heard, far too much of it is not, nothing is answered, and what may not flash does not.

## Effects written by others

An effect from the effect lab is only settings. One written as code is a program, and there are two places where it can run:

- **In the browser**, in the effect editor. It is locked into a box that can reach neither the page nor the network, and code from a link does not start before you press **Run**.
- **On the computer that runs the tree**, as a file in `data/effects`. It gets there in two ways: somebody with access to that folder puts it there, or somebody restores [a file with all settings](#a-file-with-all-settings) on the page.

A file in `data/effects` runs in a process of its own that can draw pictures and nothing else. It gets a limited amount of memory and time, and all that is taken from it are colours. If it hangs, the tree goes on with something else.

- **Files and other programs:** two walls. The effect finds nothing in there to reach them with, and Node forbids them to the whole process.
- **The network:** the same two walls with Node 25 or newer. Node 22 and 24 cannot forbid it, so there is only the first one: an effect that got through it could reach your network. `node --version` says which one you have.

**This is a strong lock, not a guarantee.** It is built from what Node offers, and the makers of Node say themselves that it is not meant to stop somebody who knows a flaw in Node and wants to get out. So the rule stays: install only what you trust, and read it first. Keep Node up to date. In Docker there is one more wall around the files, but not around the network: the lights have to be found there.

## A file with all settings

**Settings → Save and restore** makes a file of everything that is set, and takes one back.

- **What is in it:** the addresses and ids of your lights, the names of your trees, your timetable. That is nobody else's business, so keep the file for yourself. The password of the page is not in it, nor anything about the connection to Home Assistant.
- The lights in it can only be at addresses of a home network, as in the setup. So neither a file nor a page can have the program send to somebody on the internet.
- **Restore only files you made yourself.** The file is checked before anything is changed, and it cannot reach any other folder. Drivers never come in that way, for they run without a lock. But effects written as code do, and what the section above says about them counts here, too.
- **Without a password for the page** anybody on your network can save such a file, restore one, and in that way bring an effect written as code onto the computer that runs the tree. If that is too much, set a password. A website that is open in your browser cannot do it.
- What was set before the last restore is in `before_restore.json` in the data folder.

## With a password

Set it on the page, under **Settings → Password** (at least 8 characters). Or on the computer that runs the tree:

    node tools/password.js

It counts at once, also while the server runs. Then nobody sees or changes anything before signing in. Every browser stays signed in for a year; a new password signs all of them out. **Sign out** counts for that one browser: if a device is lost, set a new password.

    node tools/password.js --remove

takes it away, which is also the way out if you forget it. If your settings are not in `data/`, add `--data FOLDER`; the tool says which folder it uses.

If `settings.json` and its copy are both damaged, the page stays closed and says so, because nobody can tell whether there was a password. The same two commands repair it. The lights go on meanwhile.

Only a hash of the password is kept. But on the way from the browser it travels as it is, because the page has no encryption of its own: do not use one that you use elsewhere. For encryption put a reverse proxy in front.

## As an app of Home Assistant

Then the page is opened in Home Assistant, by everybody who has signed in there, administrator or not, and nobody else reaches it. The app shares the network of the computer, because it has to find the lights; so other apps that do the same could ask it. They are told only that the program is running, and everything else is refused. A password of its own is not asked for on that way. If the app's setting *The page also without Home Assistant* is on, everybody on your network can use port 8765 as well, and what this page says about that counts there. So set a password under **Settings → Password**. The page in Home Assistant is never locked by it: there you can always change or remove it. The commands on this page cannot be used in the app, and are not needed.

## Home Assistant and MQTT

The connection is off until you switch it on, and then it goes only to the address you gave.

- **Whoever may write to your broker can control the tree,** also if the page has a password. They can choose what plays, no more: no settings, no files, no effects of their own.
- **The broker's password** has to be kept as it is, in `mqtt.json` in the data folder, and in its copy `mqtt.json.bak`. The page never shows it and the log never has it. If somebody enters another address, port or encryption, it has to be given again, so nobody can have it sent to themselves. Still, give the tree [a user of its own](home-assistant.md#setting-it-up).
- **Without encryption** it travels over your network as it is. With TLS it is only sent to a broker whose certificate is trusted.
- Without a password for the page, anybody on your network can switch this connection on and off, as everything else.

## Behind a reverse proxy

A reverse proxy gives the page a name of its own and encryption. The server answers under addresses, names without a dot (`raspberrypi`), names that exist only at home (`.local`, `.lan`, `.internal`, `.home.arpa`), and its own name. Any other name is refused, because a website could point its name at your tree. So tell it yours.

- **Without Docker:** add `names` to `data/settings.json`, beside what is there already. If there is no such file, make one with just this. It counts at once.

  ```json
  { "names": ["tree.example.com"] }
  ```

- **In Docker:** in the folder with your `compose.yml`, put this line into a file named `.env`, then run `docker compose up -d`:

      TREE_NAMES=tree.example.com

Such a name counts at the usual ports of http and https. If the page is opened at another port, or under this name only over https, write all of it instead: `https://tree.example.com:8443`. Several are separated by commas; `names` is a list anyway. So a page of another program under the same name can change nothing.

**The proxy on the same computer, without Docker.** For Caddy, in its Caddyfile:

    tree.example.com {
        reverse_proxy localhost:8765
    }

**The proxy in a container of its own.** There `localhost` is the proxy's container, not the computer, so the tree has another name. Make a folder for the proxy with these two files, and start it there with `docker compose up -d`. The first is `compose.yml`:

```yaml
services:
  caddy:
    image: caddy:2
    restart: unless-stopped
    ports: ["80:80", "443:443"]
    # This name means the computer itself, where the tree is.
    extra_hosts: ["host.docker.internal:host-gateway"]
    volumes:
      - ./Caddyfile:/etc/caddy/Caddyfile:ro
      - caddy:/data
volumes:
  caddy:
```

and the second `Caddyfile`:

```caddy
tree.example.com {
    tls internal
    reverse_proxy host.docker.internal:8765
}
```

`tls internal` makes a certificate of its own, for a name that only exists at home; browsers warn about it once. Leave the line out if the name is known on the internet and Caddy can get a real one.

The proxy should say that the browser came over https (`X-Forwarded-Proto`; Caddy does so by itself). Then the cookie of whoever signs in never travels without encryption either.

The name must lead to the computer with the proxy: that is set in your router or your own name server. Behind a proxy all visitors come from one address, so somebody guessing passwords also makes you wait.
