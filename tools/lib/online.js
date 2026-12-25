/* What the site fairytree.app has from others, or on others: its films on YouTube, and Cloudflare, which counts its
 * visits. What is empty here is not on the site. Where it comes from is in docs/releasing.md. None of it is secret:
 * whoever opens the site can read it. The program itself knows neither of them, and a test sees to that.
 */

/** The films of the landing page. `day` is when they were first to be seen, on the site or on YouTube, as 2026-12-31:
 * search engines hear of them as soon as it is there. `ids` are those on YouTube, the eleven signs in its address, for
 * each language a film is in; a page in another language takes the English one. The page links to them. */
export const VIDEOS = {
  day: '2026-12-25',
  ids: {
    cloud: { en: '', hu: '' },
    train: { en: '', hu: '' },
    fairy: { en: '', hu: '' },
    real: { en: '', hu: '' },
  },
};

/** Cloudflare Web Analytics: the token of the site there. */
export const COUNTER_TOKEN = '274494be1d024f16b3f2b2dc4c794a9f';
