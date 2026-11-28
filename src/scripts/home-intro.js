/* Replay on each full homepage load, before body paint. Soft entries stay static. */
(function () {
  var root = document.documentElement;
  root.removeAttribute('data-home-intro');
  if (document.readyState !== 'loading' || document.body) return;
  var media;
  try {
    media = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (media.matches || document.hidden) return;
  } catch (_) { return; }
  root.setAttribute('data-home-intro', 'enter');
  function clear() {
    root.removeAttribute('data-home-intro');
    document.removeEventListener('astro:before-swap', clear);
    document.removeEventListener('visibilitychange', visibility);
    window.removeEventListener('pagehide', clear);
    if (media.removeEventListener) media.removeEventListener('change', preference);
  }
  function visibility() { if (document.hidden) clear(); }
  function preference() { if (media.matches) clear(); }
  document.addEventListener('astro:before-swap', clear);
  document.addEventListener('visibilitychange', visibility);
  window.addEventListener('pagehide', clear);
  if (media.addEventListener) media.addEventListener('change', preference);
})();
