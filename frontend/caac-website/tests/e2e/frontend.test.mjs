// Isolated browser compatibility tests. Fixtures never enter the application bundle.
// Every /api request is intercepted; these tests cannot mutate a real backend.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const baseURL = process.env.CAAC_E2E_URL || 'http://127.0.0.1:5184';
const screenshotDir = process.env.CAAC_SCREENSHOTS || 'reports/screenshots';
let browser, server;
const summary = [];
const people = Array.from({ length: 7 }, (_, i) => ({
  username: i === 0 ? 'admin' : 'member' + i,
  displayName: i === 0 ? 'Administrator' : 'Test member ' + i,
  userId: 'test-user-' + i, rSub: i === 0 ? 5 : 2 + i % 3,
  tSub: i === 0 ? .92 : .35 + i * .08,
  status: i === 1 ? 'PENDING' : 'ACTIVE', organization: 'Test organization',
  email: 'test@example.invalid', emailVerified: true, phone: '',
  registeredAt: '2026-01-01T10:00:00', lastLogin: '2026-10-08T10:00:00', online: i < 2,
}));
const files = [
  { fileId: 'project-notes.txt', description: 'Test fixture for secure text preview', sLevel: 2, pReq: .4, status: 'APPROVED', uploadedBy: 'member2', fileSize: 24, accessCount: 3, cid: 'test-cid-one', rules: [] },
  { fileId: "reviewer's notes.txt", description: 'Quoted filename regression fixture', sLevel: 3, pReq: .5, status: 'APPROVED', uploadedBy: 'member2', fileSize: 30, accessCount: 1, cid: 'test-cid-two', rules: [] },
  { fileId: 'pending-report.pdf', description: 'Pending approval fixture', sLevel: 4, pReq: .7, status: 'PENDING', uploadedBy: 'member1', fileSize: 1200, cid: 'test-cid-three', rules: [] },
];
const audit = [
  { timestamp: '2026-10-08T10:00:00', username: 'member2', fileId: files[0].fileId, decision: 'PERMIT', dtScore: .85, riskMargin: .4, sessionId: 'test-session', reason: 'test' },
  { timestamp: '2026-10-08T10:05:00', username: 'member1', fileId: files[1].fileId, decision: 'DENY', dtScore: .3, riskMargin: -.2, reason: 'test denial' },
];

before(async () => {
  await mkdir(screenshotDir, { recursive: true });
  if (!process.env.CAAC_E2E_URL) {
    server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '5184', '--strictPort'], { stdio: 'pipe' });
    let ready = false;
    for (let i = 0; i < 60; i++) {
      try { if ((await fetch(baseURL)).ok) { ready = true; break; } } catch {}
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    assert.ok(ready, 'Production preview did not start. Run npm run build first.');
  }
  browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
});

after(async () => {
  await browser?.close();
  server?.kill();
  await writeFile('reports/browser-results.json', JSON.stringify(summary, null, 2));
});

