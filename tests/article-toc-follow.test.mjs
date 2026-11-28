import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { getEventListeners } from 'node:events';
import vm from 'node:vm';
import { transformSync } from 'esbuild';

const source = await readFile(new URL('../src/scripts/features/article-toc.ts', import.meta.url), 'utf8');
const module = { exports: {} };
vm.runInNewContext(transformSync(source, { loader: 'ts', format: 'cjs' }).code, { module, exports: module.exports });

function fixture({ reduced = false } = {}) {
  const frames = new Map(), cleanup = [], observers = [];
  let clock = 0, nextFrame = 0;
  const media = Object.assign(new EventTarget(), { matches: reduced });
  const view = Object.assign(new EventTarget(), {
    innerHeight: 800, scrollY: 0, location: { hash: '' }, performance: { now: () => clock },
    matchMedia: () => media,
    requestAnimationFrame: callback => { frames.set(++nextFrame, callback); return nextFrame; },
    cancelAnimationFrame: id => frames.delete(id),
    ResizeObserver: class {
      constructor(callback) { this.callback = callback; this.disconnected = false; observers.push(this); }
      observe() {}
      disconnect() { this.disconnected = true; }
    },
  });
  const classes = () => {
    const names = new Set();
    return { contains: n => names.has(n), add: n => names.add(n), remove: n => names.delete(n),
      toggle(n, enabled) { if (enabled) names.add(n); else names.delete(n); } };
  };
  const makeViewport = visible => {
    const indicator = { style: { removeProperty(name) { delete this[name]; } }, getBoundingClientRect: () => ({}) };
    const viewport = Object.assign(new EventTarget(), {
      visible, top: 100, scrollTop: 0, scrollHeight: 720, clientTop: 0, calls: [], classList: classes(),
      getClientRects() { return this.visible ? [{}] : []; },
      getBoundingClientRect() { return { top: this.top, bottom: this.top + 180, height: 180 }; },
      querySelector: () => indicator, indicator,
      scrollTo(options) { this.calls.push(options); this.scrollTop = options.top; },
    });
    Object.defineProperty(viewport, 'clientHeight', { get() { return this.visible ? 180 : 0; } });
    return viewport;
  };
  const desktop = makeViewport(true), mobile = makeViewport(false);
  const headings = [0, 900, 1800].map((top, i) => ({
    id: `section-${i}`, tagName: i === 1 ? 'H3' : 'H2',
    getBoundingClientRect: () => ({ top: top - view.scrollY }),
  }));
  const links = [desktop, mobile].flatMap(viewport => headings.map((heading, i) => Object.assign(new EventTarget(), {
    classList: classes(), attributes: new Map([['href', `#${heading.id}`]]),
    closest: () => viewport,
    getAttribute(name) { return this.attributes.get(name) || null; },
    setAttribute(name, value) { this.attributes.set(name, value); },
    removeAttribute(name) { this.attributes.delete(name); },
    getBoundingClientRect() {
      const top = viewport.top + 10 + i * 250 - viewport.scrollTop;
      return { top, bottom: top + 40, height: 40 };
    },
  })));
  const details = Object.assign(new EventTarget(), { open: false });
  const doc = Object.assign(new EventTarget(), {
    hidden: false, defaultView: view, getElementById: id => headings.find(h => h.id === id),
  });
  const root = { ownerDocument: doc, contains: node => headings.includes(node),
    querySelectorAll: selector => selector === '.article-inline-toc' ? [details] : links };
  module.exports.initArticleToc(root, { cleanup: fn => cleanup.push(fn) });
  const flush = () => {
    let count = 0;
    while (frames.size) {
      assert.ok(++count < 5, 'No animation frame may reschedule itself while idle');
      const pending = [...frames.values()]; frames.clear(); pending.forEach(fn => fn());
    }
  };
  flush();
  return { desktop, mobile, headings, links, frames, view, media, details, doc, observers, flush,
    scroll(y) { view.scrollY = y; view.dispatchEvent(new Event('scroll')); flush(); },
    advance(ms) { clock += ms; },
    dispose() { cleanup.forEach(fn => fn()); },
  };
}

test('a fast jump to a late section reveals it by scrolling only the outline viewport', () => {
  const f = fixture(); f.scroll(1900);
  assert.equal(f.links[2].getAttribute('aria-current'), 'location');
  assert.equal(f.links[5].getAttribute('aria-current'), 'location');
  assert.equal(f.desktop.calls.at(-1).behavior, 'smooth');
  assert.ok(f.desktop.scrollTop > 0);
  assert.equal(f.view.scrollY, 1900);
  assert.equal(f.mobile.calls.length, 0);
  assert.equal(f.frames.size, 0); f.dispose();
});

test('an already visible active row does not restart scrolling', () => {
  const f = fixture(); assert.equal(f.desktop.calls.length, 0);
  f.scroll(1900); const before = f.desktop.calls.length;
  f.scroll(1910); f.scroll(1920);
  assert.equal(f.desktop.calls.length, before); f.dispose();
});

