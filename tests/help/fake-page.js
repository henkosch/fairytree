/* Just enough of a browser's page to press the buttons of a panel in a test. */
class Element {
  constructor(tag) {
    this.tag = tag;
    this.children = [];
    this.attributes = {};
    this.dataset = {};
    this.className = '';
    this.own = '';
  }
  get tagName() {
    return this.tag.toUpperCase();
  }
  append(...more) {
    this.children.push(...more);
    for (const one of more) if (typeof one === 'object') one.parentNode = this;
  }
  contains(other) {
    return this.all().includes(other);
  }
  replaceChildren(...more) {
    this.children = [];
    this.append(...more);
  }
  replaceWith(other) {
    const { children } = this.parentNode;
    children[children.indexOf(this)] = other;
    other.parentNode = this.parentNode;
  }
  matches(tags) {
    return tags.split(/,\s*/).includes(this.tag);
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
  globalThis.localStorage ??= { getItem: () => null, setItem() {} };
}
/** The button that says this. */
export const button = (box, text) => box.all().find(e => e.tag === 'button' && e.textContent === text);
/** What the browser keeps for a page, in a map the test can look into. */
export const storageIn = kept => ({
  getItem: key => kept.get(key) ?? null,
  setItem: (key, value) => kept.set(key, value),
});
