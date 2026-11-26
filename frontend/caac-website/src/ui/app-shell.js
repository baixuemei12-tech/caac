import '../styles/app.css';
import { element, translated, group, sectionLink } from './dom.js';
import { installFeedback } from './feedback.js';
import { brandLink } from './brand.js';

const page = location.pathname.split('/').pop() || 'index.html';
const content = () => document.querySelector('[role="main"]');
const cardFor = id => document.getElementById(id)?.closest('.card');

function setPreferencesOpen(open, restoreFocus = false) {
  const button = document.querySelector('.settings-button');
  const menu = document.getElementById('preferences-menu');
  if (!button || !menu) return;
  menu.hidden = !open;
  button.setAttribute('aria-expanded', String(open));
  if (restoreFocus) button.focus();
}

function addSectionNavigation(main, entries) {
  const nav = element('nav', 'section-navigation', entries.map(([id, key, label, node]) => {
    if (node) node.id = id;
    return sectionLink(id, key, label);
  }));
  nav.setAttribute('aria-label', 'Page sections');
  main.querySelector('header')?.after(nav);
}

function rebuildWorkspace(main) {
  const resource = cardFor('in-file');
  const environment = cardFor('ctx-ip');
  const subject = cardFor('prof-user');
  const upload = cardFor('upload-file');
  const log = cardFor('logArea');
  const risk = document.getElementById('riskInspector');
  const result = document.getElementById('resultArea');
  resource.classList.add('resource-panel');
  resource.querySelector('.card-title').dataset.i18n = 'ui.fileLibrary';
  upload.id = 'publish';
  const heading = main.querySelector('header h1');
  heading.dataset.i18n = 'ui.workspace';
  heading.textContent = 'File workspace';
  const description = main.querySelector('header p');
  description.dataset.i18n = 'ui.workspaceDesc';
  description.textContent = 'Find a file, review its policy and request secure access.';
  const publish = translated('a', 'ui.publish', 'Publish a file', 'btn-primary');
  publish.href = '#publish';
  main.querySelector('header').append(publish);
  const refresh = translated('button', 'admin.refresh', 'Refresh', 'btn-sm');
  refresh.type = 'button';
  refresh.addEventListener('click', () => window.loadFileRegistry());
  resource.querySelector('.card-hdr').append(refresh);
  const disclosure = element('details', 'context-disclosure');
  disclosure.append(translated('summary', 'ui.contextDetails', 'Environmental context'), environment);
  const primary = group('workspace-primary', [resource, result, upload, log]);
  const secondary = element('aside', 'workspace-aside', [risk, subject, disclosure]);
  secondary.setAttribute('aria-label', 'Access context');
  const layout = group('workspace-grid', [primary, secondary]);
  main.querySelector('.grid').replaceWith(layout);
  result.setAttribute('aria-live', 'polite');
  document.getElementById('uploadStatus').setAttribute('role', 'status');
}

function rebuildAdmin(main) {
  const cards = [...main.querySelectorAll(':scope > .card')];
  const analytics = cards[0];
  const users = cardFor('usersContainer');
  const files = cardFor('filesContainer');
  const messages = main.querySelector('.admin-chat-wrap').closest('.card');
  const anomalies = cardFor('anomalyContainer');
  const audit = cardFor('auditContainer');
  addSectionNavigation(main, [
    ['operations', 'admin.securityOps', 'Operations', main.querySelector('.ops-hero')],
    ['users', 'admin.registeredUsers', 'Users', users],
    ['registry', 'admin.fileRegistry', 'Files', files],
    ['conversations', 'admin.messages', 'Messages', messages],
    ['alerts', 'admin.anomalyAlerts', 'Alerts', anomalies],
    ['audit', 'admin.accessAuditLog', 'Audit', audit],
    ['analytics', 'admin.analyticsDashboard', 'Analytics', analytics],
    ['runtimeMonitor', 'admin.runTimeMonitor', 'Monitor', null]
  ]);
  // Operational queues precede the secondary analytics and topology surfaces.
  main.append(users, files, anomalies, messages, audit, analytics, document.getElementById('runtimeMonitor'));
  analytics.classList.add('analytics-panel');
  const hint = translated('p', 'ui.runtimeSource', 'Live gateway events. Benchmark events are available in the development environment.', 'section-note');
  document.getElementById('runtimeMonitor').prepend(hint);
  document.getElementById('chatInput').style.display = 'none';
}