test('the highlight follows row geometry and keeps text at its original position', () => {
  const f = fixture(); f.scroll(1000);
  assert.equal(f.desktop.indicator.style.height, '40px');
  assert.equal(f.desktop.indicator.style.transform, 'translateY(260px)');
  assert.ok(f.desktop.classList.contains('toc-ready'));
  assert.equal(f.desktop.indicator.style.opacity, undefined); f.dispose();
});

test('manual wheel, touch, pointer and keyboard browsing temporarily outrank automatic following', () => {
  for (const type of ['wheel', 'touchstart', 'pointerdown', 'focusin']) {
    const f = fixture();
    f.desktop.dispatchEvent(new Event(type)); f.scroll(1900);
    assert.equal(f.desktop.calls.length, 0, type);
    assert.equal(f.links[2].getAttribute('aria-current'), 'location');
    f.advance(1300); f.scroll(1000);
    assert.equal(f.desktop.calls.length, 1, type); f.dispose();
  }
});

test('opening a mobile outline reveals the latest section without moving the article', () => {
  const f = fixture(); f.scroll(1900);
  f.desktop.visible = false; f.mobile.visible = true; f.details.open = true;
  f.details.dispatchEvent(new Event('toggle')); f.flush();
  assert.equal(f.mobile.calls.length, 1);
  assert.ok(f.mobile.classList.contains('toc-ready'));
  assert.equal(f.view.scrollY, 1900); f.dispose();
});

test('an offscreen outline keeps reading state but does not spend work animating its scroll', () => {
  const f = fixture(); f.desktop.top = -1000; f.scroll(1900);
  assert.equal(f.links[2].getAttribute('aria-current'), 'location');
  assert.equal(f.desktop.calls.length, 0);
  f.desktop.top = 100; f.view.dispatchEvent(new Event('resize')); f.flush();
  assert.equal(f.desktop.calls.length, 1); f.dispose();
});

test('reduced motion keeps following immediate and responds to changes in the preference', () => {
  const f = fixture({ reduced: true }); f.scroll(1900);
  assert.equal(f.desktop.calls.at(-1).behavior, 'auto');
  f.media.matches = false; f.media.dispatchEvent(new Event('change')); f.flush();
  f.scroll(0); f.scroll(1900);
  assert.equal(f.desktop.calls.at(-1).behavior, 'smooth'); f.dispose();
});

test('enabling reduced motion also cancels an already requested smooth outline scroll', () => {
  const f = fixture(); f.scroll(1900);
  assert.equal(f.desktop.calls.at(-1).behavior, 'smooth');
  const top = f.desktop.scrollTop;
  f.media.matches = true; f.media.dispatchEvent(new Event('change')); f.flush();
  assert.equal(f.desktop.calls.at(-1).behavior, 'auto');
  assert.equal(f.desktop.calls.at(-1).top, top); f.dispose();
});

test('resize recalculates an active row and viewport scrolling never schedules a frame loop', () => {
  const f = fixture(); f.scroll(1900);
  f.observers[0].callback(); f.flush();
  f.desktop.dispatchEvent(new Event('scroll')); f.flush();
  assert.equal(f.frames.size, 0);
  assert.equal(f.links[2].getAttribute('aria-current'), 'location'); f.dispose();
});

test('hidden pages cancel scheduled work and visible pages recover their actual reading position', () => {
  const f = fixture();
  f.view.scrollY = 1900; f.view.dispatchEvent(new Event('scroll'));
  assert.equal(f.frames.size, 1);
  f.doc.hidden = true; f.doc.dispatchEvent(new Event('visibilitychange'));
  assert.equal(f.frames.size, 0);
  f.doc.hidden = false; f.doc.dispatchEvent(new Event('visibilitychange')); f.flush();
  assert.equal(f.links[2].getAttribute('aria-current'), 'location'); f.dispose();
});

test('page disposal clears markers, frames, resize observation and every interaction listener', () => {
  const f = fixture(); f.view.dispatchEvent(new Event('scroll')); f.dispose();
  assert.equal(f.frames.size, 0); assert.ok(f.observers[0].disconnected);
  assert.equal(f.desktop.classList.contains('toc-ready'), false);
  assert.equal(f.desktop.indicator.style.transform, undefined);
  for (const [target, type] of [[f.view, 'scroll'], [f.view, 'resize'], [f.view, 'hashchange'],
    [f.doc, 'visibilitychange'], [f.desktop, 'wheel'], [f.desktop, 'scroll'], [f.details, 'toggle']]) {
    assert.equal(getEventListeners(target, type).length, 0);
  }
});

test('outline code is page-owned and custom scrollbars cover Chromium and standards-based engines', async () => {
  const site = await readFile(new URL('../src/scripts/site.ts', import.meta.url), 'utf8');
  const css = await readFile(new URL('../src/styles/article.css', import.meta.url), 'utf8');
  assert.doesNotMatch(site, /import \{ initArticleToc \}/);
  assert.match(site, /import\('\.\/features\/article-toc'\)/);
  assert.match(css, /scrollbar-color: var\(--toc-thumb\) transparent/);
  assert.match(css, /::-webkit-scrollbar \{ width: 5px/);
  assert.match(css, /::-webkit-scrollbar-button \{ display: none/);
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.doesNotMatch(source, /scrollIntoView|setTimeout|setInterval|fetch\(|preventDefault|window\.scrollTo/);
});
