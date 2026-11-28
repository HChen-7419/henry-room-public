import { copyFile, mkdir } from 'node:fs/promises';

const files = {
  LICENSE: 'LICENSE',
  'THIRD_PARTY_NOTICES.md': 'THIRD_PARTY_NOTICES.md',
  'licenses/Astro.txt': 'node_modules/astro/LICENSE',
  'licenses/Astro-internal-helpers.txt': 'node_modules/@astrojs/internal-helpers/LICENSE',
  'licenses/Vite.txt': 'node_modules/vite/LICENSE.md',
};

await mkdir('dist/licenses', { recursive: true });
await Promise.all(Object.entries(files).map(([destination, source]) => copyFile(source, `dist/${destination}`)));
