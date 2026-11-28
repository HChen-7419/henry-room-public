let sourceNode: HTMLElement | null = null;
let messages: Record<string, string> = {};

/** Each rendered page owns its copy, including during an Astro language switch. */
export function ui(source: string, target: Document = document): string {
  const node = target.getElementById?.('public-copy') || null;
  if (node !== sourceNode) {
    sourceNode = node;
    try { messages = JSON.parse(node?.textContent || '{}'); } catch { messages = {}; }
  }
  return messages[source] || source;
}

export function isEnglish(): boolean {
  return document.documentElement?.lang === 'en';
}

export function responseMessage(message: unknown, fallback: string): string {
  const value = typeof message === 'string' ? ui(message) : '';
  return !value || (isEnglish() && /\p{Script=Han}/u.test(value)) ? ui(fallback) : value;
}
