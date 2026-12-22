# Safe at home

The program is made for a home network. **Never open it to the internet directly**, with a port opened on the router: it is not built to stand up to everything that knocks there. To reach your tree from outside, use a VPN into your home (WireGuard, Tailscale, the one in your router).

## Without a password

Everybody on your network can open the page and change the lights. For most trees that is the fun of it. Other websites cannot, even while you have them open in a browser at home: requests from their pages are refused, and so are requests under a name that is not yours.

It also means that anybody on your Wi-Fi can set the first password and shut you out. That is quickly undone on the computer that runs the tree:

    node tools/password.js --remove

If your guests are of that kind, set one yourself first.

## With a password

    node tools/password.js

asks for one (at least 8 characters). It counts at once, also while the server runs. Then nobody sees or changes anything before signing in. Every browser stays signed in for a year; a new password signs all of them out.

    node tools/password.js --remove

takes it away, which is also the way out if you forget it. If your settings are not in `data/`, add `--data FOLDER`; the tool says which folder it uses.

If `settings.json` and its copy are both damaged, the page stays closed and says so, because nobody can tell whether there was a password. The same two commands repair it. The lights go on meanwhile.

Only a hash of the password is kept. But on the way from the browser it travels as it is, because the page has no encryption of its own: do not use one that you use elsewhere. For encryption put a reverse proxy in front.

## Behind a reverse proxy

The server answers under addresses, names without a dot (`raspberrypi`), names that exist only at home (`.local`, `.lan`, `.internal`, `.home.arpa`), and its own name. Any other name is refused, because a website could point its name at your tree. If you gave your tree such a name, put it into `data/settings.json`; it counts at once:

```json
{ "names": ["tree.example.com"] }
```

For Caddy that is all, with this in its Caddyfile:

    tree.example.com {
        reverse_proxy localhost:8765
    }

Behind a proxy all visitors come from one address, so somebody guessing passwords also makes you wait.
