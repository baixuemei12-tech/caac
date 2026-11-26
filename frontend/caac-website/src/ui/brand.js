import { element, translated } from './dom.js';

// A person at the centre of changing context signals; no image dependency.
export function contextIcon() {
  const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  icon.setAttribute('viewBox', '0 0 32 32');
  icon.setAttribute('aria-hidden', 'true');
  icon.setAttribute('focusable', 'false');
  icon.innerHTML = '<circle cx="16" cy="12" r="3"/><path d="M10 24v-3a6 6 0 0 1 12 0v3M6.5 9l4 2M25.5 9l-4 2M6.5 23l3.5-2M25.5 23 22 21M11 4a13 13 0 0 1 12 1M20 2l3 3-3 2"/><circle cx="4" cy="8" r="2.5"/><circle cx="28" cy="8" r="2.5"/><circle cx="4" cy="24" r="2.5"/><circle cx="28" cy="24" r="2.5"/>';
  return element('span', 'context-brand-icon', [icon]);
}

export function brandLink(className) {
  const name = element('span', 'brand-name', [
    translated('span', 'ui.brandContext', 'Context-adaptive '),
    translated('span', 'ui.brandSubject', 'Human Factors Data Usage Control System'),
  ]);
  const link = element('a', className, [contextIcon(), name]);
  link.href = 'overview.html';
  return link;
}
