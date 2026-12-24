# Publishing a version

For whoever keeps the project. Everything here is public the moment it is done.

## Every version

1. Everything that belongs to it is on `main`, and `npm test`, `npm run lint` and `npm run privacy` have nothing to say. `npm audit` says whether something is known against one of the packages.
2. The number is the same in three places: `package.json`, `packaging/homeassistant/config.yaml` and the top heading of `CHANGELOG.md`, there with the date in place of "not released yet". Then `npm run api-docs -- --write` brings it into `docs/api/openapi.json`. Tests hold them together. Home Assistant offers an update as soon as the number in `packaging/homeassistant/config.yaml` on `main` is higher, and fetches the image with that number. So push the tag right after `main`; until the image is there an update fails and can be tried again.
   Then `npm run changelog`: it makes `packaging/homeassistant/CHANGELOG.md`, which Home Assistant shows beside the update, from the released part of `CHANGELOG.md`. Nobody writes in that file by hand, and the same test holds the two together.
3. `git tag v1.2.3 && git push origin main v1.2.3`. That starts three workflows: `test` (everywhere), `install` (on Linux, Mac and Windows) and `docker`, which checks the image and then publishes it.
4. When all three are green, make the release from the tag. Its text is the part of `CHANGELOG.md` about this version, put into a file by hand, without the heading. GitHub shows it elsewhere, so its links need the whole address there: `docs/features.md` becomes `https://github.com/henkosch/magic-fairy-tree/blob/v1.2.3/docs/features.md`. Then `gh release create v1.2.3 --notes-file NOTES.md`. That also publishes the online demo.
5. Try it as others get it: the update in Home Assistant, and the demo on a phone.

If a workflow fails, repair it and publish the next number. A tag that was pushed is not moved: somebody may have it already.

## The first time

1. The history goes along: every commit was written with the noreply address of GitHub, and `npm run privacy` looks through all of them, too. Run it once more on `main`. Remove branches that are merged.
2. What else becomes public in that moment, and no tool reads: the issues and pull requests with all comments, and the logs of the workflows. Look through them. Old runs can be deleted. Look at the files once more, too: the pictures in `docs/pictures`, the videos in `frontend/clips`, the texts.
3. Settings, Danger zone, *Change visibility*: public. Then Settings, Pages, Source: *GitHub Actions*. Settings, General, Social preview: `frontend/icons/preview.jpg`. The description of the repository: *Bring your Christmas tree to life. A tree that tells stories, and lets you make up your own, for Home Assistant or any small computer.*
4. Settings, Actions: workflows of people who contribute for the first time need an approval.
5. Settings, Code security: private reports of security problems on.
6. The part about 1.0.0 in `CHANGELOG.md` is the text of the first release, and can be read in two minutes. Nobody had anything before, so it tells what the program can do, and nothing is new or repaired. Whatever is still added before the release goes into [the complete list](features.md) and only then, if it is among the things that matter most, into that part; there is no *Unreleased* above it. Compare its numbers with the list, and "What was tried" with the README. Put the date into the heading.
7. Tag and release as above, with `v1.0.0`. The tests and the installation on all systems run here for the first time for long, since minutes cost nothing in a public repository.
8. The image is private at first: on the page of the package choose *Change visibility, Public*. Check it without being signed in: `docker manifest inspect ghcr.io/henkosch/magic-fairy-tree:1.0.0`.
9. Install the app in a Home Assistant from the public address, with the button in the README, on both processors if there is a way. Then put the result into "How far this was tried" of `docs/install.md` and `docs/install.hu.md`.
10. The demo on a phone, from the link in the README.
