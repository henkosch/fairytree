# Your own effects

[Magyarul](effects.hu.md)

There are four ways to make an effect of your own. The first three need only a browser, and you can try them in the [online demo](https://fairytree.app/play/) too.

| Way | Good for | Programming? |
|---|---|---|
| [Tuning an effect](#1-tuning-an-effect) | Other colours, another tempo | No |
| [Effect lab](#2-effect-lab) | A new effect from ready building blocks | No |
| [Effect editor](#3-effect-editor) | Anything, with your own JavaScript | Yes |
| [Artificial intelligence](#4-an-effect-by-ai) | Anything, from a description in words | No |

## 1. Tuning an effect

Choose an effect and open **Colours and tempo**. Every change shows at once. **Save as…** keeps your version under a new name, with its own card. The original effect stays as it was.

## 2. Effect lab

**My effects → From layers** opens the effect lab, which builds an effect from layers of light. For example: a dark blue background, snowfall above it, and a golden light circling on top. Every layer has its own colours, speed and size; drag the layers to change their order.

- **Surprise me** puts a random effect together that you can change further.
- Two to four layers are usually enough: a dark background, a moving layer, a few sparkles.
- **Waves** and **Beat** can also be used as a mask. The layers below then show only where the mask is lit.
- Pass a finished effect on as a link or a file. These contain settings only, no program, so they are safe to open even from strangers.

## 3. Effect editor

**My effects → As code** opens the effect editor, a JavaScript editor that shows the result on the 3D tree at once. An effect is a single function: it gets the time that has passed and returns a colour for each light. No experience is needed.

- **Tutorial:** nine short steps from a single colour to a finished effect. Each has a small task, and a green tick shows on its own when the tree does what the task asks for.
- **Help while you type:** put the cursor or the mouse on a word, and the editor says what it means. It offers functions with their arguments, and a small square before a colour opens the colour picker.
- **Examples:** eleven small effects, and the source of every built-in one for you to change.
- **Helpers:** the list of functions you can use; a tap puts one into the code.
- **To music:** an effect of yours can move to what a microphone hears, too. The example **A Lamp a Beat** shows how.
- **Mistakes:** the editor shows the mistake and its line, while the tree keeps showing the last version that worked.
- **Try it on the real tree:** the switch under the title shows everything you open or change here on your own tree, too, also the steps of the tutorial. A change takes one or two seconds. It ends when you leave the editor, switch it off, or when somebody chooses another effect or switches the lights off; then the tree goes back to what it would play otherwise. It goes on while you look at another tab; when the browser or the phone falls asleep, or nothing was changed for two hours, it ends.
- **Check:** measures whether the effect flashes, has enough contrast and is fast enough, and suggests what to do.

For effects written by formula, choose **Perfect spiral** under **Sample trees**: every turn is equally high there, and the lights are the same distance apart.

A finished effect can be saved in the browser, sent as a link and downloaded as a file. To keep it on the real tree, as a card of its own, [copy the file into its folder](#where-the-file-goes).

Somebody else's code never starts by itself: it is shown in the editor first and runs only when you press **Run**, in an isolated part of the browser.

## 4. An effect by AI

You need an AI assistant that can work with the files on your computer, such as Claude Code, Codex, Gemini CLI or Cursor. Open the program's folder in it and describe the effect you would like:

> Read https://github.com/henkosch/fairytree/blob/main/AGENTS.md and make an effect with a steam train that winds its way up the tree and lights the star at the top.

The guide behind this link is written for AI assistants. It explains how effects are built, what was learnt on a real tree, and how the AI can check its own work.

- Describe what you want to see, not how to do it: what is there, what happens, what the mood is.
- Look at the result on the tree and be specific: "a larger engine", "less blue", "more smoke".
- An AI without access to your files works too. Give it the link, then paste the code it answers with into the **Effect editor**, or save it as a file.

### Where the file goes

Into the folder `data/effects` inside the program's folder. Create it if it does not exist. Within a few seconds the effect appears among the cards and can be used like any other. To remove it, delete the file.

In Home Assistant the folder is `effects` in [the app's own folder](install.md#updates-backups-and-your-files).

With Docker, put the file into a folder named `effects` beside your `compose.yml`, then run:

    docker compose cp effects tree:/data/

To delete one: `docker compose exec tree rm /data/effects/NAME.js`.

If the file has a mistake, the page shows the error and the line, and the tree goes on with the previous effect. You can paste the message to the AI.

### Files from other people

**Put only files into `data/effects` that come from people you trust**, and read them first, or let an AI read them. A file there is a program. It is locked in: it can draw pictures, and is kept from your files and other programs, and from your network, there best with Node 25 or newer ([how](security.md#effects-written-by-others)). But no such lock is perfect, so the program cannot be sent there through the page: only you can put it there. This does not concern links and files from the effect lab.

## Publishing an effect

If you would like your effect to become one of the built-in ones, open a [pull request](https://github.com/henkosch/fairytree/pulls) or [send it in an issue](https://github.com/henkosch/fairytree/issues/new/choose).