async function open(route, options = {}) {
  const context = await browser.newContext({
    viewport: { width: options.width || 1440, height: 1000 },
    locale: options.locale || 'zh-CN', reducedMotion: options.reducedMotion || 'reduce',
  });
  context.setDefaultTimeout(8000);
  const role = options.role || (route.startsWith('admin') ? 'admin' : 'member2');
  const user = people.find(person => person.username === role) || people[2];
  const requests = [], errors = [];
  const state = {
    fail: new Set(), deny: false, revoked: false, twoFactorLogin: false,
    messages: [], entries: audit, files: structuredClone(files), registry: files.filter(file => file.status === 'APPROVED'),
    ...options.state,
  };
  await context.addInitScript(({ user, authed, theme, language }) => {
    localStorage.setItem('caac_theme', theme);
    localStorage.setItem('caac_lang', language);
    localStorage.setItem('caac_perf_mode', 'lite');
    if (authed) {
      sessionStorage.setItem('caac_user', JSON.stringify(user));
      sessionStorage.setItem('caac_csrf', 'test-csrf');
    }
  }, { user, authed: options.authed !== false && !['login', 'overview', 'scenarios', 'design-system'].some(name => route.startsWith(name)), theme: options.theme || 'light', language: options.locale === 'en-US' ? 'en' : 'zh' });
  await context.route('https://api.ipify.org/**', route => route.fulfill({ json: { ip: '127.0.0.1' } }));
  await context.route('**/bench/**', route => route.fulfill({ status: 200, contentType: 'text/event-stream', body: ': isolated browser test\n\n' }));
  await context.route('**/api/**', async route => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    requests.push({ path, search: url.search, method: request.method(), body: request.postData(), headers: request.headers() });
    const send = (json, status = 200) => route.fulfill({ status, json });
    if (state.fail.has(path)) return send({ error: 'Isolated test failure' }, 503);
    if (path === '/api/events/stream') return route.fulfill({ status: 200, contentType: 'text/event-stream', body: ': isolated test\n\n' });
    if (path === '/api/auth/me') return send({ user, isAdmin: role === 'admin' });
    if (path === '/api/auth/csrf') return send({ csrfToken: 'test-csrf' });
    if (path === '/api/auth/captcha-config') return send({ enabled: false, phoneVerificationEnabled: false });
    if (path === '/api/auth/login') {
      if (state.twoFactorLogin && !JSON.parse(request.postData()).totpCode) return send({ requires2FA: true }, 401);
      return send({ user, csrfToken: 'test-csrf', token: 'must-not-be-stored' });
    }
    if (path === '/api/auth/signup') return send({ username: 'new-member', requiresVerification: true, emailVerificationRequired: true, message: 'Test verification pending' });
    if (path === '/api/auth/reset-with-code') return send({ message: 'Reset complete' });
    if (path === '/api/auth/resend-verification') return send({ message: 'Resent' });
    if (path === '/api/auth/verify-phone') return send({ message: 'Verified' });
    if (path === '/api/auth/logout') return send({});
    if (path === '/api/auth/admin/users') return send({ users: people, totalUsers: people.length, onlineCount: 2 });
    if (path === '/api/files/admin/all') return send({ files: state.files });
    if (path === '/api/files/registry') return send(state.registry);
    if (path === '/api/files/health') return send({ status: 'UP', registeredFiles: 3, pendingFiles: 1, activeSessions: 1 });
    if (path === '/api/files/context/client-ip') return send({ ip: '127.0.0.1' });
    if (/\/api\/files\/by-user\//.test(path)) return send({ files });
    if (path === '/api/auth/audit' || path === '/api/auth/admin/audit') return send({ entries: state.entries, totalEntries: state.entries.length });
    if (path === '/api/auth/admin/audit/stats') return send({ decisionCounts: { PERMIT: 1, DENY: 1 }, filePermitCounts24h: { 'project-notes.txt': 1 }, userAccessCounts: { member2: 1 }, last24h: audit });
    if (path === '/api/auth/admin/anomalies') return send({ alerts: [{ index: 0, username: 'member1', timestamp: audit[0].timestamp, type: 'BURST', description: 'Isolated anomaly fixture', severity: .85, reviewed: false }], stats: { totalAlerts: 1, unreviewed: 1, byType: { BURST: 1 } } });
    if (path === '/api/auth/messages/conversations') return send({ conversations: [{ partner: 'member2', unread: 1, lastMessage: 'Test conversation', lastTimestamp: audit[0].timestamp }] });
    if (path.startsWith('/api/auth/messages/with/')) return send({ messages: state.messages });
    if (path === '/api/auth/messages/send') {
      const data = JSON.parse(request.postData());
      state.messages.push({ from: user.username, content: data.message, timestamp: audit[0].timestamp });
      return send({});
    }
    if (path === '/api/auth/messages/unread') return send({ count: 1 });
    if (path === '/api/auth/messages/read-all') return send({});
    if (path === '/api/auth/admin-status') return send({ adminOnline: true });
    if (path === '/api/auth/2fa/status') return send({ enabled: false, pending: false });
    if (path === '/api/auth/2fa/setup') return send({ secret: 'JBSWY3DPEHPK3PXP', provisioningUri: 'otpauth://totp/Test?secret=JBSWY3DPEHPK3PXP' });
    if (/\/api\/auth\/2fa\/(confirm|disable)/.test(path)) return send({});
    if (path.startsWith('/api/auth/about/')) return send({ fullName: 'Test member', age: 25, bio: 'Isolated test biography' });
    if (path === '/api/auth/about' || path === '/api/auth/profile' || path === '/api/auth/change-password') return send({});
    if (path.endsWith('/web-access')) return send({
      decision: state.deny ? 'DENY' : 'PERMIT', fileId: files[0].fileId, fileType: 'txt',
      sessionId: state.deny ? undefined : 'test-session', dtScore: .85, pReq: .4, riskMargin: .45,
      resolvedScores: { L_trust: .9, N_status: .9, D_sec: .9, T_req: 1 }, pReqEffective: .4, latencyMs: 25,
      reason: state.deny ? 'Isolated policy denial' : '', chunkSize: 1024, chunkDelay: 120,
    });
    if (path.endsWith('/stream')) return route.fulfill({ status: 200, contentType: 'text/plain', body: state.revoked ? 'test data\nSTREAM TERMINATED' : 'Secure preview test content' });
    if (path === '/api/files/upload') return send({ fileId: 'test-upload.txt', status: 'PENDING' });
    if (path.endsWith('/approve')) {
      const id = decodeURIComponent(path.split('/').at(-2));
      const file = state.files.find(file => file.fileId === id);
      if (file) file.status = 'APPROVED';
      return send({});
    }
    if (path.includes('/request-reset')) return send({ resetCode: 'TEST1234' });
    if (path.startsWith('/api/files/preview/')) return route.fulfill({ status: 200, contentType: 'text/plain', body: 'Admin preview fixture' });
    if (request.method() !== 'GET') return send({ count: 1 });
    throw new Error('Unhandled API fixture: ' + path);
  });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(baseURL + '/' + route);
  await page.waitForFunction(() => !!document.querySelector('.sidebar-brand'));
  if (route.startsWith('index')) await page.waitForSelector('.file-list-item, #authLoadState .data-error, #file-list .data-error');
  if (route.startsWith('admin') && !state.fail.has('/api/auth/me')) await page.waitForSelector('#usersContainer table, #usersContainer .data-error');
  if (route.startsWith('profile')) await page.waitForFunction(() => document.getElementById('info-user')?.textContent !== '—' || !!document.querySelector('#authLoadState .data-error'));
  return { page, context, requests, errors, state, close: () => context.close() };
}