function rebuildProfile(main) {
  const cards = [...main.querySelectorAll(':scope > .card')];
  const security = document.getElementById('securityCard');
  security.classList.add('wide-section');
  cards.slice(-2).forEach(card => card.classList.add('wide-section'));
  const grid = group('account-grid', cards);
  main.append(grid);
  addSectionNavigation(main, [
    ['account', 'ui.account', 'Account', cards[0]],
    ['securityCard', 'ui.security', 'Security', null],
    ['editCard', 'ui.personal', 'Personal information', null],
    ['aboutCard', 'ui.about', 'About', null],
    ['uploads', 'ui.uploads', 'Uploaded files', cards.at(-2)],
    ['history', 'ui.history', 'Access history', cards.at(-1)]
  ]);
}

function rebuildOverview(main) {
  const nav = document.querySelector('.ov-nav');
  nav.classList.add('section-navigation');
  main.prepend(nav);
  const hero = main.querySelector('.hero');
  const figure = hero.querySelector('.hero-constellation');
  // The diagram remains visible as an ordered request path; decorative motion is removed.
  figure.querySelectorAll('.signal-dot').forEach(node => node.remove());
  figure.classList.add('request-path');
  figure.querySelector('.core').remove();
  hero.append(figure);
  hero.querySelector('.scroll-hint')?.remove();
  const marquee = hero.querySelector('.tech-marquee');
  const tech = marquee.querySelector('.tech-track');
  [...tech.children].slice(9).forEach(node => node.remove());
  marquee.className = 'technology-list';
  const evaluation = document.getElementById('evaluation');
  evaluation.after(translated('p', 'ui.benchmarkNote', 'Recorded benchmark results from the original project; these are not live service metrics.', 'notice'));
}

export function mountApplication() {
  document.body.dataset.page = page.replace('.html', '');
  document.body.classList.add('product-ui');
  const main = content();
  if (!main) return;
  main.classList.add('page-content');
  main.tabIndex = -1;
  const authState = element('div');
  authState.id = 'authLoadState';
  main.prepend(authState);
  if (page === 'index.html') rebuildWorkspace(main);
  if (page === 'admin.html') rebuildAdmin(main);
  if (page === 'profile.html') rebuildProfile(main);
  if (page === 'overview.html') rebuildOverview(main);
  if (page === 'scenarios.html') {
    main.querySelector('.scenario-hero .badge').dataset.i18n = 'ui.demonstration';
    main.querySelector('.scenario-hero p').dataset.i18n = 'ui.scenarioDesc';
  }
  if (page === 'login.html') {
    main.querySelector('.auth-rail').prepend(translated('a', 'nav.systemOverview', 'System overview', 'auth-overview-link'));
    main.querySelector('.auth-overview-link').href = 'overview.html';
    main.querySelector('.auth-panel').prepend(translated('h2', 'ui.welcome', 'Welcome back', 'auth-welcome'));
  }
  main.querySelector('header')?.classList.add('page-header');
  const topbar = element('div', 'app-topbar');
  topbar.append(brandLink('topbar-brand'));
  const controls = element('div', 'topbar-controls');
  controls.dataset.topbarControls = '';
  const oldStatus = document.getElementById('statusPill');
  const userBar = document.getElementById('userBar');
  const menuButton = document.getElementById('menuBtn');
  if (oldStatus) controls.append(oldStatus);
  if (menuButton) controls.append(menuButton);
  if (userBar) controls.append(userBar);
  const preferences = element('div', 'preferences');
  const settings = element('button', 'settings-button');
  settings.type = 'button';
  settings.setAttribute('aria-expanded', 'false');
  settings.setAttribute('aria-controls', 'preferences-menu');
  settings.setAttribute('aria-labelledby', 'settings-label');
  settings.dataset.i18nTitle = 'ui.settings';
  settings.title = 'Settings';
  const gear = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  gear.setAttribute('viewBox', '0 0 24 24');
  gear.setAttribute('aria-hidden', 'true');
  gear.innerHTML = '<path d="m9.5 3-.6 2.4-1.7 1-2.4-.7-2.5 4.3 1.8 1.7v2l-1.8 1.7 2.5 4.3 2.4-.7 1.7 1 .6 2.4h5l.6-2.4 1.7-1 2.4.7 2.5-4.3-1.8-1.7v-2l1.8-1.7-2.5-4.3-2.4.7-1.7-1L14.5 3z"/><circle cx="12" cy="12.7" r="3"/>';
  const settingsLabel = translated('span', 'ui.settings', 'Settings', 'settings-label');
  settingsLabel.id = 'settings-label';
  settings.append(gear, settingsLabel);
  settings.addEventListener('click', () => setPreferencesOpen(settings.getAttribute('aria-expanded') !== 'true'));
  settings.addEventListener('keydown', event => {
    if (event.key !== 'ArrowDown') return;
    event.preventDefault();
    setPreferencesOpen(true);
    document.querySelector('.preferences-menu button')?.focus();
  });
  preferences.append(settings);
  const prefMount = element('div', 'preferences-menu');
  prefMount.id = 'preferences-menu';
  prefMount.hidden = true;
  prefMount.dataset.preferences = '';
  preferences.append(prefMount);
  controls.append(preferences);
  topbar.append(controls);
  document.body.prepend(topbar);
  // Existing business scripts still own menu contents and permissions.
  const panel = document.getElementById('slidePanel');
  if (panel) document.body.append(panel);
  const overlay = document.getElementById('panelOverlay');
  if (overlay) document.body.append(overlay);
  main.querySelectorAll('.hdr-links, .hdr-right').forEach(node => {
    // Keep any meaningful header action; shared navigation replaces duplicate links.
    node.querySelectorAll('a[href$=".html"]').forEach(link => link.remove());
    if (!node.children.length) node.remove();
  });
  if (!document.getElementById('toast')) {
    const toast = element('div', 'toast');
    toast.id = 'toast';
    document.body.append(toast);
  }
}

