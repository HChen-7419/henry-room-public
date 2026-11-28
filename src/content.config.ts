import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

const posts = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/posts' }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    pubDate: z.coerce.date(),
    updatedDate: z.coerce.date().optional(),
    category: z.string(),
    tags: z.array(z.string()),
    locale: z.enum(['zh-CN', 'en']).default('zh-CN'),
    translationKey: z.string().optional(),
    cover: z.enum(['c1', 'c2', 'c3', 'c4', 'c5', 'c6']).default('c1'),
    draft: z.boolean().default(false),
    private: z.literal(false).optional(),
    photos: z.boolean().default(false),
  }),
});

export const collections = { posts };
