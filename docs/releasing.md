# Publishing a version

For whoever keeps the project. Everything here is public the moment it is done.

## Every version

1. Everything that belongs to it is on `main`, and what follows is made on a branch: `main` takes nothing but pull requests. `npm audit` says whether something is known against one of the packages.
2. The number is the same in three places: `package.json`, `packaging/homeassistant/config.yaml` and the top heading of `CHANGELOG.md`, there with the date in place of "not released yet". Then `npm run api-docs -- --write` brings it into `docs/api/openapi.json`. Tests hold them together. Home Assistant does not look at `main`: it gets the branch `homeassistant`, a few small files instead of all pictures and films, and offers the version that stands there. The workflow `docker` writes it (`tools/home-assistant-branch.sh`) when the image is there.
3. `npm run changelog`. It makes `packaging/homeassistant/CHANGELOG.md`, which Home Assistant shows beside the update, from the released part of `CHANGELOG.md`. So it comes after the date: what is "not released yet" is left out, and before the first release there is nothing in that file. Nobody writes in it by hand, and a test holds the two together.
4. Commit all that. Then `npm run test:all`, `npm run lint` and `npm run privacy` must have nothing to say. Run them on a computer with a graphics card: GitHub's have none, so the tests that look at the tree in 3D are left out there.
5. Try the branch on all systems: `gh workflow run test.yml --ref BRANCH -f everywhere=true`. Then make the pull request and merge it when its job `all` is green. On `main`, up to date: `git tag v1.2.3 && git push origin v1.2.3`. That starts three workflows: `test` (everywhere), `install` (on Linux and Windows; whoever changes the installation for the Mac tries it on one) and `docker`, which checks the image and then publishes it. If the message of that commit says `[skip ci]`, none of them starts.
6. When all three are green, make the release from the tag. Its text is the part of `CHANGELOG.md` about this version, put into a file by hand, without the heading. GitHub shows it elsewhere, so its links need the whole address there: `docs/features.md` becomes `https://github.com/henkosch/fairytree/blob/v1.2.3/docs/features.md`. Then `gh release create v1.2.3 --notes-file NOTES.md`. That also publishes [fairytree.app](https://fairytree.app/), the landing page and the online demo.
7. Try it as others get it: the update in Home Assistant, and the demo on a phone.

If a workflow fails, repair it and publish the next number. A tag that was pushed is not moved: somebody may have it already.

## The first time

1. The history goes along: every commit was written with the noreply address of GitHub, and `npm run privacy` looks through all of them, too. Run it once more on `main`. Remove branches that are merged.
2. What else becomes public in that moment, and no tool reads: the issues and pull requests with all comments, and the logs of the workflows. Look through them. Old runs can be deleted. Look at the files once more, too: the pictures in `docs/pictures`, the videos in `frontend/clips`, the texts.
3. Settings, Danger zone, *Change visibility*: public. Then Settings, Pages, Source: *GitHub Actions*, and there Custom domain: `fairytree.app`. First the domain is verified in the settings of the account (Pages, *Add a domain*, a TXT record), then it gets its DNS records, and only then it is entered here: GitHub asks for the certificate in that moment. If none comes, take the domain out and enter it again. Settings, General, Social preview: `frontend/icons/preview.jpg`. The description of the repository: *Bring your Christmas tree to life. A tree that tells stories, and lets you make up your own, for Home Assistant or any small computer.*
4. The films of the landing page are in `landing/films/`; `npm run landing -- FOLDER` makes them there from the large ones, small enough for the web. What fairytree.app has on others has one place, `tools/lib/online.js`. What is empty there is not on the site. Everything can also be filled in later: commit it, and start the workflow `demo` by hand.
   - `day` is the day the films were first to be seen; with it search engines hear of them.
   - YouTube, if they are there, too: copy the id of each, the eleven signs behind `watch?v=` or `/shorts/` in its address, to its film and language. The page then has a link to it.
   - The visits: in Cloudflare choose *Web Analytics*, *Add a site*, with `fairytree.app`. It shows a line of script; only the `token` in it is needed here. The counter is loaded at fairytree.app only, sets no cookies, and is not in the program that runs at home.
5. Settings, Actions: workflows of people who contribute for the first time need an approval. Settings, Rules, for `main`: nobody deletes it or writes over its history, changes come in pull requests, and the job `all` of the workflow `test` has to pass. For the tags `v*`: nobody deletes or moves them.
6. Settings, Code security: private reports of security problems on.
7. The part about 1.0.0 in `CHANGELOG.md` is the text of the first release, and can be read in two minutes. Nobody had anything before, so it tells what the program can do, and nothing is new or repaired. Whatever is still added before the release goes into [the complete list](features.md) and only then, if it is among the things that matter most, into that part; there is no *Unreleased* above it. Compare its numbers with the list, and "What was tried" with the README.
8. Now every step above, for 1.0.0: the number is there already, the date is new, and `npm run changelog` writes its file for the first time. The tests and the installation on all systems run here for the first time for long, since minutes cost nothing in a public repository.
9. The image is private at first: on the page of the package choose *Change visibility, Public*. Check it without being signed in: `docker manifest inspect ghcr.io/henkosch/fairytree:1.0.0`.
10. Install the app in a Home Assistant from the public address, with the button in the README, on both processors if there is a way. Then put the result into "How far this was tried" of `docs/install.md` and `docs/install.hu.md`.
11. The landing page and the demo on a phone, from the link in the README; and what a chat shows of the link.
