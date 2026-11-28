import { animateEditorialSurface } from './editorial-motion';
import { highlightSegments, searchPosts } from './search-model';
import { createPageScope } from './page-lifecycle';
import { loadPublicIndex } from './public-index';
import { ui } from '../../i18n/client';

let shortcutBound = false;
let shortcutOpen: (() => void) | null = null;

export function initSearch(openTrigger?: HTMLElement): void {
  const overlay = document.getElementById('search-overlay');
  const input = document.getElementById('search-input') as HTMLInputElement | null;
  const results = document.getElementById('search-results');
  const status = document.getElementById('search-status');
  const closeButton = document.getElementById('search-close');
  const triggers = [...document.querySelectorAll<HTMLButtonElement>('#search-btn, .tab-search')];
  if (!overlay || !input || !results || !status || !closeButton || overlay.dataset.bound) return;
  overlay.dataset.bound = '1';
  const body = document.body;
  const scope = createPageScope(body);
  let previousFocus: HTMLElement | null = null, generation = 0, timer = 0, composing = false, renderedQuery = '';
  const inert = new Map<HTMLElement, boolean>();
  const isOpen = () => !overlay.hidden && scope.current();

  function empty(text: string, retry = false) {
    results!.replaceChildren();
    results!.inert = false;
    const message = document.createElement('div');
    message.className = 'empty';
    message.textContent = text;
    results!.append(message);
    if (retry) {
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'btn ghost search-retry'; button.textContent = ui('重新加载');
      button.addEventListener('click', () => void search());
      results!.append(button);
    }
  }
  function close(restore = true) {
    generation++; clearTimeout(timer);
    animateEditorialSurface(overlay!.querySelector<HTMLElement>('.search-card'), false);
    overlay!.hidden = true; overlay!.classList.remove('open');
    overlay!.setAttribute('aria-hidden', 'true');
    body.classList.remove('search-open');
    for (const [element, wasInert] of inert) element.inert = wasInert;
    inert.clear();
    results!.removeAttribute('aria-busy');
    results!.inert = false;
    triggers.forEach((trigger) => trigger.setAttribute('aria-expanded', 'false'));
    if (restore) {
      const target = previousFocus?.isConnected && previousFocus.getClientRects().length
        ? previousFocus : document.getElementById('search-btn');
      target?.focus({ preventScroll: true });
    }
  }
  function open(trigger?: HTMLElement) {
    if (isOpen()) { input!.focus({ preventScroll: true }); return; }
    previousFocus = trigger || (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    for (const child of [...body.children]) {
      if (child instanceof HTMLElement && child !== overlay && !['SCRIPT', 'STYLE', 'LINK'].includes(child.tagName)) {
        inert.set(child, child.inert); child.inert = true;
      }
    }
    overlay!.hidden = false; overlay!.classList.add('open');
    overlay!.setAttribute('aria-hidden', 'false');
    body.classList.add('search-open');
    triggers.forEach((button) => button.setAttribute('aria-expanded', 'true'));
    input!.value = ''; status!.textContent = ui('搜索标题、分类、标签和摘要');
    renderedQuery = '';
    empty(ui('输入关键词开始搜索…'));
    input!.focus({ preventScroll: true });
    animateEditorialSurface(overlay!.querySelector<HTMLElement>('.search-card'));
  }
  const openViaShortcut = () => open();
  shortcutOpen = openViaShortcut;
  async function search(openFirst = false) {
    clearTimeout(timer);
    const ownGeneration = ++generation;
    const query = input!.value.trim().slice(0, 200);
    if (!query) { renderedQuery = ''; empty(ui('输入关键词开始搜索…')); results!.removeAttribute('aria-busy'); status!.textContent = ui('搜索标题、分类、标签和摘要'); return; }
    results!.setAttribute('aria-busy', 'true');
    status!.textContent = ui('正在查找…');
    try {
      const posts = await loadPublicIndex();
      if (generation !== ownGeneration || !isOpen()) return;
      const found = searchPosts(posts, query);
      results!.replaceChildren();
      results!.inert = false;
      renderedQuery = query;
      if (!found.total) empty(ui('没有找到相关文章，试试其他关键词。'));
      for (const post of found.posts) {
        const link = document.createElement('a');
        link.href = post.url;
        const title = document.createElement('div'); title.className = 't';
        for (const segment of highlightSegments(post.title, query)) {
          const part = document.createElement(segment.marked ? 'mark' : 'span');
          part.textContent = segment.text; if (segment.marked) part.className = 'search-match-arrival'; title.append(part);
        }
        const meta = document.createElement('div'); meta.className = 'm';
        meta.textContent = post.category + ' · ' + post.date;
        link.append(title, meta);
        link.addEventListener('click', () => close(false));
        results!.append(link);
      }
      status!.textContent = ui('找到 ') + found.total + (found.total > found.posts.length ? ui(' 篇 · 显示前 ') + found.posts.length + ui(' 篇，请细化关键词') : ui(' 篇文章'));
      if (openFirst) results!.querySelector<HTMLAnchorElement>('a[href]')?.click();
    } catch {
      if (generation !== ownGeneration || !isOpen()) return;
      empty(ui('搜索暂不可用，已保留关键词。'), true); status!.textContent = ui('请检查网络后重试');
    } finally {
      if (generation === ownGeneration) results!.removeAttribute('aria-busy');
    }
  }
  function queue() {
    generation++; clearTimeout(timer);
    if (!input!.value.trim()) { void search(); return; }
    results!.inert = true;
    if (!composing) timer = window.setTimeout(() => void search(), 160);
  }
  triggers.forEach((trigger) => trigger.addEventListener('click', () => open(trigger)));
  closeButton.addEventListener('click', () => close());
  overlay.addEventListener('click', (event) => { if (event.target === overlay) close(); });
  input.addEventListener('input', queue);
  input.addEventListener('compositionstart', () => { composing = true; clearTimeout(timer); generation++; });
  input.addEventListener('compositionend', () => { composing = false; queue(); });
  overlay.addEventListener('keydown', (event) => {
    if (event.isComposing) return;
    if (event.key === 'Escape') { event.preventDefault(); close(); return; }
    const links = [...results.querySelectorAll<HTMLAnchorElement>('a[href]')];
    if (event.key === 'Enter' && event.target === input) {
      event.preventDefault();
      if (results.inert || renderedQuery !== input.value.trim().slice(0, 200)) void search(true);
      else links[0]?.click();
    } else if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && links.length && !results.inert) {
      event.preventDefault();
      const current = links.indexOf(document.activeElement as HTMLAnchorElement);
      const next = event.key === 'ArrowDown' ? (current + 1) % links.length : (current < 0 ? links.length - 1 : (current - 1 + links.length) % links.length);
      links[next].focus({ preventScroll: true }); links[next].scrollIntoView({ block: 'nearest' });
    } else if (event.key === 'Tab') {
      const focusable = [closeButton, input, ...(results.inert ? [] : results.querySelectorAll<HTMLElement>('a[href], button'))];
      const first = focusable[0], last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
  });
  scope.cleanup(() => { close(false); if (shortcutOpen === openViaShortcut) shortcutOpen = null; });
  if (!shortcutBound) {
    shortcutBound = true;
    document.addEventListener('keydown', (event) => {
      if ((event.metaKey || event.ctrlKey) && !event.altKey && event.key.toLowerCase() === 'k' && !event.isComposing) {
        if (shortcutOpen) { event.preventDefault(); shortcutOpen(); }
      }
    });
  }
  if (openTrigger) open(openTrigger);
}
