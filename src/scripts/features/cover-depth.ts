import type { createPageScope } from './page-lifecycle';
type Scope = ReturnType<typeof createPageScope>;
type Binding = [EventTarget, string, EventListener];
function listen(scope: Scope, bindings: Binding[]): void {
  bindings.forEach(([target, type, handler]) => target.addEventListener?.(type, handler, { passive: true }));
  scope.cleanup(() => bindings.forEach(([target, type, handler]) => target.removeEventListener?.(type, handler)));
}

/** One input-scheduled renderer per effect, with no idle loop or moving origin. */
function initPointerFollow(body: HTMLElement, scope: Scope, magnetic: boolean): void {
  const media = window.matchMedia('(prefers-reduced-motion: reduce)');
  const pointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  if (!scope.current() || media.matches || !pointer.matches) return;
  const properties = magnetic ? ['--magnet-x','--magnet-y'] : ['--depth-yaw','--depth-pitch'];
  const className = magnetic ? 'magnet-active' : 'cover-depth';
  let active: HTMLElement | null = null, anchor: HTMLElement | null = null, origin: DOMRect | null = null;
  let frame = 0, x = 0, y = 0;
  const reset = () => {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    active?.classList.remove(className);
    properties.forEach(name => active?.style.removeProperty(name));
    active = anchor = null;
    origin = null;
  };
  const allowed = () => scope.current() && !media.matches && pointer.matches && !document.hidden;
  const disabled = (target: HTMLElement) => magnetic && target.matches(':disabled,[aria-disabled="true"]');
  const paint = () => {
    frame = 0;
    if (!active || !allowed() || disabled(active)) { reset(); return; }
    const rect = origin || (anchor || active).getBoundingClientRect();
    if (!rect.width || !rect.height) { reset(); return; }
    const dx = x - rect.left - rect.width / 2, dy = y - rect.top - rect.height / 2;
    const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value));
    active.style.setProperty(properties[0], magnetic ? `${clamp(dx * .22, 7)}px` : `${clamp(dx / rect.width * 2, 1) * 9}deg`);
    active.style.setProperty(properties[1], magnetic ? `${clamp(dy * .22, 5)}px` : `${-clamp(dy / rect.height * 2, 1) * 7}deg`);
  };
  const move = (event: Event) => {
    const e = event as PointerEvent;
    if (e.pointerType === 'touch' || !allowed()) { reset(); return; }
    const target = e.target as Element;
    const row = target?.closest?.<HTMLElement>('.ed-card, .feature-story');
    const element = magnetic
      ? target?.closest?.<HTMLElement>('.nav .brand,.btn,.footer-links a,.footer-brand,.home-intro-links a,.tags-page .tag-cloud a')
      : target?.closest?.<HTMLElement>('.art-cover') || row?.querySelector<HTMLElement>('.art-cover') || target?.closest?.<HTMLElement>('.friend-card');
    if (!element || !body.contains(element) || disabled(element)) { reset(); return; }
    if (active !== element) {
      reset(); active = element; anchor = magnetic ? element : row || element;
      origin = anchor.getBoundingClientRect();
      active.classList.add(className);
    }
    x = e.clientX; y = e.clientY;
    if (!frame) frame = requestAnimationFrame(paint);
  };
  const leave = (event: Event) => {
    const next = (event as PointerEvent).relatedTarget;
    if (active && !(next instanceof Node && (anchor || active).contains(next))) reset();
  };
  listen(scope, [[body,'pointermove',move],[body,'pointerout',leave],[body,'pointerdown',reset],[body,'focusin',reset],
    [window,'scroll',reset],[window,'resize',reset],[window,'blur',reset],[document,'visibilitychange',reset],
    [media,'change',reset],[pointer,'change',reset]]);
  scope.cleanup(reset);
}
export function initCoverDepth(body: HTMLElement, scope: Scope): void { initPointerFollow(body, scope, false); }
export function initControlMagnet(body: HTMLElement, scope: Scope): void { initPointerFollow(body, scope, true); }

/** Each page loads only the feedback it actually owns. */
export function initReadingFeedback(body: HTMLElement, scope: Scope): void {
  if (!scope.current() || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  initCoverDepth(body, scope);
  initControlMagnet(body, scope);
  if (body.querySelector('.home-page, .article-browser')) {
    import('./home-reading-feedback').then(m => { if (scope.current()) body.querySelector('.home-page') ? m.initHomeReadingFeedback(body, scope) : m.initCategoryFeedback(body, scope, '.article-browser-categories'); }).catch(() => {});
  }
}

