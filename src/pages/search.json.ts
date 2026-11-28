import type { APIContext } from 'astro';
import { getAllPosts, formatDate } from '../lib/posts';

export async function GET(_: APIContext) {
  const posts = await getAllPosts();
  const data = posts.map((p) => ({
    title: p.data.title,
    url: `/blog/${p.id}/`,
    category: p.data.category,
    tags: p.data.tags,
    date: formatDate(p.data.pubDate),
    description: p.data.description,
  }));
  return new Response(JSON.stringify(data), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}