for (const width of [1440, 1024, 768, 375]) {
  for (const route of ['index.html', 'admin.html', 'login.html', 'messages.html', 'profile.html', 'overview.html', 'scenarios.html', 'design-system.html']) {
    test(`${route} renders without overflow at ${width}px`, async () => {
      const ui = await open(route, { width });
      try {
        await ui.page.waitForTimeout(250);
        assert.deepEqual(ui.errors, []);
        const geometry = await ui.page.evaluate(() => ({ width: innerWidth, documentWidth: document.documentElement.scrollWidth, headings: [...document.querySelectorAll('h1')].map(node => node.textContent) }));
        if (width === 1440 || width === 375) await ui.page.screenshot({ path: `${screenshotDir}/${route.replace('.html', '')}-${width}.png`, fullPage: true });
        if (geometry.documentWidth > geometry.width + 1) {
          geometry.overflow = await ui.page.evaluate(() => [...document.querySelectorAll('body *')].filter(node => {
            const rect = node.getBoundingClientRect();
            return rect.right > innerWidth + 1 && getComputedStyle(node).position !== 'fixed' && !node.closest('[style*="overflow"], .table-scroll');
          }).slice(0, 12).map(node => ({ tag: node.tagName, class: node.className, id: node.id, right: node.getBoundingClientRect().right })));
        }
        assert.ok(geometry.documentWidth <= geometry.width + 1, JSON.stringify(geometry));
        assert.equal(await ui.page.locator('[role="main"]').count(), 1);
        summary.push({ route, width, status: 'passed', errors: ui.errors, geometry });
      } finally { await ui.close(); }
    });
  }
}

