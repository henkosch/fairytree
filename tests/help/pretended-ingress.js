/* What Home Assistant puts in front of the page of an app, as far as the page can tell: its own page with
 * the app's in a frame, and a cookie that lets it in for a while. After home-assistant/frontend,
 * src/panels/app/ha-panel-app.ts, and home-assistant/supervisor, supervisor/api/ingress.py.
 */
import http from 'node:http';

const FRAMED_AT = '/api/hassio_ingress/made-up-token/';
/** It gets a new cookie when the test says so, not when it is time. */
const OUTER_PAGE = `<!DOCTYPE html><meta charset="utf-8"><title>Home Assistant</title>
<style>body { margin: 0 } iframe { border: 0; width: 100vw; height: 100vh }</style>
<script>
  async function renew() {
    const session = await (await fetch('/new-session')).text();
    document.cookie = 'ingress_session=' + session + ';path=/api/hassio_ingress/;SameSite=Strict';
  }
  renew().then(() => {
    const frame = document.createElement('iframe');
    frame.src = '${FRAMED_AT}';
    document.body.append(frame);
  });
</script><body>`;

/** In front of the server at that port. Returns { url, refused(), endSessions(), close() }. */
export async function openPretendedIngress(port) {
  const sessions = new Set();
  let made = 0;
  let refused = 0;

  function passOn(request, answer) {
    const path = '/' + request.url.slice(FRAMED_AT.length);
    const { method, headers } = request;
    const asked = http.request({ host: '127.0.0.1', port, method, path, headers }, given => {
      answer.writeHead(given.statusCode, given.headers);
      given.pipe(answer);
    });
    asked.on('error', () => answer.destroy());
    answer.on('close', () => asked.destroy());
    request.pipe(asked);
  }
  function newSession() {
    const session = `session-${++made}`;
    sessions.add(session);
    return session;
  }
  const isLetIn = ({ headers }) => sessions.has(/ingress_session=([\w-]+)/.exec(headers.cookie)?.[1]);

  const server = http.createServer((request, answer) => {
    if (request.url === '/new-session') return answer.end(newSession());
    if (!request.url.startsWith(FRAMED_AT)) return answer.setHeader('Content-Type', 'text/html').end(OUTER_PAGE);
    if (isLetIn(request)) return passOn(request, answer);
    refused++;
    return answer.writeHead(401, { 'Content-Type': 'text/plain; charset=utf-8' }).end('401: Unauthorized');
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  return {
    url: `http://127.0.0.1:${server.address().port}/`,
    /** How many requests were not let in so far. */
    refused: () => refused,
    /** As after a quarter of an hour in which nobody asked for anything. */
    endSessions: () => sessions.clear(),
    close() {
      server.closeAllConnections();
      server.close();
    },
  };
}
