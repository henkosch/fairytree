/* What the program is told when it runs as an app of Home Assistant: from there
 * comes what the person has set on the app's page (config.yaml has the list). */
import fs from 'node:fs';

const OPTIONS = '/data/options.json';

/** The environment for server.js. */
export function appSettings(file = OPTIONS) {
  const { home_network: isOpen } = JSON.parse(fs.readFileSync(file, 'utf8'));
  return {
    // The app's folder among those a person can reach, for effects and drivers of their own.
    TREE_DATA: '/config',
    TREE_HOME_ASSISTANT: isOpen ? 'open' : 'only',
  };
}
