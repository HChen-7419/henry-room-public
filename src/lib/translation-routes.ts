import type { Post } from './posts';
import { postKey } from './posts';
import { ARTICLE_PAGE_SIZE, articleCategories, articleCategoryHref } from './article-browser.mjs';
import { COLLECTIONS_EN } from '../data/site-en';
import { tagSlug } from '../i18n';

/** New Chinese writing may publish before its translation; never advertise a missing page. */
export function englishRoutesForPosts(posts: Post[]): Set<string> {
  const routes = new Set([
    '/en/', '/en/about/', '/en/now/', '/en/archive/', '/en/reading/',
    '/en/friends/', '/en/tags/', '/en/404/',
    ...COLLECTIONS_EN.map(collection => `/en/collections/${collection.slug}/`),
  ]);
  const paged = (base: string, count: number) => {
    routes.add(base);
    for (let page = 2; page <= Math.ceil(count / ARTICLE_PAGE_SIZE); page++) routes.add(`${base}${page}/`);
  };
  paged('/en/articles/', posts.length);
  articleCategories(posts).forEach(category => paged(articleCategoryHref(category, 'en'), posts.filter(post => post.data.category === category).length));
  posts.forEach(post => {
    routes.add(`/en/blog/${postKey(post)}/`);
    post.data.tags.forEach(tag => routes.add(`/en/tags/${tagSlug(tag)}/`));
  });
  return routes;
}
