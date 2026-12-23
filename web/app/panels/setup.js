/* Setting up the lights: find them, name them and put them in order, and say
 * how they are wound, with the 3D tree following every answer. Nothing changes
 * on the real tree before "Done"; only a string that is asked to blinks. With
 * several trees this one is named here, too; that counts at once.
 */
import naturalTree, { usualTurns } from '../../trees/natural.js';
import { strings as treeStrings } from '../../effects/draw.js';
import { button as plain, el, nameInput, toggle } from '../dom.js';
import { copyOf, pictureOf } from '../../shared/screen.js';
import { widened } from '../../trees/look.js';
import { sampleRow } from './tree/cards.js';
import { nextName, treeName } from '../names.js';

export const title = 'setup.title', oneTree = true, ownTree = true, saysWhich = true;      // it has a field with the tree's name

/** What drivers ask for, as far as we have words for it; the rest is called what the driver calls it. */
const FIELDS = { address: 'setup.address', leds: 'setup.leds' };
/** What the server or a driver did not like about a string. */
const WRONG = { address: 'setup.wrong_address', leds: 'setup.wrong_leds', twice: 'setup.twice', elsewhere: 'setup.elsewhere' };
const MOST_TURNS = 30, UNKNOWN_LEDS = 100;
const TINTS = [[255, 150, 30], [40, 120, 255], [255, 40, 120], [60, 255, 90], [190, 80, 255]];

/** Shows how the wire runs: a light travels from each string's first LED, which stays white, to its last. */
const WIRE = {
  id: 'setup-wire', defaults: {},
  colors(t, p) {
    const n = treeStrings()[p.string - 1].length, tint = TINTS[(p.string - 1) % TINTS.length], at = (t / 8 % 1) * (n + 30);
    return Array.from({ length: n }, (_, i) => {
      if (i < 2) return [255, 255, 255];
      const behind = at - i, light = behind < 0 ? 0.05 : 0.05 + 0.95 * Math.exp(-behind / 7);
      return tint.map(c => Math.round(c * light));
    });
  },
};

// What was answered so far outlives the panel, until it is saved.
const drafts = {};               // tree -> its answers

