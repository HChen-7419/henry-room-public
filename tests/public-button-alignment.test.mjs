import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read = path => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
test('public icon buttons align by their box center, never the inline SVG baseline', async () => {
  const css = await read('src/styles/public-interactions.css');
  assert.match(css, /body\.public-site \.btn \{ display: inline-flex; align-items: center; justify-content: center;/);
  assert.match(css, /body\.public-site \.btn > svg \{ display: block; flex: none;/);
  assert.doesNotMatch(css, /\.btn > svg[^}]*translateY/);
});
test('the home-return arrow remains a symmetric SVG and keeps its actual navigation', async () => {
  const page = await read('src/pages/404.astro');
  assert.match(page, /class="btn btn-primary" href="\/"/);
  assert.match(page, /viewBox="0 0 24 24"/);
  assert.match(page, /m12 5-7 7 7 7M5 12h14/);
  assert.match(page, /aria-hidden="true"/);
});
