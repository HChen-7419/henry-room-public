import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { PUBLIC_STYLE_GROUPS, publicStyleGroup } from '../src/styles/routes.mjs';

// Keep page-only features from silently returning to the site-wide entry.
const directory = path.resolve('dist/_astro');
const files = await readdir(directory);
const entries = files.filter(name => /^Base\.astro_astro_type_script_index_0_lang\..+\.js$/.test(name));
if (entries.length !== 1) throw new Error('Expected one public client entry; review the asset-budget check after framework changes.');
const bytes = (await stat(path.join(directory, entries[0]))).size;
const limit = 26 * 1024;
if (bytes > limit) throw new Error(`Public client entry ${bytes} bytes exceeds ${limit}; check accidental eager feature imports.`);
for (const feature of ['reading', 'article-toc']) {
  if (!files.some(name => name.startsWith(feature + '.') && name.endsWith('.js'))) {
    throw new Error('Expected a separate page feature chunk: ' + feature);
  }
}
console.log(`Client budget passed: public entry ${bytes.toLocaleString()} / ${limit.toLocaleString()} bytes (uncompressed); reading and contents features stay split.`);
const depthFiles = files.filter(name => /^cover-depth\..+\.js$/.test(name));
if (depthFiles.length !== 1) throw new Error('Reading feedback must remain a separate optional feature.');
const depthBytes = (await stat(path.join(directory, depthFiles[0]))).size;
if (depthBytes > 4096) throw new Error('Reading feedback exceeds the original 4 KiB optional-feature budget.');
console.log(`Reading feedback budget passed: ${depthBytes.toLocaleString()} / 4,096 bytes (uncompressed).`);
const homeFiles = files.filter(name => /^home-reading-feedback\..+\.js$/.test(name));
if (homeFiles.length !== 1) throw new Error('Homepage filters and scroll fallback must stay page-owned.');
const homeBytes = (await stat(path.join(directory, homeFiles[0]))).size;
if (homeBytes > 4096) throw new Error('Homepage feedback exceeds the 4 KiB page-feature budget.');
console.log(`Home-only reading feedback: ${homeBytes.toLocaleString()} / 4,096 bytes; not downloaded for other pages.`);

// Verify what every generated public page actually links, not just source size.
// An accidental shared import must never put the admin workspace back on readers.
const output = path.resolve('dist');
const pages = (await readdir(output, { recursive: true }))
  .filter(name => name.endsWith('.html'));
const styles = new Map();
const articleOwnedAssets = new Set();
let homeTimelineChecked = false;
const cssLimit = 120 * 1024;
const commonCssLimit = 104 * 1024;
let maximumCss = 0;
for (const page of pages) {
  const html = await readFile(path.join(output, page), 'utf8');
  const assets = [...html.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g)].map(match => match[1]);
  const route = '/' + page.replace(/(?:^|\/)index\.html$/, '');
  const expectedGroup = publicStyleGroup(route);
  const actualGroups = PUBLIC_STYLE_GROUPS.filter(group => assets.some(asset => new RegExp('/' + group + '\\.[\\w-]+\\.css$').test(asset)));
  if (actualGroups.join(',') !== (expectedGroup || '')) throw new Error('Incorrect page stylesheet selection: ' + page);
  const common = assets.filter(asset => /\/public\.[\w-]+\.css$/.test(asset));
  if (common.length !== 1) throw new Error('Expected exactly one shared stylesheet: ' + page);
  let linkedBytes = [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)]
    .reduce((sum, match) => sum + Buffer.byteLength(match[1]), 0);
  for (const asset of new Set(assets)) {
    if (!asset.startsWith('/_astro/') || !asset.endsWith('.css')) continue;
    if (!styles.has(asset)) {
      const contents = await readFile(path.join(output, asset.slice(1)), 'utf8');
      if (contents.includes('@keyframes room-grid-travel')) {
        if (!/animation-timeline:\s*--room-feature/.test(contents)) throw new Error('Homepage scroll timeline was lost during CSS minification.');
        if (/animation:[^;{}]*--room-feature/.test(contents)) throw new Error('Homepage scroll timeline was merged into an unsupported animation shorthand.');
        homeTimelineChecked = true;
      }
      if (contents.includes('.post-hero.cat-c1')) articleOwnedAssets.add(asset);
      for (const marker of ['.admin-app', '.editor-command', '.settings-workspace', '.friend-admin-row']) {
        if (contents.includes(marker)) throw new Error('Admin styling leaked into a public page: ' + page + ' → ' + marker);
      }
      if (asset === common[0]) {
        for (const marker of ['.friends-grid']) {
          if (contents.includes(marker)) throw new Error('Page-owned styles leaked into the common stylesheet: ' + marker);
        }
        for (const marker of ['.search-heading']) {
          if (!contents.includes(marker)) throw new Error('Shared component styling is missing: ' + marker);
        }
        if (Buffer.byteLength(contents) > commonCssLimit) throw new Error('Common CSS exceeds its 104 KiB budget.');
      }
      styles.set(asset, Buffer.byteLength(contents));
    }
    linkedBytes += styles.get(asset);
  }
  if (!linkedBytes) throw new Error('No public stylesheet found: ' + page);
  const articleAssets = [...new Set(assets)].filter(asset => articleOwnedAssets.has(asset)).length;
  if (articleAssets !== (expectedGroup === 'article' ? 1 : 0)) throw new Error('Article-owned CSS missing or loaded outside an article: ' + page);
  if (linkedBytes > cssLimit) throw new Error(`Public CSS ${linkedBytes} bytes exceeds ${cssLimit}: ${page}`);
  maximumCss = Math.max(maximumCss, linkedBytes);
}
if (!homeTimelineChecked) throw new Error('Expected the homepage scroll artwork stylesheet.');
console.log(`Stylesheet budget passed: ${pages.length} front-facing pages, maximum linked + inline CSS ${maximumCss.toLocaleString()} / ${cssLimit.toLocaleString()} bytes (uncompressed); exact route bundles verified.`);