test('file search, keyboard selection, text stream and CSRF contract', async () => {
  const ui = await open('index.html', { locale: 'en-US' });
  try {
    await ui.page.fill('#file-search', 'reviewer');
    // Existing trigram search can return multiple approximate matches.
    const quoted = ui.page.locator('.file-list-item').filter({ hasText: "reviewer's notes.txt" });
    await quoted.waitFor();
    await quoted.focus();
    await ui.page.keyboard.press('Enter');
    assert.equal(await ui.page.inputValue('#in-file'), files[1].fileId);
    await ui.page.fill('#file-search', '');
    await ui.page.waitForFunction(() => document.querySelectorAll('.file-list-item').length === 2);
    await ui.page.locator('.file-list-item').first().click();
    await ui.page.click('#btnAccess');
    await ui.page.waitForFunction(() => document.getElementById('filePreviewText')?.textContent.includes('Secure preview'));
    const request = ui.requests.find(request => request.path.endsWith('/web-access'));
    assert.equal(request.method, 'POST');
    assert.equal(request.headers['x-caac-csrf'], 'test-csrf');
    assert.equal(JSON.parse(request.body).bFreq, '1.0');
    assert.equal(await ui.page.evaluate(() => sessionStorage.getItem('caac_token')), null);
    assert.deepEqual(ui.errors, []);
  } finally { await ui.close(); }
});

test('policy denial and stream revocation remain distinct visible states', async () => {
  for (const state of [{ deny: true }, { revoked: true }]) {
    const ui = await open('index.html', { state, locale: 'en-US' });
    try {
      await ui.page.click('#btnAccess');
      const selector = state.deny ? '.decision-DENY' : '#streamStatus';
      await ui.page.waitForSelector(selector);
      if (state.deny) assert.ok((await ui.page.locator('#resultArea').textContent()).includes('Isolated policy denial'));
      else await ui.page.waitForFunction(() => document.getElementById('streamStatus').dataset.statusKey === 'status.revoked');
      assert.deepEqual(ui.errors, []);
    } finally { await ui.close(); }
  }
});

test('file upload retains multipart fields and all uploader rules', async () => {
  const ui = await open('index.html', { locale: 'en-US' });
  try {
    await ui.page.setInputFiles('#upload-file', { name: 'test-upload.txt', mimeType: 'text/plain', buffer: Buffer.from('test upload') });
    await ui.page.fill('#upload-desc', 'Test description');
    await ui.page.fill('#rule-org', 'Test organization');
    await ui.page.fill('#rule-maxaccess', '5');
    await ui.page.fill('#rule-mintrust', '0.6');
    await ui.page.click('#btnUpload');
    await ui.page.waitForFunction(() => document.getElementById('uploadStatus').textContent.includes('successfully'));
    const upload = ui.requests.find(request => request.path === '/api/files/upload');
    assert.ok(upload.headers['content-type'].startsWith('multipart/form-data; boundary='));
    for (const field of ['name="file"', 'name="sLevel"', 'name="description"', 'name="rules"', 'require_org', 'max_daily_access', 'min_trust']) assert.ok(upload.body.includes(field), field);
    assert.equal(await ui.page.inputValue('#upload-desc'), '');
  } finally { await ui.close(); }
});

test('user filtering, sorting, expansion and failed mutations', async () => {
  const ui = await open('admin.html', { locale: 'en-US' });
  try {
    assert.equal(await ui.page.locator('#usersContainer tbody tr').count(), 5);
    await ui.page.locator('#usersContainer button', { hasText: 'Show' }).click();
    assert.equal(await ui.page.locator('#usersContainer tbody tr').count(), 7);
    await ui.page.fill('#searchUsers', 'admin');
    assert.equal(await ui.page.locator('#usersContainer tbody tr').count(), 1);
    await ui.page.fill('#searchUsers', '');
    await ui.page.locator('[data-admin-filter="pending-users"]').click();
    assert.equal(await ui.page.locator('#usersContainer tbody tr').count(), 1);
    ui.state.fail.add('/api/auth/admin/users/member1/status');
    await ui.page.locator('#usersContainer button', { hasText: 'Approve' }).click();
    await ui.page.waitForFunction(() => document.getElementById('toast').classList.contains('toast-err'));
    const request = ui.requests.find(request => request.path.endsWith('/member1/status'));
    assert.deepEqual(JSON.parse(request.body), { status: 'ACTIVE' });
    await ui.page.fill('#searchUsers', '');
    await ui.page.locator('[data-admin-filter="all"]').click();
    await ui.page.selectOption('#sortUsers', 'tSub-desc');
    assert.ok((await ui.page.locator('#usersContainer tbody tr').first().textContent()).includes('admin'));
  } finally { await ui.close(); }
});

