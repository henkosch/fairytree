# Your own effects

[Magyarul](effects.hu.md)

More than seventy effects come with the program, and there are four ways to have one that nobody else has. The first two need no code. The first three work in the [demo](https://henkosch.github.io/magic-fairy-tree/) too.

## 1. Give an effect other colours

Choose an effect and tap "Colours and tempo". Everything you change shows at once. When you like it, save it under a name: it gets a card of its own, can be a favourite, and the original stays as it was.

Good for: "the northern lights, but in the colours of our living room."

## 2. Lay one together in the effect lab

Open "Effect lab" in the menu. There you lay layers of light over each other: a dark blue night, snow falling in front of it, a golden light that goes round. Each layer has its own colours, speed and size, can be moved up and down, and you see everything on the tree at once.

- "Surprise me" makes a start for you. Tap it until you see something worth keeping, then change it.
- Two to four layers look best. A dark one at the bottom, one that carries the picture, a few sparkles on top.
- Waves and the beat can be a mask: then they uncover what is below them, and the whole gets a rhythm.
- "Share" gives you a link with the whole effect in it, and "Save as a file" a small file. Such an effect is only a list of settings, so it is safe to take one from anybody.

Good for: nearly everything.

## 3. Write one in the effect editor

For a story of its own, a bell that rings and wakes the windows one after the other, it takes a program. Open "Effect editor" in the menu. You write JavaScript there, and the tree in 3D shows it while you type.

- A tutorial of eight short steps begins with a single colour. You need no experience, only patience.
- There are ten examples to change, and you can look into the code of every effect that comes with the program.
- If something is wrong, the editor says what and on which line, and the tree goes on with the last version that worked.
- "Check" measures the effect and says what usually looks bad on a real tree, and what would help.
- The browser keeps what you write. You can save it as a file or share it as a link.

The editor shows the effect on the screen only. When it is finished, save it as a file and put it [where it belongs](#where-the-file-goes); then your real tree plays it.

Code from a link or a file of somebody else does not run by itself: you see it first. And whatever code you run in the editor, it can only draw. It cannot reach the page, your settings or the internet.

## 4. Let an AI write one

You do not have to write a program yourself. If you have an AI that can work with files on your computer (Claude Code, Codex, Gemini CLI, Cursor and the like), open it in the folder of Magic Fairy Tree and say:

> Read https://github.com/henkosch/magic-fairy-tree/blob/main/AGENTS.md and make me an effect that shows a hedgehog walking home through the autumn leaves with a lantern.

The guide behind that link is written for the AI. It holds what we learned on a real tree, and it lets the AI look at its own work before you see it. A few tips:

- Describe the picture, not the technique: what is there, what happens, what mood it has.
- Look at it on the tree, then say what you would change: "the lantern may be bigger", "less blue", "something should happen more often".
- An AI in a chat window can do it too. Give it the link, and paste what it writes into the effect editor. There you see it at once, and if it does not work, copy the message back to the AI.

### Where the file goes

Into `data/effects`, in the program's own folder. If there is no such folder yet, make it. Within a few seconds the effect has a card at the top of the page. You can tune it, star it, and put it into groups like any other. To remove it, delete the file.

With Docker the data is inside Docker, not in a folder you can see. Put the file into a folder named `effects` beside your `compose.yml`, then:

    docker compose cp effects tree:/data/

And to remove one: `docker compose exec tree rm /data/effects/NAME.js`.

If something is wrong with the file, the page says what and on which line. Copy that sentence to the AI. The tree meanwhile goes on with what it played.

### Read a stranger's file first

**An effect file is a program with full access to your computer.** That is why the page cannot upload one: only you can put it into the folder. Take one only from people you trust, and read it before you use it, or ask an AI: "Does this file do anything but compute colours?" Links and files from the effect lab are not programs; with those you need not worry. In the effect editor you can try a stranger's program safely, but on your tree's computer it is not locked in.

## Show it to others

If an effect turned out well, others may like it on their tree. For one from the lab or the editor a link is enough. If you would like it to come with the program, open a [pull request](https://github.com/henkosch/magic-fairy-tree/pulls) or [tell us](https://github.com/henkosch/magic-fairy-tree/issues/new/choose) about it.
