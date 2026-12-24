/* What moves on the landing page: the picture of the first screen, the little trees, and their light on the wall; and
 * the films, which are on YouTube. Without this script the stills are there, and the films are links. */
const all = selector => [...document.querySelectorAll(selector)];
/** They play by themselves, without a sound. */
const clips = all('video');
const theatre = document.querySelector('dialog');
const wantsStillness = matchMedia('(prefers-reduced-motion: reduce)').matches;
const sparesData = Boolean(navigator.connection?.saveData);

// ------------------------------------------------------------------------- what plays by itself
let isMoving = !wantsStillness && !sparesData;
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
for (const clip of clips) {
  watcher.observe(clip);
  clip.addEventListener('playing', () => clip.classList.add('runs'));
}
for (const button of all('[data-switch]')) {
  button.hidden = false;
  button.addEventListener('click', () => setMoving(!isMoving));
}
setMoving(isMoving);

// ------------------------------------------------------------------------- the films
/** The player of YouTube. Only here is anything asked of it, after somebody has started a film. */
function playerOf(link) {
  const id = new URL(link.href).searchParams.get('v');
  const player = document.createElement('iframe');
  player.title = link.getAttribute('aria-label');
  player.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture';
  player.referrerPolicy = 'strict-origin-when-cross-origin';
  const how = new URLSearchParams({ autoplay: 1, mute: 0, playsinline: 1, rel: 0, hl: document.documentElement.lang });
  player.src = `https://www.youtube-nocookie.com/embed/${id}?${how}`;
  return player;
}
for (const link of all('[data-video]')) {
  link.addEventListener('click', click => {
    if (click.ctrlKey || click.metaKey || click.shiftKey) return; // in a tab of its own
    click.preventDefault();
    theatre.append(playerOf(link));
    theatre.showModal();
    clips.forEach(playOrRest);
  });
}
theatre.addEventListener('click', ({ target }) => {
  if (target === theatre) theatre.close(); // beside the film
});
theatre.addEventListener('close', () => {
  theatre.querySelector('iframe').remove();
  clips.forEach(playOrRest);
});

// ------------------------------------------------------------------------- the light on the wall
const LIGHT_EVERY_MS = 120;
const FOLLOWS = 0.14; // how much of the new light comes each time: it glides
const wall = document.querySelector('.light');
const brush = wall.getContext('2d');
const pictures = all('.hero img, .story img');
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
  const runs = picture === pictures[0] && heroClip?.classList.contains('runs');
  if (!runs && !(picture.complete && picture.naturalWidth)) return;
  brush.globalAlpha = FOLLOWS;
  brush.drawImage(runs ? heroClip : picture, 0, 0, wall.width, wall.height);
}
setInterval(() => {
  if (!document.hidden) throwLight();
}, LIGHT_EVERY_MS);

// ------------------------------------------------------------------------- languages
/** Whoever reads another of our languages in the browser sees where it is. Nobody is sent there. */
const languages = navigator.languages.map(one => one.slice(0, 2));
const ours = all('nav a').find(link => link.lang === languages.find(one => all(`nav a[lang=${one}]`).length));
if (ours && ours.lang !== document.documentElement.lang) ours.classList.add('yours');
