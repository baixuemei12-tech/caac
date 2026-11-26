/* ============================================================
   CAAC — Messages page logic
   Loads conversation with admin, sends messages, marks as read
   ============================================================ */

let myUsername = null;

async function init() {
  if (!hasAuthSession()) { window.location.href = 'login.html'; return; }

  try {
    const res = await fetch(GATEWAY_URL + '/api/auth/me', { headers: authHeaders(false) });
    if (res.status === 401 || res.status === 403) { clearAuthStorage(); window.location.href = 'login.html'; return; }
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    setAuthSession(getToken(), { ...data.user, _isAdmin: !!data.isAdmin || data.user.rSub === 5 });
    await ensureCsrfToken();
    myUsername = data.user.username;

    // Admins should use admin panel for messages
    if (data.isAdmin) {
      window.location.href = 'admin.html';
      return;
    }

    await markAllRead();
    await loadMessages();
    checkAdminStatus();
    caacVisibleInterval(loadMessages, 3000);
    caacVisibleInterval(checkAdminStatus, 15000);
  } catch {
    window.CAAC_UI.showDataError('msgArea', init);
  }
}

async function markAllRead() {
  try {
    await fetch(GATEWAY_URL + '/api/auth/messages/read-all', {
      method: 'POST', headers: authHeaders(false)
    });
  } catch {}
}

async function loadMessages() {
  const area = document.getElementById('msgArea');
  if (!area) return;

  try {
    // This endpoint marks messages from admin as read
    const res = await fetch(GATEWAY_URL + '/api/auth/messages/with/admin', { headers: authHeaders(false) });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    const msgs = data.messages || [];

    if (msgs.length === 0) {
      area.innerHTML = '<div class="msg-empty" data-i18n="ui.emptyMessages">' + t('ui.emptyMessages') + '</div>';
      return;
    }

    const wasAtBottom = area.scrollHeight - area.scrollTop - area.clientHeight < 40;

    let html = '';
    msgs.forEach(m => {
      const isMe = m.from === myUsername;
      const cls = isMe ? 'bubble-mine' : 'bubble-theirs';
      const time = m.timestamp ? m.timestamp.substring(11, 16) : '';
      const sender = isMe ? '' : `<div class="bubble-sender">${escapeHtml(m.from)}</div>`;

      html += `<div class="bubble ${cls}">
        ${sender}
        <div class="bubble-content">${escapeHtml(m.content)}</div>
        <div class="bubble-meta">${time}</div>
      </div>`;
    });

    area.innerHTML = html;

    // Auto-scroll to bottom if user was already at bottom
    if (wasAtBottom) {
      area.scrollTop = area.scrollHeight;
    }
  } catch {
    window.CAAC_UI.showDataError('msgArea', loadMessages);
  }
}

async function sendMsg() {
  const input = document.getElementById('msgInput');
  const msg = input.value.trim();
  if (!msg) return;

  try {
    const res = await fetch(GATEWAY_URL + '/api/auth/messages/send', {
      method: 'POST',
      headers: authHeaders(true),
      body: JSON.stringify({ to: 'admin', message: msg })
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    if (res.ok) {
      if (input.value.trim() === msg) input.value = '';
      input.focus();
      await loadMessages();
      // Scroll to bottom after sending
      const area = document.getElementById('msgArea');
      if (area) area.scrollTop = area.scrollHeight;
    }
  } catch { toast(t('ui.sendFailed'), 'err'); }
}

async function checkAdminStatus() {
  try {
    const res = await fetch(GATEWAY_URL + '/api/auth/admin-status', { signal: AbortSignal.timeout(3000) });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    const dot = document.getElementById('adminDot');
    const txt = document.getElementById('adminStatusText');
    if (dot && txt) {
      if (data.adminOnline) {
        dot.style.background = 'var(--green)';
        dot.style.opacity = '1';
        txt.textContent = 'Online';
        txt.style.color = 'var(--green)';
      } else {
        dot.style.background = 'var(--text3)';
        dot.style.opacity = '0.4';
        txt.textContent = 'Offline';
        txt.style.color = 'var(--text3)';
      }
    }
  } catch {
    const txt = document.getElementById('adminStatusText');
    if (txt) { txt.textContent = t('ui.healthUnknown'); txt.style.color = 'var(--text3)'; }
    const dot = document.getElementById('adminDot');
    if (dot) dot.style.background = 'var(--text3)';
  }
}

window.addEventListener('DOMContentLoaded', init);
