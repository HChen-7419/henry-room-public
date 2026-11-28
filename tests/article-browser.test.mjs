import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { generatePaginateFunction } from '../node_modules/astro/dist/core/render/paginate.js';
import {
  HOME_RECENT_LIMIT, ARTICLE_PAGE_SIZE, recentWriting,
  articleCategories, articleCategoryKey, articleCategoryHref,
} from '../src/lib/article-browser.mjs';

const read = name => readFile(new URL('../' + name, import.meta.url), 'utf8');
const posts = count => Array.from({ length: count }, (_, i) => ({
  id: `post-${i}`, data: { category: i % 2 ? '技术' : '随笔' },
}));
const literal = content => [{ content, dynamic: false, spread: false }];
const spread = [{ content: '...page', dynamic: true, spread: true }];
const paginate = category => generatePaginateFunction({
  params: category ? ['category', '...page'] : ['...page'],
  segments: [literal('articles'), ...(category
    ? [literal('category'), [{ content: 'category', dynamic: true, spread: false }]]
    : []), spread],
}, '/', 'always');

test('home excludes the selected featured article before taking the latest ten', () => {
  const all = posts(25);
  assert.equal(HOME_RECENT_LIMIT, 10);
  assert.deepEqual(recentWriting(all, 'post-2').map(p => p.id),
    ['post-0', 'post-1', ...Array.from({ length: 8 }, (_, i) => `post-${i + 3}`)]);
  assert.equal(all.length, 25);
  assert.equal(new Set(recentWriting(all, 'post-2').map(p => p.id)).size, 10);
});

test('an older featured article does not displace a newer recent entry', () => {
  assert.deepEqual(recentWriting(posts(25), 'post-20'), posts(10));
});

test('small and empty sites keep every available non-featured article', () => {
  assert.deepEqual(recentWriting([], undefined), []);
  assert.deepEqual(recentWriting(posts(1), 'post-0'), []);
  assert.deepEqual(recentWriting(posts(4), 'post-0'), posts(4).slice(1));
  assert.deepEqual(recentWriting(posts(4), 'missing'), posts(4));
});

test('category navigation contains present categories only and preserves house order', () => {
  const all = [...posts(4), { id: 'x', data: { category: '观察' } }];
  assert.deepEqual(articleCategories(all, ['全部', '技术', '设计', '生活', '随笔']),
    ['技术', '随笔', '观察']);
  assert.deepEqual(articleCategories([], ['技术']), []);
});

test('category routes remain stable and safe for custom names', () => {
  assert.equal(articleCategoryHref('技术'), '/articles/category/technology/');
  assert.equal(articleCategoryHref('随笔'), '/articles/category/notes/');
  const categories = ['生活/设计', '../', 'A?B#C', '技术记录', '', '🚀', '__proto__', 'constructor', 'toString'];
  const keys = categories.map(articleCategoryKey);
  assert.equal(new Set(keys).size, categories.length);
  for (const key of keys) assert.match(key, /^[\w-]+$/);
  assert.equal(articleCategoryKey('技术记录'), articleCategoryKey('技术记录'));
});

test('the installed Astro paginator keeps every article exactly once across pages', () => {
  const all = posts(29), pages = paginate(false)(all, { pageSize: ARTICLE_PAGE_SIZE });
  assert.equal(ARTICLE_PAGE_SIZE, 12);
  assert.deepEqual(pages.map(p => p.props.page.data.length), [12, 12, 5]);
  assert.deepEqual(pages.flatMap(p => p.props.page.data), all);
  assert.equal(pages[0].props.page.url.current, '/articles/');
  assert.equal(pages[1].props.page.url.current, '/articles/2/');
  assert.equal(pages[1].props.page.url.prev, '/articles/');
  assert.equal(pages[2].props.page.url.next, undefined);
  assert.deepEqual(pages.map(p => [p.props.page.start, p.props.page.end]), [[0, 11], [12, 23], [24, 28]]);
});

test('category filters apply to the entire source before static pagination', () => {
  const all = posts(53), selected = all.filter(p => p.data.category === '随笔');
  const pages = paginate(true)(selected, {
    pageSize: ARTICLE_PAGE_SIZE, params: { category: articleCategoryKey('随笔') },
    props: { category: '随笔' },
  });
  assert.deepEqual(pages.map(p => p.props.page.data.length), [12, 12, 3]);
  assert.deepEqual(pages.flatMap(p => p.props.page.data), selected);
  assert.equal(pages[0].props.page.url.current, '/articles/category/notes/');
  assert.equal(pages[1].props.page.url.prev, '/articles/category/notes/');
  assert.equal(pages[1].props.category, '随笔');
});

