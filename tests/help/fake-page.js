/* Just enough of a browser's page to press the buttons of a panel in a test. */
class Element {
  constructor(tag) {
    this.tag = tag;
    this.children = [];
    this.attributes = {};
    this.dataset = {};
    this.className = '';
    this.own = '';
    if (tag === 'input') this.value = '';
  }
  get tagName() {
    return this.tag.toUpperCase();
  }
  append(...more) {
    for (const one of more) {
      if (typeof one === 'object') one.leave();
      this.children.push(one);
      if (typeof one === 'object') one.parentNode = this;
    }
    // A choice begins with the first of its options.
    if (this.tag === 'select') this.value ??= this.children[0]?.value;
  }
  /** Out of where it is. What has the focus loses it, as in a browser. */
  leave() {
    const { activeElement } = globalThis.document;
    if (this.parentNode && activeElement && this.contains(activeElement)) globalThis.document.activeElement = null;
    if (this.parentNode) this.parentNode.children = this.parentNode.children.filter(one => one !== this);
    this.parentNode = null;
  }
  contains(other) {
    return this.all().includes(other);
  }
  replaceChildren(...more) {
    for (const one of [...this.children]) if (typeof one === 'object') one.leave();
    this.children = [];
    this.append(...more);
  }
  replaceWith(other) {
    const { children } = this.parentNode;
    children[children.indexOf(this)] = other;
    other.parentNode = this.parentNode;
  }
  matches(tags) {
    return tags.split(/,\s*/).some(one => this.is(one));
  }
  /** A selector of one tag, or of one `data-` attribute with or without a value. */
  is(selector) {
    const [, name, value] = /^\[data-([\w-]+)(?:="(.*)")?\]$/.exec(selector) ?? [];
    if (!name) return selector === this.tag;
    return value === undefined ? name in this.dataset : this.dataset[name] === value;
  }
  /** Not in something hidden, nor in closed details, of which only the summary is seen. */
  checkVisibility() {
    const { parentNode: around } = this;
    if (this.hidden || (around?.tag === 'details' && !around.open && this.tag !== 'summary')) return false;
    return around?.checkVisibility() ?? true;
  }
  closest(tags) {
    return this.matches(tags) ? this : (this.parentNode?.closest(tags) ?? null);
  }
  setAttribute(name, value) {
    this.attributes[name] = String(value);
  }
  getAttribute(name) {
    return this.attributes[name] ?? null;
  }
  focus() {
    globalThis.document.activeElement = this;
  }
  select() {}
  setSelectionRange(...range) {
    this.selection = range;
  }
  set textContent(text) {
    this.own = text;
    this.children = [];
  }
  get textContent() {
    return this.own + this.children.map(c => (typeof c === 'string' ? c : c.textContent)).join('');
  }
  /** Every element inside, itself included. */
  all() {
    return [this, ...this.children.flatMap(c => (typeof c === 'string' ? [] : c.all()))];
  }
  querySelectorAll(tags) {
    return this.all().filter(e => e.matches(tags));
  }
  querySelector(tags) {
    return this.querySelectorAll(tags)[0] ?? null;
  }
}
export const element = tag => new Element(tag);
export function fakePage() {
  globalThis.document = { createElement: element, documentElement: { lang: 'en' }, activeElement: null };
  globalThis.CSS ??= { escape: text => text };
  globalThis.localStorage ??= { getItem: () => null, setItem() {} };
}
/** The button that says this. */
export const button = (box, text) => box.all().find(e => e.tag === 'button' && e.textContent === text);
/** What the browser keeps for a page, in a map the test can look into. */
export const storageIn = kept => ({
  getItem: key => kept.get(key) ?? null,
  setItem: (key, value) => kept.set(key, value),
});
