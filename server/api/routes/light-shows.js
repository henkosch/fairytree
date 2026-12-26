/* Shows written to one song: playing them, and the devices that play the music (light-shows/light-shows.js). */
import { now } from '../../../shared/node/clock.js';
import { sendFile } from '../../lib/http.js';

export async function lightShows(app, { home, state }) {
  app.get('/light-shows', async () => ({ shows: await home.lightShows.list() }));
  app.get('/light-shows/song', async ({ query: { id }, raw }, reply) => {
    const file = await home.lightShows.song(id);
    reply.hijack();
    await sendFile(raw, reply.raw, file);
  });
  app.get('/light-shows/strip', async ({ query: { id }, tree }, reply) => {
    const png = await home.lightShows.strip({ id, tree });
    return reply.type('image/png').header('Cache-Control', 'no-store').send(png);
  });
  app.post('/light-shows/play', async ({ body: { id, from_s, begins }, tree, targets }) => {
    await home.lightShows.play({ id, from_s, begins, trees: targets });
    return state(tree);
  });
  /** Comes many times a second while somebody moves through a show, so it answers without the state. */
  app.post('/light-shows/still', async ({ body: { id, at_s, begins }, targets }) => {
    await home.lightShows.still({ id, at_s, begins, trees: targets });
    return { ok: true };
  });
  app.post('/light-shows/pause', async ({ tree }) => {
    home.lightShows.pause();
    return state(tree);
  });
  app.post('/light-shows/stop', async ({ tree }) => {
    home.lightShows.stop();
    return state(tree);
  });

  // ------------------------------------------------ the devices with the music
  /** How it is, and in return what time it is here: from many of these a page knows how far its clock is from ours. That
   * it is still there it says by way of the event channel (lib/presence.js). */
  app.post('/light-shows/listener', async ({ body }) => {
    const received_s = now();
    home.lightShows.listeners.hear(body);
    return { received_s, sent_s: now() };
  });
  app.post('/light-shows/listeners', async ({ body: { listeners } }) => {
    home.lightShows.listeners.set(listeners);
    return { ok: true };
  });
  app.post('/light-shows/measure', async () => {
    const received_s = now();
    const beeping = home.lightShows.listeners.measure();
    return { ...beeping, received_s, sent_s: now() };
  });
}
