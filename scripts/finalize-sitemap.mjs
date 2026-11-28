import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const distDir = path.resolve('dist');
const sitemapPath = path.join(distDir, 'sitemap-0.xml');
const sitemap = await readFile(sitemapPath, 'utf8');
const entries = [...sitemap.matchAll(/<url>[\s\S]*?<\/url>/g)].map((match) => match[0]);

const htmlPathFor = (url) => {
  const pathname = decodeURIComponent(url.pathname);
  const relative = pathname.replace(/^\/+|\/+$/g, '');
  return path.join(distDir, relative, 'index.html');
};

const getLastModified = (html) => {
  const meta = html.match(
    /<meta\s+property=["']article:modified_time["']\s+content=["']([^"']+)["']/i,
  );
  if (meta?.[1]) return meta[1];

  for (const match of html.matchAll(
    /<script\s+type=["']application\/ld\+json["']>([\s\S]*?)<\/script>/gi,
  )) {
    try {
      const data = JSON.parse(match[1]);
      if (data?.['@type'] === 'BlogPosting' && data.dateModified) return data.dateModified;
    } catch {
      // Ignore unrelated or malformed JSON-LD blocks.
    }
  }
  return '';
};

const kept = [];
const removed = [];

for (const entry of entries) {
  const loc = entry.match(/<loc>(.*?)<\/loc>/)?.[1];
  if (!loc) continue;

  const url = new URL(loc.replaceAll('&amp;', '&'));
  let html = '';
  try {
    html = await readFile(htmlPathFor(url), 'utf8');
  } catch {
    removed.push(`${url.pathname} (missing HTML)`);
    continue;
  }

  const robots = html.match(/<meta\s+name=["']robots["']\s+content=["']([^"']+)["']/i)?.[1] || '';
  if (robots.toLowerCase().includes('noindex')) {
    removed.push(`${url.pathname} (noindex)`);
    continue;
  }

  const modified = getLastModified(html);
  kept.push(
    modified
      ? entry.replace(/<\/loc>/, `</loc><lastmod>${modified}</lastmod>`)
      : entry,
  );
}

const output = sitemap.replace(
  /(<urlset\b[^>]*>)[\s\S]*(<\/urlset>)/,
  `$1${kept.join('')}$2`,
);
await writeFile(sitemapPath, output);

console.log(`Sitemap finalized: ${kept.length} public URLs, ${removed.length} removed.`);
for (const item of removed) console.log(`  removed ${item}`);
