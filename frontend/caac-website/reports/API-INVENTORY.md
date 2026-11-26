# 前端 API 清单

来源：重构前保存的活动前端源代码。动态路径变量、查询参数和请求方法保留。

认证继续使用 HttpOnly Cookie、credentials: include、caac_csrf / X-CAAC-CSRF，并保留旧 Bearer 会话兼容。SSE 与流式文件传输继续走原接口。

| 页面脚本 | 方法 | 原调用表达式 |
|---|---|---|
| overview.js | GET | `GATEWAY_URL + '/api/files/health', { signal: AbortSignal.timeout(2200) });` |
| admin.js | GET | `GATEWAY_URL + '/api/auth/me', { headers: authHeaders(false) });` |
| admin.js | GET | `GATEWAY_URL + '/api/auth/admin/users', { headers: authHeaders(false) });` |
| admin.js | POST | `GATEWAY_URL+'/api/auth/admin/users/'+encodeURIComponent(u)+'/role',{method:'POST',headers:authHeaders(true),body:JSON.stringify({rSub:parseInt(r)})});` |
| admin.js | POST | `GATEWAY_URL+'/api/auth/admin/users/'+encodeURIComponent(u)+'/trust',{method:'POST',headers:authHeaders(true),body:JSON.stringify({tSub:parseFloat(t)})});   toast(u+' trust updated','ok'); } catch(e){toast('Trust update failed','err');}` |
| admin.js | POST | `GATEWAY_URL+'/api/auth/admin/users/'+encodeURIComponent(u)+'/status',{method:'POST',headers:authHeaders(true),body:JSON.stringify({status:s})}); toast(u+' → '+s,'ok'); loadUsers(); } catch(e){toast('Status update failed','err');}` |
| admin.js | POST | `GATEWAY_URL + '/api/auth/admin/users/' + encodeURIComponent(username) + '/delete', {` |
| admin.js | POST | `GATEWAY_URL + '/api/auth/admin/users/' + encodeURIComponent(username) + '/request-reset', {` |
| admin.js | GET | `GATEWAY_URL + '/api/files/admin/all', { headers: authHeaders(false) });` |
| admin.js | GET | `GATEWAY_URL+'/api/files/preview/'+encodeURIComponent(name)+'?cid='+encodeURIComponent(cid), { headers: authHeaders(false) })` |
| admin.js | POST | `GATEWAY_URL+'/api/files/admin/'+encodeURIComponent(id)+'/approve',{method:'POST',headers:authHeaders(true),body:JSON.stringify({sLevel:l})});if(!r.ok)throw new Error('Failed');toast('File approved','ok');loadFiles();loadStats();}catch(e){toast('Approve failed','err');}}` |
| admin.js | POST | `GATEWAY_URL+'/api/files/admin/'+encodeURIComponent(id)+'/reject',{method:'POST',headers:authHeaders(false)});toast('File rejected','ok');loadFiles();loadStats();}catch(e){toast('Reject failed','err');}}` |
| admin.js | POST | `GATEWAY_URL+'/api/files/admin/'+encodeURIComponent(id)+'/delete',{method:'POST',headers:authHeaders(false)});toast('File deleted','ok');loadFiles();loadStats();}catch(e){toast('Delete failed','err');}}` |
| admin.js | GET | `GATEWAY_URL + '/api/auth/messages/conversations', { headers: authHeaders(false) });` |
| admin.js | GET | `GATEWAY_URL + '/api/auth/messages/with/' + encodeURIComponent(activeConversation), { headers: authHeaders(false) });` |
| admin.js | POST | `GATEWAY_URL + '/api/auth/messages/send', {` |
| admin.js | GET | `GATEWAY_URL + '/api/auth/admin/audit?limit=200', { headers: authHeaders(false) });` |
| admin.js | GET | `GATEWAY_URL + '/api/auth/admin/audit/stats', { headers: authHeaders(false) });` |
| admin.js | GET | `GATEWAY_URL + '/api/files/health');` |
| admin.js | GET | `GATEWAY_URL + '/api/auth/admin/anomalies' + showAll, { headers: authHeaders(false) });` |
| admin.js | POST | `GATEWAY_URL + '/api/auth/admin/anomalies/review-all', {` |
| admin.js | POST | `GATEWAY_URL + '/api/auth/admin/anomalies/review/' + index, {` |
| admin.js | DELETE | `GATEWAY_URL + '/api/auth/admin/anomalies/' + index, {` |
| admin.js | DELETE | `GATEWAY_URL + '/api/auth/admin/anomalies', {` |
| context.js | GET | `GATEWAY_URL + '/api/files/context/client-ip', { headers: authHeaders(false), signal: AbortSignal.timeout(1200) });` |
| login.js | GET | `GATEWAY_URL + '/api/auth/captcha-challenge');` |
| login.js | POST | `GATEWAY_URL + '/api/auth/login', {` |
| login.js | POST | `GATEWAY_URL + '/api/auth/login', {` |
| login.js | POST | `GATEWAY_URL + '/api/auth/signup', {` |
| login.js | POST | `GATEWAY_URL + '/api/auth/verify-phone', {` |
| login.js | POST | `GATEWAY_URL + '/api/auth/resend-verification', {` |
| login.js | POST | `GATEWAY_URL + '/api/auth/reset-with-code', {` |
| login.js | GET | `GATEWAY_URL + '/api/auth/captcha-config')` |
| login.js | GET | `GATEWAY_URL + '/api/auth/me', { headers: authHeaders(false), cache: 'no-store' })` |
| messages.js | GET | `GATEWAY_URL + '/api/auth/me', { headers: authHeaders(false) });` |
| messages.js | POST | `GATEWAY_URL + '/api/auth/messages/read-all', {` |
| messages.js | GET | `GATEWAY_URL + '/api/auth/messages/with/admin', { headers: authHeaders(false) });` |
| messages.js | POST | `GATEWAY_URL + '/api/auth/messages/send', {` |
| messages.js | GET | `GATEWAY_URL + '/api/auth/admin-status', { signal: AbortSignal.timeout(3000) });` |
| common.js | GET | `GATEWAY_URL + '/api/auth/csrf', {` |
| common.js | GET | `GATEWAY_URL + '/api/events/stream', {` |
| common.js | GET | `GATEWAY_URL + '/api/auth/me', {` |
| common.js | POST | `GATEWAY_URL + '/api/auth/logout', {` |
| dashboard.js | GET | `GATEWAY_URL + '/api/files/health', { signal: AbortSignal.timeout(3000) });` |
| dashboard.js | GET | `GATEWAY_URL + '/api/files/registry', {` |
| dashboard.js | POST | `GATEWAY_URL + '/api/files/' + fileId + '/web-access', {` |
| dashboard.js | GET | `GATEWAY_URL + '/api/files/sessions/' + sessionId + '/stream', { headers: authHeaders(false) });` |
| dashboard.js | POST | `GATEWAY_URL + '/api/files/sessions/' + currentSessionId + '/degrade', {` |
| dashboard.js | POST | `GATEWAY_URL + '/api/files/reset-trust', {` |
| dashboard.js | POST | `GATEWAY_URL + '/api/files/upload', {` |
| dashboard.js | GET | `GATEWAY_URL + '/api/auth/messages/unread', { headers: authHeaders(false) });` |
| profile.js | GET | `GATEWAY_URL + '/api/auth/me', { headers: authHeaders(false) });` |
| profile.js | GET | `GATEWAY_URL + '/api/auth/admin/users', { headers: authHeaders(false) });` |
| profile.js | POST | `GATEWAY_URL + '/api/auth/profile', {` |
| profile.js | GET | `GATEWAY_URL + '/api/auth/2fa/status', { headers: authHeaders(false) });` |
| profile.js | POST | `GATEWAY_URL + '/api/auth/2fa/setup', { method: 'POST', headers: authHeaders(false) });` |
| profile.js | POST | `GATEWAY_URL + '/api/auth/2fa/confirm', { method: 'POST', headers: authHeaders(true), body: JSON.stringify({ code }) });` |
| profile.js | POST | `GATEWAY_URL + '/api/auth/2fa/disable', { method: 'POST', headers: authHeaders(true), body: JSON.stringify({ code }) });` |
| profile.js | POST | `GATEWAY_URL + '/api/auth/change-password', { method: 'POST', headers: authHeaders(true), body: JSON.stringify({ currentPassword: current, newPassword: newPw }) });` |
| profile.js | GET | `GATEWAY_URL + '/api/auth/about/' + encodeURIComponent(viewingUser), { headers: authHeaders(false) });` |
| profile.js | POST | `GATEWAY_URL + '/api/auth/about', { method: 'POST', headers: authHeaders(true),` |
| profile.js | GET | `GATEWAY_URL + '/api/auth/about/' + encodeURIComponent(viewingUser), { headers: authHeaders(false) });` |
| profile.js | GET | `GATEWAY_URL + '/api/files/by-user/' + encodeURIComponent(viewingUser), { headers: authHeaders(false) });` |
| profile.js | GET | `GATEWAY_URL + '/api/auth/audit?limit=50', { headers: authHeaders(false) });` |
| profile.js | GET | `GATEWAY_URL + '/api/auth/admin/audit?limit=500', { headers: authHeaders(false) });` |
