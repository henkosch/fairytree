# Effects

Everything that can be seen on the tree. An effect is a function: the time goes in, one colour for each LED comes out. It does not know who runs it. The page and the player draw with these files; the server uses them to know what there is.

- **The effects:** `calm`, `party`, `night`, and by family `classic`, `nature`, `magic`, `shapes`. In `music` are those that move to sound, in `recipes` those made of layers, as data. `measuring` has patterns for measuring a tree.
- **To learn from:** `examples` and `lessons` are what the effect editor of the page shows. A good first one here is `night/lullaby.js`.
- **`index.js`** is the list: a new effect needs a line there. **`helpers.js`** is all an effect needs: `import { glow, settle } from '../helpers.js'`.
- **`engine`** is what they are made with, and what finds, checks and plays them. Nobody needs it to write an effect; only a few of ours that measure a tree reach into it. What hears the music is in `engine/hearing`, file by file in [music.md](../docs/contracts/music.md).

How to write one: [AGENTS.md](../AGENTS.md#make-an-effect) and [CONTRIBUTING.md](../CONTRIBUTING.md#add-an-effect). What was agreed: [effects.md](../docs/contracts/effects.md).

**The rule:** no file, no network, no clock and no browser in here, and imports only from `shared`.
