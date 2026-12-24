/* As an app of Home Assistant we are told by it which broker it uses, and get a name and a password of our own for
 * it, so nobody has to type anything. They are asked for anew at every connection and never kept. It also says where
 * our page is in it.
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

/** What it answers, or null: it is just starting, for example. */
async function ask(path) {
  try {
    const answer = await fetch(`${supervisor()}${path}`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(ANSWER_MS),
    });
    // Read also if it is a no: an answer nobody reads keeps its connection.
    const { data } = await answer.json();
    return answer.ok ? data : null;
  } catch (e) {
    return null;
  }
}
/** { address, port, tls, name, password }, or null if there is no broker (yet). */
export async function brokerOfHomeAssistant() {
  const service = await ask('/services/mqtt');
  if (!service) return null;
  const { host, port, ssl, username, password } = service;
  return { address: host, port: Number(port), tls: !!ssl, name: username, password };
}

/** Since this version the page of an app is at /app/ID (homeassistant/components/hassio, the panel "app"). */
const HAS_APP_PAGES = [2026, 2];
function hasAppPages(version) {
  const [year, month] = String(version).split('.').map(Number);
  return year > HAS_APP_PAGES[0] || (year === HAS_APP_PAGES[0] && month >= HAS_APP_PAGES[1]);
}
/** The address of our page inside Home Assistant, for the button on the page of a device; null if we are no app of it, or
 * nobody can say. The scheme: developers.home-assistant.io/docs/device_registry_index, "configuration_url". */
export async function pageInHomeAssistant() {
  if (!isApp()) return null;
  const [app, home] = await Promise.all([ask('/addons/self/info'), ask('/info')]);
  return app?.slug && hasAppPages(home?.homeassistant) ? `homeassistant://app/${app.slug}` : null;
}
