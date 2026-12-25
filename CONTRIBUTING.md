# How to contribute

[Magyarul](CONTRIBUTING.hu.md)

You do not have to write code to help.

## Show your tree

A photo or a video of your tree, or of an effect you like: [here](https://github.com/henkosch/fairytree/discussions/new?category=show-and-tell). Everybody can see it, so look at what else is in the picture, and share it without its place: photos and videos from a phone may carry the address of your home.

## Tell us about your lights

Which model do you have, and does it work? One sentence is enough, and "it does not work" helps just as much. There is [a form](https://github.com/henkosch/fairytree/issues/new/choose) for it. Please leave out the addresses and ids of your devices. The log (in Home Assistant on the app's page, otherwise at `http://localhost:8765/api/log`) leaves them out by itself, so it can be copied as it is.

## Report what went wrong

What did you do, what did you expect, what happened instead? The same form asks for the rest.

## Improve the texts

All texts of the page are in `shared/locales`, a folder for each language, a file for each part of the page. Change what is wrong, run `npm test`, and send it. Translate the stories as stories, not word for word.

## Write code

    git clone https://github.com/henkosch/fairytree.git
    cd fairytree
    npm ci --ignore-scripts
    npm test
    node server.js --no-players

You need Node 22.15 or newer. `npm ci` gets the few packages of the server and the tool behind `npm run lint`; the page, the player and the effects have none. With `--no-players` it only shows the page and leaves all lights alone.

- The folders are the parts of the program: `frontend`, `server`, `player`, `effects` and `shared`. Each has a short `README.md`, and [the map of the code](docs/architecture.md) is one page: what runs, what is where, and the words we use. It leads to the agreements between the parts.
- Before larger work open an issue, so that two people do not do the same.
- Keep it simple and readable. Comments say why, in plain English. Many of ours, and the names of the tests, tell a little story; yours need not, and nobody will ask you to write like that. No more packages, please: Fastify in the server, with the checker of its schemas, is the only one. `npm run lint` finds the usual slips; its tool is only for whoever develops.
- Nobody asks whether something is `undefined`: what may be left out gets a default in the destructuring, or goes through [shared/given.js](shared/given.js). Our own "nothing" is `null`.
- Documents for people who use the program are in English and Hungarian (`.hu.md`), built alike. If you do not speak Hungarian, say so in the pull request, and somebody will help. What only programmers read is in English.
- Nothing private belongs into the repository: `npm run privacy` looks for addresses and device ids.

The tests have to pass, and need no lights:

| Command | What it does |
|---|---|
| `npm test` | the quick ones, about a minute: for while you work |
| `npm run test:real` | starts servers and players and watches the real clock, one file after the other: about half an hour, before you send something |
| `npm run test:all` | both |

`main` changes only by pull requests. The tests run for each of them by themselves, about ten minutes, and it can be merged when the one called `all` is green. If only the landing page or the documents change, the long ones are left out, and it takes about three.

## Add an effect

Try it first as a file of your own, in `data/effects` or in the effect editor of the page: [AGENTS.md](AGENTS.md) says how, and what looks good on a real tree. To let it come with the program:

1. Put the file into the folder of its family, `effects/calm/tide.js` for example, with an `id`: the name of the file. Import the helpers from `'../helpers.js'`, and nothing else: people open it in the effect editor to learn from it.
2. Add it to `effects/index.js`: a line with the import, and its name in the list.
3. Write its name, text and story into `shared/locales/en/effects.js`, under its id. In every other language too, or `tide: 'TO TRANSLATE'` if you do not speak it.
4. Give it a place among the cards: `SHOWCASE` in `effects/engine/catalogue/catalogue.js`.
5. `npm run record -- tide` records what it draws and measures whether it flashes. If it says so, add `flashes: true`.
6. `npm run check -- tide` and `npm run sheet -- tide` show how it looks without a tree, `npm run check -- tide --tree 1x50,3x100` on others.
7. `npm test` says what is still missing.
8. `npm run clips -- tide` films the card's video. It needs Chrome and ffmpeg; if you have none, leave it to us.

A recipe of the effect lab goes into `effects/recipes/index.js` instead of the first two steps. When you change an effect on purpose, step 5 is needed again: `tests/frames.json` holds a fingerprint of what each one draws, so a change nobody meant shows up.

## Add a driver

For lights the program does not know yet:

1. Copy `player/drivers/_template.js` to `player/drivers/mylights.js`, and give it an `id` (the name of the file) and a `name`. It is found at the next start.
2. Write `open` and `paint`, then `health`, then `discover`. [drivers.md](docs/drivers.md) leads through them.
3. Add a line for it to `tests/drivers.real.js`, beside those of the template, and run `node --test tests/drivers.real.js`. Test it against made-up lights on your own computer, as `tests/help/fake-govee.js` does.
4. Play it on the real lights for an evening, and measure what [drivers.md](docs/drivers.md#what-to-measure) names.
5. Tell in the pull request which model you have tried, and what happens when it loses its power.

## Add a language

1. Copy the folder `shared/locales/en` to `shared/locales/fr`, for example: the two letters of the language.
2. Add it to `LANGUAGES` in `frontend/ui/i18n.js`, with its name in the language itself.
3. Translate. What you leave for later is `'TO TRANSLATE'`: a single text, or a whole file (`export default 'TO TRANSLATE';`). The page shows English there. Only `sign_in.js` has to be complete. `code.js` and `helpers.js` are the effect editor for programmers: they are half of the work, and can well wait.
4. The names of the effects have to be all different, because Home Assistant lists them. `\u00ad` in a long one says where it may be parted.
5. The setup steps of each kind of lights are in `player/drivers/*.js` and `player/drivers/lib/`, beside the English ones (`fr: [...]`), and the setting of the Home Assistant app in `packaging/homeassistant/translations`.
6. `npm test` lists what is still to be translated, and finds what is missing.
7. Look at the page in your language, also at the width of a phone (320 pixels): long words need room. Try a shorter word first; the last resort is a rule for `:lang(fr)` in `frontend/css`.

The documents stay in English and Hungarian for now, and the page links to the English ones.

## Pictures and videos

If the page looks different afterwards, `npm run pictures` takes the pictures of the README and the user guide again, and `npm run clips` the videos on the cards. What each tool is for is in [tools/README.md](tools/README.md).

## Be kind

People of all ages and from everywhere put lights on their trees. Be friendly and patient, and assume that others mean well. Whoever insults or bothers others is asked to stop, and has to leave if that does not help.
