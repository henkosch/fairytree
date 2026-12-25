/* Which tests need the tree in 3D as fast as at home. GitHub's computers have no graphics card: their Chrome does not
 * draw it at all, or only a few times a second if it is told to. So these tests are left out there, and run on a
 * computer with a graphics card before a release (docs/releasing.md). */
import { hasChrome } from '../../tools/lib/chrome.js';

const noChrome = !hasChrome && 'there is no Chrome here (CHROME names its place)';
/** For `skip` of a test: why it cannot run here, or false. */
export const without3D = noChrome || (!!process.env.GITHUB_ACTIONS && 'there is no graphics card here');
