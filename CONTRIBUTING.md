# How to contribute

[Magyarul](CONTRIBUTING.hu.md)

You do not have to write code to help.

## Tell us about your lights

Which model do you have, and does it work? One sentence is enough, and "it does not work" helps just as much. There is [a form](https://github.com/henkosch/magic-fairy-tree/issues/new/choose) for it. Please leave out the addresses and ids of your devices. The log at `http://localhost:8765/api/log` leaves them out by itself, so it can be copied as it is.

## Report what went wrong

What did you do, what did you expect, what happened instead? The same form asks for the rest.

## Improve the texts

All texts of the page are in `web/locales`, a folder for each language. A new language is a copy of `web/locales/en`, translated, and a line in `web/app/ui/i18n.js`. Translate the stories as stories, not word for word. The tests tell what is missing.

## Write code

    git clone https://github.com/henkosch/magic-fairy-tree.git
    cd magic-fairy-tree
    npm test
    node server.js --no-players

There is nothing to install: the program uses no packages. With `--no-players` it only shows the page and leaves all lights alone.

- [The map of the code](docs/architecture.md) is one page: what runs, what is where, and the words we use. It leads to the agreements between the parts.
- For new lights: [drivers.md](docs/drivers.md). For new effects, and for an AI that helps you: [AGENTS.md](AGENTS.md).
- Before larger work open an issue, so that two people do not do the same.
- Keep it simple and readable. Comments say why, in plain English. No packages, please.
- The tests have to pass, and need no lights and no internet. `npm test` takes a minute. `npm run test:real` starts servers and players and watches the real clock, one file after the other, so it takes some more; `npm run test:all` runs both.
- Documents for people who use the program are in English and Hungarian (`.hu.md`), built alike. If you do not speak Hungarian, say so in the pull request, and somebody will help. What only programmers read is in English.
- Nothing private belongs into the repository: `npm run privacy` looks for addresses and device ids.

If the page looks different afterwards, `npm run pictures` takes the pictures of the README and the user guide again, and `npm run clips` the videos on the cards.

## Look at an effect without a tree

- `npm run check` measures flicker, movement and speed, on any tree: `npm run check -- --tree 1x50,3x100`.
- `npm run sheet -- NAME` draws pictures of it into a PNG file.
- `tests/frames.json` holds fingerprints of what every effect draws on our own tree, so a change that was not meant shows up.

## Be kind

People of all ages and from everywhere put lights on their trees. Be friendly and patient, and assume that others mean well. Whoever insults or bothers others is asked to stop, and has to leave if that does not help.
