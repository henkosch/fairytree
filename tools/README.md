# Tools

Programs that nobody needs for watching lights on a tree, but some at home and all who develop. Each says at its beginning how it is called.

## For the owner of a tree

| Tool | What for |
|---|---|
| `install.js` | makes the tree start with the computer; also `status` and `remove`. [install.md](../docs/install.md) |
| `password.js` | sets the password of the page, or takes it away. [security.md](../docs/security.md) |
| `show.js` | changes the tree from the command line, through the running server |
| `windows-start.wsf` | what the scheduled task of `install.js` starts on Windows; not to be called by hand |

## For whoever makes an effect

| Tool | What for, and when |
|---|---|
| `npm run check -- NAME` | says in numbers whether it flickers, moves and is fast enough, on any tree. While you work on it |
| `npm run sheet -- NAME` | draws it into a PNG file, to look at without a page or a tree. While you work on it. What moves to sound gets the made-up rhythm |
| `npm run effects-list` | writes [the list of all effects](../docs/contracts/effects-list.md) anew, for whoever writes a light show. When an effect or one of its settings is new; a test says so |
| `npm run light-show -- FOLDER` | checks a [light show](../docs/contracts/light-shows.md), says whether it flashes, and draws all of it into one PNG file, the time from left to right. While you or an AI write one |
| `npm run record -- NAME` | records what it draws and whether it flashes, for the tests. When an effect of ours is new, or was changed on purpose |
| `npm run clips -- NAME` | films the video of its card. When it looks different |

## For whoever changes the program

How a version is published: [releasing.md](../docs/releasing.md).

| Tool | What for, and when |
|---|---|
| `npm run pictures` | takes the pictures of the README and the user guide again, `-- trees` only the four moving trees. When the page or one of these effects looks different |
| `node tools/tree-stills.js` | draws the dark tree and the one with plain lights that Home Assistant gets when there is no still of a clip. When the tree of the clips looks different |
| `npm run banner` | makes the banner of the README, the picture of a link, and all icons from `frontend/icons/icon.svg`. When the mark, the words or the trees in it change |
| `npm run landing -- FOLDER` | makes what the [landing page](../landing/index.html) shows of the films in a folder: the films themselves, small enough for the web, their stills, the quiet moment that moves on the first screen, and the four real trees of the README; with the name of a film only that one; without a folder only the pictures of a link, the page on a phone and the icons. When a film, the first words of that page or the page on a phone changes |
| `npm run site` | shows the whole site fairytree.app at home, the landing page and the online demo, as GitHub Pages gets it. While you work on the landing page |
| `npm run changelog` | makes the list of changes that Home Assistant shows beside an update, `packaging/homeassistant/CHANGELOG.md`, from `CHANGELOG.md`. When a version is released, or what was said about one is changed |
| `npm run api-docs` | makes [openapi.json](../docs/api/openapi.json), the description of the web API, from `server/api/schemas`, and shows it with Swagger UI. What is tried out there it hands on to a running server. When a request is new or another one, or when you want to use them |
| `npm run privacy` | looks for home addresses and device ids in all files and commits. Before you push |
| `node tools/check-scan.js` | runs the whole phone scan on made-up trees and says how close it came. When something in `server/scan/` changed |

`lib/` holds what they share. The tests use some of it, too.
