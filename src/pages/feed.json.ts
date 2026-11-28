import { getAllPosts } from '../lib/posts';
import { SITE } from '../data/site';

export async function GET() {
  const posts = await getAllPosts();
  const feed = {
    version: 'https://jsonfeed.org/version/1.1',
    title: SITE.title,
    home_page_url: SITE.url + '/',
    feed_url: SITE.url + '/feed.json',
    description: SITE.description,
    language: 'zh-CN',
    authors: [{ name: SITE.author }],
    items: posts.map((post) => ({
      id: SITE.url + '/blog/' + post.id + '/',
      url: SITE.url + '/blog/' + post.id + '/',
      title: post.data.title,
      content_text: post.data.description,
      date_published: post.data.pubDate.toISOString(),
      tags: post.data.tags,
    })),
  };
  return new Response(JSON.stringify(feed, null, 2), {
    headers: { 'Content-Type': 'application/feed+json; charset=utf-8' },
  });
}
