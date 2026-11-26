import { textPairs, galleryPairs } from './text-catalog.js';

const normalize = value => String(value).replace(/\s+/g, ' ').trim();
const escapeRegex = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const rawContent = '.file-name, .file-desc, .bubble-content, .bubble-sender, #filePreview, .secret-code, .ctx-v, .info-v, #profileTitle, #profileSubtitle, #panelName, #userName, #panelAvatar, #viewAboutList, code, .formula-line, script, style';
const dynamicUI = '.panel-nav, .panel-header, .preferences-menu, .toast, .empty, .data-error, .msg-empty, .error-msg, .success-msg, .section-note, .card-hdr, .data-table th, button, label, summary, .scenario-button, #scenarioTitle, #scenarioDesc, #scenarioSteps, #scenarioRunLabel, #scenarioDecision, #scenarioTier, #scenarioExposure, #adminStatusText, #twofaActions, #twofaSetup, #profileRiskState, #profileVerifyChip, #profile2faChip, #info-status, #uploadStatus, #anomalyStats, #anomalyCount, #anomalyContainer, .defense-presenter, .runtime-status, .runtime-log, .log-area, dialog';

let english, chinese, templates;
const tracked = new Set();
const records = new WeakMap();
const attributes = new WeakMap();
const chartSources = new WeakMap();

function makeCatalog() {
  english = new Map();
  chinese = new Map();
  const locale = window.CAAC_I18N.LOCALE;
  const pairs = [...Object.keys(locale.en).map(key => [locale.en[key], locale.zh[key] || locale.en[key]]), ...textPairs, ...galleryPairs];
  for (const [en, zh] of pairs) {
    if (!en || !zh || en.includes('<') || zh.includes('<')) continue;
    english.set(normalize(en), zh);
    if (!chinese.has(normalize(zh))) chinese.set(normalize(zh), en);
  }
  templates = [];
  for (const [source, translation] of english) {
    const names = [];
    const pattern = source.split(/(\{\w+\})/g).map(part => {
      if (/^\{\w+\}$/.test(part)) { names.push(part.slice(1, -1)); return '(.+?)'; }
      return escapeRegex(part);
    }).join('');
    if (names.length) templates.push({ source, translation, names, pattern: new RegExp('^' + pattern + '$') });
  }
}

export function translateCopy(value, language = window.CAAC_I18N.getLanguage()) {
  const source = normalize(value);
  if (language === 'zh' && english.has(source)) return english.get(source);
  if (language === 'en' && chinese.has(source)) return chinese.get(source);
  if (language === 'en' && english.has(source)) return value;
  if (language === 'zh' && chinese.has(source)) return value;
  if (language === 'zh' || language === 'en') {
    for (const template of templates) {
      const match = source.match(template.pattern);
      if (match) return language === 'en' ? value : template.translation.replace(/\{(\w+)\}/g, (_, name) => match[template.names.indexOf(name) + 1] || '');
    }
  }
  return null;
}

function translateNode(node, initial = false) {
  const parent = node.parentElement;
  if (!parent || (parent.closest(rawContent) && !parent.closest('#info-status, #viewAboutList .info-k')) || parent.closest('[data-i18n], [data-i18n-html]')) return;
  if (parent.closest('.data-table td') && !parent.closest('button, .badge, .decision-badge, .status-tag')) return;
  if (!initial && !records.has(node) && !parent.closest(dynamicUI + ', .flow-status, .security-badge, select option, .info-k')) return;
  const previous = records.get(node);
  const current = node.nodeValue;
  const original = previous && current === previous.rendered ? previous.original : current;
  const translated = translateCopy(original);
  if (translated === null) return;
  const rendered = original.match(/^\s*/)[0] + translated + original.match(/\s*$/)[0];
  records.set(node, { original, rendered });
  tracked.add(node);
  if (current !== rendered) node.nodeValue = rendered;
}

function translateAttributes() {
  document.querySelectorAll('[placeholder], [aria-label], [title]').forEach(node => {
    if (node.closest('.bubble, .file-preview, .file-list-item') || (node.closest('.data-table td') && !node.matches('button, input, select'))) return;
    const values = attributes.get(node) || {};
    for (const attr of ['placeholder', 'aria-label', 'title']) {
      if (!node.hasAttribute(attr) || node.hasAttribute('data-i18n-' + attr)) continue;
      const current = node.getAttribute(attr);
      const previous = values[attr];
      const source = previous && current === previous.rendered ? previous.original : current;
      const translated = translateCopy(source);
      if (translated === null) continue;
      values[attr] = { original: source, rendered: translated };
      if (current !== translated) node.setAttribute(attr, translated);
    }
    attributes.set(node, values);
  });
}

function translateCharts() {
  for (const chart of Object.values(window.Chart?.instances || {})) {
    // File names and usernames in analytics are API data and never translated.
    if (['chartFiles', 'chartUsers'].includes(chart.canvas.id)) continue;
    let source = chartSources.get(chart);
    if (!source) {
      source = { labels: [...chart.data.labels], datasets: chart.data.datasets.map(dataset => dataset.label) };
      chartSources.set(chart, source);
    }
    const labels = source.labels.map(label => translateCopy(label) || label);
    let changed = JSON.stringify(chart.data.labels) !== JSON.stringify(labels);
    chart.data.labels = labels;
    chart.data.datasets.forEach((dataset, index) => {
      const label = translateCopy(source.datasets[index] || '') || source.datasets[index];
      if (dataset.label !== label) { dataset.label = label; changed = true; }
    });
    if (changed) chart.update('none');
  }
}

export function translateUI(initial = false) {
  if (!english) makeCatalog();
  for (const node of tracked) {
    if (!node.isConnected) tracked.delete(node);
    else translateNode(node, true);
  }
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walk.nextNode())) {
    if (normalize(node.nodeValue)) translateNode(node, initial);
  }
  translateAttributes();
  translateCharts();
  const names = { index: 'ui.workspace', admin: 'app.adminPanel', login: 'login.title', messages: 'nav.messages', profile: 'ui.profile', overview: 'nav.systemOverview', scenarios: 'ui.scenarios' };
  const page = document.body.dataset.page;
  const title = page === 'design-system' ? (window.CAAC_I18N.isChinese() ? '设计系统' : 'Design system') : window.CAAC_I18N.t(names[page]);
  if (title) document.title = window.CAAC_I18N.t('ui.productName') + ' · ' + title;
}

export function installTranslationCoverage() {
  makeCatalog();
  window.CAAC_TRANSLATE_UI = translateUI;
  window.CAAC_TRANSLATE_COPY = value => translateCopy(value) || value;
  if (!window.__caacLocalizedAlerts) {
    const nativeAlert = window.alert.bind(window);
    window.alert = message => nativeAlert(window.CAAC_TRANSLATE_COPY(message));
    window.__caacLocalizedAlerts = true;
  }
  translateUI(true);
  window.addEventListener('caac-language-change', () => translateUI());
  window.addEventListener('caac-charts-ready', () => translateUI());
}
