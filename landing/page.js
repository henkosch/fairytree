/* What moves on the landing page: the picture of the first screen, the little trees, and their light on the wall; and
 * the films. Nothing of it is fetched before the page itself is there, and a film only when somebody starts it. Without
 * this script the stills are there, and the films are links. */
const all = selector => [...document.querySelectorAll(selector)];
/** They play by themselves, without a sound. */
const clips = all('video');
const theatre = document.querySelector('dialog');
const wantsStillness = matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Not every browser tells how good the connection is. */
const { saveData: sparesData = false, effectiveType: speed = '4g' } = navigator.connection ?? {};

// ------------------------------------------------------------------------- what plays by itself
let isMoving = !wantsStillness && !sparesData && speed === '4g';
const onScreen = new Set();

function playOrRest(clip) {
  if (!isMoving || theatre.open || !onScreen.has(clip)) return clip.pause();
  // A phone that saves its battery says no.
  return clip.play().catch(({ name }) => {
    if (name === 'NotAllowedError') setMoving(false);
  });
}
function setMoving(moves) {
  isMoving = moves;
  clips.forEach(playOrRest);
  for (const button of all('[data-switch]')) button.setAttribute('aria-pressed', String(isMoving));
}
const watcher = new IntersectionObserver(entries => {
  for (const { target, isIntersecting } of entries) {
    if (isIntersecting) onScreen.add(target);
    else onScreen.delete(target);
    playOrRest(target);
  }
});
for (const clip of clips) clip.addEventListener('playing', () => clip.classList.add('runs'));
/** First the page, then what moves on it. */
function whenAllIsThere(then) {
  const whenIdle = window.requestIdleCallback ?? (act => setTimeout(act, 200));
  if (document.readyState === 'complete') whenIdle(then);
  else addEventListener('load', () => whenIdle(then), { once: true });
}
whenAllIsThere(() => clips.forEach(clip => watcher.observe(clip)));
for (const button of all('[data-switch]')) {
  button.hidden = false;
  button.addEventListener('click', () => setMoving(!isMoving));
}
setMoving(isMoving);

// ------------------------------------------------------------------------- the films
/** The film over the page. It is fetched only now. */
function playerOf(link) {
  const film = document.createElement('video');
  const { currentSrc: poster } = link.closest('figure').querySelector('img');
  Object.assign(film, { src: link.href, poster, controls: true, playsInline: true });
  film.setAttribute('aria-label', link.getAttribute('aria-label'));
  return film;
}
for (const link of all('[data-film]')) {
  link.addEventListener('click', click => {
    if (click.ctrlKey || click.metaKey || click.shiftKey) return; // in a tab of its own
    click.preventDefault();
    const film = playerOf(link);
    theatre.append(film);
    theatre.showModal();
    film.play().catch(() => {}); // then the buttons of the player are there
    clips.forEach(playOrRest);
  });
}
theatre.addEventListener('click', ({ target }) => {
  if (target === theatre) theatre.close(); // beside the film
});
theatre.addEventListener('close', () => {
  const film = theatre.querySelector('video');
  film.removeAttribute('src');
  film.load(); // what has not come yet is not fetched any more
  film.remove();
  clips.forEach(playOrRest);
});

// ------------------------------------------------------------------------- the light on the wall
const LIGHT_EVERY_MS = 120;
const FOLLOWS = 0.14; // how much of the new light comes each time: it glides
const wall = document.querySelector('.light');
const brush = wall.getContext('2d');
const pictures = all('.film img, .story img');
const heroClip = document.querySelector('.hero video');

/** The picture nearest to the middle of the screen lights the room. */
function nearestPicture() {
  const farOff = picture => {
    const { top, bottom } = picture.getBoundingClientRect();
    return Math.abs((top + bottom) / 2 - innerHeight / 2);
  };
  return [...pictures].sort((a, b) => farOff(a) - farOff(b))[0];
}
function throwLight() {
  const picture = nearestPicture();
  const runs = picture === pictures[0] && heroClip.classList.contains('runs');
  if (!runs && !(picture.complete && picture.naturalWidth)) return;
  brush.globalAlpha = FOLLOWS;
  brush.drawImage(runs ? heroClip : picture, 0, 0, wall.width, wall.height);
}
setInterval(() => {
  if (!document.hidden) throwLight();
}, LIGHT_EVERY_MS);

// ------------------------------------------------------------------------- languages
/** The language somebody chose stays, also when they come back: the script at the top of the English page asks for it. */
function remember({ currentTarget }) {
  try {
    localStorage.setItem('language', currentTarget.lang);
  } catch { /* a browser may refuse to store anything */ }
}
for (const link of all('nav a')) {
  link.addEventListener('click', remember);
  link.addEventListener('auxclick', remember); // the middle button: a tab of its own
}
/** Whoever reads another of our languages in the browser sees where it is. */
const languages = navigator.languages.map(one => one.slice(0, 2));
const ours = all('nav a').find(link => link.lang === languages.find(one => all(`nav a[lang=${one}]`).length));
if (ours && ours.lang !== document.documentElement.lang) ours.classList.add('yours');
