/* The effects as cards: a short video, a title, a story and a star. Profiles
 * stand after the effect they come from. They and own recipes have a small drawn
 * tree instead of the video, because only that has their colours.
 */
import { createMini } from './mini.js';
import { titleOf } from './names.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)');

/** `act.play(id)` and `act.star(id, on)` say what a tap does. */
export function createCards(box, { act, t }) {
  const cards = new Map();             // id -> its elements; made once, then only shown, hidden and marked
  let state = { shows: [], mood: '', only: null, flashing: true, favourites: [], here: null, tree: null };

  const minis = new WeakMap();
  // Only the videos on screen are loaded and played, so a phone does not play
  // fifty at once next to the 3D tree.
  const seen = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      const mini = minis.get(target);
      if (mini) { if (calm.matches) { mini.still(); mini.run(false); } else mini.run(isIntersecting); continue; }
      const video = target.querySelector('video');
      if (isIntersecting && !calm.matches) {
        if (!video.src) video.src = video.dataset.src;
        video.play().catch(() => {});
      } else if (video.src) {
        video.pause();
        video.removeAttribute('src'); video.load();       // frees the phone's memory; the still picture stays
        video.classList.remove('runs');
      }
    }
  }, { threshold: 0.35 });
  calm.addEventListener('change', () => { for (const { shot } of cards.values()) { seen.unobserve(shot); seen.observe(shot); } });

  function make(show) {
    const { id, effect } = show, card = document.createElement('article');
    card.className = 'card';
    card.innerHTML = `
      <button class="pick" type="button">
        <span class="shot"><img loading="lazy" decoding="async" alt="" width="360" height="480"><video muted loop playsinline preload="none" tabindex="-1" aria-hidden="true"></video><span class="badge"></span></span>
        <b></b><small></small>
      </button>
      <button class="star" type="button"><svg aria-hidden="true"><use href="#i-star"/></svg></button>
      <p></p>`;
    const [pick, star, shot, img, video, badge, name, flash, story] = ['.pick', '.star', '.shot', 'img', 'video', '.badge', 'b', 'small', 'p'].map(s => card.querySelector(s));
    if (show.name) {
      const canvas = document.createElement('canvas');
      img.remove(); video.replaceWith(canvas);
      minis.set(shot, createMini(canvas, show));
    } else {
      img.src = `clips/${id}.jpg`; img.onerror = () => img.remove();
      video.muted = true; video.dataset.src = `clips/${id}.mp4`;
      video.addEventListener('playing', () => video.classList.add('runs'));
    }
    pick.onclick = () => act.play(id);
    star.onclick = () => act.star(id, !state.favourites.includes(id));
    cards.set(id, { card, pick, star, shot, badge, name, flash, story, show, mood: effect.mood });
    seen.observe(shot);
  }
  function drop(id) {
    const { card, shot } = cards.get(id);
    seen.unobserve(shot); minis.get(shot)?.run(false);
    card.remove(); cards.delete(id);
  }
  /** Profiles come, go and change; the cards of the effects stay as they are. */
  function sync(shows) {
    const alike = (a, b) => a.name === b.name && a.flashes === b.flashes && JSON.stringify(a.params) === JSON.stringify(b.params);
    const wanted = new Map(shows.map(s => [s.id, s]));
    for (const [id, c] of [...cards]) if (!wanted.has(id) || !alike(wanted.get(id), c.show)) drop(id);
    let before = null;
    for (const show of shows) {
      if (!cards.has(show.id)) { make(show); label(show.id); }
      const { card } = cards.get(show.id), place = before ? before.nextSibling : box.firstChild;
      if (card !== place) box.insertBefore(card, place);
      before = card;
    }
  }

  function draw(changes = {}) {
    state = { ...state, ...changes };
    if (changes.shows) sync(changes.shows);
    let shown = 0;
    for (const [id, c] of cards) {
      const favourite = state.favourites.includes(id), here = id === state.here, tree = id === state.tree;
      const fits = (!state.mood || c.mood === state.mood) && (!state.only || state.only.includes(id)) && (state.flashing || !c.show.flashes);
      c.card.hidden = !fits; shown += fits;
      c.card.classList.toggle('here', here); c.card.classList.toggle('tree', tree);
      c.pick.toggleAttribute('aria-current', here); if (here) c.pick.setAttribute('aria-current', 'true');
      c.badge.textContent = tree ? t('ui.on_tree') : here ? t('ui.playing') : '';
      c.star.setAttribute('aria-pressed', favourite);
    }
    return shown;
  }
  function label(id) {
    const { show, name, story, flash, star } = cards.get(id), { effect } = show, title = titleOf(id), of = effect.id;
    name.textContent = title;
    story.textContent = show.name && effect.defaults.recipe ? t('ui.own_effect') : show.name ? t('profiles.from', { title: titleOf(of) }) : t(`effects.${of}.story`);
    flash.textContent = show.flashes ? t('ui.flashes') : '';
    star.setAttribute('aria-label', t('ui.favourite', { title }));
  }
  /** Writes the texts, again after another language was chosen. */
  function write() {
    for (const id of cards.keys()) label(id);
    draw();
  }
  return { draw, write };
}
