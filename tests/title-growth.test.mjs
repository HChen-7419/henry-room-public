import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { titleGrowthParts } from '../src/lib/title-growth.mjs';

const read = path => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
const component = await read('src/components/TitleGrowth.astro');
const templates = [
  'src/components/ArticleBrowser.astro',
  'src/components/FriendsDirectory.astro',
  ...['404', 'about', 'archive', 'blog/[slug]', 'collections/[slug]',
    'now', 'reading', 'tags/[tag]', 'tags/index']
    .map(page => `src/pages/${page}.astro`),
];

test('title splitting preserves original text, spacing, line breaks and whole graphemes', () => {
  for (const text of ['', '保持 好奇', '这一页，\n暂时走丢了。', 'A\r\nB', 'e\u0301 👨‍👩‍👧‍👦 無限进步']) {
    const parts = titleGrowthParts(text);
    assert.equal(parts.map(part => part.text).join(''), text);
    assert.equal(parts.filter(part => part.kind === 'word')
      .flatMap(part => part.glyphs).map(glyph => glyph.text).join(''),
    text.replace(/\s/g, ''));
  }
  const glyphs = titleGrowthParts('e\u0301👨‍👩‍👧‍👦')[0].glyphs;
  assert.equal(glyphs[0].text, 'e\u0301');
  assert.equal(titleGrowthParts('👨‍👩‍👧‍👦')[0].glyphs.length, 1);
});

test('Latin words remain together and closing punctuation stays with its preceding word', () => {
  const words = titleGrowthParts('Henry 的空间：Cloudflare（免费）。')
    .filter(part => part.kind === 'word').map(part => part.text);
  assert.deepEqual(words, ['Henry', '的', '空', '间：', 'Cloudflare', '（免', '费）。']);
});

test('glyph delays increase in reading order and total entrance stays bounded', () => {
  for (const text of ['关于', 'Henry 的空间', '很长的文章标题'.repeat(100)]) {
    const delays = titleGrowthParts(text).flatMap(part => part.glyphs).map(glyph => glyph.delay);
    assert.equal(delays[0], 0);
    assert.ok(delays.every((delay, index) => index === 0 || delay >= delays[index - 1]));
    assert.ok(delays.at(-1) <= 680);
  }
  assert.deepEqual(titleGrowthParts('关于').flatMap(part => part.glyphs).map(glyph => glyph.delay), [0, 95]);
});

test('letters rise upright through a static window, without folding, fading or client scripts', () => {
  assert.match(component, /clip-path: inset\(-\.1em -\.08em\)/);
  assert.match(component, /from \{ transform: translateY\(110%\); \}/);
  assert.match(component, /to \{ transform: none; \}/);
  assert.match(component, /1150ms.*var\(--title-delay,0ms\) 1 backwards/);
  assert.doesNotMatch(component, /\b(?:scaleY?|rotate[XYZ]?|perspective)\(|opacity:|<script|will-change|setInterval|setTimeout/);
  assert.doesNotMatch(component, /display:\s*inline-flex|flex-wrap/);
});

test('the default remains readable and reduced motion receives no spatial animation', () => {
  assert.match(component, /@media \(prefers-reduced-motion: no-preference\)/);
  assert.match(component, /aria-hidden="true"/);
  assert.doesNotMatch(component, /visibility:\s*hidden|display:\s*none|animation-fill-mode:\s*forwards/);
});

test('all non-home public title templates expose the complete accessible heading', async () => {
  for (const path of templates) {
    const source = await read(path);
    assert.match(source, /import TitleGrowth from/);
    assert.match(source, /<h1\b[^\n]*aria-label=[^\n]*>\s*<TitleGrowth text=/);
    assert.equal((source.match(/<TitleGrowth text=/g) || []).length, 1, path);
  }
});

test('home keeps its own heading animation and old whole-heading rotation cannot stack', async () => {
  assert.doesNotMatch(await read('src/pages/index.astro'), /TitleGrowth|title-glyph-grow/);
  assert.doesNotMatch(await read('src/styles/public-interactions.css'), /page-heading-arrive/);
  assert.match(await read('src/pages/404.astro'), /这一页，\\n暂时走丢了。/);
  const article = await read('src/pages/blog/[slug].astro');
  for (const marker of ['post-title', 'is-long', 'is-very-long']) assert.ok(article.includes(marker));
});
