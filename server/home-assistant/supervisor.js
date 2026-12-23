/* As an app of Home Assistant we are told by it which broker it uses, and get a name and a password of our own for
 * it, so nobody has to type anything. They are asked for anew at every connection and never kept.
 * (developers.home-assistant.io/docs/apps/communication#services-api)
 */
const ANSWER_MS = 5000;
/** Where to ask. Another place only in the tests. */
const supervisor = () => process.env.TREE_SUPERVISOR || 'http://supervisor';

export const isApp = () => !!process.env.TREE_HOME_ASSISTANT && !!process.env.SUPERVISOR_TOKEN;

/** { address, port, tls, name, password }, or null if there is no broker (yet). */
export async function brokerOfHomeAssistant() {
  try {
    const answer = await fetch(`${supervisor()}/services/mqtt`, {
      headers: { Authorization: `Bearer ${process.env.SUPERVISOR_TOKEN}` },
      signal: AbortSignal.timeout(ANSWER_MS),
    });
    if (!answer.ok) return null;
    const { host, port, ssl, username, password } = (await answer.json()).data;
    return { address: host, port: Number(port), tls: !!ssl, name: username, password };
  } catch (e) {
    return null;                         // it is just starting, for example
  }
}
