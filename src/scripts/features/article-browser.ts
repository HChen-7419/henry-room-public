import { createPageScope } from './page-lifecycle';

function syncMeta(selector: string, source: Document): void {
  const next = source.querySelector<HTMLMetaElement>(selector);
  const current = document.querySelector<HTMLMetaElement>(selector);
  if (!next) return;
  if (current) current.content = next.content;
  else document.head.append(document.importNode(next, true));
}

function syncLink(rel: string, source: Document): void {
  const next = source.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
  const current = document.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
  if (!next) {
    current?.remove();
    return;
  }
  if (current) current.href = next.href;
  else document.head.append(document.importNode(next, true));
}

/** Category links use the rendered server HTML but replace only the result region. */
export function initArticleBrowserNavigation(): void {
  const root = document.querySelector<HTMLElement>('.article-browser');
  const nav = root?.querySelector<HTMLElement>('.article-browser-categories');
  if (!root || !nav || nav.dataset.navigationBound === '1') return;
  nav.dataset.navigationBound = '1';

  const scope = createPageScope(document.body);
  let request: AbortController | null = null;
  let transition: ViewTransition | null = null;

  const setActiveCategory = (target: URL) => {
    const targetPath = target.pathname.replace(/\/$/, '') || '/';
    nav.querySelectorAll<HTMLAnchorElement>('a.filter-chip').forEach(link => {
      const active = (new URL(link.href).pathname.replace(/\/$/, '') || '/') === targetPath;
      link.classList.toggle('active', active);
      if (active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
  };

  const applyResponse = (source: Document, target: URL) => {
    const nextResults = source.querySelector<HTMLElement>('[data-article-browser-results]');
    const currentResults = root.querySelector<HTMLElement>('[data-article-browser-results]');
    if (!nextResults || !currentResults) throw new Error('Article results unavailable');

    currentResults.replaceWith(document.importNode(nextResults, true));
    setActiveCategory(target);
    document.title = source.title;
    syncMeta('meta[name="description"]', source);
    syncMeta('meta[property="og:title"]', source);
    syncMeta('meta[property="og:description"]', source);
    syncMeta('meta[name="twitter:title"]', source);
    syncMeta('meta[name="twitter:description"]', source);
    syncLink('canonical', source);
    syncLink('prev', source);
    syncLink('next', source);
    document.querySelectorAll<HTMLLinkElement>('link[hreflang]').forEach(link => {
      const next = source.querySelector<HTMLLinkElement>(`link[hreflang="${link.hreflang}"]`);
      if (next) link.href = next.href;
    });
    const switcher = document.querySelector<HTMLAnchorElement>('.lang-switch');
    const nextSwitcher = source.querySelector<HTMLAnchorElement>('.lang-switch');
    if (switcher && nextSwitcher) switcher.href = nextSwitcher.href;

    const list = root.querySelector<HTMLElement>('.article-browser-list');
    if (list && !window.matchMedia('(prefers-reduced-motion: reduce)').matches && typeof list.animate === 'function') {
      list.animate([{ opacity: .56 }, { opacity: 1 }], {
        duration: 220,
        easing: 'cubic-bezier(.16,1,.3,1)',
      });
    }
    nav.dispatchEvent(new Event('article-browser:update'));
  };

  const navigate = async (href: string, push = true): Promise<boolean> => {
    const target = new URL(href, location.href);
    if (target.origin !== location.origin) return false;
    if (target.pathname === location.pathname && target.search === location.search) return true;

    request?.abort();
    const currentRequest = new AbortController();
    request = currentRequest;
    root.setAttribute('aria-busy', 'true');
    try {
      const response = await fetch(target.href, {
        signal: currentRequest.signal,
        headers: { Accept: 'text/html' },
        cache: 'no-cache',
      });
      if (!response.ok) throw new Error('Article category unavailable');
      const source = new DOMParser().parseFromString(await response.text(), 'text/html');
      if (!scope.current()) return true;
      if (request !== currentRequest || currentRequest.signal.aborted) return true;
      if (document.startViewTransition && !document.hidden && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        transition?.skipTransition();
        document.documentElement.setAttribute('data-article-browser-transition', '1');
        const current = document.startViewTransition(() => applyResponse(source, target));
        transition = current;
        current.finished.catch(() => {}).finally(() => {
          if (transition === current) {
            transition = null;
            document.documentElement.removeAttribute('data-article-browser-transition');
          }
        });
        await current.updateCallbackDone;
      } else {
        applyResponse(source, target);
      }
      if (push) history.pushState({ ...history.state, articleBrowser: true }, '', target.href);
      return true;
    } catch (error) {
      if ((error as Error).name === 'AbortError' || request !== currentRequest) return true;
      throw error;
    } finally {
      if (request === currentRequest) {
        request = null;
        root.removeAttribute('aria-busy');
      }
    }
  };

  const onClick = (event: Event) => {
    const click = event as MouseEvent;
    const link = (event.target as Element)?.closest?.<HTMLAnchorElement>('a.filter-chip');
    if (!link || click.defaultPrevented || click.button || click.metaKey || click.ctrlKey || click.altKey || click.shiftKey) return;
    event.preventDefault();
    void navigate(link.href).catch(() => {
      if (scope.current()) location.assign(link.href);
    });
  };

  nav.addEventListener('click', onClick);
  scope.cleanup(() => {
    request?.abort();
    transition?.skipTransition();
    document.documentElement.removeAttribute('data-article-browser-transition');
    nav.removeEventListener('click', onClick);
    delete nav.dataset.navigationBound;
  });
}
