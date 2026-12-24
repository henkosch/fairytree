/* The connection to Home Assistant, by way of an MQTT broker: where the broker is, and how things stand. The fields
 * are made once, so nothing typed in them is lost while the state above them is drawn anew.
 */
import { PROJECT } from '../../ui/addresses.js';
import { button, el, toggle } from '../../ui/dom.js';
import { LANGUAGES, current } from '../../ui/i18n.js';
import { rebuild } from '../../ui/rebuild.js';
import { portFor, toSend } from './typed.js';

export const title = 'homeassistant.title';

const LOOK_MS = 1500;
/** Why there is no connection, in the server's words (server/home-assistant/mqtt/connection.js,
 * server/home-assistant/mqtt/client.js). */
const REASONS = {
  no_such_name: 'homeassistant.no_such_name',
  nobody: 'homeassistant.nobody',
  no_broker: 'homeassistant.no_broker',
  strange: 'homeassistant.strange',
  password: 'homeassistant.password',
  busy: 'homeassistant.busy',
  refused: 'homeassistant.refused',
  certificate: 'homeassistant.certificate',
  no_encryption: 'homeassistant.no_encryption',
  lost: 'homeassistant.lost',
  short: 'homeassistant.short',
  nowhere: 'homeassistant.nowhere',
};
/** What the server refuses, and the field it is about. */
const MISTAKES = {
  address: ['homeassistant.bad_address', 'address'],
  port: ['homeassistant.bad_port', 'port'],
  name: ['homeassistant.name_needed', 'name'],
  'password again': ['homeassistant.secret_again', 'password'],
};
/** What was typed and not sent yet, for when the panel is opened again. Only as long as the page is there. */
let typed = null;

