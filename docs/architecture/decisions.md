# Decisions about the architecture

The [picture](overview.md) shows how things are meant to be now. It may change: when something new does not fit, it is better to change the picture than to work around it. But a change has a reason, and it stands here: what was decided, why, and what else was thought of. Picture, documents, the test of the imports and the code change together. The newest stands on top.

## 24 December 2026: Fastify under the API

**Why:** requests, their checks and their description were three things written by hand. With a schema for each request they are one, many people know the library, and Swagger UI comes with it.
**Price:** the program needs an `npm install`, and some dozens of packages come along.
**Also thought of:** staying without packages, with a checker of our own; a framework for the page (React): not now, for it would mean writing the page anew.

## 24 December 2026: server and player are two parts

**Why:** what plays, and how it gets to the lights, are two different things, and the player may run on another computer one day. The server calls the player through one door, and the player only sends events.
**Also thought of:** one folder `backend` for both. It would only say that neither runs in the browser.

## 24 December 2026: strangers' effects run in the player only

**Why:** code that nobody has to trust is locked up in one place. Until then the server ran it, too, to see whether it flashes.
