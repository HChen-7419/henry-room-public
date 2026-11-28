import type { createPageScope } from './page-lifecycle';
type PageScope = ReturnType<typeof createPageScope>;
type SurfaceKind = 'panel' | 'change';
type SurfacePlayer = (element: HTMLElement, opening: boolean, delay: number, kind: SurfaceKind) => void;
const surfacePlayers = new WeakMap<HTMLElement, SurfacePlayer>();

/** A panel can animate only while its owning page is alive. Closing is immediate. */
export function animateEditorialSurface(element: HTMLElement | null, opening = true, delay = 0, kind: SurfaceKind = 'panel'): void {
  if (element) surfacePlayers.get(element.ownerDocument.body)?.(element, opening, delay, kind);
}

/** Finite, compositor-only motion. Never gate readable content on an observer. */
export function initEditorialMotion(body: HTMLElement, scope: PageScope): void {
  body.querySelectorAll('.reveal').forEach(el => el.classList.add('visible'));
  const media = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (media.matches || typeof body.animate !== 'function' || !('IntersectionObserver' in window)) return;
  import('./cover-depth').then(m => { if (scope.current()) m.initReadingFeedback(body, scope); }).catch(() => {});
  const selectors = [
    '.section-head', '.ed-card', '.collection-card', '.now-panel',
    '.archive-hero', '.collection-hero', '.reading-hero',
    '.friends-hero', '.post-hero-copy', '.profile-rail', '.now-page-head',
    '.footer-brand-block', '.footer-links',
  ].join(',');
  const candidates = Array.from(body.querySelectorAll<HTMLElement>(selectors)).slice(0, 96)
    .filter(el => !el.closest('[hidden], [inert]'));
  const targets = candidates.filter(el => !candidates.some(parent => parent !== el && parent.contains(el))).slice(0, 64);
  const running = new Map<HTMLElement, Animation>();
  // Anything already on screen has been painted: never pull it back to an entry pose.
  const pending = new Set(targets.filter(el => el.getBoundingClientRect().top >= window.innerHeight));
  let stopped = false;
  const play = (element: HTMLElement, frames: Keyframe[], duration: number, delay = 0) => {
    running.get(element)?.cancel();
    if (stopped || !scope.current() || media.matches || document.hidden || running.size >= 8) return;
    let animation: Animation;
    try {
      animation = element.animate(frames, {
        duration, delay: Math.max(0, Math.min(delay, 260)),
        easing: 'cubic-bezier(.22,1,.36,1)', iterations: 1, fill: 'backwards',
      });
    } catch { return; } // Older animation engines keep the static UI usable.
    running.set(element, animation);
    const release = () => { if (running.get(element) === animation) running.delete(element); };
    animation.addEventListener('finish', release, { once: true });
    animation.addEventListener('cancel', release, { once: true });
  };
  const surface: SurfacePlayer = (element, opening, delay, kind) => {
    running.get(element)?.cancel();
    if (!opening) return;
    const quiet = kind === 'change' || !!element.closest('[role="menu"]');
    play(element, quiet ? [{ opacity: .45 }, { opacity: 1 }] : [
      { opacity: .3, transform: 'translateY(16px) scale(.98)' },
      { opacity: 1, transform: 'none' },
    ], quiet ? 180 : 300, delay);
  };
  surfacePlayers.set(body, surface);
  const stop = () => {
    stopped = true;
    observer.disconnect();
    pending.clear();
    running.forEach(animation => animation.cancel());
    running.clear();
  };
  const observer = new IntersectionObserver(entries => {
    if (stopped || !scope.current()) return;
    let order = 0;
    for (const entry of entries) {
      const element = entry.target as HTMLElement;
      if (!entry.isIntersecting || !pending.delete(element)) continue;
      observer.unobserve(element);
      const row = element.matches?.('.ed-card, .collection-card');
      const panel = element.matches?.('.now-panel');
      const closing = element.matches?.('.footer-brand-block, .footer-links');
      play(element, [
        { opacity: row ? .25 : .4, transform: closing ? 'translateX(-18px)' : panel ? 'scale(.97)' : `translateY(${row ? 24 : 16}px)` },
        { opacity: 1, transform: 'none' },
      ], closing ? 850 : row ? 650 : 500, Math.min(order++ * 70, 210));
    }
    if (!pending.size) observer.disconnect();
  }, { threshold: .08, rootMargin: '0px' });
  const onVisibility = () => { if (document.hidden) running.forEach(animation => animation.finish()); };
  const onPreference = () => { if (media.matches) stop(); };
  const onToggle = (event: Event) => {
    const details = event.target as HTMLDetailsElement;
    if (!details.matches?.('.article-inline-toc, .commit-archive')) return;
    const panel = details.querySelector<HTMLElement>('.article-toc-viewport, .commit-archive-body');
    if (panel) surface(panel, details.open, 0, 'change');
  };
  pending.forEach(el => observer.observe(el));
  if (!pending.size) observer.disconnect();
  document.addEventListener('visibilitychange', onVisibility);
  media.addEventListener?.('change', onPreference);
  body.addEventListener('toggle', onToggle, { capture: true });
  scope.cleanup(() => {
    stop();
    surfacePlayers.delete(body);
    document.removeEventListener('visibilitychange', onVisibility);
    media.removeEventListener?.('change', onPreference);
    body.removeEventListener('toggle', onToggle, { capture: true });
  });
}