test('file approval, deletion cancellation and accessible confirmation', async () => {
  const ui = await open('admin.html', { locale: 'en-US' });
  try {
    await ui.page.fill('#searchFiles', 'pending-report');
    await ui.page.locator('#filesContainer button', { hasText: 'Approve' }).click();
    await ui.page.waitForFunction(() => document.getElementById('toast').classList.contains('show'));
    const approval = ui.requests.find(request => request.path.endsWith('/approve'));
    assert.equal(approval.method, 'POST');
    assert.ok(Number.isInteger(JSON.parse(approval.body).sLevel));
    const remove = ui.page.locator('#filesContainer button', { hasText: 'Delete' });
    await remove.click();
    assert.equal(await ui.page.locator('dialog[open]').count(), 1);
    await ui.page.keyboard.press('Escape');
    assert.equal(ui.requests.filter(request => request.path.endsWith('/delete')).length, 0);
    await remove.click();
    await ui.page.locator('dialog button', { hasText: 'Continue' }).click();
    await ui.page.waitForFunction(() => !document.querySelector('dialog[open]'));
    assert.equal(ui.requests.filter(request => request.path.endsWith('/delete')).length, 1);
  } finally { await ui.close(); }
});

test('message failure preserves draft and successful retry sends once', async () => {
  const ui = await open('messages.html', { locale: 'en-US' });
  try {
    ui.state.fail.add('/api/auth/messages/send');
    await ui.page.fill('#msgInput', 'Please review my access');
    await ui.page.locator('.msg-input-row button').click();
    await ui.page.waitForFunction(() => document.getElementById('toast').classList.contains('show'));
    assert.equal(await ui.page.inputValue('#msgInput'), 'Please review my access');
    ui.state.fail.clear();
    await ui.page.locator('.msg-input-row button').click();
    await ui.page.waitForFunction(() => document.getElementById('msgInput').value === '');
    assert.ok((await ui.page.locator('#msgArea').textContent()).includes('Please review my access'));
    assert.equal(ui.requests.filter(request => request.path === '/api/auth/messages/send').length, 2);
  } finally { await ui.close(); }
});

test('profile editing, about and TOTP setup retain their request fields', async () => {
  const ui = await open('profile.html', { locale: 'en-US' });
  try {
    await ui.page.fill('#pf-name', 'Updated display name');
    await ui.page.fill('#pf-org', 'Updated organization');
    await ui.page.click('#btnSave');
    await ui.page.waitForFunction(() => document.getElementById('btnSave').disabled === false);
    const profile = ui.requests.find(request => request.path === '/api/auth/profile');
    assert.deepEqual(JSON.parse(profile.body), { displayName: 'Updated display name', organization: 'Updated organization' });
    await ui.page.locator('#twofaActions button').click();
    await ui.page.waitForSelector('#totp-confirm-code');
    assert.ok(await ui.page.locator('#qrContainer canvas, #qrContainer img, #qrContainer svg').count());
    await ui.page.fill('#totp-confirm-code', '123456');
    await ui.page.locator('#twofaSetup button', { hasText: 'Confirm' }).click();
    await ui.page.waitForFunction(() => document.getElementById('twofaSetup').style.display === 'none');
    const confirmation = ui.requests.find(request => request.path === '/api/auth/2fa/confirm');
    assert.deepEqual(JSON.parse(confirmation.body), { code: '123456' });
    assert.deepEqual(ui.errors, []);
  } finally { await ui.close(); }
});

