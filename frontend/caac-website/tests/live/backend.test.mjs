// Opt-in integration check against the actual gateway, IPFS and Fabric.
// No routes are intercepted. Only uniquely named resources created here are deleted.
import assert from 'node:assert/strict';
import { chromium, request } from 'playwright';
import { randomBytes, createHmac } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';

if (process.env.CAAC_LIVE_TEST !== '1' || !process.env.CAAC_INITIAL_ADMIN_PASSWORD) {
  throw new Error('Set CAAC_LIVE_TEST=1 and load the existing private caac-env.sh to run live tests.');
}
const base = process.env.CAAC_LIVE_URL || 'http://127.0.0.1:5173';
const run = 'uitest_' + Date.now().toString(36);
const names = [run + '_a', run + '_b'];
const password = 'Aa1!' + randomBytes(18).toString('hex');
const filename = run + '.txt';
const content = 'CAAC real backend integration test 中英文内容 ' + run;
const results = [], createdUsers = [], createdFiles = [];
const createdCids = new Set();
const reportDir = 'reports/live';
let browser, admin, member, peer, csrfAdmin, csrfMember, csrfPeer;
let fileId, accessResult;
async function step(name, fn) {
  const start = Date.now();
  try {
    const evidence = await fn();
    results.push({ name, status: 'passed', durationMs: Date.now() - start, evidence });
    console.log('PASS ' + name);
    return evidence;
  } catch (error) {
    results.push({ name, status: 'failed', durationMs: Date.now() - start, error: error.message.slice(0, 600) });
    console.log('FAIL ' + name + ': ' + error.message.slice(0, 200));
    return null;
  }
}
async function api(ctx, path, options = {}, expected = 200) {
  const response = await ctx.fetch(base + path, { timeout: 45000, ...options });
  let data;
  try { data = await response.json(); } catch { data = {}; }
  assert.equal(response.status(), expected, path + ': HTTP ' + response.status() + ' ' + (data.error || data.reason || ''));
  return { data, response };
}
const post = (csrf, data) => ({ method: 'POST', headers: { 'X-CAAC-CSRF': csrf || '' }, ...(data ? { data } : {}) });
function totp(secret) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const letter of secret.replace(/=/g, '')) bits += alphabet.indexOf(letter).toString(2).padStart(5, '0');
  const key = Buffer.from(bits.match(/.{8}/g).map(v => parseInt(v, 2)));
  const counter = Buffer.alloc(8); counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const digest = createHmac('sha1', key).update(counter).digest();
  const offset = digest.at(-1) & 15;
  return ((digest.readUInt32BE(offset) & 0x7fffffff) % 1000000).toString().padStart(6, '0');
}
async function login(ctx, username, pass) {
  const { data } = await api(ctx, '/api/auth/login', { method: 'POST', data: { username, password: pass } });
  assert.equal(data.user.username, username);
  return data.csrfToken;
}
async function uiLogin(context, username, pass) {
  const page = await context.newPage();
  await page.goto(base + '/login.html');
  await page.fill('#login-user', username);
  await page.fill('#login-pass', pass);
  await Promise.all([page.waitForURL('**/index.html'), page.click('#btnLogin')]);
  await page.waitForSelector('.file-list-item');
  return page;
}
await mkdir(reportDir, { recursive: true });
try {
  admin = await request.newContext(); member = await request.newContext(); peer = await request.newContext();
  const authenticated = await step('管理员真实登录、HttpOnly Cookie 与 CSRF', async () => {
    csrfAdmin = await login(admin, 'admin', process.env.CAAC_INITIAL_ADMIN_PASSWORD);
    const { data } = await api(admin, '/api/auth/me');
    assert.equal(data.isAdmin, true);
    const cookies = (await admin.storageState()).cookies;
    assert.ok(cookies.find(c => c.name === 'caac_token' && c.httpOnly));
    assert.ok(csrfAdmin);
    return { authentication: 'real cookie session', csrf: 'issued', isAdmin: true };
  });
  if (!authenticated) throw new Error('Live administrator login failed; dependent writes skipped.');
  await step('匿名访问拒绝、普通用户权限及 CSRF 防护', async () => {
    const anonymous = await request.newContext();
    await api(anonymous, '/api/auth/me', {}, 401); await anonymous.dispose();
    await api(admin, '/api/auth/profile', { method: 'POST', data: { displayName: 'must-never-write' } }, 403);
    return { anonymous: 401, missingCsrf: 403 };
  });
  await step('真实注册两个独立测试账号', async () => {
    for (const username of names) {
      const { data } = await api(member, '/api/auth/signup', { method: 'POST', data: { username, password, displayName: '联调测试 ' + username, email: username + '@example.invalid' } }, 201);
      createdUsers.push(username);
      assert.equal(data.emailVerificationEnabled, false, 'Email delivery requires external verification; no bypass is performed.');
      if (data.requiresApproval) await api(admin, '/api/auth/admin/users/' + username + '/status', post(csrfAdmin, { status: 'ACTIVE' }));
    }
    csrfMember = await login(member, names[0], password); csrfPeer = await login(peer, names[1], password);
    await api(member, '/api/auth/admin/users', {}, 403);
    return { users: names, regularUserAdminEndpoint: 403 };
  });
  if (!csrfMember || !csrfPeer) throw new Error('Test accounts not ready; dependent checks skipped.');
  await step('资料、个人介绍读写和数据持久化', async () => {
    await api(member, '/api/auth/profile', post(csrfMember, { displayName: '联调测试 Alpha', organization: 'CAAC UI QA' }));
    const { data } = await api(member, '/api/auth/me'); assert.equal(data.user.organization, 'CAAC UI QA');
    await api(member, '/api/auth/about', post(csrfMember, { fullName: '测试用户 Alpha', bio: 'Real data 中文 English', age: '25' }));
    const about = (await api(member, '/api/auth/about/' + names[0])).data;
    assert.equal(about.bio, 'Real data 中文 English');
    await api(peer, '/api/auth/about/' + names[0], {}, 403);
    return { ownDataRoundtrip: true, crossUserAccess: 403 };
  });
  await step('测试账号间消息发送、未读、已读和会话', async () => {
    await api(member, '/api/auth/messages/send', post(csrfMember, { to: names[1], message: '联调消息 ' + run }));
    assert.equal((await api(peer, '/api/auth/messages/unread')).data.unread, 1);
    const conversation = (await api(peer, '/api/auth/messages/with/' + names[0])).data;
    assert.ok(conversation.messages.some(m => m.content === '联调消息 ' + run));
    assert.equal((await api(peer, '/api/auth/messages/unread')).data.unread, 0);
    assert.ok((await api(member, '/api/auth/messages/conversations')).data.conversations.length);
    return { send: true, unread: '1 → 0', conversation: true };
  });
  await step('真实 TOTP 设置、确认、登录挑战和停用', async () => {
    const setup = (await api(member, '/api/auth/2fa/setup', post(csrfMember))).data;
    await api(member, '/api/auth/2fa/confirm', post(csrfMember, { code: totp(setup.secret) }));
    assert.equal((await api(member, '/api/auth/2fa/status')).data.enabled, true);
    const temp = await request.newContext();
    const challenge = await api(temp, '/api/auth/login', { method: 'POST', data: { username: names[0], password } }, 401);
    assert.equal(challenge.data.requires2FA, true);
    await api(temp, '/api/auth/login', { method: 'POST', data: { username: names[0], password, totpCode: totp(setup.secret) } });
    await temp.dispose();
    await api(member, '/api/auth/2fa/disable', post(csrfMember, { code: totp(setup.secret) }));
    return { setup: true, challenge: 401, validTotpLogin: true, disabled: true };
  });
  await step('真实浏览器登录、上传到 IPFS 和管理员审批', async () => {
    browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
    const context = await browser.newContext({ locale: 'zh-CN', reducedMotion: 'reduce' });
    const page = await uiLogin(context, names[0], password);
    await page.setInputFiles('#upload-file', { name: filename, mimeType: 'text/plain', buffer: Buffer.from(content) });
    await page.fill('#upload-desc', '真实后端测试文件 ' + run);
    const wait = page.waitForResponse(r => new URL(r.url()).pathname === '/api/files/upload' && r.request().method() === 'POST');
    await page.click('#btnUpload');
    const upload = await wait; const data = await upload.json();
    assert.equal(upload.status(), 201, data.error || 'upload failed');
    fileId = data.file.fileId; createdFiles.push(fileId);
    assert.equal(data.file.status, 'PENDING');
    const pending = (await api(admin, '/api/files/admin/all')).data.files.find(f => f.fileId === fileId);
    assert.ok(pending.cid && !pending.cid.startsWith('test-'));
    createdCids.add(pending.cid);
    const raw = Buffer.from(await fetch('http://127.0.0.1:8080/ipfs/' + pending.cid).then(r => r.arrayBuffer()));
    assert.notEqual(raw.toString('utf8'), content, 'IPFS must contain encrypted bytes');
    assert.equal(raw.length, Buffer.byteLength(content) + 16, 'AES-GCM authentication tag');
    const preview = await admin.get(base + '/api/files/preview/' + encodeURIComponent(fileId) + '?cid=' + encodeURIComponent(pending.cid));
    assert.equal(preview.status(), 200);
    assert.equal(await preview.text(), content);
    await api(admin, '/api/files/admin/' + encodeURIComponent(fileId) + '/approve', post(csrfAdmin, { sLevel: 1 }));
    await page.reload();
    await page.fill('#file-search', filename); await page.locator('.file-list-item').filter({ hasText: filename }).click();
    assert.equal(await page.inputValue('#in-file'), fileId);
    const accessWait = page.waitForResponse(r => new URL(r.url()).pathname.endsWith('/web-access'));
    await page.click('#btnAccess');
    const browserDecision = await accessWait;
    assert.equal(browserDecision.status(), 200, 'Actual browser authorization must succeed');
    await page.waitForSelector('#resultArea .decision-PERMIT');
    await page.screenshot({ path: reportDir + '/real-upload.png', fullPage: true });
    await context.close();
    return { fileId, ipfs: 'AES-GCM ciphertext verified; decrypted preview matches original', approval: 'APPROVED', browserSearch: true };
  });
  if (!fileId) throw new Error('Real upload failed; dependent file checks skipped.');
  await step('真实 SSE 连接和 FILE_ACCESS 授权事件', async () => {
    const context = await browser.newContext({ storageState: await admin.storageState() });
    const page = await context.newPage(); await page.goto(base + '/overview.html');
    await page.evaluate(() => {
      window.liveEvents = [];
      window.liveSource = new EventSource('/api/events/stream');
      window.liveSource.addEventListener('caac', e => window.liveEvents.push(JSON.parse(e.data)));
      window.liveSource.onmessage = e => window.liveEvents.push(JSON.parse(e.data));
    });
    await page.waitForFunction(() => window.liveEvents.some(e => e.type === 'CONNECTED'), null, { timeout: 10000 });
    const response = await member.post(base + '/api/files/' + encodeURIComponent(fileId) + '/web-access', post(csrfMember, { networkType: 'wifi', platform: 'Linux x86_64', screenWidth: 1440, screenHeight: 1000, timezone: 'Asia/Shanghai', language: 'zh-CN', userAgent: 'CAAC live frontend test' }));
    accessResult = { http: response.status(), ...await response.json() };
    await page.waitForFunction(id => window.liveEvents.some(e => e.type === 'FILE_ACCESS' && e.data?.fileId === id), fileId, { timeout: 15000 });
    const event = await page.evaluate(id => window.liveEvents.find(e => e.type === 'FILE_ACCESS' && e.data?.fileId === id), fileId);
    assert.ok('dtScore' in event.data && 'ceScore' in event.data);
    await context.close();
    return { event: event.type, decision: event.data.decision, http: accessResult.http };
  });
  await step('Fabric 授权 PERMIT、真实流式内容和链上收据', async () => {
    assert.equal(accessResult?.http, 200, accessResult?.reason || 'No successful access decision');
    assert.equal(accessResult.decision, 'PERMIT');
    const stream = await member.get(base + '/api/files/sessions/' + accessResult.sessionId + '/stream', { timeout: 45000 });
    assert.equal(stream.status(), 200); assert.ok((await stream.text()).includes(content));
    let receipt;
    for (let i = 0; i < 12; i++) {
      const response = await admin.get(base + '/api/files/sessions/' + accessResult.sessionId + '/receipt');
      if (response.status() === 200) { receipt = await response.json(); break; }
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
    assert.equal(receipt?.status, 'OK', 'No on-chain receipt after stream');
    return { permit: true, streamBytes: Buffer.byteLength(content), onChainReceipt: 'OK' };
  });
  await step('真实 Fabric 角色拒绝、会话撤销和撤销收据', async () => {
    const highName = run + '_restricted.txt';
    const upload = await member.post(base + '/api/files/upload', {
      headers: { 'X-CAAC-CSRF': csrfMember },
      multipart: { file: { name: highName, mimeType: 'text/plain', buffer: Buffer.alloc(131072, 'x') }, sLevel: '1.0', description: 'Isolated revocation test' }
    });
    assert.equal(upload.status(), 201);
    const id = (await upload.json()).file.fileId; createdFiles.push(id);
    const metadata = (await api(admin, '/api/files/admin/all')).data.files.find(f => f.fileId === id);
    createdCids.add(metadata.cid);
    await api(admin, '/api/files/admin/' + encodeURIComponent(id) + '/approve', post(csrfAdmin, { sLevel: 3 }));
    const raw = { networkType: 'wifi', platform: 'Linux x86_64', screenWidth: 1440, screenHeight: 1000, timezone: 'Asia/Shanghai', language: 'zh-CN', userAgent: 'CAAC live integration test' };
    const denied = (await api(member, '/api/files/' + encodeURIComponent(id) + '/web-access', post(csrfMember, raw), 403)).data;
    assert.equal(denied.decision, 'DENY');
    // Change privileges only on the account created by this run.
    await api(admin, '/api/auth/admin/users/' + names[1] + '/role', post(csrfAdmin, { rSub: 5 }));
    await api(admin, '/api/auth/admin/users/' + names[1] + '/trust', post(csrfAdmin, { tSub: 1.0 }));
    csrfPeer = await login(peer, names[1], password);
    const permitted = (await api(peer, '/api/files/' + encodeURIComponent(id) + '/web-access', post(csrfPeer, raw))).data;
    assert.equal(permitted.decision, 'PERMIT');
    const streamRequest = peer.get(base + '/api/files/sessions/' + permitted.sessionId + '/stream', { timeout: 45000 });
    await new Promise(resolve => setTimeout(resolve, 200));
    const degraded = (await api(admin, '/api/files/sessions/' + permitted.sessionId + '/degrade', post(csrfAdmin))).data;
    assert.equal(degraded.action, 'revoked');
    const delivered = await (await streamRequest).body();
    assert.ok(delivered.length < 131072, 'Revocation must stop the complete transfer');
    let receipt;
    for (let i = 0; i < 20; i++) {
      const response = await admin.get(base + '/api/files/sessions/' + permitted.sessionId + '/receipt');
      if (response.status() === 200) { receipt = await response.json(); break; }
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
    assert.equal(receipt?.status, 'OK', 'Revoked session must produce an on-chain receipt');
    const details = JSON.parse(receipt.receipt);
    await writeFile(reportDir + '/revocation-receipt.json', JSON.stringify(details, null, 2));
    assert.ok(details.wasRevoked === true || details.wasRevoked === 'true', 'Receipt must record revocation');
    await api(admin, '/api/auth/admin/users/' + names[1] + '/role', post(csrfAdmin, { rSub: 1 }));
    await api(admin, '/api/auth/admin/users/' + names[1] + '/trust', post(csrfAdmin, { tSub: .5 }));
    csrfPeer = await login(peer, names[1], password);
    return { roleDenied: 403, elevatedTestUserPermit: true, revoked: true, responseBytesIncludingTerminationNotice: delivered.length, fileBytesDelivered: Number(details.bytesDelivered), originalBytes: 131072, onChainReceipt: 'OK' };
  });
  await step('真实用户数据下八页、四个视口及中英文切换', async () => {
    const errors = [], pages = [];
    const context = await browser.newContext({ locale: 'zh-CN', reducedMotion: 'reduce' });
    await uiLogin(context, names[0], password).then(p => p.close());
    const adminContext = await browser.newContext({ storageState: await admin.storageState(), locale: 'zh-CN', reducedMotion: 'reduce' });
    await adminContext.addInitScript(() => {
      // Populate frontend cache from the actual /me response, never fixture data.
      sessionStorage.setItem('caac_lang', 'zh');
    });
    const realAdmin = (await api(admin, '/api/auth/me')).data;
    await adminContext.addInitScript(user => sessionStorage.setItem('caac_user', JSON.stringify(user)), { ...realAdmin.user, _isAdmin: true });
    for (const route of ['index', 'admin', 'login', 'profile', 'messages', 'overview', 'scenarios', 'design-system']) {
      for (const width of [1440, 1024, 768, 375]) {
        const ctx = route === 'admin' ? adminContext : context;
        const page = await ctx.newPage(); page.on('pageerror', e => errors.push(route + ': ' + e.message));
        await page.setViewportSize({ width, height: 1000 });
        await page.goto(base + '/' + route + '.html');
        await page.waitForSelector('.sidebar-brand');
        if (route === 'admin') await page.waitForSelector('#usersContainer table');
        if (route === 'profile') await page.waitForFunction(() => document.querySelector('#info-user')?.textContent?.startsWith('uitest_'));
        if (route === 'messages') await page.waitForSelector('.msg-empty, .bubble');
        for (const language of ['en', 'zh']) {
          await page.evaluate(lang => window.CAAC_I18N.setLanguage(lang), language);
          await page.waitForTimeout(100);
          const size = await page.evaluate(() => ({ width: innerWidth, doc: document.documentElement.scrollWidth, lang: document.documentElement.lang }));
          assert.ok(size.doc <= width + 1, route + ' overflow at ' + width + ': ' + size.doc);
          assert.equal(size.lang, language);
        }
        pages.push({ route, width, languages: ['en', 'zh'] });
        if (width === 375 || width === 1440) await page.screenshot({ path: reportDir + '/' + route + '-' + width + '.png', fullPage: true });
        await page.close();
      }
    }
    await context.close(); await adminContext.close();
    assert.deepEqual(errors, []);
    return { pages: pages.length, languageChecks: pages.length * 2, browserErrors: errors };
  });
  await step('真实密码修改、会话撤销和退出', async () => {
    const changed = password + 'x';
    await api(peer, '/api/auth/change-password', post(csrfPeer, { currentPassword: password, newPassword: changed }));
    csrfPeer = await login(peer, names[1], changed);
    await api(peer, '/api/auth/sessions/revoke-all', post(csrfPeer)); await api(peer, '/api/auth/me', {}, 401);
    await api(member, '/api/auth/logout', post(csrfMember)); await api(member, '/api/auth/me', {}, 401);
    return { changedPasswordLogin: true, revokedSession: 401, logout: 401 };
  });
} catch (error) {
  results.push({ name: 'dependent checks', status: 'blocked', error: error.message });
} finally {
  await step('仅清理本次创建的临时账号和文件', async () => {
    if (!csrfAdmin) return { skipped: 'No write was performed' };
    for (const id of createdFiles) await api(admin, '/api/files/admin/' + encodeURIComponent(id) + '/delete', post(csrfAdmin));
    for (const username of createdUsers) await api(admin, '/api/auth/admin/users/' + username + '/delete', post(csrfAdmin));
    const ipfs = process.env.CAAC_IPFS_API_URL || 'http://127.0.0.1:5001';
    for (const cid of createdCids) {
      const unpin = await fetch(ipfs.replace(/\/$/, '') + '/api/v0/pin/rm?arg=' + encodeURIComponent(cid), { method: 'POST' });
      assert.equal(unpin.status, 200, 'Unable to remove the test-only IPFS pin');
    }
    await api(admin, '/api/auth/logout', post(csrfAdmin));
    return { filesDeleted: createdFiles, usersDeleted: createdUsers, testPinsRemoved: createdCids.size, immutableAuditRecords: 'retained', remainingTestData: 'no backend deletion API for biography/message/key entries; retained' };
  });
  await browser?.close();
  await Promise.all([admin?.dispose(), member?.dispose(), peer?.dispose()]);
  await writeFile(reportDir + '/results.json', JSON.stringify({ run, date: new Date().toISOString(), base, mode: 'real services, no request interception', results }, null, 2));
}
await writeFile(reportDir + '/' + run + '-results.json', JSON.stringify({ run, date: new Date().toISOString(), base, mode: 'real services, no request interception', results }, null, 2));
process.exitCode = results.some(r => r.status !== 'passed') ? 1 : 0;
