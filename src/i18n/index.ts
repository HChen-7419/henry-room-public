export type Locale = 'zh-CN' | 'en';

export const DEFAULT_LOCALE: Locale = 'zh-CN';

export function localeFromPath(pathname: string): Locale {
  return pathname === '/en' || pathname.startsWith('/en/') ? 'en' : DEFAULT_LOCALE;
}

export function localeFromDocument(): Locale {
  return typeof document !== 'undefined' && document.documentElement.lang === 'en' ? 'en' : DEFAULT_LOCALE;
}

export function localizePath(path: string, locale: Locale): string {
  if (!path.startsWith('/') || path.startsWith('//')) return path;
  if (locale === 'zh-CN') return path === '/en/' ? '/' : path.startsWith('/en/') ? path.slice(3) : path;
  if (path === '/en/' || path.startsWith('/en/')) return path;
  return path === '/' ? '/en/' : `/en${path}`;
}

export function languageSwitchPath(pathname: string, target: Locale): string {
  const neutral = pathname === '/en' ? '/' : pathname.startsWith('/en/') ? pathname.slice(3) || '/' : pathname;
  const tagMatch = neutral.match(/^\/tags\/([^/]+)\/$/);
  if (tagMatch) {
    const value = decodeURIComponent(tagMatch[1]);
    const canonical = tagFromSlug(value) || value;
    return target === 'en' ? `/en/tags/${tagSlug(canonical)}/` : `/tags/${encodeURIComponent(canonical)}/`;
  }
  return target === 'en' ? localizePath(neutral, 'en') : neutral;
}

const copyZh = {
  siteTitle: 'Henry 的空间',
  siteDescription: 'Henry 的空间——记录技术、设计、生活与持续进步的笔记。',
  skip: '跳到正文',
  backToTop: '回到顶部',
  imagePreview: '图片预览',
  close: '关闭',
  navHome: '首页',
  navArticles: '文章',
  navNow: '现在',
  navAbout: '关于',
  navFriends: '友链',
  navReading: '阅读',
  search: '搜索',
  switchTheme: '切换主题',
  switchLanguage: 'English',
  switchLanguageLabel: 'Switch to English',
  browseArticles: '浏览文章',
  browseArticlesHint: '按分类与时间翻阅全部作品',
  articleArchive: '文章归档',
  articleArchiveHint: '沿年份与月份回看记录',
  readingSpace: '阅读空间',
  readingSpaceHint: '稍后阅读与本地历史',
  footerArchive: '归档',
  footerReadingSpace: '阅读空间',
  searchTitle: '搜索文章',
  searchPlaceholder: '搜索标题、标签或关键词…',
  searchLabel: '搜索关键词',
  searchResults: '搜索结果',
  searchPrompt: '搜索标题、分类、标签和摘要',
  searchStart: '输入关键词开始搜索…',
  searchFinding: '正在查找…',
  searchEmpty: '没有找到相关文章，试试其他关键词。',
  searchUnavailable: '搜索暂不可用，已保留关键词。',
  searchNetwork: '请检查网络后重试',
  searchReload: '重新加载',
  searchKeys: '选择',
  backHome: '返回首页',
  minutesRead: '分钟阅读',
  reading: '阅读',
  contents: '文章目录',
  items: '项',
  share: '分享：',
  copyLink: '复制链接',
  bookmark: '稍后阅读',
  bookmarkSaved: '已加入稍后阅读',
  bookmarkRemoved: '已移出清单',
  aboutAuthor: '关于作者',
  category: '分类',
  words: '字数',
  updated: '更新',
  tags: '文章标签',
  prev: '上一篇',
  next: '下一篇',
  related: '相关阅读',
  latest: '最新',
};

