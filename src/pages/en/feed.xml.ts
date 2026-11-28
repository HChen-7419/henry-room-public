import rss from '@astrojs/rss';
import type { APIContext } from 'astro';
import { getAllPosts, postKey } from '../../lib/posts';
import { SITE_EN } from '../../data/site-en';

export async function GET(context: APIContext) {
  const posts = await getAllPosts('en');
  return rss({
    title: SITE_EN.title,
    description: SITE_EN.description,
    site: new URL('/en/', context.site ?? SITE_EN.url).href,
    customData: '<language>en-us</language>',
    items: posts.map((post) => ({
      title: post.data.title,
      pubDate: post.data.pubDate,
      description: post.data.description,
      link: `/en/blog/${postKey(post)}/`,
    })),
  });
}