export function open(box, { connection, view, page, t }) {
  const button = (key, onclick, className) => plain(t(key), onclick, className);
  /** Gives a control a name, so whoever is using it stays there when the panel is drawn anew. */
  const named = (key, e) => {
    e.dataset.key = key;
    return e;
  };
  const section = (key, ...children) => el('section', {}, el('h3', {}, t(key)), ...children);
  const style = document.head.appendChild(el('link', { rel: 'stylesheet', href: new URL('./setup/setup.css', import.meta.url).href }));

  const mine = page.state()?.tree ?? '1';
  let draft = drafts[mine] ?? null;
  let drivers = [], closed = false, busy = false;
  let found = null, searching = false, portTaken = false;        // the last search
  let said = '', bad = -1;                                       // what went wrong, and with which string
  let helpOpen = false, addOpen = false;
  // One id may be only the end of the other, as the program before 1.0 kept them.
  const sameId = (a, b) => !!a && !!b && (a.endsWith(b) || b.endsWith(a));
  const lights = f => `${f.driver} ${f.address || ''}`;
  const isOurs = f => draft.strings.some(s => s.address && (lights(s) === lights(f) || sameId(f.id, s.id)));

  // ------------------------------------------------------------ the 3D tree
  let timer = 0;
  /** While the wires are in the picture they have the screen, and their own name. */
  const lent = { name: () => t('setup.picture'), left: () => page.picture.putOwnUp() }, restore = () => {
    if (page.screen.isLentTo(lent)) page.screen.giveBack();
  };
  /** How it looks: as kept, or like the sample that was chosen here. */
  const lookNow = () => (draft.sample ? copyOf(draft.sample.screen).look : page.state()?.look);
  /** The tree as it was answered so far, unless a measured one is kept. */
  function preview() {
    clearTimeout(timer);
    if (closed || !draft?.strings.length || draft.keep) return restore();
    timer = setTimeout(() => {
      if (!draft) return;
      const look = lookNow();
      view.setLayout(widened({ ...naturalTree({ leds: draft.strings.map(s => s.leds || UNKNOWN_LEDS), ...draft.wound, smooth: draft.wound.regular }), guessed: true }, look?.width), pictureOf({ ...page.picture.shown(), tree: null }, look).looks);
      page.screen.borrow(lent);
      view.play(WIRE, {}, { at: view.seconds(), blend: 0.3 });
    }, 120);
  }

  // -------------------------------------------------------------- the lights
  async function search() {
    searching = true;
    draw();
    try {
      ({ found, port_taken: portTaken } = await connection.setup.search());
      said = '';
    } catch (e) {
      found = null;
      said = t('setup.no_answer');
    }
    searching = false;
    if (found && !found.length && !portTaken) helpOpen = true;
    if (!closed) draw();
  }
  function add({ driver, address, id, leds, name, tree }) {
    draft.strings.push({ driver, name: nextName(n => t('ui.string_n', { n }), draft.strings.map(s => s.name)), kind: name || '', guessed: true, ...(tree && { tree, move: true }), ...(address ? { address } : {}), ...(id ? { id } : {}), leds: leds || null });
    said = '';
    bad = -1;
    helpOpen = addOpen = false;
    draw();
    preview();
    // It joins the list further up, which a phone does not show at the time.
    box.querySelector('.setup-list').lastElementChild.scrollIntoView({ block: 'nearest' });
  }
  async function blink(string) {
    try {
      await connection.setup.blink({ ...string, leds: string.leds || UNKNOWN_LEDS });
      said = '';
    } catch (e) {
      said = t(e.refused ? 'setup.no_blink' : 'setup.no_answer');
    }
    bad = draft.strings.indexOf(string);
    if (!closed) draw();
  }
  const kindOf = s => s.kind || (s.driver === 'simulated' && t('setup.simulated_kind')) || drivers.find(d => d.id === s.driver)?.name || s.driver;
  const facts = (...parts) => el('span', { className: 'note' }, parts.filter(Boolean).join(' · '));
  const isReal = s => s.driver !== 'simulated';
  const count = s => (s.leds ? t('setup.leds_n', { n: s.leds }) : null);

  function ledsField(string, i) {
    const input = named('leds' + i, el('input', { type: 'number', min: 1, max: 2000, inputMode: 'numeric', value: string.leds || '' }));
    input.oninput = () => {
      string.leds = Math.round(Number(input.value)) || null;
      preview();
    };
    return el('label', { className: 'setup-field' + (i === bad ? ' bad' : '') }, t('setup.leds'), input);
  }
  function stringRow(string, i) {
    const name = named('name' + i, nameInput(string.name));
    name.addEventListener('input', () => {
      string.name = name.value;
    });
    const move = button('setup.up', () => {
      draft.strings.splice(i - 1, 0, ...draft.strings.splice(i, 1));
      draw();
      preview();
    });
    // The lights usually say how many LEDs they have. If not, only their owner knows.
    string.asked ??= !string.leds;
    // In the colour that its light has on the 3D tree, as long as that shows the wires.
    const dot = draft.keep ? null : el('i', { className: 'setup-dot' });
    if (dot) {
      dot.style.background = `rgb(${TINTS[i % TINTS.length].join()})`;
      dot.setAttribute('aria-hidden', 'true');
    }
    return el('li', {},
      el('label', { className: 'setup-field' }, el('span', {}, dot, t('setup.name')), name),
      facts(kindOf(string), count(string), string.address),
      string.asked ? ledsField(string, i) : null,
      string.tree ? el('span', { className: 'note' }, t('setup.moves', { name: nameOf(string.tree) })) : null,
      draft.keep && string.guessed ? el('span', { className: 'note' }, t('setup.not_measured')) : null,
      said && i === bad ? warning : null,
      el('div', { className: 'row' }, string.address ? named('blink' + i, button('setup.blink', () => blink(string))) : null, i ? named('up' + i, move) : null,
        button('setup.remove', () => {
          draft.strings.splice(i, 1);
          bad = -1;
          draw();
          preview();
        })));
  }
  const foundRow = f => el('li', {}, el('b', {}, f.name), facts(count(f), f.address), f.tree ? el('span', { className: 'note' }, t('setup.on_tree', { name: nameOf(f.tree) })) : null,
    el('div', { className: 'row' }, button(f.tree ? 'setup.move' : 'setup.add', () => add(f), f.tree ? 'plain' : 'plain main'), button('setup.blink', () => blink(f))));

  /** For lights the search does not see: a kind, and what its driver needs to know. Made once, so nothing typed gets lost. */
  function byHand() {
    const kinds = drivers.filter(d => d.id !== 'simulated');
    const kind = el('select', {}, ...kinds.map(d => el('option', { value: d.id, textContent: d.name })));
    const fields = el('div', { className: 'setup-form' }), note = el('p', { className: 'note' });
    let inputs = {};
    function drawFields() {
      inputs = {};
      fields.replaceChildren(...drivers.find(d => d.id === kind.value).settings.filter(s => s.key !== 'id').map(({ key, label }) => {
        const input = inputs[key] = named('hand-' + key, el('input', key === 'leds' ? { type: 'number', min: 1, max: 2000 } : { type: 'text', autocapitalize: 'off', spellcheck: false }));
        return el('label', { className: 'setup-field' }, FIELDS[key] ? t(FIELDS[key]) : label, input);
      }));
    }
    kind.onchange = drawFields;
    drawFields();
    named('kind', kind);
    const form = el('form', { className: 'setup-form' }, el('label', { className: 'setup-field' }, t('setup.kind'), kind), fields, el('div', { className: 'row' }, el('button', { className: 'plain', textContent: t('setup.add') })), note);
    form.onsubmit = async e => {
      e.preventDefault();
      const string = { driver: kind.value, ...Object.fromEntries(Object.entries(inputs).map(([key, input]) => [key, key === 'leds' ? Math.round(Number(input.value)) || null : input.value.trim()])) };
      if ('address' in string && !string.address) {
        inputs.address.focus();
        return;
      }
      if (isOurs(string)) {
        note.textContent = t('setup.twice');
        return;
      }
      if (string.address) {
        note.textContent = t('setup.asking');
        const answer = await connection.setup.search(string.address).then(r => r.found.find(f => f.driver === string.driver), () => null);
        if (closed) return;
        if (answer) Object.assign(string, answer, string.leds ? { leds: string.leds } : {});
        else {
          reset();
          add(string);
          said = t('setup.silent', { address: string.address });
          bad = draft.strings.length - 1;
          draw();
          return;
        }
      }
      reset();
      add(string);
    };
    const reset = () => {
      note.textContent = '';
      drawFields();
    };
    return form;
  }

  /** Only on the screen, for whoever has no lights yet or thinks about more of them. Made once, like the one above. */
  function byGuess() {
    const leds = named('simulated-leds', el('input', { type: 'number', min: 1, max: 2000, required: true, inputMode: 'numeric', value: UNKNOWN_LEDS }));
    const form = el('form', { className: 'setup-form' }, el('p', { className: 'note' }, t('setup.simulated_note')), el('label', { className: 'setup-field' }, t('setup.leds'), leds),
      el('div', { className: 'row' }, el('button', { className: 'plain', textContent: t('setup.add') })));
    form.onsubmit = e => {
      e.preventDefault();
      add({ driver: 'simulated', leds: Math.round(Number(leds.value)) });
    };
    return form;
  }

  // ----------------------------------------------------------------- winding
  function choice(key, options, now, set) {
    return el('fieldset', { className: 'setup-choice' }, el('legend', {}, t(key)), el('div', {}, ...options.map(([label, value]) => {
      const b = named(label, button(label, () => {
        set(value);
        draw();
        preview();
      }));
      b.setAttribute('aria-pressed', value === now);
      return b;
    })));
  }
  /** A new tree may be made of a sample here, too: its look, and the answers below as far as it knows them. */
  let sampleOpen = !!draft?.sample;
  function fromSample() {
    if (draft.had || page.state()?.look) return null;
    const row = sampleRow({ place: 'setup ', chosen: draft.sample?.key ?? null, choose(key, screen) {
      draft.sample = { key, screen };
      const { layout: { wound } } = copyOf(screen);
      if (wound) draft.wound = { ...wound };
      draw();
      preview();
    } }, t);
    const one = el('details', { open: sampleOpen }, el('summary', {}, t('setup.sample')), el('p', { className: 'note' }, t('setup.sample_note')), row);
    one.ontoggle = () => {
      sampleOpen = one.open;
    };
    return one;
  }
  function winding() {
    const { wound } = draft, many = draft.strings.length > 1, leds = draft.strings.map(s => s.leds || UNKNOWN_LEDS), all = leds.reduce((a, n) => a + n, 0);
    const turns = wound.turns ?? Math.round(2 * usualTurns(wound.stacked ? all : all / leds.length)) / 2;
    const say = v => t('setup.turns_n', { n: v.toLocaleString(document.documentElement.lang) });
    const slider = named('turns', el('input', { type: 'range', min: 1, max: MOST_TURNS, step: 0.5, value: turns })), shown = el('output', {}, say(turns));
    slider.setAttribute('aria-valuetext', say(turns));
    slider.oninput = () => {
      wound.turns = Number(slider.value);
      shown.textContent = say(wound.turns);
      slider.setAttribute('aria-valuetext', shown.textContent);
      preview();
    };
    return [
      el('p', { className: 'note' }, t('setup.wound_note')),
      choice('setup.from', [['setup.from_bottom', 'bottom'], ['setup.from_top', 'top']], wound.from, v => { wound.from = v; }),
      many ? choice('setup.together', [['setup.beside', false], ['setup.stacked', true]], wound.stacked, v => {
        wound.stacked = v;
        delete wound.turns;
      }) : null,
      // In front of the tree, to the left is clockwise seen from above.
      choice('setup.way', [['setup.left', true], ['setup.right', false]], wound.clockwise ?? false, v => { wound.clockwise = v; }),
      el('label', { className: 'slider' }, el('span', {}, t(many ? (wound.stacked ? 'setup.turns_all' : 'setup.turns_each') : 'setup.turns')), shown, slider),
      wound.regular === undefined ? null : named('regular', toggle(t('tree.regular'), wound.regular, on => {
        wound.regular = on;
        draw();
        preview();
      })),
    ];
  }

  // ----------------------------------------------------------- several trees
  const trees = () => page.state()?.trees, nameOf = id => (trees() ? treeName(trees(), id) : '');
  const change = (what, then = () => {}) => what.then(then, e => {
    said = t(e.reason === 'too many trees' ? 'setup.tree_most' : 'setup.no_answer');
    bad = -1;
    if (!closed) draw();
  });
  /** Made once, so nothing typed gets lost. */
  function treeField() {
    const { tree: id } = page.state(), input = named('tree', nameInput(nameOf(id)));
    input.onchange = () => {
      if (input.value.trim()) change(connection.setup.saveTree({ id, name: input.value }));
    };
    return el('label', { className: 'setup-field' }, t('setup.tree_name'), input);
  }

  // -------------------------------------------------------------------- done
  async function done() {
    const nameless = draft.strings.findIndex(s => !s.leds);
    if (nameless >= 0) return complain(nameless, 'setup.leds_missing');
    busy = true;
    said = '';
    draw();
    const strings = draft.strings.map(({ kind, asked, guessed, tree, ...string }) => string);
    let now;
    try {
      now = await connection.setup.save({ revision: draft.revision, strings, ...(strings.length && !draft.keep ? { wound: draft.wound, anew: draft.anew } : {}) });
      if (draft.sample) await connection.setup.saveLook(copyOf(draft.sample.screen).look);
    } catch (e) {
      busy = false;
      if (!closed) refused(e.answer);
      return;
    }
    draft = null;
    if (!page.screen.isLentTo(lent)) page.picture.putOwnUp();    // else it goes up when the picture is given back
    if (closed) return;
    const exact = now.measured && !now.unmeasured.length;
    if (!strings.some(isReal) || exact || !connection.can.scan) return page.going.up();
    restore();
    offerScan();
  }
  /** What the server does not like about it (POST api/setup), or nothing if it did not answer. */
  function refused({ string, key, now, tree } = {}) {
    // Pressed once more it moves: now its owner knows.
    if (tree) Object.assign(draft.strings[string], { tree, move: true });
    if (now) {
      begin(now);
      return complain(-1, 'setup.changed');
    }
    if (string >= 0) {
      draft.strings[string].asked ||= key === 'leds';
      return complain(string, WRONG[key] || 'setup.wrong');
    }
    complain(-1, 'setup.no_answer');
  }
  /** The strings play now, but only roughly in their places. A phone tells the rest. */
  function offerScan() {
    box.replaceChildren(el('p', { className: 'lead' }, t('setup.plays')), el('p', { className: 'note' }, t('setup.scan_offer')),
      el('div', { className: 'row' }, button('setup.scan_now', () => page.going.open('scan'), 'plain main'), button('setup.scan_later', () => page.going.up())));
    box.scrollIntoView({ block: 'end' });
    box.querySelector('button').focus({ preventScroll: true });
  }
  /** Says what is wrong where it can be put right, and goes there. */
  function complain(i, key) {
    said = t(key);
    bad = i;
    draw();
    (warning.closest('li') || warning).scrollIntoView({ block: 'start' });
    warning.closest('li')?.querySelector('.bad input')?.focus({ preventScroll: true });
  }
  const warning = el('p', { className: 'setup-warning', hidden: true });
  warning.setAttribute('role', 'status');

  /** What each driver says about its own lights, in the page's language if it can. */
  function steps() {
    const said = drivers.map(({ name, help = {} }) => [name, help[document.documentElement.lang] ?? help.en ?? Object.values(help)[0]]).filter(([, list]) => list?.length);
    return said.flatMap(([name, list]) => [el('h4', {}, name), el('ol', { className: 'setup-steps' }, ...list.map(step => el('li', {}, step)))]);
  }

  let hand = null, guess = null, guessOpen = false, field = null, focused = null;
  function draw() {
    // Who is typing or choosing goes on where they are.
    const active = box.contains(document.activeElement) ? document.activeElement : null, selection = active?.type === 'text' ? [active.selectionStart, active.selectionEnd] : null;
    focused = active?.dataset.key ?? null;
    warning.textContent = said;
    warning.hidden = !said;
    const more = found?.filter(f => !isOurs(f)) || [];
    const help = el('details', { open: helpOpen }, el('summary', {}, t('setup.help')), ...steps(), el('p', { className: 'note' }, t('setup.help_network')));
    help.ontoggle = () => {
      helpOpen = help.open;
    };
    hand ??= byHand();
    const handed = el('details', { open: addOpen }, el('summary', {}, t('setup.by_hand')), hand);
    handed.ontoggle = () => {
      addOpen = handed.open;
    };
    guess ??= byGuess();
    const guessed = el('details', { open: guessOpen }, el('summary', {}, t('setup.simulated')), guess);
    guessed.ontoggle = () => {
      guessOpen = guessed.open;
    };
    const searchButton = named('search', button(searching ? 'setup.searching' : found ? 'setup.search_again' : 'setup.search', search, draft.strings.length || more.length ? 'plain' : 'plain main'));
    searchButton.disabled = searching;
    const result = searching ? 'setup.searching_note' : portTaken ? 'setup.port_taken' : !found ? null : !found.length && !draft.strings.some(isReal) ? 'setup.nothing' : !more.length ? 'setup.no_more' : 'setup.found';
    const end = button(busy ? 'setup.saving' : 'setup.done', done, 'plain main');
    end.disabled = busy;

    if (trees()) field ??= treeField();

    box.replaceChildren(field ?? '',
      section('setup.lights',
        said === t('setup.changed') ? warning : null,
        el('p', { className: 'note' }, t(draft.strings.length ? 'setup.lights_note' : draft.had ? 'setup.lights_gone' : 'setup.lights_none'), draft.strings.length && !draft.keep ? ' ' + t('setup.lights_dots') : ''),
        el('ul', { className: 'setup-list' }, ...draft.strings.map(stringRow)),
        el('h4', {}, t('setup.real')),
        el('p', { className: 'note' }, t('setup.real_note')),
        el('div', { className: 'row' }, searchButton),
        result ? el('p', { className: 'note' }, t(result)) : null,
        el('ul', { className: 'setup-list' }, ...more.map(foundRow)),
        more.length || draft.strings.some(s => s.address) ? el('p', { className: 'note' }, t('setup.blink_note')) : null,
        help, handed, guessed),
      draft.strings.length ? fromSample() ?? '' : '',
      draft.strings.length ? section('setup.wound', ...(draft.keep
        ? [el('p', { className: 'note' }, t('setup.measured')), el('div', { className: 'row' }, button('setup.wind_again', () => {
          draft.keep = false;
          draft.anew = true;
          draw();
          preview();
        }))]
        : winding()), el('p', { className: 'note' }, t('setup.only_picture')), el('div', { className: 'row' }, named('picture', button('tree.title', () => page.going.open('tree'))))) : '',
      said === t('setup.changed') || draft.strings[bad] ? '' : warning, draft.strings.length || draft.had ? el('div', { className: 'setup-end' }, el('p', { className: 'note' }, t('setup.done_note')), end) : '');
    const again = focused && box.querySelector(`[data-key="${focused}"]`);
    if (again) {
      again.focus({ preventScroll: true });
      if (selection) again.setSelectionRange(...selection);
    }
  }
  /** Starts from what is on the tree now, or was copied from its sample. */
  function begin(now) {
    drivers = now.drivers;
    draft = { revision: now.revision, strings: now.strings.map((s, i) => ({ ...s, name: s.name || t('ui.string_n', { n: i + 1 }), guessed: now.unmeasured.includes(i) })), had: now.strings.length > 0, keep: now.measured,
      wound: { from: 'bottom', stacked: false, ...now.wound } };
  }

  async function start() {
    let now;
    try {
      now = await connection.setup.get();
    } catch (e) {
      warning.textContent = t('setup.no_answer');
      warning.hidden = false;
      if (!closed) box.append(warning);
      return;
    }
    if (closed) return;
    // Answers from before count only as long as nobody else has changed anything.
    if (draft?.revision === now.revision) drivers = now.drivers;
    else begin(now);
    draw();
    preview();
    if (!draft.strings.length) search();
  }
  start();
  return () => {
    closed = true;
    drafts[mine] = draft;
    clearTimeout(timer);
    restore();
    style.remove();
  };
}
