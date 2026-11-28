import type { APIContext } from 'astro';
import { getAllPosts, formatDate, postKey } from '../../lib/posts';
import { categoryLabel, tagLabel } from '../../i18n';

export async function GET(_: APIContext) {
  const posts = await getAllPosts('en');
  const data = posts.map((post) => ({
    title: post.data.title,
    url: `/en/blog/${postKey(post)}/`,
    category: categoryLabel(post.data.category, 'en'),
    tags: post.data.tags.map((tag) => tagLabel(tag, 'en')),
    date: formatDate(post.data.pubDate, 'en'),
    description: post.data.description,
  }));
  return new Response(JSON.stringify(data), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
}