test('admin viewing another profile stays read-only', async () => {
  const ui = await open('profile.html?user=MEMBER2', { role: 'admin', locale: 'en-US' });
  try {
    await ui.page.waitForFunction(() => document.getElementById('viewInfoCard').style.display === 'block');
    for (const id of ['securityCard', 'editCard', 'aboutCard']) assert.equal(await ui.page.locator('#' + id).isVisible(), false);
    assert.ok((await ui.page.locator('#view-name').textContent()).includes('Test member'));
    assert.ok(ui.requests.some(request => request.path === '/api/files/by-user/member2'));
  } finally { await ui.close(); }
});

test('mobile navigation and presentation dialogs trap and restore focus', async () => {
  const ui = await open('index.html', { width: 375, locale: 'en-US' });
  try {
    await ui.page.click('#menuBtn');
    assert.equal(await ui.page.locator('#slidePanel').getAttribute('aria-hidden'), 'false');
    await ui.page.keyboard.press('Escape');
    assert.equal(await ui.page.locator('#slidePanel').getAttribute('aria-hidden'), 'true');
    assert.equal(await ui.page.locator('#menuBtn').evaluate(node => node === document.activeElement), true);
    await ui.page.locator('.settings-button').click();
    await ui.page.locator('.defense-toggle').click();
    await ui.page.waitForSelector('.defense-presenter.open');
    await ui.page.keyboard.press('Escape');
    assert.equal(await ui.page.locator('.defense-presenter.open').count(), 0);
  } finally { await ui.close(); }
});

test('theme, language and scenario walkthrough remain interactive', async () => {
  const ui = await open('scenarios.html', { locale: 'en-US' });
  try {
    await ui.page.locator('.settings-button').click();
    await ui.page.locator('[data-theme-toggle]').click();
    assert.equal(await ui.page.locator('html').getAttribute('data-theme'), 'dark');
    await ui.page.locator('[data-i18n-toggle]').click();
    assert.equal(await ui.page.locator('html').getAttribute('lang'), 'zh');
    await ui.page.locator('.settings-button').click();
    await ui.page.locator('[data-scenario="low-trust-deny"]').click();
    await ui.page.waitForFunction(() => document.getElementById('scenarioDecision').textContent === window.t('status.deny'));
    await ui.page.click('#scenarioRunBtn');
    await ui.page.waitForFunction(() => document.getElementById('scenarioRunBtn').disabled === false, { timeout: 8000 });
    assert.equal(await ui.page.locator('#scenarioRunProgress').evaluate(node => node.style.width), '100%');
    assert.deepEqual(ui.errors, []);
  } finally { await ui.close(); }
});

test('failed data is recoverable and empty data stays empty', async () => {
  const ui = await open('index.html', { state: { fail: new Set(['/api/files/registry']) }, locale: 'en-US' });
  try {
    assert.equal(await ui.page.locator('#file-list .data-error').count(), 1);
    ui.state.fail.clear();
    await ui.page.locator('#file-list .btn-secondary').click();
    await ui.page.waitForSelector('.file-list-item');
    ui.state.registry = [];
    await ui.page.evaluate(() => window.loadFileRegistry());
    assert.equal(await ui.page.locator('.file-list-item').count(), 0);
    assert.equal(await ui.page.inputValue('#in-file'), '');
  } finally { await ui.close(); }
});

test('temporary authentication outage preserves session and supports retry', async () => {
  const ui = await open('index.html', { state: { fail: new Set(['/api/auth/me']) }, locale: 'en-US' });
  try {
    assert.equal(await ui.page.locator('#authLoadState .data-error').count(), 1);
    assert.ok(await ui.page.evaluate(() => sessionStorage.getItem('caac_user')));
    ui.state.fail.clear();
    await ui.page.locator('#authLoadState button').click();
    await ui.page.waitForSelector('.file-list-item');
    assert.equal(await ui.page.locator('#authLoadState .data-error').count(), 0);
  } finally { await ui.close(); }
});

