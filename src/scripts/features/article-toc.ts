/** Read position owns the outline. Only its inner viewport scrolls to reveal a section. */
export function initArticleToc(root: HTMLElement, scope: { cleanup: (fn: () => void) => void }): void {
  const doc = root.ownerDocument;
  const view = doc.defaultView;
  if (!view) return;
  const groups = new Map<string, HTMLAnchorElement[]>();
  const headings: HTMLElement[] = [];
  for (const link of root.querySelectorAll<HTMLAnchorElement>('[data-article-toc] a[href^="#"]')) {
    let id = '';
    try { id = decodeURIComponent((link.getAttribute('href') || '').slice(1)); } catch { continue; }
    const heading = id && doc.getElementById(id);
    if (!heading || !root.contains(heading) || !/^H[23]$/.test(heading.tagName)) continue;
    if (!groups.has(id)) { groups.set(id, []); headings.push(heading); }
    groups.get(id)!.push(link);
  }
  if (!headings.length) return;
  const reduced = view.matchMedia('(prefers-reduced-motion: reduce)');
  const viewports = new Set<HTMLElement>();
  for (const links of groups.values()) for (const link of links) {
    const viewport = link.closest<HTMLElement>('.article-toc-viewport');
    if (viewport) viewports.add(viewport);
  }
  let destination = '', destinationLastY = Number.NaN, destinationFrames = 0;
  let flash: Animation | null = null;
  let current = '';
  let frame = 0, readPending = false, followPending = false, disposed = false;
  const browsingUntil = new WeakMap<HTMLElement, number>();
  const unbind: (() => void)[] = [];
  const listen = (target: EventTarget, type: string, handler: EventListener) => {
    target.addEventListener(type, handler, { passive: true });
    unbind.push(() => target.removeEventListener(type, handler));
  };
  const position = (follow: boolean) => {
    for (const link of groups.get(current) || []) {
      const viewport = link.closest<HTMLElement>('.article-toc-viewport');
      if (!viewport || !viewport.clientHeight || !viewport.getClientRects().length) continue;
      const bounds = viewport.getBoundingClientRect(), row = link.getBoundingClientRect();
      if (bounds.bottom <= 0 || bounds.top >= view.innerHeight) continue;
      const indicator = viewport.querySelector<HTMLElement>('.article-toc-indicator');
      if (indicator) {
        const y = row.top - bounds.top + viewport.scrollTop - viewport.clientTop;
        indicator.style.height = `${row.height}px`;
        indicator.style.transform = `translateY(${y}px)`;
        if (!viewport.classList.contains('toc-ready')) {
          indicator.getBoundingClientRect();
          viewport.classList.add('toc-ready');
        }
      }
      const inset = Math.min(24, viewport.clientHeight / 6);
      if (!follow || (browsingUntil.get(viewport) || 0) > view.performance.now() ||
          (row.top >= bounds.top + inset && row.bottom <= bounds.bottom - inset)) continue;
      const top = viewport.scrollTop + (row.top + row.bottom - bounds.top - bounds.bottom) / 2;
      const target = Math.max(0, Math.min(top, viewport.scrollHeight - viewport.clientHeight));
      if (Math.abs(target - viewport.scrollTop) < 1) continue;
      viewport.scrollTo({
        top: target,
        behavior: reduced.matches ? 'auto' : 'smooth',
      });
    }
  };
  const activate = (id: string) => {
    if (id === current || !groups.has(id)) return false;
    current = id;
    for (const [slug, links] of groups) for (const link of links) {
      const active = slug === id;
      link.classList.toggle('active', active);
      if (active) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
    return true;
  };
  const queue = (read = false, follow = false) => {
    if (disposed || doc.hidden) return;
    readPending ||= read;
    followPending ||= follow;
    if (frame) return;
    frame = view.requestAnimationFrame(() => {
      frame = 0;
      if (disposed || doc.hidden) return;
      if (readPending) {
        // Heading positions are ordered. Binary search also handles End/PageDown jumps
        // that can cross an IntersectionObserver's entire observation band.
        let low = 0, high = headings.length - 1, index = 0;
        const line = Math.min(180, view.innerHeight / 4);
        while (low <= high) {
          const middle = (low + high) >>> 1;
          if (headings[middle].getBoundingClientRect().top <= line) { index = middle; low = middle + 1; }
          else high = middle - 1;
        }
        followPending = activate(headings[index].id) || followPending;
      }
      readPending = false;
      if (destination) {
        const heading = headings.find(item => item.id === destination);
        if (heading) {
          const htmlStyle = typeof view.getComputedStyle === 'function' ? view.getComputedStyle(doc.documentElement) : null;
          const headingStyle = typeof view.getComputedStyle === 'function' ? view.getComputedStyle(heading) : null;
          const landingTop = (parseFloat(htmlStyle?.scrollPaddingTop || '0') || 0) +
            (parseFloat(headingStyle?.scrollMarginTop || '0') || 0);
          const rawTarget = view.scrollY + heading.getBoundingClientRect().top - landingTop;
          const scroller = doc.scrollingElement || doc.documentElement;
          const maxScroll = scroller ? Math.max(0, scroller.scrollHeight - view.innerHeight) : 0;
          const targetY = maxScroll ? Math.max(0, Math.min(rawTarget, maxScroll)) : Math.max(0, rawTarget);
          const atDestination = Math.abs(view.scrollY - targetY) < 1;
          const settled = Number.isFinite(destinationLastY) && Math.abs(view.scrollY - destinationLastY) < .5;
          destinationLastY = view.scrollY;
          destinationFrames++;
          if (atDestination && settled) {
            destination = ''; destinationLastY = Number.NaN; destinationFrames = 0; flash?.cancel();
            if (!reduced.matches && typeof heading.animate === 'function') {
              const tint = 'color-mix(in srgb, var(--accent) 14%, transparent)';
              flash = heading.animate([
                { backgroundColor: 'transparent', offset: 0 },
                { backgroundColor: tint, offset: .167 },
                { backgroundColor: 'transparent', offset: .334 },
                { backgroundColor: tint, offset: .5 },
                { backgroundColor: 'transparent', offset: .667 },
                { backgroundColor: tint, offset: .834 },
                { backgroundColor: 'transparent', offset: 1 },
              ], { duration: 3000, iterations: 1, easing: 'ease-in-out' });
            }
          } else if (destinationFrames < 360) {
            queue(true);
          } else {
            destination = ''; destinationLastY = Number.NaN; destinationFrames = 0;
          }
        }
      }
      position(followPending);
      followPending = false;
    });
  };
  const fromHash = () => {
    try {
      if (activate(decodeURIComponent(view.location.hash.slice(1)))) queue(false, true);
    } catch { /* Ignore malformed fragments. */ }
  };
  activate(headings[0].id);
  fromHash();
  listen(view, 'hashchange', fromHash);
  for (const [id, links] of groups) for (const link of links) {
    listen(link, 'click', ((event: MouseEvent) => {
      if (!event.button && !event.metaKey && !event.ctrlKey && !event.altKey && !event.shiftKey) {
        destination = id; destinationLastY = Number.NaN; destinationFrames = 0; flash?.cancel();
        activate(id);
        queue(false, true);
      }
    }) as EventListener);
  }
  for (const viewport of viewports) {
    const browse = () => { browsingUntil.set(viewport, view.performance.now() + 1200); };
    for (const type of ['wheel', 'touchstart', 'pointerdown', 'focusin']) listen(viewport, type, browse);
    listen(viewport, 'scroll', () => queue());
  }
  for (const details of root.querySelectorAll<HTMLDetailsElement>('.article-inline-toc')) {
    listen(details, 'toggle', () => { if (details.open) queue(false, true); });
  }
  listen(view, 'scroll', () => queue(true));
  listen(view, 'resize', () => queue(true, true));
  listen(reduced, 'change', () => {
    if (reduced.matches) viewports.forEach(viewport => viewport.scrollTo({ top: viewport.scrollTop, behavior: 'auto' }));
    queue(false, true);
  });
  listen(doc, 'visibilitychange', () => {
    if (doc.hidden) { view.cancelAnimationFrame(frame); frame = 0; }
    else queue(true, true);
  });
  const resize = view.ResizeObserver ? new view.ResizeObserver(() => queue(false, true)) : undefined;
  viewports.forEach(viewport => resize?.observe(viewport));
  queue(!view.location.hash, true);
  scope.cleanup(() => {
    disposed = true; flash?.cancel(); destination = ''; destinationLastY = Number.NaN; destinationFrames = 0;
    view.cancelAnimationFrame(frame);
    resize?.disconnect();
    unbind.forEach(fn => fn());
    viewports.forEach(viewport => {
      viewport.classList.remove('toc-ready');
      const indicator = viewport.querySelector<HTMLElement>('.article-toc-indicator');
      indicator?.style.removeProperty('transform');
      indicator?.style.removeProperty('height');
    });
  });
}
