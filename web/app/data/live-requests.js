/* What trying code on the real tree asks of the server: see docs/api/openapi.json,
 * "Live pictures". The connection hands this out as `connection.live`, for the tree it
 * is about. Nothing here ever holds code: pictures are all the server gets.
 */
/** Whether a password was set or changed, so the page loads again and asks for it. */
export let signedOut = false;
export function signInAgain() {
  signedOut = true;
  location.reload();
  return new Promise(() => {});
}

/** `of(path)` is the whole address of a request, with the tree in it. `changed` is called when it began or ended. */
export function liveRequests(of, changed) {
  /** An error has `status` and the server's word for it, if the server said no; otherwise nobody answered. */
  async function ask(what, options, patience) {
    const r = await fetch(of('live/' + what), { method: 'POST', signal: AbortSignal.timeout(patience), ...options });
    // A password was set: the server has a sign-in page in our place.
    if (r.status === 401) return signInAgain();
    const answer = await r.json().catch(() => ({}));
    if (!r.ok)
      throw Object.assign(new Error(answer.error || r.status), { status: r.status, word: answer.why ?? answer.error });
    return answer;
  }
  const json = body => ({ headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return {
    /** Resolves to { token, leds, lead_s }. With `quick` pictures are shown at once, one at a time. */
    begin: ({ quick = false } = {}) => ask('begin', json(quick ? { quick } : {}), 10000),
    /** Pictures from number `from` on, r, g, b of every LED. Resolves to { due }. `made_s` is for quick ones: when it was
     * made, on any clock that goes on evenly. */
    pictures: (token, from, colours, made_s) =>
      ask(
        `pictures?from=${from}${made_s === undefined ? '' : `&made=${Math.round(1000 * made_s)}`}`,
        { headers: { 'Content-Type': 'application/octet-stream', 'Live-Token': token }, body: colours },
        made_s === undefined ? 2000 : 1000, // after so long nobody wants a quick one any more
      ),
    /** Also from a page that is just being closed. */
    stop: token => ask('stop', { ...json({ token }), keepalive: true }, 5000).then(changed, () => {}),
    changed,
  };
}
