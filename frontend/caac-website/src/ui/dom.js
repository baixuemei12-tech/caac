// Small DOM helpers shared by the application layout and feedback components.
// User and API values are assigned through textContent, never interpolated here.
export function element(tag, className, children = []) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  for (const child of children) node.append(child);
  return node;
}

export function translated(tag, key, fallback, className = '') {
  const node = element(tag, className);
  node.dataset.i18n = key;
  node.textContent = fallback;
  return node;
}

export function group(className, children) {
  return element('div', className, children.filter(Boolean));
}

export function sectionLink(id, key, label) {
  const link = translated('a', key, label);
  link.href = '#' + id;
  return link;
}
