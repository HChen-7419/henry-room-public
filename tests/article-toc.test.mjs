import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { transformSync } from 'esbuild';

const source = await readFile(new URL('../src/scripts/features/article-toc.ts', import.meta.url), 'utf8');
const module = { exports: {} };
vm.runInNewContext(transformSync(source, { loader: 'ts', format: 'cjs' }).code, { module, exports: module.exports });
const { initArticleToc } = module.exports;

class Link extends EventTarget {
  constructor(href) {
    super();
    this.attributes = new Map([['href', href]]);
    this.classes = new Set();
    this.writes = 0;
    this.classList = { toggle: (name, enabled) => {
      this.writes++;
      if (enabled) this.classes.add(name); else this.classes.delete(name);
    } };
  }
  getAttribute(name) { return this.attributes.get(name) ?? null; }
  setAttribute(name, value) { this.attributes.set(name, value); }
  removeAttribute(name) { this.attributes.delete(name); }
  closest() { return null; }
}
function click(link, properties = {}) {
  const event = new Event('click', { cancelable: true });
  Object.assign(event, { button: 0, ...properties });
  link.dispatchEvent(event);
  return event;
}
function fixture({ hash = '', observer = true, links, headings } = {}) {
  const view = new EventTarget(), observers = [], cleanups = [], frames = new Map();
  let next = 0;
  view.location = { hash };
  view.innerHeight = 800; view.scrollY = 0;
  view.performance = { now: () => 0 };
  view.matchMedia = () => Object.assign(new EventTarget(), { matches: false });
  view.requestAnimationFrame = fn => { frames.set(++next, fn); return next; };
  view.cancelAnimationFrame = id => frames.delete(id);
  headings ||= [{ id: 'chapter', tagName: 'H2' }, { id: 'detail', tagName: 'H3' }, { id: 'next', tagName: 'H2' }];
  headings.forEach((heading, index) => { heading.getBoundingClientRect ||= () => ({ top: index * 1000 - view.scrollY }); });
  links ||= ['#chapter', '#detail', '#next', '#chapter', '#detail', '#next'].map(href => new Link(href));
  const tags = [new Link('/tags/个人博客/'), new Link('/tags/Henry的空间/')];
  const document = Object.assign(new EventTarget(), { defaultView: view, hidden: false, getElementById: id => headings.find(h => h.id === id) || null });
  const root = { ownerDocument: document, contains: heading => headings.includes(heading), querySelectorAll: selector => {
    if (selector === '.article-inline-toc') return [];
    assert.equal(selector, '[data-article-toc] a[href^="#"]');
    return links;
  } };
  initArticleToc(root, { cleanup: fn => cleanups.push(fn) });
  const flush = () => { const pending = [...frames.values()]; frames.clear(); pending.forEach(fn => fn()); };
  return { view, links, tags, headings, observers, frames, flush,
    scroll(y) { view.scrollY = y; view.dispatchEvent(new Event('scroll')); flush(); },
    dispose: () => cleanups.forEach(fn => fn()) };
}
const active = link => link.classes.has('active');

test('only heading links join reading state; desktop and mobile copies share a section without extra observers', () => {
  const f = fixture();
  assert.equal(f.observers.length, 0);
  assert.equal(f.links.filter(active).length, 2);
  assert.ok(active(f.links[0]) && active(f.links[3]));
  assert.ok(f.tags.every(tag => tag.writes === 0 && !active(tag) && !tag.getAttribute('aria-current')));
  assert.equal(f.links[0].getAttribute('aria-current'), 'location');
});

test('an existing fragment selects the matching section in both copies of the outline', () => {
  const f = fixture({ hash: '#detail' });
  assert.ok(active(f.links[1]) && active(f.links[4]));
  assert.ok(!active(f.links[0]));
  assert.equal(f.links[0].getAttribute('aria-current'), null);
});

test('encoded Chinese fragments work, while malformed and missing targets are ignored', () => {
  const links = [new Link('#%E7%AC%AC%E4%B8%80%E7%AB%A0'), new Link('#%E0'), new Link('#missing')];
  const f = fixture({ hash: '#%E7%AC%AC%E4%B8%80%E7%AB%A0', links, headings: [{ id: '第一章', tagName: 'H2' }] });
  assert.equal(f.links.filter(active).length, 1);
  assert.ok(active(links[0]));
  assert.equal(links[1].writes, 0);
  assert.equal(links[2].writes, 0);
});

