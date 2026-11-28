import type { Post } from './types';

export function normalizeSearchIndex(value: unknown): Post[] {
  if (!Array.isArray(value)) throw new Error('搜索索引格式异常');
  return value.filter((post) => post && typeof post.title === 'string' &&
    typeof post.url === 'string' && /^\/(?:en\/)?blog\/[a-z0-9-]+\/$/.test(post.url) &&
    typeof post.category === 'string' && typeof post.description === 'string' &&
    typeof post.date === 'string' && Array.isArray(post.tags) && post.tags.every((tag: unknown) => typeof tag === 'string'));
}

export function searchTerms(query: string): string[] {
  return [...new Set(query.trim().toLowerCase().slice(0, 200).split(/\s+/).filter(Boolean))].slice(0, 20);
}

export function searchPosts(posts: Post[], query: string, limit = 50) {
  const terms = searchTerms(query);
  if (!terms.length) return { total: 0, posts: [] as Post[] };
  const matches = posts.map((post, order) => {
    const title = post.title.toLowerCase();
    const tags = post.tags.join(' ').toLowerCase();
    const text = [title, tags, post.category, post.description].join(' ').toLowerCase();
    const score = terms.every((term) => text.includes(term))
      ? terms.reduce((sum, term) => sum + (title.includes(term) ? 4 : tags.includes(term) ? 2 : 1), 0) : 0;
    return { post, order, score };
  }).filter((item) => item.score > 0).sort((a, b) => b.score - a.score || a.order - b.order);
  return { total: matches.length, posts: matches.slice(0, Math.max(1, Math.min(100, limit))).map((item) => item.post) };
}

export function highlightSegments(text: string, query: string): { text: string; marked: boolean }[] {
  const terms = searchTerms(query);
  if (!terms.length) return [{ text, marked: false }];
  const regex = new RegExp(terms.map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'gi');
  const segments = [];
  let cursor = 0;
  for (const match of text.matchAll(regex)) {
    const index = match.index!;
    if (index > cursor) segments.push({ text: text.slice(cursor, index), marked: false });
    segments.push({ text: match[0], marked: true });
    cursor = index + match[0].length;
  }
  if (cursor < text.length) segments.push({ text: text.slice(cursor), marked: false });
  return segments;
}

/** Cache only the public static index; failed reads are always retryable. */
export function createSearchIndexLoader(load: () => Promise<unknown>, now = () => Date.now(), ttl = 5 * 60000) {
  let cached: Post[] | null = null, checkedAt = 0, pending: Promise<Post[]> | null = null;
  return () => {
    if (cached && now() - checkedAt < ttl) return Promise.resolve(cached);
    if (pending) return pending;
    const own = Promise.resolve().then(load).then(normalizeSearchIndex).then((posts) => {
      cached = posts; checkedAt = now(); return posts;
    }).finally(() => { if (pending === own) pending = null; });
    pending = own;
    return own;
  };
}
