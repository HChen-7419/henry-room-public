import type { createPageScope } from './page-lifecycle';

/** Page-owned media only: no polling, external requests, or mutation observer. */
export function initArticleMedia(body: HTMLElement, scope: ReturnType<typeof createPageScope>): void {
  const document = body.ownerDocument;
  const win = document.defaultView!;
  const options = { signal: scope.signal };
  const prepared = new WeakSet<HTMLImageElement>();
  const embeds = new Set<HTMLMediaElement | HTMLIFrameElement>();
  const releaseEmbeds = (removeSources = false) => {
    for (const media of embeds) {
      if (media.tagName === 'IFRAME') {
        if (removeSources) { media.removeAttribute('srcdoc'); media.removeAttribute('src'); }
      } else {
        const native = media as HTMLMediaElement;
        try { native.pause(); } catch { /* Detached media may already be disposed. */ }
        if (removeSources) {
          native.removeAttribute('src');
          native.querySelectorAll('source').forEach(source => source.removeAttribute('src'));
          try { native.load(); } catch { /* Release is best effort, never fetch a new source. */ }
        }
      }
    }
    if (removeSources) embeds.clear();
  };
  const box = body.querySelector<HTMLElement>('#lightbox');
  let opener: HTMLImageElement | null = null;
  let overflow: string | null = null;

  const prepare = () => {
    body.querySelectorAll<HTMLMediaElement | HTMLIFrameElement>('.prose iframe, .prose video, .prose audio').forEach(media => {
      if (embeds.has(media)) return;
      embeds.add(media);
      if (media.tagName === 'IFRAME') {
        if (!media.hasAttribute('loading')) media.setAttribute('loading', 'lazy');
      } else if (!media.hasAttribute('preload') && !media.hasAttribute('autoplay')) {
        media.setAttribute('preload', 'none');
      }
      const width = Number(media.getAttribute('width')), height = Number(media.getAttribute('height'));
      if (width > 0 && height > 0 && !media.style.aspectRatio) media.style.aspectRatio = width + ' / ' + height;
    });
    body.querySelectorAll<HTMLImageElement>('.prose img, .masonry img').forEach(image => {
      if (prepared.has(image)) return;
      prepared.add(image);
      if (!image.hasAttribute('loading')) image.loading = 'lazy';
      if (!image.hasAttribute('decoding')) image.decoding = 'async';
      const finish = () => image.classList.add('loaded');
      if (image.complete) finish();
      else {
        image.addEventListener('load', finish, { once: true, ...options });
        image.addEventListener('error', finish, { once: true, ...options });
      }
      image.setAttribute('data-lightbox', '1');
      // Author-linked images retain their original navigation and keyboard behavior.
      if (!image.closest('a, button')) {
        if (!image.hasAttribute('tabindex')) image.tabIndex = 0;
        if (!image.hasAttribute('role')) image.setAttribute('role', 'button');
        if (!image.hasAttribute('aria-label')) image.setAttribute('aria-label', '查看大图' + (image.alt ? '：' + image.alt.slice(0, 100) : ''));
      }
    });
  };
  const close = (restoreFocus = true) => {
    const previous = opener;
    opener = null;
    if (box) {
      box.classList.remove('open');
      box.setAttribute('aria-hidden', 'true');
      const image = box.querySelector('img');
      if (image) { image.removeAttribute('src'); image.alt = ''; }
      const caption = box.querySelector('.lb-caption');
      if (caption) caption.textContent = '';
    }
    if (overflow !== null) { body.style.overflow = overflow; overflow = null; }
    if (restoreFocus && previous?.isConnected) previous.focus({ preventScroll: true });
  };
  const show = (image: HTMLImageElement) => {
    if (!box || !scope.current() || image.closest('a, button')) return;
    const large = box.querySelector('img');
    if (!large || !image.src) return;
    opener = image;
    large.src = image.currentSrc || image.src;
    large.alt = image.alt || '';
    const caption = box.querySelector('.lb-caption');
    if (caption) caption.textContent = image.alt || '';
    if (overflow === null) overflow = body.style.overflow;
    body.style.overflow = 'hidden';
    box.setAttribute('aria-hidden', 'false');
    box.classList.add('open');
    box.querySelector<HTMLButtonElement>('.lb-close')?.focus({ preventScroll: true });
  };
  body.addEventListener('click', event => {
    const target = event.target as Element | null;
    if (!target?.closest) return;
    if (box && (target === box || target.closest('#lightbox .lb-close'))) { close(); return; }
    const image = target.closest<HTMLImageElement>('.prose img, .masonry img');
    if (image && !image.closest('a, button')) { event.preventDefault(); show(image); }
  }, options);
  document.addEventListener('keydown', event => {
    if (box?.classList.contains('open')) {
      if (event.key === 'Escape') { event.preventDefault(); close(); }
      else if (event.key === 'Tab') {
        event.preventDefault();
        box.querySelector<HTMLButtonElement>('.lb-close')?.focus({ preventScroll: true });
      }
      return;
    }
    const target = event.target as HTMLImageElement | null;
    if ((event.key === 'Enter' || event.key === ' ') && target?.matches?.('.prose img, .masonry img') && !target.closest('a, button')) {
      event.preventDefault(); show(target);
    }
  }, options);
  win.addEventListener('pagehide', () => { close(false); releaseEmbeds(); }, options);
  scope.cleanup(() => { close(false); releaseEmbeds(true); });
  prepare();
}
