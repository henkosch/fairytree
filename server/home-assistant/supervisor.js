/* As an app of Home Assistant we are told by it which broker it uses, and get a name and a password of our own for
 * it, so nobody has to type anything. They are asked for anew at every connection and never kept.
 * (developers.home-assistant.io/docs/apps/communication#services-api)
 */
const ANSWER_MS = 5000;
/** Where to ask. Another place only in the tests. */
const supervisor = () => process.env.TREE_SUPERVISOR || 'http://supervisor';

/** What lets us ask. The players and other programs that are started from here inherit the environment, and this is
 * none of their business: so it is taken out of it at once. */
const { SUPERVISOR_TOKEN: token } = process.env;
delete process.env.SUPERVISOR_TOKEN;

export const isApp = () => !!process.env.TREE_HOME_ASSISTANT && !!token;

/** { address, port, tls, name, password }, or null if there is no broker (yet). */
export async function brokerOfHomeAssistant() {
  try {
    const answer = await fetch(`${supervisor()}/services/mqtt`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(ANSWER_MS),
    });
    // Read also if it is a no: an answer nobody reads keeps its connection.
    const { data } = await answer.json();
    if (!answer.ok) return null;
    const { host, port, ssl, username, password } = data;
    return { address: host, port: Number(port), tls: !!ssl, name: username, password };
  } catch (e) {
    return null;                         // it is just starting, for example
  }
}