const copyEn: typeof copyZh = {
  siteTitle: "Henry's Room",
  siteDescription: "Henry's Room — notes on technology, design, life, and the practice of getting better.",
  skip: 'Skip to content',
  backToTop: 'Back to top',
  imagePreview: 'Image preview',
  close: 'Close',
  navHome: 'Home',
  navArticles: 'Writing',
  navNow: 'Now',
  navAbout: 'About',
  navFriends: 'Friends',
  navReading: 'Reading',
  search: 'Search',
  switchTheme: 'Switch theme',
  switchLanguage: '中文',
  switchLanguageLabel: '切换到中文',
  browseArticles: 'Browse writing',
  browseArticlesHint: 'Explore everything by topic and time',
  articleArchive: 'Archive',
  articleArchiveHint: 'Revisit the archive by year and month',
  readingSpace: 'Reading space',
  readingSpaceHint: 'Bookmarks and local reading history',
  footerArchive: 'Archive',
  footerReadingSpace: 'Reading space',
  searchTitle: 'Search writing',
  searchPlaceholder: 'Search titles, tags, or keywords…',
  searchLabel: 'Search keywords',
  searchResults: 'Search results',
  searchPrompt: 'Search titles, categories, tags, and summaries',
  searchStart: 'Type a keyword to begin',
  searchFinding: 'Searching…',
  searchEmpty: 'No matching writing found. Try another keyword.',
  searchUnavailable: 'Search is unavailable. Your keywords are preserved.',
  searchNetwork: 'Check your connection and try again',
  searchReload: 'Try again',
  searchKeys: 'to select',
  backHome: 'Back home',
  minutesRead: 'min read',
  reading: 'Reads',
  contents: 'Contents',
  items: 'items',
  share: 'Share:',
  copyLink: 'Copy link',
  bookmark: 'Read later',
  bookmarkSaved: 'Saved for later',
  bookmarkRemoved: 'Removed',
  aboutAuthor: 'About the author',
  category: 'Category',
  words: 'Words',
  updated: 'Updated',
  tags: 'Article tags',
  prev: 'Previous',
  next: 'Next',
  related: 'Related reading',
  latest: 'Latest',
};

export type CopyKey = keyof typeof copyZh;
export const COPY: Record<Locale, typeof copyZh> = {
  'zh-CN': copyZh,
  en: copyEn,
};

export const text = (locale: Locale, key: CopyKey): string => COPY[locale][key];

const categoryTranslations: Record<string, string> = {
  '技术': 'Technology',
  '设计': 'Design',
  '生活': 'Life',
  '随笔': 'Notes',
};

const tagTranslations: Record<string, string> = {
  'AI API': 'AI API',
  'AI 编程': 'AI programming',
  'AI协作': 'AI collaboration',
  'AI工具': 'AI tools',
  Astro: 'Astro',
  Cloudflare: 'Cloudflare',
  Codex: 'Codex',
  'Henry的空间': "Henry's Room",
  JavaScript: 'JavaScript',
  'New API': 'New API',
  Python: 'Python',
  Sapphire: 'Sapphire',
  Swift: 'Swift',
  SwiftUI: 'SwiftUI',
  'Vibe Coding': 'Vibe Coding',
  'iOS 风格': 'iOS style',
  macOS: 'macOS',
  '专注': 'Focus',
  '个人博客': 'Personal blog',
  '交互设计': 'Interaction design',
  '免费': 'Free',
  '写作': 'Writing',
  '图库': 'Gallery',
  '城市': 'Cities',
  '媒体管理': 'Media management',
  '工程判断': 'Engineering judgment',
  '工程实践': 'Engineering practice',
  '开发': 'Development',
  '开发方式': 'Development practice',
  '开始': 'Beginnings',
  '开源': 'Open source',
  '技术': 'Technology',
  '效率': 'Productivity',
  '旅行': 'Travel',
  '本地优先': 'Local-first',
  '本地模型': 'Local models',
  '极简': 'Minimalism',
  '桌面': 'Desk setup',
  '汉化': 'Localization',
  '生活': 'Life',
  '苹果': 'Apple',
  '搜索': 'Search',
  '设计': 'Design',
  '部署': 'Deployment',
  '随笔': 'Notes',
  '项目复盘': 'Project retrospective',
};

export function categoryLabel(category: string, locale: Locale): string {
  return locale === 'en' ? categoryTranslations[category] || category : category;
}

export function tagLabel(tag: string, locale: Locale): string {
  return locale === 'en' ? tagTranslations[tag] || tag : tag;
}

export function tagSlug(tag: string): string {
  return (tagTranslations[tag] || tag).toLowerCase().replace(/['’]/g, '').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
}

export function tagFromSlug(slug: string): string | undefined {
  return Object.keys(tagTranslations).find(tag => tagSlug(tag) === slug.toLowerCase());
}
