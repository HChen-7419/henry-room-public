import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import publicStyles from './scripts/public-styles.mjs';
import { satteri } from '@astrojs/markdown-satteri';
import { readingMediaPlugin } from './scripts/reading-media.mjs';

const site = new URL(process.env.SITE_URL || 'https://example.com');
if (!['http:', 'https:'].includes(site.protocol) || site.pathname !== '/'
  || site.username || site.password || site.search || site.hash) {
  throw new Error('SITE_URL must be a bare HTTP(S) origin.');
}

export default defineConfig({
  site: site.origin,
  output: 'static',
  trailingSlash: 'always',
  integrations: [publicStyles(), sitemap()],
  markdown: {
    processor: satteri({ hastPlugins: [readingMediaPlugin({ origin: site.origin })] }),
    shikiConfig: {
      theme: 'github-light'
    }
  }
});
