import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const page = await readFile(new URL('../src/pages/404.astro', import.meta.url), 'utf8');
const css = await readFile(new URL('../src/styles/not-found.css', import.meta.url), 'utf8');

test('404 retains the shared shell, noindex and explicit error identity without a top progress bar', () => {
  assert.match(page, /<Base\b[^>]*\bnoindex\b[^>]*\bhideProgress\b/);
  assert.match(page, /404 · PAGE NOT FOUND/);
  assert.match(page, /aria-labelledby="not-found-title"/);
  assert.match(page, /id="not-found-title"/);
  assert.equal((page.match(/<h1\b/g) || []).length, 1);
});

test('404 recovery links work without scripting or relying on the visitor history stack', () => {
  for (const href of ['/', '/articles/', '/archive/']) assert.ok(page.includes(`href="${href}"`));
  assert.doesNotMatch(page, /history\.back|javascript:|<script|onclick=/);
});

test('404 suggestions use the existing public-only source, cap at three and clamp long titles', () => {
  assert.match(page, /const recentPosts = \(await getAllPosts\(\)\)\.slice\(0, 3\)/);
  assert.doesNotMatch(page, /getAllPostsIncludingPrivate|getCollection/);
  assert.match(page, /recentPosts\.length > 0/);
  assert.match(page, /datetime=\{post\.data\.pubDate\.toISOString\(\)\}/);
  assert.match(css, /-webkit-line-clamp: 2/);
  assert.match(css, /overflow-wrap: anywhere/);
});

test('404 illustration is local, decorative and static; styles stay page-owned', () => {
  assert.match(page, /not-found\.css\?url&no-inline/);
  assert.match(page, /class="not-found-art" aria-hidden="true"/);
  assert.doesNotMatch(page, /<img|https?:\/\/|<canvas/);
  assert.doesNotMatch(css, /animation:|backdrop-filter|filter:|@import|@font-face/);
  assert.match(css, /@media \(max-width: 600px\)/);
  assert.match(css, /grid-template-columns: 1fr/);
});
