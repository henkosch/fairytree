/* A clock for a page nobody looks at: browsers let the page's own timers run once a second or less there, but not
 * those of a worker. */
setInterval(() => postMessage(0), 50);
