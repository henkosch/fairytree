/* The effects as cards: a short video, a title, a story and a star. */

const calm = matchMedia('(prefers-reduced-motion: reduce)');

/** `act.play(id)` and `act.star(id, on)` say what a tap does. */
export function createCards(box, { shows, act, t }) {
  const cards = new Map();             // id -> its elements; made once, then only shown, hidden and marked
  let state = { mood: '', onlyFavourites: false, favourites: [], here: null, tree: null };

  // Only the videos on screen are loaded and played, so a phone does not play
  // fifty at once next to the 3D tree.
  const seen = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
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

  function make({ id, effect }) {
    const card = document.createElement('article');
    card.className = 'card';
    card.innerHTML = `
      <button class="pick" type="button">
        <span class="shot"><img loading="lazy" decoding="async" alt="" width="360" height="480"><video muted loop playsinline preload="none" tabindex="-1" aria-hidden="true"></video><span class="badge"></span></span>
        <b></b>
      </button>
      <button class="star" type="button"><svg aria-hidden="true"><use href="#i-star"/></svg></button>
      <p></p>`;
    const [pick, star, shot, img, video, badge, name, story] = ['.pick', '.star', '.shot', 'img', 'video', '.badge', 'b', 'p'].map(s => card.querySelector(s));
    img.src = `clips/${id}.jpg`; img.onerror = () => img.remove();
    video.muted = true; video.dataset.src = `clips/${id}.mp4`;
    video.addEventListener('playing', () => video.classList.add('runs'));
    pick.onclick = () => act.play(id);
    star.onclick = () => act.star(id, !state.favourites.includes(id));
    cards.set(id, { card, pick, star, shot, badge, name, story, mood: effect.mood });
    box.append(card);
    seen.observe(shot);
  }
  shows.forEach(make);

  function draw(changes = {}) {
    state = { ...state, ...changes };
    let shown = 0;
    for (const [id, c] of cards) {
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
  return { draw, write };
}
