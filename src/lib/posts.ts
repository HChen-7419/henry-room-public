import { getCollection } from 'astro:content';

export type Post = Awaited<ReturnType<typeof getCollection<'posts'>>>[number];
export type Locale = 'zh-CN' | 'en';

export function postLocale(post: Post): Locale {
  return post.data.locale === 'en' ? 'en' : 'zh-CN';
}

export function postKey(post: Post): string {
  return post.data.translationKey || post.id.replace(/^en\//, '');
}

export function postHref(post: Post): string {
  return (postLocale(post) === 'en' ? '/en/blog/' : '/blog/') + postKey(post) + '/';
}

export async function getAllPosts(locale: Locale = 'zh-CN'): Promise<Post[]> {
  const posts = await getCollection('posts');
  return posts.filter((p) => postLocale(p) === locale && !p.data.draft)
    .sort((a, b) => b.data.pubDate.getTime() - a.data.pubDate.getTime());
}

export async function getRelated(post: Post, limit = 3): Promise<Post[]> {
  const all = await getAllPosts(postLocale(post));
  return all
    .filter((p) => postKey(p) !== postKey(post))
    .map((p) => {
      const tagHits = p.data.tags.filter((t) => post.data.tags.includes(t)).length;
      const score = tagHits * 2 + (p.data.category === post.data.category ? 1 : 0);
      return { p, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || b.p.data.pubDate.getTime() - a.p.data.pubDate.getTime())
    .slice(0, limit)
    .map((x) => x.p);
}

export function formatDate(d: Date, locale: Locale = 'zh-CN'): string {
  if (locale === 'en') return new Intl.DateTimeFormat('en-US', {
    year: 'numeric', month: 'short', day: 'numeric', timeZone: 'Asia/Shanghai',
  }).format(d);
  const parts = Object.fromEntries(new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric', month: 'numeric', day: 'numeric', timeZone: 'Asia/Shanghai',
  }).formatToParts(d).map(part => [part.type, part.value]));
  return `${parts.year}年${parts.month}月${parts.day}日`;
}

export function readingMinutesBody(body: string, locale: Locale = 'zh-CN'): number {
  const text = body
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/[#>*`_\-\[\]()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const cjk = (text.match(/[\u4e00-\u9fff]/g) || []).length;
  const words = text.split(' ').filter(Boolean).length;
  return Math.max(1, Math.ceil(cjk / 350 + words / (locale === 'en' ? 220 : 200)));
}

export function categoryColor(category: string): string {
  const map: Record<string, string> = {
    '技术': 'c3', '设计': 'c2', '生活': 'c5', '随笔': 'c1',
  };
  return map[category] || 'c1';
}

export function countCharsBody(body: string, locale: Locale = 'zh-CN'): number {
  const text = body
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/[#>*`_\-\[\]()]/g, ' ')
    .replace(/\s+/g, locale === 'en' ? ' ' : '')
    .trim();
  const cjk = (text.match(/[\u4e00-\u9fff]/g) || []).length;
  const words = text.replace(/[\u4e00-\u9fff]/g, '').split(' ').filter(Boolean).length;
  return cjk + words;
}
