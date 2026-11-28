import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

const output = path.resolve('dist');
const files = (await readdir(output, { recursive: true, withFileTypes: true }))
  .filter(entry => entry.isFile())
  .map(entry => path.relative(output, path.join(entry.parentPath, entry.name)));
const inventory = new Set(files);
const read = file => readFile(path.join(output, file), 'utf8');
for (const file of ['LICENSE', 'THIRD_PARTY_NOTICES.md', 'licenses/Astro.txt', 'licenses/Astro-internal-helpers.txt', 'licenses/Vite.txt']) {
  assert.ok(inventory.has(file), `Missing distribution notice: ${file}`);
}
assert.match(await read('LICENSE'), /^原作者：HenryChan$/m);
assert.match(await read('THIRD_PARTY_NOTICES.md'), /^原作：\*\*HenryChan\*\*/m);
const assertClean = (contents, file) => {
  assert.doesNotMatch(contents,
    /\/(?:admin(?:-api)?|comment-api|subscription-api|friend-api|subscribe|stats|changelog)\/|\/count\?path=|cloudflareinsights\.com|workers\.dev|HENRY_PRIVATE_V1:|data-(?:subscribe-form|private-article)|friends-apply-form/i,
    `Unavailable feature leaked into ${file}`);
};

for (const file of files) {
  assert.doesNotMatch(file, /(^|\/)(?:admin|stats|subscribe|changelog|private|project-atlas)(?:[-/.]|$)|(?:^|\/)(?:sw\.js|BingSiteAuth\.xml|_redirects)$/i);
  if (/\.(?:html|css|js|json|xml)$/.test(file)) assertClean(await read(file), file);
}

const origin = new URL(process.env.SITE_URL || 'https://example.com').origin;
const pages = files.filter(file => file.endsWith('.html'));
let localReferences = 0;
for (const file of pages) {
  const html = await read(file);
  const route = '/' + file.replace(/index\.html$/, '');
  const attribution = html.match(/<p class="footer-meta">([\s\S]+?)<\/p>/)?.[1];
  assert.match(attribution || '', /HenryChan · <a href="https:\/\/github\.com\/[^/]+\/henry-room-public"/);
  assert.match(html, /<meta name="author" content="HenryChan">/);
  for (const [, link] of html.matchAll(/\b(?:href|src)="([^"]+)"/g)) {
    if (!link.startsWith('/') && !link.startsWith(origin + '/')) continue;
    if (link.startsWith('//')) continue;
    const url = new URL(link.replaceAll('&amp;', '&'), new URL(route, origin));
    const name = decodeURIComponent(url.pathname).replace(/^\/+|\/+$/g, '');
    const index = name ? `${name}/index.html` : 'index.html';
    assert.ok(inventory.has(name) || inventory.has(index) || inventory.has(name + '.html'), `${file} references missing ${url.pathname}`);
    localReferences++;
  }
}

const sitemap = await read('sitemap-0.xml');
const sitemapUrls = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map(([, loc]) => new URL(loc.replaceAll('&amp;', '&')));
assert.ok(sitemapUrls.length > 0, 'Expected an indexable sitemap');
for (const url of sitemapUrls) {
  assert.equal(url.origin, origin);
  assert.doesNotMatch(url.pathname, /\/404\/?$/);
}

for (const locale of ['', 'en/']) {
  const search = JSON.parse(await read(locale + 'search.json'));
  const feed = JSON.parse(await read(locale + 'feed.json'));
  const rss = await read(locale + 'feed.xml');
  assert.deepEqual(feed.authors, [{ name: 'HenryChan' }]);
  assert.deepEqual(feed.items.map(item => new URL(item.url).pathname), search.map(post => post.url));
  assert.equal([...rss.matchAll(/<item>/g)].length, search.length);
  assert.equal(new URL(feed.feed_url).origin, origin);
  for (const post of search) {
    assert.ok(post.url.startsWith(`/${locale}blog/`));
    assert.ok(inventory.has(`${post.url.slice(1)}index.html`));
    assert.ok(sitemapUrls.some(url => url.pathname === post.url));
  }
}
console.log(`Public release checks passed: ${pages.length} pages, ${localReferences} local references, bilingual indexes and feeds.`);
