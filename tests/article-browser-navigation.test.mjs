import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { transformSync } from 'esbuild';

const source = await readFile(new URL('../src/scripts/features/article-browser.ts', import.meta.url), 'utf8');
const styles = await readFile(new URL('../src/styles/articles.css', import.meta.url), 'utf8');
const { code } = transformSync(source, { loader: 'ts', format: 'cjs', target: 'es2022' });

class Node extends EventTarget {
  constructor(name) {
    super();
    this.name = name;
    this.dataset = {};
    this.attributes = new Map();
    this.listeners = new Map();
    this.classes = new Set();
    this.classList = {
      toggle: (name, enabled) => enabled ? this.classes.add(name) : this.classes.delete(name),
    };
  }
  addEventListener(type, listener) {
    this.listeners.set(type, listener);
    super.addEventListener(type, listener);
  }
  removeEventListener(type, listener) {
    if (this.listeners.get(type) === listener) this.listeners.delete(type);
    super.removeEventListener(type, listener);
  }
  setAttribute(name, value) { this.attributes.set(name, value); }
  removeAttribute(name) { this.attributes.delete(name); }
  closest(selector) { return selector === 'a.filter-chip' && this.name === 'link' ? this : null; }
  animate(frames, options) { this.animation = { frames, options }; }
  replaceWith(node) { this.replacement = node; }
  querySelector(selector) {
    if (selector === '.article-browser-list') return this.list || null;
    return null;
  }
}

function fixture() {
  const cleanups = [], pushed = [], fetched = [];
  const all = Object.assign(new Node('link'), { href: 'https://unit.example/articles/' });
  const technology = Object.assign(new Node('link'), { href: 'https://unit.example/articles/category/technology/' });
  const nav = new Node('nav');
  nav.querySelectorAll = () => [all, technology];
  const nextList = new Node('list');
  const nextResults = new Node('results');
  nextResults.list = nextList;
  const currentResults = new Node('results');
  const root = new Node('root');
  root.querySelector = selector => selector === '.article-browser-categories' ? nav
    : selector === '[data-article-browser-results]' ? currentResults
    : selector === '.article-browser-list' ? (currentResults.replacement?.list || null) : null;
  root.setAttribute = (name, value) => { if (name === 'aria-busy') root.busy = value; };
  root.removeAttribute = name => { if (name === 'aria-busy') root.busy = undefined; };

  const sourceDocument = {
    title: '浏览文章 · 技术 · Henry 的空间',
    querySelector: selector => selector === '[data-article-browser-results]' ? nextResults : null,
  };
  const headNodes = [];
  const document = Object.assign(new EventTarget(), {
    body: Object.assign(new EventTarget(), { isConnected: true }),
    title: '浏览文章 · Henry 的空间',
    head: { append: node => headNodes.push(node) },
    querySelector: selector => selector === '.article-browser' ? root : null,
    querySelectorAll: () => [],
    importNode: node => node,
  });
  const location = { href: 'https://unit.example/articles/', origin: 'https://unit.example', pathname: '/articles/', search: '', assign: href => { location.assigned = href; } };
  const history = { state: { index: 3 }, pushState: (state, _, url) => pushed.push({ state, url }) };
  const module = { exports: {} };
  const updates = [];
  nav.addEventListener('article-browser:update', () => updates.push(true));
  vm.runInNewContext(code, {
    module, exports: module.exports, require: name => {
      assert.equal(name, './page-lifecycle');
      return { createPageScope: () => ({ current: () => true, cleanup: fn => cleanups.push(fn) }) };
    },
    AbortController, DOMParser: class { parseFromString() { return sourceDocument; } },
    Event, EventTarget, URL, document, location, history,
    window: { matchMedia: () => ({ matches: false }) },
    fetch: async url => {
      fetched.push(String(url));
      return { ok: true, text: async () => '<html></html>' };
    },
  });
  module.exports.initArticleBrowserNavigation();
  return { all, technology, nav, root, document, location, pushed, fetched, updates, cleanups, headNodes };
}

const tick = () => new Promise(resolve => setImmediate(resolve));

test('category clicks swap only the article results and keep the page shell alive', async () => {
  const f = fixture();
  let prevented = false;
  f.nav.listeners.get('click')({
    target: f.technology, button: 0, defaultPrevented: false,
    preventDefault: () => { prevented = true; },
  });
  await tick();
  assert.equal(prevented, true);
  assert.deepEqual(f.fetched, [f.technology.href]);
  assert.equal(f.technology.classes.has('active'), true);
  assert.equal(f.technology.attributes.get('aria-current'), 'page');
  assert.equal(f.all.classes.has('active'), false);
  assert.equal(f.document.title, '浏览文章 · 技术 · Henry 的空间');
  assert.equal(f.pushed[0].url, f.technology.href);
  assert.equal(f.updates.length, 1);
  assert.equal(f.root.busy, undefined);
});

test('modified links and an already selected category never trigger a partial request', async () => {
  const f = fixture();
  f.nav.listeners.get('click')({
    target: f.technology, button: 0, defaultPrevented: false, metaKey: true,
    preventDefault() { throw new Error('modified click must stay native'); },
  });
  f.nav.listeners.get('click')({
    target: Object.assign(new Node('link'), { href: f.location.href }), button: 0, defaultPrevented: false,
    preventDefault() {},
  });
  await tick();
  assert.deepEqual(f.fetched, []);
});
test('the partial swap uses a native view transition while suppressing only the page root fade', () => {
  assert.match(source, /document\.startViewTransition\(\(\) => applyResponse/);
  assert.match(source, /prefers-reduced-motion: reduce/);
  assert.match(styles, /html\[data-article-browser-transition\]::view-transition-old\(root\),\s+html\[data-article-browser-transition\]::view-transition-new\(root\) \{ animation: none; \}/);
});
