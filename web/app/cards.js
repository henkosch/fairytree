/* The effects as cards: a short video, a title, a story and a star. Profiles
 * stand after the effect they come from, own recipes come first. What has no video is drawn.
 */
import { drawing } from './drawn.js';
import { spoken, titleOf } from './names.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)');

/** `act.play(id)`, `act.star(id, on)` and `act.edit(id)` say what a tap does; `clipOf(id)` is
 * { video, still }, their addresses, or null: then the card's picture is drawn. */
export function createCards(box, { act, clipOf, t }) {
  const missing = new Set(); // videos that turned out not to be there
  const cards = new Map(); // id -> its elements; made once, then only shown, hidden and marked
  let state = { shows: [], mood: '', only: null, flashing: true, favourites: [], here: null, tree: null };

  // Only the videos on screen are loaded and played, so a phone does not play
  // fifty at once next to the 3D tree. What the tree covers is not on screen:
  // on a phone the cards scroll away under it.
  let seen = { observe() {}, unobserve() {}, disconnect() {} };
  function watch(covered) {
    seen.disconnect();
    seen = new IntersectionObserver(playWhatIsSeen, { threshold: [0, 0.35], rootMargin: `-${covered}px 0px 0px 0px` });
    for (const { shot } of cards.values()) seen.observe(shot);
  }
  function playWhatIsSeen(entries) {
    for (const { target, isIntersecting, intersectionRatio } of entries) {
      const card = cards.get(target.closest('.card').dataset.id);
      if (card?.shot !== target) continue; // removed a moment ago
      const { video, drawn } = card;
      drawn?.seen(isIntersecting);
      if (drawn) continue;
      if (intersectionRatio >= 0.35 && !calm.matches) {
        if (!video.src) video.src = video.dataset.src;
        video.play().catch(() => {});
      } else if (video.src) {
        video.pause();
        video.removeAttribute('src');
        video.load(); // frees the phone's memory; the still picture stays
        video.classList.remove('runs');
      }
    }
  }
  // What is opened under a card stands after the last one of its row, whatever changes around it.
  let under = null; // { id, element }
  const after = e => {
    const next = e ? e.nextSibling : box.firstChild;
    return next && next === under?.element ? next.nextSibling : next;
  };
  function putUnder() {
    if (!under) return;
    const { id, element } = under;
    const own = cards.get(id)?.card;
    if (!own || own.hidden) return;
    let last = own;
    for (let e = after(own); e && e.offsetTop === own.offsetTop; e = after(e)) if (!e.hidden) last = e;
    if (last.nextSibling !== element) last.after(element);
    const [a, b] = [own, element].map(e => e.getBoundingClientRect());
    element.style.setProperty('--at', `${Math.round(a.left + a.width / 2 - b.left)}px`);
  }
  new ResizeObserver(putUnder).observe(box);
  const again = shot => {
    seen.unobserve(shot);
    seen.observe(shot);
  };
  calm.addEventListener('change', () => {
    for (const { shot } of cards.values()) again(shot);
  });

  function make(show) {
    const { id, effect } = show;
    const card = document.createElement('article');
    card.className = 'card';
    card.dataset.id = id;
    card.innerHTML = `
      <button class="pick" type="button">
        <span class="shot"><img loading="lazy" decoding="async" alt="" width="360" height="480"
          ><video muted loop playsinline preload="none" tabindex="-1" aria-hidden="true"></video
          ><span class="badge"></span></span>
        <b></b><small class="kind"></small><small class="flash"></small>
      </button>
      <button class="star" type="button"><svg aria-hidden="true"><use href="#i-star"/></svg></button>
      <button class="star pencil" type="button"><svg aria-hidden="true"><use href="#i-pen"/></svg></button>
      <p></p>`;
    const pencil = card.querySelector('.pencil');
    const [pick, star, shot, img, video, badge, name, kind, flash, story] = [
      '.pick',
      '.star',
      '.shot',
      'img',
      'video',
      '.badge',
      'b',
      '.kind',
      '.flash',
      'p',
    ].map(s => card.querySelector(s));
    img.onerror = () => {
      const c = cards.get(id);
      missing.add(c.clip);
      picture(c, null);
    };
    video.muted = true;
    video.addEventListener('playing', () => video.classList.add('runs'));
    pick.onclick = () => act.play(id);
    pencil.onclick = () => act.edit(id);
    star.onclick = () => act.star(id, !state.favourites.includes(id));
    cards.set(id, {
      show,
      clip: undefined,
      drawn: null,
      img,
      video,
      card,
      pick,
      star,
      pencil,
      shot,
      badge,
      name,
      kind,
      flash,
      story,
      mood: effect.mood,
    });
    label(id);
  }
  /** Gives a card its video, or a drawing while it has none. */
  function picture(c, clip) {
    const video = clip && !missing.has(clip.video) ? clip.video : null;
    if (c.clip === video) return;
    c.clip = video;
    c.drawn?.seen(false);
    c.drawn?.canvas.remove();
    c.drawn = null;
    c.video.removeAttribute('src');
    c.video.classList.remove('runs');
    c.img.hidden = c.video.hidden = !video;
    if (video) {
      c.img.src = clip.still;
      c.video.dataset.src = video;
    } else {
      c.drawn = drawing(c.show);
      c.shot.prepend(c.drawn.canvas);
    }
    again(c.shot);
  }
  function drop(id) {
    const { card, shot, drawn } = cards.get(id);
    seen.unobserve(shot);
    drawn?.seen(false);
    card.remove();
    cards.delete(id);
  }
  const alike = (a, b) =>
    a.name === b.name &&
    a.flashes === b.flashes &&
    JSON.stringify([a.params, a.titles, a.stories]) === JSON.stringify([b.params, b.titles, b.stories]) &&
    a.effect === b.effect;
  /** Own shows come, go and change; the other cards stay as they are. */
  function sync(shows) {
    const wanted = new Map(shows.map(s => [s.id, s]));
    for (const [id, c] of [...cards]) if (!wanted.has(id) || !alike(wanted.get(id), c.show)) drop(id);
    let before = null;
    for (const show of shows) {
      if (!cards.has(show.id)) make(show);
      const { card } = cards.get(show.id);
      const place = after(before);
      if (card !== place) box.insertBefore(card, place);
      before = card;
    }
  }

  function draw(changes = {}) {
    state = { ...state, ...changes };
    if (changes.shows) sync(changes.shows);
    let shown = 0;
    for (const [id, c] of cards) {
      picture(c, clipOf(id));
      const favourite = state.favourites.includes(id);
      const here = id === state.here;
      const tree = id === state.tree;
      const fits =
        (!state.mood || c.mood === state.mood) &&
        (!state.only || state.only.includes(id)) &&
        (state.flashing || !c.show.flashes);
      c.card.hidden = !fits;
      shown += fits;
      c.card.classList.toggle('here', here);
      c.card.classList.toggle('on-tree', tree);
      c.pick.toggleAttribute('aria-current', here);
      if (here) c.pick.setAttribute('aria-current', 'true');
      c.badge.textContent = badgeOf({ tree, here });
      c.star.setAttribute('aria-pressed', favourite);
    }
    putUnder();
    return shown;
  }
  function badgeOf({ tree, here }) {
    if (tree) return t('ui.on_tree');
    return here ? t('ui.playing') : '';
  }
  /** What stands under the name: a story, or how one's own was made. */
  function storyOf({ titles, stories, name, effect }) {
    if (titles) return spoken(stories) ?? t('ui.own_code');
    if (!name) return t(`effects.${effect.id}.story`);
    return effect.defaults.recipe ? t('ui.own_effect') : t('profiles.from', { title: titleOf(effect.id) });
  }
  function label(id) {
    const { show, name, story, kind, flash, star, pencil } = cards.get(id);
    const { effect } = show;
    const title = titleOf(id);
    name.textContent = title;
    story.textContent = storyOf(show);
    // The same words as on the buttons above the cards.
    kind.textContent = effect.mood ? t(`ui.mood_${effect.mood}`) : '';
    kind.dataset.mood = effect.mood ?? '';
    flash.textContent = show.flashes ? t('ui.flashes') : '';
    star.setAttribute('aria-label', t('ui.favourite', { title }));
    pencil.title = t('ui.edit_it', { name: title });
    pencil.setAttribute('aria-label', pencil.title);
  }
  /** Writes the texts, again after another language was chosen. */
  function write() {
    for (const id of cards.keys()) label(id);
    draw();
  }
  return {
    draw,
    write,
    watch,
    /** The ids of the shows whose cards can be seen, in their order. */
    shown: () => [...box.children].filter(card => !card.hidden && card.dataset.id).map(card => card.dataset.id),
    /** The card of a show, if it is in sight among the others now. */
    find: id => {
      const card = cards.get(id)?.card;
      return card && !card.hidden ? card : null;
    },
    /** Puts an element under the row of a card; null takes nothing away, it only lets go of it. */
    open(id, element) {
      under = id === null ? null : { id, element };
      putUnder();
    },
  };
}
