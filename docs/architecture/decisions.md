# Decisions about the architecture

The [picture](overview.md) shows how things are meant to be now. It may change: when something new does not fit, it is better to change the picture than to work around it. But a change has a reason, and it stands here: what was decided, why, and what else was thought of. Picture, documents, the test of the imports and the code change together. The newest stands on top.

## 24 December 2026: the folders are the parts

**Why:** the root was full of topics, documents and pieces of the program side by side, and nobody could see where the page, the server or the effects are. Now the folders at the top are the parts of the picture.
**In particular:**

- The page keeps its address, so links, bookmarks and Home Assistant go on. Its files lie in the browser as on the disk, `frontend/`, `effects/` and `shared/` side by side; that is what makes a build step unnecessary. Everything else in the program's folder is given out to nobody.
- In `effects/` one sees the effects first. What they are made with, and what finds, checks and plays them, is one folder there, `effects/engine/`. Only the list of the effects and the helpers they are written with stand beside them, for whoever adds an effect needs these two.
- `server.js` stays at the top, though it does nothing but start `server/main.js`: it is named in the guides and in the services of those who have installed it.
- The scan is a part of the server, for only the server uses it. The drivers are a part of the player.

**Also thought of:** `src/` around it all. It would be one step more on every way, and say nothing.

## 24 December 2026: Fastify under the API

**Why:** requests, their checks and their description were three things written by hand. With a schema for each request they are one, many people know the library, and Swagger UI comes with it.
**Price:** the program needs an `npm install`, and some dozens of packages come along.
**Also thought of:** staying without packages, with a checker of our own; a framework for the page (React): not now, for it would mean writing the page anew.

## 24 December 2026: server and player are two parts

**Why:** what plays, and how it gets to the lights, are two different things, and the player may run on another computer one day. The server calls the player through one door, and the player only sends events.
**Also thought of:** one folder `backend` for both. It would only say that neither runs in the browser.

## 24 December 2026: strangers' effects run in the player only

**Why:** code that nobody has to trust is locked up in one place. Until then the server ran it, too, to see whether it flashes.
