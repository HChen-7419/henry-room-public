// Henry's Room — site-wide client interactions
import { loadForPage, createPageScope } from './features/page-lifecycle';
import { initSearch } from './features/search-entry';
import { ui } from '../i18n/client';
import { initArticleMedia } from './features/article-media';
import { initEditorialMotion, animateEditorialSurface } from './features/editorial-motion';
import { initNavDropdowns, closeAllNavDropdowns } from './features/nav-dropdowns';
let windowBound = false;
let navLastY = 0;
let navAccum = 0;
let navDirection = 0;
let navFrame = 0;
const initializedBodies = new WeakSet<HTMLElement>();
try { if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; } catch (e) {}
function jumpTopIfNoHash() { if (!window.location.hash) window.scrollTo(0, 0); }
if (document.readyState === 'loading') window.addEventListener('DOMContentLoaded', jumpTopIfNoHash);
else jumpTopIfNoHash();

function resetNavScrollState(): void {
  navLastY = window.scrollY;
  navAccum = 0;
  navDirection = 0;
  document.querySelector('.nav')?.classList.remove('hidden');
}

function bindWindow(): void {
  if (windowBound) return;
  windowBound = true;
  // One rAF-throttled scroll handler with a small movement threshold.
  // This prevents the nav from flickering on trackpad micro-scrolls and
  // avoids stale scroll state after Astro page transitions.
  const updateScrollUI = () => {
    navFrame = 0;
    const h = document.documentElement;
    const y = Math.max(0, window.scrollY);
    const delta = y - navLastY;
    const navEl = document.querySelector('.nav');

    if (navEl) {
      if (y <= 72 || navEl.contains(document.activeElement) || navEl.querySelector('[data-nav-dropdown].open')) {
        navEl.classList.remove('hidden');
        navAccum = 0;
        navDirection = 0;
      } else if (Math.abs(delta) >= 1) {
        const direction = delta > 0 ? 1 : -1;
        if (direction !== navDirection) {
          navDirection = direction;
          navAccum = 0;
        }
        navAccum += Math.abs(delta);
        if (direction === 1 && navAccum >= 14 && y > 150) { navEl.classList.add('hidden'); closeAllNavDropdowns(); }
        else if (direction === -1 && navAccum >= 8) navEl.classList.remove('hidden');
      }
      navEl.classList.toggle('scrolled', y > 6);
    }

    navLastY = y;
    const max = h.scrollHeight - h.clientHeight;
    const progress = document.querySelector<HTMLElement>('.progress');
    if (progress) progress.style.width = (max > 0 ? (h.scrollTop / max) * 100 : 0) + '%';
    const toTop = document.getElementById('to-top');
    if (toTop) toTop.classList.toggle('show', y > 600);
    const ring = document.getElementById('read-ring');
    if (ring) {
      ring.classList.toggle('show', y > 260);
      const fg = ring.querySelector('.ring-fg');
      if (fg) fg.setAttribute('style', 'stroke-dashoffset:' + (100.5 * (1 - (max > 0 ? h.scrollTop / max : 0))) + ';');
    }
  };

  window.addEventListener('scroll', () => {
    if (!navFrame) navFrame = requestAnimationFrame(updateScrollUI);
  }, { passive: true });
  document.addEventListener('click', (e) => {
    const t = (e.target as HTMLElement).closest?.('#to-top');
    if (!t) return;
    e.preventDefault();
    const doc = document.documentElement;
    const body = document.body;
    const start = doc.scrollTop;
    if (start === 0) return;
    const t0 = performance.now();
    const dur = 500;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { window.scrollTo(0, 0); return; }
    const tick = (now: number) => {
      if (document.body !== body) return;
      const k = Math.min(1, (now - t0) / dur);
      const ease = 1 - Math.pow(1 - k, 3);
      doc.scrollTop = Math.round(start * (1 - ease));
      if (k < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  document.addEventListener('click', (e) => {
    const t = (e.target as HTMLElement).closest?.('.year-toggle');
    if (!t) return;
    const body = t.parentElement?.querySelector('.year-body') as HTMLElement | null;
    if (!body) return;
    const closed = !body.hidden;
    body.hidden = closed;
    t.classList.toggle('closed', closed);
    t.setAttribute('aria-expanded', String(!closed));
    if (!closed) animateEditorialSurface(body, true, 0, 'change');
  });

}

function currentTheme(): string {
  const el = document.documentElement;
  const attr = el.getAttribute('data-theme');
  if (attr === 'dark' || attr === 'light') return attr;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function applyTheme(t: string, target: Document = document): void {
  target.documentElement.setAttribute('data-theme', t);
  target.documentElement.style.colorScheme = t;
  const btn = target.getElementById('theme-btn');
  if (btn) btn.setAttribute('aria-label', ui(t === 'dark' ? '切换到浅色模式' : '切换到深色模式', target));
}

function preservePageTheme(event: Event): void {
  const next = (event as Event & { newDocument?: Document }).newDocument;
  if (!next) return;
  // Astro replaces root attributes: prepare the incoming document before its first paint.
  applyTheme(currentTheme(), next);
  next.documentElement.classList.add('js');
}

function init(): void {
  bindWindow();
  if (initializedBodies.has(document.body)) return;
  initializedBodies.add(document.body);
  const pageScope = createPageScope(document.body);
  resetNavScrollState();
  // The early bootstrap or pre-swap handoff already owns the chosen theme,
  // including an in-memory choice when browser storage is unavailable.
  applyTheme(currentTheme());

  /* theme toggle */
  const themeBtn = document.getElementById('theme-btn');
  if (themeBtn && !themeBtn.dataset.bound) {
    themeBtn.dataset.bound = '1';
    themeBtn.addEventListener('click', () => {
      const next = currentTheme() === 'dark' ? 'light' : 'dark';
      applyTheme(next);
      try { localStorage.setItem('theme', next); } catch { /* ignore */ }
    });
  }

  initArticleMedia(document.body, pageScope);

  /* One-shot editorial motion; content stays visible without JavaScript. */
  initEditorialMotion(document.body, pageScope);

  if (document.querySelector('[data-article-toc]')) {
    const body = document.body, scope = pageScope;
    void loadForPage(body, () => import('./features/article-toc'), feature => feature.initArticleToc(body, scope));
  }

  /* code copy */
  document.querySelectorAll('.prose pre').forEach((pre) => {
    if (pre.querySelector('.copy-btn')) return;
    const codeEl = pre.querySelector('code');
    if (codeEl && !pre.querySelector('.code-lang')) {
      const m = (codeEl.className + ' ' + pre.className).match(/language-([\w-]+)/);
      if (m) {
        const lang = document.createElement('span');
        lang.className = 'code-lang';
        lang.textContent = m[1];
        pre.appendChild(lang);
      }
    }
    const btn = document.createElement('button');
    btn.className = 'copy-btn';
    btn.textContent = ui('复制');
    btn.addEventListener('click', () => {
      const code = pre.querySelector('code');
      if (!code) return;
      const text = code.innerText;
      Promise.resolve(navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject())
        .then(() => { btn.textContent = ui('已复制'); btn.dataset.result = 'success'; setTimeout(() => { btn.textContent = ui('复制'); delete btn.dataset.result; }, 1600); })
        .catch(() => { /* ignore */ });
    });
    pre.appendChild(btn);
  });

  document.querySelectorAll<HTMLButtonElement>('[data-share="copy"]').forEach((b) => {
    if (b.dataset.bound) return;
    b.dataset.bound = '1';
    const label = b.textContent;
    b.addEventListener('click', () => {
      Promise.resolve(navigator.clipboard ? navigator.clipboard.writeText(window.location.href) : Promise.reject())
        .then(() => { b.textContent = ui('已复制'); })
        .catch(() => { b.textContent = document.documentElement.lang === 'en' ? 'Copy failed' : '复制失败'; })
        .finally(() => { setTimeout(() => { b.textContent = label; }, 1500); });
    });
  });

  /* category filter */
  const chips = document.querySelectorAll<HTMLButtonElement>('.filter-chip');
  const cardGrid = document.getElementById('cards');
  if (chips.length && cardGrid) {
    let filterTransition: ViewTransition | null = null;
    pageScope.cleanup(() => { filterTransition?.skipTransition(); document.documentElement.removeAttribute('data-category-transition'); });
    chips.forEach((chip) => {
      if (chip.dataset.bound) return;
      chip.dataset.bound = '1';
      chip.addEventListener('click', () => {
        chips.forEach((c) => { c.classList.remove('active'); c.setAttribute('aria-pressed', 'false'); });
        chip.classList.add('active');
        chip.setAttribute('aria-pressed', 'true');
        const cat = chip.dataset.filter || '全部';
        const apply = () => {
        if (!pageScope.current()) return;
        let shown = 0;
        cardGrid.querySelectorAll<HTMLElement>('[data-category]').forEach((card) => {
          const visible = cat === '全部' || card.dataset.category === cat;
          card.style.display = visible ? '' : 'none';
          if (visible) shown++;
        });
        const status = document.getElementById('writing-filter-status');
        if (status) status.textContent = chip.textContent + ui('，显示 ') + shown + ui(' 篇文章');
        animateEditorialSurface(cardGrid, true, 0, 'change');
        };
        if (!document.startViewTransition || document.hidden || window.matchMedia('(prefers-reduced-motion: reduce)').matches) apply();
        else {
          filterTransition?.skipTransition();
          document.documentElement.setAttribute('data-category-transition', '1');
          const current = document.startViewTransition(apply);
          filterTransition = current;
          current.finished.catch(() => {}).finally(() => {
            if (filterTransition === current) { filterTransition = null; document.documentElement.removeAttribute('data-category-transition'); }
          });
        }
      });
    });
  }

  initSearch();
  initPageFeatures();
}

function initPageFeatures(): void {
  const body = document.body;
  if (document.querySelector('#reading-tabs, [data-bookmark]')) {
    void loadForPage(body, () => import('./features/reading'), (feature) => feature.initReading(), () => {
      const state = document.getElementById('reading-load-state');
      if (state) state.textContent = ui('本地阅读记录暂时无法加载，请刷新重试；现有记录未被删除。');
    });
  }
  if (document.querySelector('.article-browser')) {
    void loadForPage(body, () => import('./features/article-browser'), (feature) => feature.initArticleBrowserNavigation());
  }
}


/* count-up stats */
function countUp(): void {
  const elements = [...document.querySelectorAll<HTMLElement>('[data-count]:not([data-count-bound])')];
  if (!elements.length) return;
  const scope = createPageScope(document.body);
  elements.forEach((el) => {
    const target = parseInt(el.getAttribute('data-count') || '0', 10);
    if (Number.isNaN(target) || el.getAttribute('data-counted') || el.getAttribute('data-count-bound')) return;
    el.setAttribute('data-count-bound', '1');
    let frame = 0;
    scope.cleanup(() => cancelAnimationFrame(frame));
    const animate = () => {
      if (!scope.current() || el.hasAttribute('data-counted')) return;
      el.setAttribute('data-counted', '1');
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = target.toLocaleString(); return; }
      const t0 = performance.now(); const dur = 1500;
      const tick = (now: number) => {
        if (!scope.current()) return;
        const k = Math.min(1, (now - t0) / dur);
        el.textContent = Math.round(target * (1 - Math.pow(1 - k, 3))).toLocaleString();
        if (k < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    };
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver((es) => {
        es.forEach((e) => { if (e.isIntersecting) { animate(); io.unobserve(e.target); } });
      }, { threshold: 0.4 });
      io.observe(el);
      scope.cleanup(() => io.disconnect());
    } else { animate(); }
  });
}
function safe(fn: () => void) { try { fn(); } catch (e) { /* keep page alive */ } }
document.addEventListener('astro:before-swap', preservePageTheme);
safe(init);
safe(initNavDropdowns);
safe(countUp);
document.addEventListener('astro:page-load', init);
document.addEventListener('astro:page-load', initNavDropdowns);
document.addEventListener('astro:page-load', countUp);

