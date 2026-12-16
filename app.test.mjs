import assert from 'node:assert/strict';
import { test } from 'node:test';

let activeElement = null;

class FakeElement {
  constructor(tag) {
    this.tagName = tag.toUpperCase();
    this.attrs = {};
    this.children = [];
    this.parentElement = null;
    this.className = '';
    this.id = '';
    this.textContent = '';
    this.value = '';
    this.dataset = {};
    this.listeners = {};
  }
  setAttribute(name, value) { this.attrs[name] = String(value); }
  getAttribute(name) { return Object.hasOwn(this.attrs, name) ? this.attrs[name] : null; }
  removeAttribute(name) { delete this.attrs[name]; }
  append(...nodes) { for (const node of nodes) { node.parentElement = this; this.children.push(node); } }
  prepend(...nodes) { for (const node of nodes) { node.parentElement = this; this.children.unshift(node); } }
  insertAdjacentElement(_position, node) {
    const parent = this.parentElement;
    const index = parent.children.indexOf(this);
    node.parentElement = parent;
    parent.children.splice(index + 1, 0, node);
  }
  addEventListener(type, handler) { (this.listeners[type] ??= []).push(handler); }
  remove() {
    if (!this.parentElement) return;
    const siblings = this.parentElement.children;
    siblings.splice(siblings.indexOf(this), 1);
    this.parentElement = null;
  }
  matches(selector) {
    if (selector.startsWith('.')) return this.className.split(/\s+/).includes(selector.slice(1));
    if (selector.startsWith('[')) return Object.hasOwn(this.attrs, selector.slice(1, -1));
    return this.tagName === selector.toUpperCase();
  }
  closest(selector) {
    let node = this;
    while (node) {
      if (node.matches(selector)) return node;
      node = node.parentElement;
    }
    return null;
  }
  querySelectorAll(selector) {
    const found = [];
    const walk = node => {
      for (const child of node.children) {
        if (child.matches(selector)) found.push(child);
        walk(child);
      }
    };
    walk(this);
    return found;
  }
  contains(node) {
    let current = node;
    while (current) {
      if (current === this) return true;
      current = current.parentElement;
    }
    return false;
  }
  focus() { activeElement = this; }
}

const main = new FakeElement('main');
const feedback = new FakeElement('p');
const document = {
  get activeElement() { return activeElement; },
  querySelector(selector) {
    if (selector === '#workspace') return main;
    if (selector === '#feedback') return feedback;
    return null;
  },
  createElement(tag) { return new FakeElement(tag); },
};
const store = new Map();
globalThis.document = document;
globalThis.localStorage = {
  getItem: key => store.get(key) ?? null,
  setItem: (key, value) => store.set(key, value),
  removeItem: key => store.delete(key),
};
store.set('demo:quote-to-invoice-desk:v1', JSON.stringify({ version: 1, data: { draft: 'broken', quotes: null, next: 0 } }));
globalThis.FormData = class {
  constructor(form) { this.form = form; }
  *[Symbol.iterator]() {
    for (const control of this.form.querySelectorAll('[name]')) {
      yield [control.getAttribute('name'), control.value];
    }
  }
};

await import('./app.mjs');

function field(tag, name, value = '') {
  const input = new FakeElement(tag);
  input.setAttribute('name', name);
  input.value = value;
  const label = new FakeElement('label');
  label.append(input);
  return { input, label };
}

function findById(root, id) {
  for (const child of root.children) {
    if (child.id === id) return child;
    const found = findById(child, id);
    if (found) return found;
  }
  return null;
}

function submit(form) {
  for (const handler of main.listeners.submit) handler({ target: form, preventDefault() {} });
}

test('corrupt saved demo data falls back to the seeded state', () => {
  assert.equal(feedback.dataset.tone, 'error');
  assert.match(feedback.textContent, /could not be read/);
  assert.match(main.innerHTML, /Draft quote/);
});

test('invalid quote line fields are marked individually and valid fields clear', () => {
  const form = new FakeElement('form');
  form.dataset.action = 'line';
  form.dataset.id = '';
  const description = field('input', 'description', '');
  const qty = field('input', 'qty', '0');
  const price = field('input', 'price', '');
  form.append(description.label, qty.label, price.label);
  main.append(form);

  submit(form);

  for (const control of [description.input, qty.input, price.input]) {
    assert.equal(control.getAttribute('aria-invalid'), 'true');
  }
  const ids = [description.input, qty.input, price.input].map(control => control.getAttribute('aria-describedby'));
  assert.equal(new Set(ids).size, 3);
  assert.match(findById(main, ids[0]).textContent, /Enter line description/);
  assert.match(findById(main, ids[1]).textContent, /whole number/);
  assert.match(findById(main, ids[2]).textContent, /Enter unit price/);
  const summary = main.querySelectorAll('.error-summary')[0];
  assert.ok(summary);
  assert.equal(summary.parentElement, form);
  assert.equal(document.activeElement, summary);
  assert.equal(summary.getAttribute('role'), 'alert');
  assert.equal(summary.getAttribute('tabindex'), '-1');

  description.input.value = 'Steel bracket';
  qty.input.value = '0';
  price.input.value = '18.40';
  submit(form);

  assert.equal(description.input.getAttribute('aria-invalid'), null);
  assert.equal(price.input.getAttribute('aria-invalid'), null);
  assert.equal(qty.input.getAttribute('aria-invalid'), 'true');
  assert.equal(description.input.getAttribute('aria-describedby'), null);
  assert.equal(price.input.getAttribute('aria-describedby'), null);
  assert.equal(findById(main, ids[0]), null);
  assert.equal(findById(main, ids[2]), null);
  const nextNote = findById(main, qty.input.getAttribute('aria-describedby'));
  assert.match(nextNote.textContent, /whole number/);
  const nextSummary = main.querySelectorAll('.error-summary')[0];
  assert.ok(nextSummary);
  assert.equal(document.activeElement, nextSummary);
  assert.equal(nextSummary.parentElement, form);
});