export function open(box, { connection, page, t }) {
  const note = key => el('p', { className: 'note' }, t(key));
  const guide = file => `${PROJECT}/blob/main/docs/${file}`;
  const link = (key, file) => el('a', { href: guide(file), target: '_blank', rel: 'noopener' }, t(key));
  const state = el('div', { className: 'broker-state' });
  state.setAttribute('role', 'status');
  const mistake = el('p', { className: 'line' });
  mistake.setAttribute('role', 'alert');
  const buttons = el('div', { className: 'row' });
  const itsButtons = el('div', { className: 'row' }); // for the broker that Home Assistant names itself
  let now = null; // what the server said last
  let form = null; // what is in the fields
  let timer = 0;
  let isClosed = false;

  // ------------------------------------------------------------ how things stand
  function stateNow() {
    if (!now.on) return [];
    const { connected, why } = now;
    const isTrouble = why !== null;
    const lamp = el('i', { className: connected && !isTrouble ? 'well' : '' });
    let word = connected ? 'homeassistant.connected' : 'homeassistant.connecting';
    if (isTrouble && !connected) word = 'homeassistant.not_connected';
    const head = el('b', {}, lamp, t(word));
    if (connected) return [head, note(isTrouble ? 'homeassistant.deaf' : 'homeassistant.connected_note')];
    return isTrouble ? [head, el('p', {}, t(REASONS[why] ?? REASONS.refused)), note('homeassistant.tries')] : [head];
  }
  function draw() {
    state.hidden = !now.on;
    rebuild(state, stateNow);
    rebuild(buttons, () => choices({ isOn: now.on && !now.automatic }));
    rebuild(itsButtons, () => choices({ isOn: now.on && now.automatic }));
    showIfKept();
    topics.textContent = now.topics;
  }
  /** The buttons of a form; `isOn`: the connection it describes is switched on. */
  function choices({ isOn }) {
    const again = now.connected ? 'homeassistant.save' : 'homeassistant.again';
    const save = button(t(isOn ? again : 'homeassistant.connect'), null, 'plain main');
    save.type = 'submit';
    return [save, isOn ? button(t('homeassistant.switch_off'), switchOff) : null];
  }
  /** The server has a password only for the connection it knows. */
  function showIfKept() {
    const { address, port, tls } = toSend(form);
    const isTheSame = address === now.address && port === now.port && tls === now.tls;
    fields.password.placeholder = now.has_password && isTheSame ? t('homeassistant.secret_kept') : '';
  }
  function hear(said) {
    const isNews = JSON.stringify(said) !== JSON.stringify(now);
    now = said;
    if (isNews && !isClosed) draw();
  }
  /** While the panel is open, the server is asked again and again. */
  async function look() {
    try {
      hear(await connection.broker.get());
    } catch (e) {
      /* the page says by itself that the server does not answer */
    }
    if (!isClosed) timer = setTimeout(look, LOOK_MS);
  }

  // ------------------------------------------------------------------ the fields
  const fields = {};
  function field(key, name, props) {
    const input = el('input', { type: 'text', autocapitalize: 'off', spellcheck: false, ...props, name: `mqtt-${key}` });
    input.oninput = () => type(key, input.value);
    fields[key] = input;
    return el('label', { className: 'field' }, el('span', {}, t(name)), input);
  }
  function type(key, value) {
    form = { ...form, [key]: value };
    typed = form;
    showIfKept();
  }
  function languages() {
    const options = Object.entries(LANGUAGES).map(([id, name]) => el('option', { value: id, textContent: name }));
    const select = el('select', {}, ...options);
    select.onchange = () => type('language', select.value);
    fields.language = select;
    return el('label', { className: 'field' }, el('span', {}, t('homeassistant.language')), select);
  }
  const encryption = el('div');
  function drawEncryption() {
    rebuild(encryption, () => [
      toggle(t('homeassistant.encrypted'), form.tls, tls => {
        type('tls', tls);
        type('port', portFor(tls, Number(form.port)));
        fields.port.value = form.port;
        drawEncryption();
      }),
    ]);
  }
  const topics = el('code');

  // -------------------------------------------------------------------- what is done
  async function send(change) {
    mistake.textContent = '';
    try {
      hear(await connection.broker.change(change));
      return true;
    } catch (e) {
      const [text, key] = MISTAKES[e.reason] ?? ['ui.not_saved'];
      mistake.textContent = t(text);
      if (key === 'port') more.open = true;
      fields[key]?.focus();
      return false;
    }
  }
  /** `change()` is what is sent then. */
  const submits = change => async event => {
    event.preventDefault();
    if (!(await send(change()))) return;
    typed = null;
    fill();
    // On a phone the button is far below it.
    page.going.toTop();
  };
  const switchOff = () => send({ on: false });

  /** Puts into the fields what is typed, or else what the server has. */
  function fill() {
    const { address, port, tls, name, language } = now;
    const wasOn = address || now.on;
    form = typed ?? { address, port, tls, name, password: '', language: wasOn ? language : current() };
    for (const [key, input] of Object.entries(fields)) input.value = form[key];
    drawEncryption();
  }
  /** How the effects are called there, whichever broker it is. */
  const itsLanguage = el('div', { className: 'entry' }, languages(), note('homeassistant.language_note'));
  const more = el(
    'details',
    {},
    el('summary', {}, t('homeassistant.more')),
    el(
      'div',
      { className: 'entry' },
      encryption,
      field('port', 'homeassistant.port', { inputMode: 'numeric', autocomplete: 'off' }),
      itsLanguage,
    ),
  );
  const theForm = el(
    'form',
    { className: 'entry broker', onsubmit: submits(() => toSend(form)) },
    field('address', 'homeassistant.address', { autocomplete: 'off', inputMode: 'url' }),
    note('homeassistant.address_note'),
    field('name', 'homeassistant.name', { autocomplete: 'off' }),
    // Not that of the page: the browser must not offer or replace it.
    field('password', 'homeassistant.secret', { type: 'password', autocomplete: 'new-password' }),
    note('homeassistant.secret_note'),
    more,
    buttons,
  );
  /** For an app of Home Assistant, which is told by it where the broker is. */
  function itsForm() {
    const change = () => ({ on: true, automatic: true, language: form.language });
    return el('form', { className: 'entry broker', onsubmit: submits(change) }, itsLanguage, itsButtons);
  }
  /** The fields for a broker are only a side matter then. */
  function theWays() {
    const guideFile = `home-assistant${current() === 'hu' ? '.hu' : ''}.md`;
    const guided = el('p', { className: 'note' }, link('homeassistant.guide', guideFile));
    if (!now.can_be_automatic) return [note('homeassistant.how'), guided, theForm, mistake];
    const other = el('details', { open: now.on && !now.automatic }, el('summary', {}, t('homeassistant.other')), theForm);
    return [note('homeassistant.automatic'), guided, itsForm(), mistake, other];
  }
  const others = el(
    'details',
    {},
    el('summary', {}, t('homeassistant.others')),
    note('homeassistant.others_note'),
    el('p', {}, topics),
    el('p', {}, link('homeassistant.others_link', 'contracts/mqtt.md')),
  );

  async function begin() {
    now = await connection.broker.get();
    if (isClosed) return;
    fill();
    draw();
    box.append(
      el('p', { className: 'lead' }, t('homeassistant.what')),
      state,
      ...theWays(),
      others,
    );
    timer = setTimeout(look, LOOK_MS);
  }
  begin().catch(() => box.append(el('p', { className: 'line' }, t('setup.no_answer'))));
  return () => {
    isClosed = true;
    clearTimeout(timer);
  };
}
