import settings from './site-settings.json';

export const REPOSITORY = 'https://github.com/HChen-7419/henry-room-public';
export const HERO = {
  eyebrow: "HENRY'S ROOM",
  title: '保持好奇 無限进步',
  subtitle: '技术实践 · 见闻随笔 · 进步笔记',
};
export const FEATURED_POST = settings.featuredPost.trim();
export const HOME_STATUS = { location: '公开源码版' };
export const SITE = {
  title: 'Henry 的空间',
  tagline: HERO.subtitle,
  url: new URL(import.meta.env.SITE).origin,
  description: 'Henry 的空间 · 公开源码版。记录技术实践、设计观察和生活随笔。',
  author: 'HenryChan',
};

export const CATEGORIES = ['全部', '技术', '设计', '生活', '随笔'];

export const NOW = {
  updated: '2026年11月28日',
  intro: '最近在整理三篇样稿：一篇谈排版，一篇谈搜索，一篇纯粹记录散步。',
  items: [
    { label: '在做', text: '把示例文章归入各自的专题。' },
    { label: '在读', text: '重新看看纸质刊物怎样安排目录与段落。' },
    { label: '在写', text: '记录一段没有安排终点的散步。' },
  ],
  note: '这是一份公开版的 Now 示例，与原站的近况分开。',
};

export const ABOUT = {
  role: 'Henry 的空间 · 公开源码版',
  intro: '一间围绕写作与阅读整理出来的个人空间。',
  paragraphs: [
    'Henry 的空间以文章为核心：一篇文字可以出现在近期写作、专题和时间归档里，但读到正文时，页面会把注意力交还给文字。',
    '这里是其公开源码版。站内三篇示例分别从排版、搜索和散步开始，不是原站文章的摘录。',
  ],
  topics: [
    { name: '技术', text: '把一个小问题做到可重复、可验证。' },
    { name: '设计', text: '留白、层次，以及交互什么时候该安静。' },
    { name: '随笔', text: '记录在忙碌之外值得多停一会儿的时刻。' },
  ],
  blogText: '页面、搜索索引和订阅源由 Astro 生成。稍后阅读和阅读历史只留在当前浏览器。',
  quote: '内容优先，交互克制，数据有归属。',
};

export const COLLECTIONS_SECTION = {
  title: '专题与线索',
  note: '把散落的文章，整理成可以持续写下去的线索。',
};
export const COLLECTIONS = [
  { slug: 'build-and-tinker', kicker: 'BUILD', title: '建站与折腾', description: '关于让小网站保持简单的实践。', categories: ['技术'], tags: [] },
  { slug: 'design-and-taste', kicker: 'TASTE', title: '设计与审美', description: '留白、层次和长期阅读的细节。', categories: ['设计'], tags: [] },
  { slug: 'life-and-thinking', kicker: 'LIFE', title: '生活与思考', description: '留一点位置给日常观察和随手记录。', categories: ['生活', '随笔'], tags: [] },
];