test('normal clicks update the active section without intercepting native anchor navigation', () => {
  const f = fixture();
  const event = click(f.links[2]);
  assert.equal(event.defaultPrevented, false);
  assert.ok(active(f.links[2]) && active(f.links[5]));
  assert.equal(f.links[1].getAttribute('aria-current'), null);
  assert.equal(f.links[2].getAttribute('aria-current'), 'location');
});
test('a directory destination waits until scrolling settles before three uninterrupted fades', () => {
  const f = fixture(), animations = [];
  f.headings[1].getBoundingClientRect = () => ({ top: 1000 - f.view.scrollY });
  f.headings[1].animate = (frames, options) => {
    animations.push({ frames, options });
    return Object.assign(new EventTarget(), { cancel() {} });
  };
  click(f.links[1]);
  f.flush();
  assert.equal(animations.length, 0);
  f.scroll(620);
  assert.equal(animations.length, 0);
  f.scroll(1000);
  assert.equal(animations.length, 0);
  f.flush();
  assert.equal(animations.length, 1);
  assert.equal(animations[0].options.duration, 3000);
  assert.equal(animations[0].options.iterations, 1);
  assert.equal(animations[0].options.easing, 'ease-in-out');
  assert.deepEqual(Array.from(animations[0].frames, frame => frame.offset), [0, .167, .334, .5, .667, .834, 1]);
  assert.equal(animations[0].frames[0].backgroundColor, 'transparent');
  assert.equal(animations[0].frames[1].backgroundColor, 'color-mix(in srgb, var(--accent) 14%, transparent)');
  assert.equal(animations[0].frames[2].backgroundColor, 'transparent');
  assert.equal(animations[0].frames.at(-1).backgroundColor, 'transparent');
  f.dispose();
});

test('opening a heading in another tab does not move the current reading marker', () => {
  const f = fixture();
  for (const properties of [{ metaKey: true }, { ctrlKey: true }, { shiftKey: true }, { button: 1 }]) click(f.links[2], properties);
  assert.ok(active(f.links[0]) && !active(f.links[2]));
});

test('scroll position resolves source order, fast jumps and long gaps without missing an observation band', () => {
  const f = fixture();
  f.scroll(950);
  assert.ok(active(f.links[1]) && !active(f.links[2]));
  f.scroll(2200);
  assert.ok(active(f.links[2]));
  f.scroll(1500);
  assert.ok(active(f.links[1]), 'a long gap belongs to the preceding section');
  f.scroll(0);
  assert.ok(active(f.links[0]));
});

test('unchanged intersection updates do not rewrite classes and accessibility state', () => {
  const f = fixture(), before = f.links.map(link => link.writes);
  f.scroll(10);
  assert.deepEqual(f.links.map(link => link.writes), before);
});

test('hash navigation works without IntersectionObserver and cleans up with the page', () => {
  const f = fixture({ observer: false });
  f.view.location.hash = '#detail';
  f.view.dispatchEvent(new Event('hashchange'));
  assert.ok(active(f.links[1]));
  f.dispose();
  f.view.location.hash = '#next';
  f.view.dispatchEvent(new Event('hashchange'));
  click(f.links[2]);
  assert.ok(active(f.links[1]) && !active(f.links[2]));
});

test('page disposal cancels its queued frame and removes click, scroll and fragment listeners', () => {
  const f = fixture();
  f.dispose();
  assert.equal(f.frames.size, 0);
  click(f.links[2]);
  assert.ok(active(f.links[0]) && !active(f.links[2]));
});

test('articles with no outline do not create an observer or bind fragment changes', () => {
  const f = fixture({ links: [], headings: [] });
  assert.equal(f.observers.length, 0);
  assert.equal(f.tags[0].writes, 0);
});

test('sidebar tags have their own complete border and never inherit a generic TOC link selector', async () => {
  const shared = await readFile(new URL('../src/styles/global.css', import.meta.url), 'utf8');
  const css = await readFile(new URL('../src/styles/article.css', import.meta.url), 'utf8');
  assert.doesNotMatch(shared, /\.toc-rail a(?:\s|[.:{])/);
  assert.match(css, /\.side-tag \{[^}]*max-width: 100%;[^}]*padding: 4px 10px;[^}]*border: 1px solid var\(--border\)/);
  assert.match(css, /256px/);
  assert.match(css, /\.article-toc-link\.l2 \{[^}]*margin-left: 14px/);
  assert.match(css, /\.article-toc-link\.active \{[^}]*background: var\(--accent-soft\)/);
});

test('both outline surfaces preserve source order and expose a labelled, native navigation structure', async () => {
  const page = await readFile(new URL('../src/pages/blog/[slug].astro', import.meta.url), 'utf8');
  assert.equal((page.match(/<ol class="article-toc-links" data-article-toc>/g) || []).length, 2);
  assert.equal((page.match(/tocItems\.map/g) || []).length, 2);
  assert.match(page, /<nav class="side-card toc-card" aria-label="文章目录">/);
  assert.match(page, /<details class="toc-box article-inline-toc">/);
  assert.match(page, /aria-label="文章标签"/);
});
test('the bookmark control centers its generated icon and label as one flex row', async () => {
  const css = await readFile(new URL('../src/styles/article.css', import.meta.url), 'utf8');
  assert.match(css, /\[data-bookmark\] \{[^}]*display: inline-flex;[^}]*align-items: center;[^}]*justify-content: center/);
  assert.match(css, /\.bookmark-symbol \{[^}]*display: block;[^}]*width: 16px;[^}]*height: 16px/);
  assert.match(css, /\.bookmark-label \{[^}]*display: block;[^}]*line-height: 1\.2/);
});