test('password login, TOTP challenge and session storage contract', async () => {
  const ui = await open('login.html', { authed: false, locale: 'en-US', state: { twoFactorLogin: true } });
  try {
    await ui.page.fill('#login-user', 'member2');
    await ui.page.fill('#login-pass', 'StrongPass1!');
    await ui.page.click('#btnLogin');
    await ui.page.waitForSelector('#totpStep.active');
    await ui.page.fill('#totp-input', '123456');
    await ui.page.click('#btnTotpSubmit');
    await ui.page.waitForURL('**/index.html');
    await ui.page.waitForLoadState('domcontentloaded');
    const logins = ui.requests.filter(request => request.path === '/api/auth/login');
    assert.equal(logins.length, 2);
    const last = JSON.parse(logins.at(-1).body);
    assert.equal(last.username, 'member2');
    assert.equal(last.totpCode, '123456');
    assert.equal(await ui.page.evaluate(() => sessionStorage.getItem('caac_token')), null);
  } finally { await ui.close(); }
});

for (const route of ['index.html', 'admin.html', 'login.html', 'messages.html', 'profile.html', 'overview.html', 'scenarios.html', 'design-system.html']) {
  test(`${route} supports dark theme`, async () => {
    const ui = await open(route, { theme: 'dark', width: 1024 });
    try {
      assert.equal(await ui.page.locator('html').getAttribute('data-theme'), 'dark');
      await ui.page.evaluate(() => document.fonts.ready);
      await ui.page.waitForTimeout(250);
      const geometry = await ui.page.evaluate(() => ({ width: innerWidth, actual: document.documentElement.scrollWidth, nodes: [...document.querySelectorAll('body *')].filter(node => node.getBoundingClientRect().right > innerWidth + 1 && !node.closest('[style*="overflow"]')).slice(0, 8).map(node => ({ tag: node.tagName, id: node.id, class: node.className })) }));
      assert.ok(geometry.actual <= geometry.width, JSON.stringify(geometry));
      assert.deepEqual(ui.errors, []);
    } finally { await ui.close(); }
  });
}

