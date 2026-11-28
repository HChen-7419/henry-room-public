import { animateEditorialSurface } from './editorial-motion';

let globalsBound = false;

export function closeAllNavDropdowns(except?: HTMLElement): void {
  document.querySelectorAll<HTMLElement>('[data-nav-dropdown].open').forEach((dropdown) => {
    if (dropdown === except) return;
    dropdown.classList.remove('open');
    dropdown.querySelector('[data-nav-dropdown-trigger]')?.setAttribute('aria-expanded', 'false');
    const menu = dropdown.querySelector<HTMLElement>('[data-nav-dropdown-menu]');
    if (!menu) return;
    menu.setAttribute('aria-hidden', 'true');
    menu.setAttribute('inert', '');
    menu.querySelectorAll<HTMLElement>('a').forEach(link => animateEditorialSurface(link, false));
  });
}

export function initNavDropdowns(): void {
  document.querySelectorAll<HTMLElement>('[data-nav-dropdown]').forEach((dropdown) => {
    const trigger = dropdown.querySelector<HTMLButtonElement>('[data-nav-dropdown-trigger]');
    const menu = dropdown.querySelector<HTMLElement>('[data-nav-dropdown-menu]');
    if (!trigger || !menu || trigger.dataset.bound) return;
    trigger.dataset.bound = '1';
    const links = [...menu.querySelectorAll<HTMLAnchorElement>('a[href]')];
    const open = (value: boolean) => {
      closeAllNavDropdowns(dropdown);
      dropdown.classList.toggle('open', value);
      trigger.setAttribute('aria-expanded', String(value));
      menu.setAttribute('aria-hidden', String(!value));
      if (value) menu.removeAttribute('inert');
      else menu.setAttribute('inert', '');
      links.forEach((link, index) => animateEditorialSurface(link, value, index * 25));
    };
    trigger.addEventListener('click', (event) => {
      event.stopPropagation();
      open(!dropdown.classList.contains('open'));
    });
    dropdown.addEventListener('keydown', (event) => {
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key) || !links.length) return;
      const expanded = dropdown.classList.contains('open');
      if (!expanded && event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
      event.preventDefault();
      if (!expanded) open(true);
      const index = links.indexOf(document.activeElement as HTMLAnchorElement);
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? links.length - 1
        : event.key === 'ArrowDown' ? (index + 1) % links.length
        : index <= 0 ? links.length - 1 : index - 1;
      links[next].focus();
    });
    dropdown.addEventListener('focusout', (event) => {
      if (!event.relatedTarget || !dropdown.contains(event.relatedTarget as Node)) closeAllNavDropdowns();
    });
    links.forEach(link => link.addEventListener('click', () => closeAllNavDropdowns()));
  });
  if (globalsBound) return;
  globalsBound = true;
  document.addEventListener('click', (event) => {
    if (!(event.target as HTMLElement).closest?.('[data-nav-dropdown]')) closeAllNavDropdowns();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    const open = document.querySelector<HTMLElement>('[data-nav-dropdown].open');
    if (!open) return;
    event.preventDefault();
    closeAllNavDropdowns();
    open.querySelector<HTMLButtonElement>('[data-nav-dropdown-trigger]')?.focus();
  });
}
