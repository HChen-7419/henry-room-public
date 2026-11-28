import { getAllPosts, postKey } from '../../lib/posts';
import { SITE_EN } from '../../data/site-en';
import { tagLabel } from '../../i18n';

export async function GET() {
  const posts = await getAllPosts('en');
  const feed = {
    version: 'https://jsonfeed.org/version/1.1',
    title: SITE_EN.title,
    home_page_url: SITE_EN.url + '/en/',
    feed_url: SITE_EN.url + '/en/feed.json',
    description: SITE_EN.description,
    language: 'en-US',
    authors: [{ name: SITE_EN.author }],
    items: posts.map((post) => ({
      id: SITE_EN.url + '/en/blog/' + postKey(post) + '/',
      url: SITE_EN.url + '/en/blog/' + postKey(post) + '/',
      title: post.data.title,
      content_text: post.data.description,
      date_published: post.data.pubDate.toISOString(),
      tags: post.data.tags.map((tag) => tagLabel(tag, 'en')),
    })),
  };
  return new Response(JSON.stringify(feed, null, 2), { headers: { 'Content-Type': 'application/feed+json; charset=utf-8' } });
}
