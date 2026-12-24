/* What the site fairytree.app asks of others: YouTube for its films, Cloudflare for counting its visits. What is empty
 * here is not on the site, and then nobody is asked for anything. Where it comes from is in docs/releasing.md. None of
 * it is secret: whoever opens the site can read it. The program itself asks neither of them, and a test sees to that.
 */

/** The films of the landing page: the id of each on YouTube, the eleven signs in its address, for each language it is in.
 * A page in another language takes the English one. `day` is when they were put there, as 2026-12-31. */
export const VIDEOS = {
  day: '',
  ids: {
    cloud: { en: '', hu: '' },
    train: { en: '', hu: '' },
    fairy: { en: '', hu: '' },
  },
};

/** Cloudflare Web Analytics: the token of the site there. */
export const COUNTER_TOKEN = '';
