import { createPageScope } from './page-lifecycle';
import { ui, isEnglish } from '../../i18n/client';
export function initReading(): void {
  const locale = isEnglish() ? 'en-US' : 'zh-CN';
  const articleUrl = (slug: string) => slug.startsWith('en:') ? '/en/blog/' + slug.slice(3) + '/' : '/blog/' + slug + '/';
  const scope = createPageScope(document.body);
  const feedback = new Map<HTMLButtonElement, number>();
  scope.cleanup(() => feedback.forEach(timer => clearTimeout(timer)));
  const paintButton = (btn: HTMLButtonElement, text: string, saved: boolean) => {
    let label = btn.querySelector<HTMLElement>('.bookmark-label');
    if (!label) {
      const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      icon.setAttribute('viewBox', '0 0 24 24'); icon.setAttribute('aria-hidden', 'true'); icon.classList.add('bookmark-symbol');
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', 'M6 4h12v17l-6-4-6 4V4Z'); icon.append(path);
      label = document.createElement('span'); label.className = 'bookmark-label'; btn.replaceChildren(icon, label);
    }
    label.textContent = text; btn.setAttribute('aria-pressed', String(saved));
  };
  /* local reading list + history */
  const BOOKMARK_KEY = 'henry-bookmarks-v1';
  const HISTORY_KEY = 'henry-reading-history-v1';
  const readStore = (key: string): any[] => {
    try {
      const raw = localStorage.getItem(key);
      const list = raw ? JSON.parse(raw) : [];
      return Array.isArray(list) ? list.filter((x) => x && x.slug && x.title) : [];
    } catch { return []; }
  };
  const writeStore = (key: string, items: any[], limit: number) => {
    try { localStorage.setItem(key, JSON.stringify(items.slice(0, limit))); return true; } catch { return false; }
  };
  const readBookmarks = () => readStore(BOOKMARK_KEY);
  const writeBookmarks = (items: any[]) => writeStore(BOOKMARK_KEY, items, 100);
  const readHistoryItems = () => readStore(HISTORY_KEY);
  const writeHistoryItems = (items: any[]) => writeStore(HISTORY_KEY, items, 200);

  const bookmarkButtons = document.querySelectorAll<HTMLButtonElement>('[data-bookmark]');
  if (bookmarkButtons.length) {
    const syncButtons = () => {
      const saved = new Set(readBookmarks().map((x) => x.slug));
      bookmarkButtons.forEach((btn) => {
        const on = saved.has(btn.dataset.bookmark || '');
        btn.classList.toggle('saved', on);
        paintButton(btn, ui(on ? '已加入稍后阅读' : '稍后阅读'), on);
        btn.title = ui(on ? '点击从阅读清单移除' : '保存到当前浏览器的阅读清单');
      });
    };
    bookmarkButtons.forEach((btn) => {
      if (btn.dataset.bound) return;
      btn.dataset.bound = '1';
      btn.disabled = false;
      btn.addEventListener('click', () => {
        const slug = btn.dataset.bookmark || '';
        if (!slug) return;
        const items = readBookmarks();
        const exists = items.some((x) => x.slug === slug);
        let stored: boolean;
        if (exists) {
          stored = writeBookmarks(items.filter((x) => x.slug !== slug));
        } else {
          items.unshift({
            slug,
            title: btn.dataset.title || ui('无标题'),
            category: btn.dataset.category || '',
            date: btn.dataset.date || '',
            description: btn.dataset.description || '',
            url: articleUrl(slug),
            savedAt: Date.now(),
          });
          stored = writeBookmarks(items);
        }
        if (!stored) { paintButton(btn, ui('无法保存，请检查浏览器存储'), exists); return; }
        clearTimeout(feedback.get(btn));
        syncButtons();
        const count = readBookmarks().length;
        if (exists) paintButton(btn, ui('已移出清单'), false);
        feedback.set(btn, window.setTimeout(() => { if (scope.current()) syncButtons(); }, 1300));
        btn.setAttribute('aria-label', ui('稍后阅读，当前共 ') + count + ui(' 篇'));
      });
    });
    syncButtons();

    // Visiting an article records a local history entry automatically.
    const articleButton = bookmarkButtons[0];
    const slug = articleButton.dataset.bookmark || '';
    if (slug) {
      const entry = {
        slug,
        title: articleButton.dataset.title || ui('无标题'),
        category: articleButton.dataset.category || '',
        date: articleButton.dataset.date || '',
        description: articleButton.dataset.description || '',
        url: articleUrl(slug),
        readAt: Date.now(),
      };
      const previous = readHistoryItems().filter((x) => x.slug !== slug);
      writeHistoryItems([entry, ...previous]);
    }
  }

  const readingPage = document.getElementById('reading-tabs');
  if (readingPage) {
    const renderReadingList = (container: HTMLElement | null, empty: HTMLElement | null, clear: HTMLButtonElement | null, count: HTMLElement | null, items: any[], kind: 'bookmark' | 'history') => {
      if (!container) return;
      container.textContent = '';
      if (empty) empty.hidden = items.length > 0;
      if (clear) clear.hidden = items.length === 0;
      if (count) count.textContent = items.length + ui(' 篇');
      items.forEach((item) => {
        const row = document.createElement('article');
        row.className = 'reading-item';
        const copy = document.createElement('div');
        copy.className = 'reading-copy';
        const meta = document.createElement('span');
        meta.className = 'reading-meta';
        const stamp = kind === 'history' && item.readAt ? new Date(item.readAt).toLocaleString(locale, { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
        meta.textContent = [item.category, kind === 'history' && stamp ? ui('上次阅读 ') + stamp : item.date].filter(Boolean).join(' · ');
        const title = document.createElement('a');
        title.className = 'reading-title';
        title.href = item.url || articleUrl(item.slug);
        title.textContent = item.title || ui('无标题');
        const desc = document.createElement('p');
        desc.className = 'reading-desc';
        desc.textContent = item.description || '';
        copy.append(meta, title, desc);
        const remove = document.createElement('button');
        remove.className = 'reading-remove';
        remove.type = 'button';
        remove.textContent = ui('移除');
        remove.addEventListener('click', () => {
          if (kind === 'history') {
            writeHistoryItems(readHistoryItems().filter((x) => x.slug !== item.slug));
            renderHistory();
          } else {
            writeBookmarks(readBookmarks().filter((x) => x.slug !== item.slug));
            renderBookmarks();
          }
        });
        row.append(copy, remove);
        container.appendChild(row);
      });
    };

    const renderBookmarks = () => {
      renderReadingList(
        document.getElementById('reading-list'),
        document.getElementById('reading-empty'),
        document.getElementById('reading-clear') as HTMLButtonElement | null,
        document.getElementById('reading-count'),
        readBookmarks().sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0)),
        'bookmark'
      );
    };
    const renderHistory = () => {
      renderReadingList(
        document.getElementById('history-list'),
        document.getElementById('history-empty'),
        document.getElementById('history-clear') as HTMLButtonElement | null,
        document.getElementById('history-count'),
        readHistoryItems().sort((a, b) => (b.readAt || 0) - (a.readAt || 0)),
        'history'
      );
    };
    renderBookmarks();
    renderHistory();
    const loading = document.getElementById('reading-load-state');
    if (loading) loading.hidden = true;

    const clearBookmarks = document.getElementById('reading-clear') as HTMLButtonElement | null;
    if (clearBookmarks && !clearBookmarks.dataset.bound) {
      clearBookmarks.dataset.bound = '1';
      clearBookmarks.addEventListener('click', () => { writeBookmarks([]); renderBookmarks(); });
    }
    const clearHistory = document.getElementById('history-clear') as HTMLButtonElement | null;
    if (clearHistory && !clearHistory.dataset.bound) {
      clearHistory.dataset.bound = '1';
      clearHistory.addEventListener('click', () => { writeHistoryItems([]); renderHistory(); });
    }

    Array.prototype.forEach.call(document.querySelectorAll<HTMLButtonElement>('#reading-tabs [data-reading-view]'), (tab) => {
      if (tab.dataset.bound) return;
      tab.dataset.bound = '1';
      tab.disabled = false;
      tab.addEventListener('click', () => {
        const view = tab.dataset.readingView || 'bookmarks';
        document.querySelectorAll<HTMLButtonElement>('#reading-tabs [data-reading-view]').forEach((b) => b.classList.toggle('active', b === tab));
        document.querySelectorAll<HTMLElement>('[data-reading-panel]').forEach((panel) => { panel.hidden = panel.dataset.readingPanel !== view; });
      });
    });
  }

}
