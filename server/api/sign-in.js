/* The page that stands in place of all others as long as there is a password and
 * the browser has not signed in (password.js), and the one for settings that
 * nobody can read. */
import fs from 'node:fs';
import path from 'node:path';
import { log } from '../../shared/node/log.js';
import { cookieFor, openGuesses } from './password.js';

const LOCALES = path.join(import.meta.dirname, '..', '..', 'shared', 'locales');
const HTML = 'text/html; charset=utf-8';

/** In the language chosen on the page, or else the first of the browser's that we have texts for. */
async function texts({ headers }) {
  const ours = fs.readdirSync(LOCALES), accepted = (headers['accept-language'] || '').split(',');
  const chosen = /(?:^|; *)language=(\w+)/.exec(headers.cookie || '')?.[1] || '';
  const wanted = [chosen, ...accepted].map(language => language.trim().slice(0, 2).toLowerCase());
  const language = wanted.find(one => ours.includes(one)) || 'en';
  const { default: t } = await import(`../../shared/locales/${language}/sign_in.js`);
  return { language, t };
}
const page = (language, form) => `<!DOCTYPE html>
<html lang="${language}">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Magic Fairy Tree</title>
<link rel="icon" href="frontend/icons/icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="frontend/css/sign-in.css">
${form}
`;

/** Asks for the password. `trouble` is what went wrong before: 'wrong', or 'wait' for `wait_s` seconds. */
export async function signInPage(request, reply, { status = 401, trouble = null, wait_s = 0 } = {}) {
  const { language, t } = await texts(request);
  const note = trouble ? t[trouble].replace('{n}', wait_s) : '', described = note ? ' aria-describedby="note"' : '';
  const input = 'id="password" name="password" type="password" autocomplete="current-password" required autofocus';
  return reply.code(status).type(HTML).send(page(language, `<form method="post" action="sign-in">
  <h1>Magic Fairy Tree</h1>
  <p>${t.why}</p>
  <label for="password">${t.password}</label>
  <input ${input}${described}>
  <p id="note" role="alert">${note}</p>
  <button>${t.go}</button>
</form>`));
}

/** When the settings cannot be read, and so nobody knows whether there is a password. */
export async function damagedPage(request, reply) {
  const { language, t } = await texts(request);
  return reply.code(503).type(HTML).send(page(language, `<form>
  <h1>Magic Fairy Tree</h1>
  <p>${t.damaged}</p>
  <p><code>node tools/password.js</code></p>
  <p>${t.damaged_open}</p>
  <p><code>node tools/password.js --remove</code></p>
</form>`));
}

/** Who asks, by address. The IPv6 addresses of a home network count as one, because a device can have millions. */
function askerOf({ socket }) {
  const address = socket.remoteAddress || '';
  return address.includes('.') ? address : address.split(':').slice(0, 4).join(':');
}
/** The routes of the page: a plugin of Fastify. Whoever has not signed in gets the page itself in place of the first
 * (web-server.js). */
export async function openSignIn(app) {
  const guesses = openGuesses();
  app.get('/sign-in', async (request, reply) => reply.redirect('./', 303));

  // A form of the browser, whatever it calls itself.
  app.removeAllContentTypeParsers();
  app.addContentTypeParser('*', { parseAs: 'string' }, async (request, text) => text);
  app.post('/sign-in', async (request, reply) => {
    const { body, password, isEncrypted } = request, given = new URLSearchParams(body).get('password') || '';
    if (password) {
      const { isRight, wait_s } = await guesses.try(given, password, askerOf(request));
      if (!isRight) {
        log('sign-in refused');
        return signInPage(request, reply, wait_s ? { status: 429, trouble: 'wait', wait_s } : { trouble: 'wrong' });
      }
      reply.header('Set-Cookie', cookieFor(password, isEncrypted));
    }
    return reply.redirect('./', 303);
  });
}
