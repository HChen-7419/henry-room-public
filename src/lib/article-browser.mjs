export const HOME_RECENT_LIMIT = 10;
export const ARTICLE_PAGE_SIZE = 12;

// getAllPosts supplies the authoritative newest-first, public-only sequence.
export function recentWriting(posts, featuredId) {
  return posts.filter(post => (post.data?.translationKey || post.id.replace(/^en\//, '')) !== featuredId).slice(0, HOME_RECENT_LIMIT);
}

export function articleCategories(posts, preferred = []) {
  const present = new Set(posts.map(post => post.data.category));
  return [...new Set([...preferred, ...present])].filter(name => name !== '全部' && present.has(name));
}

export function articleCategoryKey(category) {
  const keys = new Map([['技术', 'technology'], ['设计', 'design'], ['生活', 'life'], ['随笔', 'notes']]);
  return keys.get(category) || 'other-' + Buffer.from(category, 'utf8').toString('base64url');
}

export function articleCategoryHref(category, locale = 'zh-CN') {
  const prefix = locale === 'en' ? '/en' : '';
  return `${prefix}/articles/category/${articleCategoryKey(category)}/`;
}
