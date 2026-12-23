/* Whether other light programs, xLights or LedFx for example, may play on this
 * tree; what has to be entered there; and what comes from them just now.
 */
import { PROJECT } from '../../ui/addresses.js';
import { button, el, toggle } from '../../ui/dom.js';
import { current } from '../../ui/i18n.js';
import { keyed, refill } from '../../ui/refill.js';
import { arriving } from './arriving.js';

export const title = 'programs.title';
export const oneTree = true;

const PORTS = { min: 1024, max: 65535 };
const isAddress = name => /^[\d.]+$/.test(name) || name.includes(':');

export function open(box, { connection, page, t }) {
  const note = (key, values) => el('p', { className: 'note' }, t(key, values));
  let said = '';
  let drawn = '';

  /** Tells the server, and says so if that does not work. */
  async function set(changes) {
    said = '';
    try {
      await connection.setup.saveReceived(changes);
    } catch (e) {
      said = t('ui.not_saved');
    }
    draw(page.state(), true);
  }

  // It is made once, so nothing typed in it gets lost when the panel is drawn anew.
  const port = keyed('port', el('input', { type: 'number', inputMode: 'numeric', ...PORTS }));
  port.onchange = () => {
    const wanted = Number(port.value);
    if (Number.isInteger(wanted) && wanted >= PORTS.min && wanted <= PORTS.max) return set({ port: wanted });
    port.value = page.state().received.port;
    return undefined;
  };

  /** What the other program has to be told. */
  function whatToEnter({ leds }) {
    const { hostname } = location;
    const address = isAddress(hostname) ? hostname : t('programs.address_here');
    const fact = (key, value) => el('li', {}, el('span', {}, t(key)), value);
    const facts = [
      fact('programs.protocol', el('b', {}, 'DDP')),
      fact('programs.address', el('b', {}, address)),
      fact('programs.leds', el('b', {}, t('programs.leds_n', { leds, channels: 3 * leds }))),
    ];
    const guide = `${PROJECT}/blob/main/docs/programs${current() === 'hu' ? '.hu' : ''}.md`;
    const steps = el('a', { href: guide, target: '_blank', rel: 'noopener' }, t('programs.guide'));
    return el(
      'section',
      {},
      el('h3', {}, t('programs.enter')),
      el('ul', { className: 'programs-facts' }, ...facts),
      el('label', { className: 'programs-port' }, el('span', {}, t('programs.port')), port),
      note('programs.port_note'),
      el('p', {}, steps),
    );
  }
  function whatComes(received) {
    const { texts, canResume } = arriving(received);
    const lines = texts.map(([key, values], i) => el('p', { className: i ? 'note' : '' }, t(key, values)));
    const again = canResume ? button(t('programs.resume'), () => set({ resume: true }), 'plain main') : null;
    const box_ = el('div', {}, ...lines);
    box_.setAttribute('role', 'status');
    return el('section', {}, el('h3', {}, t('programs.now')), box_, again && el('div', { className: 'row' }, again));
  }
  function draw(state, isChanged = false) {
    const received = state?.received;
    const key = JSON.stringify([received, said]);
    if (!received || (key === drawn && !isChanged)) return;
    drawn = key;
    if (document.activeElement !== port) port.value = received.port;
    refill(box, () => [
      el('p', { className: 'lead' }, t('programs.what')),
      toggle(t('programs.allow'), received.on, on => set({ on })),
      said ? el('p', { className: 'line' }, said) : null,
      note(received.on ? 'programs.on' : 'programs.off'),
      ...(received.on ? [whatComes(received), whatToEnter(received)] : []),
    ]);
  }
  draw(page.state());
  return page.listen(state => draw(state));
}
