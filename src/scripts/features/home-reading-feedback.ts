import type { createPageScope } from './page-lifecycle';
type Scope = ReturnType<typeof createPageScope>;
type Binding = [EventTarget, string, EventListener];
function listen(scope: Scope, bindings: Binding[]): void {
  bindings.forEach(([target, type, handler]) => target.addEventListener?.(type, handler, { passive: true }));
  scope.cleanup(() => bindings.forEach(([target, type, handler]) => target.removeEventListener?.(type, handler)));
}

let navigationOrigin: { href: string; rect: DOMRect; at: number } | null = null;

/** A selection travels to its new category; the actual filter never waits for it. */
export function initHomeReadingFeedback(body: HTMLElement, scope: Scope): void {
  if (!scope.current() || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  initCoverScroll(body, scope);
  initCategoryFeedback(body, scope);
}

export function initCategoryFeedback(body: HTMLElement, scope: Scope, selector = '.filters'): void {
  const media = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (!scope.current() || media.matches) return;
  body.querySelectorAll<HTMLElement>(selector).forEach(group => {
    if (!group.querySelector('.filter-chip.active')) return;
    const indicator = document.createElement('span');
    indicator.className = 'filter-indicator';
    indicator.setAttribute('aria-hidden', 'true');
    let animation: Animation | null = null;
    let targetGeometry = '';
    const reset = () => {
      animation?.cancel();
      animation = null;
      group.classList.remove('filter-travelling');
    };
    const place = (moving = false, from?: DOMRect) => {
      if (!scope.current() || media.matches || document.hidden) { reset(); return; }
      const selected = group.querySelector<HTMLElement>('.filter-chip.active');
      if (!selected) { reset(); return; }
      const old = from || indicator.getBoundingClientRect();
      const rect = selected.getBoundingClientRect(), parent = group.getBoundingClientRect();
      if (!rect.width || !rect.height) { reset(); return; }
      const geometry = [rect.left, rect.top, rect.width, rect.height, parent.left, parent.top]
        .map(value => Math.round(value * 100)).join(':');
      // ResizeObserver fires once immediately after observe(). Keep that initial
      // callback from cancelling a FLIP that began during page navigation.
      if (!moving && animation && geometry === targetGeometry) return;
      targetGeometry = geometry;
      animation?.cancel();
      Object.assign(indicator.style, {
        left: `${rect.left - parent.left}px`, top: `${rect.top - parent.top}px`,
        width: `${rect.width}px`, height: `${rect.height}px`,
      });
      group.classList.add('filter-travelling');
      if (moving && old.width && typeof indicator.animate === 'function') {
        try {
          animation = indicator.animate([
            { transform: `translate(${old.left - rect.left}px,${old.top - rect.top}px) scale(${old.width / rect.width},${old.height / rect.height})` },
            { transform: 'none' },
          ], { duration: 420, easing: 'cubic-bezier(.16,1,.3,1)' });
          const current = animation;
          current.addEventListener('finish', () => { if (animation === current) animation = null; }, { once: true });
        } catch { animation = null; }
      }
    };
    const click = (event: Event) => {
      const chip = (event.target as Element)?.closest?.<HTMLElement>('.filter-chip');
      if (!chip) return;
      if (chip.tagName === 'A') {
        const click = event as MouseEvent;
        if (click.button || click.metaKey || click.ctrlKey || click.altKey || click.shiftKey) return;
        navigationOrigin = { href: (chip as HTMLAnchorElement).href, rect: indicator.getBoundingClientRect(), at: performance.now() };
      } else place(true);
    };
    const refresh = () => place();
    const externalUpdate = () => { navigationOrigin = null; place(true); };
    group.append(indicator);
    const origin = navigationOrigin;
    navigationOrigin = null;
    const selectedLink = group.querySelector<HTMLAnchorElement>('a.filter-chip.active');
    place(!!(origin && selectedLink?.href === origin.href && performance.now() - origin.at < 5000), origin?.rect);
    // Direct filter listeners have already updated content/ARIA before this bubbles.
    const resize = typeof ResizeObserver === 'function' ? new ResizeObserver(refresh) : null;
    resize?.observe(group);
    listen(scope, [[group, 'click', click], [group, 'article-browser:update', externalUpdate],
      [document, 'visibilitychange', refresh], [media, 'change', refresh]]);
    scope.cleanup(() => {
      reset();
      resize?.disconnect();
      indicator.remove();
    });
  });
}

/** Native timelines when available; otherwise render only visible scroll input. */
function initCoverScroll(body: HTMLElement, scope: Scope): void {
  if (CSS.supports('animation-timeline: view()')) return;
  const section = body.querySelector<HTMLElement>('.feature-section');
  const parts = Array.from(section?.querySelectorAll<HTMLElement>('.art-grid, .art-orbit') || []);
  if (!section || !parts.length || !('IntersectionObserver' in window)) return;
  const media = window.matchMedia('(prefers-reduced-motion: reduce)');
  let visible = false, frame = 0;
  const clear = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    parts.forEach(part => part.style.removeProperty('translate'));
  };
  const paint = () => {
    frame = 0;
    if (!scope.current() || media.matches || document.hidden || !visible) { clear(); return; }
    const rect = section.getBoundingClientRect();
    const progress = Math.max(0, Math.min(1, (window.innerHeight - rect.top) / (window.innerHeight + rect.height))) * 2 - 1;
    parts.forEach((part, index) => {
      const distance = progress * (index === 0 ? 3 : index === 1 ? 7 : -7);
      part.style.translate = `${index ? distance : 0}% ${index ? -distance : distance}%`;
    });
  };
  const schedule = () => {
    if (media.matches || document.hidden || !scope.current()) { clear(); return; }
    if (visible && !frame) frame = requestAnimationFrame(paint);
  };
  const observer = new IntersectionObserver(entries => {
    visible = entries.some(entry => entry.isIntersecting);
    if (visible) schedule(); else clear();
  });
  observer.observe(section);
  listen(scope, [[window, 'scroll', schedule], [window, 'resize', schedule],
    [document, 'visibilitychange', schedule], [media, 'change', schedule]]);
  scope.cleanup(() => {
    clear();
    observer.disconnect();
  });
}
