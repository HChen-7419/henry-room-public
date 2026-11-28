import { createSearchIndexLoader } from './search-model';

const loaders = new Map<string, ReturnType<typeof createSearchIndexLoader>>();

/** Cache each language independently across soft page navigation. */
export function loadPublicIndex() {
  const path = document.documentElement.lang === 'en' ? '/en/search.json' : '/search.json';
  if (!loaders.has(path)) loaders.set(path, createSearchIndexLoader(async () => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(path, { signal: controller.signal, cache: 'no-cache' });
    if (!response.ok) throw new Error('索引暂不可用');
    return await response.json();
  } finally { clearTimeout(timeout); }
  }));
  return loaders.get(path)!();
}
