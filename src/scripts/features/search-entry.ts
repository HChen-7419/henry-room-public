import { createPageScope } from './page-lifecycle';

/** Keep search code off the initial download until the reader opens it. */
export function initSearch(): void {
  const overlay = document.getElementById('search-overlay');
  if (!overlay || overlay.dataset.entryBound) return;
  overlay.dataset.entryBound = '1';
  const scope = createPageScope(document.body);
  let pending = false;
  const open = async (trigger?: HTMLElement) => {
    if (pending) return;
    pending = true;
    try {
      const feature = await import('./search');
      if (!scope.current()) return;
      scope.dispose();
      feature.initSearch(trigger);
    } catch {
      pending = false;
      if (scope.current()) trigger?.focus();
    }
  };
  document.querySelectorAll<HTMLElement>('#search-btn, .tab-search').forEach(trigger => {
    trigger.addEventListener('click', () => void open(trigger), { signal: scope.signal });
  });
  document.addEventListener('keydown', event => {
    if ((event.metaKey || event.ctrlKey) && !event.altKey && event.key.toLowerCase() === 'k' && !event.isComposing) {
      event.preventDefault();
      void open(document.getElementById('search-btn') || undefined);
    }
  }, { signal: scope.signal });
}
