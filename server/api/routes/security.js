/* The password of the page. Signing in is no request of the API: api/sign-in.js. */
import { log } from '../../../shared/node/log.js';
import { cookieFor, setPassword } from '../password.js';

export async function security(app, { home, store, state }) {
  app.post('/password', async ({ body: { password }, tree, isEncrypted }, reply) => {
    await setPassword(store, password);
    home.endWatching();
    log(password === null ? 'password removed' : 'password set');
    // Whoever set it stays signed in; everybody else has to sign in again.
    reply.header('Set-Cookie', cookieFor(store.read('settings').password, isEncrypted));
    return state(tree);
  });
  app.post('/sign-out', async ({ isEncrypted }, reply) => {
    reply.header('Set-Cookie', cookieFor(null, isEncrypted));
    return { ok: true };
  });
}
