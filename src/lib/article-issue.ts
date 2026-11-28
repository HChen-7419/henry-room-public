import registry from '../data/article-issues.json';

export function articleIssue(id: string): number {
  const issue = registry[id as keyof typeof registry];
  if (!Number.isSafeInteger(issue) || issue <= 0) throw new Error(`Article "${id}" has no fixed issue number in src/data/article-issues.json.`);
  return issue;
}
