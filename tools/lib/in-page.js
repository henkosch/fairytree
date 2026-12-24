/* What the picture tools do in the page. Each is a function that runs there, not
 * here: `inPage` makes a text of it, with what it is given. So they can use the
 * page, and nothing else of this file.
 */

/** The script that calls this function in the page. */
const inPage =
  action =>
  (...given) =>
    `(${action})(${given.map(value => JSON.stringify(value) ?? 'undefined').join(', ')})`;

export const RELOAD = 'location.reload()';
export const TREE_IS_READY = 'view3d.ready()';
export const PAGE_IS_READY = `document.body?.classList.contains('ready')`;

export const click = inPage(selector => document.querySelector(selector).click());
/** One of the four places. */
export const openPlace = id => click(`#places [value=${id}]`);
/** A tool in the place that is open, by the key of its name. The place may still be on its way. */
const openToolHere = inPage(async key => {
  const { t } = await import('./frontend/ui/i18n.js');
  const nameOn = button => (button.querySelector('b') ?? button).textContent;
  for (let tries = 0; tries < 50; tries++) {
    const buttons = [...document.querySelectorAll('#toolBox .choice, #toolBox .home button')];
    const found = buttons.find(button => nameOn(button) === t(key));
    if (found) return found.click();
    await new Promise(done => setTimeout(done, 200));
  }
  throw new Error(`no button "${t(key)}"`);
});
export const openTool = (place, key) => [openPlace(place), openToolHere(key)];
export const waitForElement = inPage(
  selector =>
    new Promise(done => {
      const looking = setInterval(() => {
        if (!document.querySelector(selector)) return;
        clearInterval(looking);
        done();
      }, 100);
    }),
);
/** Until the effect in the picture has played for so long. */
export const waitForSecond = inPage(
  (from, to) =>
    new Promise(done => {
      const looking = setInterval(() => {
        const second = window.view3d.seconds();
        if (second <= from || second >= to) return;
        clearInterval(looking);
        done();
      }, 100);
    }),
);
export const post = inPage((what, body) =>
  fetch(`api/${what}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }),
);
/** Scrolls until this is at the top, just below the tree on a phone, `by_px` lower. */
export const scrollTo = inPage((selector, by_px = 0) => {
  const side = document.querySelector('#side');
  const scrollsItself = getComputedStyle(side).overflowY === 'auto';
  const scroller = scrollsItself ? side : document.scrollingElement;
  const treeEnds = document.querySelector('#stage').getBoundingClientRect().bottom;
  const { top } = document.querySelector(selector).getBoundingClientRect();
  scroller.scrollTop += top - (scrollsItself ? 0 : treeEnds) - by_px;
});
/** Other colours for what is tuned in the sheet, in their order there. */
export const tuneColours = inPage(colours => {
  const inputs = document.querySelectorAll('#sheet .colour input');
  colours.forEach((colour, i) => {
    inputs[i].value = colour;
    inputs[i].dispatchEvent(new Event('input'));
  });
  document.querySelector('#side').scrollTop -= 60;
});

/** What plays, at its best moment: on the tree, and on the cards as well. */
export const showBestMoment = inPage(async bestSeconds => {
  const { find } = await import('./effects/engine/catalogue/catalogue.js');
  const { titleOf } = await import('./frontend/ui/names.js');
  const playing = document.querySelector('#now').textContent;
  const id = Object.keys(bestSeconds).find(one => titleOf(one) === playing);
  if (id) window.view3d.play(find(id).effect, {}, { at: bestSeconds[id], blend: 0 });
  for (const video of document.querySelectorAll('.card video')) {
    video.pause();
    if (video.src) video.currentTime = 2.2;
  }
});
/** With ?record: this tree instead of the page's own. `around` is how much light there is besides its own: 1 is the
 * dark room of the page. `walls` is how light the room behind it is; without a room it can stand in front of anything.
 * With `isOff` its own lights are off. */
export const filmThis = inPage(async (choice, { around, walls = null, isOff = false }) => {
  const { view3d } = window;
  const { pictureOf } = await import('./shared/tree-choice.js');
  const { layout, looks } = pictureOf(choice);
  view3d.setLayout(layout, looks);
  await new Promise(done => setTimeout(done, 300));
  await view3d.ready();
  view3d.film(false);
  view3d.lightRoom({ walls, room: around, fir: 1 });
  view3d.lookFrom([3.35, 1.22, 3.15], [0.95, 0.98, 0.95]);
  if (!isOff) return;
  const { find } = await import('./effects/engine/catalogue/catalogue.js');
  view3d.play(find('levels').effect, { values: [0], step_s: 1000 }, { blend: 0 });
});
/** An effect as it is at that second, standing still, once it is drawn. */
export const playAt = inPage(async (id, second) => {
  const { find } = await import('./effects/engine/catalogue/catalogue.js');
  window.view3d.play(find(id).effect, {}, { at: second, blend: 0 });
  window.view3d.pause(true);
  await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
});

// ------------------------------------------- before the page's own scripts
/** What one picture made up must not be in the next one. */
export const forget = inPage(() => {
  localStorage.removeItem('magic-fairy-tree-demo');
  localStorage.removeItem('magic-fairy-tree-code');
});
/** Answers these requests, { what: answer }, in the page instead of the server. `changes` are for the state,
 * which is the server's own besides. */
export const answerInstead = inPage((answers, changes = {}) => {
  const real = window.fetch;
  const answerWith = what => new Response(JSON.stringify(what), { headers: { 'Content-Type': 'application/json' } });
  const strings = [{ name: '', driver: 'simulated', ok: true }];
  window.fetch = async (address, options) => {
    const what = String(address).replace(/^api\//, '');
    if (answers[what]) return answerWith(answers[what]);
    const answer = await real(address, options);
    if (what !== 'state') return answer;
    return answerWith({ ...(await answer.json()), players: true, strings, ...changes });
  };
});
/** The page copies a link by itself, for a hidden Chrome has nobody to share it with. */
export const copyInsteadOfSharing = inPage(() => {
  navigator.share = undefined;
  Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => {} } });
});
/** Somebody who has made a few effects, in every way there is: with these recipes, and these names in each language. */
export const madeSomeEffects = inPage(({ draft, evening, party }, names) => {
  const kept = JSON.parse(localStorage.getItem('magic-fairy-tree'));
  const called = names[kept.language];
  const keep = (key, value) => localStorage.setItem(key, JSON.stringify(value));
  const text = `import { paintBy } from 'magic-fairy-tree';
export default {
  title: '${called.code}',
  colors: (time, settings) => paintBy(settings, height => [30 * height, 90 * height, 60 + 195 * height]),
};`;
  const profile = { effect: 'galaxy', params: { core: [255, 70, 20], arm: [255, 0, 60], dust: [200, 0, 40] } };
  keep('magic-fairy-tree', {
    ...kept,
    drafts: [{ key: 'made-up', recipe: { ...draft, id: 'r-new', name: called.draft } }],
  });
  keep('magic-fairy-tree-demo', {
    recipes: [
      { ...party, id: 'r-made-up-1', name: called.party, flashes: false },
      { ...evening, id: 'r-made-up-2', name: called.evening, flashes: false },
    ],
    profiles: [{ ...profile, id: 'p-made-up', name: called.profile, flashes: false }],
  });
  keep('magic-fairy-tree-code', { works: [{ key: 'made-up-2', name: called.code, trusted: true, text }] });
});
