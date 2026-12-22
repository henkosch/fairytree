/* The effects as cards: a short video, a title, a story and a star. */
import { drawing } from './drawn.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)');

/** `act.play(id)` and `act.star(id, on)` say what a tap does; `clipOf(id)` is
 * { video, still }, their addresses, or null: then the card's picture is drawn. */
export function createCards(box, { shows, act, clipOf, t }) {
  const missing = new Set();           // videos that turned out not to be there
  const cards = new Map();             // id -> its elements; made once, then only shown, hidden and marked
  let state = { mood: '', onlyFavourites: false, favourites: [], here: null, tree: null };

  // Only the videos on screen are loaded and played, so a phone does not play
  // fifty at once next to the 3D tree. What the tree covers is not on screen:
  // on a phone the cards scroll away under it.
  let seen = { observe() {}, unobserve() {}, disconnect() {} };
  function watch(covered) {
    seen.disconnect();
    seen = new IntersectionObserver(look, { threshold: [0, 0.35], rootMargin: `-${covered}px 0px 0px 0px` });
    for (const { shot } of cards.values()) seen.observe(shot);
  }
  function look(entries) {
    for (const { target, isIntersecting, intersectionRatio } of entries) {
      const video = target.querySelector('video'), { drawn } = cards.get(target.closest('.card').dataset.id);
      drawn?.seen(isIntersecting);
      if (drawn) continue;
      if (intersectionRatio >= 0.35 && !calm.matches) {
        if (!video.src) video.src = video.dataset.src;
        video.play().catch(() => {});
      } else if (video.src) {
        video.pause();
        video.removeAttribute('src'); video.load();       // frees the phone's memory; the still picture stays
        video.classList.remove('runs');
      }
    }
  }
  const again = shot => { seen.unobserve(shot); seen.observe(shot); };
  calm.addEventListener('change', () => { for (const { shot } of cards.values()) again(shot); });

  function make(show) {
    const { id, effect } = show, card = document.createElement('article');
    card.className = 'card'; card.dataset.id = id;
    card.innerHTML = `
      <button class="pick" type="button">
        <span class="shot"><img loading="lazy" decoding="async" alt="" width="360" height="480"><video muted loop playsinline preload="none" tabindex="-1" aria-hidden="true"></video><span class="badge"></span></span>
        <b></b>
      </button>
      <button class="star" type="button"><svg aria-hidden="true"><use href="#i-star"/></svg></button>
      <p></p>`;
    const [pick, star, shot, img, video, badge, name, story] = ['.pick', '.star', '.shot', 'img', 'video', '.badge', 'b', 'p'].map(s => card.querySelector(s));
    img.onerror = () => { const c = cards.get(id); missing.add(c.clip); picture(c, null); };
    video.muted = true;
    video.addEventListener('playing', () => video.classList.add('runs'));
    pick.onclick = () => act.play(id);
    star.onclick = () => act.star(id, !state.favourites.includes(id));
    cards.set(id, { show, clip: undefined, drawn: null, img, video, card, pick, star, shot, badge, name, story, mood: effect.mood });
    box.append(card);
  }
  /** Gives a card its video, or a drawing while it has none. */
  function picture(c, clip) {
    const video = clip && !missing.has(clip.video) ? clip.video : null;
    if (c.clip === video) return;
    c.clip = video;
    c.drawn?.seen(false); c.drawn?.canvas.remove(); c.drawn = null;
    c.video.removeAttribute('src'); c.video.classList.remove('runs');
    c.img.hidden = c.video.hidden = !video;
    if (video) { c.img.src = clip.still; c.video.dataset.src = video; }
    else { c.drawn = drawing(c.show); c.shot.prepend(c.drawn.canvas); }
    again(c.shot);
  }
  shows.forEach(make);

  function draw(changes = {}) {
    state = { ...state, ...changes };
    let shown = 0;
    for (const [id, c] of cards) {
      picture(c, clipOf(id));
      const favourite = state.favourites.includes(id), here = id === state.here, tree = id === state.tree;
      const fits = (!state.mood || c.mood === state.mood) && (!state.onlyFavourites || favourite);
      c.card.hidden = !fits; shown += fits;
      c.card.classList.toggle('here', here); c.card.classList.toggle('tree', tree);
      c.pick.toggleAttribute('aria-current', here); if (here) c.pick.setAttribute('aria-current', 'true');
      c.badge.textContent = tree ? t('ui.on_tree') : here ? t('ui.playing') : '';
      c.star.setAttribute('aria-pressed', favourite);
    }
    return shown;
  }
  /** Writes the texts, again after another language was chosen. */
  function write() {
    for (const [id, c] of cards) {
      const title = t(`effects.${id}.title`);
      c.name.textContent = title;
      c.story.textContent = t(`effects.${id}.story`);
      c.star.setAttribute('aria-label', t('ui.favourite', { title }));
    }
    draw();
  }
  return { draw, write, watch };
}
