/** Do not initialize an old page after an asynchronous module load. */
export async function loadForPage<T>(
  body: HTMLElement,
  load: () => Promise<T>,
  initialize: (feature: T) => void,
  onError: (error: unknown) => void = () => {},
): Promise<void> {
  const current = () => body.isConnected && body.ownerDocument.body === body;
  try {
    const feature = await load();
    if (current()) initialize(feature);
  } catch (error) {
    if (current()) onError(error);
  }
}

/** Release page-owned requests, observers and listeners before an Astro swap. */
export function createPageScope(body: HTMLElement) {
  const controller = new AbortController();
  const document = body.ownerDocument;
  const window = document.defaultView;
  const cleanups = new Set<() => void>();
  const dispose = () => {
    if (controller.signal.aborted) return;
    controller.abort();
    document.removeEventListener('astro:before-swap', dispose);
    window?.removeEventListener('pagehide', pagehide);
    for (const cleanup of cleanups) {
      try { cleanup(); } catch { /* One failed cleanup must not retain the others. */ }
    }
    cleanups.clear();
  };
  document.addEventListener('astro:before-swap', dispose, { once: true });
  const pagehide = (event: PageTransitionEvent) => { if (!event.persisted) dispose(); };
  window?.addEventListener('pagehide', pagehide);
  return {
    signal: controller.signal,
    current: () => !controller.signal.aborted && body.isConnected && document.body === body,
    cleanup(fn: () => void) { if (controller.signal.aborted) fn(); else cleanups.add(fn); },
    dispose,
  };
}