test('mobile access results and TOTP setup remain within the viewport', async () => {
  const workspace = await open('index.html', { width: 375, locale: 'en-US' });
  try {
    await workspace.page.click('#btnAccess');
    await workspace.page.waitForFunction(() => document.getElementById('streamStatus')?.dataset.statusKey === 'result.complete');
    await workspace.page.screenshot({ path: `${screenshotDir}/access-result-375.png`, fullPage: true });
    assert.equal(await workspace.page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  } finally { await workspace.close(); }
  const profile = await open('profile.html', { width: 375, locale: 'en-US' });
  try {
    await profile.page.locator('#twofaActions button').click();
    await profile.page.waitForSelector('#totp-confirm-code');
    assert.equal(await profile.page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  } finally { await profile.close(); }
});

test('registration validation, verification step and reset-code form retain their contracts', async () => {
  const ui = await open('login.html', { locale: 'en-US', authed: false });
  try {
    await ui.page.locator('.tab').nth(1).click();
    await ui.page.fill('#signup-name', 'New member');
    await ui.page.fill('#signup-user', 'new-member');
    await ui.page.fill('#signup-pass', 'StrongPass1!');
    await ui.page.fill('#signup-pass2', 'Mismatch1!');
    await ui.page.fill('#signup-email', 'test@example.invalid');
    await ui.page.click('#btnSignup');
    assert.equal(ui.requests.filter(request => request.path === '/api/auth/signup').length, 0);
    await ui.page.fill('#signup-pass2', 'StrongPass1!');
    await ui.page.click('#btnSignup');
    await ui.page.waitForSelector('#verifyStep.active');
    const signup = JSON.parse(ui.requests.find(request => request.path === '/api/auth/signup').body);
    assert.equal(signup.username, 'new-member');
    assert.equal(signup.email, 'test@example.invalid');
    await ui.page.locator('.tab').first().click();
    await ui.page.locator('.auth-link', { hasText: 'Reset password' }).click();
    await ui.page.fill('#reset-username', 'new-member');
    await ui.page.fill('#reset-code', 'TEST1234');
    await ui.page.fill('#reset-newpw', 'UpdatedPass1!');
    await ui.page.locator('#resetSection button').click();
    await ui.page.waitForFunction(() => document.getElementById('resetSuccess').style.display === 'block');
    const reset = JSON.parse(ui.requests.find(request => request.path === '/api/auth/reset-with-code').body);
    assert.equal(reset.username, 'new-member');
    assert.equal(reset.resetCode, 'TEST1234');
    assert.equal(reset.newPassword, 'UpdatedPass1!');
  } finally { await ui.close(); }
});

test('administrator reset-code dialog and anomaly review remain usable', async () => {
  const ui = await open('admin.html', { locale: 'en-US' });
  try {
    await ui.page.locator('#usersContainer tbody tr').filter({ hasText: 'member2' }).locator('button[onclick*="requestReset"]').click();
    await ui.page.locator('dialog button', { hasText: 'Continue' }).click();
    await ui.page.waitForSelector('#resetCodeDisplay');
    assert.equal(await ui.page.locator('#resetCodeDisplay').textContent(), 'TEST1234');
    await ui.page.keyboard.press('Escape');
    assert.equal(await ui.page.locator('dialog[open]').count(), 0);
    await ui.page.locator('#anomalyContainer button', { hasText: 'Review' }).click();
    assert.ok(ui.requests.some(request => request.path === '/api/auth/admin/anomalies/review/0' && request.method === 'POST'));
  } finally { await ui.close(); }
});

for (const route of ['index.html', 'admin.html', 'login.html', 'messages.html', 'profile.html', 'overview.html', 'scenarios.html', 'design-system.html']) {
  test(`${route} accurately switches English → Chinese → English`, async () => {
    const ui = await open(route, { locale: 'en-US' });
    try {
      const inputs = await ui.page.locator('input[type="text"]').all();
      if (inputs.length && !['index.html', 'admin.html'].includes(route)) await inputs[0].fill('Untranslated user draft');
      await ui.page.evaluate(() => window.CAAC_I18N.setLanguage('zh'));
      await ui.page.waitForTimeout(350);
      assert.equal(await ui.page.locator('html').getAttribute('lang'), 'zh');
      for (const selector of ['.sidebar-brand', '.topbar-brand']) {
        assert.equal(await ui.page.locator(selector).textContent(), '情境自适应的人因数据使用控制系统');
        assert.equal(await ui.page.locator(selector + ' .context-brand-icon svg').count(), 1);
      }
      assert.ok((await ui.page.title()).startsWith('情境自适应的人因数据使用控制系统'));
      assert.ok(/[\u3400-\u9fff]/.test(await ui.page.locator('.page-content').textContent()));
      const untranslated = await ui.page.evaluate(() => {
        const omitted = '.file-name, .file-desc, .bubble-content, .bubble-sender, .secret-code, .ctx-v, .info-v, #profileTitle, #profileSubtitle, #panelName, #userName, #panelAvatar, #viewAboutList, code, .formula-line, .data-table td, script, style';
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        const errors = [];
        let node;
        while ((node = walker.nextNode())) {
          if (node.parentElement.closest(omitted) || !node.parentElement.getClientRects().length) continue;
          const source = node.nodeValue.trim();
          if (!source) continue;
          const translation = window.CAAC_TRANSLATE_COPY(source);
          if (translation !== source && /[\u3400-\u9fff]/.test(translation)) errors.push(source);
        }
        return errors;
      });
      assert.deepEqual(untranslated, [], route + ': visible untranslated UI');
      await ui.page.evaluate(() => window.CAAC_I18N.setLanguage('en'));
      await ui.page.waitForTimeout(350);
      assert.equal(await ui.page.locator('html').getAttribute('lang'), 'en');
      assert.ok((await ui.page.locator('.sidebar-brand').textContent()).includes('Context-adaptive'));
      assert.equal(await ui.page.locator('.sidebar-note').count(), 0);
      if (inputs.length && !['index.html', 'admin.html'].includes(route)) assert.equal(await inputs[0].inputValue(), 'Untranslated user draft');
      assert.deepEqual(ui.errors, []);
    } finally { await ui.close(); }
  });
}
