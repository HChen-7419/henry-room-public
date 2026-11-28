import type { Post } from './posts';
import { COLLECTIONS } from '../data/site';

export type Collection = (typeof COLLECTIONS)[number];

export function postInCollection(post: Post, collection: Collection): boolean {
  return collection.categories.includes(post.data.category) ||
    post.data.tags.some((tag) => collection.tags.includes(tag));
}

export function collectionPosts(posts: Post[], collection: Collection): Post[] {
  return posts.filter((post) => postInCollection(post, collection));
}

export function findCollection(slug: string): Collection | undefined {
  return COLLECTIONS.find((collection) => collection.slug === slug);
}