function upgradeControls(root = document) {
  root.querySelectorAll('.field, .form-group').forEach(group => {
    const label = group.querySelector('label');
    const input = group.querySelector('input:not([type="hidden"]), select, textarea');
    if (label && input?.id && !label.htmlFor) label.htmlFor = input.id;
  });
  root.querySelectorAll('input:not([type="hidden"]), select, textarea').forEach(input => {
    if (!input.labels?.length && !input.hasAttribute('aria-label')) {
      input.setAttribute('aria-label', input.placeholder || input.id || (input.classList.contains('role-select') ? 'Role' : input.classList.contains('trust-input') ? 'Trust' : 'Value'));
    }
    if (input.autocomplete === 'one-time-code') input.inputMode = 'numeric';
  });
  root.querySelectorAll('.data-table th').forEach(th => th.scope = 'col');
  root.querySelectorAll('.file-list-item').forEach(row => {
    row.tabIndex = 0;
    row.setAttribute('role', 'button');
    row.setAttribute('aria-pressed', String(row.classList.contains('selected')));
  });
  root.querySelectorAll('#slidePanel a[href]').forEach(link => {
    if (link.getAttribute('href') === page) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  root.querySelectorAll('#convList [onclick]').forEach(row => {
    row.tabIndex = 0;
    row.setAttribute('role', 'button');
  });
  root.querySelectorAll('.profile-space .section-navigation a').forEach(link => {
    const target = document.querySelector(link.getAttribute('href'));
    link.hidden = !target || target.style.display === 'none';
  });
  root.querySelectorAll('.tab').forEach(tab => {
    tab.tabIndex = 0;
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-selected', String(tab.classList.contains('active')));
  });
  root.querySelectorAll('.error-msg').forEach(node => node.setAttribute('role', 'alert'));
  root.querySelectorAll('.success-msg, #toast').forEach(node => node.setAttribute('role', 'status'));
  root.querySelectorAll('.back-link:not([href]), .secret-code').forEach(node => {
    node.tabIndex = 0;
    node.setAttribute('role', 'button');
  });
  root.querySelectorAll('iframe').forEach(node => { if (!node.title) node.title = 'File preview'; });
  root.querySelectorAll('#imgViewer').forEach(node => { if (!node.alt) node.alt = 'File preview'; });
  window.CAAC_TRANSLATE_UI?.();
}

function installModalFocus() {
  let previousFocus;
  const trap = (event) => {
    const dialog = document.querySelector('.defense-presenter.open .defense-panel') ||
      (matchMedia('(max-width: 1023px)').matches && document.querySelector('.slide-panel.open'));
    if (!dialog) return;
    if (event.key === 'Escape') {
      if (dialog.classList.contains('defense-panel')) window.closeDefensePresenter();
      else window.toggleMenu();
      previousFocus?.focus();
    }
    if (event.key === 'Tab') {
      const nodes = [...dialog.querySelectorAll('a[href], button:not(:disabled), input, [tabindex="0"]')].filter(node => node.getClientRects().length);
      const first = nodes[0], last = nodes.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }
  };
  document.addEventListener('keydown', trap);
  const openState = new WeakMap();
  const observer = new MutationObserver(() => {
    for (const panel of document.querySelectorAll('#slidePanel, #defensePresenter')) {
      const open = panel.classList.contains('open');
      if (openState.get(panel) === open) continue;
      openState.set(panel, open);
      if (open) {
        previousFocus = document.activeElement;
        panel.querySelector('button, a[href]')?.focus();
      } else previousFocus?.focus();
    }
    const mobileMenu = matchMedia('(max-width: 1023px)').matches && document.querySelector('#slidePanel.open');
    const modalOpen = !!mobileMenu || !!document.querySelector('#defensePresenter.open');
    content().inert = modalOpen;
    document.body.classList.toggle('modal-open', modalOpen);
  });
  document.querySelectorAll('#slidePanel, #defensePresenter').forEach(node => observer.observe(node, { attributes: true, attributeFilter: ['class'] }));
}

export function connectApplication() {
  window.addEventListener('DOMContentLoaded', () => {
    installFeedback();
    const panel = document.getElementById('slidePanel');
    if (panel) {
      panel.setAttribute('role', 'navigation');
      panel.setAttribute('aria-label', 'Application navigation');
      panel.prepend(brandLink('sidebar-brand'));
    }
    const syncSidebar = () => {
      if (!panel) return;
      const desktop = matchMedia('(min-width: 1024px)').matches;
      panel.inert = !desktop && !panel.classList.contains('open');
      panel.setAttribute('aria-hidden', String(!desktop && !panel.classList.contains('open')));
    };
    syncSidebar();
    matchMedia('(min-width: 1024px)').addEventListener('change', syncSidebar);
    if (panel) new MutationObserver(syncSidebar).observe(panel, { attributes: true, attributeFilter: ['class'] });
    upgradeControls();
    let scheduled = false;
    new MutationObserver(() => {
      if (scheduled) return;
      scheduled = true;
      requestAnimationFrame(() => { upgradeControls(); scheduled = false; });
    }).observe(document.body, { childList: true, subtree: true });
    document.addEventListener('keydown', event => {
      const target = event.target.closest('.file-list-item, .tab, .back-link:not([href]), .secret-code, #convList [onclick]');
      if (target && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); target.click(); upgradeControls(); }
    });
    installModalFocus();
    document.querySelector('.tabs')?.setAttribute('role', 'tablist');
    document.addEventListener('click', event => {
      if (event.target.closest('.tab')) upgradeControls();
      const prefs = document.querySelector('.preferences');
      if (prefs && !prefs.contains(event.target)) setPreferencesOpen(false);
    });
    document.addEventListener('focusin', event => {
      const prefs = document.querySelector('.preferences');
      if (prefs && !prefs.contains(event.target)) setPreferencesOpen(false);
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        const prefs = document.querySelector('.preferences');
        if (prefs && !prefs.querySelector('.preferences-menu').hidden) setPreferencesOpen(false, true);
      }
    });
    window.addEventListener('caac-language-change', () => {
      window.CAAC_I18N.translateDOM();
      const profileNav = document.querySelector('.profile-space .section-navigation');
      if (profileNav) profileNav.querySelectorAll('a').forEach(link => {
        const section = document.querySelector(link.getAttribute('href'));
        link.hidden = !section || section.style.display === 'none';
      });
    });
  });
}
