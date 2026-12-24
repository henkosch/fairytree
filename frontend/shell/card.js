/* One card: a short video, a title, a story, a star and a pencil. What has no video is drawn. */
import { drawing } from '../tree3d/drawn.js';
import { t } from '../ui/i18n.js';
import { spoken, titleOf } from '../ui/names.js';

const missing = new Set(); // videos that turned out not to be there

const HTML = `
  <button class="pick bare" type="button">
    <span class="shot"><img loading="lazy" decoding="async" alt="" width="360" height="480"
      ><video muted loop playsinline preload="none" tabindex="-1" aria-hidden="true"></video
      ><span class="badge"></span></span>
    <b></b><small class="kind"></small><small class="sounds" hidden
      ><svg aria-hidden="true"><use href="#i-note"/></svg><span></span></small><small class="flash"></small>
  </button>
  <button class="star" type="button"><svg aria-hidden="true"><use href="#i-star"/></svg></button>
  <button class="star pencil" type="button"><svg aria-hidden="true"><use href="#i-pen"/></svg></button>
  <p></p>`;

/** What stands under the name: a story, or how one's own was made. */
export function storyOf({ titles, stories, name, effect }) {
  if (titles) return spoken(stories) ?? t('ui.own_code');
  if (!name) return t(`effects.${effect.id}.story`);
  return effect.defaults.recipe ? t('ui.own_effect') : t('profiles.from', { title: titleOf(effect.id) });
}
function badgeOf({ isOnTree, isHere }) {
  if (isOnTree) return t('ui.on_tree');
  return isHere ? t('ui.playing') : '';
}

/** `show` is one of the catalogue. `act` as in cards.js, and `again(shot)` is called when there is another
 * picture on it. */
export function createCard(show, { act, again }) {
  const { id, effect } = show;
  const element = document.createElement('article');
  element.className = 'card';
  element.dataset.id = id;
  element.innerHTML = HTML;
  const part = selector => element.querySelector(selector);
  const pick = part('.pick');
  const star = part('.star');
  const pencil = part('.pencil');
  const shot = part('.shot');
  const img = part('img');
  const video = part('video');
  let clip; // the address of its video; null while it is drawn
  let drawn = null; // the drawing (drawn.js) while it has no video
  let isFavourite = false;

  /** Gives it its video, or a drawing while it has none. */
  function setClip(wanted) {
    const next = wanted && !missing.has(wanted.video) ? wanted.video : null;
    if (clip === next) return;
    clip = next;
    drawn?.seen(false);
    drawn?.canvas.remove();
    drawn = null;
    video.removeAttribute('src');
    video.classList.remove('runs');
    img.hidden = video.hidden = !clip;
    if (clip) {
      img.src = wanted.still;
      video.dataset.src = clip;
    } else {
      drawn = drawing(show);
      shot.prepend(drawn.canvas);
    }
    again(shot);
  }
  img.onerror = () => {
    missing.add(clip);
    setClip(null);
  };
  video.muted = true;
  video.addEventListener('playing', () => video.classList.add('runs'));
  pick.onclick = () => act.play(id);
  pencil.onclick = () => act.edit(id);
  star.onclick = () => act.star(id, !isFavourite);

  return {
    show,
    element,
    shot,
    setClip,
    /** Marks it: { isFavourite, isHere, isOnTree }; the last two say where it plays. */
    mark(now) {
      ({ isFavourite } = now);
      element.classList.toggle('here', now.isHere);
      element.classList.toggle('on-tree', now.isOnTree);
      if (now.isHere) pick.setAttribute('aria-current', 'true');
      else pick.removeAttribute('aria-current');
      part('.badge').textContent = badgeOf(now);
      star.setAttribute('aria-pressed', isFavourite);
    },
    /** Its texts, again after another language was chosen. */
    write() {
      const title = titleOf(id);
      part('b').textContent = title;
      part('p').textContent = storyOf(show);
      // The same words as on the buttons above the cards.
      part('.kind').textContent = effect.mood ? t(`ui.mood_${effect.mood}`) : '';
      part('.kind').dataset.mood = effect.mood ?? '';
      part('.sounds').hidden = !effect.sound;
      part('.sounds span').textContent = t('ui.to_sound');
      part('.flash').textContent = show.isMarked ? t('ui.flashes') : '';
      star.setAttribute('aria-label', t('ui.favourite', { title }));
      pencil.title = t('ui.edit_it', { name: title });
      pencil.setAttribute('aria-label', pencil.title);
    },
    /** Says how much of it can be seen. `mayPlay`: the video may run, if enough of it can. */
    seen({ isInSight, mayPlay }) {
      drawn?.seen(isInSight);
      if (drawn) return;
      if (mayPlay) {
        if (!video.src) video.src = video.dataset.src;
        video.play().catch(() => {});
      } else if (video.src) {
        video.pause();
        video.removeAttribute('src');
        video.load(); // frees the phone's memory; the still picture stays
        video.classList.remove('runs');
      }
    },
    remove() {
      drawn?.seen(false);
      element.remove();
    },
  };
}