test('an empty public collection still has an honest, usable first page', () => {
  const [empty] = paginate(false)([], { pageSize: ARTICLE_PAGE_SIZE });
  assert.equal(empty.props.page.total, 0);
  assert.equal(empty.props.page.lastPage, 1);
  assert.equal(empty.props.page.url.prev, undefined);
  assert.equal(empty.props.page.url.next, undefined);
});

test('all browser routes retain the existing public-only source and static rendering', async () => {
  for (const name of ['src/pages/articles/[...page].astro', 'src/pages/articles/category/[category]/[...page].astro']) {
    const source = await read(name);
    assert.match(source, /await getAllPosts\(\)/);
    assert.match(source, /pageSize: ARTICLE_PAGE_SIZE/);
    assert.doesNotMatch(source, /getAllPostsIncludingPrivate|fetch\(|client:|<script/);
  }
  const component = await read('src/components/ArticleBrowser.astro');
  assert.match(component, /positions\.get\(post\.id\)/);
  assert.match(component, /page\.data\.map/);
  assert.match(component, /aria-label=\{locale === 'en' \? 'Writing categories' : '文章分类'\}/);
  assert.match(component, /aria-label=\{locale === 'en' \? 'Writing pagination' : '文章分页'\}/);
  assert.doesNotMatch(component, /id="cards"|<script|<select/);
});

test('articles and archive share a menu while the reading space stays separate', async () => {
  const nav = await read('src/components/Nav.astro');
  const dock = await read('src/components/BottomTab.astro');
  const articles = await read('src/components/ArticlesMenu.astro');
  const reading = await read('src/components/ReadingMenu.astro');
  assert.match(nav, /label: copy\.navArticles, href: articles, menu: true/);
  for (const id of ['articles-menu-desktop', 'reading-menu-desktop', 'reading-menu-mobile']) {
    assert.equal((nav.match(new RegExp(`menuId="${id}"`, 'g')) || []).length, 1);
  }
  assert.doesNotMatch(nav, /menuId="articles-menu-mobile"/);
  assert.match(dock, /<ArticlesMenu menuId="articles-menu-mobile" dock/);
  assert.match(dock, /label: copy\.navArticles, href: localizePath\('\/articles\/', locale\)/);
  assert.doesNotMatch(dock, /label: '归档'/);
  const destinations = menu => [...menu.matchAll(/<a href=\{([^}]+)\} role="menuitem"/g)].map(m => m[1]);
  assert.deepEqual(destinations(articles), ['articlesHref', 'archiveHref']);
  assert.deepEqual(destinations(reading), ['readingHref']);
  for (const route of ['/articles/', '/archive/']) assert.ok(articles.includes(`localizePath('${route}', locale)`));
  assert.ok(reading.includes(`localizePath('/reading/', locale)`));
  assert.match(articles, /const sections = \[articlesHref\.slice\(0, -1\), archiveHref\.slice\(0, -1\)\]/);
  assert.match(reading, /const readingActive = path\.startsWith\(readingHref\)/);
  assert.match(nav, /label: copy\.navNow, href: now/);
});

test('the mobile article menu opens above the dock without changing the top reading menu', async () => {
  const menu = await read('src/components/ArticlesMenu.astro');
  const css = await read('src/styles/global.css');
  assert.match(menu, /'tab-item': dock/);
  assert.match(css, /\.bottom-tab \.nav-dropdown-menu \{[^}]*top: auto;[^}]*bottom: calc\(100% \+ 14px\)/);
  assert.match(css, /\.bottom-tab \.nav-dropdown\.open \.nav-dropdown-menu \{ transform: none; \}/);
  assert.match(css, /max-height: calc\(100dvh - 100px\); overflow-y: auto/);
});

test('browser CSS is page-owned and introduces no continuous animation or backdrop layer', async () => {
  const css = await read('src/styles/articles.css');
  const component = await read('src/components/ArticleBrowser.astro');
  assert.match(component, /slot="head" rel="stylesheet" href=\{browserStyles\}/);
  assert.match(css, /html\[data-article-browser-transition\]::view-transition-old\(root\),\s+html\[data-article-browser-transition\]::view-transition-new\(root\) \{ animation: none; \}/);
  const outsideRootTransition = css.replace(/html\[data-article-browser-transition\]::view-transition-old\(root\),\s+html\[data-article-browser-transition\]::view-transition-new\(root\) \{ animation: none; \}/, '');
  assert.doesNotMatch(outsideRootTransition, /@keyframes|animation:|will-change|backdrop-filter/);
});
