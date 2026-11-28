import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { bundleTs } from './helpers.mjs';

const base = await readFile(new URL('../src/layouts/Base.astro', import.meta.url), 'utf8');
const site = await readFile(new URL('../src/scripts/site.ts', import.meta.url), 'utf8');
const bootstrap = base.match(/<script is:inline>([\s\S]*?)<\/script>/)[1];
const themeSource = site.slice(site.indexOf('function currentTheme()'), site.indexOf('\nfunction init(): void'));
const themeCode = bundleTs("import { ui } from '../i18n/client';\n" + themeSource + '\nmodule.exports = { currentTheme, applyTheme, preservePageTheme };',
  new URL('../src/scripts/site.ts', import.meta.url));

function documentFixture(theme) {
  const attrs = new Map(), classes = new Set(), buttonAttrs = new Map();
  if (theme) attrs.set('data-theme', theme);
  return {
    documentElement: {
      style: {},
      getAttribute: name => attrs.get(name) ?? null,
      setAttribute: (name, value) => attrs.set(name, value),
      classList: { add: name => classes.add(name), contains: name => classes.has(name) },
    },
    getElementById: id => id === 'theme-btn' ? {
      setAttribute: (name, value) => buttonAttrs.set(name, value),
    } : null,
    buttonAttrs,
  };
}
function fixture({ theme, stored = null, dark = false, blocked = false } = {}) {
  const document = documentFixture(theme), module = { exports: {} };
  const context = {
    module, document,
    window: { matchMedia: () => ({ matches: dark }) },
    localStorage: { getItem() { if (blocked) throw new Error('Storage denied'); return stored; } },
  };
  vm.runInNewContext(themeCode, context);
  return { document, ...module.exports, boot() { vm.runInNewContext(bootstrap, context); } };
}

test('the theme bootstrap runs before stylesheets and the router, with explicit browser color scheme', () => {
  assert.ok(base.indexOf(bootstrap) < base.indexOf('<link rel="stylesheet"'));
  assert.ok(base.indexOf(bootstrap) < base.indexOf('<ClientRouter'));
  assert.match(base, /<meta name="color-scheme" content="light dark"/);
});

test('hard loads honor a valid saved choice over the opposite OS theme', () => {
  for (const stored of ['light', 'dark']) {
    const f = fixture({ stored, dark: stored === 'light' });
    f.boot();
    assert.equal(f.document.documentElement.getAttribute('data-theme'), stored);
    assert.equal(f.document.documentElement.style.colorScheme, stored);
    assert.ok(f.document.documentElement.classList.contains('js'));
  }
});

test('blocked storage and unsupported saved values still bootstrap the OS theme', () => {
  for (const dark of [false, true]) for (const options of [{ blocked: true }, { stored: 'auto' }, { stored: null }]) {
    const f = fixture({ dark, ...options }); f.boot();
    const expected = dark ? 'dark' : 'light';
    assert.equal(f.document.documentElement.getAttribute('data-theme'), expected);
    assert.equal(f.document.documentElement.style.colorScheme, expected);
  }
});

test('theme application prepares both the canvas scheme and the target document toggle label', () => {
  const f = fixture({ theme: 'light' });
  f.applyTheme('dark');
  assert.equal(f.document.documentElement.style.colorScheme, 'dark');
  assert.equal(f.document.buttonAttrs.get('aria-label'), '切换到浅色模式');
  f.applyTheme('light');
  assert.equal(f.document.documentElement.style.colorScheme, 'light');
  assert.equal(f.document.buttonAttrs.get('aria-label'), '切换到深色模式');
});

test('every incoming page is already themed before Astro swaps root attributes', () => {
  for (const theme of ['dark', 'light']) {
    const f = fixture({ theme, dark: theme !== 'dark' });
    const next = documentFixture();
    f.preservePageTheme({ newDocument: next });
    assert.equal(next.documentElement.getAttribute('data-theme'), theme);
    assert.equal(next.documentElement.style.colorScheme, theme);
    assert.ok(next.documentElement.classList.contains('js'));
    assert.equal(f.document.documentElement.getAttribute('data-theme'), theme);
    assert.equal(f.document.documentElement.style.colorScheme, undefined);
    assert.equal(next.buttonAttrs.get('aria-label'), theme === 'dark' ? '切换到浅色模式' : '切换到深色模式');
  }
});

test('a current in-memory theme survives navigation when persistence is unavailable', () => {
  const f = fixture({ theme: 'dark', dark: false, blocked: true });
  const next = documentFixture();
  f.preservePageTheme({ newDocument: next });
  assert.equal(next.documentElement.getAttribute('data-theme'), 'dark');
  assert.match(site, /applyTheme\(currentTheme\(\)\)/);
  assert.doesNotMatch(site.slice(site.indexOf('function init(): void'), site.indexOf('/* theme toggle */')), /localStorage/);
});

test('an unthemed current root has a valid OS fallback and malformed swap events are harmless', () => {
  for (const dark of [false, true]) {
    const f = fixture({ theme: 'invalid', dark }), next = documentFixture();
    f.preservePageTheme({ newDocument: next });
    assert.equal(next.documentElement.getAttribute('data-theme'), dark ? 'dark' : 'light');
    assert.doesNotThrow(() => f.preservePageTheme({}));
  }
});

test('theme handoff is bound once before swaps without late work, persistence or network writes', () => {
  assert.equal((site.match(/addEventListener\('astro:before-swap', preservePageTheme\)/g) || []).length, 1);
  assert.doesNotMatch(themeSource, /setTimeout|setInterval|requestAnimationFrame|fetch\(|localStorage|Promise/);
});
