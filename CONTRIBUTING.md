# How to contribute

[Magyarul](CONTRIBUTING.hu.md)

You do not have to write code to help.

## Tell us about your lights

Which model do you have, and does it work? One sentence is enough, and "it does not work" helps just as much. There is [a form](https://github.com/henkosch/magic-fairy-tree/issues/new/choose) for it. Please leave out the addresses and ids of your devices. The log at `http://localhost:8765/api/log` leaves them out by itself, so it can be copied as it is.

## Report what went wrong

What did you do, what did you expect, what happened instead? The same form asks for the rest.

## Improve the texts

All texts of the page are in `web/locales`, a folder for each language. A new language is a copy of `web/locales/en`, translated, and a line in `web/app/i18n.js`. Translate the stories as stories, not word for word. The tests tell what is missing.

## Write code

    git clone https://github.com/henkosch/magic-fairy-tree.git
    cd magic-fairy-tree
    npm test
    node server.js --no-players

There is nothing to install: the program uses no packages. With `--no-players` it only shows the page and leaves all lights alone.

- [The map of the code](docs/architecture.md) says what is where, and which agreements the parts keep.
- For new lights: [drivers.md](docs/drivers.md). For new effects, and for an AI that helps you: [AGENTS.md](AGENTS.md).
- Before larger work open an issue, so that two people do not do the same.
- Keep it simple and readable. Comments say why, in plain English. No packages, please.
- `npm test` has to pass. It needs no lights and no internet.
- If you change a document that has a Hungarian twin (`.hu.md`) and do not speak Hungarian, say so in the pull request, and somebody will help.
- Nothing private belongs into the repository: `npm run privacy` looks for addresses and device ids.

If the page looks different afterwards, `npm run pictures` takes the pictures of the README and the user guide again, and `npm run clips` the videos on the cards.

## Be kind

People of all ages and from everywhere put lights on their trees. Be friendly and patient, and assume that others mean well. Whoever insults or bothers others is asked to stop, and has to leave if that does not help.
